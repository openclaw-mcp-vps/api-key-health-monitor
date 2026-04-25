import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { detectAnomalies } from "@/lib/anomaly-detector";
import {
  type Alert,
  type DashboardSnapshot,
  type KeySummary,
  type MonitoredKey,
  type Provider,
  type PurchaseRecord,
  type StoreData,
  type UsageEvent,
  type UsagePoint
} from "@/lib/types";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_USAGE_EVENTS = 30_000;
const ALERT_DEDUPE_WINDOW_MS = 3 * HOUR_MS;

const severityRank: Record<Alert["severity"], number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3
};

const statusRank: Record<KeySummary["status"], number> = {
  healthy: 0,
  watch: 1,
  critical: 2
};

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function createKey(
  id: string,
  label: string,
  provider: Provider,
  keyFingerprint: string,
  serviceAccount: string,
  thresholdPerHour: number,
  thresholdPerDay: number,
  maxIpChangesPer24h: number,
  maxErrorRatePercent: number
): MonitoredKey {
  return {
    id,
    label,
    provider,
    keyFingerprint,
    serviceAccount,
    createdAt: new Date().toISOString(),
    thresholdPerHour,
    thresholdPerDay,
    maxIpChangesPer24h,
    maxErrorRatePercent,
    enabled: true
  };
}

function makeSeedStore(): StoreData {
  const keys: MonitoredKey[] = [
    createKey(
      "key_openai_prod",
      "OpenAI Production",
      "openai",
      "sk-...7J9K",
      "inference@prod",
      1200,
      24000,
      5,
      3
    ),
    createKey(
      "key_stripe_billing",
      "Stripe Billing",
      "stripe",
      "rk_...9P2L",
      "billing@prod",
      700,
      14500,
      3,
      2
    ),
    createKey(
      "key_aws_jobs",
      "AWS Worker Queue",
      "aws",
      "AKIA...3X1M",
      "jobs@prod",
      500,
      9000,
      4,
      2.5
    )
  ];

  const ipPool = [
    "34.120.11.8",
    "34.120.11.9",
    "52.12.44.33",
    "18.144.90.18",
    "54.240.197.18",
    "44.231.88.10",
    "3.87.201.6"
  ];

  const now = Date.now();
  const usageEvents: UsageEvent[] = [];

  const makeEvent = (
    keyId: string,
    provider: Provider,
    timestamp: Date,
    requestCount: number,
    errorCount: number,
    estimatedCostUsd: number,
    ipAddress: string,
    metadata: UsageEvent["metadata"]
  ): UsageEvent => ({
    id: randomUUID(),
    keyId,
    provider,
    timestamp: timestamp.toISOString(),
    requestCount,
    errorCount,
    estimatedCostUsd,
    ipAddress,
    userAgent: "api-key-health-monitor/seed",
    source: "seed",
    metadata
  });

  for (let hourOffset = 72; hourOffset >= 0; hourOffset -= 1) {
    const timestamp = new Date(now - hourOffset * HOUR_MS);

    for (const key of keys) {
      const base =
        key.provider === "openai"
          ? 560
          : key.provider === "stripe"
            ? 320
            : key.provider === "aws"
              ? 270
              : 220;

      const jitter = Math.floor(Math.random() * 120) - 45;
      let requests = Math.max(20, base + jitter);
      let errorRate = key.provider === "openai" ? 0.012 : key.provider === "stripe" ? 0.008 : 0.01;
      let costPerRequest =
        key.provider === "openai" ? 0.0026 : key.provider === "stripe" ? 0.0013 : 0.0008;

      const metadata: UsageEvent["metadata"] = {
        endpoint:
          key.provider === "openai"
            ? "/v1/chat/completions"
            : key.provider === "stripe"
              ? "/v1/payment_intents"
              : "/jobs/execute",
        region: key.provider === "aws" ? "us-east-1" : "global",
        publicRepoLeak: false
      };

      if (key.id === "key_openai_prod" && hourOffset === 2) {
        requests = 3500;
        errorRate = 0.09;
        costPerRequest = 0.0035;
        metadata.publicRepoLeak = true;
        metadata.endpoint = "/v1/images/edits";
      }

      if (key.id === "key_stripe_billing" && hourOffset === 6) {
        requests = 1280;
        errorRate = 0.035;
      }

      if (key.id === "key_aws_jobs" && hourOffset === 4) {
        requests = 920;
        errorRate = 0.04;
      }

      const errors = Math.max(0, Math.floor(requests * errorRate));
      const cost = Number((requests * costPerRequest).toFixed(4));
      const ipAddress = ipPool[Math.floor(Math.random() * ipPool.length)] ?? "34.120.11.8";

      usageEvents.push(
        makeEvent(key.id, key.provider, timestamp, requests, errors, cost, ipAddress, metadata)
      );
    }
  }

  return {
    keys,
    usageEvents,
    alerts: [],
    purchases: []
  };
}

async function ensureStoreFile() {
  await mkdir(DATA_DIR, { recursive: true });

  try {
    await access(STORE_FILE);
  } catch {
    const seeded = makeSeedStore();
    await writeFile(STORE_FILE, JSON.stringify(seeded, null, 2), "utf8");
  }
}

async function readStore(): Promise<StoreData> {
  await ensureStoreFile();

  const content = await readFile(STORE_FILE, "utf8");
  const parsed = JSON.parse(content) as StoreData;

  return {
    keys: parsed.keys ?? [],
    usageEvents: parsed.usageEvents ?? [],
    alerts: parsed.alerts ?? [],
    purchases: parsed.purchases ?? []
  };
}

async function writeStore(store: StoreData) {
  const sortedEvents = [...store.usageEvents]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-MAX_USAGE_EVENTS);

  const recentAlerts = store.alerts
    .filter((alert) => Date.now() - new Date(alert.createdAt).getTime() < 45 * DAY_MS)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const normalized: StoreData = {
    ...store,
    usageEvents: sortedEvents,
    alerts: recentAlerts
  };

  await writeFile(STORE_FILE, JSON.stringify(normalized, null, 2), "utf8");
}

async function mutateStore<T>(mutator: (store: StoreData) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    const store = await readStore();
    const result = await mutator(store);
    await writeStore(store);
    return result;
  });
}

export async function getMonitoredKeys() {
  const store = await readStore();
  return store.keys.sort((a, b) => a.label.localeCompare(b.label));
}

export async function addMonitoredKey(input: {
  label: string;
  provider: Provider;
  keyFingerprint: string;
  serviceAccount: string;
  thresholdPerHour: number;
  thresholdPerDay: number;
  maxIpChangesPer24h: number;
  maxErrorRatePercent: number;
}) {
  return mutateStore((store) => {
    const key: MonitoredKey = {
      id: randomUUID(),
      label: input.label,
      provider: input.provider,
      keyFingerprint: input.keyFingerprint,
      serviceAccount: input.serviceAccount,
      createdAt: new Date().toISOString(),
      thresholdPerHour: input.thresholdPerHour,
      thresholdPerDay: input.thresholdPerDay,
      maxIpChangesPer24h: input.maxIpChangesPer24h,
      maxErrorRatePercent: input.maxErrorRatePercent,
      enabled: true
    };

    store.keys.push(key);
    return key;
  });
}

export async function setKeyEnabledState(keyId: string, enabled: boolean) {
  return mutateStore((store) => {
    const key = store.keys.find((item) => item.id === keyId);
    if (!key) {
      return null;
    }

    key.enabled = enabled;
    return key;
  });
}

export async function ingestUsageEvents(events: UsageEvent[]) {
  if (events.length === 0) {
    return;
  }

  await mutateStore((store) => {
    store.usageEvents.push(...events);
  });
}

export async function recordPurchase(record: PurchaseRecord) {
  await mutateStore((store) => {
    const normalizedEmail = record.email.trim().toLowerCase();
    const alreadyExists = store.purchases.some(
      (purchase) =>
        purchase.email.toLowerCase() === normalizedEmail &&
        purchase.sessionId === record.sessionId
    );

    if (!alreadyExists) {
      store.purchases.push({
        ...record,
        email: normalizedEmail
      });
    }
  });
}

export async function hasPurchaseForEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const store = await readStore();

  return store.purchases.some((purchase) => purchase.email.toLowerCase() === normalized);
}

export async function getAlerts() {
  const store = await readStore();
  return store.alerts;
}

export async function acknowledgeAlert(id: string, acknowledged: boolean) {
  return mutateStore((store) => {
    const alert = store.alerts.find((item) => item.id === id);
    if (!alert) {
      return null;
    }

    alert.acknowledged = acknowledged;
    return alert;
  });
}

export async function acknowledgeAllAlerts() {
  await mutateStore((store) => {
    store.alerts = store.alerts.map((alert) => ({ ...alert, acknowledged: true }));
  });
}

function dedupeAlerts(existing: Alert[], incoming: Alert[]) {
  const now = Date.now();

  return incoming.filter((candidate) => {
    const duplicate = existing.find((alert) => {
      if (alert.keyId !== candidate.keyId || alert.type !== candidate.type) {
        return false;
      }

      const ageMs = now - new Date(alert.createdAt).getTime();
      return ageMs <= ALERT_DEDUPE_WINDOW_MS;
    });

    return !duplicate;
  });
}

export async function runAnomalyDetection(options?: { keyIds?: string[] }) {
  return mutateStore((store) => {
    const keyFilter = new Set(options?.keyIds ?? []);
    const selectedKeys =
      keyFilter.size > 0
        ? store.keys.filter((key) => keyFilter.has(key.id))
        : store.keys;

    if (selectedKeys.length === 0) {
      return [] as Alert[];
    }

    const cutoff = Date.now() - 48 * HOUR_MS;
    const selectedKeyIds = new Set(selectedKeys.map((key) => key.id));
    const relevantEvents = store.usageEvents.filter((event) => {
      if (!selectedKeyIds.has(event.keyId)) {
        return false;
      }

      return new Date(event.timestamp).getTime() >= cutoff;
    });

    const detected = detectAnomalies(selectedKeys, relevantEvents);
    const freshAlerts = dedupeAlerts(store.alerts, detected);

    if (freshAlerts.length > 0) {
      store.alerts = [...freshAlerts, ...store.alerts];
    }

    return freshAlerts;
  });
}

function buildUsageSeries(usageEvents: UsageEvent[], lookbackHours: number): UsagePoint[] {
  const now = Date.now();
  const cutoff = now - lookbackHours * HOUR_MS;
  const buckets = new Map<string, UsagePoint>();

  for (const event of usageEvents) {
    const timestamp = new Date(event.timestamp).getTime();
    if (timestamp < cutoff) {
      continue;
    }

    const hourKeyDate = new Date(timestamp);
    hourKeyDate.setMinutes(0, 0, 0);
    const hourKey = hourKeyDate.toISOString();

    const existing = buckets.get(hourKey) ?? {
      hour: hourKey,
      requests: 0,
      errors: 0,
      costUsd: 0
    };

    existing.requests += event.requestCount;
    existing.errors += event.errorCount;
    existing.costUsd = Number((existing.costUsd + event.estimatedCostUsd).toFixed(4));

    buckets.set(hourKey, existing);
  }

  return [...buckets.values()].sort(
    (a, b) => new Date(a.hour).getTime() - new Date(b.hour).getTime()
  );
}

function buildKeySummaries(keys: MonitoredKey[], usageEvents: UsageEvent[], alerts: Alert[]): KeySummary[] {
  const now = Date.now();
  const oneHourAgo = now - HOUR_MS;
  const oneDayAgo = now - DAY_MS;

  return keys
    .map((key) => {
      const keyEvents = usageEvents.filter((event) => event.keyId === key.id);
      const keyEvents24h = keyEvents.filter(
        (event) => new Date(event.timestamp).getTime() >= oneDayAgo
      );
      const keyEventsHour = keyEvents.filter(
        (event) => new Date(event.timestamp).getTime() >= oneHourAgo
      );

      const requestsLastHour = sum(keyEventsHour.map((event) => event.requestCount));
      const requestsLast24h = sum(keyEvents24h.map((event) => event.requestCount));
      const errorsLast24h = sum(keyEvents24h.map((event) => event.errorCount));
      const costLast24h = sum(keyEvents24h.map((event) => event.estimatedCostUsd));
      const uniqueIpsLast24h = new Set(keyEvents24h.map((event) => event.ipAddress)).size;

      const activeAlerts = alerts.filter(
        (alert) => alert.keyId === key.id && !alert.acknowledged
      );

      const highestSeverity = activeAlerts.reduce<Alert["severity"] | null>((acc, alert) => {
        if (!acc) {
          return alert.severity;
        }

        return severityRank[alert.severity] > severityRank[acc] ? alert.severity : acc;
      }, null);

      let status: KeySummary["status"] = "healthy";
      if (highestSeverity === "high" || highestSeverity === "critical") {
        status = "critical";
      } else if (highestSeverity === "medium" || activeAlerts.length > 0) {
        status = "watch";
      }

      return {
        ...key,
        status,
        requestsLastHour,
        requestsLast24h,
        errorsLast24h,
        costLast24h,
        uniqueIpsLast24h,
        activeAlerts: activeAlerts.length
      };
    })
    .sort((a, b) => {
      const statusComparison = statusRank[b.status] - statusRank[a.status];
      if (statusComparison !== 0) {
        return statusComparison;
      }

      return b.requestsLast24h - a.requestsLast24h;
    });
}

export async function getDashboardSnapshot(): Promise<DashboardSnapshot> {
  await runAnomalyDetection();
  const store = await readStore();

  const usageSeries = buildUsageSeries(store.usageEvents, 24);
  const keySummaries = buildKeySummaries(store.keys, store.usageEvents, store.alerts);

  return {
    keys: keySummaries,
    alerts: store.alerts,
    usageSeries,
    generatedAt: new Date().toISOString()
  };
}

export async function getStorePreview() {
  const store = await readStore();
  return store;
}

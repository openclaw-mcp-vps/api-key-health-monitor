import { randomUUID } from "node:crypto";

import { type Alert, type AlertSeverity, type MonitoredKey, type UsageEvent } from "@/lib/types";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function severityFromRatio(ratio: number): AlertSeverity {
  if (ratio >= 3) {
    return "critical";
  }

  if (ratio >= 2) {
    return "high";
  }

  if (ratio >= 1.3) {
    return "medium";
  }

  return "low";
}

function createAlert(
  keyId: string,
  type: Alert["type"],
  severity: AlertSeverity,
  title: string,
  description: string
): Alert {
  return {
    id: randomUUID(),
    keyId,
    type,
    severity,
    title,
    description,
    createdAt: new Date().toISOString(),
    acknowledged: false
  };
}

export function detectAnomalies(keys: MonitoredKey[], usageEvents: UsageEvent[]): Alert[] {
  const now = Date.now();
  const oneHourAgo = now - HOUR_MS;
  const oneDayAgo = now - DAY_MS;
  const previousDayAgo = oneDayAgo - DAY_MS;

  const alerts: Alert[] = [];

  for (const key of keys) {
    if (!key.enabled) {
      continue;
    }

    const keyEvents = usageEvents
      .filter((event) => event.keyId === key.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    if (keyEvents.length === 0) {
      continue;
    }

    const eventsLastHour = keyEvents.filter(
      (event) => new Date(event.timestamp).getTime() >= oneHourAgo
    );
    const eventsLast24h = keyEvents.filter(
      (event) => new Date(event.timestamp).getTime() >= oneDayAgo
    );
    const eventsPrevious24h = keyEvents.filter((event) => {
      const time = new Date(event.timestamp).getTime();
      return time >= previousDayAgo && time < oneDayAgo;
    });

    const requestsLastHour = sum(eventsLastHour.map((event) => event.requestCount));
    const requestsLast24h = sum(eventsLast24h.map((event) => event.requestCount));
    const requestsPrevious24h = sum(eventsPrevious24h.map((event) => event.requestCount));

    if (requestsLastHour > key.thresholdPerHour) {
      alerts.push(
        createAlert(
          key.id,
          "threshold_breach",
          severityFromRatio(requestsLastHour / key.thresholdPerHour),
          "Hourly request threshold exceeded",
          `${key.label} handled ${requestsLastHour.toLocaleString()} requests in the last hour against a threshold of ${key.thresholdPerHour.toLocaleString()}.`
        )
      );
    }

    if (requestsLast24h > key.thresholdPerDay) {
      alerts.push(
        createAlert(
          key.id,
          "threshold_breach",
          severityFromRatio(requestsLast24h / key.thresholdPerDay),
          "Daily request threshold exceeded",
          `${key.label} processed ${requestsLast24h.toLocaleString()} requests in 24h, over the configured daily limit of ${key.thresholdPerDay.toLocaleString()}.`
        )
      );
    }

    const priorHourlyBaseline = requestsPrevious24h > 0 ? requestsPrevious24h / 24 : key.thresholdPerHour / 2;
    if (priorHourlyBaseline > 0 && requestsLastHour > priorHourlyBaseline * 2.5) {
      alerts.push(
        createAlert(
          key.id,
          "usage_spike",
          severityFromRatio(requestsLastHour / priorHourlyBaseline),
          "Unusual request surge detected",
          `${key.label} jumped to ${requestsLastHour.toLocaleString()} requests this hour, ${(requestsLastHour / priorHourlyBaseline).toFixed(1)}x above its recent baseline.`
        )
      );
    }

    const costLastHour = sum(eventsLastHour.map((event) => event.estimatedCostUsd));
    const costPrevious24h = sum(eventsPrevious24h.map((event) => event.estimatedCostUsd));
    const baselineCostPerHour = costPrevious24h > 0 ? costPrevious24h / 24 : 0;

    if (baselineCostPerHour >= 1 && costLastHour > baselineCostPerHour * 3) {
      alerts.push(
        createAlert(
          key.id,
          "cost_spike",
          severityFromRatio(costLastHour / baselineCostPerHour),
          "Cost spike detected",
          `${key.label} consumed $${costLastHour.toFixed(2)} in the last hour, which is ${(costLastHour / baselineCostPerHour).toFixed(1)}x the normal hourly cost profile.`
        )
      );
    }

    const errors24h = sum(eventsLast24h.map((event) => event.errorCount));
    const errorRate = requestsLast24h > 0 ? (errors24h / requestsLast24h) * 100 : 0;

    if (errorRate > key.maxErrorRatePercent) {
      alerts.push(
        createAlert(
          key.id,
          "error_rate",
          severityFromRatio(errorRate / key.maxErrorRatePercent),
          "Error rate outside expected range",
          `${key.label} is at ${errorRate.toFixed(2)}% errors in the last day, above the configured ${key.maxErrorRatePercent.toFixed(2)}% ceiling.`
        )
      );
    }

    const uniqueIps = new Set(eventsLast24h.map((event) => event.ipAddress));
    if (uniqueIps.size > key.maxIpChangesPer24h) {
      alerts.push(
        createAlert(
          key.id,
          "new_ip",
          severityFromRatio(uniqueIps.size / key.maxIpChangesPer24h),
          "High IP churn detected",
          `${key.label} was used from ${uniqueIps.size} IPs in 24h. Expected maximum is ${key.maxIpChangesPer24h}.`
        )
      );
    }

    const leakSignal = eventsLast24h.some((event) => event.metadata.publicRepoLeak === true);
    if (leakSignal) {
      alerts.push(
        createAlert(
          key.id,
          "leaked_key",
          "critical",
          "Potential key leak signal",
          `${key.label} activity indicates this key was used after a public leak event. Rotate immediately and revoke active sessions.`
        )
      );
    }
  }

  return alerts.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

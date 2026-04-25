export type Provider = "openai" | "stripe" | "aws" | "custom";

export type MonitoredKey = {
  id: string;
  label: string;
  provider: Provider;
  keyFingerprint: string;
  serviceAccount: string;
  createdAt: string;
  thresholdPerHour: number;
  thresholdPerDay: number;
  maxIpChangesPer24h: number;
  maxErrorRatePercent: number;
  enabled: boolean;
};

export type UsageEvent = {
  id: string;
  keyId: string;
  provider: Provider;
  timestamp: string;
  requestCount: number;
  errorCount: number;
  estimatedCostUsd: number;
  ipAddress: string;
  userAgent: string;
  source: "webhook" | "api" | "seed";
  metadata: Record<string, string | number | boolean | null>;
};

export type AlertSeverity = "low" | "medium" | "high" | "critical";

export type AlertType =
  | "usage_spike"
  | "cost_spike"
  | "new_ip"
  | "error_rate"
  | "threshold_breach"
  | "leaked_key";

export type Alert = {
  id: string;
  keyId: string;
  severity: AlertSeverity;
  type: AlertType;
  title: string;
  description: string;
  createdAt: string;
  acknowledged: boolean;
};

export type PurchaseRecord = {
  email: string;
  provider: "stripe";
  sessionId: string;
  customerId: string | null;
  createdAt: string;
};

export type UsagePoint = {
  hour: string;
  requests: number;
  errors: number;
  costUsd: number;
};

export type KeySummary = MonitoredKey & {
  status: "healthy" | "watch" | "critical";
  requestsLastHour: number;
  requestsLast24h: number;
  errorsLast24h: number;
  costLast24h: number;
  uniqueIpsLast24h: number;
  activeAlerts: number;
};

export type DashboardSnapshot = {
  keys: KeySummary[];
  alerts: Alert[];
  usageSeries: UsagePoint[];
  generatedAt: string;
};

export type StoreData = {
  keys: MonitoredKey[];
  usageEvents: UsageEvent[];
  alerts: Alert[];
  purchases: PurchaseRecord[];
};

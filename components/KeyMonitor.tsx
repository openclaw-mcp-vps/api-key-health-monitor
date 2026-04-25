"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, AlertTriangle, ShieldCheck, ShieldX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCompactNumber, formatCurrency } from "@/lib/utils";
import { type KeySummary, type Provider } from "@/lib/types";

type ApiSnapshot = {
  keys: KeySummary[];
};

type NewKeyState = {
  label: string;
  provider: Provider;
  keyFingerprint: string;
  serviceAccount: string;
  thresholdPerHour: string;
  thresholdPerDay: string;
  maxIpChangesPer24h: string;
  maxErrorRatePercent: string;
};

const defaultKeyState: NewKeyState = {
  label: "",
  provider: "custom",
  keyFingerprint: "",
  serviceAccount: "",
  thresholdPerHour: "600",
  thresholdPerDay: "12000",
  maxIpChangesPer24h: "4",
  maxErrorRatePercent: "2"
};

function statusTone(status: KeySummary["status"]) {
  if (status === "critical") {
    return "critical";
  }

  if (status === "watch") {
    return "watch";
  }

  return "healthy";
}

export default function KeyMonitor({ initialKeys }: { initialKeys: KeySummary[] }) {
  const [keys, setKeys] = useState<KeySummary[]>(initialKeys);
  const [formState, setFormState] = useState<NewKeyState>(defaultKeyState);
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeCount = useMemo(() => keys.filter((key) => key.enabled).length, [keys]);

  const refresh = async () => {
    setIsRefreshing(true);

    try {
      const response = await fetch("/api/keys", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Failed to refresh key health.");
      }

      const payload = (await response.json()) as ApiSnapshot;
      setKeys(payload.keys);
      setError(null);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Unable to refresh key data.");
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      void refresh();
    }, 30_000);

    return () => clearInterval(interval);
  }, []);

  const submitNewKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);

    try {
      const response = await fetch("/api/keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...formState,
          thresholdPerHour: Number(formState.thresholdPerHour),
          thresholdPerDay: Number(formState.thresholdPerDay),
          maxIpChangesPer24h: Number(formState.maxIpChangesPer24h),
          maxErrorRatePercent: Number(formState.maxErrorRatePercent)
        })
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Failed to add key.");
      }

      setFormState(defaultKeyState);
      await refresh();
      setError(null);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "Failed to create key.");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleKey = async (keyId: string, enabled: boolean) => {
    try {
      const response = await fetch("/api/keys", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ keyId, enabled })
      });

      if (!response.ok) {
        throw new Error("Failed to update key state.");
      }

      setKeys((current) =>
        current.map((key) => (key.id === keyId ? { ...key, enabled } : key))
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Could not update key state.");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-slate-50">
              <Activity className="h-5 w-5 text-cyan-300" />
              Key Monitor
            </CardTitle>
            <CardDescription>
              {activeCount} active keys across {keys.length} monitored credentials.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => void refresh()}>
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {keys.map((key) => (
            <div
              key={key.id}
              className="grid gap-3 rounded-lg border border-[#253246] bg-[#0f1622] p-4 lg:grid-cols-[1.2fr_1fr_auto]"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-100">{key.label}</p>
                  <Badge tone={statusTone(key.status)}>{key.status}</Badge>
                  <Badge tone="neutral">{key.provider.toUpperCase()}</Badge>
                  {!key.enabled ? <Badge tone="watch">disabled</Badge> : null}
                </div>
                <p className="text-xs text-slate-400">
                  Fingerprint {key.keyFingerprint} · Service account {key.serviceAccount}
                </p>
                <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                  <span>{formatCompactNumber(key.requestsLastHour)} req/hr</span>
                  <span>{formatCompactNumber(key.requestsLast24h)} req/24h</span>
                  <span>{key.errorsLast24h} errors</span>
                  <span>{formatCurrency(key.costLast24h)} cost/24h</span>
                  <span>{key.uniqueIpsLast24h} unique IPs</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-400">
                <span>Hourly cap</span>
                <span className="text-right text-slate-200">
                  {formatCompactNumber(key.thresholdPerHour)}
                </span>
                <span>Daily cap</span>
                <span className="text-right text-slate-200">
                  {formatCompactNumber(key.thresholdPerDay)}
                </span>
                <span>Max IP changes</span>
                <span className="text-right text-slate-200">{key.maxIpChangesPer24h}</span>
                <span>Max error rate</span>
                <span className="text-right text-slate-200">{key.maxErrorRatePercent}%</span>
              </div>

              <div className="flex items-center justify-end">
                {key.enabled ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void toggleKey(key.id, false)}
                  >
                    <ShieldX className="mr-2 h-4 w-4" />
                    Pause Key
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void toggleKey(key.id, true)}
                  >
                    <ShieldCheck className="mr-2 h-4 w-4" />
                    Resume Key
                  </Button>
                )}
              </div>
            </div>
          ))}

          {keys.length === 0 ? (
            <p className="rounded-md border border-dashed border-[#2c3749] px-4 py-8 text-center text-sm text-slate-400">
              No keys are monitored yet. Add one below to start collecting usage telemetry.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-slate-50">Add a key to monitor</CardTitle>
          <CardDescription>
            Define provider thresholds so anomaly detection can model expected traffic and security posture.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4 md:grid-cols-2" onSubmit={submitNewKey}>
            <div className="space-y-2">
              <Label htmlFor="label">Key label</Label>
              <Input
                id="label"
                placeholder="OpenAI staging"
                value={formState.label}
                onChange={(event) => setFormState((state) => ({ ...state, label: event.target.value }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="provider">Provider</Label>
              <select
                id="provider"
                value={formState.provider}
                onChange={(event) =>
                  setFormState((state) => ({
                    ...state,
                    provider: event.target.value as Provider
                  }))
                }
                className="h-10 w-full rounded-md border border-[#2a364a] bg-[#0f1724] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
              >
                <option value="openai">OpenAI</option>
                <option value="stripe">Stripe</option>
                <option value="aws">AWS</option>
                <option value="custom">Custom service</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fingerprint">Fingerprint / last chars</Label>
              <Input
                id="fingerprint"
                placeholder="sk-...A1B2"
                value={formState.keyFingerprint}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, keyFingerprint: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="account">Service account</Label>
              <Input
                id="account"
                placeholder="worker@production"
                value={formState.serviceAccount}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, serviceAccount: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="threshold-hour">Hourly request threshold</Label>
              <Input
                id="threshold-hour"
                type="number"
                min={10}
                value={formState.thresholdPerHour}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, thresholdPerHour: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="threshold-day">Daily request threshold</Label>
              <Input
                id="threshold-day"
                type="number"
                min={100}
                value={formState.thresholdPerDay}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, thresholdPerDay: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="max-ip">Max unique IPs (24h)</Label>
              <Input
                id="max-ip"
                type="number"
                min={1}
                value={formState.maxIpChangesPer24h}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, maxIpChangesPer24h: event.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="max-errors">Max error rate (%)</Label>
              <Input
                id="max-errors"
                type="number"
                min={0.1}
                step={0.1}
                value={formState.maxErrorRatePercent}
                onChange={(event) =>
                  setFormState((state) => ({ ...state, maxErrorRatePercent: event.target.value }))
                }
                required
              />
            </div>

            <div className="md:col-span-2">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : "Start Monitoring"}
              </Button>
            </div>
          </form>

          {error ? (
            <div className="mt-4 flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4" />
              <p>{error}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

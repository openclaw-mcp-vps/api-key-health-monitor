"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, CheckCircle2, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type Alert } from "@/lib/types";

type AlertsResponse = {
  alerts: Alert[];
};

const severityTone: Record<Alert["severity"], "neutral" | "watch" | "critical"> = {
  low: "neutral",
  medium: "watch",
  high: "critical",
  critical: "critical"
};

export default function AlertsPanel({ initialAlerts }: { initialAlerts: Alert[] }) {
  const [alerts, setAlerts] = useState<Alert[]>(initialAlerts);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/alerts", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Could not load alerts.");
      }

      const payload = (await response.json()) as AlertsResponse;
      setAlerts(payload.alerts);
    } catch {
      // Keep existing alerts in UI if refresh fails.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      void refresh();
    }, 20_000);

    return () => clearInterval(interval);
  }, []);

  const openAlerts = useMemo(
    () => alerts.filter((alert) => !alert.acknowledged),
    [alerts]
  );

  const updateAlertState = async (alertId: string, acknowledged: boolean) => {
    const response = await fetch("/api/alerts", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ id: alertId, acknowledged })
    });

    if (response.ok) {
      setAlerts((current) =>
        current.map((alert) => (alert.id === alertId ? { ...alert, acknowledged } : alert))
      );
    }
  };

  const acknowledgeAll = async () => {
    const response = await fetch("/api/alerts", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ acknowledgeAll: true })
    });

    if (response.ok) {
      setAlerts((current) => current.map((alert) => ({ ...alert, acknowledged: true })));
    }
  };

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-slate-50">
            <Bell className="h-5 w-5 text-cyan-300" />
            Security Alerts
          </CardTitle>
          <CardDescription>
            {openAlerts.length} open anomalies require action.
          </CardDescription>
        </div>

        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => void refresh()}>
            {loading ? "Refreshing..." : "Refresh"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => void acknowledgeAll()}>
            Mark all read
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {alerts.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#2c3749] p-5 text-sm text-slate-400">
            No alerts right now. New detections will appear here in real time.
          </div>
        ) : null}

        {alerts.map((alert) => (
          <div
            key={alert.id}
            className="rounded-lg border border-[#253246] bg-[#0f1622] p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={severityTone[alert.severity]}>{alert.severity}</Badge>
                  <Badge tone="neutral">{alert.type.replaceAll("_", " ")}</Badge>
                  {alert.acknowledged ? <Badge tone="healthy">acknowledged</Badge> : null}
                </div>
                <p className="text-sm font-semibold text-slate-100">{alert.title}</p>
                <p className="text-sm text-slate-300">{alert.description}</p>
                <p className="text-xs text-slate-500">
                  {new Date(alert.createdAt).toLocaleString()}
                </p>
              </div>

              <div>
                {alert.acknowledged ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void updateAlertState(alert.id, false)}
                  >
                    Reopen
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void updateAlertState(alert.id, true)}
                  >
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Acknowledge
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}

        {openAlerts.some((alert) => alert.severity === "critical") ? (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4" />
            <p>
              Critical alerts are active. Rotate affected API keys and revoke any compromised credentials immediately.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

import { AlertTriangle, KeyRound, ShieldCheck, Wallet } from "lucide-react";
import { redirect } from "next/navigation";

import AlertsPanel from "@/components/AlertsPanel";
import KeyMonitor from "@/components/KeyMonitor";
import LogoutButton from "@/components/LogoutButton";
import UsageChart from "@/components/UsageChart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerAccessEmail } from "@/lib/auth";
import { getDashboardSnapshot } from "@/lib/database";
import { formatCurrency } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const accessEmail = await getServerAccessEmail();

  if (!accessEmail) {
    redirect("/");
  }

  const snapshot = await getDashboardSnapshot();

  const totalRequests24h = snapshot.keys.reduce((acc, key) => acc + key.requestsLast24h, 0);
  const totalCost24h = snapshot.keys.reduce((acc, key) => acc + key.costLast24h, 0);
  const criticalAlerts = snapshot.alerts.filter(
    (alert) => !alert.acknowledged && (alert.severity === "high" || alert.severity === "critical")
  ).length;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-3 rounded-xl border border-[#273244] bg-[#111823] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">API Key Security Dashboard</h1>
            <Badge tone="watch">Paid Access</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Signed in as {accessEmail}. Live anomaly detection refreshes every 20-30 seconds.
          </p>
        </div>

        <LogoutButton />
      </header>

      <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm text-slate-300">Requests (24h)</CardTitle>
            <KeyRound className="h-4 w-4 text-cyan-300" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-slate-100">{totalRequests24h.toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm text-slate-300">Estimated Cost (24h)</CardTitle>
            <Wallet className="h-4 w-4 text-amber-300" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-slate-100">{formatCurrency(totalCost24h)}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm text-slate-300">Monitored Keys</CardTitle>
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-slate-100">{snapshot.keys.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm text-slate-300">Critical Alerts</CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-300" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-slate-100">{criticalAlerts}</p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <UsageChart initialSeries={snapshot.usageSeries} />

        <div className="grid gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <KeyMonitor initialKeys={snapshot.keys} />
          </div>
          <div className="xl:col-span-1">
            <AlertsPanel initialAlerts={snapshot.alerts} />
          </div>
        </div>
      </section>
    </main>
  );
}

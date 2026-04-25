"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type UsagePoint } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

type SnapshotResponse = {
  usageSeries: UsagePoint[];
};

function formatHourLabel(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: "numeric" });
}

export default function UsageChart({ initialSeries }: { initialSeries: UsagePoint[] }) {
  const [series, setSeries] = useState<UsagePoint[]>(initialSeries);

  useEffect(() => {
    const refresh = async () => {
      const response = await fetch("/api/keys", { cache: "no-store" });
      if (!response.ok) {
        return;
      }

      const payload = (await response.json()) as SnapshotResponse;
      setSeries(payload.usageSeries);
    };

    const interval = setInterval(() => {
      void refresh();
    }, 20_000);

    return () => clearInterval(interval);
  }, []);

  const latest = series[series.length - 1];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-slate-50">Usage Pulse (Last 24 Hours)</CardTitle>
        <CardDescription>
          {latest
            ? `${latest.requests.toLocaleString()} requests and ${formatCurrency(latest.costUsd)} cost in the latest hour.`
            : "Waiting for usage data."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#1f2a3a" strokeDasharray="3 3" />
              <XAxis
                dataKey="hour"
                tickFormatter={formatHourLabel}
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                stroke="#334155"
              />
              <YAxis yAxisId="requests" tick={{ fill: "#94a3b8", fontSize: 12 }} stroke="#334155" />
              <YAxis
                yAxisId="cost"
                orientation="right"
                tickFormatter={(value) => `$${value}`}
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                stroke="#334155"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f1724",
                  border: "1px solid #273244",
                  borderRadius: 8,
                  color: "#e2e8f0"
                }}
                labelFormatter={(label) => new Date(label).toLocaleString()}
                formatter={(value: number, name) => {
                  if (name === "costUsd") {
                    return [formatCurrency(value), "Cost"];
                  }

                  if (name === "requests") {
                    return [value.toLocaleString(), "Requests"];
                  }

                  return [value.toLocaleString(), "Errors"];
                }}
              />
              <Legend />
              <Line
                yAxisId="requests"
                type="monotone"
                dataKey="requests"
                stroke="#22d3ee"
                strokeWidth={2.5}
                dot={false}
                name="Requests"
              />
              <Line
                yAxisId="requests"
                type="monotone"
                dataKey="errors"
                stroke="#fb7185"
                strokeWidth={2}
                dot={false}
                name="Errors"
              />
              <Line
                yAxisId="cost"
                type="monotone"
                dataKey="costUsd"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
                name="Cost"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getRequestAccessEmail } from "@/lib/auth";
import {
  acknowledgeAlert,
  acknowledgeAllAlerts,
  getAlerts,
  getMonitoredKeys,
  runAnomalyDetection
} from "@/lib/database";
import { sendAlertNotifications } from "@/lib/notifications";

export const runtime = "nodejs";

const updateAlertSchema = z.object({
  id: z.string().optional(),
  acknowledged: z.boolean().optional(),
  acknowledgeAll: z.boolean().optional()
});

function unauthorized() {
  return NextResponse.json({ error: "Paid access is required." }, { status: 401 });
}

export async function GET(request: NextRequest) {
  const accessEmail = getRequestAccessEmail(request);
  if (!accessEmail) {
    return unauthorized();
  }

  const freshAlerts = await runAnomalyDetection();
  if (freshAlerts.length > 0) {
    const keys = await getMonitoredKeys();
    await sendAlertNotifications(freshAlerts, keys);
  }

  const alerts = await getAlerts();

  return NextResponse.json({
    alerts: alerts.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  });
}

export async function PATCH(request: NextRequest) {
  const accessEmail = getRequestAccessEmail(request);
  if (!accessEmail) {
    return unauthorized();
  }

  const body = await request.json().catch(() => null);
  const parsed = updateAlertSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid alert update payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.acknowledgeAll) {
    await acknowledgeAllAlerts();
    return NextResponse.json({ ok: true });
  }

  if (!parsed.data.id || typeof parsed.data.acknowledged !== "boolean") {
    return NextResponse.json(
      { error: "Provide id and acknowledged, or set acknowledgeAll=true." },
      { status: 400 }
    );
  }

  const alert = await acknowledgeAlert(parsed.data.id, parsed.data.acknowledged);

  if (!alert) {
    return NextResponse.json({ error: "Alert not found" }, { status: 404 });
  }

  return NextResponse.json({ alert });
}

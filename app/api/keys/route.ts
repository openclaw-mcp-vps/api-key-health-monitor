import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getRequestAccessEmail } from "@/lib/auth";
import {
  addMonitoredKey,
  getDashboardSnapshot,
  getMonitoredKeys,
  runAnomalyDetection,
  setKeyEnabledState
} from "@/lib/database";
import { sendAlertNotifications } from "@/lib/notifications";

export const runtime = "nodejs";

const createKeySchema = z.object({
  label: z.string().trim().min(2).max(60),
  provider: z.enum(["openai", "stripe", "aws", "custom"]),
  keyFingerprint: z.string().trim().min(4).max(40),
  serviceAccount: z.string().trim().min(2).max(80),
  thresholdPerHour: z.coerce.number().int().min(10).max(1_000_000),
  thresholdPerDay: z.coerce.number().int().min(100).max(10_000_000),
  maxIpChangesPer24h: z.coerce.number().int().min(1).max(100),
  maxErrorRatePercent: z.coerce.number().min(0.1).max(100)
});

const updateKeySchema = z.object({
  keyId: z.string().min(1),
  enabled: z.boolean()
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

  const snapshot = await getDashboardSnapshot();

  return NextResponse.json(snapshot);
}

export async function POST(request: NextRequest) {
  const accessEmail = getRequestAccessEmail(request);
  if (!accessEmail) {
    return unauthorized();
  }

  const body = await request.json().catch(() => null);
  const parsed = createKeySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid key definition", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const key = await addMonitoredKey(parsed.data);

  return NextResponse.json({ key }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const accessEmail = getRequestAccessEmail(request);
  if (!accessEmail) {
    return unauthorized();
  }

  const body = await request.json().catch(() => null);
  const parsed = updateKeySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid key state payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updatedKey = await setKeyEnabledState(parsed.data.keyId, parsed.data.enabled);

  if (!updatedKey) {
    return NextResponse.json({ error: "Key not found" }, { status: 404 });
  }

  return NextResponse.json({ key: updatedKey });
}

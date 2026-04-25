import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { ingestUsageEvents, recordPurchase, runAnomalyDetection, getMonitoredKeys } from "@/lib/database";
import { normalizeAwsWebhook } from "@/lib/integrations/aws";
import { normalizeOpenAIWebhook } from "@/lib/integrations/openai";
import {
  normalizeStripePurchase,
  normalizeStripeUsage,
  verifyStripeEvent
} from "@/lib/integrations/stripe";
import { sendAlertNotifications } from "@/lib/notifications";

export const runtime = "nodejs";

const openAIWebhookSchema = z.object({
  keyId: z.string().optional(),
  timestamp: z.string().datetime().optional(),
  requestCount: z.coerce.number().int().min(0),
  errorCount: z.coerce.number().int().min(0).optional(),
  estimatedCostUsd: z.coerce.number().min(0).optional(),
  ipAddress: z.string().optional(),
  endpoint: z.string().optional(),
  model: z.string().optional()
});

const awsWebhookSchema = z.object({
  keyId: z.string().optional(),
  timestamp: z.string().datetime().optional(),
  requestCount: z.coerce.number().int().min(0),
  errorCount: z.coerce.number().int().min(0).optional(),
  estimatedCostUsd: z.coerce.number().min(0).optional(),
  ipAddress: z.string().optional(),
  endpoint: z.string().optional()
});

function isAuthorizedWebhook(request: NextRequest) {
  const expected = process.env.WEBHOOK_SHARED_SECRET;
  if (!expected) {
    return true;
  }

  const incoming = request.headers.get("x-webhook-token");
  return incoming === expected;
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedWebhook(request)) {
    return NextResponse.json({ error: "Invalid webhook token" }, { status: 401 });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  const providerHeader = request.headers.get("x-provider")?.toLowerCase();
  const stripeSignature = request.headers.get("stripe-signature");

  if (stripeSignature || providerHeader === "stripe") {
    const stripeEvent = verifyStripeEvent(rawBody, stripeSignature);

    if (!stripeEvent) {
      return NextResponse.json({ error: "Stripe signature verification failed" }, { status: 400 });
    }

    const purchase = normalizeStripePurchase(stripeEvent);
    if (purchase) {
      await recordPurchase(purchase);
    }

    const usageEvents = normalizeStripeUsage(stripeEvent);
    await ingestUsageEvents(usageEvents);

    const freshAlerts = await runAnomalyDetection({
      keyIds: [...new Set(usageEvents.map((event) => event.keyId))]
    });

    if (freshAlerts.length > 0) {
      const keys = await getMonitoredKeys();
      await sendAlertNotifications(freshAlerts, keys);
    }

    return NextResponse.json({
      received: true,
      provider: "stripe",
      usageEvents: usageEvents.length,
      purchaseRecorded: Boolean(purchase)
    });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Webhook payload must be valid JSON" }, { status: 400 });
  }

  if (providerHeader === "openai") {
    const parsed = openAIWebhookSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid OpenAI webhook payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const usageEvent = normalizeOpenAIWebhook(parsed.data);
    await ingestUsageEvents([usageEvent]);

    const freshAlerts = await runAnomalyDetection({ keyIds: [usageEvent.keyId] });
    if (freshAlerts.length > 0) {
      const keys = await getMonitoredKeys();
      await sendAlertNotifications(freshAlerts, keys);
    }

    return NextResponse.json({
      received: true,
      provider: "openai",
      usageEvents: 1,
      alertsTriggered: freshAlerts.length
    });
  }

  if (providerHeader === "aws") {
    const parsed = awsWebhookSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid AWS webhook payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const usageEvent = normalizeAwsWebhook(parsed.data);
    await ingestUsageEvents([usageEvent]);

    const freshAlerts = await runAnomalyDetection({ keyIds: [usageEvent.keyId] });
    if (freshAlerts.length > 0) {
      const keys = await getMonitoredKeys();
      await sendAlertNotifications(freshAlerts, keys);
    }

    return NextResponse.json({
      received: true,
      provider: "aws",
      usageEvents: 1,
      alertsTriggered: freshAlerts.length
    });
  }

  return NextResponse.json(
    {
      error:
        "Unknown provider. Set x-provider header to openai, aws, or stripe."
    },
    { status: 400 }
  );
}

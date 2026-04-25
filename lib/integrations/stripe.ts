import { randomUUID } from "node:crypto";

import Stripe from "stripe";

import { type PurchaseRecord, type UsageEvent } from "@/lib/types";

const FALLBACK_WEBHOOK_VERIFY_KEY = "sk_test_webhook_verification_only";

export function createStripeClient(secretKey = process.env.STRIPE_SECRET_KEY) {
  if (!secretKey) {
    return null;
  }

  return new Stripe(secretKey);
}

export function verifyStripeEvent(rawBody: Buffer, signature: string | null) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret || !signature) {
    return null;
  }

  const client = createStripeClient(
    process.env.STRIPE_SECRET_KEY ?? FALLBACK_WEBHOOK_VERIFY_KEY
  );
  if (!client) {
    return null;
  }

  try {
    return client.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return null;
  }
}

export function normalizeStripeUsage(event: Stripe.Event): UsageEvent[] {
  const timestamp = new Date(event.created * 1000).toISOString();

  if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
    const object = event.data.object as Stripe.PaymentIntent;
    const amount = object.amount_received > 0 ? object.amount_received : object.amount;
    const cost = Number((amount / 100).toFixed(2));

    return [
      {
        id: randomUUID(),
        keyId: "key_stripe_billing",
        provider: "stripe",
        timestamp,
        requestCount: 1,
        errorCount: event.type === "payment_intent.payment_failed" ? 1 : 0,
        estimatedCostUsd: Number((cost * 0.01).toFixed(4)),
        ipAddress: "0.0.0.0",
        userAgent: "stripe/webhook",
        source: "webhook",
        metadata: {
          eventType: event.type,
          paymentIntentId: object.id,
          currency: object.currency,
          amount
        }
      }
    ];
  }

  if (event.type === "charge.refunded") {
    const object = event.data.object as Stripe.Charge;

    return [
      {
        id: randomUUID(),
        keyId: "key_stripe_billing",
        provider: "stripe",
        timestamp,
        requestCount: 1,
        errorCount: 0,
        estimatedCostUsd: 0,
        ipAddress: "0.0.0.0",
        userAgent: "stripe/webhook",
        source: "webhook",
        metadata: {
          eventType: event.type,
          chargeId: object.id,
          refundAmount: object.amount_refunded
        }
      }
    ];
  }

  return [];
}

export function normalizeStripePurchase(event: Stripe.Event): PurchaseRecord | null {
  if (event.type !== "checkout.session.completed") {
    return null;
  }

  const checkout = event.data.object as Stripe.Checkout.Session;
  const email = checkout.customer_details?.email ?? checkout.customer_email;

  if (!email) {
    return null;
  }

  return {
    email,
    provider: "stripe",
    sessionId: checkout.id,
    customerId: typeof checkout.customer === "string" ? checkout.customer : null,
    createdAt: new Date(event.created * 1000).toISOString()
  };
}

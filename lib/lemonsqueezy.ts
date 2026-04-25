import crypto from "node:crypto";

import * as lemon from "@lemonsqueezy/lemonsqueezy.js";

export function configureLemonSqueezy() {
  const apiKey = process.env.LEMONSQUEEZY_API_KEY;
  if (!apiKey) {
    return false;
  }

  if ("lemonSqueezySetup" in lemon && typeof lemon.lemonSqueezySetup === "function") {
    lemon.lemonSqueezySetup({ apiKey });
    return true;
  }

  return false;
}

export function verifyLemonSqueezyWebhook(rawBody: Buffer, signature: string | null) {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!secret || !signature) {
    return false;
  }

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

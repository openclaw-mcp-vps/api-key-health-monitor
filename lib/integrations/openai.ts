import { randomUUID } from "node:crypto";

import OpenAI from "openai";

import { type UsageEvent } from "@/lib/types";

export function createOpenAIClient() {
  const apiKey = process.env.OPENAI_ADMIN_KEY;
  if (!apiKey) {
    return null;
  }

  return new OpenAI({ apiKey });
}

export async function fetchOpenAIUsage(options?: {
  keyId?: string;
  startTime?: number;
  endTime?: number;
}): Promise<UsageEvent[]> {
  const apiKey = process.env.OPENAI_ADMIN_KEY;
  if (!apiKey) {
    return [];
  }

  const endTime = options?.endTime ?? Math.floor(Date.now() / 1000);
  const startTime = options?.startTime ?? endTime - 60 * 60;

  const params = new URLSearchParams({
    start_time: String(startTime),
    end_time: String(endTime),
    bucket_width: "1h"
  });

  const response = await fetch(
    `https://api.openai.com/v1/organization/usage/completions?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      cache: "no-store"
    }
  );

  if (!response.ok) {
    return [];
  }

  const payload = (await response.json()) as {
    data?: Array<{
      start_time?: number;
      input_tokens?: number;
      output_tokens?: number;
      num_requests?: number;
      input_cached_tokens?: number;
    }>;
  };

  const keyId = options?.keyId ?? "key_openai_prod";

  return (payload.data ?? []).map((item) => {
    const requests = item.num_requests ?? 0;
    const inputTokens = item.input_tokens ?? 0;
    const outputTokens = item.output_tokens ?? 0;
    const estimatedCostUsd = Number(
      ((inputTokens / 1_000_000) * 2.5 + (outputTokens / 1_000_000) * 10).toFixed(4)
    );

    return {
      id: randomUUID(),
      keyId,
      provider: "openai",
      timestamp: new Date((item.start_time ?? endTime) * 1000).toISOString(),
      requestCount: requests,
      errorCount: 0,
      estimatedCostUsd,
      ipAddress: "0.0.0.0",
      userAgent: "openai/usage-api",
      source: "api",
      metadata: {
        inputTokens,
        outputTokens,
        cachedTokens: item.input_cached_tokens ?? 0
      }
    } satisfies UsageEvent;
  });
}

export type OpenAIWebhookPayload = {
  keyId?: string;
  timestamp?: string;
  requestCount: number;
  errorCount?: number;
  estimatedCostUsd?: number;
  ipAddress?: string;
  endpoint?: string;
  model?: string;
};

export function normalizeOpenAIWebhook(payload: OpenAIWebhookPayload): UsageEvent {
  return {
    id: randomUUID(),
    keyId: payload.keyId ?? "key_openai_prod",
    provider: "openai",
    timestamp: payload.timestamp ?? new Date().toISOString(),
    requestCount: payload.requestCount,
    errorCount: payload.errorCount ?? 0,
    estimatedCostUsd: payload.estimatedCostUsd ?? 0,
    ipAddress: payload.ipAddress ?? "0.0.0.0",
    userAgent: "openai/custom-webhook",
    source: "webhook",
    metadata: {
      endpoint: payload.endpoint ?? "/v1/chat/completions",
      model: payload.model ?? "unknown"
    }
  };
}

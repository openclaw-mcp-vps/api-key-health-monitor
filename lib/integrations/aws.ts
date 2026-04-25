import { randomUUID } from "node:crypto";

import AWS from "aws-sdk";

import { type UsageEvent } from "@/lib/types";

export function createCloudWatchClient() {
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    return null;
  }

  AWS.config.update({
    region: process.env.AWS_REGION ?? "us-east-1"
  });

  return new AWS.CloudWatch();
}

export async function fetchAwsApiGatewayUsage(options?: {
  keyId?: string;
  apiName?: string;
}): Promise<UsageEvent[]> {
  const cloudwatch = createCloudWatchClient();
  if (!cloudwatch) {
    return [];
  }

  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - 60 * 60 * 1000);

  const stats = await cloudwatch
    .getMetricStatistics({
      Namespace: "AWS/ApiGateway",
      MetricName: "Count",
      Dimensions: [
        {
          Name: "ApiName",
          Value: options?.apiName ?? "default"
        }
      ],
      StartTime: startTime,
      EndTime: endTime,
      Period: 300,
      Statistics: ["Sum"]
    })
    .promise();

  return (stats.Datapoints ?? []).map((point) => {
    const requestCount = Math.floor(point.Sum ?? 0);

    return {
      id: randomUUID(),
      keyId: options?.keyId ?? "key_aws_jobs",
      provider: "aws",
      timestamp: (point.Timestamp ?? endTime).toISOString(),
      requestCount,
      errorCount: 0,
      estimatedCostUsd: Number((requestCount * 0.0009).toFixed(4)),
      ipAddress: "0.0.0.0",
      userAgent: "aws/cloudwatch",
      source: "api",
      metadata: {
        unit: point.Unit ?? "Count",
        sampledAt: (point.Timestamp ?? endTime).toISOString()
      }
    };
  });
}

export type AwsWebhookPayload = {
  keyId?: string;
  timestamp?: string;
  requestCount: number;
  errorCount?: number;
  estimatedCostUsd?: number;
  ipAddress?: string;
  endpoint?: string;
};

export function normalizeAwsWebhook(payload: AwsWebhookPayload): UsageEvent {
  return {
    id: randomUUID(),
    keyId: payload.keyId ?? "key_aws_jobs",
    provider: "aws",
    timestamp: payload.timestamp ?? new Date().toISOString(),
    requestCount: payload.requestCount,
    errorCount: payload.errorCount ?? 0,
    estimatedCostUsd: payload.estimatedCostUsd ?? Number((payload.requestCount * 0.0009).toFixed(4)),
    ipAddress: payload.ipAddress ?? "0.0.0.0",
    userAgent: "aws/custom-webhook",
    source: "webhook",
    metadata: {
      endpoint: payload.endpoint ?? "/jobs/execute"
    }
  };
}

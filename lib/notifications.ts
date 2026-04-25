import nodemailer from "nodemailer";
import { WebClient } from "@slack/web-api";

import { type Alert, type MonitoredKey } from "@/lib/types";

function buildMessage(alert: Alert, key: MonitoredKey | undefined) {
  const keyLabel = key ? `${key.label} (${key.provider.toUpperCase()})` : alert.keyId;

  return {
    subject: `[API Key Health] ${alert.severity.toUpperCase()} - ${alert.title}`,
    text: `${alert.title}\n\nKey: ${keyLabel}\nSeverity: ${alert.severity}\nTime: ${new Date(alert.createdAt).toUTCString()}\n\n${alert.description}`
  };
}

export async function sendAlertNotifications(alerts: Alert[], keys: MonitoredKey[]) {
  if (alerts.length === 0) {
    return;
  }

  const emailTo = process.env.ALERT_EMAIL_TO;
  const slackToken = process.env.SLACK_BOT_TOKEN;
  const slackChannel = process.env.SLACK_CHANNEL_ID;

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM ?? "alerts@api-key-health-monitor.local";

  const notificationJobs: Promise<unknown>[] = [];

  if (emailTo && smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    for (const alert of alerts) {
      const message = buildMessage(
        alert,
        keys.find((key) => key.id === alert.keyId)
      );

      notificationJobs.push(
        transporter.sendMail({
          from: smtpFrom,
          to: emailTo,
          subject: message.subject,
          text: message.text
        })
      );
    }
  }

  if (slackToken && slackChannel) {
    const slackClient = new WebClient(slackToken);

    for (const alert of alerts) {
      const message = buildMessage(
        alert,
        keys.find((key) => key.id === alert.keyId)
      );

      notificationJobs.push(
        slackClient.chat.postMessage({
          channel: slackChannel,
          text: message.subject,
          blocks: [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*${message.subject}*\n${message.text.replace(/\n/g, "\n")}`
              }
            }
          ]
        })
      );
    }
  }

  if (notificationJobs.length > 0) {
    await Promise.allSettled(notificationJobs);
  }
}

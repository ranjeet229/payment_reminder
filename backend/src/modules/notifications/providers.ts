import { ProviderError } from "../../shared/errors";
import { env } from "../../config/env";

export interface NotificationMessage {
  userId: string;
  occurrenceId: string;
  email: string;
  phoneNumber: string | null;
  title: string;
  amount: number;
  currency: string;
  dueDate: Date;
}

export interface NotificationProvider {
  readonly name: string;
  readonly channel: "EMAIL" | "SMS";
  send(message: NotificationMessage): Promise<void>;
}

async function providerError(
  provider: string,
  response: Pick<Response, "status" | "text">,
): Promise<ProviderError> {
  const bodyText = await response.text();
  let providerCode: string | undefined;
  let providerMessage: string | undefined;
  if (bodyText) {
    try {
      const body = JSON.parse(bodyText) as {
        code?: unknown;
        message?: unknown;
      };
      if (typeof body.code === "number" || typeof body.code === "string") {
        providerCode = String(body.code);
      }
      if (typeof body.message === "string") {
        providerMessage = body.message.replace(/\+[1-9]\d{7,14}/g, "[phone]");
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  const permanent = response.status !== 429 && response.status < 500;
  return new ProviderError(
    `${provider} rejected the notification (HTTP ${response.status}${providerCode ? `, code ${providerCode}` : ""})${providerMessage ? `: ${providerMessage}` : ""}`,
    permanent,
  );
}

export class ResendEmailNotificationProvider
  implements NotificationProvider
{
  readonly name = "resend";
  readonly channel = "EMAIL" as const;

  async send(message: NotificationMessage): Promise<void> {
    if (!isEmailProviderConfigured()) {
      throw new ProviderError("Resend email delivery is not configured", true);
    }

    const dueDate = message.dueDate.toISOString().slice(0, 10);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL,
        to: [message.email],
        subject: `Payment reminder: ${message.title}`,
        text: [
          `This is a reminder for ${message.title}.`,
          `Amount: ${message.currency} ${message.amount.toFixed(2)}.`,
          `Due date: ${dueDate}.`,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw await providerError("Resend", response);
  }
}

export class TwilioSmsNotificationProvider implements NotificationProvider {
  readonly name = "twilio";
  readonly channel = "SMS" as const;

  async send(message: NotificationMessage): Promise<void> {
    if (!isSmsProviderConfigured()) {
      throw new ProviderError("Twilio SMS delivery is not configured", true);
    }
    if (!message.phoneNumber) {
      throw new ProviderError("No phone number is saved for SMS delivery", true);
    }

    const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
    const authorization = Buffer.from(
      `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`,
    ).toString("base64");
    const body = new URLSearchParams({
      From: env.TWILIO_FROM_NUMBER,
      To: message.phoneNumber,
      Body: `PayPing reminder: ${message.title} payment of ${message.currency} ${message.amount.toFixed(2)} is due ${message.dueDate.toISOString().slice(0, 10)}.`,
    });
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authorization}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw await providerError("Twilio", response);
  }
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL);
}

export function isSmsProviderConfigured(): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID &&
      env.TWILIO_AUTH_TOKEN &&
      env.TWILIO_FROM_NUMBER,
  );
}

export function getNotificationProvider(
  channel: NotificationProvider["channel"],
): NotificationProvider {
  return channel === "EMAIL"
    ? new ResendEmailNotificationProvider()
    : new TwilioSmsNotificationProvider();
}

export function isPermanentProviderError(error: unknown): boolean {
  if (error instanceof ProviderError) return error.permanent;
  return false;
}

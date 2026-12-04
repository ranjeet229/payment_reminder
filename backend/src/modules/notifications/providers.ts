import { log } from "../../shared/logger";
import { ProviderError } from "../../shared/errors";

export interface NotificationMessage {
  userId: string;
  occurrenceId: string;
  title: string;
  amount: number;
  currency: string;
  dueDate: Date;
}

export interface NotificationProvider {
  readonly name: string;
  readonly channel: "MOCK" | "EMAIL" | "PUSH";
  send(message: NotificationMessage): Promise<void>;
}

export interface EmailNotificationProvider extends NotificationProvider {
  readonly channel: "EMAIL";
}

export interface PushNotificationProvider extends NotificationProvider {
  readonly channel: "PUSH";
}

export class MockNotificationProvider implements NotificationProvider {
  readonly name = "mock";
  readonly channel = "MOCK" as const;

  async send(message: NotificationMessage): Promise<void> {
    log("info", "mock_notification", {
      userId: message.userId,
      occurrenceId: message.occurrenceId,
      title: message.title,
      dueDate: message.dueDate.toISOString(),
    });
  }
}

export function getNotificationProvider(): NotificationProvider {
  return new MockNotificationProvider();
}

export function isPermanentProviderError(error: unknown): boolean {
  if (error instanceof ProviderError) return error.permanent;
  return false;
}

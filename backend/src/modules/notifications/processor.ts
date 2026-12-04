import { Types } from "mongoose";
import { env } from "../../config/env";
import { InAppNotification } from "../../models/in-app-notification";
import { NotificationLog } from "../../models/notification-log";
import { Reminder } from "../../models/reminder";
import { ReminderOccurrence } from "../../models/reminder-occurrence";
import { User } from "../../models/user";
import { log } from "../../shared/logger";
import { publishNotificationChange } from "./stream";
import {
  getNotificationProvider,
  isPermanentProviderError,
  type NotificationProvider,
} from "./providers";

interface DeliveryFailure {
  channel: NotificationProvider["channel"];
  message: string;
  exhausted: boolean;
}

async function deliver(
  provider: NotificationProvider,
  message: Parameters<NotificationProvider["send"]>[0],
  occurrenceId: Types.ObjectId,
  userId: Types.ObjectId,
  attempt: number,
): Promise<DeliveryFailure | null> {
  const alreadyDelivered = await NotificationLog.exists({
    occurrenceId,
    channel: provider.channel,
    status: "SUCCESS",
  });
  if (alreadyDelivered) return null;

  try {
    await provider.send(message);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown notification error";
    const exhausted =
      attempt >= env.MAX_NOTIFICATION_ATTEMPTS ||
      isPermanentProviderError(error);
    await NotificationLog.create({
      occurrenceId,
      userId,
      channel: provider.channel,
      provider: provider.name,
      status: exhausted ? "FAILED" : "RETRYING",
      attempt,
      error: errorMessage,
    });
    log(exhausted ? "error" : "warn", "notification_attempt_failed", {
      occurrenceId: occurrenceId.toString(),
      channel: provider.channel,
      attempt,
      exhausted,
      error: errorMessage,
    });
    return { channel: provider.channel, message: errorMessage, exhausted };
  }

  await NotificationLog.create({
    occurrenceId,
    userId,
    channel: provider.channel,
    provider: provider.name,
    status: "SUCCESS",
    attempt,
  });
  return null;
}

export async function processOccurrence(
  occurrenceId: Types.ObjectId,
): Promise<void> {
  const occurrence = await ReminderOccurrence.findById(occurrenceId);
  if (!occurrence || occurrence.status !== "PROCESSING") return;
  const reminder = await Reminder.findOne({
    _id: occurrence.reminderId,
    userId: occurrence.userId,
    isActive: true,
    deletedAt: null,
  });
  if (!reminder) {
    await ReminderOccurrence.updateOne(
      { _id: occurrence._id, status: "PROCESSING" },
      { $set: { status: "CANCELLED", processingStartedAt: null } },
    );
    return;
  }

  const user = await User.findById(occurrence.userId)
    .select(
      "email notificationPreferences.inAppEnabled notificationPreferences.emailEnabled notificationPreferences.smsEnabled +phoneNumber",
    )
    .lean();
  if (user?.notificationPreferences.inAppEnabled) {
    const result = await InAppNotification.updateOne(
      { userId: occurrence.userId, occurrenceId: occurrence._id },
      {
        $setOnInsert: {
          reminderId: reminder._id,
          reminderTitle: reminder.title,
          amount: reminder.amount,
          currency: reminder.currency,
          dueDateKey: occurrence.dueDateKey,
        },
      },
      { upsert: true },
    );
    if (result.upsertedCount > 0) {
      publishNotificationChange(occurrence.userId.toString());
    }
  }

  const providers: NotificationProvider[] = [];
  if (user?.notificationPreferences.emailEnabled) {
    providers.push(getNotificationProvider("EMAIL"));
  }
  if (user?.notificationPreferences.smsEnabled) {
    providers.push(getNotificationProvider("SMS"));
  }

  const failures = (
    await Promise.all(
      providers.map((provider) =>
        deliver(
          provider,
          {
            userId: occurrence.userId.toString(),
            occurrenceId: occurrence._id.toString(),
            email: user?.email ?? "",
            phoneNumber: user?.phoneNumber ?? null,
            title: reminder.title,
            amount: reminder.amount,
            currency: reminder.currency,
            dueDate: occurrence.dueDate,
          },
          occurrence._id,
          occurrence.userId,
          occurrence.attemptCount,
        ),
      ),
    )
  ).filter((failure): failure is DeliveryFailure => failure !== null);

  if (failures.length > 0) {
    const exhausted = failures.some((failure) => failure.exhausted);
    const errorMessage = failures
      .map((failure) =>
        failures.length === 1
          ? failure.message
          : `${failure.channel}: ${failure.message}`,
      )
      .join("; ");
    const retryAt = new Date(
      Date.now() +
        Math.min(
          60 * 60_000,
          30_000 * 2 ** Math.max(0, occurrence.attemptCount - 1),
        ),
    );
    await ReminderOccurrence.updateOne(
      { _id: occurrence._id, status: "PROCESSING" },
      {
        $set: {
          status: exhausted ? "FAILED" : "PENDING",
          scheduledAt: exhausted ? occurrence.scheduledAt : retryAt,
          attemptCount: occurrence.attemptCount,
          processingStartedAt: null,
          lastError: errorMessage,
        },
      },
    );
    return;
  }

  await ReminderOccurrence.updateOne(
    { _id: occurrence._id, status: "PROCESSING" },
    {
      $set: {
        status: "SENT",
        sentAt: new Date(),
        attemptCount: occurrence.attemptCount,
        processingStartedAt: null,
        lastError: null,
      },
    },
  );
}

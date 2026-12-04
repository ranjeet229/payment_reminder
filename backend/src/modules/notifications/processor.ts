import { Types } from "mongoose";
import { env } from "../../config/env";
import { NotificationLog } from "../../models/notification-log";
import { Reminder } from "../../models/reminder";
import { ReminderOccurrence } from "../../models/reminder-occurrence";
import { log } from "../../shared/logger";
import { getNotificationProvider, isPermanentProviderError } from "./providers";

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

  const provider = getNotificationProvider();
  const attempt = occurrence.attemptCount;
  try {
    await provider.send({
      userId: occurrence.userId.toString(),
      occurrenceId: occurrence._id.toString(),
      title: reminder.title,
      amount: reminder.amount,
      currency: reminder.currency,
      dueDate: occurrence.dueDate,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown notification provider error";
    const exhausted =
      attempt >= env.MAX_NOTIFICATION_ATTEMPTS ||
      isPermanentProviderError(error);
    const retryAt = new Date(
      Date.now() + Math.min(60 * 60_000, 30_000 * 2 ** (attempt - 1)),
    );
    await NotificationLog.create({
      occurrenceId: occurrence._id,
      userId: occurrence.userId,
      channel: provider.channel,
      provider: provider.name,
      status: exhausted ? "FAILED" : "RETRYING",
      attempt,
      error: message,
    });
    await ReminderOccurrence.updateOne(
      { _id: occurrence._id, status: "PROCESSING" },
      {
        $set: {
          status: exhausted ? "FAILED" : "PENDING",
          scheduledAt: exhausted ? occurrence.scheduledAt : retryAt,
          attemptCount: attempt,
          processingStartedAt: null,
          lastError: message,
        },
      },
    );
    log(exhausted ? "error" : "warn", "notification_attempt_failed", {
      occurrenceId: occurrence._id.toString(),
      attempt,
      exhausted,
      error: message,
    });
    return;
  }

  await NotificationLog.create({
    occurrenceId: occurrence._id,
    userId: occurrence.userId,
    channel: provider.channel,
    provider: provider.name,
    status: "SUCCESS",
    attempt,
  });
  await ReminderOccurrence.updateOne(
    { _id: occurrence._id, status: "PROCESSING" },
    {
      $set: {
        status: "SENT",
        sentAt: new Date(),
        attemptCount: attempt,
        processingStartedAt: null,
        lastError: null,
      },
    },
  );
}

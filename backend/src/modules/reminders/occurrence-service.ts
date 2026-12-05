import { DateTime } from "luxon";
import { Types } from "mongoose";
import { env } from "../../config/env";
import { ReminderOccurrence } from "../../models/reminder-occurrence";
import type { RecurringReminder } from "./recurrence";
import { monthRange, scheduleForMonth } from "./recurrence";

const MISSED_SCHEDULE_GRACE_MS = 5 * 60_000;

type ReminderForScheduling = RecurringReminder & {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  isActive: boolean;
  deletedAt?: Date | null;
};

export async function generateOccurrences(
  reminder: ReminderForScheduling,
): Promise<void> {
  if (!reminder.isActive || reminder.deletedAt) return;
  const now = DateTime.now().setZone(reminder.timezone);
  const nowUtc = now.toUTC().toJSDate();
  const horizon = now.plus({ days: env.SCHEDULING_HORIZON_DAYS });
  for (const month of monthRange(now, horizon)) {
    const schedule = scheduleForMonth(reminder, month.year, month.month);
    const key = { reminderId: reminder._id, dueDateKey: schedule.dueDateKey };
    const existing = await ReminderOccurrence.findOne(key);
    if (
      schedule.scheduledAt.getTime() <
      nowUtc.getTime() - MISSED_SCHEDULE_GRACE_MS
    ) {
      if (existing?.status === "PENDING") {
        await ReminderOccurrence.updateOne(
          { _id: existing._id, status: "PENDING" },
          {
            $set: {
              status: "CANCELLED",
              processingStartedAt: null,
            },
          },
        );
      }
      continue;
    }
    if (!existing) {
      try {
        await ReminderOccurrence.create({
          ...key,
          userId: reminder.userId,
          ...schedule,
          status: "PENDING",
        });
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === 11000
        ))
          throw error;
      }
    } else if (existing.status === "CANCELLED") {
      await ReminderOccurrence.updateOne(
        { _id: existing._id, status: "CANCELLED" },
        {
          $set: {
            ...schedule,
            status: "PENDING",
            attemptCount: 0,
            sentAt: null,
            paidAt: null,
            snoozedUntil: null,
            lastError: null,
            processingStartedAt: null,
          },
        },
      );
    }
  }
}

export async function cancelFutureOccurrences(
  reminderId: Types.ObjectId,
  now = new Date(),
): Promise<void> {
  await ReminderOccurrence.updateMany(
    {
      reminderId,
      status: { $in: ["PENDING", "SNOOZED"] },
      dueDate: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
    { $set: { status: "CANCELLED", snoozedUntil: null } },
  );
}

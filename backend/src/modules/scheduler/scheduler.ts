import cron, { type ScheduledTask } from "node-cron";
import { DateTime } from "luxon";
import { Types } from "mongoose";
import { env } from "../../config/env";
import { Reminder } from "../../models/reminder";
import { ReminderOccurrence } from "../../models/reminder-occurrence";
import { log } from "../../shared/logger";
import { generateOccurrences } from "../reminders/occurrence-service";
import { processOccurrence } from "../notifications/processor";

let lastReminderId: Types.ObjectId | null = null;
let tickRunning = false;

export async function runSchedulerTick(): Promise<void> {
  if (tickRunning) return;
  tickRunning = true;
  try {
    const leaseExpiredBefore = new Date(
      Date.now() - env.PROCESSING_LEASE_SECONDS * 1000,
    );
    await ReminderOccurrence.updateMany(
      {
        status: "PROCESSING",
        processingStartedAt: { $lt: leaseExpiredBefore },
      },
      { $set: { status: "PENDING", processingStartedAt: null } },
    );

    let activeReminders = await Reminder.find({
      isActive: true,
      deletedAt: null,
      ...(lastReminderId ? { _id: { $gt: lastReminderId } } : {}),
    })
      .sort({ _id: 1 })
      .limit(500);
    if (activeReminders.length === 0 && lastReminderId) {
      lastReminderId = null;
      activeReminders = await Reminder.find({ isActive: true, deletedAt: null })
        .sort({ _id: 1 })
        .limit(500);
    }
    for (const reminder of activeReminders) {
      await generateOccurrences(reminder);
      lastReminderId = reminder._id;
    }

    for (let count = 0; count < 100; count += 1) {
      const currentTime = new Date();
      const due = await ReminderOccurrence.findOneAndUpdate(
        {
          status: { $in: ["PENDING", "SNOOZED"] },
          scheduledAt: { $lte: currentTime },
          $or: [
            { snoozedUntil: null },
            { snoozedUntil: { $lte: currentTime } },
          ],
        },
        {
          $set: { status: "PROCESSING", processingStartedAt: currentTime },
          $inc: { attemptCount: 1 },
        },
        { new: true, sort: { scheduledAt: 1 } },
      );
      if (!due) break;
      await processOccurrence(due._id);
    }
  } finally {
    tickRunning = false;
  }
}

export function startScheduler(): ScheduledTask | null {
  if (!env.SCHEDULER_ENABLED) return null;
  return cron.schedule(env.SCHEDULER_INTERVAL_CRON, () => {
    void runSchedulerTick().catch((error: unknown) =>
      log("error", "scheduler_tick_failed", {
        error:
          error instanceof Error ? error.message : "Unknown scheduler error",
        timestamp: DateTime.utc().toISO(),
      }),
    );
  });
}

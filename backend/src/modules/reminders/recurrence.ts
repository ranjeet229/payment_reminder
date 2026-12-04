import { DateTime } from "luxon";
import { AppError } from "../../shared/errors";

export interface RecurringReminder {
  dueDay: number;
  reminderDaysBefore: number;
  notificationTime: string;
  timezone: string;
}

export interface OccurrenceSchedule {
  dueDate: Date;
  dueDateKey: string;
  scheduledAt: Date;
}

export function scheduleForMonth(
  reminder: RecurringReminder,
  year: number,
  month: number,
): OccurrenceSchedule {
  const [hourText, minuteText] = reminder.notificationTime.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const monthStart = DateTime.fromObject(
    { year, month, day: 1 },
    { zone: reminder.timezone },
  );
  if (
    !monthStart.isValid ||
    !Number.isInteger(reminder.dueDay) ||
    reminder.dueDay < 1 ||
    reminder.dueDay > 31
  ) {
    throw new AppError(
      400,
      "INVALID_RECURRENCE",
      "Reminder date or timezone is invalid",
    );
  }
  const dueLocal = monthStart.set({
    day: Math.min(reminder.dueDay, monthStart.daysInMonth ?? 28),
  });
  const scheduledLocal = dueLocal
    .minus({ days: reminder.reminderDaysBefore })
    .set({ hour, minute, second: 0, millisecond: 0 });
  if (
    !scheduledLocal.isValid ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59
  ) {
    throw new AppError(
      400,
      "INVALID_RECURRENCE",
      "Reminder time or timezone is invalid",
    );
  }
  return {
    dueDate: dueLocal.startOf("day").toUTC().toJSDate(),
    dueDateKey: dueLocal.toFormat("yyyy-MM-dd"),
    scheduledAt: scheduledLocal.toUTC().toJSDate(),
  };
}

export function monthRange(
  start: DateTime,
  end: DateTime,
): Array<{ year: number; month: number }> {
  const months: Array<{ year: number; month: number }> = [];
  let cursor = start.startOf("month");
  const finalMonth = end.startOf("month");
  while (cursor <= finalMonth) {
    months.push({ year: cursor.year, month: cursor.month });
    cursor = cursor.plus({ months: 1 });
  }
  return months;
}

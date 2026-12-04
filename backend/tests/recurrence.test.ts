import { DateTime } from "luxon";
import { scheduleForMonth } from "../src/modules/reminders/recurrence";

describe("monthly occurrence calendar", () => {
  const reminder = {
    dueDay: 31,
    reminderDaysBefore: 1,
    notificationTime: "09:00",
    timezone: "Asia/Kolkata",
  };

  it("clamps day 31 to February's leap-day and month-end", () => {
    expect(scheduleForMonth(reminder, 2024, 2).dueDateKey).toBe("2024-02-29");
    expect(scheduleForMonth(reminder, 2023, 2).dueDateKey).toBe("2023-02-28");
  });

  it("uses the last day of a 30-day month and converts local time to UTC", () => {
    const schedule = scheduleForMonth(reminder, 2026, 4);
    expect(schedule.dueDateKey).toBe("2026-04-30");
    expect(
      DateTime.fromJSDate(schedule.scheduledAt, { zone: "utc" }).toISO(),
    ).toBe("2026-04-29T03:30:00.000Z");
  });

  it("applies timezone daylight-saving rules at the scheduled local time", () => {
    const schedule = scheduleForMonth(
      {
        ...reminder,
        dueDay: 15,
        reminderDaysBefore: 0,
        timezone: "America/New_York",
      },
      2026,
      7,
    );
    expect(
      DateTime.fromJSDate(schedule.scheduledAt, { zone: "utc" }).toISO(),
    ).toBe("2026-07-15T13:00:00.000Z");
  });
});

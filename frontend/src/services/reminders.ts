import type {
  ApiEnvelope,
  Occurrence,
  Reminder,
  ReminderHistory,
  ReminderList,
  ReminderCategory,
} from "../types";
import { api } from "./api";

export interface ReminderInput {
  title: string;
  category: ReminderCategory;
  amount: number;
  currency: string;
  dueDay: number;
  reminderDaysBefore: number;
  notificationTime: string;
  timezone: string;
}

export interface ReminderFilters {
  page?: number;
  limit?: number;
  search?: string;
  category?: ReminderCategory;
  isActive?: boolean;
  sortBy?: "createdAt" | "title" | "dueDay" | "amount";
  sortOrder?: "asc" | "desc";
}

export const remindersService = {
  async list(filters: ReminderFilters = {}) {
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== undefined && value !== ""),
    );
    const response = await api.get<ApiEnvelope<ReminderList>>("/reminders", {
      params,
    });
    return response.data.data;
  },
  async upcoming() {
    const response = await api.get<ApiEnvelope<Occurrence[]>>(
      "/reminders/upcoming",
    );
    return response.data.data;
  },
  async create(input: ReminderInput, idempotencyKey: string) {
    const response = await api.post<ApiEnvelope<Reminder>>("/reminders", input, {
      headers: { "Idempotency-Key": idempotencyKey },
    });
    return response.data.data;
  },
  async update(id: string, input: Partial<ReminderInput>) {
    const response = await api.patch<ApiEnvelope<Reminder>>(
      `/reminders/${id}`,
      input,
    );
    return response.data.data;
  },
  async setActive(id: string, isActive: boolean) {
    const response = await api.patch<ApiEnvelope<Reminder>>(
      `/reminders/${id}/status`,
      { isActive },
    );
    return response.data.data;
  },
  async remove(id: string) {
    const response = await api.delete<ApiEnvelope<{ id: string; deleted: boolean }>>(
      `/reminders/${id}`,
    );
    return response.data.data;
  },
  async markPaid(id: string, occurrenceId?: string) {
    const response = await api.post<ApiEnvelope<Occurrence>>(
      `/reminders/${id}/mark-paid`,
      occurrenceId ? { occurrenceId } : undefined,
    );
    return response.data.data;
  },
  async snooze(id: string, durationMinutes: number, occurrenceId?: string) {
    const response = await api.post<ApiEnvelope<Occurrence>>(
      `/reminders/${id}/snooze`,
      { durationMinutes, ...(occurrenceId ? { occurrenceId } : {}) },
    );
    return response.data.data;
  },
  async history(id: string) {
    const response = await api.get<ApiEnvelope<ReminderHistory>>(
      `/reminders/${id}/history`,
      { params: { limit: 100 } },
    );
    return response.data.data;
  },
};

export async function fetchAllReminders(): Promise<Reminder[]> {
  const reminders: Reminder[] = [];
  let page = 1;
  let pages = 1;
  do {
    const result = await remindersService.list({ page, limit: 100 });
    reminders.push(...result.items);
    pages = result.pagination.pages;
    page += 1;
  } while (page <= pages);
  return reminders;
}

export async function fetchPaymentHistory(): Promise<
  import("../types").PaymentHistoryRow[]
> {
  const reminders = await fetchAllReminders();
  const rows: import("../types").PaymentHistoryRow[] = [];
  const now = new Date();
  const batchSize = 8;
  for (let start = 0; start < reminders.length; start += batchSize) {
    const batch = reminders.slice(start, start + batchSize);
    const histories = await Promise.all(
      batch.map(async (reminder) => ({
        reminder,
        history: await remindersService.history(reminder._id),
      })),
    );
    for (const { reminder, history } of histories) {
      const notifications = new Map(
        history.notifications
          .slice()
          .reverse()
          .map((notification) => [notification.occurrenceId, notification]),
      );
      const today = dateKeyInTimezone(now, reminder.timezone);
      for (const occurrence of history.occurrences) {
        if (
          occurrence.dueDateKey > today &&
          ["PENDING", "PROCESSING", "SNOOZED"].includes(occurrence.status)
        ) {
          continue;
        }
        rows.push({
          reminder,
          occurrence,
          notification: notifications.get(occurrence._id),
        });
      }
    }
  }
  return rows.sort(
    (a, b) =>
      new Date(b.occurrence.dueDate).getTime() -
      new Date(a.occurrence.dueDate).getTime(),
  );
}

function dateKeyInTimezone(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error(`Unable to determine the current date in ${timezone}`);
  }
  return `${year}-${month}-${day}`;
}

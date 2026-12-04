export type ReminderCategory = "STAFF" | "BILL";
export type OccurrenceStatus =
  | "PENDING"
  | "PROCESSING"
  | "SENT"
  | "FAILED"
  | "CANCELLED"
  | "PAID"
  | "SNOOZED";

export interface Reminder {
  _id: string;
  title: string;
  category: ReminderCategory;
  amount: number;
  currency: string;
  dueDay: number;
  reminderDaysBefore: number;
  notificationTime: string;
  timezone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Occurrence {
  _id: string;
  reminderId: string | Pick<Reminder, "_id" | "title" | "category" | "amount" | "currency">;
  dueDate: string;
  dueDateKey: string;
  scheduledAt: string;
  status: OccurrenceStatus;
  attemptCount: number;
  sentAt: string | null;
  paidAt: string | null;
  snoozedUntil: string | null;
  lastError: string | null;
}

export interface NotificationLog {
  _id: string;
  occurrenceId: string;
  channel: "MOCK" | "EMAIL" | "PUSH";
  provider: string;
  status: "SUCCESS" | "RETRYING" | "FAILED";
  error?: string | null;
  timestamp: string;
}

export interface ReminderList {
  items: Reminder[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface ReminderHistory {
  occurrences: Occurrence[];
  notifications: NotificationLog[];
  pagination: { page: number; limit: number; total: number };
}

export interface PaymentHistoryRow {
  occurrence: Occurrence;
  reminder: Reminder;
  notification?: NotificationLog;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  pushEnabled: boolean;
  inAppEnabled: boolean;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

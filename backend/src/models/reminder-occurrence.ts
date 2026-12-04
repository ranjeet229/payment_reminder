import { Schema, model } from "mongoose";

export const occurrenceStatuses = [
  "PENDING",
  "PROCESSING",
  "SENT",
  "FAILED",
  "CANCELLED",
  "PAID",
  "SNOOZED",
] as const;
export type OccurrenceStatus = (typeof occurrenceStatuses)[number];

const occurrenceSchema = new Schema(
  {
    reminderId: {
      type: Schema.Types.ObjectId,
      ref: "Reminder",
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dueDate: { type: Date, required: true },
    dueDateKey: { type: String, required: true },
    scheduledAt: { type: Date, required: true },
    status: {
      type: String,
      enum: occurrenceStatuses,
      default: "PENDING",
      required: true,
    },
    attemptCount: { type: Number, default: 0, min: 0 },
    sentAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    lastError: { type: String, default: null },
    processingStartedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

occurrenceSchema.index({ reminderId: 1, dueDateKey: 1 }, { unique: true });
occurrenceSchema.index({ userId: 1, dueDate: 1, status: 1 });
occurrenceSchema.index({ status: 1, scheduledAt: 1 });
occurrenceSchema.index({ reminderId: 1, status: 1, dueDate: 1 });

export const ReminderOccurrence = model("ReminderOccurrence", occurrenceSchema);

import { Schema, model } from "mongoose";

const inAppNotificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reminderId: {
      type: Schema.Types.ObjectId,
      ref: "Reminder",
      required: true,
    },
    occurrenceId: {
      type: Schema.Types.ObjectId,
      ref: "ReminderOccurrence",
      required: true,
    },
    reminderTitle: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, minlength: 3, maxlength: 3 },
    dueDateKey: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, required: true },
    readAt: { type: Date, default: null },
  },
  { versionKey: false },
);

inAppNotificationSchema.index(
  { userId: 1, occurrenceId: 1 },
  { unique: true },
);
inAppNotificationSchema.index({ userId: 1, createdAt: -1 });

export const InAppNotification = model(
  "InAppNotification",
  inAppNotificationSchema,
);

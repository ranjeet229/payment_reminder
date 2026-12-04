import { Schema, model } from "mongoose";

export const reminderCategories = [
  "STAFF",
  "BILL",
  "RENT",
  "UTILITIES",
  "EDUCATION",
  "INSURANCE",
  "LOAN",
  "SUBSCRIPTION",
  "OTHER",
] as const;
export type ReminderCategory = (typeof reminderCategories)[number];

const reminderSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: reminderCategories, required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
    },
    dueDay: { type: Number, required: true, min: 1, max: 31 },
    reminderDaysBefore: {
      type: Number,
      required: true,
      min: 0,
      max: 30,
      default: 1,
    },
    notificationTime: { type: String, required: true, default: "09:00" },
    timezone: { type: String, required: true, default: "UTC" },
    isActive: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
    idempotencyKey: { type: String, default: null },
    idempotencyHash: { type: String, default: null },
  },
  { timestamps: true },
);

reminderSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
reminderSchema.index({ userId: 1, isActive: 1, deletedAt: 1, dueDay: 1 });
reminderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  },
);

export const Reminder = model("Reminder", reminderSchema);

import { Schema, model } from "mongoose";

const notificationLogSchema = new Schema(
  {
    occurrenceId: {
      type: Schema.Types.ObjectId,
      ref: "ReminderOccurrence",
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    channel: {
      type: String,
      enum: ["MOCK", "EMAIL", "SMS", "PUSH"],
      required: true,
    },
    provider: { type: String, required: true },
    status: {
      type: String,
      enum: ["SUCCESS", "RETRYING", "FAILED"],
      required: true,
    },
    attempt: { type: Number, required: true },
    error: { type: String, default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

notificationLogSchema.index({ userId: 1, timestamp: -1 });
notificationLogSchema.index({ occurrenceId: 1, timestamp: -1 });

export const NotificationLog = model("NotificationLog", notificationLogSchema);

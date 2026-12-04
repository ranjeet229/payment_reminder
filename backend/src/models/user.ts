import { Schema, model } from "mongoose";

const notificationPreferencesSchema = new Schema(
  {
    emailEnabled: { type: Boolean, default: false },
    smsEnabled: { type: Boolean, default: false },
    inAppEnabled: { type: Boolean, default: true },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true },
    phoneNumber: { type: String, default: null, select: false },
    passwordHash: { type: String, required: true, select: false },
    timezone: { type: String, required: true, default: "UTC" },
    notificationPreferences: {
      type: notificationPreferencesSchema,
      default: () => ({}),
    },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.set("toJSON", {
  transform: (_document, value: Record<string, unknown>) => {
    delete value.passwordHash;
    return value;
  },
});

export const User = model("User", userSchema);

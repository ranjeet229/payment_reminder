import { z } from "zod";

const optionalE164PhoneNumber = z
  .string()
  .trim()
  .default("")
  .refine(
    (value) => value === "" || /^\+[1-9]\d{7,14}$/.test(value),
    "TWILIO_FROM_NUMBER must use international E.164 format",
  );

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  SESSION_COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z
    .string()
    .min(1)
    .default("mongodb://localhost:27017/payment_reminders"),
  SCHEDULER_ENABLED: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .default(true),
  SCHEDULER_INTERVAL_CRON: z.string().default("* * * * *"),
  SCHEDULING_HORIZON_DAYS: z.coerce.number().int().min(1).max(366).default(60),
  MAX_NOTIFICATION_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  PROCESSING_LEASE_SECONDS: z.coerce.number().int().min(30).default(300),
  RESEND_API_KEY: z.string().trim().default(""),
  RESEND_FROM_EMAIL: z.string().trim().default(""),
  TWILIO_ACCOUNT_SID: z.string().trim().default(""),
  TWILIO_AUTH_TOKEN: z.string().trim().default(""),
  TWILIO_FROM_NUMBER: optionalE164PhoneNumber,
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
}).transform((values) => ({
  ...values,
  SESSION_COOKIE_SECURE:
    values.SESSION_COOKIE_SECURE === undefined
      ? values.NODE_ENV === "production"
      : values.SESSION_COOKIE_SECURE === "true",
}));

export const env = envSchema.parse(process.env);

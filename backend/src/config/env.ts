import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z
    .string()
    .min(1)
    .default("mongodb://localhost:27017/payment_reminders"),
  DEV_USER_ID: z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .default("65a000000000000000000001"),
  SCHEDULER_ENABLED: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .default(true),
  SCHEDULER_INTERVAL_CRON: z.string().default("* * * * *"),
  SCHEDULING_HORIZON_DAYS: z.coerce.number().int().min(1).max(366).default(60),
  MAX_NOTIFICATION_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  PROCESSING_LEASE_SECONDS: z.coerce.number().int().min(30).default(300),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
});

export const env = envSchema.parse(process.env);

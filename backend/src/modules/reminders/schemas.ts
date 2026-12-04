import { IANAZone } from "luxon";
import { z } from "zod";
import { reminderCategories } from "../../models/reminder";

const currencies = new Set([
  "USD",
  "INR",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "AED",
  "JPY",
]);
const timezone = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => IANAZone.isValidZone(value), {
    message: "Timezone must be a valid IANA timezone",
  });
const time = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    "Notification time must use HH:mm format",
  );

export const reminderFields = {
  title: z.string().trim().min(1).max(120),
  category: z.enum(reminderCategories),
  amount: z.number().finite().nonnegative(),
  currency: z
    .string()
    .length(3)
    .transform((value) => value.toUpperCase())
    .refine((value) => currencies.has(value), {
      message:
        "Currency must be one of USD, INR, EUR, GBP, CAD, AUD, SGD, AED, or JPY",
    }),
  dueDay: z.number().int().min(1).max(31),
  reminderDaysBefore: z.number().int().min(0).max(30).default(1),
  notificationTime: time.default("09:00"),
  timezone: timezone.default("UTC"),
};

export const createReminderSchema = z.object(reminderFields).strict();

export const updateReminderSchema = z
  .object({
    title: reminderFields.title.optional(),
    category: reminderFields.category.optional(),
    amount: reminderFields.amount.optional(),
    currency: reminderFields.currency.optional(),
    dueDay: reminderFields.dueDay.optional(),
    reminderDaysBefore: reminderFields.reminderDaysBefore.optional(),
    notificationTime: time.optional(),
    timezone: timezone.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one editable field is required",
  );

export const statusSchema = z.object({ isActive: z.boolean() }).strict();
export const markPaidSchema = z
  .object({
    occurrenceId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  })
  .strict()
  .optional();
export const snoozeSchema = z
  .object({
    durationMinutes: z.number().int().min(1).max(10_080),
    occurrenceId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  })
  .strict();
export const preferencesSchema = z
  .object({
    emailEnabled: z.boolean().optional(),
    smsEnabled: z.boolean().optional(),
    inAppEnabled: z.boolean().optional(),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{7,14}$/, "Phone number must use international E.164 format")
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one preference is required",
  );

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  category: z.enum(reminderCategories).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z
    .enum(["createdAt", "title", "dueDay", "amount"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

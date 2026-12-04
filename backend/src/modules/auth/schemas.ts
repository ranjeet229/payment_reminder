import { z } from "zod";
import { IANAZone } from "luxon";

const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());

export const signupSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email,
    password: z.string().min(8).max(128),
    timezone: z
      .string()
      .max(64)
      .default("UTC")
      .refine((value) => IANAZone.isValidZone(value), {
        message: "Timezone must be a valid IANA timezone",
      }),
  })
  .strict();

export const signinSchema = z
  .object({
    email,
    password: z.string().min(8).max(128),
    rememberMe: z.boolean().default(false),
  })
  .strict();

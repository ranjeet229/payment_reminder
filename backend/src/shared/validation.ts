import type { Request, Response, NextFunction } from "express";
import type { ZodSchema } from "zod";
import { AppError } from "./errors";

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          result.error.issues.map((issue) => issue.message).join("; "),
        ),
      );
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          result.error.issues.map((issue) => issue.message).join("; "),
        ),
      );
      return;
    }
    resAssign(req, "validatedQuery", result.data);
    next();
  };
}

function resAssign<T>(req: Request, key: string, value: T): void {
  (req as Request & { validatedQuery?: T }).validatedQuery = value;
}

import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { log } from "../shared/logger";
import { AppError } from "../shared/errors";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  void _next;
  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred";

  if (error instanceof AppError) {
    ({ statusCode, code, message } = error);
  } else if (error instanceof ZodError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = error.issues.map((issue) => issue.message).join("; ");
  } else if (error instanceof SyntaxError && "body" in error) {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Request body contains invalid JSON";
  } else if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = "INVALID_ID";
    message = "A resource ID is invalid";
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Database validation failed";
  } else if (
    error instanceof Error &&
    (error.name === "MongooseServerSelectionError" ||
      error.name === "MongoServerSelectionError")
  ) {
    statusCode = 503;
    code = "DATABASE_UNAVAILABLE";
    message = "Database is temporarily unavailable";
  } else if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    statusCode = 409;
    code = "DUPLICATE_RESOURCE";
    message = "A resource with these unique fields already exists";
  }

  log(statusCode >= 500 ? "error" : "warn", "http_request_failed", {
    code,
    statusCode,
    error: error instanceof Error ? error.message : "Unknown error",
  });
  res.status(statusCode).json({ success: false, error: { code, message } });
};

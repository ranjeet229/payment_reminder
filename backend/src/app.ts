import express from "express";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import mongoose from "mongoose";
import { env } from "./config/env";
import { authRouter } from "./modules/auth/router";
import { requireAuthMiddleware } from "./modules/auth/session";
import { openApiDocument } from "./modules/api-docs/openapi";
import { reminderRouter } from "./modules/reminders/router";
import { userRouter } from "./modules/users/router";
import { errorHandler } from "./middleware/error-handler";
import { success } from "./shared/response";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      limit: env.RATE_LIMIT_MAX,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests" },
      },
    }),
  );
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.get("/api/v1/health", (_req, res) => success(res, { status: "ok" }));
  app.get(
    "/api/v1/ready",
    (_req, res, next) => {
      if (mongoose.connection.readyState !== 1) {
        res
          .status(503)
          .json({
            success: false,
            error: {
              code: "DATABASE_UNAVAILABLE",
              message: "Database is not ready",
            },
          });
        return;
      }
      next();
    },
    (_req, res) => success(res, { status: "ready", database: "connected" }),
  );
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1", requireAuthMiddleware);
  app.use("/api/v1/reminders", reminderRouter);
  app.use("/api/v1/users", userRouter);
  app.use((_req, res) =>
    res
      .status(404)
      .json({
        success: false,
        error: { code: "ROUTE_NOT_FOUND", message: "Route was not found" },
      }),
  );
  app.use(errorHandler);
  return app;
}

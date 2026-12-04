import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app";
import { env } from "./config/env";
import { User } from "./models/user";
import { startScheduler } from "./modules/scheduler/scheduler";
import { Reminder } from "./models/reminder";
import { ReminderOccurrence } from "./models/reminder-occurrence";
import { NotificationLog } from "./models/notification-log";
import { InAppNotification } from "./models/in-app-notification";
import { AuthSession } from "./models/auth-session";
import { log } from "./shared/logger";

async function start(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);
  await Promise.all([
    User.init(),
    Reminder.init(),
    ReminderOccurrence.init(),
    NotificationLog.init(),
    InAppNotification.init(),
    AuthSession.init(),
  ]);
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    log("info", "server_started", {
      port: env.PORT,
      environment: env.NODE_ENV,
    });
  });
  const scheduler = startScheduler();

  const shutdown = async () => {
    scheduler?.stop();
    server.close();
    await mongoose.disconnect();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

start().catch((error: unknown) => {
  log("error", "server_start_failed", {
    error: error instanceof Error ? error.message : "Unknown error",
  });
  process.exitCode = 1;
});

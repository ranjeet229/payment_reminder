import { Router } from "express";
import { Types } from "mongoose";
import { InAppNotification } from "../../models/in-app-notification";
import { User } from "../../models/user";
import { AppError } from "../../shared/errors";
import { asyncHandler } from "../../shared/async-handler";
import { success } from "../../shared/response";
import { validateBody } from "../../shared/validation";
import {
  publishNotificationChange,
  subscribeToNotificationEvents,
} from "../notifications/stream";
import {
  isEmailProviderConfigured,
  isSmsProviderConfigured,
} from "../notifications/providers";
import { preferencesSchema } from "../reminders/schemas";

export const userRouter = Router();

function notificationObjectId(value: unknown): Types.ObjectId {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    throw new AppError(
      400,
      "INVALID_ID",
      "Notification ID must be a valid MongoDB ObjectId",
    );
  }
  return new Types.ObjectId(value);
}

function notificationSettings(user: {
  notificationPreferences: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
  };
  phoneNumber?: string | null;
}) {
  return {
    emailEnabled: user.notificationPreferences.emailEnabled ?? false,
    smsEnabled: user.notificationPreferences.smsEnabled ?? false,
    inAppEnabled: user.notificationPreferences.inAppEnabled ?? true,
    phoneNumber: user.phoneNumber ?? null,
    emailConfigured: isEmailProviderConfigured(),
    smsConfigured: isSmsProviderConfigured(),
  };
}

userRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).select("name email timezone");
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, user);
  }),
);

userRouter.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Notification limit must be between 1 and 100",
      );
    }
    const filter = { userId: req.userId };
    const [items, unreadCount] = await Promise.all([
      InAppNotification.find(filter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      InAppNotification.countDocuments({ ...filter, readAt: null }),
    ]);
    success(res, { items, unreadCount });
  }),
);

userRouter.get(
  "/notifications/stream",
  (req, res) => {
    res
      .status(200)
      .set({
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Content-Type": "text/event-stream; charset=utf-8",
        "X-Accel-Buffering": "no",
      });
    res.flushHeaders();
    res.write("retry: 5000\n\n");

    const sendNotificationEvent = () => {
      if (!res.destroyed && !res.writableEnded) {
        res.write("event: notification\ndata: {}\n\n");
      }
    };
    const unsubscribe = subscribeToNotificationEvents(
      req.userId,
      sendNotificationEvent,
    );
    const heartbeat = setInterval(() => {
      if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
    }, 25_000);
    heartbeat.unref();

    res.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  },
);

userRouter.patch(
  "/notifications/read-all",
  asyncHandler(async (req, res) => {
    const result = await InAppNotification.updateMany(
      { userId: req.userId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    if (result.modifiedCount > 0) {
      publishNotificationChange(req.userId);
    }
    success(res, { updated: result.modifiedCount });
  }),
);

userRouter.patch(
  "/notifications/:id/read",
  asyncHandler(async (req, res) => {
    const notification = await InAppNotification.findOneAndUpdate(
      {
        _id: notificationObjectId(req.params.id),
        userId: req.userId,
      },
      { $set: { readAt: new Date() } },
      { new: true },
    ).lean();
    if (!notification) {
      throw new AppError(
        404,
        "NOTIFICATION_NOT_FOUND",
        "Notification was not found",
      );
    }
    publishNotificationChange(req.userId);
    success(res, notification);
  }),
);

userRouter.delete(
  "/notifications/:id",
  asyncHandler(async (req, res) => {
    const notification = await InAppNotification.findOneAndDelete({
      _id: notificationObjectId(req.params.id),
      userId: req.userId,
    });
    if (!notification) {
      throw new AppError(
        404,
        "NOTIFICATION_NOT_FOUND",
        "Notification was not found",
      );
    }
    publishNotificationChange(req.userId);
    success(res, { deleted: true });
  }),
);

userRouter.get(
  "/preferences",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId)
      .select("notificationPreferences +phoneNumber")
      .exec();
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, notificationSettings(user));
  }),
);

userRouter.patch(
  "/preferences",
  validateBody(preferencesSchema),
  asyncHandler(async (req, res) => {
    const preferences = preferencesSchema.parse(req.body);
    const currentUser = await User.findById(req.userId)
      .select("notificationPreferences +phoneNumber")
      .exec();
    if (!currentUser)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );

    const nextSmsEnabled =
      preferences.smsEnabled ?? currentUser.notificationPreferences.smsEnabled;
    const nextPhoneNumber =
      preferences.phoneNumber !== undefined
        ? preferences.phoneNumber
        : (currentUser.phoneNumber ?? null);
    if (nextSmsEnabled && !nextPhoneNumber) {
      throw new AppError(
        400,
        "SMS_PHONE_REQUIRED",
        "Add a valid phone number before enabling SMS reminders",
      );
    }
    if (preferences.emailEnabled && !isEmailProviderConfigured()) {
      throw new AppError(
        503,
        "EMAIL_PROVIDER_NOT_CONFIGURED",
        "Email delivery is not configured on this server",
      );
    }
    if (preferences.smsEnabled && !isSmsProviderConfigured()) {
      throw new AppError(
        503,
        "SMS_PROVIDER_NOT_CONFIGURED",
        "SMS delivery is not configured on this server",
      );
    }

    const updates = Object.fromEntries(
      Object.entries(preferences)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [
          key === "phoneNumber"
            ? key
            : `notificationPreferences.${key}`,
          value,
        ]),
    );
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true },
    )
      .select("notificationPreferences +phoneNumber")
      .exec();
    if (!user)
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "Authenticated user was not found",
      );
    success(res, notificationSettings(user));
  }),
);

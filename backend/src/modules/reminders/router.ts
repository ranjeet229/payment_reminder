import { Router } from "express";
import { Types } from "mongoose";
import { DateTime } from "luxon";
import { NotificationLog } from "../../models/notification-log";
import { Reminder } from "../../models/reminder";
import { ReminderOccurrence } from "../../models/reminder-occurrence";
import { AppError } from "../../shared/errors";
import { asyncHandler } from "../../shared/async-handler";
import { success } from "../../shared/response";
import { validateBody } from "../../shared/validation";
import {
  cancelFutureOccurrences,
  generateOccurrences,
} from "./occurrence-service";
import {
  createReminderSchema,
  listQuerySchema,
  markPaidSchema,
  snoozeSchema,
  statusSchema,
  updateReminderSchema,
} from "./schemas";

export const reminderRouter = Router();

function assertObjectId(value: unknown): Types.ObjectId {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    throw new AppError(
      400,
      "INVALID_ID",
      "ID must be a valid MongoDB ObjectId",
    );
  }
  return new Types.ObjectId(value);
}

function ownedReminderQuery(req: import("express").Request, id: unknown) {
  return {
    _id: assertObjectId(id),
    userId: new Types.ObjectId(req.userId),
    deletedAt: null,
  };
}

reminderRouter.post(
  "/",
  validateBody(createReminderSchema),
  asyncHandler(async (req, res) => {
    const body = createReminderSchema.parse(req.body);
    const keyHeader = req.get("Idempotency-Key");
    const idempotencyKey = keyHeader?.trim();
    if (
      keyHeader !== undefined &&
      (!idempotencyKey || idempotencyKey.length > 128)
    ) {
      throw new AppError(
        400,
        "INVALID_IDEMPOTENCY_KEY",
        "Idempotency-Key must be between 1 and 128 characters",
      );
    }
    const idempotencyHash = JSON.stringify(body);
    if (idempotencyKey) {
      const previous = await Reminder.findOne({
        userId: req.userId,
        idempotencyKey,
      });
      if (previous) {
        if (previous.idempotencyHash !== idempotencyHash) {
          throw new AppError(
            409,
            "IDEMPOTENCY_KEY_REUSED",
            "Idempotency-Key was already used with a different request",
          );
        }
        success(res, previous, 200);
        return;
      }
    }
    let reminder;
    try {
      reminder = await Reminder.create({
        ...body,
        userId: req.userId,
        idempotencyKey: idempotencyKey ?? null,
        idempotencyHash: idempotencyKey ? idempotencyHash : null,
      });
    } catch (error) {
      if (
        !idempotencyKey ||
        !(
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 11000
        )
      ) {
        throw error;
      }
      const previous = await Reminder.findOne({
        userId: req.userId,
        idempotencyKey,
      });
      if (!previous) throw error;
      if (previous.idempotencyHash !== idempotencyHash) {
        throw new AppError(
          409,
          "IDEMPOTENCY_KEY_REUSED",
          "Idempotency-Key was already used with a different request",
        );
      }
      success(res, previous, 200);
      return;
    }
    await generateOccurrences(reminder);
    success(res, reminder, 201);
  }),
);

reminderRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    const filter: Record<string, unknown> = {
      userId: req.userId,
      deletedAt: null,
    };
    if (query.category) filter.category = query.category;
    if (query.isActive !== undefined) filter.isActive = query.isActive;
    if (query.search)
      filter.title = {
        $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
    const sort = { [query.sortBy]: sortDirection };
    const [items, total] = await Promise.all([
      Reminder.find(filter)
        .sort(sort)
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      Reminder.countDocuments(filter),
    ]);
    success(res, {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      },
    });
  }),
);

reminderRouter.get(
  "/upcoming",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const until = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const items = await ReminderOccurrence.find({
      userId: req.userId,
      status: { $in: ["PENDING", "SNOOZED", "PROCESSING"] },
      dueDate: {
        $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        $lte: until,
      },
    })
      .sort({ scheduledAt: 1 })
      .populate({
        path: "reminderId",
        match: { deletedAt: null, isActive: true },
        select: "title category amount currency",
      })
      .lean();
    success(
      res,
      items.filter((item) => item.reminderId),
    );
  }),
);

reminderRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const reminder = await Reminder.findOne(
      ownedReminderQuery(req, req.params.id),
    );
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    success(res, reminder);
  }),
);

reminderRouter.patch(
  "/:id",
  validateBody(updateReminderSchema),
  asyncHandler(async (req, res) => {
    const updates = updateReminderSchema.parse(req.body);
    const reminder = await Reminder.findOneAndUpdate(
      ownedReminderQuery(req, req.params.id),
      { $set: updates },
      { new: true, runValidators: true },
    );
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    await cancelFutureOccurrences(reminder._id);
    await generateOccurrences(reminder);
    success(res, reminder);
  }),
);

reminderRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const reminder = await Reminder.findOneAndUpdate(
      ownedReminderQuery(req, req.params.id),
      { $set: { deletedAt: new Date(), isActive: false } },
      { new: true },
    );
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    await cancelFutureOccurrences(reminder._id, new Date(0));
    success(res, { id: reminder._id, deleted: true });
  }),
);

reminderRouter.patch(
  "/:id/status",
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const { isActive } = statusSchema.parse(req.body);
    const reminder = await Reminder.findOneAndUpdate(
      ownedReminderQuery(req, req.params.id),
      { $set: { isActive } },
      { new: true },
    );
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    if (isActive) await generateOccurrences(reminder);
    else await cancelFutureOccurrences(reminder._id);
    success(res, reminder);
  }),
);

reminderRouter.post(
  "/:id/mark-paid",
  validateBody(markPaidSchema),
  asyncHandler(async (req, res) => {
    const { occurrenceId } = markPaidSchema.parse(req.body) ?? {};
    const reminder = await Reminder.findOne(
      ownedReminderQuery(req, req.params.id),
    ).select("_id");
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    const occurrence = await ReminderOccurrence.findOneAndUpdate(
      {
        reminderId: reminder._id,
        userId: req.userId,
        status: { $in: ["PENDING", "SNOOZED", "SENT", "FAILED"] },
        ...(occurrenceId ? { _id: assertObjectId(occurrenceId) } : {}),
      },
      { $set: { status: "PAID", paidAt: new Date(), snoozedUntil: null } },
      { new: true, sort: { dueDate: 1 } },
    );
    if (!occurrence)
      throw new AppError(
        404,
        "OCCURRENCE_NOT_FOUND",
        "No unpaid occurrence was found",
      );
    success(res, occurrence);
  }),
);

reminderRouter.post(
  "/:id/snooze",
  validateBody(snoozeSchema),
  asyncHandler(async (req, res) => {
    const { durationMinutes, occurrenceId } = snoozeSchema.parse(req.body);
    const reminder = await Reminder.findOne(
      ownedReminderQuery(req, req.params.id),
    ).select("_id");
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    const snoozedUntil = DateTime.utc()
      .plus({ minutes: durationMinutes })
      .toJSDate();
    const occurrence = await ReminderOccurrence.findOneAndUpdate(
      {
        reminderId: reminder._id,
        userId: req.userId,
        status: { $in: ["PENDING", "SNOOZED"] },
        ...(occurrenceId ? { _id: assertObjectId(occurrenceId) } : {}),
      },
      { $set: { status: "SNOOZED", snoozedUntil, scheduledAt: snoozedUntil } },
      { new: true, sort: { dueDate: 1 } },
    );
    if (!occurrence)
      throw new AppError(
        404,
        "OCCURRENCE_NOT_FOUND",
        "No upcoming occurrence can be snoozed",
      );
    success(res, occurrence);
  }),
);

reminderRouter.get(
  "/:id/history",
  asyncHandler(async (req, res) => {
    const reminder = await Reminder.findOne({
      _id: assertObjectId(req.params.id),
      userId: req.userId,
    }).select("_id");
    if (!reminder)
      throw new AppError(404, "REMINDER_NOT_FOUND", "Reminder was not found");
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 10_000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "History page must be 1..10000 and limit must be 1..100",
      );
    }
    const [occurrences, total] = await Promise.all([
      ReminderOccurrence.find({ reminderId: reminder._id, userId: req.userId })
        .sort({ dueDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ReminderOccurrence.countDocuments({
        reminderId: reminder._id,
        userId: req.userId,
      }),
    ]);
    const logs = await NotificationLog.find({
      userId: req.userId,
      occurrenceId: { $in: occurrences.map((o) => o._id) },
    })
      .sort({ timestamp: -1 })
      .lean();
    success(res, {
      occurrences,
      notifications: logs,
      pagination: { page, limit, total },
    });
  }),
);

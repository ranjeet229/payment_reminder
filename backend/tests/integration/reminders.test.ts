import mongoose, { Types } from "mongoose";
import { DateTime } from "luxon";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../../src/app";
import { Reminder } from "../../src/models/reminder";
import { ReminderOccurrence } from "../../src/models/reminder-occurrence";
import { User } from "../../src/models/user";
import { NotificationLog } from "../../src/models/notification-log";
import { InAppNotification } from "../../src/models/in-app-notification";
import { AuthSession } from "../../src/models/auth-session";
import { generateOccurrences } from "../../src/modules/reminders/occurrence-service";
import { runSchedulerTick } from "../../src/modules/scheduler/scheduler";
import { processOccurrence } from "../../src/modules/notifications/processor";
import { scheduleForMonth } from "../../src/modules/reminders/recurrence";
import {
  publishNotificationChange,
  subscribeToNotificationEvents,
} from "../../src/modules/notifications/stream";
import { hashPassword } from "../../src/modules/auth/password";
import * as notificationProviders from "../../src/modules/notifications/providers";

let mongo: MongoMemoryServer;
let demoUserId: string;
let agent: ReturnType<typeof request.agent>;

const body = {
  title: "Test Rent",
  category: "BILL",
  amount: 1800,
  currency: "INR",
  dueDay: 15,
  reminderDaysBefore: 2,
  notificationTime: "09:00",
  timezone: "Asia/Kolkata",
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([
    User.init(),
    Reminder.init(),
    ReminderOccurrence.init(),
    AuthSession.init(),
    InAppNotification.init(),
  ]);
});

beforeEach(async () => {
  agent = request.agent(createApp());
  const signup = await agent
    .post("/api/v1/auth/signup")
    .send({
      name: "Test User",
      email: "test@example.local",
      password: "test-password-123",
      timezone: "Asia/Kolkata",
    })
    .expect(201);
  demoUserId = signup.body.data._id as string;
  expect(signup.body.data.passwordHash).toBeUndefined();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await Promise.all([
    Reminder.deleteMany({}),
    ReminderOccurrence.deleteMany({}),
    InAppNotification.deleteMany({}),
    NotificationLog.deleteMany({}),
    AuthSession.deleteMany({}),
    User.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("reminder API", () => {
  const app = createApp();

  it("publishes notification events only to matching connected users", () => {
    const firstUserListener = jest.fn();
    const secondUserListener = jest.fn();
    const unsubscribe = subscribeToNotificationEvents(
      "first-user",
      firstUserListener,
    );
    const unsubscribeSecondUser = subscribeToNotificationEvents(
      "second-user",
      secondUserListener,
    );

    publishNotificationChange("first-user");
    expect(firstUserListener).toHaveBeenCalledTimes(1);
    expect(secondUserListener).not.toHaveBeenCalled();

    unsubscribe();
    unsubscribeSecondUser();
    publishNotificationChange("first-user");
    expect(firstUserListener).toHaveBeenCalledTimes(1);
  });

  it("registers, signs in, protects API routes, and revokes sessions on logout", async () => {
    await request(app).get("/api/v1/reminders").expect(401);
    await request(app)
      .post("/api/v1/auth/signup")
      .send({
        name: "Another User",
        email: "TEST@example.local",
        password: "another-password",
      })
      .expect(409);

    await request(app)
      .post("/api/v1/auth/signin")
      .send({ email: "test@example.local", password: "incorrect-password" })
      .expect(401);

    const signedIn = request.agent(app);
    const response = await signedIn
      .post("/api/v1/auth/signin")
      .send({
        email: "TEST@example.local",
        password: "test-password-123",
        rememberMe: true,
      })
      .expect(200);
    expect(response.body.data.name).toBe("Test User");
    expect(response.body.data.passwordHash).toBeUndefined();
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect((await signedIn.get("/api/v1/users/me").expect(200)).body.data.email)
      .toBe("test@example.local");

    await signedIn.post("/api/v1/auth/logout").expect(200);
    await signedIn.get("/api/v1/users/me").expect(401);
  });

  it("creates, reads, updates, snoozes, marks paid, lists history, and soft-deletes", async () => {
    const created = await agent
      .post("/api/v1/reminders")
      .send(body)
      .expect(201);
    const id = created.body.data._id as string;
    expect(created.body.success).toBe(true);

    await agent.get(`/api/v1/reminders/${id}`).expect(200);
    const list = await agent
      .get("/api/v1/reminders?category=BILL&limit=5")
      .expect(200);
    expect(list.body.data.pagination.total).toBe(1);

    const updated = await agent
      .patch(`/api/v1/reminders/${id}`)
      .send({ amount: 1900 })
      .expect(200);
    expect(updated.body.data.amount).toBe(1900);

    await agent
      .post(`/api/v1/reminders/${id}/snooze`)
      .send({ durationMinutes: 45 })
      .expect(200);
    await agent.post(`/api/v1/reminders/${id}/mark-paid`).expect(200);
    const history = await agent
      .get(`/api/v1/reminders/${id}/history`)
      .expect(200);
    expect(
      history.body.data.occurrences.some(
        (occurrence: { status: string }) => occurrence.status === "PAID",
      ),
    ).toBe(true);

    await agent.get("/api/v1/reminders/upcoming").expect(200);
    await agent.delete(`/api/v1/reminders/${id}`).expect(200);
    await agent.get(`/api/v1/reminders/${id}`).expect(404);
  });

  it("accepts and filters reminders in the Other category", async () => {
    const created = await agent
      .post("/api/v1/reminders")
      .send({ ...body, category: "OTHER" })
      .expect(201);
    expect(created.body.data.category).toBe("OTHER");

    const list = await agent
      .get("/api/v1/reminders?category=OTHER")
      .expect(200);
    expect(list.body.data.pagination.total).toBe(1);
  });

  it("applies payment actions to the selected occurrence", async () => {
    const created = await agent.post("/api/v1/reminders").send(body).expect(201);
    const reminderId = created.body.data._id as string;
    const history = await agent
      .get(`/api/v1/reminders/${reminderId}/history?limit=100`)
      .expect(200);
    const pending = history.body.data.occurrences.filter(
      (occurrence: { status: string }) => occurrence.status === "PENDING",
    );
    expect(pending.length).toBeGreaterThan(1);

    const paidTarget = pending[0];
    const paid = await agent
      .post(`/api/v1/reminders/${reminderId}/mark-paid`)
      .send({ occurrenceId: paidTarget._id })
      .expect(200);
    expect(paid.body.data._id).toBe(paidTarget._id);

    const snoozeTarget = pending[1];
    const snoozed = await agent
      .post(`/api/v1/reminders/${reminderId}/snooze`)
      .send({ durationMinutes: 45, occurrenceId: snoozeTarget._id })
      .expect(200);
    expect(snoozed.body.data._id).toBe(snoozeTarget._id);
  });

  it("rejects invalid requests and prevents reading another user's reminder", async () => {
    await agent
      .post("/api/v1/reminders")
      .send({ ...body, dueDay: 32 })
      .expect(400);
    const otherUserId = new Types.ObjectId();
    await User.create({
      _id: otherUserId,
      name: "Other",
      email: "other@example.local",
      timezone: "UTC",
      passwordHash: await hashPassword("other-password"),
    });
    const foreign = await Reminder.create({ ...body, userId: otherUserId });
    await agent.get(`/api/v1/reminders/${foreign._id}`).expect(404);
    await agent.get("/api/v1/reminders/not-an-id").expect(400);
  });

  it("generates each monthly occurrence once, including across duplicate generation calls", async () => {
    const reminder = await Reminder.create({ ...body, userId: demoUserId });
    await generateOccurrences(reminder);
    await generateOccurrences(reminder);
    const count = await ReminderOccurrence.countDocuments({
      reminderId: reminder._id,
    });
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(3);
  });

  it("sends an in-app notification when its scheduled minute has just started", async () => {
    const now = DateTime.now().setZone(body.timezone);
    const reminder = await Reminder.create({
      ...body,
      userId: demoUserId,
      dueDay: now.day,
      reminderDaysBefore: 0,
      notificationTime: now.toFormat("HH:mm"),
    });

    await runSchedulerTick();

    const occurrence = await ReminderOccurrence.findOne({
      reminderId: reminder._id,
      dueDateKey: now.toFormat("yyyy-MM-dd"),
    });
    expect(occurrence?.status).toBe("SENT");
    expect(
      await InAppNotification.exists({
        reminderId: reminder._id,
        occurrenceId: occurrence?._id,
      }),
    ).not.toBeNull();
  });

  it("skips already-missed current-month notifications and keeps future occurrences", async () => {
    const now = DateTime.now().setZone(body.timezone);
    const dueDay = now.day === 1 ? 1 : now.day - 1;
    const reminder = await Reminder.create({
      ...body,
      userId: demoUserId,
      dueDay,
      reminderDaysBefore: now.day === 1 ? 1 : 0,
      notificationTime: "00:00",
    });
    const currentMonthSchedule = scheduleForMonth(
      reminder,
      now.year,
      now.month,
    );
    await ReminderOccurrence.create({
      reminderId: reminder._id,
      userId: reminder.userId,
      ...currentMonthSchedule,
      status: "PENDING",
    });

    await generateOccurrences(reminder);

    const currentMonthOccurrence = await ReminderOccurrence.findOne({
      reminderId: reminder._id,
      dueDateKey: currentMonthSchedule.dueDateKey,
    });
    expect(currentMonthOccurrence?.status).toBe("CANCELLED");

    const nextMonth = now.plus({ months: 1 });
    const nextMonthSchedule = scheduleForMonth(
      reminder,
      nextMonth.year,
      nextMonth.month,
    );
    const nextMonthOccurrence = await ReminderOccurrence.findOne({
      reminderId: reminder._id,
      dueDateKey: nextMonthSchedule.dueDateKey,
    });
    expect(nextMonthOccurrence?.status).toBe("PENDING");
    expect(nextMonthOccurrence?.scheduledAt.getTime()).toBeGreaterThan(
      Date.now(),
    );
  });

  it("replays idempotent creates, updates preferences, and activates/deactivates reminders", async () => {
    const profile = await agent.get("/api/v1/users/me").expect(200);
    expect(profile.body.data).toMatchObject({
      name: "Test User",
      email: "test@example.local",
      timezone: "Asia/Kolkata",
    });
    const storedPreferences = await agent
      .get("/api/v1/users/preferences")
      .expect(200);
    expect(storedPreferences.body.data.inAppEnabled).toBe(true);

    const first = await agent
      .post("/api/v1/reminders")
      .set("Idempotency-Key", "reminder-create-1")
      .send(body)
      .expect(201);
    const replay = await agent
      .post("/api/v1/reminders")
      .set("Idempotency-Key", "reminder-create-1")
      .send(body)
      .expect(200);
    expect(replay.body.data._id).toBe(first.body.data._id);

    await agent
      .patch(`/api/v1/reminders/${first.body.data._id}/status`)
      .send({ isActive: false })
      .expect(200);
    const futureAfterDeactivate = await ReminderOccurrence.find({
      reminderId: first.body.data._id,
      dueDate: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    expect(
      futureAfterDeactivate.every(
        (occurrence) => occurrence.status === "CANCELLED",
      ),
    ).toBe(true);
    await agent
      .patch(`/api/v1/reminders/${first.body.data._id}/status`)
      .send({ isActive: true })
      .expect(200);
    expect(
      await ReminderOccurrence.countDocuments({
        reminderId: first.body.data._id,
        status: "PENDING",
      }),
    ).toBeGreaterThan(0);
    jest
      .spyOn(notificationProviders, "isEmailProviderConfigured")
      .mockReturnValue(true);
    const preferences = await agent
      .patch("/api/v1/users/preferences")
      .send({ emailEnabled: true })
      .expect(200);
    expect(preferences.body.data.emailEnabled).toBe(true);
    await request(app).get("/api-docs").expect(301);
  });

  it("records a retryable provider failure without marking the occurrence sent", async () => {
    jest
      .spyOn(notificationProviders, "isEmailProviderConfigured")
      .mockReturnValue(true);
    await agent
      .patch("/api/v1/users/preferences")
      .send({ emailEnabled: true })
      .expect(200);
    const reminder = await Reminder.create({ ...body, userId: demoUserId });
    const occurrence = await ReminderOccurrence.create({
      reminderId: reminder._id,
      userId: reminder.userId,
      dueDate: new Date(),
      dueDateKey: "2099-01-15",
      scheduledAt: new Date(),
      status: "PROCESSING",
      attemptCount: 1,
      processingStartedAt: new Date(),
    });
    const send = jest
      .fn()
      .mockRejectedValue(new Error("temporary provider outage"));
    jest
      .spyOn(notificationProviders, "getNotificationProvider")
      .mockReturnValue({
        name: "test-provider",
        channel: "EMAIL",
        send,
      });

    await processOccurrence(occurrence._id);
    const retried = await ReminderOccurrence.findById(occurrence._id);
    expect(retried?.status).toBe("PENDING");
    expect(retried?.lastError).toBe("temporary provider outage");
    expect(
      await NotificationLog.countDocuments({
        occurrenceId: occurrence._id,
        status: "RETRYING",
      }),
    ).toBe(1);
    expect(
      await InAppNotification.countDocuments({
        occurrenceId: occurrence._id,
      }),
    ).toBe(1);
  });

  it("validates and saves an SMS number before enabling SMS delivery", async () => {
    const smsConfigured = jest
      .spyOn(notificationProviders, "isSmsProviderConfigured")
      .mockReturnValue(false);
    const initial = await agent.get("/api/v1/users/preferences").expect(200);
    expect(initial.body.data.smsEnabled).toBe(false);
    expect(initial.body.data.phoneNumber).toBeNull();

    const missingNumber = await agent
      .patch("/api/v1/users/preferences")
      .send({ smsEnabled: true })
      .expect(400);
    expect(missingNumber.body.error.code).toBe("SMS_PHONE_REQUIRED");

    await agent
      .patch("/api/v1/users/preferences")
      .send({ phoneNumber: "4155552671" })
      .expect(400);

    const savedNumber = await agent
      .patch("/api/v1/users/preferences")
      .send({ phoneNumber: "+14155552671" })
      .expect(200);
    expect(savedNumber.body.data.phoneNumber).toBe("+14155552671");
    expect(savedNumber.body.data.smsEnabled).toBe(false);

    await agent
      .patch("/api/v1/users/preferences")
      .send({ smsEnabled: true })
      .expect(503);

    smsConfigured.mockReturnValue(true);
    const enabled = await agent
      .patch("/api/v1/users/preferences")
      .send({ smsEnabled: true })
      .expect(200);
    expect(enabled.body.data.smsEnabled).toBe(true);
  });

  it("delivers enabled email and SMS channels and retries only a failed channel", async () => {
    jest
      .spyOn(notificationProviders, "isEmailProviderConfigured")
      .mockReturnValue(true);
    jest
      .spyOn(notificationProviders, "isSmsProviderConfigured")
      .mockReturnValue(true);
    await agent
      .patch("/api/v1/users/preferences")
      .send({ phoneNumber: "+14155552671" })
      .expect(200);
    await agent
      .patch("/api/v1/users/preferences")
      .send({ emailEnabled: true, smsEnabled: true })
      .expect(200);

    const sendEmail = jest.fn().mockResolvedValue(undefined);
    const sendSms = jest
      .fn()
      .mockRejectedValueOnce(new Error("temporary SMS outage"))
      .mockResolvedValue(undefined);
    jest
      .spyOn(notificationProviders, "getNotificationProvider")
      .mockImplementation((channel) =>
        channel === "EMAIL"
          ? { name: "test-email", channel, send: sendEmail }
          : { name: "test-sms", channel, send: sendSms },
      );

    const reminder = await Reminder.create({ ...body, userId: demoUserId });
    const occurrence = await ReminderOccurrence.create({
      reminderId: reminder._id,
      userId: reminder.userId,
      dueDate: new Date("2099-01-15T00:00:00.000Z"),
      dueDateKey: "2099-01-15",
      scheduledAt: new Date(),
      status: "PROCESSING",
      attemptCount: 1,
      processingStartedAt: new Date(),
    });

    await processOccurrence(occurrence._id);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendSms).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].email).toBe("test@example.local");
    expect(sendSms.mock.calls[0][0].phoneNumber).toBe("+14155552671");
    expect(
      await InAppNotification.countDocuments({ occurrenceId: occurrence._id }),
    ).toBe(1);
    expect((await ReminderOccurrence.findById(occurrence._id))?.status).toBe(
      "PENDING",
    );

    await ReminderOccurrence.updateOne(
      { _id: occurrence._id },
      {
        $set: {
          status: "PROCESSING",
          attemptCount: 2,
          scheduledAt: new Date(),
          processingStartedAt: new Date(),
        },
      },
    );
    await processOccurrence(occurrence._id);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendSms).toHaveBeenCalledTimes(2);
    expect((await ReminderOccurrence.findById(occurrence._id))?.status).toBe(
      "SENT",
    );
  });

  it("creates in-app alerts and supports reading them", async () => {
    const reminder = await Reminder.create({ ...body, userId: demoUserId });
    const createProcessingOccurrence = (dueDateKey: string) =>
      ReminderOccurrence.create({
        reminderId: reminder._id,
        userId: reminder.userId,
        dueDate: new Date("2099-01-15T00:00:00.000Z"),
        dueDateKey,
        scheduledAt: new Date(),
        status: "PROCESSING",
        attemptCount: 1,
        processingStartedAt: new Date(),
      });

    const firstOccurrence = await createProcessingOccurrence("2099-01-15");
    const secondOccurrence = await createProcessingOccurrence("2099-02-15");
    const notificationListener = jest.fn();
    const unsubscribe = subscribeToNotificationEvents(
      demoUserId,
      notificationListener,
    );
    try {
      await processOccurrence(firstOccurrence._id);
      await processOccurrence(secondOccurrence._id);
    } finally {
      unsubscribe();
    }
    expect(notificationListener).toHaveBeenCalledTimes(2);

    const inbox = await agent.get("/api/v1/users/notifications").expect(200);
    expect(inbox.body.data.unreadCount).toBe(2);
    expect(inbox.body.data.items).toHaveLength(2);

    const read = await agent
      .patch(`/api/v1/users/notifications/${inbox.body.data.items[0]._id}/read`)
      .expect(200);
    expect(read.body.data.readAt).toBeTruthy();

    const markAll = await agent
      .patch("/api/v1/users/notifications/read-all")
      .expect(200);
    expect(markAll.body.data.updated).toBe(1);
    const clearedInbox = await agent
      .get("/api/v1/users/notifications")
      .expect(200);
    expect(clearedInbox.body.data.unreadCount).toBe(0);

    await agent
      .patch("/api/v1/users/preferences")
      .send({ inAppEnabled: false })
      .expect(200);
    const disabledOccurrence = await createProcessingOccurrence("2099-03-15");
    await processOccurrence(disabledOccurrence._id);
    expect(
      await InAppNotification.countDocuments({ userId: demoUserId }),
    ).toBe(2);
  });

  it("deletes only the authenticated user's in-app notification", async () => {
    const reminder = await Reminder.create({ ...body, userId: demoUserId });
    const occurrence = await ReminderOccurrence.create({
      reminderId: reminder._id,
      userId: reminder.userId,
      dueDate: new Date("2099-01-15T00:00:00.000Z"),
      dueDateKey: "2099-01-15",
      scheduledAt: new Date(),
      status: "PROCESSING",
      attemptCount: 1,
      processingStartedAt: new Date(),
    });
    await processOccurrence(occurrence._id);
    const inbox = await agent.get("/api/v1/users/notifications").expect(200);
    const notificationId = inbox.body.data.items[0]._id as string;

    const otherAgent = request.agent(createApp());
    await otherAgent
      .post("/api/v1/auth/signup")
      .send({
        name: "Other User",
        email: "other@example.local",
        password: "other-password-123",
      })
      .expect(201);
    await otherAgent
      .delete(`/api/v1/users/notifications/${notificationId}`)
      .expect(404);
    expect(await InAppNotification.countDocuments({ _id: notificationId })).toBe(1);

    await agent
      .delete(`/api/v1/users/notifications/${notificationId}`)
      .expect(200, { success: true, data: { deleted: true } });
    const clearedInbox = await agent
      .get("/api/v1/users/notifications")
      .expect(200);
    expect(clearedInbox.body.data.items).toHaveLength(0);
    expect(clearedInbox.body.data.unreadCount).toBe(0);
  });

  it("rejects a non-IANA timezone", async () => {
    await agent
      .post("/api/v1/reminders")
      .send({ ...body, timezone: "Mars/Olympus" })
      .expect(400);
  });
});

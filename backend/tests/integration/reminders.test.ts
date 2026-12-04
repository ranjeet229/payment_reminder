import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../../src/app";
import { Reminder } from "../../src/models/reminder";
import { ReminderOccurrence } from "../../src/models/reminder-occurrence";
import { User } from "../../src/models/user";
import { NotificationLog } from "../../src/models/notification-log";
import { generateOccurrences } from "../../src/modules/reminders/occurrence-service";
import { processOccurrence } from "../../src/modules/notifications/processor";
import * as notificationProviders from "../../src/modules/notifications/providers";

const demoUserId = "65a000000000000000000001";
let mongo: MongoMemoryServer;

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
  await Promise.all([User.init(), Reminder.init(), ReminderOccurrence.init()]);
  await User.create({
    _id: demoUserId,
    name: "Test User",
    email: "test@example.local",
    timezone: "Asia/Kolkata",
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  await Promise.all([
    Reminder.deleteMany({}),
    ReminderOccurrence.deleteMany({}),
    NotificationLog.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("reminder API", () => {
  const app = createApp();

  it("creates, reads, updates, snoozes, marks paid, lists history, and soft-deletes", async () => {
    const created = await request(app)
      .post("/api/v1/reminders")
      .send(body)
      .expect(201);
    const id = created.body.data._id as string;
    expect(created.body.success).toBe(true);

    await request(app).get(`/api/v1/reminders/${id}`).expect(200);
    const list = await request(app)
      .get("/api/v1/reminders?category=BILL&limit=5")
      .expect(200);
    expect(list.body.data.pagination.total).toBe(1);

    const updated = await request(app)
      .patch(`/api/v1/reminders/${id}`)
      .send({ amount: 1900 })
      .expect(200);
    expect(updated.body.data.amount).toBe(1900);

    await request(app)
      .post(`/api/v1/reminders/${id}/snooze`)
      .send({ durationMinutes: 45 })
      .expect(200);
    await request(app).post(`/api/v1/reminders/${id}/mark-paid`).expect(200);
    const history = await request(app)
      .get(`/api/v1/reminders/${id}/history`)
      .expect(200);
    expect(
      history.body.data.occurrences.some(
        (occurrence: { status: string }) => occurrence.status === "PAID",
      ),
    ).toBe(true);

    await request(app).get("/api/v1/reminders/upcoming").expect(200);
    await request(app).delete(`/api/v1/reminders/${id}`).expect(200);
    await request(app).get(`/api/v1/reminders/${id}`).expect(404);
  });

  it("rejects invalid requests and prevents reading another user's reminder", async () => {
    await request(app)
      .post("/api/v1/reminders")
      .send({ ...body, dueDay: 32 })
      .expect(400);
    const otherUserId = new Types.ObjectId();
    await User.create({
      _id: otherUserId,
      name: "Other",
      email: "other@example.local",
      timezone: "UTC",
    });
    const foreign = await Reminder.create({ ...body, userId: otherUserId });
    await request(app).get(`/api/v1/reminders/${foreign._id}`).expect(404);
    await request(app).get("/api/v1/reminders/not-an-id").expect(400);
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

  it("replays idempotent creates, updates preferences, and activates/deactivates reminders", async () => {
    const profile = await request(app).get("/api/v1/users/me").expect(200);
    expect(profile.body.data).toMatchObject({
      name: "Test User",
      email: "test@example.local",
      timezone: "Asia/Kolkata",
    });
    const storedPreferences = await request(app)
      .get("/api/v1/users/preferences")
      .expect(200);
    expect(storedPreferences.body.data.inAppEnabled).toBe(true);

    const first = await request(app)
      .post("/api/v1/reminders")
      .set("Idempotency-Key", "reminder-create-1")
      .send(body)
      .expect(201);
    const replay = await request(app)
      .post("/api/v1/reminders")
      .set("Idempotency-Key", "reminder-create-1")
      .send(body)
      .expect(200);
    expect(replay.body.data._id).toBe(first.body.data._id);

    await request(app)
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
    await request(app)
      .patch(`/api/v1/reminders/${first.body.data._id}/status`)
      .send({ isActive: true })
      .expect(200);
    expect(
      await ReminderOccurrence.countDocuments({
        reminderId: first.body.data._id,
        status: "PENDING",
      }),
    ).toBeGreaterThan(0);
    const preferences = await request(app)
      .patch("/api/v1/users/preferences")
      .send({ emailEnabled: true })
      .expect(200);
    expect(preferences.body.data.emailEnabled).toBe(true);
    await request(app).get("/api-docs").expect(301);
  });

  it("records a retryable provider failure without marking the occurrence sent", async () => {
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
        channel: "MOCK",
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
  });

  it("rejects a non-IANA timezone", async () => {
    await request(app)
      .post("/api/v1/reminders")
      .send({ ...body, timezone: "Mars/Olympus" })
      .expect(400);
  });
});

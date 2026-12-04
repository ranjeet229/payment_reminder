import "dotenv/config";
import mongoose from "mongoose";
import { env } from "../config/env";
import { Reminder } from "../models/reminder";
import { ReminderOccurrence } from "../models/reminder-occurrence";
import { User } from "../models/user";
import { generateOccurrences } from "../modules/reminders/occurrence-service";

async function seed(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);
  const user = await User.findByIdAndUpdate(
    env.DEV_USER_ID,
    {
      name: "Demo User",
      email: "demo@example.local",
      timezone: "Asia/Kolkata",
      notificationPreferences: {
        emailEnabled: false,
        pushEnabled: false,
        inAppEnabled: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const samples = [
    { title: "Cook Salary", category: "STAFF", amount: 12000, dueDay: 1 },
    { title: "Cleaner Salary", category: "STAFF", amount: 7000, dueDay: 2 },
    { title: "Driver Salary", category: "STAFF", amount: 15000, dueDay: 5 },
    { title: "Dog Walker", category: "STAFF", amount: 4000, dueDay: 10 },
    { title: "House Rent", category: "BILL", amount: 25000, dueDay: 1 },
    { title: "Electricity", category: "BILL", amount: 2200, dueDay: 15 },
  ] as const;
  for (const sample of samples) {
    const reminder = await Reminder.findOneAndUpdate(
      { userId: user._id, title: sample.title },
      {
        $setOnInsert: {
          ...sample,
          currency: "INR",
          reminderDaysBefore: 1,
          notificationTime: "09:00",
          timezone: "Asia/Kolkata",
          isActive: true,
          deletedAt: null,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    await generateOccurrences(reminder);
  }
  await ReminderOccurrence.syncIndexes();
  console.log(`Seeded demo user ${user._id} and ${samples.length} reminders.`);
  await mongoose.disconnect();
}

seed().catch(async (error: unknown) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});

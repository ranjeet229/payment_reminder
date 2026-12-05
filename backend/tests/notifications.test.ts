import { env } from "../src/config/env";
import {
  isPermanentProviderError,
  ResendEmailNotificationProvider,
  TwilioSmsNotificationProvider,
  type NotificationMessage,
} from "../src/modules/notifications/providers";

const originalFetch = global.fetch;
const originalEnvironment = {
  RESEND_API_KEY: env.RESEND_API_KEY,
  RESEND_FROM_EMAIL: env.RESEND_FROM_EMAIL,
  TWILIO_ACCOUNT_SID: env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: env.TWILIO_AUTH_TOKEN,
  TWILIO_FROM_NUMBER: env.TWILIO_FROM_NUMBER,
};

const message: NotificationMessage = {
  userId: "user-1",
  occurrenceId: "occurrence-1",
  email: "payping@example.com",
  phoneNumber: "+14155552671",
  title: "House rent",
  amount: 1250,
  currency: "USD",
  dueDate: new Date("2026-12-15T00:00:00.000Z"),
};

let fetchMock: jest.Mock;

beforeEach(() => {
  env.RESEND_API_KEY = "test-resend-key";
  env.RESEND_FROM_EMAIL = "PayPing <reminders@example.com>";
  env.TWILIO_ACCOUNT_SID = "AC-test-account";
  env.TWILIO_AUTH_TOKEN = "test-twilio-token";
  env.TWILIO_FROM_NUMBER = "+14155550000";
  fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
  Object.assign(env, originalEnvironment);
});

it("sends a reminder email through Resend using the account email", async () => {
  await new ResendEmailNotificationProvider().send(message);

  const [url, init] = fetchMock.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.method).toBe("POST");
  expect(init.headers).toEqual({
    Authorization: "Bearer test-resend-key",
    "Content-Type": "application/json",
  });
  expect(JSON.parse(String(init.body))).toEqual({
    from: "PayPing <reminders@example.com>",
    to: ["payping@example.com"],
    subject: "Payment reminder: House rent",
    text: expect.stringContaining("Due date: 2026-12-15."),
  });
});

it("sends a reminder SMS through Twilio to the saved phone number", async () => {
  await new TwilioSmsNotificationProvider().send(message);

  const [url, init] = fetchMock.mock.calls[0] as unknown as [
    string,
    RequestInit,
  ];
  expect(url).toBe(
    "https://api.twilio.com/2010-04-01/Accounts/AC-test-account/Messages.json",
  );
  expect(init.method).toBe("POST");
  expect(init.headers).toEqual({
    Authorization: `Basic ${Buffer.from("AC-test-account:test-twilio-token").toString("base64")}`,
    "Content-Type": "application/x-www-form-urlencoded",
  });
  expect(String(init.body)).toContain("To=%2B14155552671");
  expect(String(init.body)).toContain("From=%2B14155550000");
  expect(String(init.body)).toContain("House+rent");
});

it("classifies provider throttling as retryable and invalid requests as permanent", async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 429,
    text: async () => JSON.stringify({ code: 20429, message: "Too many requests" }),
  });
  await expect(
    new ResendEmailNotificationProvider().send(message),
  ).rejects.toMatchObject({
    permanent: false,
    message: expect.stringContaining("code 20429"),
  });

  fetchMock.mockResolvedValueOnce({
    ok: false,
    status: 400,
    text: async () =>
      JSON.stringify({
        code: 21608,
        message: "The number +14155552671 is not verified for this trial account",
      }),
  });
  const smsFailure = new TwilioSmsNotificationProvider().send(message);
  await expect(smsFailure).rejects.toMatchObject({
    permanent: true,
    message: expect.stringContaining("code 21608"),
  });
  await expect(smsFailure).rejects.toMatchObject({
    message: expect.not.stringContaining("+14155552671"),
  });

  expect(isPermanentProviderError(new Error("network timeout"))).toBe(false);
});

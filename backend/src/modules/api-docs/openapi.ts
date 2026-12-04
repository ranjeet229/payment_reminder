const ok = {
  description: "Successful response",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: { success: { type: "boolean", example: true }, data: {} },
      },
    },
  },
};
const error = {
  description: "Standard error response",
  content: {
    "application/json": { schema: { $ref: "#/components/schemas/Error" } },
  },
};
const idParameter = {
  in: "path",
  name: "id",
  required: true,
  schema: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
};

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Monthly Payment Reminder API",
    version: "1.0.0",
    description:
      "PayPing uses server-managed, HTTP-only cookie sessions. Create an account or sign in before accessing user-scoped endpoints.",
  },
  servers: [{ url: "/" }],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "payping_session",
      },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          error: {
            type: "object",
            properties: {
              code: {
                type: "string",
                enum: [
                  "VALIDATION_ERROR",
                  "INVALID_JSON",
                  "INVALID_ID",
                  "INVALID_IDEMPOTENCY_KEY",
                  "IDEMPOTENCY_KEY_REUSED",
                  "DUPLICATE_RESOURCE",
                  "REMINDER_NOT_FOUND",
                  "OCCURRENCE_NOT_FOUND",
                  "USER_NOT_FOUND",
                  "UNAUTHORIZED",
                  "SESSION_EXPIRED",
                  "INVALID_CREDENTIALS",
                  "EMAIL_ALREADY_REGISTERED",
                  "AUTH_RATE_LIMITED",
                  "RATE_LIMITED",
                  "DATABASE_UNAVAILABLE",
                  "ROUTE_NOT_FOUND",
                  "INTERNAL_SERVER_ERROR",
                ],
              },
              message: { type: "string" },
            },
          },
        },
        example: {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Due day must be between 1 and 31",
          },
        },
      },
      Reminder: {
        type: "object",
        required: ["title", "category", "amount", "currency", "dueDay"],
        properties: {
          title: { type: "string", example: "House Rent" },
          category: { type: "string", enum: ["STAFF", "BILL"] },
          amount: { type: "number", example: 25000 },
          currency: { type: "string", example: "INR" },
          dueDay: { type: "integer", minimum: 1, maximum: 31 },
          reminderDaysBefore: {
            type: "integer",
            minimum: 0,
            maximum: 30,
            default: 1,
          },
          notificationTime: { type: "string", example: "09:00" },
          timezone: { type: "string", example: "Asia/Kolkata" },
        },
      },
      ReminderPatch: {
        type: "object",
        additionalProperties: false,
        minProperties: 1,
        properties: {
          title: { type: "string", minLength: 1, maxLength: 120 },
          category: { type: "string", enum: ["STAFF", "BILL"] },
          amount: { type: "number", minimum: 0 },
          currency: {
            type: "string",
            enum: [
              "USD",
              "INR",
              "EUR",
              "GBP",
              "CAD",
              "AUD",
              "SGD",
              "AED",
              "JPY",
            ],
          },
          dueDay: { type: "integer", minimum: 1, maximum: 31 },
          reminderDaysBefore: { type: "integer", minimum: 0, maximum: 30 },
          notificationTime: { type: "string", example: "09:00" },
          timezone: { type: "string", example: "Asia/Kolkata" },
        },
      },
    },
  },
  paths: {
    "/api/v1/auth/signup": {
      post: {
        summary: "Create an account and start a session",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", minLength: 1, maxLength: 100 },
                  email: { type: "string", format: "email", maxLength: 254 },
                  password: { type: "string", minLength: 8, maxLength: 128 },
                  timezone: { type: "string", example: "Asia/Kolkata" },
                },
              },
            },
          },
        },
        responses: { "201": ok, "400": error, "409": error, "429": error },
      },
    },
    "/api/v1/auth/signin": {
      post: {
        summary: "Sign in and start a session",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8, maxLength: 128 },
                  rememberMe: { type: "boolean", default: false },
                },
              },
            },
          },
        },
        responses: { "200": ok, "400": error, "401": error, "429": error },
      },
    },
    "/api/v1/auth/logout": {
      post: {
        summary: "Revoke the current session",
        security: [{ sessionCookie: [] }],
        responses: { "200": ok, "401": error },
      },
    },
    "/api/v1/reminders": {
      get: {
        summary: "List reminders",
        parameters: [
          {
            in: "query",
            name: "page",
            schema: { type: "integer", default: 1 },
          },
          {
            in: "query",
            name: "limit",
            schema: { type: "integer", maximum: 100, default: 20 },
          },
          {
            in: "query",
            name: "category",
            schema: { type: "string", enum: ["STAFF", "BILL"] },
          },
          { in: "query", name: "isActive", schema: { type: "boolean" } },
          {
            in: "query",
            name: "search",
            schema: { type: "string", maxLength: 100 },
          },
          {
            in: "query",
            name: "sortBy",
            schema: {
              type: "string",
              enum: ["createdAt", "title", "dueDay", "amount"],
            },
          },
          {
            in: "query",
            name: "sortOrder",
            schema: { type: "string", enum: ["asc", "desc"] },
          },
        ],
        responses: { "200": ok, "400": error },
      },
      post: {
        summary: "Create a reminder",
        parameters: [
          {
            in: "header",
            name: "Idempotency-Key",
            schema: { type: "string", maxLength: 128 },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Reminder" },
            },
          },
        },
        responses: { "201": ok, "400": error, "409": error },
      },
    },
    "/api/v1/reminders/upcoming": {
      get: { summary: "List upcoming occurrences", responses: { "200": ok } },
    },
    "/api/v1/reminders/{id}": {
      parameters: [idParameter],
      get: {
        summary: "Get a reminder",
        responses: { "200": ok, "404": error },
      },
      patch: {
        summary: "Update editable reminder fields",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ReminderPatch" },
            },
          },
        },
        responses: { "200": ok, "400": error, "404": error },
      },
      delete: {
        summary: "Soft-delete and cancel future occurrences",
        responses: { "200": ok, "404": error },
      },
    },
    "/api/v1/reminders/{id}/status": {
      parameters: [idParameter],
      patch: {
        summary: "Activate or deactivate a reminder",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["isActive"],
                properties: { isActive: { type: "boolean" } },
              },
            },
          },
        },
        responses: { "200": ok, "400": error },
      },
    },
    "/api/v1/reminders/{id}/mark-paid": {
      parameters: [idParameter],
      post: {
        summary: "Mark the nearest unpaid occurrence paid",
        responses: { "200": ok, "404": error },
      },
    },
    "/api/v1/reminders/{id}/snooze": {
      parameters: [idParameter],
      post: {
        summary: "Snooze the next pending occurrence",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["durationMinutes"],
                properties: {
                  durationMinutes: {
                    type: "integer",
                    minimum: 1,
                    maximum: 10080,
                  },
                },
              },
            },
          },
        },
        responses: { "200": ok, "400": error, "404": error },
      },
    },
    "/api/v1/reminders/{id}/history": {
      parameters: [idParameter],
      get: {
        summary: "Get occurrence and delivery history",
        parameters: [
          {
            in: "query",
            name: "page",
            schema: { type: "integer", minimum: 1, default: 1 },
          },
          {
            in: "query",
            name: "limit",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: { "200": ok, "400": error, "404": error },
      },
    },
    "/api/v1/users/preferences": {
      get: {
        summary: "Read notification preferences",
        responses: { "200": ok, "404": error },
      },
      patch: {
        summary: "Update notification preferences",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  emailEnabled: { type: "boolean" },
                  pushEnabled: { type: "boolean" },
                  inAppEnabled: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: { "200": ok, "400": error },
      },
    },
    "/api/v1/users/me": {
      get: {
        summary: "Read the current demo user profile",
        responses: { "200": ok, "404": error },
      },
    },
    "/api/v1/health": {
      get: { summary: "Liveness check", responses: { "200": ok } },
    },
    "/api/v1/ready": {
      get: {
        summary: "Readiness check including MongoDB",
        responses: { "200": ok, "503": error },
      },
    },
  },
};

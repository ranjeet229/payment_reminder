# Monthly Payment Reminder System

A runnable TypeScript/Express API for recurring monthly payments. MongoDB is the primary store; monthly occurrences are persisted and claimed atomically. Reminder alerts can be delivered in-app, by email through Resend, and by SMS through Twilio when provider credentials are configured.

## Features

- Reminder CRUD, category/active/search filters, pagination, sorting, soft deletion, and activation.
- Monthly occurrences with month-end clamping, IANA timezones, snoozing, payment marking, and delivery history.
- Zod request validation, per-user ownership filters, rate limiting, consistent errors, and Swagger UI.
- MongoDB-backed scheduler with atomic claims, stale-claim leases, bounded retries, and per-channel delivery logs.
- Demo seed data for cook, cleaner, driver, dog walker, rent, and electricity payments.

## Technology choices

Node.js 22, TypeScript strict mode, Express 4, MongoDB 7/Mongoose, Zod, Luxon, node-cron, Jest, Supertest, Docker Compose, and Swagger UI. A queue is deliberately omitted from the local MVP: the core flow works with MongoDB and no Redis or provider credentials. Production can introduce BullMQ + Redis or Amazon SQS without changing the reminder CRUD model.

## Architecture

```mermaid
flowchart LR
    Client --> API[Express modular monolith]
    API --> Mongo[(MongoDB)]
    API -->|create/update occurrences| Mongo
    Cron[Scheduler process] -->|atomic claim| Mongo
    Cron --> Notify[Notification provider interface]
    Notify --> Mock[Mock provider / structured logs]
    Cron -->|attempt history| Mongo
```

In the MVP, the scheduler runs in the API process. For production, run it as a separate process and run notification workers independently. The single process can be scaled horizontally because MongoDB performs occurrence claims atomically.

## Data model and indexes

- `User`: name, unique normalized email, timezone, notification preferences, and an optional SMS phone number (E.164; excluded from general profile reads).
- `Reminder`: owner, title, `STAFF`/`BILL`, amount/currency, due day, lead time, local notification time/timezone, active/deleted state.
- `ReminderOccurrence`: owner/reminder, UTC due timestamp, local calendar `dueDateKey` (`yyyy-MM-dd`), UTC scheduled timestamp, state and processing/retry fields.
- `NotificationLog`: occurrence/owner, channel/provider, attempt outcome, error, and timestamp.

Important indexes:

- Reminder unique email idempotency is scoped by `{ userId, idempotencyKey }` and partial so reminders without a key remain unrestricted.
- Occurrence uniqueness is `{ reminderId: 1, dueDateKey: 1 }`. The local calendar key avoids treating the same recurring month as different merely because UTC offsets differ. `dueDate` is still stored as a UTC `Date` for range queries. Cancellation also has `{ reminderId: 1, status: 1, dueDate: 1 }`.
- Occurrence dispatch uses `{ status: 1, scheduledAt: 1 }`; history uses `{ userId: 1, dueDate: 1, status: 1 }`.
- Reminder lists use owner/active/deleted and owner/deleted/created-time compound indexes. Notification history uses owner/time and occurrence/time.

Mongoose creates indexes at application startup. Unique-index enforcement must complete before scheduler/API traffic is accepted.

## API

Base path: `/api/v1`; all responses use `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code": "...", "message": "..." } }`.

| Method | Path                       | Purpose                                                                                  |
| ------ | -------------------------- | ---------------------------------------------------------------------------------------- |
| POST   | `/reminders`               | Create; accepts optional `Idempotency-Key`                                               |
| GET    | `/reminders`               | List; `page`, `limit` (max 100), `category`, `isActive`, `search`, `sortBy`, `sortOrder` |
| GET    | `/reminders/upcoming`      | Upcoming occurrences in the next 30 days                                                 |
| GET    | `/reminders/:id`           | Read one owned reminder                                                                  |
| PATCH  | `/reminders/:id`           | Update editable fields; future pending occurrences are recalculated                      |
| DELETE | `/reminders/:id`           | Soft-delete and cancel future pending occurrences                                        |
| PATCH  | `/reminders/:id/status`    | Activate/deactivate                                                                      |
| POST   | `/reminders/:id/mark-paid` | Mark the nearest unpaid occurrence paid                                                  |
| POST   | `/reminders/:id/snooze`    | Snooze next pending occurrence; `durationMinutes` 1–10080                                |
| GET    | `/reminders/:id/history`   | Paginated occurrence and notification history                                            |
| POST   | `/auth/signup`             | Create an account and set an HTTP-only session cookie                                    |
| POST   | `/auth/signin`             | Verify credentials and set an HTTP-only session cookie                                  |
| POST   | `/auth/logout`             | Revoke the current session                                                              |
| GET    | `/users/me`                | Read the signed-in user's profile                                                        |
| GET    | `/users/preferences`       | Read email/SMS/in-app preferences, saved phone number, and provider readiness             |
| PATCH  | `/users/preferences`       | Update preferences and save an SMS phone number in E.164 format                           |
| GET    | `/health`                  | Liveness                                                                                 |
| GET    | `/ready`                   | Readiness including Mongo connectivity                                                   |

Interactive OpenAPI documentation is at `/api-docs`. Request bodies reject unknown fields. Supported currencies for this demo are USD, INR, EUR, GBP, CAD, AUD, SGD, AED, and JPY.

For a fresh Render and Vercel deployment, follow the deployment guide in the
repository's [root README](../README.md#deploy-from-a-new-github-repository).

## Authentication and security

Authentication uses scrypt password hashes and random, server-side sessions. Only a SHA-256 hash of each session token is stored in MongoDB; the raw token is issued in an HTTP-only, SameSite=Lax cookie. The cookie is Secure by default in production; `SESSION_COOKIE_SECURE` can override this, and local Docker Compose defaults it to `false` for HTTP development. Set it to `true` behind HTTPS. Sessions expire after 12 hours by default or 30 days when “Keep me signed in” is selected, and logout revokes the stored session. Authentication routes have an additional process-local rate limit. Deploy behind HTTPS, configure a shared rate-limit store for multiple API instances, and consider email verification, password reset, and stronger CSRF controls before a public production launch.

## Scheduling and recurrence

Reminder times are interpreted in their configured IANA timezone; stored timestamps are UTC. Each month is calculated from its calendar year/month, never by adding 30 days. A due day beyond the month length is clamped: day 31 becomes the last day of February (including leap years) or April; a day 29/30 follows the same rule. The due date key remains the local `yyyy-MM-dd`.

On create/update/activation, occurrences are generated within the configurable horizon (default 60 days). Updating cancels future pending/snoozed rows, then recreates their current schedule; sent/paid history is retained. Deactivation and deletion cancel future pending rows. The periodic scheduler also fills missing occurrences, recovers expired `PROCESSING` leases, and claims each due occurrence with a conditional `findOneAndUpdate`; a second scheduler cannot claim a row already moved out of a claimable state. Schedules up to five minutes late remain eligible so a scheduler tick can deliver a reminder set for the current minute; older missed schedules are skipped.

The local scheduler scans a rotating bounded batch of up to 500 active reminders per tick and processes at most 100 due occurrences. A process-local overlap guard only prevents overlapping local ticks; MongoDB atomic claims provide cross-instance concurrency control. For multi-instance production operation, make occurrence generation a paginated, continuously advancing database job and run it separately from workers. Configure the processing lease above normal provider latency and alert on repeated lease expiry.

## Notification reliability

The scheduler creates the in-app alert and concurrently sends enabled external channels. Email is sent by Resend using the account email; SMS is sent by Twilio to the user's saved E.164 phone number. Configure `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL`, plus `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and an SMS-enabled `TWILIO_FROM_NUMBER` in the backend environment. Provider credentials are never sent to the frontend. Enabled delivery channels are logged separately, and a successful channel is not resent when another channel is retried.

Retry delay is exponential (30 seconds base, capped at one hour), with a configurable maximum attempt count (default 5); exhausted/permanent failures become `FAILED` and are visible in history as the MVP dead-letter state. Delivery remains at-least-once if a provider accepts a message but the process crashes before its success log is stored.

Assume at-least-once processing, not exactly-once delivery. A provider might accept a message and the worker could crash before it stores `SENT`; lease recovery will then retry and a duplicate could be delivered. A provider-supported idempotency key based on the occurrence ID reduces that risk. Persist a transactional outbox and use SQS or BullMQ + Redis in production to durably hand off work; queue consumers still need idempotent state transitions.

## Scaling assumptions (1 million users)

Assume six reminders per user: about **6 million reminder configurations** and **6 million due occurrences per month**. That is roughly **200,000 occurrences/day** or **2.3/second averaged across a day** (using 30 days). A planning peak of 20× average is about **46/second**, but that average-derived number is not a capacity guarantee: due-day clustering, timezone boundaries, retries, provider quotas, and backfills can create much larger short bursts. Load-test burst distributions and size queue/worker concurrency and database capacity to measured peak, with backpressure.

A 60-day persisted horizon can approach **12 million pending occurrence documents** in steady state; measure document/index storage and adjust the horizon. Keep indexes aligned to claim (`status`, `scheduledAt`), unique generation (`reminderId`, `dueDateKey`), ownership, and history access. Use a replica set for availability and transactions if a future workflow needs them. Shard only after measured single-cluster limits: likely shard reminder/occurrence data by a user-derived key, while ensuring unique indexes are compatible with the shard key.

For production, horizontally scale stateless API instances behind a load balancer, pool Mongo connections per process, and separate API, occurrence-generation, and queue-worker processes. Autoscale workers on queue depth/age and provider throughput; apply per-provider rate limits and backpressure. Cache only low-churn preferences/reference data with explicit invalidation. Add distributed rate limiting, structured logs, metrics for schedule lag/retry/lease expiry/provider rejection, tracing, and alerts. A modular monolith plus independently scaled workers is sufficient initially; microservices are not required.

## Local setup

Requirements: Node.js 22+, npm, and Docker Desktop (or a local MongoDB).

```powershell
if (-not (Test-Path .env)) { throw "Create .env and configure MONGODB_URI first." }
npm install
npm run dev
```

Or start the containerized app and MongoDB:

```powershell
docker compose up --build
```

The API listens at `http://localhost:3000`. Create an account through the frontend or `POST /api/v1/auth/signup`; the server no longer creates a shared demo user. Keep `.env` local because it may contain database credentials; `.gitignore` excludes it. Main environment variables: `MONGODB_URI`, `PORT`, `SESSION_COOKIE_SECURE`, `SCHEDULER_ENABLED`, `SCHEDULER_INTERVAL_CRON`, `SCHEDULING_HORIZON_DAYS`, `MAX_NOTIFICATION_ATTEMPTS`, `PROCESSING_LEASE_SECONDS`, and the optional Resend/Twilio variables listed above. Create `.env` locally and add credentials; the repository does not include an `.env.example` file.

Seed sample data:

```powershell
# With a locally running MongoDB:
$env:SEED_USER_EMAIL = "your-account@example.com"
npm run seed

# With Docker Compose:
docker compose exec -e SEED_USER_EMAIL="your-account@example.com" app node dist/scripts/seed.js
```

## Demo

After signing up, the browser stores the session in an HTTP-only cookie. For command-line API calls, preserve and send that cookie.

```powershell
$base = "http://localhost:3000/api/v1"
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
Invoke-RestMethod -Method Post "$base/auth/signup" -WebSession $session -ContentType "application/json" -Body '{"name":"PayPing User","email":"you@example.com","password":"replace-with-a-strong-password"}'
$created = Invoke-RestMethod -Method Post "$base/reminders" -WebSession $session -ContentType "application/json" -Body '{"title":"House Rent","category":"BILL","amount":25000,"currency":"INR","dueDay":1,"reminderDaysBefore":2,"notificationTime":"09:00","timezone":"Asia/Kolkata"}'
$id = $created.data._id
Invoke-RestMethod "$base/reminders" -WebSession $session
Invoke-RestMethod "$base/reminders/$id" -WebSession $session
Invoke-RestMethod -Method Patch "$base/reminders/$id" -WebSession $session -ContentType "application/json" -Body '{"amount":26000}'
Invoke-RestMethod -Method Post "$base/reminders/$id/mark-paid" -WebSession $session
Invoke-RestMethod -Method Post "$base/reminders/$id/snooze" -WebSession $session -ContentType "application/json" -Body '{"durationMinutes":60}'
Invoke-RestMethod "$base/reminders/upcoming" -WebSession $session
Invoke-RestMethod "$base/reminders/$id/history" -WebSession $session
Invoke-RestMethod -Method Delete "$base/reminders/$id" -WebSession $session
```

## Development commands

```powershell
npm run build
npm run lint
npm test
npm run test:integration
npm run format
```

## Known limitations and production improvements

- Authentication does not include email verification, account recovery, or password-reset flows.
- External email/SMS delivery requires configured Resend/Twilio accounts, verified sender identities, adequate provider credits, and production monitoring for quotas and delivery failures.
- Cron is process-local and generation is intentionally bounded; production should run a separately scaled generator and durable queue/worker fleet with distributed metrics and controls.
- Rate limiting is per process; no distributed limiter is configured.
- The provider failure boundary cannot eliminate duplicates if external delivery succeeds but persistence fails; that is an at-least-once system trade-off.

Trade-off: the implementation keeps core CRUD and scheduling easy to run with MongoDB alone, while the provider interface and persisted occurrence state leave a clean path to production queue workers.

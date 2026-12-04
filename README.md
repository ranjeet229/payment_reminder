# PayPing

**Never Miss a Payment. Stay in Control.**

PayPing is a full-stack monthly payment manager for household bills and recurring staff payments. The repository keeps the existing Express/MongoDB API separate from a new responsive React dashboard.

## Project layout

- [`frontend/`](./frontend) — React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Recharts, and Lucide.
- [`backend/`](./backend) — the existing Express/Mongoose API, scheduler, seed script, and tests. See [backend documentation](./backend/README.md).

The public landing page is at `/`, sign-in is at `/signin`, and registration is at `/signup`. Authentication uses backend-managed HTTP-only sessions; the protected, API-backed dashboard is at `/dashboard` and greets the signed-in user by name.

## Run locally

Requirements: Node.js 22+, npm, and MongoDB (local or Docker).

### Start MongoDB and the API

Using Docker Compose from the repository root:

```powershell
if (-not (Test-Path backend\.env)) { throw "Create backend\.env and configure MONGODB_URI first." }
docker compose --env-file backend\.env -f backend\docker-compose.yml up --build
```

Keep `backend\.env` local; it may contain database credentials and is excluded by `.gitignore`.

Or, with a local MongoDB, open a PowerShell terminal:

```powershell
Set-Location backend
npm install
npm run dev
```

The API listens at `http://localhost:3000`. To add the documented sample payments to the database, run `npm run seed` from `backend/`.

### Start the frontend

In another PowerShell terminal:

```powershell
Set-Location frontend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The Vite development proxy forwards `/api` requests to `http://localhost:3000`.

Frontend environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | API base path used by the browser |
| `VITE_PROXY_TARGET` | `http://localhost:3000` | Backend target for the local Vite proxy |

For a deployed frontend, configure `VITE_API_BASE_URL` to the backend API URL and provide a same-origin reverse proxy or configure CORS at the hosting layer.

## Frontend-to-backend integration map

All responses use the backend envelope `{ success, data }`; API errors are displayed from its `{ error: { message } }` body.

| Frontend feature | Existing API contract |
| --- | --- |
| Dashboard monthly commitments and reminder counts | `GET /api/v1/reminders?page=&limit=` |
| Upcoming payments | `GET /api/v1/reminders/upcoming` |
| Create reminder | `POST /api/v1/reminders` (`Idempotency-Key` included) |
| Edit reminder | `PATCH /api/v1/reminders/:id` |
| Pause or activate | `PATCH /api/v1/reminders/:id/status` |
| Delete reminder | `DELETE /api/v1/reminders/:id` |
| Mark payment occurrence paid | `POST /api/v1/reminders/:id/mark-paid` |
| Snooze pending occurrence | `POST /api/v1/reminders/:id/snooze` |
| Payment history and notification attempts | `GET /api/v1/reminders/:id/history` for each listed reminder; combined in the browser because the API does not expose a global history route |
| Create account / sign in / sign out | `POST /api/v1/auth/signup`, `POST /api/v1/auth/signin`, `POST /api/v1/auth/logout` |
| Signed-in profile | `GET /api/v1/users/me` |
| Notification preferences (added read route) | `GET /api/v1/users/preferences`; updates use existing `PATCH /api/v1/users/preferences` |
| API availability | `GET /api/v1/health`, `GET /api/v1/ready` |

New reminders use the backend's supported categories (`STAFF`, `BILL`), currencies, due-day range, notification lead-time range, `HH:mm` notification time, and IANA timezone validation. The UI presents those backend categories as “Staff salary” and “Household bill.”

## Current limitations

- **Authentication:** accounts use server-managed HTTP-only sessions; email verification, password reset, and account recovery are not implemented. Deploy behind HTTPS.
- **Notifications:** the backend uses a mock provider. Preference updates are saved, but actual email and push delivery are not configured.
- **History:** payment occurrences and notification attempts are distinct; a delivered notification is not presented as proof of payment. The history view composes per-reminder history responses because there is no global history endpoint.
- **Profile:** profile details are read-only because the backend has no profile update endpoint.
- **Dashboard totals:** monthly commitment amounts are recurring reminder amounts; “paid this month” is based on occurrences actually marked `PAID`. Amounts across different currencies are not combined into a converted total.

## Checks

Run backend tests and build:

```powershell
Set-Location backend
npm test
npm run build
```

Run the frontend type-check and production build:

```powershell
Set-Location frontend
npm run build
```

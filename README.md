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

Notification delivery configuration belongs in `backend\.env`. Set `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` for email, and `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` for SMS. Never put provider credentials in frontend environment variables or commit them.

## Deploy from a new GitHub repository

These steps deploy the API to Render and the Vite frontend to Vercel from this
single repository. Push the latest code to GitHub first; hosting providers
deploy commits, not uncommitted changes in your local folder. Never commit
`backend\.env`, `frontend\.env`, database credentials, or provider API keys.
Check `git status` before committing and push the branch connected to Render and
Vercel (this checkout currently uses `master`).

### 1. Prepare MongoDB Atlas

1. Create or choose an Atlas cluster.
2. Create a database user with a strong password and access limited to the
   PayPing database.
3. Configure Atlas Network Access to allow the Render service's outbound IP
   addresses. If your Render plan provides static outbound IPs, use those.
4. Copy the Atlas connection URI for the application. Use this URI in Render;
   do not use the local Docker Compose URI (`mongodb://mongo:27017/...`).

### 2. Deploy the backend to Render

1. In Render, choose **New → Web Service** and connect this GitHub repository.
   Select the branch you pushed (this checkout currently uses `master`).
2. Set:
   - **Runtime:** Docker
   - **Root Directory:** `backend`
   - **Dockerfile Path:** `./Dockerfile`
   - **Docker Context Directory:** `.`
   - **Health Check Path:** `/api/v1/ready`
3. Leave build and start commands blank. The Dockerfile runs `npm ci`,
   `npm run build`, and `node dist/server.js`.
4. In **Environment**, add:

   | Key | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `SESSION_COOKIE_SECURE` | `true` |
   | `SCHEDULER_ENABLED` | `true` |
   | `MONGODB_URI` | Your Atlas connection URI |

   Render supplies `PORT`; don't set it manually. Add Resend or Twilio
   credentials only when those delivery providers are ready to use. Store
   secrets in Render's Environment settings, never in the repository.
5. Choose an always-on paid web-service instance for reliable scheduled
   reminders. The scheduler runs inside the API process; Render free services
   spin down when idle, so reminders can be delayed while the service sleeps.
6. Deploy and wait for the service to report **Live**. Verify both endpoints:

   ```text
   https://<render-service>.onrender.com/api/v1/health
   https://<render-service>.onrender.com/api/v1/ready
   ```

   Both should return a successful response; `/ready` also checks MongoDB.

### 3. Deploy the frontend to Vercel

The backend uses HTTP-only session cookies and does not currently enable
cross-origin CORS. Use a Vercel rewrite so browser requests remain same-origin:

1. In Vercel, import the same GitHub repository and set **Root Directory** to
   `frontend`. Use the Vite preset, build command `npm run build`, and output
   directory `dist`.
2. In `frontend/vercel.json`, add a rewrite that proxies API requests to your
   Render service. Replace the hostname with the one Render assigned:

   ```json
   {
     "rewrites": [
       {
         "source": "/api/v1/:path*",
         "destination": "https://<render-service>.onrender.com/api/v1/:path*"
       },
       {
         "source": "/(.*)",
         "destination": "/index.html"
       }
     ]
   }
   ```

3. Keep `VITE_API_BASE_URL` unset or set it to `/api/v1` in Vercel. Do not set
   `VITE_PROXY_TARGET` in Vercel; that variable is only for local Vite
   development.
4. Commit and push `frontend/vercel.json`, then redeploy the Vercel project.
   Open the Vercel URL, sign up, and verify that the dashboard survives a page
   refresh. This confirms the API proxy and session cookie are working.

For provider notifications, separately configure Resend with a verified sender
domain and Twilio with an eligible sender number. The frontend currently
prevents enabling email and SMS notifications until those features are ready.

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
| Notification preferences and SMS phone number | `GET /api/v1/users/preferences`; updates use `PATCH /api/v1/users/preferences` |
| API availability | `GET /api/v1/health`, `GET /api/v1/ready` |

New reminders use the backend's supported categories (`STAFF`, `BILL`), currencies, due-day range, notification lead-time range, `HH:mm` notification time, and IANA timezone validation. The UI presents those backend categories as “Staff salary” and “Household bill.”

## Current limitations

- **Authentication:** accounts use server-managed HTTP-only sessions; email verification, password reset, and account recovery are not implemented. Deploy behind HTTPS.
- **Notifications:** email uses Resend and SMS uses Twilio when their credentials and sender details are configured in `backend\.env`. SMS numbers are stored in E.164 format. In-app, email, and SMS deliveries are sent for the same scheduled reminder when all are enabled.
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

# Frizz — barber appointment booking

A small full-stack web app for a single barber who works irregular hours. The barber
(admin) publishes weekly availability, blocks off time, and approves/declines requests.
Customers sign in with Google, see open slots, and request appointments.

- **Frontend:** React 19 + Vite, TanStack Router + Query, shadcn/ui + Tailwind v4,
  bilingual **HR/EN** (react-i18next), Europe/Zagreb-aware slot times.
- **Backend:** Node + Express, Drizzle ORM + better-sqlite3 (SQLite), Google ID-token
  auth with an httpOnly JWT session cookie, admin gated by an email allowlist.
- **Deploy:** a single Railway service (Node serves the built SPA **and** `/api`), SQLite on
  a Railway **Volume**.

---

## 1. Local development

### Prerequisites
- Node **22.x** (see `.nvmrc`). Node 24 also works locally.
- **pnpm** — enable via Corepack (`corepack enable`) or install with `npm i -g pnpm`.
- A Google OAuth Client ID (see section 3) — optional for everything except login.

### Setup
```bash
pnpm install
cp .env.example .env          # then edit values (see below)
pnpm dev                      # client on :5173, API on :3000 (Vite proxies /api)
```

Open http://localhost:5173.

### `.env` for local dev
```env
DB_PATH=./local.db
NODE_ENV=development
PORT=3000
GOOGLE_CLIENT_ID=<your-web-client-id>.apps.googleusercontent.com
SESSION_JWT_SECRET=<any long random string>
ADMIN_EMAILS=filipo.bosnjak@gmail.com
TZ=Europe/Zagreb
VITE_GOOGLE_CLIENT_ID=<same as GOOGLE_CLIENT_ID>
```
`SESSION_JWT_SECRET` has a dev fallback, but set a real one. Without `GOOGLE_CLIENT_ID`
the server still boots; only Google sign-in is disabled.

### Scripts
| Script | What it does |
| --- | --- |
| `pnpm dev` | Vite client + `tsx` server with watch |
| `pnpm build` | `vite build` → `dist/public`, then esbuild → `dist/server.cjs` |
| `pnpm start` | Run the production server (`node dist/server.cjs`) |
| `pnpm typecheck` | `tsc` across app + server |
| `pnpm db:generate` | Generate Drizzle SQL migrations from `server/db/schema.ts` |
| `pnpm db:seed` | Apply migrations + seed default services |
| `pnpm db:studio` | Drizzle Studio |
| `pnpm itest` | End-to-end API integration test (boots a server on :3022) |
| `pnpm e2e` | Full browser E2E (Testcontainers builds + runs the app image, Playwright drives admin→customer booking) |

> **`pnpm e2e` prerequisites:** Docker running + Chromium installed once with
> `pnpm exec playwright install chromium`. It builds the Docker image, boots it
> with `ALLOW_TEST_LOGIN=1` (a dev-only seam that mints sessions without Google),
> and asserts a customer can see availability the admin just created. The browser
> clock is pinned so the run is deterministic regardless of weekday.

Migrations are applied automatically at server startup; you rarely run them by hand.

---

## 2. How it works

- **Auth:** the SPA shows the Google "Sign in" button (GIS, ID-token mode). On success it
  POSTs the Google credential to `/api/auth/google`; the server verifies it with
  `google-auth-library`, requires `email_verified`, upserts the user, derives the role
  from `ADMIN_EMAILS`, and sets an httpOnly `session` JWT cookie. **Role is re-derived
  from the allowlist on every admin request** — the JWT role is only a cache.
- **Availability:** the admin creates dated **availability windows** (the weekly plan) and
  **blocks** (sub-ranges marked unavailable).
- **Slots:** computed on read by slicing windows into 30-minute steps for the chosen
  service's duration, minus blocks, minus active bookings, minus past times. All slot math
  is epoch-ms (DST-safe); the client formats in Europe/Zagreb.
- **Bookings:** every booking is a **request** (`pending`). The overlap check + insert run
  in one synchronous SQLite transaction, so two requests can't take the same slot.
  Pending requests hold the slot. The admin **approves** (re-checked against approved
  bookings) or **declines**. Customers see status changes in-app; the admin bell badge
  polls the pending count every 30 s.

The first admin login is whoever is listed in `ADMIN_EMAILS` (currently
`filipo.bosnjak@gmail.com`). Add more emails comma-separated.

---

## 3. Google OAuth setup (one-time)

1. Go to **Google Cloud Console → APIs & Services → Credentials**.
2. Configure the **OAuth consent screen** (External is fine; you can keep it in *Testing*).
3. **Create credentials → OAuth client ID → Web application.**
4. **Authorized JavaScript origins** — add every origin the app runs on:
   - `http://localhost:5173` (local dev)
   - `https://<your-app>.up.railway.app` (after you have the Railway domain — section 4)
   - any custom domain
5. No redirect URI is needed for ID-token mode.
6. Copy the **Client ID** into `GOOGLE_CLIENT_ID` **and** `VITE_GOOGLE_CLIENT_ID`.
   You do **not** need the client secret.

> `VITE_GOOGLE_CLIENT_ID` is inlined at build time — changing it requires a **rebuild**.

---

## 4. Deploy to Railway

Install the CLI and log in:
```bash
npm i -g @railway/cli
railway login
```

From the project root:
```bash
railway init                 # create the project
railway link                 # link this folder to the project + environment
```

**Create a Volume** for the SQLite DB (this is the only copy of your data):
- Railway dashboard → your service → **Cmd/Ctrl+K → New Volume**, mount path **`/data`**
  (or `railway volume add`).

Set environment variables (generate a secret with `openssl rand -base64 48`):
```bash
railway variables \
  --set "DB_PATH=/data/app.db" \
  --set "NODE_ENV=production" \
  --set "GOOGLE_CLIENT_ID=<your-web-client-id>.apps.googleusercontent.com" \
  --set "VITE_GOOGLE_CLIENT_ID=<same client id>" \
  --set "SESSION_JWT_SECRET=<random>" \
  --set "ADMIN_EMAILS=filipo.bosnjak@gmail.com" \
  --set "TZ=Europe/Zagreb"
```

Deploy and get a domain:
```bash
railway up                   # Railway builds the Dockerfile, then runs `node dist/server.cjs`
railway domain               # generates https://<app>.up.railway.app (auto HTTPS)
```

Finally, add the Railway domain (and any custom domain) to the Google OAuth client's
**Authorized JavaScript origins** (section 3, step 4), then sign in with the allowlisted
account and create a service + availability window.

`railway.toml` sets the Docker builder; the multi-stage `Dockerfile` builds the
client + server with pnpm and produces a Node 22 runtime image. `NODE_ENV=production`
is baked into the image, and the app **fails closed** — it refuses to boot in
production without a real `SESSION_JWT_SECRET` (≥32 chars) and an **absolute** `DB_PATH`.
`VITE_GOOGLE_CLIENT_ID` is consumed as a Docker **build arg** (the SPA inlines it at
build time); Railway passes service variables as build args automatically, so just
set it as a variable as shown above.

### Run the container locally (optional)
The easiest way to run the **built** app in Docker is Docker Compose:
```bash
cp .env.example .env          # set GOOGLE_CLIENT_ID + VITE_GOOGLE_CLIENT_ID (for login)
docker compose up --build     # → http://localhost:3000
```
`compose.yaml` uses a named volume `frizz-data` for the SQLite DB and runs in
**development** mode on purpose — Secure cookies aren't sent over plain
`http://localhost`, so production mode would break login locally (Railway serves
the same image over HTTPS, where it runs in production). For everyday work with
hot-reload, prefer `pnpm dev`. Tear down with `docker compose down` (add `-v` to
also drop the DB volume).

### Backups (important)
A single Railway Volume has **no automatic backups**. Periodically download the DB:
```bash
railway volume                # inspect; download app.db + app.db-wal + app.db-shm
```

---

## 5. Project structure
```
server/
  index.ts            Express app: middleware, routes, static SPA, error handler
  env.ts              env parsing/validation + ADMIN_EMAILS
  db/                 schema.ts, client.ts (pragmas + runtime migrate), seed
  lib/                auth, time/slot math, http errors, validation, serialization
  middleware/auth.ts  authenticate / requireUser / requireAdmin
  routes/             auth, services, slots, bookings, notifications, admin
src/
  routes/             TanStack file-based routes (_app/* customer, _admin/* admin)
  components/         app shell, week schedule, bells, shadcn ui/
  lib/                api client, query keys/hooks, datetime (Europe/Zagreb), types
  auth/               me query + useAuth/useLogin/useLogout
  i18n/               react-i18next + hr.json / en.json
drizzle/              generated SQL migrations (committed)
Dockerfile            multi-stage build (pnpm) → Node 22 runtime image
compose.yaml          run the built app locally in Docker
railway.toml          Railway build/deploy config (Docker builder)
pnpm-workspace.yaml   pnpm settings (allows native build scripts)
```

## 6. Notes & gotchas
- **SQLite must live on the volume.** `DB_PATH=/data/app.db` — anything outside `/data` is
  wiped on redeploy.
- A volume forces single-instance deploys, so each redeploy has brief downtime (fine here).
- Slot times are anchored to **Europe/Zagreb** and survive CET/CEST transitions.
- To change who is an admin, update `ADMIN_EMAILS` and have them re-login.

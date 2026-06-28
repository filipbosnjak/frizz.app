# CLAUDE.md

Guidance for Claude Code working in this repo. See `README.md` for full setup/deploy docs.

## What this is
Frizz — a barber appointment-booking app. Single Railway service: Node/Express serves the
built Vite SPA **and** `/api`. SQLite (Drizzle + better-sqlite3) on a Railway volume.

## Commands
Package manager is **pnpm** (enable via `corepack enable`). Native deps (`better-sqlite3`,
`esbuild`) are allow-listed in `pnpm-workspace.yaml` (`allowBuilds`) — pnpm blocks build
scripts otherwise.
- `pnpm dev` — Vite (`:5173`) + `tsx` server (`:3000`), Vite proxies `/api`.
- `pnpm build` — `vite build` → `dist/public`, then esbuild → `dist/server.cjs`.
- `pnpm typecheck` — `tsc` for app + server. Run this after edits.
- `pnpm db:generate` — regenerate Drizzle migrations after editing `server/db/schema.ts`.
- `pnpm itest` — end-to-end API integration test (forges sessions, exercises the booking flow).

Always `pnpm typecheck` and, for backend/logic changes, `pnpm itest` before declaring done.

Deploy is a multi-stage **Dockerfile** (`railway.toml` uses the Docker builder). Express
router exports need an explicit `: ReturnType<typeof Router>` annotation (pnpm's strict
node_modules makes the inferred express type unnameable — TS2742).

## Architecture
- **Backend** (`server/`): Express. `index.ts` wires middleware → routers → static SPA (prod)
  → error handler. Auth: `lib/auth.ts` (Google verify + JWT cookie), `middleware/auth.ts`
  (`authenticate`/`requireUser`/`requireAdmin`). Admin role is **re-derived from `ADMIN_EMAILS`
  on every request** — never trust the JWT/client role. Slot math in `lib/time.ts` is epoch-ms.
- **DB** (`server/db/`): Drizzle schema; timestamps stored as `timestamp_ms`; FKs on; WAL.
  Migrations run at startup in `client.ts:runMigrations()`. Bookings overlap-check + insert
  happen in ONE synchronous `db.transaction` (better-sqlite3 — keep callbacks synchronous).
- **Frontend** (`src/`): TanStack file-based routes — `_app/*` customer (auth guard),
  `_admin/*` admin (admin guard). Auth state comes from the `me` query passed into the router
  context in `main.tsx`; guards read `context.auth`. Data hooks + query keys live in
  `lib/hooks.ts` / `lib/query.ts`. Dates formatted via `lib/datetime.ts` (Europe/Zagreb).
- **i18n** (`src/i18n/`): react-i18next, `hr.json` (default) / `en.json`. Every `t()` key must
  exist in both. Use `useLocale()` for `serviceName(s, locale)` and date/price formatting.

## Conventions / gotchas
- Half-open interval overlap everywhere: `existing.start < new.end && existing.end > new.start`
  (strict `<`/`>` so back-to-back bookings don't collide).
- Timestamps cross the wire as ISO strings; the server accepts epoch-ms or ISO via `tsMs`.
- `DB_PATH` must point at the Railway volume (`/data/app.db`) in prod.
- `VITE_GOOGLE_CLIENT_ID` is build-time inlined — changing it needs a rebuild.
- shadcn components are in `src/components/ui/`; add new ones with `npx shadcn@latest add <name>`.

import { isAbsolute } from 'node:path'
import { z } from 'zod'

/**
 * Server environment, validated once at boot.
 * The app fails CLOSED: any environment that is not explicitly "development"
 * must provide real secrets, an absolute DB_PATH (the Railway volume), and gets
 * Secure cookies. Only development falls back to insecure defaults.
 */
const DEV_SECRET = 'dev-only-insecure-session-secret-change-me'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DB_PATH: z.string().min(1).default('./local.db'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  SESSION_JWT_SECRET: z.string().default(''),
  ADMIN_EMAILS: z.string().default('filipo.bosnjak@gmail.com'),
  TZ: z.string().default('Europe/Zagreb'),
  // Dev/E2E only: enables an unauthenticated POST /api/auth/test-login that
  // mints a session without Google. Ignored entirely outside development.
  ALLOW_TEST_LOGIN: z.string().default(''),
})

const parsed = schema.parse(process.env)
const isDev = parsed.NODE_ENV === 'development'
const isProd = parsed.NODE_ENV === 'production'

// Fail closed for anything that is not explicitly development.
if (!isDev) {
  const problems: string[] = []
  if (!parsed.GOOGLE_CLIENT_ID) problems.push('GOOGLE_CLIENT_ID is required')
  if (
    !parsed.SESSION_JWT_SECRET ||
    parsed.SESSION_JWT_SECRET.length < 32 ||
    parsed.SESSION_JWT_SECRET === DEV_SECRET
  ) {
    problems.push('SESSION_JWT_SECRET must be at least 32 random characters (e.g. `openssl rand -base64 48`)')
  }
  // DB_PATH must be explicitly set to the mounted volume — the schema default
  // (./local.db) would silently write to the ephemeral container filesystem.
  if (!process.env.DB_PATH) {
    problems.push('DB_PATH is required (point it at the mounted volume, e.g. /data/app.db)')
  } else if (!isAbsolute(process.env.DB_PATH)) {
    problems.push(`DB_PATH must be an absolute path to the mounted volume (got '${process.env.DB_PATH}')`)
  }
  if (problems.length) {
    throw new Error(`Invalid configuration for NODE_ENV=${parsed.NODE_ENV}:\n- ${problems.join('\n- ')}`)
  }
}

const sessionSecret = parsed.SESSION_JWT_SECRET || (isDev ? DEV_SECRET : '')

if (!parsed.GOOGLE_CLIENT_ID && isDev) {
  // eslint-disable-next-line no-console
  console.warn(
    '[env] GOOGLE_CLIENT_ID is not set — "Sign in with Google" will not work until it is configured.',
  )
}

export const ADMIN_EMAILS = new Set(
  parsed.ADMIN_EMAILS.split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
)

export const env = {
  ...parsed,
  SESSION_JWT_SECRET: sessionSecret,
  isProd,
  isDev,
  // Secure cookies for every non-development environment (behind Railway TLS).
  secureCookies: !isDev,
  // The test-login seam ONLY ever activates in development — a production image
  // ignores ALLOW_TEST_LOGIN, so it can never become an auth bypass on Railway.
  allowTestLogin: isDev && parsed.ALLOW_TEST_LOGIN === '1',
}

export const APP_TIMEZONE = 'Europe/Zagreb'

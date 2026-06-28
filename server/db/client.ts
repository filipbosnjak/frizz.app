import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import Database from 'better-sqlite3'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { env } from '../env'
import * as schema from './schema'

// Ensure the directory for the DB file exists (e.g. the Railway volume mount).
const dbPath = env.DB_PATH
const dir = dirname(resolve(dbPath))
if (dir && !existsSync(dir)) {
  mkdirSync(dir, { recursive: true })
}

const sqlite = new Database(dbPath)
// Pragmas (order matters): WAL + sane concurrency/durability for a booking app.
sqlite.pragma('journal_mode = WAL')
sqlite.pragma('busy_timeout = 5000')
sqlite.pragma('synchronous = NORMAL')
sqlite.pragma('foreign_keys = ON')
sqlite.pragma('temp_store = MEMORY')

export const db = drizzle({ client: sqlite, schema })
export { schema }
export type DB = typeof db

/**
 * Apply generated migrations. Runs at server startup (the Railway volume is
 * only mounted at container start, never at build time). Synchronous + idempotent.
 */
export function runMigrations() {
  const migrationsFolder = resolve(process.cwd(), 'drizzle')
  if (!existsSync(migrationsFolder)) {
    console.warn(`[db] migrations folder not found at ${migrationsFolder} — skipping`)
    return
  }
  migrate(db, { migrationsFolder })
  console.log('[db] migrations applied')
}

import type { Request, Response, NextFunction } from 'express'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { users } from '../db/schema'
import { SESSION_COOKIE, verifySession, isAdminEmail } from '../lib/auth'
import { unauthorized, forbidden } from '../lib/http'

/**
 * Populate req.user from the session cookie (optional — anonymous requests pass through).
 * Always loads the fresh user row and RE-DERIVES the role from the live ADMIN_EMAILS
 * allowlist, so a cached/jwt role is never trusted as the source of truth.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE]
  if (token) {
    try {
      const claims = verifySession(token)
      const user = db.select().from(users).where(eq(users.id, claims.uid)).get()
      if (user) {
        req.user = { ...user, role: isAdminEmail(user.email) ? 'admin' : 'customer' }
      }
    } catch {
      // invalid/expired token -> treat as anonymous
    }
  }
  next()
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized())
  next()
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized())
  if (req.user.role !== 'admin' || !isAdminEmail(req.user.email)) {
    return next(forbidden())
  }
  next()
}

import { Router } from 'express'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { users } from '../db/schema'
import { env } from '../env'
import {
  verifyGoogleCredential,
  isAdminEmail,
  signSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  clearCookieOptions,
} from '../lib/auth'
import { asyncHandler, forbidden, unauthorized } from '../lib/http'
import { requireUser } from '../middleware/auth'
import { parse } from '../lib/validate'
import { meDTO } from '../lib/serialize'

export const authRouter: ReturnType<typeof Router> = Router()

authRouter.post(
  '/google',
  asyncHandler(async (req, res) => {
    const { credential } = parse(z.object({ credential: z.string().min(10) }), req.body)

    let payload
    try {
      payload = await verifyGoogleCredential(credential)
    } catch {
      throw unauthorized('Invalid Google credential')
    }
    if (!payload.emailVerified) throw forbidden('Email is not verified')

    const role = isAdminEmail(payload.email) ? 'admin' : 'customer'

    const existing = db.select().from(users).where(eq(users.googleSub, payload.sub)).get()
    const user = existing
      ? db
          .update(users)
          .set({
            email: payload.email,
            name: payload.name ?? existing.name,
            picture: payload.picture ?? existing.picture,
            role,
          })
          .where(eq(users.id, existing.id))
          .returning()
          .get()
      : db
          .insert(users)
          .values({
            googleSub: payload.sub,
            email: payload.email,
            name: payload.name,
            picture: payload.picture,
            role,
          })
          .returning()
          .get()

    const token = signSession({
      uid: user.id,
      sub: user.googleSub,
      email: user.email,
      name: user.name ?? undefined,
      role,
    })
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions)
    res.json(meDTO(user))
  }),
)

authRouter.get('/me', requireUser, (req, res) => {
  res.json(meDTO(req.user!))
})

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, clearCookieOptions)
  res.json({ ok: true })
})

/**
 * Test-only login seam. Mints a session for an arbitrary email WITHOUT Google,
 * so end-to-end tests can drive the real UI as admin/customer. Registered ONLY
 * when running in development with ALLOW_TEST_LOGIN=1 — a production image never
 * mounts this route (see env.allowTestLogin). The role is still derived from the
 * ADMIN_EMAILS allowlist, exactly like the real Google flow.
 */
if (env.allowTestLogin) {
  // eslint-disable-next-line no-console
  console.warn('[auth] TEST LOGIN enabled: POST /api/auth/test-login (development only)')
  authRouter.post(
    '/test-login',
    asyncHandler(async (req, res) => {
      const { email, name } = parse(
        z.object({ email: z.string().email(), name: z.string().max(120).optional() }),
        req.body,
      )
      const lower = email.trim().toLowerCase()
      const role = isAdminEmail(lower) ? 'admin' : 'customer'
      const googleSub = `test:${lower}`

      const existing = db.select().from(users).where(eq(users.googleSub, googleSub)).get()
      const user = existing
        ? db
            .update(users)
            .set({ email: lower, name: name ?? existing.name, role })
            .where(eq(users.id, existing.id))
            .returning()
            .get()
        : db
            .insert(users)
            .values({ googleSub, email: lower, name: name ?? null, role })
            .returning()
            .get()

      const token = signSession({
        uid: user.id,
        sub: user.googleSub,
        email: user.email,
        name: user.name ?? undefined,
        role,
      })
      res.cookie(SESSION_COOKIE, token, sessionCookieOptions)
      res.json(meDTO(user))
    }),
  )
}

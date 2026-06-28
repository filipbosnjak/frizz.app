import { Router } from 'express'
import { z } from 'zod'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../db/client'
import { notifications } from '../db/schema'
import { asyncHandler } from '../lib/http'
import { requireUser } from '../middleware/auth'
import { parse } from '../lib/validate'
import { notificationDTO } from '../lib/serialize'

export const notificationsRouter: ReturnType<typeof Router> = Router()

notificationsRouter.get(
  '/me',
  requireUser,
  asyncHandler(async (req, res) => {
    const rows = await db.query.notifications.findMany({
      where: (n, { eq: eqOp }) => eqOp(n.userId, req.user!.id),
      orderBy: (n, { desc: descOp }) => descOp(n.createdAt),
      limit: 50,
      with: { booking: { with: { service: true } } },
    })
    const unread = rows.reduce((n, r) => (r.readAt == null ? n + 1 : n), 0)
    res.json({ items: rows.map((n) => notificationDTO(n, n.booking)), unread })
  }),
)

notificationsRouter.post(
  '/read',
  requireUser,
  asyncHandler(async (req, res) => {
    const body = parse(
      z.object({ ids: z.array(z.number().int()).optional() }),
      req.body ?? {},
    )
    const uid = req.user!.id
    if (body.ids && body.ids.length) {
      db.update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.userId, uid),
            inArray(notifications.id, body.ids),
            isNull(notifications.readAt),
          ),
        )
        .run()
    } else {
      db.update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, uid), isNull(notifications.readAt)))
        .run()
    }
    res.json({ ok: true })
  }),
)

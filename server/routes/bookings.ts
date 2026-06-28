import { Router } from 'express'
import { z } from 'zod'
import { and, eq, gt, gte, inArray, lt, lte } from 'drizzle-orm'
import { db } from '../db/client'
import {
  availabilityWindows,
  blocks,
  bookings,
  notifications,
  services,
  users,
} from '../db/schema'
import { asyncHandler, badRequest, conflict, notFound } from '../lib/http'
import { requireUser } from '../middleware/auth'
import { idParam, parse, tsMs } from '../lib/validate'
import { bookingDTO } from '../lib/serialize'
import { STEP_MS } from '../lib/time'

export const bookingsRouter: ReturnType<typeof Router> = Router()

/** Insert a notification for every admin user (within an open transaction). */
function notifyAdmins(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  type: 'booking_requested' | 'booking_cancelled',
  bookingId: number,
) {
  const admins = tx.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).all()
  for (const a of admins) {
    tx.insert(notifications).values({ userId: a.id, type, bookingId }).run()
  }
}

// Create a booking REQUEST (pending until the admin decides).
bookingsRouter.post(
  '/',
  requireUser,
  asyncHandler(async (req, res) => {
    const body = parse(
      z.object({
        serviceId: z.number().int().positive(),
        startAt: tsMs,
        note: z.string().max(500).optional(),
      }),
      req.body,
    )

    const service = db
      .select()
      .from(services)
      .where(and(eq(services.id, body.serviceId), eq(services.active, true)))
      .get()
    if (!service) throw badRequest('Unknown service')

    const startMs = body.startAt
    const endMs = startMs + service.durationMin * 60_000
    if (startMs < Date.now()) throw badRequest('Cannot book a time in the past')

    const startDate = new Date(startMs)
    const endDate = new Date(endMs)
    const userId = req.user!.id

    // overlap-check + insert atomically (synchronous better-sqlite3 transaction)
    const created = db.transaction((tx) => {
      const within = tx
        .select({ id: availabilityWindows.id, startAt: availabilityWindows.startAt })
        .from(availabilityWindows)
        .where(
          and(
            lte(availabilityWindows.startAt, startDate),
            gte(availabilityWindows.endAt, endDate),
          ),
        )
        .get()
      if (!within) throw conflict('Selected time is not available')

      // Must land on the 30-min slot grid, anchored to the window start
      // (matches how /api/slots generates bookable start times).
      if ((startMs - within.startAt.getTime()) % STEP_MS !== 0) {
        throw badRequest('Selected time is not a valid slot')
      }

      const blocked = tx
        .select({ id: blocks.id })
        .from(blocks)
        .where(and(lt(blocks.startAt, endDate), gt(blocks.endAt, startDate)))
        .get()
      if (blocked) throw conflict('Selected time is blocked')

      const clash = tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            inArray(bookings.status, ['pending', 'approved']),
            lt(bookings.startAt, endDate),
            gt(bookings.endAt, startDate),
          ),
        )
        .get()
      if (clash) throw conflict('Selected time was just taken')

      const inserted = tx
        .insert(bookings)
        .values({
          userId,
          serviceId: service.id,
          startAt: startDate,
          endAt: endDate,
          status: 'pending',
          customerNote: body.note,
        })
        .returning()
        .get()

      notifyAdmins(tx, 'booking_requested', inserted.id)
      return inserted
    })

    res.status(201).json(bookingDTO({ ...created, service }))
  }),
)

// The caller's own bookings.
bookingsRouter.get(
  '/me',
  requireUser,
  asyncHandler(async (req, res) => {
    const rows = await db.query.bookings.findMany({
      where: (b, { eq: eqOp }) => eqOp(b.userId, req.user!.id),
      with: { service: true },
      orderBy: (b, { desc }) => desc(b.startAt),
      limit: 100,
    })
    res.json(rows.map((b) => bookingDTO(b)))
  }),
)

// Customer cancels their own pending/approved booking.
bookingsRouter.post(
  '/:id/cancel',
  requireUser,
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const b = db.select().from(bookings).where(eq(bookings.id, id)).get()
    if (!b || b.userId !== req.user!.id) throw notFound('Booking not found')
    if (b.status !== 'pending' && b.status !== 'approved') {
      throw badRequest('This booking can no longer be cancelled')
    }
    db.transaction((tx) => {
      tx.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, id)).run()
      // Let the barber know an approved/pending slot just freed up.
      notifyAdmins(tx, 'booking_cancelled', id)
    })
    res.json({ ok: true })
  }),
)

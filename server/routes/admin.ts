import { Router } from 'express'
import { z } from 'zod'
import { and, asc, count, eq, gt, gte, lt, lte, ne } from 'drizzle-orm'
import { db } from '../db/client'
import { availabilityWindows, blocks, bookings, notifications, services } from '../db/schema'
import { asyncHandler, badRequest, conflict, notFound } from '../lib/http'
import { idParam, parse, tsMs } from '../lib/validate'
import { bookingDTO, serviceDTO } from '../lib/serialize'

export const adminRouter: ReturnType<typeof Router> = Router()

/* ----------------------------- services ------------------------------- */
const durationSchema = z
  .number()
  .int()
  .refine((v) => v > 0 && v % 30 === 0, 'Duration must be a positive multiple of 30 minutes')

const serviceCreateSchema = z.object({
  nameHr: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
  descriptionHr: z.string().max(600).nullish(),
  descriptionEn: z.string().max(600).nullish(),
  durationMin: durationSchema,
  priceCents: z.number().int().nonnegative().nullish(),
  currency: z.string().length(3).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
})

adminRouter.get(
  '/services',
  asyncHandler(async (_req, res) => {
    const rows = db
      .select()
      .from(services)
      .orderBy(asc(services.sortOrder), asc(services.id))
      .all()
    res.json(rows.map(serviceDTO))
  }),
)

adminRouter.post(
  '/services',
  asyncHandler(async (req, res) => {
    const body = parse(serviceCreateSchema, req.body)
    const created = db
      .insert(services)
      .values({
        nameHr: body.nameHr,
        nameEn: body.nameEn,
        descriptionHr: body.descriptionHr ?? null,
        descriptionEn: body.descriptionEn ?? null,
        durationMin: body.durationMin,
        priceCents: body.priceCents ?? null,
        currency: body.currency ?? 'EUR',
        active: body.active ?? true,
        sortOrder: body.sortOrder ?? 0,
      })
      .returning()
      .get()
    res.status(201).json(serviceDTO(created))
  }),
)

adminRouter.patch(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const body = parse(serviceCreateSchema.partial(), req.body)
    const existing = db.select().from(services).where(eq(services.id, id)).get()
    if (!existing) throw notFound('Service not found')
    const updated = db
      .update(services)
      .set({
        ...(body.nameHr !== undefined && { nameHr: body.nameHr }),
        ...(body.nameEn !== undefined && { nameEn: body.nameEn }),
        ...(body.descriptionHr !== undefined && { descriptionHr: body.descriptionHr ?? null }),
        ...(body.descriptionEn !== undefined && { descriptionEn: body.descriptionEn ?? null }),
        ...(body.durationMin !== undefined && { durationMin: body.durationMin }),
        ...(body.priceCents !== undefined && { priceCents: body.priceCents ?? null }),
        ...(body.currency !== undefined && { currency: body.currency }),
        ...(body.active !== undefined && { active: body.active }),
        ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
      })
      .where(eq(services.id, id))
      .returning()
      .get()
    res.json(serviceDTO(updated))
  }),
)

// Soft-delete to preserve referential history of past bookings.
adminRouter.delete(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const existing = db.select().from(services).where(eq(services.id, id)).get()
    if (!existing) throw notFound('Service not found')
    db.update(services).set({ active: false }).where(eq(services.id, id)).run()
    res.json({ ok: true })
  }),
)

/* --------------------------- availability ----------------------------- */
const rangeQuery = z.object({ from: tsMs, to: tsMs })

adminRouter.get(
  '/availability',
  asyncHandler(async (req, res) => {
    const q = parse(rangeQuery, req.query)
    const fromDate = new Date(q.from)
    const toDate = new Date(q.to)

    const windows = db
      .select()
      .from(availabilityWindows)
      .where(and(lt(availabilityWindows.startAt, toDate), gt(availabilityWindows.endAt, fromDate)))
      .orderBy(asc(availabilityWindows.startAt))
      .all()

    const blockRows = db
      .select()
      .from(blocks)
      .where(and(lt(blocks.startAt, toDate), gt(blocks.endAt, fromDate)))
      .orderBy(asc(blocks.startAt))
      .all()

    const bookingRows = await db.query.bookings.findMany({
      where: (b, { and: andOp, lt: ltOp, gt: gtOp, ne: neOp }) =>
        andOp(ltOp(b.startAt, toDate), gtOp(b.endAt, fromDate), neOp(b.status, 'declined')),
      with: { service: true, user: true },
      orderBy: (b, { asc: ascOp }) => ascOp(b.startAt),
    })

    res.json({
      windows: windows.map((w) => ({
        id: w.id,
        startAt: w.startAt.toISOString(),
        endAt: w.endAt.toISOString(),
        note: w.note,
      })),
      blocks: blockRows.map((b) => ({
        id: b.id,
        startAt: b.startAt.toISOString(),
        endAt: b.endAt.toISOString(),
        reason: b.reason,
      })),
      bookings: bookingRows.map((b) => bookingDTO(b, { includeUser: true })),
    })
  }),
)

const windowSchema = z
  .object({ startAt: tsMs, endAt: tsMs, note: z.string().max(300).nullish() })
  .refine((v) => v.endAt > v.startAt, { message: 'End must be after start' })

adminRouter.post(
  '/availability',
  asyncHandler(async (req, res) => {
    const body = parse(windowSchema, req.body)
    const created = db
      .insert(availabilityWindows)
      .values({
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
        note: body.note ?? null,
        createdBy: req.user!.id,
      })
      .returning()
      .get()
    res.status(201).json({
      id: created.id,
      startAt: created.startAt.toISOString(),
      endAt: created.endAt.toISOString(),
      note: created.note,
    })
  }),
)

adminRouter.patch(
  '/availability/:id',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const body = parse(windowSchema, req.body)
    const existing = db
      .select()
      .from(availabilityWindows)
      .where(eq(availabilityWindows.id, id))
      .get()
    if (!existing) throw notFound('Availability window not found')
    const updated = db
      .update(availabilityWindows)
      .set({
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
        note: body.note ?? null,
      })
      .where(eq(availabilityWindows.id, id))
      .returning()
      .get()
    res.json({
      id: updated.id,
      startAt: updated.startAt.toISOString(),
      endAt: updated.endAt.toISOString(),
      note: updated.note,
    })
  }),
)

adminRouter.delete(
  '/availability/:id',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    db.delete(availabilityWindows).where(eq(availabilityWindows.id, id)).run()
    res.json({ ok: true })
  }),
)

/* ------------------------------- blocks ------------------------------- */
const blockSchema = z
  .object({ startAt: tsMs, endAt: tsMs, reason: z.string().max(300).nullish() })
  .refine((v) => v.endAt > v.startAt, { message: 'End must be after start' })

adminRouter.post(
  '/blocks',
  asyncHandler(async (req, res) => {
    const body = parse(blockSchema, req.body)
    const created = db
      .insert(blocks)
      .values({
        startAt: new Date(body.startAt),
        endAt: new Date(body.endAt),
        reason: body.reason ?? null,
        createdBy: req.user!.id,
      })
      .returning()
      .get()
    res.status(201).json({
      id: created.id,
      startAt: created.startAt.toISOString(),
      endAt: created.endAt.toISOString(),
      reason: created.reason,
    })
  }),
)

adminRouter.delete(
  '/blocks/:id',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    db.delete(blocks).where(eq(blocks.id, id)).run()
    res.json({ ok: true })
  }),
)

/* ------------------------------ bookings ------------------------------ */
adminRouter.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const q = parse(
      z.object({
        status: z.enum(['pending', 'approved', 'declined', 'cancelled']).optional(),
        from: tsMs.optional(),
        to: tsMs.optional(),
      }),
      req.query,
    )
    const rows = await db.query.bookings.findMany({
      where: (b, { and: andOp, eq: eqOp, gte: gteOp, lt: ltOp }) => {
        const conds = []
        if (q.status) conds.push(eqOp(b.status, q.status))
        if (q.from !== undefined) conds.push(gteOp(b.startAt, new Date(q.from)))
        if (q.to !== undefined) conds.push(ltOp(b.startAt, new Date(q.to)))
        return conds.length ? andOp(...conds) : undefined
      },
      with: { service: true, user: true },
      orderBy: (b, { asc: ascOp }) => ascOp(b.startAt),
      limit: 500,
    })
    res.json(rows.map((b) => bookingDTO(b, { includeUser: true })))
  }),
)

adminRouter.post(
  '/bookings/:id/approve',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const adminId = req.user!.id

    const updated = db.transaction((tx) => {
      const b = tx.select().from(bookings).where(eq(bookings.id, id)).get()
      if (!b) throw notFound('Booking not found')
      if (b.status !== 'pending') throw badRequest('Booking is not pending')

      // re-verify the slot still fits availability (the admin may have changed
      // the schedule between the request and this approval)
      const within = tx
        .select({ id: availabilityWindows.id })
        .from(availabilityWindows)
        .where(
          and(
            lte(availabilityWindows.startAt, b.startAt),
            gte(availabilityWindows.endAt, b.endAt),
          ),
        )
        .get()
      if (!within) throw conflict('Time is no longer within an availability window')

      const nowBlocked = tx
        .select({ id: blocks.id })
        .from(blocks)
        .where(and(lt(blocks.startAt, b.endAt), gt(blocks.endAt, b.startAt)))
        .get()
      if (nowBlocked) throw conflict('Time is now blocked')

      // re-check against already-approved bookings (half-open intervals)
      const clash = tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.status, 'approved'),
            ne(bookings.id, id),
            lt(bookings.startAt, b.endAt),
            gt(bookings.endAt, b.startAt),
          ),
        )
        .get()
      if (clash) throw conflict('Conflicts with an already approved booking')

      const result = tx
        .update(bookings)
        .set({ status: 'approved', decidedBy: adminId, decidedAt: new Date() })
        .where(eq(bookings.id, id))
        .returning()
        .get()

      tx.insert(notifications)
        .values({ userId: b.userId, type: 'booking_approved', bookingId: b.id })
        .run()

      return result
    })

    res.json({ ok: true, booking: bookingDTO(updated) })
  }),
)

adminRouter.post(
  '/bookings/:id/decline',
  asyncHandler(async (req, res) => {
    const id = parse(idParam, req.params.id)
    const body = parse(z.object({ note: z.string().max(300).optional() }), req.body ?? {})
    const adminId = req.user!.id

    const updated = db.transaction((tx) => {
      const b = tx.select().from(bookings).where(eq(bookings.id, id)).get()
      if (!b) throw notFound('Booking not found')
      if (b.status !== 'pending') throw badRequest('Booking is not pending')

      const result = tx
        .update(bookings)
        .set({
          status: 'declined',
          adminNote: body.note ?? null,
          decidedBy: adminId,
          decidedAt: new Date(),
        })
        .where(eq(bookings.id, id))
        .returning()
        .get()

      tx.insert(notifications)
        .values({ userId: b.userId, type: 'booking_declined', bookingId: b.id })
        .run()

      return result
    })

    res.json({ ok: true, booking: bookingDTO(updated) })
  }),
)

/* ----------------------- pending count (bell) ------------------------- */
adminRouter.get(
  '/notifications/count',
  asyncHandler(async (_req, res) => {
    const row = db
      .select({ c: count() })
      .from(bookings)
      .where(eq(bookings.status, 'pending'))
      .get()
    res.json({ pending: row?.c ?? 0 })
  }),
)

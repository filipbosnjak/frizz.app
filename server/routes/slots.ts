import { Router } from 'express'
import { z } from 'zod'
import { and, eq, gt, inArray, lt } from 'drizzle-orm'
import { db } from '../db/client'
import { availabilityWindows, blocks, bookings, services } from '../db/schema'
import { asyncHandler, badRequest } from '../lib/http'
import { requireUser } from '../middleware/auth'
import { parse, tsMs } from '../lib/validate'
import { generateOpenSlots, type Interval } from '../lib/time'

export const slotsRouter: ReturnType<typeof Router> = Router()

const MAX_RANGE_MS = 22 * 24 * 3600 * 1000 // ~3 weeks

slotsRouter.get(
  '/',
  requireUser,
  asyncHandler(async (req, res) => {
    const q = parse(
      z.object({ serviceId: z.coerce.number().int().positive(), from: tsMs, to: tsMs }),
      req.query,
    )
    if (q.to <= q.from) throw badRequest('Invalid time range')
    if (q.to - q.from > MAX_RANGE_MS) throw badRequest('Time range too large')

    const service = db
      .select()
      .from(services)
      .where(and(eq(services.id, q.serviceId), eq(services.active, true)))
      .get()
    if (!service) throw badRequest('Unknown service')

    const fromDate = new Date(q.from)
    const toDate = new Date(q.to)

    const win = db
      .select({ startAt: availabilityWindows.startAt, endAt: availabilityWindows.endAt })
      .from(availabilityWindows)
      .where(and(lt(availabilityWindows.startAt, toDate), gt(availabilityWindows.endAt, fromDate)))
      .all()

    const blk = db
      .select({ startAt: blocks.startAt, endAt: blocks.endAt })
      .from(blocks)
      .where(and(lt(blocks.startAt, toDate), gt(blocks.endAt, fromDate)))
      .all()

    const bkg = db
      .select({ startAt: bookings.startAt, endAt: bookings.endAt })
      .from(bookings)
      .where(
        and(
          inArray(bookings.status, ['pending', 'approved']),
          lt(bookings.startAt, toDate),
          gt(bookings.endAt, fromDate),
        ),
      )
      .all()

    const toInterval = (r: { startAt: Date; endAt: Date }): Interval => ({
      startAt: r.startAt.getTime(),
      endAt: r.endAt.getTime(),
    })

    const slots = generateOpenSlots({
      windows: win.map(toInterval),
      blocks: blk.map(toInterval),
      bookings: bkg.map(toInterval),
      durationMin: service.durationMin,
      fromMs: q.from,
      toMs: q.to,
      nowMs: Date.now(),
    })

    res.json({
      serviceId: service.id,
      durationMin: service.durationMin,
      slots: slots.map((ms) => new Date(ms).toISOString()),
    })
  }),
)

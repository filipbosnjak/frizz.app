import { Router } from 'express'
import { asc, eq } from 'drizzle-orm'
import { db } from '../db/client'
import { services } from '../db/schema'
import { asyncHandler } from '../lib/http'
import { requireUser } from '../middleware/auth'
import { serviceDTO } from '../lib/serialize'

export const servicesRouter: ReturnType<typeof Router> = Router()

// Active services for the customer booker.
servicesRouter.get(
  '/',
  requireUser,
  asyncHandler(async (_req, res) => {
    const rows = db
      .select()
      .from(services)
      .where(eq(services.active, true))
      .orderBy(asc(services.sortOrder), asc(services.id))
      .all()
    res.json(rows.map(serviceDTO))
  }),
)

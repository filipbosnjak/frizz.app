import { sql } from 'drizzle-orm'
import { db } from './client'
import { services, type NewService } from './schema'

const DEFAULT_SERVICES: NewService[] = [
  {
    nameHr: 'Šišanje',
    nameEn: 'Haircut',
    descriptionHr: 'Klasično muško šišanje.',
    descriptionEn: 'Classic men’s haircut.',
    durationMin: 30,
    priceCents: 1200,
    currency: 'EUR',
    sortOrder: 1,
  },
  {
    nameHr: 'Šišanje + brada',
    nameEn: 'Haircut + beard',
    descriptionHr: 'Šišanje i oblikovanje brade.',
    descriptionEn: 'Haircut with beard trim and styling.',
    durationMin: 60,
    priceCents: 1800,
    currency: 'EUR',
    sortOrder: 2,
  },
  {
    nameHr: 'Brijanje',
    nameEn: 'Shave',
    descriptionHr: 'Mokro brijanje britvom.',
    descriptionEn: 'Traditional wet shave.',
    durationMin: 30,
    priceCents: 1000,
    currency: 'EUR',
    sortOrder: 3,
  },
  {
    nameHr: 'Šišanje djeca',
    nameEn: 'Kids haircut',
    descriptionHr: 'Šišanje za djecu do 12 godina.',
    descriptionEn: 'Haircut for children up to 12.',
    durationMin: 30,
    priceCents: 800,
    currency: 'EUR',
    sortOrder: 4,
  },
]

/** Insert the default service catalog if the table is empty. Idempotent. */
export function seedDefaultServices() {
  const row = db.select({ c: sql<number>`count(*)` }).from(services).get()
  if ((row?.c ?? 0) > 0) return
  db.insert(services).values(DEFAULT_SERVICES).run()
  console.log(`[seed] inserted ${DEFAULT_SERVICES.length} default services`)
}

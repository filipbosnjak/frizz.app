import { sql, relations } from 'drizzle-orm'
import {
  sqliteTable,
  integer,
  text,
  index,
  check,
} from 'drizzle-orm/sqlite-core'

const now = () => new Date()
const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(now),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(now)
    .$onUpdateFn(now),
}

/* ----------------------------------------------------------------------- */
/* users                                                                   */
/* ----------------------------------------------------------------------- */
export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    googleSub: text('google_sub').notNull().unique(),
    email: text('email').notNull().unique(),
    name: text('name'),
    picture: text('picture'),
    // cached role; ALWAYS re-derived from ADMIN_EMAILS server-side, never trusted from the client.
    role: text('role', { enum: ['customer', 'admin'] }).notNull().default('customer'),
    locale: text('locale', { enum: ['hr', 'en'] }).notNull().default('hr'),
    ...timestamps,
  },
  (t) => [index('idx_users_email').on(t.email)],
)

/* ----------------------------------------------------------------------- */
/* services                                                                */
/* ----------------------------------------------------------------------- */
export const services = sqliteTable(
  'services',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    nameHr: text('name_hr').notNull(),
    nameEn: text('name_en').notNull(),
    descriptionHr: text('description_hr'),
    descriptionEn: text('description_en'),
    // duration in minutes; must be a positive multiple of 30 (the slot grid).
    durationMin: integer('duration_min').notNull(),
    priceCents: integer('price_cents'),
    currency: text('currency').notNull().default('EUR'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index('idx_services_active').on(t.active, t.sortOrder),
    check('services_duration_chk', sql`${t.durationMin} > 0 and (${t.durationMin} % 30) = 0`),
  ],
)

/* ----------------------------------------------------------------------- */
/* availability windows (admin's weekly plan)                              */
/* ----------------------------------------------------------------------- */
export const availabilityWindows = sqliteTable(
  'availability_windows',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    startAt: integer('start_at', { mode: 'timestamp_ms' }).notNull(),
    endAt: integer('end_at', { mode: 'timestamp_ms' }).notNull(),
    note: text('note'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index('idx_avail_time').on(t.startAt, t.endAt),
    check('avail_order_chk', sql`${t.endAt} > ${t.startAt}`),
  ],
)

/* ----------------------------------------------------------------------- */
/* blocks (admin marks a sub-range unavailable)                            */
/* ----------------------------------------------------------------------- */
export const blocks = sqliteTable(
  'blocks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    startAt: integer('start_at', { mode: 'timestamp_ms' }).notNull(),
    endAt: integer('end_at', { mode: 'timestamp_ms' }).notNull(),
    reason: text('reason'),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(now),
  },
  (t) => [
    index('idx_blocks_time').on(t.startAt, t.endAt),
    check('blocks_order_chk', sql`${t.endAt} > ${t.startAt}`),
  ],
)

/* ----------------------------------------------------------------------- */
/* bookings (every booking is a REQUEST)                                   */
/* ----------------------------------------------------------------------- */
export const bookings = sqliteTable(
  'bookings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    serviceId: integer('service_id')
      .notNull()
      .references(() => services.id),
    startAt: integer('start_at', { mode: 'timestamp_ms' }).notNull(),
    endAt: integer('end_at', { mode: 'timestamp_ms' }).notNull(),
    status: text('status', {
      enum: ['pending', 'approved', 'declined', 'cancelled'],
    })
      .notNull()
      .default('pending'),
    customerNote: text('customer_note'),
    adminNote: text('admin_note'),
    decidedBy: integer('decided_by').references(() => users.id),
    decidedAt: integer('decided_at', { mode: 'timestamp_ms' }),
    ...timestamps,
  },
  (t) => [
    index('idx_bookings_time').on(t.status, t.startAt, t.endAt),
    index('idx_bookings_user').on(t.userId, t.startAt),
    index('idx_bookings_status').on(t.status),
    check('bookings_order_chk', sql`${t.endAt} > ${t.startAt}`),
  ],
)

/* ----------------------------------------------------------------------- */
/* notifications (in-app feed + admin bell count)                          */
/* ----------------------------------------------------------------------- */
export const notifications = sqliteTable(
  'notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type', {
      enum: [
        'booking_requested',
        'booking_approved',
        'booking_declined',
        'booking_cancelled',
      ],
    }).notNull(),
    bookingId: integer('booking_id').references(() => bookings.id),
    readAt: integer('read_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(now),
  },
  (t) => [index('idx_notif_user_unread').on(t.userId, t.readAt)],
)

/* ----------------------------------------------------------------------- */
/* relations (for relational queries)                                      */
/* ----------------------------------------------------------------------- */
export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
  notifications: many(notifications),
}))

export const servicesRelations = relations(services, ({ many }) => ({
  bookings: many(bookings),
}))

export const bookingsRelations = relations(bookings, ({ one }) => ({
  user: one(users, { fields: [bookings.userId], references: [users.id] }),
  service: one(services, { fields: [bookings.serviceId], references: [services.id] }),
  decidedByUser: one(users, {
    fields: [bookings.decidedBy],
    references: [users.id],
  }),
}))

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
  booking: one(bookings, {
    fields: [notifications.bookingId],
    references: [bookings.id],
  }),
}))

/* ----------------------------------------------------------------------- */
/* inferred types                                                          */
/* ----------------------------------------------------------------------- */
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Service = typeof services.$inferSelect
export type NewService = typeof services.$inferInsert
export type AvailabilityWindow = typeof availabilityWindows.$inferSelect
export type Block = typeof blocks.$inferSelect
export type Booking = typeof bookings.$inferSelect
export type NewBooking = typeof bookings.$inferInsert
export type Notification = typeof notifications.$inferSelect
export type BookingStatus = Booking['status']
export type NotificationType = Notification['type']

import type { Service, Booking, Notification, User } from '../db/schema'

export function meDTO(u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    picture: u.picture,
    role: u.role,
    locale: u.locale,
  }
}

export function serviceDTO(s: Service) {
  return {
    id: s.id,
    nameHr: s.nameHr,
    nameEn: s.nameEn,
    descriptionHr: s.descriptionHr,
    descriptionEn: s.descriptionEn,
    durationMin: s.durationMin,
    priceCents: s.priceCents,
    currency: s.currency,
    active: s.active,
    sortOrder: s.sortOrder,
  }
}

export function publicUserDTO(u: User) {
  return { id: u.id, name: u.name, email: u.email, picture: u.picture }
}

type BookingWith = Booking & { service?: Service | null; user?: User | null }

export function bookingDTO(b: BookingWith, opts: { includeUser?: boolean } = {}) {
  return {
    id: b.id,
    status: b.status,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    customerNote: b.customerNote,
    adminNote: b.adminNote,
    createdAt: b.createdAt.toISOString(),
    decidedAt: b.decidedAt ? b.decidedAt.toISOString() : null,
    service: b.service ? serviceDTO(b.service) : null,
    user: opts.includeUser && b.user ? publicUserDTO(b.user) : undefined,
  }
}

export function notificationDTO(
  n: Notification,
  booking?: (Booking & { service?: Service | null }) | null,
) {
  return {
    id: n.id,
    type: n.type,
    bookingId: n.bookingId,
    read: n.readAt != null,
    createdAt: n.createdAt.toISOString(),
    // The referenced appointment, so the bell/toast can say *which* one.
    booking: booking
      ? {
          startAt: booking.startAt.toISOString(),
          service: booking.service
            ? { nameHr: booking.service.nameHr, nameEn: booking.service.nameEn }
            : null,
        }
      : null,
  }
}

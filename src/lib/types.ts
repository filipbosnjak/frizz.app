export type Role = 'customer' | 'admin'
export type Locale = 'hr' | 'en'

export interface Me {
  id: number
  email: string
  name: string | null
  picture: string | null
  role: Role
  locale: Locale
}

export interface Service {
  id: number
  nameHr: string
  nameEn: string
  descriptionHr: string | null
  descriptionEn: string | null
  durationMin: number
  priceCents: number | null
  currency: string
  active: boolean
  sortOrder: number
}

export type BookingStatus = 'pending' | 'approved' | 'declined' | 'cancelled'

export interface PublicUser {
  id: number
  name: string | null
  email: string
  picture: string | null
}

export interface Booking {
  id: number
  status: BookingStatus
  startAt: string
  endAt: string
  customerNote: string | null
  adminNote: string | null
  createdAt: string
  decidedAt: string | null
  service: Service | null
  user?: PublicUser
}

export interface SlotsResponse {
  serviceId: number
  durationMin: number
  slots: string[]
}

export type NotificationType =
  | 'booking_requested'
  | 'booking_approved'
  | 'booking_declined'
  | 'booking_cancelled'

export interface NotificationItem {
  id: number
  type: NotificationType
  bookingId: number | null
  read: boolean
  createdAt: string
  booking?: {
    startAt: string
    service: { nameHr: string; nameEn: string } | null
  } | null
}

export interface NotificationsResponse {
  items: NotificationItem[]
  unread: number
}

export interface AvailabilityWindow {
  id: number
  startAt: string
  endAt: string
  note: string | null
}

export interface BlockItem {
  id: number
  startAt: string
  endAt: string
  reason: string | null
}

export interface AvailabilityResponse {
  windows: AvailabilityWindow[]
  blocks: BlockItem[]
  bookings: Booking[]
}

export function serviceName(s: Service, locale: Locale): string {
  return locale === 'hr' ? s.nameHr : s.nameEn
}
export function serviceDescription(s: Service, locale: Locale): string | null {
  return locale === 'hr' ? s.descriptionHr : s.descriptionEn
}

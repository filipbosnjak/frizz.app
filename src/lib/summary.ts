import type { Booking, Locale } from './types'
import { serviceName } from './types'
import { fmtDayShort, fmtTime } from './datetime'

export function bookingSummary(b: Booking, locale: Locale): string {
  const name = b.service ? serviceName(b.service, locale) : ''
  return `${name} · ${fmtDayShort(b.startAt, locale)} ${fmtTime(b.startAt, locale)}`.trim()
}

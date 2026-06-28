import type { TFunction } from 'i18next'
import { fmtDateTime } from './datetime'
import type { Locale, NotificationItem } from './types'

/**
 * Human message for a notification. When the referenced appointment is known we
 * use the richer "…{{summary}}…" strings (which appointment); otherwise we fall
 * back to the terse per-type message.
 */
export function notificationText(n: NotificationItem, t: TFunction, locale: Locale): string {
  if (n.booking) {
    const svc = n.booking.service
    const name = svc ? (locale === 'hr' ? svc.nameHr : svc.nameEn) : ''
    const when = fmtDateTime(n.booking.startAt, locale)
    const summary = name ? `${name} · ${when}` : when
    return t(`notifications.${n.type}`, { summary })
  }
  return t(`notifications.msg.${n.type}`)
}

import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useMyNotifications } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { notificationText } from '@/lib/notifications'
import type { NotificationType } from '@/lib/types'

// Each notification type only ever reaches the side it concerns:
//   approved/declined -> the customer,   requested/cancelled -> the admin.
const TOAST: Record<NotificationType, (msg: string) => void> = {
  booking_approved: (m) => toast.success(m),
  booking_declined: (m) => toast.error(m),
  booking_cancelled: (m) => toast.warning(m),
  booking_requested: (m) => toast.info(m),
}

/**
 * Pops a toast the moment a *new* notification arrives (the `me` notifications
 * query polls in the background). On the first load we just record what already
 * exists so we don't replay history — only notifications that show up afterwards
 * are toasted. Renders nothing; the <Toaster/> lives in the root.
 */
export function NotificationToaster() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data } = useMyNotifications()
  const seen = useRef<Set<number> | null>(null)

  useEffect(() => {
    if (!data) return
    const items = data.items
    if (seen.current === null) {
      seen.current = new Set(items.map((i) => i.id))
      return
    }
    // Items are newest-first; reverse so several new ones stack chronologically.
    const fresh = items.filter((i) => !seen.current!.has(i.id)).reverse()
    for (const n of fresh) {
      seen.current!.add(n.id)
      if (!n.read) TOAST[n.type](notificationText(n, t, locale))
    }
  }, [data, t, locale])

  return null
}

import { Bell, Ban, CheckCircle2, XCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useMarkNotificationsRead, useMyNotifications } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { fmtDateTime } from '@/lib/datetime'
import { notificationText } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import type { NotificationType } from '@/lib/types'

const ICON: Record<NotificationType, typeof Bell> = {
  booking_approved: CheckCircle2,
  booking_declined: XCircle,
  booking_cancelled: Ban,
  booking_requested: Bell,
}
const ICON_COLOR: Record<NotificationType, string> = {
  booking_approved: 'text-success',
  booking_declined: 'text-destructive',
  booking_cancelled: 'text-muted-foreground',
  booking_requested: 'text-primary',
}

export function NotificationBell() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data } = useMyNotifications()
  const markRead = useMarkNotificationsRead()

  const items = data?.items ?? []
  const unread = data?.unread ?? 0

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t('notifications.title')}>
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-[1.125rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <span className="font-display text-sm font-semibold">{t('notifications.title')}</span>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => markRead.mutate(undefined)}
            >
              {t('notifications.markAllRead')}
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            {t('notifications.empty')}
          </p>
        ) : (
          <ScrollArea className="max-h-80">
            <ul className="divide-y">
              {items.map((n) => {
                const Icon = ICON[n.type]
                return (
                  <li
                    key={n.id}
                    className={cn(
                      'flex items-start gap-3 px-4 py-3',
                      !n.read && 'bg-accent/40',
                    )}
                  >
                    <Icon className={cn('mt-0.5 size-4 shrink-0', ICON_COLOR[n.type])} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{notificationText(n, t, locale)}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {fmtDateTime(n.createdAt, locale)}
                      </p>
                    </div>
                    {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  )
}

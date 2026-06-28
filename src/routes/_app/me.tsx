import type { ReactNode } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CalendarClock, CalendarPlus } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useCancelBooking, useMyBookings } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { fmtDateFull, fmtRange } from '@/lib/datetime'
import { bookingSummary } from '@/lib/summary'
import { serviceName, type Booking } from '@/lib/types'

export const Route = createFileRoute('/_app/me')({
  component: MyAppointmentsPage,
})

function MyAppointmentsPage() {
  const { t } = useTranslation()
  const { data, isLoading } = useMyBookings()

  const bookings = data ?? []
  const now = Date.now()
  const isUpcoming = (b: Booking) =>
    new Date(b.startAt).getTime() >= now &&
    (b.status === 'pending' || b.status === 'approved')

  const upcoming = bookings
    .filter(isUpcoming)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
  const past = bookings
    .filter((b) => !isUpcoming(b))
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())

  return (
    <div>
      <PageHeader title={t('me.title')} subtitle={t('me.subtitle')} />

      {isLoading ? (
        <div className="grid gap-3">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <CalendarClock className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('me.empty')}</p>
            <Button asChild>
              <Link to="/book">
                <CalendarPlus className="size-4" />
                {t('me.emptyCta')}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {upcoming.length > 0 && (
            <Section title={t('me.upcoming')}>
              {upcoming.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
            </Section>
          )}
          {past.length > 0 && (
            <Section title={t('me.past')}>
              {past.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <div className="grid gap-3">{children}</div>
    </section>
  )
}

function BookingCard({ booking }: { booking: Booking }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const cancel = useCancelBooking()

  const cancellable =
    (booking.status === 'pending' || booking.status === 'approved') &&
    new Date(booking.startAt).getTime() > Date.now()

  const onCancel = () => {
    cancel.mutate(booking.id, {
      onSuccess: () => toast.success(t('toast.cancelled')),
      onError: () => toast.error(t('toast.error')),
    })
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-start justify-between gap-3 py-5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-semibold">
              {booking.service ? serviceName(booking.service, locale) : t('common.none')}
            </h3>
            <StatusBadge status={booking.status} />
          </div>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarClock className="size-4 shrink-0" />
            <span className="tabular-nums">
              {fmtDateFull(booking.startAt, locale)} · {fmtRange(booking.startAt, booking.endAt, locale)}
            </span>
          </p>
          {booking.status === 'declined' && booking.adminNote && (
            <p className="text-sm text-destructive">
              {t('me.adminNote')}: {booking.adminNote}
            </p>
          )}
        </div>

        {cancellable && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm">
                {t('me.cancel')}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('me.cancelConfirmTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('me.cancelConfirmDesc', { summary: bookingSummary(booking, locale) })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('common.back')}</AlertDialogCancel>
                <AlertDialogAction onClick={onCancel}>{t('me.cancel')}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardContent>
    </Card>
  )
}

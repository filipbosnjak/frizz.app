import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CalendarClock, CalendarDays, Check, Inbox, Loader2, X } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAdminBookings, useApproveBooking, useDeclineBooking } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import { fmtDateFull, fmtDateTime, fmtRange } from '@/lib/datetime'
import { serviceName, type Booking } from '@/lib/types'

export const Route = createFileRoute('/_admin/admin/')({
  component: AdminRequestsPage,
})

function AdminRequestsPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data, isLoading } = useAdminBookings('pending')
  const pending = data ?? []

  return (
    <div>
      <PageHeader
        title={t('admin.pendingRequests')}
        subtitle={t('admin.pendingRequestsSub')}
        action={
          <Button asChild variant="outline">
            <Link to="/admin/schedule">
              <CalendarDays className="size-4" />
              {t('admin.openSchedule')}
            </Link>
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-3">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : pending.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Inbox className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t('admin.noPending')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {pending.map((b) => (
            <RequestCard key={b.id} booking={b} locale={locale} />
          ))}
        </div>
      )}
    </div>
  )
}

function RequestCard({ booking, locale }: { booking: Booking; locale: 'hr' | 'en' }) {
  const { t } = useTranslation()
  const approve = useApproveBooking()
  const decline = useDeclineBooking()
  const [declineOpen, setDeclineOpen] = useState(false)
  const [reason, setReason] = useState('')

  const onApprove = () =>
    approve.mutate(booking.id, {
      onSuccess: () => toast.success(t('toast.approved')),
      onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
    })

  const onDecline = () =>
    decline.mutate(
      { id: booking.id, note: reason.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(t('toast.declined'))
          setDeclineOpen(false)
          setReason('')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
      },
    )

  const customer = booking.user
  const initials = (customer?.name || customer?.email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('')

  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              {customer?.picture && <AvatarImage src={customer.picture} alt="" />}
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="font-medium leading-tight">{customer?.name ?? customer?.email}</p>
              {customer?.name && (
                <p className="truncate text-xs text-muted-foreground">{customer.email}</p>
              )}
            </div>
          </div>
          <p className="text-right text-xs text-muted-foreground">
            {t('admin.requestedAt', { date: fmtDateTime(booking.createdAt, locale) })}
          </p>
        </div>

        <div className="rounded-lg bg-secondary/60 px-4 py-3">
          <p className="font-display font-semibold">
            {booking.service ? serviceName(booking.service, locale) : t('common.none')}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <CalendarClock className="size-4" />
            <span className="tabular-nums">
              {fmtDateFull(booking.startAt, locale)} · {fmtRange(booking.startAt, booking.endAt, locale)}
            </span>
          </p>
          {booking.customerNote && (
            <p className="mt-2 text-sm italic text-muted-foreground">“{booking.customerNote}”</p>
          )}
        </div>

        <div className="flex gap-2">
          <Button className="flex-1" onClick={onApprove} disabled={approve.isPending}>
            {approve.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            {t('admin.approve')}
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => setDeclineOpen(true)}
            disabled={decline.isPending}
          >
            <X className="size-4" />
            {t('admin.decline')}
          </Button>
        </div>
      </CardContent>

      <Dialog open={declineOpen} onOpenChange={setDeclineOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.declineTitle')}</DialogTitle>
            <DialogDescription>
              {booking.service ? serviceName(booking.service, locale) : ''} ·{' '}
              {fmtDateFull(booking.startAt, locale)} {fmtRange(booking.startAt, booking.endAt, locale)}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('admin.declineReason')}
            maxLength={300}
            rows={3}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeclineOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="destructive" onClick={onDecline} disabled={decline.isPending}>
              {decline.isPending && <Loader2 className="size-4 animate-spin" />}
              {t('admin.decline')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

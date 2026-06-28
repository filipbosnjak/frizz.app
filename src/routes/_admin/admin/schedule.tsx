import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { ScheduleLegend, WeekSchedule } from '@/components/week-schedule'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  useAdminAvailability,
  useApproveBooking,
  useCreateAvailability,
  useCreateBlock,
  useDeclineBooking,
  useDeleteAvailability,
  useDeleteBlock,
} from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import {
  addDaysZ,
  fmtDateFull,
  fmtDayShort,
  fmtRange,
  timeOptions,
  weekDays,
  zagrebDayKey,
  zagrebDayTimeMs,
  zagrebStartOfWeek,
} from '@/lib/datetime'
import { serviceName, type Booking, type Locale } from '@/lib/types'

export const Route = createFileRoute('/_admin/admin/schedule')({
  component: AdminSchedulePage,
})

type FormMode = 'availability' | 'block'

function AdminSchedulePage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const [weekStart, setWeekStart] = useState(() => zagrebStartOfWeek(new Date()))
  const days = weekDays(weekStart)
  const fromIso = weekStart.toISOString()
  const toIso = addDaysZ(weekStart, 7).toISOString()

  const { data, isLoading } = useAdminAvailability(fromIso, toIso)
  const delWindow = useDeleteAvailability()
  const delBlock = useDeleteBlock()

  const [formMode, setFormMode] = useState<FormMode | null>(null)
  const [selected, setSelected] = useState<Booking | null>(null)

  return (
    <div>
      <PageHeader title={t('admin.schedule.title')} subtitle={t('admin.schedule.subtitle')} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => setWeekStart(addDaysZ(weekStart, -7))}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(zagrebStartOfWeek(new Date()))}>
            {t('admin.schedule.thisWeek')}
          </Button>
          <Button variant="outline" size="icon" onClick={() => setWeekStart(addDaysZ(weekStart, 7))}>
            <ChevronRight className="size-4" />
          </Button>
          <span className="ml-2 text-sm font-medium tabular-nums">
            {fmtDayShort(days[0], locale)} – {fmtDayShort(days[6], locale)}
          </span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" data-testid="add-availability" onClick={() => setFormMode('availability')}>
            <CalendarPlus className="size-4" />
            {t('admin.schedule.addAvailability')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setFormMode('block')}>
            <CalendarOff className="size-4" />
            {t('admin.schedule.addBlock')}
          </Button>
        </div>
      </div>

      <div className="mb-3">
        <ScheduleLegend />
      </div>

      {isLoading ? (
        <Skeleton className="h-[480px] rounded-xl" />
      ) : (
        <WeekSchedule
          days={days}
          windows={data?.windows ?? []}
          blocks={data?.blocks ?? []}
          bookings={data?.bookings ?? []}
          locale={locale}
          onSelectBooking={setSelected}
          onDeleteWindow={(id) =>
            delWindow.mutate(id, {
              onSuccess: () => toast.success(t('toast.deleted')),
              onError: () => toast.error(t('toast.error')),
            })
          }
          onDeleteBlock={(id) =>
            delBlock.mutate(id, {
              onSuccess: () => toast.success(t('toast.deleted')),
              onError: () => toast.error(t('toast.error')),
            })
          }
        />
      )}

      {formMode && (
        <RangeFormDialog
          mode={formMode}
          days={days}
          locale={locale}
          onClose={() => setFormMode(null)}
        />
      )}

      <BookingSheet booking={selected} locale={locale} onClose={() => setSelected(null)} />
    </div>
  )
}

function RangeFormDialog({
  mode,
  days,
  locale,
  onClose,
}: {
  mode: FormMode
  days: Date[]
  locale: Locale
  onClose: () => void
}) {
  const { t } = useTranslation()
  const createAvail = useCreateAvailability()
  const createBlock = useCreateBlock()
  const times = timeOptions(6, 23, 30)

  // The picker only offers the visible week. Days before *today* (Zagreb) can
  // never produce bookable slots, so disable them and default to the first
  // selectable day. Without this, the natural default (Monday of the current
  // week) silently creates availability in the past that no customer can see.
  const todayKey = zagrebDayKey(new Date())
  const isPastDay = (d: Date) => zagrebDayKey(d) < todayKey
  const firstSelectable = days.findIndex((d) => !isPastDay(d))

  const [dayIdx, setDayIdx] = useState(String(firstSelectable < 0 ? 0 : firstSelectable))
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('12:00')
  const [text, setText] = useState('')

  const pending = createAvail.isPending || createBlock.isPending

  const submit = () => {
    const day = days[Number(dayIdx)]
    const [sh, sm] = start.split(':').map(Number)
    const [eh, em] = end.split(':').map(Number)
    const startMs = zagrebDayTimeMs(day, sh, sm)
    const endMs = zagrebDayTimeMs(day, eh, em)
    if (endMs <= startMs) {
      toast.error(t('admin.schedule.endAfterStart'))
      return
    }
    // A window that has already ended yields zero bookable slots — reject it
    // with a clear message instead of creating invisible availability.
    if (mode === 'availability' && endMs <= Date.now()) {
      toast.error(t('admin.schedule.pastTime'))
      return
    }
    const onSuccess = () => {
      toast.success(t('toast.created'))
      onClose()
    }
    const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : t('toast.error'))
    if (mode === 'availability') {
      createAvail.mutate({ startAt: startMs, endAt: endMs, note: text.trim() || undefined }, { onSuccess, onError })
    } else {
      createBlock.mutate({ startAt: startMs, endAt: endMs, reason: text.trim() || undefined }, { onSuccess, onError })
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === 'availability'
              ? t('admin.schedule.newAvailabilityTitle')
              : t('admin.schedule.newBlockTitle')}
          </DialogTitle>
          <DialogDescriptionText mode={mode} />
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t('admin.schedule.day')}</Label>
            <Select value={dayIdx} onValueChange={setDayIdx}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {days.map((d, i) => (
                  <SelectItem key={i} value={String(i)} disabled={isPastDay(d)}>
                    {fmtDayShort(d, locale)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t('admin.schedule.start')}</Label>
              <Select value={start} onValueChange={setStart}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {times.map((tm) => (
                    <SelectItem key={tm} value={tm}>
                      {tm}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t('admin.schedule.end')}</Label>
              <Select value={end} onValueChange={setEnd}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {times.map((tm) => (
                    <SelectItem key={tm} value={tm}>
                      {tm}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={mode === 'availability' ? t('common.note') : t('common.reason')}
            rows={2}
          />
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={submit} disabled={pending} data-testid="range-submit">
            {pending && <Loader2 className="size-4 animate-spin" />}
            {t('common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DialogDescriptionText({ mode }: { mode: FormMode }) {
  const { t } = useTranslation()
  return (
    <DialogDescription>
      {mode === 'availability'
        ? t('admin.schedule.newAvailabilityDesc')
        : t('admin.schedule.newBlockDesc')}
    </DialogDescription>
  )
}

function BookingSheet({
  booking,
  locale,
  onClose,
}: {
  booking: Booking | null
  locale: Locale
  onClose: () => void
}) {
  const { t } = useTranslation()
  const approve = useApproveBooking()
  const decline = useDeclineBooking()

  return (
    <Sheet open={!!booking} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {booking && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {booking.service ? serviceName(booking.service, locale) : t('common.none')}
                <StatusBadge status={booking.status} />
              </SheetTitle>
              <SheetDescription className="tabular-nums">
                {fmtDateFull(booking.startAt, locale)} ·{' '}
                {fmtRange(booking.startAt, booking.endAt, locale)}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-4 px-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">{t('admin.customer')}</p>
                <p className="font-medium">{booking.user?.name ?? booking.user?.email}</p>
                {booking.user?.name && (
                  <p className="text-xs text-muted-foreground">{booking.user.email}</p>
                )}
              </div>
              {booking.customerNote && (
                <div>
                  <p className="text-xs text-muted-foreground">{t('common.note')}</p>
                  <p className="italic">“{booking.customerNote}”</p>
                </div>
              )}
            </div>

            {booking.status === 'pending' && (
              <SheetFooter>
                <Button
                  onClick={() =>
                    approve.mutate(booking.id, {
                      onSuccess: () => {
                        toast.success(t('toast.approved'))
                        onClose()
                      },
                      onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
                    })
                  }
                  disabled={approve.isPending}
                >
                  {t('admin.approve')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    decline.mutate(
                      { id: booking.id },
                      {
                        onSuccess: () => {
                          toast.success(t('toast.declined'))
                          onClose()
                        },
                        onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
                      },
                    )
                  }
                  disabled={decline.isPending}
                >
                  {t('admin.decline')}
                </Button>
              </SheetFooter>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

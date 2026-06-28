import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowLeft, CalendarCheck2, CheckCircle2, Clock, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useCreateBooking, useServices, useSlots } from '@/lib/hooks'
import { useLocale } from '@/lib/useLocale'
import {
  addDaysZ,
  fmtDateFull,
  fmtDayNum,
  fmtDuration,
  fmtPrice,
  fmtTime,
  fmtWeekdayShort,
  nextDays,
  zagrebDayKey,
  zagrebToday,
} from '@/lib/datetime'
import { serviceName, type Service } from '@/lib/types'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/book/$serviceId')({
  component: BookerPage,
})

const RANGE_DAYS = 14

function BookerPage() {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { serviceId } = Route.useParams()
  const idNum = Number(serviceId)

  const { data: services, isLoading: servicesLoading } = useServices()
  const service = services?.find((s) => s.id === idNum)

  const from = useMemo(() => zagrebToday(), [])
  const days = useMemo(() => nextDays(from, RANGE_DAYS), [from])
  const fromIso = from.toISOString()
  const toIso = useMemo(() => addDaysZ(from, RANGE_DAYS).toISOString(), [from])

  const { data: slotData, isLoading: slotsLoading } = useSlots(
    idNum,
    fromIso,
    toIso,
    !!service,
  )

  const slotsByDay = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const iso of slotData?.slots ?? []) {
      const key = zagrebDayKey(iso)
      const arr = map.get(key)
      if (arr) arr.push(iso)
      else map.set(key, [iso])
    }
    return map
  }, [slotData])

  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)

  // Default to the first day that has free slots.
  useEffect(() => {
    if (selectedKey || slotsByDay.size === 0) return
    const firstWithSlots = days.map((d) => zagrebDayKey(d)).find((k) => slotsByDay.has(k))
    if (firstWithSlots) setSelectedKey(firstWithSlots)
  }, [slotsByDay, days, selectedKey])

  const daySlots = selectedKey ? (slotsByDay.get(selectedKey) ?? []) : []
  const create = useCreateBooking()

  const submit = () => {
    if (!selectedSlot || !service) return
    create.mutate(
      { serviceId: service.id, startAt: new Date(selectedSlot).getTime(), note: note.trim() || undefined },
      {
        onSuccess: () => setDone(true),
        onError: (e) => toast.error(e instanceof Error ? e.message : t('toast.error')),
      },
    )
  }

  if (servicesLoading) {
    return <Skeleton className="h-64 rounded-xl" />
  }

  if (!service) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t('errors.notFound')}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (done) {
    return <SuccessView service={service} slotIso={selectedSlot!} onReset={resetAndBack} navigate={navigate} />
  }

  function resetAndBack() {
    setDone(false)
    setSelectedSlot(null)
    setNote('')
  }

  const hasAnySlots = slotsByDay.size > 0

  return (
    <div className="pb-28">
      <BackLink />

      <div className="mt-3 mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {serviceName(service, locale)}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
            <Clock className="size-3.5" />
            {fmtDuration(service.durationMin, locale)}
          </span>
          {service.priceCents != null && (
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary tabular-nums">
              {fmtPrice(service.priceCents, service.currency, locale)}
            </span>
          )}
        </div>
      </div>

      {/* Day picker */}
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('booking.chooseDate')}
      </h2>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {days.map((d) => {
          const key = zagrebDayKey(d)
          const count = slotsByDay.get(key)?.length ?? 0
          const active = key === selectedKey
          const disabled = count === 0
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => {
                setSelectedKey(key)
                setSelectedSlot(null)
              }}
              className={cn(
                'flex min-w-[64px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-center transition-colors',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card hover:border-primary/40',
                disabled && 'cursor-not-allowed opacity-40 hover:border-border',
              )}
            >
              <span className="text-[11px] font-medium uppercase">{fmtWeekdayShort(d, locale)}</span>
              <span className="text-lg font-semibold tabular-nums leading-tight">
                {fmtDayNum(d, locale)}
              </span>
            </button>
          )
        })}
      </div>

      {/* Slots */}
      <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('booking.chooseTime')}
      </h2>
      {slotsLoading ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10 rounded-lg" />
          ))}
        </div>
      ) : !hasAnySlots ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {t('booking.noSlotsWeek')}
          </CardContent>
        </Card>
      ) : daySlots.length === 0 ? (
        <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
          {t('booking.noSlots')}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {daySlots.map((iso) => {
            const active = iso === selectedSlot
            return (
              <button
                key={iso}
                type="button"
                data-testid="slot-button"
                onClick={() => setSelectedSlot(iso)}
                className={cn(
                  'rounded-lg border py-2.5 text-sm font-medium tabular-nums transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card hover:border-primary/50',
                )}
              >
                {fmtTime(iso, locale)}
              </button>
            )
          })}
        </div>
      )}

      {/* Note */}
      {hasAnySlots && (
        <div className="mt-6">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('booking.notePlaceholder')}
            maxLength={500}
            rows={2}
          />
        </div>
      )}

      {/* Sticky CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 text-sm">
            {selectedSlot ? (
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground">{t('booking.selected')}: </span>
                <span className="tabular-nums">
                  {fmtDateFull(selectedSlot, locale)} · {fmtTime(selectedSlot, locale)}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">{t('booking.pickDayFirst')}</span>
            )}
          </div>
          <Button onClick={submit} disabled={!selectedSlot || create.isPending} size="lg">
            {create.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {t('booking.sending')}
              </>
            ) : (
              <>
                <CalendarCheck2 className="size-4" />
                {t('booking.requestCta')}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function BackLink() {
  const { t } = useTranslation()
  return (
    <Link
      to="/book"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      {t('booking.backToServices')}
    </Link>
  )
}

function SuccessView({
  service,
  slotIso,
  onReset,
  navigate,
}: {
  service: Service
  slotIso: string
  onReset: () => void
  navigate: ReturnType<typeof useNavigate>
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <div className="grid place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-4 px-6 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="size-8" />
          </span>
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold">{t('booking.requestSent')}</h2>
            <p className="text-sm text-muted-foreground">{t('booking.requestSentDesc')}</p>
          </div>
          <div className="w-full rounded-lg bg-secondary px-4 py-3 text-sm">
            <p className="font-medium">{serviceName(service, locale)}</p>
            <p className="mt-0.5 text-muted-foreground tabular-nums">
              {fmtDateFull(slotIso, locale)} · {fmtTime(slotIso, locale)}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <Button className="flex-1" onClick={() => void navigate({ to: '/me' })}>
              {t('nav.myAppointments')}
            </Button>
            <Button variant="outline" className="flex-1" onClick={onReset}>
              {t('booking.bookAnother')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

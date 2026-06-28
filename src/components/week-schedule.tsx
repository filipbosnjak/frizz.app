import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { fmtTime, fmtWeekdayShort, fmtDayNum, sameZagrebDay, zagrebParts } from '@/lib/datetime'
import { serviceName, type AvailabilityWindow, type BlockItem, type Booking, type Locale } from '@/lib/types'
import { cn } from '@/lib/utils'

const PX_PER_HOUR = 56
const MIN_DEFAULT_START = 8
const MAX_DEFAULT_END = 20

function minutesOfDay(iso: string): number {
  const { h, m } = zagrebParts(iso)
  return h * 60 + m
}

function computeBounds(items: { startAt: string; endAt: string }[]): [number, number] {
  if (items.length === 0) return [MIN_DEFAULT_START, MAX_DEFAULT_END]
  let min = MIN_DEFAULT_START * 60
  let max = MAX_DEFAULT_END * 60
  for (const it of items) {
    min = Math.min(min, minutesOfDay(it.startAt))
    const end = minutesOfDay(it.endAt)
    max = Math.max(max, end === 0 ? 24 * 60 : end)
  }
  const startHour = Math.max(6, Math.floor(min / 60))
  const endHour = Math.min(23, Math.ceil(max / 60))
  return [startHour, Math.max(endHour, startHour + 1)]
}

export function WeekSchedule({
  days,
  windows,
  blocks,
  bookings,
  locale,
  onSelectBooking,
  onDeleteWindow,
  onDeleteBlock,
}: {
  days: Date[]
  windows: AvailabilityWindow[]
  blocks: BlockItem[]
  bookings: Booking[]
  locale: Locale
  onSelectBooking: (b: Booking) => void
  onDeleteWindow: (id: number) => void
  onDeleteBlock: (id: number) => void
}) {
  const activeBookings = bookings.filter((b) => b.status === 'pending' || b.status === 'approved')
  const [startHour, endHour] = computeBounds([...windows, ...blocks, ...activeBookings])
  const gridStart = startHour * 60
  const gridEnd = endHour * 60
  const totalH = ((gridEnd - gridStart) / 60) * PX_PER_HOUR
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i)

  const pos = (iso: string) =>
    ((Math.min(Math.max(minutesOfDay(iso), gridStart), gridEnd) - gridStart) / 60) * PX_PER_HOUR
  const posEnd = (iso: string) => {
    const m = minutesOfDay(iso)
    const clamped = m === 0 ? gridEnd : Math.min(Math.max(m, gridStart), gridEnd)
    return ((clamped - gridStart) / 60) * PX_PER_HOUR
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <div className="flex min-w-[720px]">
        {/* time gutter */}
        <div className="w-12 shrink-0 border-r" style={{ paddingTop: 28 }}>
          {hours.map((h) => (
            <div
              key={h}
              className="relative text-right text-[10px] tabular-nums text-muted-foreground"
              style={{ height: PX_PER_HOUR }}
            >
              <span className="absolute -top-1.5 right-1.5">{String(h).padStart(2, '0')}:00</span>
            </div>
          ))}
        </div>

        {/* day columns */}
        <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day) => {
            const dayWindows = windows.filter((w) => sameZagrebDay(w.startAt, day))
            const dayBlocks = blocks.filter((b) => sameZagrebDay(b.startAt, day))
            const dayBookings = activeBookings.filter((b) => sameZagrebDay(b.startAt, day))
            const isToday = sameZagrebDay(day, new Date())

            return (
              <div key={day.toISOString()} className="border-r last:border-r-0">
                {/* header */}
                <div
                  className={cn(
                    'flex h-7 items-center justify-center gap-1 border-b text-xs font-medium',
                    isToday && 'bg-primary/10 text-primary',
                  )}
                >
                  <span className="uppercase">{fmtWeekdayShort(day, locale)}</span>
                  <span className="tabular-nums">{fmtDayNum(day, locale)}</span>
                </div>

                {/* body */}
                <div className="relative" style={{ height: totalH }}>
                  {/* hour lines */}
                  {hours.slice(1).map((h, i) => (
                    <div
                      key={h}
                      className="absolute inset-x-0 border-t border-border/50"
                      style={{ top: (i + 1) * PX_PER_HOUR }}
                    />
                  ))}

                  {/* availability windows */}
                  {dayWindows.map((w) => (
                    <div
                      key={`w-${w.id}`}
                      className="group absolute inset-x-0.5 rounded-md border border-success/40 bg-success/10"
                      style={{ top: pos(w.startAt), height: Math.max(posEnd(w.endAt) - pos(w.startAt), 16) }}
                    >
                      <button
                        type="button"
                        onClick={() => onDeleteWindow(w.id)}
                        className="absolute right-0.5 top-0.5 hidden rounded bg-background/80 p-0.5 text-muted-foreground hover:text-destructive group-hover:block"
                        aria-label="x"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}

                  {/* blocks */}
                  {dayBlocks.map((b) => (
                    <div
                      key={`b-${b.id}`}
                      className="group absolute inset-x-0.5 overflow-hidden rounded-md border border-destructive/40"
                      style={{
                        top: pos(b.startAt),
                        height: Math.max(posEnd(b.endAt) - pos(b.startAt), 16),
                        backgroundImage:
                          'repeating-linear-gradient(45deg, color-mix(in oklab, var(--color-destructive) 22%, transparent) 0, color-mix(in oklab, var(--color-destructive) 22%, transparent) 5px, transparent 5px, transparent 10px)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onDeleteBlock(b.id)}
                        className="absolute right-0.5 top-0.5 hidden rounded bg-background/80 p-0.5 text-muted-foreground hover:text-destructive group-hover:block"
                        aria-label="x"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}

                  {/* bookings */}
                  {dayBookings.map((bk) => {
                    const pending = bk.status === 'pending'
                    return (
                      <button
                        key={`bk-${bk.id}`}
                        type="button"
                        onClick={() => onSelectBooking(bk)}
                        className={cn(
                          'absolute inset-x-1 z-10 overflow-hidden rounded-md px-1.5 py-1 text-left text-[10px] leading-tight shadow-sm transition-transform hover:scale-[1.02]',
                          pending
                            ? 'border border-dashed border-warning bg-warning/20 text-warning-foreground'
                            : 'bg-primary text-primary-foreground',
                        )}
                        style={{ top: pos(bk.startAt), height: Math.max(posEnd(bk.endAt) - pos(bk.startAt), 18) }}
                      >
                        <span className="block font-semibold tabular-nums">{fmtTime(bk.startAt, locale)}</span>
                        <span className="block truncate">
                          {bk.service ? serviceName(bk.service, locale) : ''}
                        </span>
                        <span className="block truncate opacity-80">{bk.user?.name ?? bk.user?.email}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function ScheduleLegend() {
  const { t } = useTranslation()
  const items = [
    { label: t('admin.schedule.availability'), className: 'border border-success/40 bg-success/15' },
    { label: t('admin.schedule.blocked'), className: 'border border-destructive/40 bg-destructive/15' },
    { label: t('admin.schedule.booked'), className: 'bg-primary' },
    { label: t('admin.schedule.pending'), className: 'border border-dashed border-warning bg-warning/25' },
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span className={cn('size-3 rounded-sm', it.className)} />
          {it.label}
        </span>
      ))}
    </div>
  )
}

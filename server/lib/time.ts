/**
 * Slot math. Everything here is absolute-time (epoch ms) arithmetic, which is
 * DST-correct: a 30-minute step is always 30*60*1000 ms regardless of the
 * Europe/Zagreb CET/CEST transition. Wall-clock formatting happens on the client
 * with @date-fns/tz anchored to 'Europe/Zagreb'.
 */
export const SLOT_STEP_MIN = 30
export const STEP_MS = SLOT_STEP_MIN * 60_000

export interface Interval {
  startAt: number // epoch ms
  endAt: number // epoch ms
}

/** Half-open overlap test: [aStart,aEnd) intersects [bStart,bEnd). */
export function overlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && aEnd > bStart
}

export interface GenerateSlotsInput {
  windows: Interval[]
  blocks: Interval[]
  bookings: Interval[]
  durationMin: number
  fromMs: number
  toMs: number
  nowMs: number
}

/**
 * Compute bookable START times (epoch ms) for a service of the given duration.
 * A start `s` is bookable iff [s, s+duration) fits entirely inside an availability
 * window, starts within [from,to), is not in the past, and overlaps no block and
 * no active (pending/approved) booking.
 */
export function generateOpenSlots(input: GenerateSlotsInput): number[] {
  const durMs = input.durationMin * 60_000
  if (durMs <= 0) return []
  const open = new Set<number>()

  for (const w of input.windows) {
    let s = w.startAt
    while (s + durMs <= w.endAt) {
      const e = s + durMs
      const inRange = s >= input.fromMs && s < input.toMs
      const future = s >= input.nowMs
      if (inRange && future) {
        const isBlocked = input.blocks.some((b) => overlaps(s, e, b.startAt, b.endAt))
        const isBooked = input.bookings.some((b) => overlaps(s, e, b.startAt, b.endAt))
        if (!isBlocked && !isBooked) open.add(s)
      }
      s += STEP_MS
    }
  }

  return [...open].sort((a, b) => a - b)
}

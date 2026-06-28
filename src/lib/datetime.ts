import {
  addDays,
  addMinutes,
  format,
  isSameDay,
  setHours,
  setMinutes,
  startOfDay,
  startOfWeek,
} from 'date-fns'
import { tz } from '@date-fns/tz'
import { hr, enUS } from 'date-fns/locale'
import type { Locale } from './types'

export const ZONE = 'Europe/Zagreb'
const inZone = { in: tz(ZONE) }
const locOf = (l: Locale) => (l === 'hr' ? hr : enUS)

/* --------------------------- formatting ------------------------------- */
export function fmtTime(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'HH:mm', { ...inZone, locale: locOf(l) })
}

export function fmtDayShort(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'EEE d. MMM', { ...inZone, locale: locOf(l) })
}

export function fmtWeekdayShort(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'EEE', { ...inZone, locale: locOf(l) })
}

export function fmtDayNum(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'd', { ...inZone, locale: locOf(l) })
}

export function fmtDateFull(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'EEEE, d. MMMM yyyy.', { ...inZone, locale: locOf(l) })
}

export function fmtDateTime(iso: string | Date, l: Locale = 'hr'): string {
  return format(new Date(iso), 'd. MMM yyyy., HH:mm', { ...inZone, locale: locOf(l) })
}

export function fmtRange(startIso: string, endIso: string, l: Locale = 'hr'): string {
  return `${fmtTime(startIso, l)}–${fmtTime(endIso, l)}`
}

export function fmtMonthYear(date: Date, l: Locale = 'hr'): string {
  return format(date, 'LLLL yyyy.', { ...inZone, locale: locOf(l) })
}

export function fmtPrice(
  cents: number | null,
  currency = 'EUR',
  l: Locale = 'hr',
): string {
  if (cents == null) return ''
  return new Intl.NumberFormat(l === 'hr' ? 'hr-HR' : 'en-US', {
    style: 'currency',
    currency,
  }).format(cents / 100)
}

export function fmtDuration(min: number, l: Locale = 'hr'): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  const hLabel = l === 'hr' ? 'h' : 'h'
  return m ? `${h}${hLabel} ${m}min` : `${h}${hLabel}`
}

/* --------------------------- week helpers ----------------------------- */
export function zagrebToday(): Date {
  return startOfDay(new Date(), inZone)
}

export function zagrebStartOfWeek(d: Date): Date {
  return startOfWeek(d, { weekStartsOn: 1, ...inZone })
}

export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i, inZone))
}

export function shiftWeeks(weekStart: Date, weeks: number): Date {
  return addDays(weekStart, weeks * 7, inZone)
}

export function nextDays(from: Date, count: number): Date[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i, inZone))
}

export function addDaysZ(d: Date, n: number): Date {
  return addDays(d, n, inZone)
}

/** A wall-clock Zagreb time on a given day -> epoch ms (DST-correct). */
export function zagrebDayTimeMs(day: Date, hours: number, minutes: number): number {
  const base = startOfDay(day, inZone)
  return setMinutes(setHours(base, hours, inZone), minutes, inZone).getTime()
}

export function addMinutesMs(ms: number, minutes: number): number {
  return addMinutes(new Date(ms), minutes).getTime()
}

export function sameZagrebDay(a: string | Date, b: string | Date): boolean {
  return isSameDay(new Date(a), new Date(b), inZone)
}

/** Stable Zagreb calendar-day key, e.g. "2026-06-27". */
export function zagrebDayKey(iso: string | Date): string {
  return format(new Date(iso), 'yyyy-MM-dd', inZone)
}

/** Hour/minute parts of an instant, in Zagreb wall-clock. */
export function zagrebParts(iso: string | Date): { h: number; m: number } {
  const d = new Date(iso)
  const h = Number(format(d, 'H', inZone))
  const m = Number(format(d, 'm', inZone))
  return { h, m }
}

/** List of "HH:mm" options between startHour and endHour in `step` minutes. */
export function timeOptions(startHour = 6, endHour = 23, step = 30): string[] {
  const out: string[] = []
  for (let mins = startHour * 60; mins <= endHour * 60; mins += step) {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    out.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
  }
  return out
}

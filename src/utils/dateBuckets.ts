/**
 * UTC calendar bucketing shared by the Growth analyses (cohort heatmap and
 * growth funnel).
 *
 * Everything here is UTC on purpose: the collected samples are UTC, so a
 * "day" or a "week" must not move with the viewer's timezone. Nothing in this
 * module touches React or the DOM.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** UTC midnight of the day containing `ms`. */
export function utcDayStartMs(ms: number): number {
  const date = new Date(ms)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** `YYYY-MM-DD` for the UTC day containing `ms`. */
export function isoDate(ms: number): string {
  return new Date(utcDayStartMs(ms)).toISOString().slice(0, 10)
}

/** Epoch ms of a `YYYY-MM-DD` day, or `NaN` when the date is invalid. */
export function parseIsoDate(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Number.NaN
  return Date.parse(`${date}T00:00:00.000Z`)
}

/**
 * UTC midnight of the Monday starting the ISO-8601 week that contains `ms`.
 * ISO weeks run Monday → Sunday, so a Sunday belongs to the week that started
 * six days earlier.
 */
export function isoWeekStartMs(ms: number): number {
  const day = utcDayStartMs(ms)
  const weekdayFromMonday = (new Date(day).getUTCDay() + 6) % 7
  return day - weekdayFromMonday * MS_PER_DAY
}

/**
 * ISO-8601 week key, `YYYY-Www`.
 *
 * Week 1 is the week containing January 4th (equivalently: the week of the
 * first Thursday of the year), so the year in the key is the year of that
 * Thursday — which is why `2026-01-01` can belong to `2025-W53`.
 */
export function isoWeekKey(ms: number): string {
  const monday = isoWeekStartMs(ms)
  const thursday = monday + 3 * MS_PER_DAY
  const year = new Date(thursday).getUTCFullYear()
  const firstWeekMonday = isoWeekStartMs(Date.UTC(year, 0, 4))
  const week = Math.round((monday - firstWeekMonday) / (7 * MS_PER_DAY)) + 1
  return `${year}-W${String(week).padStart(2, '0')}`
}

/** Calendar month key, `YYYY-MM`. */
export function monthKey(ms: number): string {
  return isoDate(ms).slice(0, 7)
}

/** First day of a `YYYY-MM` month, `YYYY-MM-01`. */
export function monthStartDate(yearMonth: string): string {
  return `${yearMonth}-01`
}

/** Number of days in a `YYYY-MM` month (leap years included). */
export function daysInMonth(yearMonth: string): number {
  const [year, month] = yearMonth.split('-').map(Number)
  if (!Number.isFinite(year) || !Number.isFinite(month)) return 0
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

const MONTH_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

/** Human label for a `YYYY-MM` month, e.g. `Jun 2026`. */
export function formatMonthLabel(yearMonth: string): string {
  const ms = Date.parse(`${monthStartDate(yearMonth)}T00:00:00.000Z`)
  if (!Number.isFinite(ms)) return yearMonth
  return MONTH_FORMAT.format(ms)
}

/** Human label for a UTC day, e.g. `Jun 1`. */
export function formatDayLabel(date: string): string {
  const ms = parseIsoDate(date)
  if (!Number.isFinite(ms)) return date
  return DAY_FORMAT.format(ms)
}

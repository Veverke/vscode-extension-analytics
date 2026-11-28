import type { DataPoint } from '../types/schema'

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Day-of-week labels indexed by `Date#getUTCDay()` (0 = Sunday … 6 = Saturday). */
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** Calendar order used for the weekday distribution (Sunday-first). */
export const WEEKDAY_ORDER = [0, 1, 2, 3, 4, 5, 6] as const

export interface DailyInstall {
  /** UTC calendar day, `YYYY-MM-DD`. */
  date: string
  /** UTC day of week, 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number
  /** Installs gained during that day (fractional when a sample gap spans days). */
  installs: number
}

export interface PeakInstallDay {
  /** UTC calendar day, `YYYY-MM-DD`. */
  date: string
  dayOfWeek: number
  installs: number
}

export interface WeekdayInstalls {
  /** 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number
  /** Installs summed across all occurrences of this weekday in the month. */
  installs: number
  /** Number of days with data for this weekday in the month. */
  occurrences: number
  /** installs / occurrences — fair comparison across 4- and 5-occurrence months. */
  avgPerDay: number
  /** Share of the month's total installs, 0..1. */
  share: number
}

export interface MonthlyDayStats {
  /** Up to `topN` days with the most installs, descending. */
  topDays: PeakInstallDay[]
  /** Installs per weekday in Sunday → Saturday order. */
  weekdays: WeekdayInstalls[]
  /** Total installs attributed to the month. */
  totalInstalls: number
}

function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** UTC midnight of the day containing `ms`. */
function dayStartMs(ms: number): number {
  const d = new Date(ms)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/**
 * Derives installs **per UTC calendar day** from the cumulative install counts
 * stored in the collected snapshots.
 *
 * Each pair of consecutive snapshots is diffed and the growth is attributed to
 * the days spanned by the pair, proportionally to the time spent in each day.
 * Spreading rather than crediting the whole delta to the observation day keeps
 * a collector outage (a sample gap of several days) from showing up as one
 * huge "peak day" — important because the Monthly Statistics table highlights
 * the top days.
 *
 * Days with no growth are included with `installs: 0` so weekday averages are
 * not biased. Downward corrections in the cumulative count are clamped to 0,
 * matching how `computeMonthlyRollup` clamps `installsGained`.
 *
 * @param data - Time-series snapped in collection order (any order accepted).
 * @returns Daily installs sorted by date ascending; empty if fewer than 2 points.
 */
export function computeDailyInstalls(data: DataPoint[]): DailyInstall[] {
  const points = data
    .map((p) => ({
      ms: new Date(p.ts).getTime(),
      installs: p.marketplace?.installs,
    }))
    .filter(
      (p): p is { ms: number; installs: number } =>
        Number.isFinite(p.ms) && typeof p.installs === 'number' && Number.isFinite(p.installs)
    )
    .sort((a, b) => a.ms - b.ms)

  if (points.length < 2) return []

  const byDay = new Map<string, number>()
  const add = (key: string, installs: number) => {
    byDay.set(key, (byDay.get(key) ?? 0) + installs)
  }

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]
    const cur = points[i]
    const span = cur.ms - prev.ms
    if (span <= 0) continue

    // Cumulative counts can dip after marketplace corrections; never report
    // negative installs (and still register the days so averages stay fair).
    const growth = Math.max(0, cur.installs - prev.installs)

    let cursor = prev.ms
    while (cursor < cur.ms) {
      const sliceEnd = Math.min(dayStartMs(cursor) + MS_PER_DAY, cur.ms)
      add(dayKey(cursor), (growth * (sliceEnd - cursor)) / span)
      cursor = sliceEnd
    }
  }

  return Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, installs]) => ({
      date,
      dayOfWeek: new Date(`${date}T00:00:00.000Z`).getUTCDay(),
      installs,
    }))
}

/**
 * Summarizes one month (`YYYY-MM`, UTC) of daily installs into the three
 * busiest days plus a Sunday → Saturday weekday distribution.
 *
 * @param daily - Output of `computeDailyInstalls`.
 * @param yearMonth - Month to summarize, e.g. `"2026-11"`.
 * @param topN - How many peak days to return (default 3).
 */
export function computeMonthlyDayStats(
  daily: DailyInstall[],
  yearMonth: string,
  topN = 3
): MonthlyDayStats {
  const prefix = `${yearMonth}-`
  const inMonth = daily.filter((d) => d.date.startsWith(prefix))
  const totalInstalls = inMonth.reduce((sum, d) => sum + d.installs, 0)

  const topDays = [...inMonth]
    .sort((a, b) => b.installs - a.installs || a.date.localeCompare(b.date))
    .slice(0, Math.max(1, topN))
    .map((d) => ({ date: d.date, dayOfWeek: d.dayOfWeek, installs: d.installs }))

  const sums = new Map<number, number>()
  const occurrences = new Map<number, number>()
  for (const day of inMonth) {
    sums.set(day.dayOfWeek, (sums.get(day.dayOfWeek) ?? 0) + day.installs)
    occurrences.set(day.dayOfWeek, (occurrences.get(day.dayOfWeek) ?? 0) + 1)
  }

  const weekdays: WeekdayInstalls[] = WEEKDAY_ORDER.map((dayOfWeek) => {
    const installs = sums.get(dayOfWeek) ?? 0
    const count = occurrences.get(dayOfWeek) ?? 0
    return {
      dayOfWeek,
      installs,
      occurrences: count,
      avgPerDay: count > 0 ? installs / count : 0,
      share: totalInstalls > 0 ? installs / totalInstalls : 0,
    }
  })

  return { topDays, weekdays, totalInstalls }
}

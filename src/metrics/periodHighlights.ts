import type { DataPoint, ReleaseEntry } from '../types/schema'
import {
  computeDailyDeltas,
  marketplaceInstallAccessor,
  openVsxDownloadAccessor,
} from './dailyInstalls'
import {
  isoDate,
  isoWeekKey,
  isoWeekStartMs,
  parseIsoDate,
  utcDayStartMs,
} from '../utils/dateBuckets'

/**
 * Best and worst periods (best day, best week, worst week).
 *
 * Answers "when did this extension grow the most, and when the least?" both
 * across the whole collected history and inside each release's active window.
 *
 * Periods are ranked by the **additive total** — Marketplace installs gained
 * plus Open VSX downloads gained — because the two registries are independent
 * channels and `totalDownloads` already defines their sum as the only place the
 * numbers are combined. Every period reports the two channels separately so the
 * breakdown is never hidden.
 *
 * Fairness rules, all derived from the collected samples rather than wall clock:
 * - Daily gains come from `computeDailyDeltas`, so a collector gap is spread
 *   across the days it spans instead of inventing one giant "best day".
 * - Only **fully observed** UTC days are ranked: the first and last day of the
 *   series are partial (a sample rarely lands exactly at midnight) and would
 *   undercount a day that could then be reported as "worst".
 * - Only **complete ISO weeks** (Monday → Sunday, all seven days fully
 *   observed) are ranked, so a partial first or current week can never win or
 *   lose a title.
 * - Per release, weeks must also lie fully inside the release's active window
 *   (publish date → next publish date, or the last collected day for the newest
 *   release). A release shorter than a complete ISO week is reported with
 *   `null` weeks instead of being compared on a partial one.
 *
 * Ties resolve to the earlier period, matching the other rankings in the app.
 * A period that cannot be computed is `null` — never a fabricated zero.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DAYS_PER_WEEK = 7

/** Growth shared by every period: the two additive channels and their sum. */
export interface PeriodTotal {
  /** Marketplace installs gained during the period. */
  installs: number
  /** Open VSX downloads gained during the period; `null` when unobserved. */
  downloads: number | null
  /** `installs + downloads` (downloads counted as 0 when absent) — the ranking value. */
  total: number
}

/** One fully observed UTC day of additive growth. */
export interface DayHighlight extends PeriodTotal {
  /** UTC calendar day, `YYYY-MM-DD`. */
  date: string
  /** UTC day of week, 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number
}

/** One complete ISO week (Monday → Sunday) of additive growth. */
export interface WeekHighlight extends PeriodTotal {
  /** ISO week key, `YYYY-Www`. */
  key: string
  /** Monday starting the week, `YYYY-MM-DD`. */
  startDate: string
  /** Sunday ending the week, `YYYY-MM-DD`. */
  endDate: string
}

/** Best and worst periods inside one release's active window. */
export interface ReleasePeriodHighlights {
  version: string
  publishedAt: string
  /** First UTC day of the active window (the publish date). */
  startDate: string
  /** Last UTC day of the active window; before `startDate` when the release replaced another the same day. */
  endDate: string
  /** UTC days inside the window the collected series covers. */
  daysCovered: number
  /** Best fully observed UTC day inside the window, or `null`. */
  bestDay: DayHighlight | null
  /** Best complete ISO week fully inside the window, or `null`. */
  bestWeek: WeekHighlight | null
  /** Weakest complete ISO week fully inside the window, or `null`. */
  worstWeek: WeekHighlight | null
}

export interface PeriodHighlightsResult {
  /** Best fully observed UTC day across the whole collected history. */
  bestDay: DayHighlight | null
  /** Best complete ISO week across the whole collected history. */
  bestWeek: WeekHighlight | null
  /** Weakest complete ISO week across the whole collected history. */
  worstWeek: WeekHighlight | null
  /** How many complete ISO weeks backed the week extremes. */
  completeWeeks: number
  /** True when at least one Open VSX download delta exists. */
  hasDownloads: boolean
  /** Per-release highlights, newest release first. */
  perRelease: ReleasePeriodHighlights[]
}

export interface PeriodHighlightsInput {
  data: readonly DataPoint[]
  releases?: readonly ReleaseEntry[]
}

/** Epoch-ms bounds of the fully observed days in the series. */
interface ObservationBounds {
  firstFullDayMs: number
  lastFullDayMs: number
}

/** Complete-week flag kept internally until the ranking has run. */
interface WeekBucket extends WeekHighlight {
  complete: boolean
}

/** First and last fully observed UTC day, from the usable sample timestamps. */
function observationBounds(data: readonly DataPoint[]): ObservationBounds | null {
  const stamps = data
    .map((point) => ({
      ms: Date.parse(point.ts),
      installs: point.marketplace.installs,
    }))
    .filter(
      (point) => Number.isFinite(point.ms) && Number.isFinite(point.installs)
    )
    .map((point) => point.ms)
    .sort((a, b) => a - b)

  if (stamps.length < 2) return null

  const firstMs = stamps[0]
  const lastMs = stamps[stamps.length - 1]
  const firstDayMs = utcDayStartMs(firstMs)

  return {
    firstFullDayMs: firstMs === firstDayMs ? firstDayMs : firstDayMs + MS_PER_DAY,
    // The day containing the last sample is partial; growth is observed through
    // that day's midnight, which makes the previous day the last full one.
    lastFullDayMs: utcDayStartMs(lastMs) - MS_PER_DAY,
  }
}

/** Daily gains for both additive channels, joined on the UTC day. */
function buildDays(data: readonly DataPoint[]): {
  days: DayHighlight[]
  hasDownloads: boolean
} {
  const installDeltas = computeDailyDeltas(data, marketplaceInstallAccessor)
  const downloadDeltas = computeDailyDeltas(data, openVsxDownloadAccessor)
  const downloadsByDate = new Map(
    downloadDeltas.map((delta) => [delta.date, delta.value])
  )
  const hasDownloads = downloadDeltas.length > 0

  const days = installDeltas.map((delta) => {
    const downloads = hasDownloads ? (downloadsByDate.get(delta.date) ?? null) : null
    return {
      date: delta.date,
      dayOfWeek: delta.dayOfWeek,
      installs: delta.value,
      downloads,
      total: delta.value + (downloads ?? 0),
    }
  })

  return { days, hasDownloads }
}

/** Groups daily gains into ISO weeks without dropping any day. */
function buildWeeks(
  days: readonly DayHighlight[],
  bounds: ObservationBounds
): WeekBucket[] {
  const buckets = new Map<
    string,
    {
      key: string
      startDate: string
      endDate: string
      startMs: number
      installs: number
      downloads: number
      downloadDays: number
    }
  >()

  for (const day of days) {
    const dayMs = parseIsoDate(day.date)
    const startMs = isoWeekStartMs(dayMs)
    const key = isoWeekKey(dayMs)

    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        key,
        startDate: isoDate(startMs),
        endDate: isoDate(startMs + (DAYS_PER_WEEK - 1) * MS_PER_DAY),
        startMs,
        installs: 0,
        downloads: 0,
        downloadDays: 0,
      }
      buckets.set(key, bucket)
    }

    bucket.installs += day.installs
    if (day.downloads !== null) {
      bucket.downloads += day.downloads
      bucket.downloadDays += 1
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((bucket) => {
      const downloads = bucket.downloadDays > 0 ? bucket.downloads : null
      const complete =
        bucket.startMs >= bounds.firstFullDayMs &&
        bucket.startMs + (DAYS_PER_WEEK - 1) * MS_PER_DAY <= bounds.lastFullDayMs

      return {
        key: bucket.key,
        startDate: bucket.startDate,
        endDate: bucket.endDate,
        installs: bucket.installs,
        downloads,
        total: bucket.installs + (downloads ?? 0),
        complete,
      }
    })
}

/**
 * Highest total. Items arrive in chronological order, so keeping the first of
 * equal totals is what makes ties resolve to the earlier period.
 */
function pickBest<T extends PeriodTotal>(items: readonly T[]): T | null {
  let best: T | null = null
  for (const item of items) {
    if (best === null || item.total > best.total) best = item
  }
  return best
}

/** Lowest total; ties resolve to the earlier period for the same reason. */
function pickWorst<T extends PeriodTotal>(items: readonly T[]): T | null {
  let worst: T | null = null
  for (const item of items) {
    if (worst === null || item.total < worst.total) worst = item
  }
  return worst
}

/** Removes the internal `complete` flag before a week leaves the module. */
function toWeekHighlight(week: WeekBucket): WeekHighlight {
  return {
    key: week.key,
    startDate: week.startDate,
    endDate: week.endDate,
    installs: week.installs,
    downloads: week.downloads,
    total: week.total,
  }
}

/** True when `date` is one of the fully observed days. */
function isFullDay(date: string, bounds: ObservationBounds): boolean {
  const ms = parseIsoDate(date)
  return ms >= bounds.firstFullDayMs && ms <= bounds.lastFullDayMs
}

interface PerReleaseInput {
  releases: readonly ReleaseEntry[]
  days: readonly DayHighlight[]
  fullDays: readonly DayHighlight[]
  completeWeeks: readonly WeekBucket[]
  /** Last UTC day the collected series covers. */
  lastDate: string
}

/** Highlights for every dated release, newest first. */
function buildPerReleaseHighlights({
  releases,
  days,
  fullDays,
  completeWeeks,
  lastDate,
}: PerReleaseInput): ReleasePeriodHighlights[] {
  const dated = releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const highlights = dated.map((entry, index) => {
    const next = dated[index + 1]
    const startDate = isoDate(entry.ms)
    // A version is the newest release until the next one ships; the newest one
    // stays open until the last collected day (never wall-clock time).
    const endDate = next ? isoDate(next.ms - MS_PER_DAY) : lastDate

    // Published after the last sample, or replaced on the same UTC day.
    if (endDate < startDate) {
      return {
        version: entry.release.version,
        publishedAt: entry.release.publishedAt,
        startDate,
        endDate,
        daysCovered: 0,
        bestDay: null,
        bestWeek: null,
        worstWeek: null,
      }
    }

    const windowDays = days.filter(
      (day) => day.date >= startDate && day.date <= endDate
    )
    const windowFullDays = fullDays.filter(
      (day) => day.date >= startDate && day.date <= endDate
    )
    const windowWeeks = completeWeeks.filter(
      (week) => week.startDate >= startDate && week.endDate <= endDate
    )
    const bestWeek = pickBest(windowWeeks)
    const worstWeek = pickWorst(windowWeeks)

    return {
      version: entry.release.version,
      publishedAt: entry.release.publishedAt,
      startDate,
      endDate,
      daysCovered: windowDays.length,
      bestDay: pickBest(windowFullDays),
      bestWeek: bestWeek === null ? null : toWeekHighlight(bestWeek),
      worstWeek: worstWeek === null ? null : toWeekHighlight(worstWeek),
    }
  })

  return highlights.reverse()
}

/**
 * Computes the best day, best week and worst week of additive growth, overall
 * and per release.
 *
 * @param input - Collected time series plus the optional release history.
 * @returns `null` extremes when the series does not cover a full day/week; an
 *   empty `perRelease` list when there are no usable releases or daily gains.
 */
export function computePeriodHighlights(
  input: PeriodHighlightsInput
): PeriodHighlightsResult {
  const bounds = observationBounds(input.data)
  const { days, hasDownloads } = buildDays(input.data)

  if (bounds === null || days.length === 0) {
    return {
      bestDay: null,
      bestWeek: null,
      worstWeek: null,
      completeWeeks: 0,
      hasDownloads,
      perRelease: [],
    }
  }

  const fullDays = days.filter((day) => isFullDay(day.date, bounds))
  const weeks = buildWeeks(days, bounds)
  const completeWeeks = weeks.filter((week) => week.complete)
  const bestWeek = pickBest(completeWeeks)
  const worstWeek = pickWorst(completeWeeks)

  return {
    bestDay: pickBest(fullDays),
    bestWeek: bestWeek === null ? null : toWeekHighlight(bestWeek),
    worstWeek: worstWeek === null ? null : toWeekHighlight(worstWeek),
    completeWeeks: completeWeeks.length,
    hasDownloads,
    perRelease: buildPerReleaseHighlights({
      releases: input.releases ?? [],
      days,
      fullDays,
      completeWeeks,
      lastDate: days[days.length - 1].date,
    }),
  }
}

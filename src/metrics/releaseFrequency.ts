import type { RangeKey } from '../types/analytics'
import type { ReleaseEntry } from '../types/schema'
import { monthKey } from '../utils/dateBuckets'
import { rangeToDays } from '../utils/range'
import { computeMonthlyReleases } from './monthlyReleases'
import { computeReleaseCadence } from './releaseCadence'
import { MS_PER_DAY, mean } from './stats'

/**
 * Release frequency (P4-02).
 *
 * Answers "how often do I ship?" for the selected range: releases per UTC
 * calendar month plus the average interval between consecutive releases whose
 * *later* release lands in that month.
 *
 * Months with no release are kept with `count: 0` so the bar chart shows real
 * gaps instead of silently compressing them. Intervals are measured only
 * between two shipped releases — the open-ended time since the newest release
 * is never treated as an interval (see `computeReleaseCadence`).
 */

/** Hard cap on generated months; guards against a bad clock producing a huge list. */
const MAX_MONTHS = 240

/** One month of the frequency window. */
export interface ReleaseFrequencyMonth {
  /** UTC calendar month, `YYYY-MM`. */
  yearMonth: string
  /** Releases published in the month (may be `0`). */
  count: number
  /** Versions published in the month, ascending by publish date. */
  versions: string[]
  /**
   * Mean days between consecutive releases whose later release falls in this
   * month; `null` when no completed interval ends in this month.
   */
  rollingAvgInterval: number | null
}

export interface ReleaseFrequency {
  /** Every month of the window, ascending, including months with no release. */
  months: ReleaseFrequencyMonth[]
  /** Releases published inside the window. */
  totalReleases: number
  /** Mean interval between consecutive releases ending inside the window. */
  averageDaysBetweenReleases: number | null
  /** True when the window holds fewer than two releases, so intervals are not measurable. */
  insufficientReleases: boolean
  /** First month key of the window (`''` when no window could be built). */
  firstMonth: string
  /** Last month key of the window (`''` when no window could be built). */
  lastMonth: string
}

export interface ReleaseFrequencyInput {
  releases: readonly ReleaseEntry[]
  range: RangeKey
  /** Latest collected data point — the window is measured back from here. */
  asOfMs: number
}

/** `YYYY-MM` months from `first` to `last`, inclusive. */
function listMonths(first: string, last: string): string[] {
  const firstMs = Date.parse(`${first}-01T00:00:00.000Z`)
  const lastMs = Date.parse(`${last}-01T00:00:00.000Z`)
  if (!Number.isFinite(firstMs) || !Number.isFinite(lastMs) || firstMs > lastMs) {
    return []
  }

  const months: string[] = []
  let year = Number(first.slice(0, 4))
  let month = Number(first.slice(5, 7))

  while (months.length < MAX_MONTHS) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    months.push(key)
    if (key === last) break
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return months
}

/** Earliest publish timestamp, or `null` when no release has a parsable date. */
function earliestReleaseMs(releases: readonly ReleaseEntry[]): number | null {
  let earliest: number | null = null
  for (const release of releases) {
    const ms = Date.parse(release.publishedAt)
    if (!Number.isFinite(ms)) continue
    if (earliest === null || ms < earliest) earliest = ms
  }
  return earliest
}

/**
 * Buckets releases per month for the selected range.
 *
 * `all` starts at the oldest release; every fixed range starts `days` before
 * the latest collected point, matching the rest of the app's range semantics.
 */
export function computeReleaseFrequency({
  releases,
  range,
  asOfMs,
}: ReleaseFrequencyInput): ReleaseFrequency {
  if (!Number.isFinite(asOfMs)) {
    return {
      months: [],
      totalReleases: 0,
      averageDaysBetweenReleases: null,
      insufficientReleases: true,
      firstMonth: '',
      lastMonth: '',
    }
  }

  const days = rangeToDays(range)
  const earliest = earliestReleaseMs(releases)
  const rawStartMs =
    days === null
      ? earliest !== null && earliest <= asOfMs
        ? earliest
        : asOfMs
      : asOfMs - days * MS_PER_DAY

  const firstMonth = monthKey(Math.min(rawStartMs, asOfMs))
  const lastMonth = monthKey(asOfMs)
  const months = listMonths(firstMonth, lastMonth)

  const monthlyReleases = computeMonthlyReleases([...releases])
  const { gaps } = computeReleaseCadence(releases)

  const gapsByMonth = new Map<string, number[]>()
  for (const gap of gaps) {
    const ms = Date.parse(gap.toPublishedAt)
    if (!Number.isFinite(ms)) continue
    const key = monthKey(ms)
    const existing = gapsByMonth.get(key)
    if (existing) existing.push(gap.days)
    else gapsByMonth.set(key, [gap.days])
  }

  const windowMonths: ReleaseFrequencyMonth[] = months.map((yearMonth) => {
    const bucket = monthlyReleases.get(yearMonth)
    const monthGaps = gapsByMonth.get(yearMonth)
    return {
      yearMonth,
      count: bucket?.count ?? 0,
      versions: bucket ? [...bucket.versions] : [],
      rollingAvgInterval: monthGaps && monthGaps.length > 0 ? mean(monthGaps) : null,
    }
  })

  // Weighted by gap count: three releases in one month must influence the
  // average more than a single interval in another month.
  const windowMonthSet = new Set(months)
  const intervalDays: number[] = []
  for (const gap of gaps) {
    const ms = Date.parse(gap.toPublishedAt)
    if (Number.isFinite(ms) && windowMonthSet.has(monthKey(ms))) {
      intervalDays.push(gap.days)
    }
  }

  const totalReleases = windowMonths.reduce((sum, month) => sum + month.count, 0)

  return {
    months: windowMonths,
    totalReleases,
    averageDaysBetweenReleases: intervalDays.length > 0 ? mean(intervalDays) : null,
    insufficientReleases: totalReleases < 2,
    firstMonth: months[0] ?? '',
    lastMonth: months[months.length - 1] ?? '',
  }
}

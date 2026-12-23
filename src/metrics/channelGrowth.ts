import type { DataPoint } from '../types/schema'
import {
  computeDailyDeltas,
  marketplaceInstallAccessor,
  openVsxDownloadAccessor,
} from './dailyInstalls'
import {
  formatDayLabel,
  isoDate,
  isoWeekKey,
  isoWeekStartMs,
  parseIsoDate,
} from '../utils/dateBuckets'

/**
 * Daily and weekly Marketplace installs with their Open VSX downloads
 * counterpart.
 *
 * Both channels come from `computeDailyDeltas`, the same derivation the cohort
 * heatmap, growth funnel, and monthly statistics use. That keeps the two charts
 * here, the Growth workspace, and the Monthly detail table from ever disagreeing
 * about what happened on a day. Growth that spans a collector gap is spread
 * across the days it covers instead of landing on one artificial peak day.
 *
 * Weekly buckets are the sum of those daily gains inside an ISO-8601 week
 * (Monday → Sunday, UTC) — not a diff of week-closing samples — so the weekly
 * chart is exactly the daily chart aggregated, and partial weeks are visible as
 * partial totals instead of being compared on a different definition.
 */

export type ChannelGrowthGranularity = 'day' | 'week'

/** One day (`YYYY-MM-DD`) or ISO week (`YYYY-Www`) of channel growth. */
export interface ChannelGrowthBucket {
  /** Stable key: `YYYY-MM-DD` for days, `YYYY-Www` for weeks. */
  key: string
  /** Short axis label, e.g. `Jun 1`. */
  label: string
  /** First UTC day of the bucket, `YYYY-MM-DD` (a Monday for weekly buckets). */
  startDate: string
  /** Marketplace installs gained in the bucket. */
  marketplaceInstalls: number
  /**
   * Open VSX downloads gained in the bucket; `null` when the extension has no
   * Open VSX channel or the bucket precedes its first (or follows its last)
   * usable sample. A genuine zero-growth day stays `0`.
   */
  openVsxDownloads: number | null
}

/** A complete daily or weekly series of channel growth. */
export interface ChannelGrowthResult {
  granularity: ChannelGrowthGranularity
  /** Buckets sorted by start date ascending. */
  buckets: ChannelGrowthBucket[]
  /** True when the extension has at least two usable Open VSX samples. */
  hasOpenVsx: boolean
  /** Marketplace installs gained across all buckets. */
  totalInstalls: number
  /** Open VSX downloads gained across all buckets; `null` without the channel. */
  totalDownloads: number | null
}

/** Both resolutions built from one pass over the daily deltas. */
export interface ChannelGrowthSeries {
  daily: ChannelGrowthResult
  weekly: ChannelGrowthResult
}

interface DailyChannelValue {
  installs: number
  downloads: number | null
}

/** Epoch ms of a `YYYY-MM-DD` bucket start; `NaN` when the date is invalid. */
function bucketStartMs(date: string): number {
  return parseIsoDate(date)
}

/**
 * Builds the daily and weekly installs/downloads series for a time range.
 *
 * Days with no growth are kept as explicit zeros — that keeps weekday and
 * weekly sums honest — but days outside the Open VSX channel's observed span
 * stay `null`, so the downloads line never draws a fabricated zero before the
 * registry was collected.
 *
 * @param data - Collected time series (any order accepted).
 * @returns Both resolutions; empty buckets when fewer than two samples exist.
 */
export function computeChannelGrowth(
  data: readonly DataPoint[]
): ChannelGrowthSeries {
  const installs = computeDailyDeltas(data, marketplaceInstallAccessor)
  const downloads = computeDailyDeltas(data, openVsxDownloadAccessor)
  const hasOpenVsx = downloads.length > 0

  const downloadValues = new Map(
    downloads.map((delta) => [delta.date, delta.value])
  )
  const firstDownloadDate = downloads[0]?.date
  const lastDownloadDate = downloads[downloads.length - 1]?.date

  // Marketplace installs are the primary channel: their daily rows define the
  // calendar. A downloads-only day is still included defensively so an
  // Open VSX sample that predates the first Marketplace snapshot is not lost.
  const byDate = new Map<string, DailyChannelValue>()
  for (const delta of installs) {
    byDate.set(delta.date, { installs: delta.value, downloads: null })
  }
  for (const delta of downloads) {
    const existing = byDate.get(delta.date)
    if (existing) {
      existing.downloads = delta.value
    } else {
      byDate.set(delta.date, { installs: 0, downloads: delta.value })
    }
  }

  const dailyBuckets: ChannelGrowthBucket[] = Array.from(byDate.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, value]) => {
      const downloadsForDay =
        hasOpenVsx &&
        firstDownloadDate !== undefined &&
        lastDownloadDate !== undefined &&
        date >= firstDownloadDate &&
        date <= lastDownloadDate
          ? (downloadValues.get(date) ?? 0)
          : null

      return {
        key: date,
        label: formatDayLabel(date),
        startDate: date,
        marketplaceInstalls: value.installs,
        openVsxDownloads: downloadsForDay,
      }
    })

  const weeks = new Map<
    string,
    Omit<ChannelGrowthBucket, 'openVsxDownloads'> & { downloads: number | null }
  >()

  for (const bucket of dailyBuckets) {
    const ms = bucketStartMs(bucket.startDate)
    if (!Number.isFinite(ms)) continue

    const key = isoWeekKey(ms)
    const startDate = isoDate(isoWeekStartMs(ms))
    const existing = weeks.get(key)
    const target = existing ?? {
      key,
      label: formatDayLabel(startDate),
      startDate,
      marketplaceInstalls: 0,
      downloads: null,
    }

    target.marketplaceInstalls += bucket.marketplaceInstalls
    if (bucket.openVsxDownloads !== null) {
      target.downloads = (target.downloads ?? 0) + bucket.openVsxDownloads
    }

    if (!existing) weeks.set(key, target)
  }

  const weeklyBuckets: ChannelGrowthBucket[] = Array.from(weeks.values())
    .sort((left, right) => left.startDate.localeCompare(right.startDate))
    .map((week) => ({
      key: week.key,
      label: week.label,
      startDate: week.startDate,
      marketplaceInstalls: week.marketplaceInstalls,
      openVsxDownloads: week.downloads,
    }))

  const totalInstalls = dailyBuckets.reduce(
    (sum, bucket) => sum + bucket.marketplaceInstalls,
    0
  )
  const totalDownloads = hasOpenVsx
    ? dailyBuckets.reduce(
        (sum, bucket) => sum + (bucket.openVsxDownloads ?? 0),
        0
      )
    : null

  return {
    daily: {
      granularity: 'day',
      buckets: dailyBuckets,
      hasOpenVsx,
      totalInstalls,
      totalDownloads,
    },
    weekly: {
      granularity: 'week',
      buckets: weeklyBuckets,
      hasOpenVsx,
      totalInstalls,
      totalDownloads,
    },
  }
}

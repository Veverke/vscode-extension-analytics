import type { DataPoint, EventAnnotation, ReleaseEntry } from '../types/schema'
import {
  computeDailyDeltas,
  githubStarAccessor,
  marketplaceInstallAccessor,
  openVsxDownloadAccessor,
} from './dailyInstalls'
import {
  formatDayLabel,
  formatMonthLabel,
  isoDate,
  isoWeekKey,
  isoWeekStartMs,
  monthKey,
  monthStartDate,
  parseIsoDate,
} from '../utils/dateBuckets'

/**
 * Growth funnel decomposition (P0 §5.5).
 *
 * Marketplace installs and Open VSX downloads are **additive channels**: they
 * are summed into the stacked bars. GitHub stars and releases are **signals**:
 * they are overlaid to explain the channels, never added to them — installs
 * caused by a release are already part of the Marketplace numbers.
 *
 * Every bucket is derived from the same daily-delta series the cohort heatmap
 * uses, so a collector gap is spread across the days it covers instead of
 * showing up as one artificial jump.
 */

export type GrowthFunnelGranularity = 'week' | 'month'

export const GROWTH_FUNNEL_GRANULARITIES: readonly GrowthFunnelGranularity[] = [
  'week',
  'month',
]

/**
 * Channel metadata — the single source of truth for the funnel's labels and
 * for the "additive vs signal" copy. Components must not hardcode this.
 */
export const GROWTH_FUNNEL_SERIES = Object.freeze({
  marketplace: { label: 'Marketplace installs', additive: true },
  openVsx: { label: 'Open VSX downloads', additive: true },
  stars: { label: 'GitHub stars', additive: false },
  releases: { label: 'Releases', additive: false },
})

/** One week or month of the decomposition. */
export interface GrowthFunnelBucket {
  /** Stable key: `YYYY-Www` (week) or `YYYY-MM` (month). */
  key: string
  /** Short axis label, e.g. `Jun 1` or `Jun 2026`. */
  label: string
  /** First UTC day of the bucket, `YYYY-MM-DD`. */
  startDate: string
  /** Marketplace installs gained in the bucket (additive). */
  marketplace: number
  /** Open VSX downloads gained in the bucket (additive; `0` when absent). */
  openVsx: number
  /** `marketplace + openVsx` — the only additive total. */
  total: number
  /** GitHub stars gained in the bucket; `null` when there is no GitHub data. */
  starDelta: number | null
  /** Releases published in the bucket (signal, not additive). */
  releases: number
  /** Events annotated in the bucket (signal, not additive). */
  events: number
}

/** Result of `computeGrowthFunnel`. */
export interface GrowthFunnelResult {
  granularity: GrowthFunnelGranularity
  /** Buckets sorted by start date ascending. */
  buckets: GrowthFunnelBucket[]
  /** True when the extension has at least two Open VSX samples. */
  hasOpenVsx: boolean
  /** True when the extension has at least two GitHub samples. */
  hasGithub: boolean
}

export interface GrowthFunnelInput {
  data: readonly DataPoint[]
  releases?: readonly ReleaseEntry[]
  events?: readonly EventAnnotation[]
  /** Bucket size; defaults to `week`. */
  granularity?: GrowthFunnelGranularity
}

interface BucketDescriptor {
  key: string
  label: string
  startDate: string
}

/** Maps a UTC day onto its week/month bucket. */
function bucketDescriptor(
  date: string,
  granularity: GrowthFunnelGranularity
): BucketDescriptor {
  const ms = parseIsoDate(date)
  if (!Number.isFinite(ms)) {
    return { key: date, label: date, startDate: date }
  }

  if (granularity === 'month') {
    const key = monthKey(ms)
    return { key, label: formatMonthLabel(key), startDate: monthStartDate(key) }
  }

  const monday = isoWeekStartMs(ms)
  const startDate = isoDate(monday)
  return {
    key: isoWeekKey(ms),
    label: formatDayLabel(startDate),
    startDate,
  }
}

/** Epoch ms of a release/event timestamp, or `NaN`. */
function parseTimestamp(ts: string): number {
  return Date.parse(ts)
}

/**
 * Builds the additive channel totals plus their signal overlays.
 *
 * @param input - Time series plus optional releases/events and granularity.
 */
export function computeGrowthFunnel(input: GrowthFunnelInput): GrowthFunnelResult {
  const { data } = input
  const releases = input.releases ?? []
  const events = input.events ?? []
  const granularity = input.granularity ?? 'week'

  const marketplaceDeltas = computeDailyDeltas(data, marketplaceInstallAccessor)
  const openVsxDeltas = computeDailyDeltas(data, openVsxDownloadAccessor)
  const starDeltas = computeDailyDeltas(data, githubStarAccessor)

  const hasOpenVsx = openVsxDeltas.length > 0
  const hasGithub = starDeltas.length > 0

  const buckets = new Map<string, GrowthFunnelBucket>()

  const ensureBucket = (date: string): GrowthFunnelBucket => {
    const descriptor = bucketDescriptor(date, granularity)
    const existing = buckets.get(descriptor.key)
    if (existing) return existing
    const bucket: GrowthFunnelBucket = {
      ...descriptor,
      marketplace: 0,
      openVsx: 0,
      total: 0,
      starDelta: hasGithub ? 0 : null,
      releases: 0,
      events: 0,
    }
    buckets.set(descriptor.key, bucket)
    return bucket
  }

  // Additive channels: every day belongs to exactly one bucket.
  for (const delta of marketplaceDeltas) {
    const bucket = ensureBucket(delta.date)
    bucket.marketplace += delta.value
    bucket.total += delta.value
  }
  for (const delta of openVsxDeltas) {
    const bucket = ensureBucket(delta.date)
    bucket.openVsx += delta.value
    bucket.total += delta.value
  }

  // Signals: only decorate buckets that channel data already created.
  if (hasGithub) {
    for (const delta of starDeltas) {
      const bucket = buckets.get(bucketDescriptor(delta.date, granularity).key)
      if (!bucket) continue
      bucket.starDelta = (bucket.starDelta ?? 0) + delta.value
    }
  }

  for (const release of releases) {
    const ms = parseTimestamp(release.publishedAt)
    if (!Number.isFinite(ms)) continue
    const bucket = buckets.get(bucketDescriptor(isoDate(ms), granularity).key)
    if (bucket) bucket.releases += 1
  }

  for (const event of events) {
    const ms = parseTimestamp(event.ts)
    if (!Number.isFinite(ms)) continue
    const bucket = buckets.get(bucketDescriptor(isoDate(ms), granularity).key)
    if (bucket) bucket.events += 1
  }

  return {
    granularity,
    buckets: Array.from(buckets.values()).sort((a, b) =>
      a.startDate.localeCompare(b.startDate)
    ),
    hasOpenVsx,
    hasGithub,
  }
}


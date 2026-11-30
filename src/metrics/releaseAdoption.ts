import type { DataPoint, ReleaseEntry } from '../types/schema'
import { MS_PER_DAY, installSeries, type SeriesPoint } from './stats'

/**
 * Release adoption curves (P4-03).
 *
 * One curve per release: cumulative Marketplace installs gained since the
 * release, sampled once per day, normalised to a fixed horizon. The baseline is
 * the release's own `installsAtRelease` snapshot when that is a positive count;
 * otherwise it is interpolated from the two collected samples that bracket the
 * publish date, so a release detected between two runs still starts at a real
 * number instead of a fabricated zero.
 *
 * A curve stops at the next release (that version is no longer the newest) or
 * at the horizon, and it never extrapolates past the last collected sample.
 * Releases with fewer than three days of post-release data are omitted with an
 * explicit reason — a two-point "curve" would be noise presented as a trend.
 */

/** Every threshold used by the adoption model, in one place (P0 §5). */
export const RELEASE_ADOPTION = Object.freeze({
  /** Default longest curve, in days since release. */
  maxDays: 90,
  /** Releases with less follow-up than this are omitted. */
  minFollowUpDays: 3,
})

export type ReleaseAdoptionBaselineSource = 'snapshot' | 'interpolated'

/** One release's adoption curve. */
export interface ReleaseAdoptionCurve {
  version: string
  publishedAt: string
  /** Day offsets since the release, ascending from `0`. */
  days: number[]
  /** Cumulative installs gained at the matching day offset; `gains[0]` is `0`. */
  gains: number[]
  /** Installs at the release instant the curve is relative to. */
  baseline: number
  baselineSource: ReleaseAdoptionBaselineSource
  /** Last day offset the curve covers. */
  followUpDays: number
  /** True when the next release or the collected data ended the curve early. */
  truncated: boolean
}

/** Why a release has no curve. */
export type ReleaseAdoptionOmissionReason =
  | 'insufficient-follow-up'
  | 'no-baseline'
  | 'no-data'

export interface OmittedReleaseAdoption {
  version: string
  publishedAt: string
  reason: ReleaseAdoptionOmissionReason
  /** Days of post-release data that were available (may be `0`). */
  followUpDays: number
}

export interface ReleaseAdoptionResult {
  /** Included curves, ascending by publish date. */
  curves: ReleaseAdoptionCurve[]
  /** Releases left out, with the reason the UI explains. */
  omitted: OmittedReleaseAdoption[]
  /** Horizon applied to every curve. */
  maxDays: number
  /** Minimum follow-up required for a curve. */
  minFollowUpDays: number
}

export interface ReleaseAdoptionInput {
  releases: readonly ReleaseEntry[]
  data: readonly DataPoint[]
  /** Longest curve in days; defaults to `RELEASE_ADOPTION.maxDays`. */
  maxDays?: number
}

/** Index of the last sample at or before `targetMs`; `-1` when none. */
function lastIndexAtOrBefore(series: readonly SeriesPoint[], targetMs: number): number {
  let low = 0
  let high = series.length - 1
  let result = -1

  while (low <= high) {
    const mid = (low + high) >> 1
    if (series[mid].ms <= targetMs) {
      result = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }

  return result
}

/**
 * Marketplace installs at an arbitrary instant, linearly interpolated between
 * the surrounding samples. Returns `null` outside the collected span, so a
 * caller can tell "no data" from "zero installs".
 */
export function interpolateInstalls(
  series: readonly SeriesPoint[],
  targetMs: number
): number | null {
  if (series.length === 0 || !Number.isFinite(targetMs)) return null
  if (targetMs < series[0].ms || targetMs > series[series.length - 1].ms) {
    return null
  }

  const index = lastIndexAtOrBefore(series, targetMs)
  if (index < 0) return null

  const left = series[index]
  if (left.ms === targetMs || index === series.length - 1) return left.value

  const right = series[index + 1]
  const span = right.ms - left.ms
  if (span <= 0) return right.value

  return left.value + ((right.value - left.value) * (targetMs - left.ms)) / span
}

/** Baseline an adoption curve (or drill-down) is measured from. */
export interface ReleaseBaseline {
  value: number
  source: ReleaseAdoptionBaselineSource
}

/**
 * Resolves the install count a release is measured from: the recorded snapshot
 * when it is positive, otherwise the interpolated value at the publish date.
 */
export function resolveReleaseBaseline(
  release: Pick<ReleaseEntry, 'publishedAt' | 'installsAtRelease'>,
  series: readonly SeriesPoint[]
): ReleaseBaseline | null {
  const snapshot = release.installsAtRelease
  if (typeof snapshot === 'number' && Number.isFinite(snapshot) && snapshot > 0) {
    return { value: snapshot, source: 'snapshot' }
  }

  const ms = Date.parse(release.publishedAt)
  if (!Number.isFinite(ms)) return null

  const interpolated = interpolateInstalls(series, ms)
  if (interpolated === null) return null

  return { value: interpolated, source: 'interpolated' }
}

/**
 * Builds adoption curves for every release that has enough follow-up data.
 *
 * @param input - Releases plus the Marketplace time series they are measured on.
 */
export function computeReleaseAdoptionCurves(
  input: ReleaseAdoptionInput
): ReleaseAdoptionResult {
  const maxDays = Math.max(0, Math.floor(input.maxDays ?? RELEASE_ADOPTION.maxDays))
  const minFollowUpDays = RELEASE_ADOPTION.minFollowUpDays
  const series = installSeries(input.data)
  const lastSampleMs = series.length > 0 ? series[series.length - 1].ms : Number.NaN

  const dated = input.releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const curves: ReleaseAdoptionCurve[] = []
  const omitted: OmittedReleaseAdoption[] = []

  dated.forEach((entry, index) => {
    const next = dated[index + 1]
    const baseline = resolveReleaseBaseline(entry.release, series)

    if (!baseline) {
      omitted.push({
        version: entry.release.version,
        publishedAt: entry.release.publishedAt,
        reason: 'no-baseline',
        followUpDays: 0,
      })
      return
    }

    const dataLimitedDays = Number.isFinite(lastSampleMs)
      ? Math.floor((lastSampleMs - entry.ms) / MS_PER_DAY)
      : -1

    if (dataLimitedDays < 0) {
      omitted.push({
        version: entry.release.version,
        publishedAt: entry.release.publishedAt,
        reason: 'no-data',
        followUpDays: 0,
      })
      return
    }

    const nextReleaseLimitedDays = next
      ? Math.max(0, Math.floor((next.ms - entry.ms) / MS_PER_DAY))
      : maxDays
    const lastOffset = Math.min(maxDays, nextReleaseLimitedDays, dataLimitedDays)

    if (lastOffset < minFollowUpDays) {
      omitted.push({
        version: entry.release.version,
        publishedAt: entry.release.publishedAt,
        reason: 'insufficient-follow-up',
        followUpDays: Math.max(0, lastOffset),
      })
      return
    }

    const days: number[] = []
    const gains: number[] = []

    for (let offset = 0; offset <= lastOffset; offset++) {
      const installs = interpolateInstalls(series, entry.ms + offset * MS_PER_DAY)
      if (installs === null) break
      days.push(offset)
      gains.push(installs - baseline.value)
    }

    if (days.length === 0) {
      omitted.push({
        version: entry.release.version,
        publishedAt: entry.release.publishedAt,
        reason: 'no-data',
        followUpDays: 0,
      })
      return
    }

    curves.push({
      version: entry.release.version,
      publishedAt: entry.release.publishedAt,
      days,
      gains,
      baseline: baseline.value,
      baselineSource: baseline.source,
      followUpDays: days[days.length - 1],
      truncated: days[days.length - 1] < maxDays,
    })
  })

  return { curves, omitted, maxDays, minFollowUpDays }
}


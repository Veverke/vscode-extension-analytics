import type { ReleaseEntry } from '../types/schema'

const MS_PER_DAY = 1000 * 60 * 60 * 24

/**
 * Minimal release shape needed to measure cadence. Any `ReleaseEntry` (and any
 * `ReleaseImpact`, which carries the same two fields) satisfies it, so callers
 * can pass whatever release-derived list they already have.
 */
export type DatedRelease = Pick<ReleaseEntry, 'version' | 'publishedAt'>

/** One interval between two consecutively published releases. */
export interface ReleaseGap {
  /** Version published first. */
  fromVersion: string
  fromPublishedAt: string
  /** Version published next. */
  toVersion: string
  toPublishedAt: string
  /** Whole days between the two publish dates (UTC, rounded). */
  days: number
}

export interface ReleaseCadence {
  /** Number of releases with a parsable publish date. */
  releaseCount: number
  /** Intervals between consecutive releases, ascending by publish date. */
  gaps: ReleaseGap[]
  /**
   * Mean days between consecutive releases:
   * `(newestPublishedAt - oldestPublishedAt) / (releaseCount - 1)`.
   * Null when fewer than two dated releases exist.
   */
  averageDaysBetweenReleases: number | null
  /**
   * Largest interval between two consecutive releases. Ties resolve to the
   * earliest such interval. Null when fewer than two dated releases exist.
   */
  longestHiatus: ReleaseGap | null
}

/**
 * Measures how often releases ship.
 *
 * Only **completed** intervals — between two releases that both exist — are
 * counted. The open-ended time since the newest release is deliberately
 * excluded: a project that has not shipped for months must not look like it
 * averaged a multi-month cadence, and it must not steal the "longest hiatus"
 * record from a real gap between two shipped versions.
 *
 * Releases with an unparsable `publishedAt` are ignored rather than treated as
 * epoch dates. Input order does not matter; the list is sorted ascending first.
 *
 * @param releases - Release history (`releases.json`) in any order.
 */
export function computeReleaseCadence(
  releases: readonly DatedRelease[]
): ReleaseCadence {
  const dated = releases
    .map((release) => ({ release, ms: new Date(release.publishedAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const gaps: ReleaseGap[] = []
  for (let i = 1; i < dated.length; i++) {
    const previous = dated[i - 1]
    const current = dated[i]
    gaps.push({
      fromVersion: previous.release.version,
      fromPublishedAt: previous.release.publishedAt,
      toVersion: current.release.version,
      toPublishedAt: current.release.publishedAt,
      days: Math.round((current.ms - previous.ms) / MS_PER_DAY),
    })
  }

  // Averaged from the raw span (not from the rounded `gaps`) so that many short
  // intervals do not accumulate rounding error.
  const averageDaysBetweenReleases =
    gaps.length > 0
      ? (dated[dated.length - 1].ms - dated[0].ms) / MS_PER_DAY / gaps.length
      : null

  let longestHiatus: ReleaseGap | null = null
  for (const gap of gaps) {
    if (longestHiatus === null || gap.days > longestHiatus.days) {
      longestHiatus = gap
    }
  }

  return {
    releaseCount: dated.length,
    gaps,
    averageDaysBetweenReleases,
    longestHiatus,
  }
}

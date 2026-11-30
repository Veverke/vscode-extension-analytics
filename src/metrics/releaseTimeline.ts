import type { ReleaseEntry } from '../types/schema'
import type { ReleaseImpact } from './releaseCorrelation'
import { MS_PER_DAY } from './stats'

/**
 * Release timeline (P4-01).
 *
 * Every release owns exactly one **active window**: the span in which it was
 * the newest published version. A window starts at the release's own publish
 * date and ends at the next release's publish date — or, for the newest
 * release, at the latest collected data point (`asOf`), never wall-clock time.
 *
 * Because the windows are contiguous and non-overlapping, the timeline can
 * answer "which version was active on this date?" for any date in the
 * collected history, and no install gain is ever attributed to two releases.
 *
 * The install/daily numbers are taken from `computeReleaseImpact` instead of
 * being recomputed here, so the timeline and the version table can never
 * disagree about a release's gain.
 */

/** One release's active window. */
export interface ReleaseTimelineWindow {
  version: string
  /** ISO publish date (window start). */
  publishedAt: string
  /** ISO window end: the next release's publish date, or `asOf`. */
  windowEndAt: string
  /** Whole days the version was the newest release (at least 1). */
  durationDays: number
  /** True for the newest release, whose window is still open at `asOf`. */
  active: boolean
  /** Installs gained while this version was the newest release. */
  installsGained: number
  /** `installsGained / durationDays`. */
  installsPerDay: number
}

export interface ReleaseTimelineInput {
  releases: readonly ReleaseEntry[]
  /** Impacts for the same releases, as returned by `computeReleaseImpact`. */
  impacts: readonly ReleaseImpact[]
  /** Latest collected data point — the end of the newest release's window. */
  asOfMs: number
}

/**
 * Builds one active window per dated release, ascending by publish date.
 *
 * Releases with an unparsable `publishedAt` are ignored rather than treated as
 * epoch releases. A release without a matching impact row is skipped: the
 * timeline never fabricates a gain it cannot show in the table.
 */
export function computeReleaseTimeline({
  releases,
  impacts,
  asOfMs,
}: ReleaseTimelineInput): ReleaseTimelineWindow[] {
  const dated = releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  if (dated.length === 0) return []

  const impactsByVersion = new Map(
    impacts.map((impact) => [impact.version, impact])
  )

  const windows: ReleaseTimelineWindow[] = []

  dated.forEach((entry, index) => {
    const impact = impactsByVersion.get(entry.release.version)
    if (!impact) return

    const next = dated[index + 1]
    const rawEndMs = next ? next.ms : asOfMs
    // A sample collected before the newest release shipped still yields a
    // one-day window instead of a zero/negative duration.
    const endMs = Number.isFinite(rawEndMs) ? Math.max(rawEndMs, entry.ms) : entry.ms
    const durationDays = Math.max(1, Math.round((endMs - entry.ms) / MS_PER_DAY))

    windows.push({
      version: entry.release.version,
      publishedAt: entry.release.publishedAt,
      windowEndAt: next
        ? next.release.publishedAt
        : new Date(endMs).toISOString(),
      durationDays,
      active: !next,
      installsGained: impact.installsGained,
      installsPerDay: impact.installsGained / durationDays,
    })
  })

  return windows
}

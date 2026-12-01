import type { DataPoint, EventAnnotation, ReleaseEntry } from '../types/schema'
import type { ReleaseImpact } from './releaseCorrelation'
import {
  interpolateInstalls,
  resolveReleaseBaseline,
} from './releaseAdoption'
import { MS_PER_DAY, installSeries } from './stats'
import {
  buildGithubCompareUrl,
  previousVersionMap,
} from '../utils/releaseLinks'

/**
 * Per-release drill-down (P4-05).
 *
 * Answers "what happened after this release?" for one version: how much it
 * gained in its first 7/14/30 days, which events were published around it, and
 * where to read the diff.
 *
 * Day-horizon gains are cumulative installs since the publish date, not
 * window-scoped: they answer "how many installs did this version attract in its
 * first week?", which stays meaningful after a newer release ships. A horizon
 * that the collected data does not cover is `null` — never extrapolated.
 */

/** Drill-down configuration, in one place. */
export const RELEASE_DRILLDOWN = Object.freeze({
  /** Day horizons reported per release. */
  horizons: [7, 14, 30] as readonly number[],
  /** Events within ± this many days of the publish date are listed. */
  eventWindowDays: 7,
})

/** Installs gained within a fixed number of days after the release. */
export interface ReleaseHorizonGain {
  days: number
  /** `null` when the collected data does not cover the horizon. */
  installsGained: number | null
}

/** An event published close to the release date. */
export interface NearbyReleaseEvent {
  ts: string
  label: string
  type: EventAnnotation['type']
  url?: string
  /** Whole days from the release date; negative means before it. */
  daysFromRelease: number
}

export interface ReleaseDrilldown {
  version: string
  publishedAt: string
  /** ISO end of this version's active window (next release, or the latest sample). */
  windowEndAt: string
  /** Days this version was the newest release (from `computeReleaseImpact`). */
  daysElapsed: number
  installsGained: number
  installsPerDay: number
  /** Installs at the release instant; `null` when no baseline could be resolved. */
  baseline: number | null
  /** First 7/14/30 days of installs. */
  horizonGains: ReleaseHorizonGain[]
  /** Events within `eventWindowDays` of the publish date, ascending by time. */
  nearbyEvents: NearbyReleaseEvent[]
  /** GitHub compare/release link; `null` when the extension has no repository. */
  githubUrl: string | null
}

export interface ReleaseDrilldownInput {
  releases: readonly ReleaseEntry[]
  /** Impacts for the same releases (`computeReleaseImpact`). */
  impacts: readonly ReleaseImpact[]
  data: readonly DataPoint[]
  events?: readonly EventAnnotation[]
  githubRepo?: string
  /** Latest collected sample; ends the newest release's window. */
  asOfMs?: number
  /** Overrides `RELEASE_DRILLDOWN.eventWindowDays`. */
  eventWindowDays?: number
}

/** Events within `windowDays` of `releaseMs`, ascending by timestamp. */
function nearbyEvents(
  events: readonly EventAnnotation[],
  releaseMs: number,
  windowDays: number
): NearbyReleaseEvent[] {
  const windowMs = windowDays * MS_PER_DAY

  return events
    .map((event) => ({ event, ms: Date.parse(event.ts) }))
    .filter((entry) => Number.isFinite(entry.ms) && Math.abs(entry.ms - releaseMs) <= windowMs)
    .sort((a, b) => a.ms - b.ms)
    .map(({ event, ms }) => ({
      ts: event.ts,
      label: event.label,
      type: event.type,
      ...(event.url ? { url: event.url } : {}),
      daysFromRelease: Math.round((ms - releaseMs) / MS_PER_DAY),
    }))
}

/**
 * Builds one drill-down per release, newest first.
 *
 * Releases without a parsable date or without an impact row are skipped: the
 * panel must never offer a version it cannot describe.
 */
export function computeReleaseDrilldowns(
  input: ReleaseDrilldownInput
): ReleaseDrilldown[] {
  const series = installSeries(input.data)
  const lastSampleMs = series.length > 0 ? series[series.length - 1].ms : Number.NaN
  const asOfMs = Number.isFinite(input.asOfMs)
    ? (input.asOfMs as number)
    : lastSampleMs
  const eventWindowDays = Math.max(
    0,
    input.eventWindowDays ?? RELEASE_DRILLDOWN.eventWindowDays
  )
  const events = input.events ?? []

  const dated = input.releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const impactsByVersion = new Map(
    input.impacts.map((impact) => [impact.version, impact])
  )
  const previousVersions = previousVersionMap(dated.map((entry) => entry.release))

  const drilldowns: ReleaseDrilldown[] = []

  dated.forEach((entry, index) => {
    const impact = impactsByVersion.get(entry.release.version)
    if (!impact) return

    const next = dated[index + 1]
    const windowEndMs = next
      ? next.ms
      : Number.isFinite(asOfMs)
        ? Math.max(asOfMs, entry.ms)
        : entry.ms

    const baseline = resolveReleaseBaseline(entry.release, series)

    const horizonGains: ReleaseHorizonGain[] = RELEASE_DRILLDOWN.horizons.map(
      (days) => {
        if (!baseline) return { days, installsGained: null }
        const installs = interpolateInstalls(series, entry.ms + days * MS_PER_DAY)
        return {
          days,
          installsGained: installs === null ? null : installs - baseline.value,
        }
      }
    )

    drilldowns.push({
      version: entry.release.version,
      publishedAt: entry.release.publishedAt,
      windowEndAt: new Date(windowEndMs).toISOString(),
      daysElapsed: impact.daysElapsed,
      installsGained: impact.installsGained,
      installsPerDay: impact.installsPerDay,
      baseline: baseline?.value ?? null,
      horizonGains,
      nearbyEvents: nearbyEvents(events, entry.ms, eventWindowDays),
      githubUrl: input.githubRepo
        ? buildGithubCompareUrl(
            input.githubRepo,
            previousVersions.get(entry.release.version),
            entry.release.version
          )
        : null,
    })
  })

  return drilldowns.sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  )
}

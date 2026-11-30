import type { Kpi } from '../../types/analytics'
import type { ReleaseImpact } from '../../metrics/releaseCorrelation'
import type { ReleaseCadence } from '../../metrics/releaseCadence'
import type { ReleaseFrequency } from '../../metrics/releaseFrequency'

/**
 * Pure builder for the Releases workspace KPI strip (P4).
 *
 * Answers "which releases created growth?" with five numbers: how many
 * releases exist, how many fall in the selected range, how often they ship,
 * which one gained the most installs, and how fast the newest one is moving.
 * Cards whose window does not exist are omitted — never filled with a
 * fabricated zero.
 */

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

const RATE_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export interface ReleaseKpiInput {
  /** Impacts from `computeReleaseImpact` (any order). */
  impacts: readonly ReleaseImpact[]
  /** Frequency window for the selected `?range=`. */
  frequency: Pick<ReleaseFrequency, 'totalReleases'>
  /** Cadence measured on the same release list. */
  cadence: Pick<ReleaseCadence, 'averageDaysBetweenReleases'>
}

/** Impact with the largest install gain (ties resolve to the earlier release). */
function bestImpact(impacts: readonly ReleaseImpact[]): ReleaseImpact {
  return impacts.reduce((best, candidate) => {
    if (candidate.installsGained > best.installsGained) return candidate
    if (
      candidate.installsGained === best.installsGained &&
      candidate.publishedAt < best.publishedAt
    ) {
      return candidate
    }
    return best
  })
}

/** The most recently published release. */
function newestImpact(impacts: readonly ReleaseImpact[]): ReleaseImpact {
  return impacts.reduce((newest, candidate) =>
    candidate.publishedAt > newest.publishedAt ? candidate : newest
  )
}

/** Builds the Releases KPI strip (at most five cards). */
export function buildReleaseKpis({
  impacts,
  frequency,
  cadence,
}: ReleaseKpiInput): Kpi[] {
  if (impacts.length === 0) return []

  const best = bestImpact(impacts)
  const newest = newestImpact(impacts)

  const kpis: Kpi[] = [
    {
      id: 'totalReleases',
      label: 'Releases',
      value: NUMBER_FORMAT.format(impacts.length),
      delta: 'in the release history',
      deltaTone: 'neutral',
      tooltip: 'Number of releases recorded in the collected release history.',
      measure: 'releaseCount',
    },
    {
      id: 'releasesInRange',
      label: 'In selected range',
      value: NUMBER_FORMAT.format(frequency.totalReleases),
      delta: 'published in this range',
      deltaTone: 'neutral',
      tooltip:
        'Releases published inside the selected range, measured back from the latest collected point.',
      measure: 'releasesInRange',
    },
  ]

  const average = cadence.averageDaysBetweenReleases
  if (average !== null) {
    kpis.push({
      id: 'releaseInterval',
      label: 'Avg. interval',
      value: `${RATE_FORMAT.format(average)} days`,
      delta: 'between consecutive releases',
      deltaTone: 'neutral',
      tooltip:
        'Mean days between consecutive releases: (newest publish date − oldest publish date) / completed intervals.',
      measure: 'releaseInterval',
    })
  }

  kpis.push({
    id: 'bestRelease',
    label: 'Best release',
    value: best.version,
    delta: `${best.installsGained >= 0 ? '+' : ''}${NUMBER_FORMAT.format(
      best.installsGained
    )} installs`,
    deltaTone:
      best.installsGained > 0
        ? 'positive'
        : best.installsGained < 0
          ? 'negative'
          : 'neutral',
    tooltip:
      'Release that gained the most installs while it was the newest published version.',
    measure: 'releaseInstallsGained',
  })

  kpis.push({
    id: 'newestRelease',
    label: 'Newest release',
    value: `${RATE_FORMAT.format(newest.installsPerDay)} installs/day`,
    delta: `${newest.daysElapsed} ${newest.daysElapsed === 1 ? 'day' : 'days'} active`,
    deltaTone: 'neutral',
    tooltip:
      'Installs per day for the newest release, measured to the latest collected data point (not wall-clock time).',
    measure: 'releaseInstallsPerDay',
  })

  return kpis.slice(0, 6)
}

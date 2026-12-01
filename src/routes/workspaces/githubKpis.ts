import type { Kpi } from '../../types/analytics'
import type { DataPoint } from '../../types/schema'
import type { CorrelationResult, CorrelationStrength } from '../../metrics/correlation'
import { changeBetween, starSeries } from '../../metrics/stats'

/**
 * Pure builder for the GitHub workspace KPI strip (P6-05).
 *
 * Answers "is community activity generating installs?" with what the repository
 * shows today, what it gained inside the selected range, and how tightly stars
 * move with installs. There is exactly one GitHub snapshot behind all of them,
 * so nothing here fetches or recomputes a metric module.
 *
 * A card whose input is missing says so (`n/a` / "not reported yet") instead of
 * disappearing, because the absence itself is information: it tells the reader
 * the snapshot predates the field or GitHub has not finished its statistics.
 */

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

const STRENGTH_LABELS: Record<CorrelationStrength, string> = {
  strong: 'strong',
  moderate: 'moderate',
  weak: 'weak',
  negligible: 'negligible',
  unknown: 'not enough evidence',
}

/** Signs a delta, e.g. `+12`. */
function signed(value: number): string {
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : ''}${NUMBER.format(rounded)}`
}

export interface GithubKpiInput {
  /** Range-filtered series the KPIs describe (ascending). */
  data: readonly DataPoint[]
  /** Pearson result over paired weekly star and install gains. */
  correlation: CorrelationResult
}

/** Builds the GitHub KPI strip (at most six cards). */
export function buildGithubKpis({ data, correlation }: GithubKpiInput): Kpi[] {
  if (data.length === 0) return []

  const latest = data[data.length - 1]
  const github = latest.github
  // No GitHub channel at all: no strip, the workspace shows its empty state.
  if (!github) return []

  const first = data[0]
  const firstMs = Date.parse(first.ts)
  const lastMs = Date.parse(latest.ts)
  const starsAdded =
    Number.isFinite(firstMs) && Number.isFinite(lastMs)
      ? changeBetween(starSeries(data), firstMs, lastMs)
      : null

  const contributors =
    typeof github.contributors === 'number' ? NUMBER.format(github.contributors) : null

  const breakdown = github.contributionsBreakdown
  const kpis: Kpi[] = [
    {
      id: 'githubStars',
      label: 'Stars',
      value: NUMBER.format(github.stars),
      delta: starsAdded === null ? 'latest collected sample' : `${signed(starsAdded)} in range`,
      deltaTone: starsAdded !== null && starsAdded > 0 ? 'positive' : 'neutral',
      tooltip: 'Stars on the linked repository at the latest collected sample.',
      measure: 'githubStars',
    },
    {
      id: 'githubForks',
      label: 'Forks',
      value: NUMBER.format(github.forks),
      delta: 'latest collected sample',
      deltaTone: 'neutral',
      tooltip: 'Forks of the linked repository at the latest collected sample.',
      measure: 'githubForks',
    },
    {
      id: 'githubContributors',
      label: 'Contributors',
      value: contributors ?? 'n/a',
      delta: contributors === null ? 'not reported by GitHub yet' : 'committers, owner included',
      deltaTone: 'neutral',
      tooltip:
        'Distinct people who committed to the repository. Missing for older snapshots and while GitHub computes its statistics.',
      measure: 'githubContributors',
    },
    {
      id: 'githubContributions',
      label: 'Contributions (non-owner)',
      value: NUMBER.format(github.contributions),
      delta: breakdown
        ? `${NUMBER.format(breakdown.commits)} commits · ${NUMBER.format(breakdown.issues)} issues · ${NUMBER.format(breakdown.prs)} PRs`
        : 'breakdown not collected',
      deltaTone: 'neutral',
      tooltip:
        'Owner activity is excluded on purpose: the number should measure community engagement, not your own commits.',
      measure: 'githubContributions',
    },
  ]

  if (starsAdded !== null) {
    kpis.push({
      id: 'githubStarsAdded',
      label: 'Stars added',
      value: signed(starsAdded),
      delta: 'inside the selected range',
      deltaTone: starsAdded > 0 ? 'positive' : 'neutral',
      tooltip:
        'Stars gained inside the selected range, measured between collected snapshots rather than from wall-clock time.',
      measure: 'githubStarsAdded',
    })
  }

  kpis.push({
    id: 'githubCorrelation',
    label: 'Stars ↔ installs',
    value: correlation.r === null ? 'n/a' : correlation.r.toFixed(2),
    delta:
      correlation.r === null
        ? `needs ${correlation.n === 0 ? 'weekly' : `${correlation.n} more`} buckets`
        : `${STRENGTH_LABELS[correlation.strength]} · n = ${correlation.n}`,
    deltaTone: 'neutral',
    tooltip:
      'Pearson correlation of weekly star gains and weekly install gains. Always read it with its sample size; it says nothing about causation.',
    measure: 'githubCorrelation',
  })

  return kpis.slice(0, 6)
}

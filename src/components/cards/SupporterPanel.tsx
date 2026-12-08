import type { GitHubContributor } from '../../types/schema'
import { buildSupporterStats, type DistributionStats } from '../../metrics/contributors'
import DistributionPanel from './DistributionPanel'

interface Props {
  /** Every person from `contributors.json`; contributors are filtered out here. */
  contributors: readonly GitHubContributor[]
  /** Repository full name, named in the note. */
  githubRepo?: string
  /** Snapshot capture time (ISO 8601), shown in the caption. */
  generatedAt?: string | null
  /** Stars GitHub reports for the repository; enables the attribution sentence. */
  repoStars?: number | null
  /** Forks GitHub reports for the repository; enables the attribution sentence. */
  repoForks?: number | null
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Sum of one kind across a distribution. */
function countOf(stats: DistributionStats, kind: 'stars' | 'forks'): number {
  return stats.byType.find((rollup) => rollup.kind === kind)?.count ?? 0
}

/**
 * Explains the gap between the repository's own star/fork counters and the
 * accounts listed here — those belong to the owner, to accounts GitHub no longer
 * returns, or to a read that was cut short (the collector never invents a row).
 */
function describeAttribution(
  stats: DistributionStats,
  repoStars: number | null | undefined,
  repoForks: number | null | undefined
): string {
  const unattributed: string[] = []
  const stars = countOf(stats, 'stars')
  const forks = countOf(stats, 'forks')
  if (typeof repoStars === 'number' && repoStars > stars) {
    unattributed.push(`${NUMBER.format(repoStars - stars)} stars`)
  }
  if (typeof repoForks === 'number' && repoForks > forks) {
    unattributed.push(`${NUMBER.format(repoForks - forks)} forks`)
  }
  if (unattributed.length === 0) return ''
  return (
    ` GitHub reports ${NUMBER.format(repoStars ?? 0)} stars and ${NUMBER.format(repoForks ?? 0)}` +
    ` forks in total, so ${unattributed.join(' and ')} are not attributed to a listed account.`
  )
}

/**
 * Passive support, distributed per person (P6, GitHub workspace).
 *
 * These people did not contribute code: they starred or forked the repository.
 * That is a real signal about reach, but it is not work, so it never shares a
 * total with {@link ContributorPanel} — a project with 200 stars and one commit
 * must not look like a project with 200 contributions.
 */
export default function SupporterPanel({
  contributors,
  githubRepo,
  generatedAt,
  repoStars,
  repoForks,
}: Props) {
  const stats = buildSupporterStats(contributors)

  return (
    <DistributionPanel
      stats={stats}
      measure="githubSupporterDistribution"
      generatedAt={generatedAt}
      totalLabel="Stars & forks"
      totalUnit={{ one: 'star or fork', many: 'stars or forks' }}
      personHeader="Supporter"
      typeListLabel="Support by type"
      countryListLabel="Support by country"
      caption="How passive support — stars and forks — distributes per account, all time"
      emptyMessage="No stars or forks attributed to an account yet — the collector reads the stargazer and fork lists on its next run."
      note={
        ' A star is counted once per account and a fork once per copy, read from the' +
        ' stargazer and fork lists; the repository owner is excluded.' +
        describeAttribution(stats, repoStars, repoForks) +
        (githubRepo ? ` Counts describe ${githubRepo}, all time.` : '')
      }
    />
  )
}

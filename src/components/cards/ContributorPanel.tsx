import type { GitHubContributor } from '../../types/schema'
import { buildContributorStats } from '../../metrics/contributors'
import DistributionPanel from './DistributionPanel'

interface Props {
  /** Every person from `contributors.json`; supporters are filtered out here. */
  contributors: readonly GitHubContributor[]
  /** Repository full name, named in the note. */
  githubRepo?: string
  /** Snapshot capture time (ISO 8601), shown in the caption. */
  generatedAt?: string | null
}

/**
 * Active engagement, distributed per person (P6, GitHub workspace).
 *
 * "Contributor" means someone who did something: committed, filed an issue,
 * opened a pull request, or reviewed one. Stars and forks are deliberately *not*
 * here — a star is a click, not work, and counting it next to a commit would let
 * a passive signal outrank an active one. The passive side lives in
 * {@link SupporterPanel}, with its own total and its own shares.
 *
 * The numbers are the collector's all-time counts, so the panel never claims a
 * time window it cannot measure.
 */
export default function ContributorPanel({
  contributors,
  githubRepo,
  generatedAt,
}: Props) {
  return (
    <DistributionPanel
      stats={buildContributorStats(contributors)}
      measure="githubContributorDistribution"
      generatedAt={generatedAt}
      totalLabel="Contributions"
      totalUnit={{ one: 'contribution', many: 'contributions' }}
      personHeader="Contributor"
      typeListLabel="Contributions by type"
      countryListLabel="Contributions by country"
      caption="How active contributions — commits, issues, pull requests, and reviews — distribute per contributor, all time"
      emptyMessage="No outside contributions recorded yet — the collector will add a row for each contributor on its next run."
      note={
        ' Active engagement only: a star or a fork is a passive signal and is listed in the' +
        ' supporters panel instead.' +
        (githubRepo ? ` Counts describe ${githubRepo}, all time.` : '')
      }
    />
  )
}

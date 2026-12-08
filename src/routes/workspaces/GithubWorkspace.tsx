import { useMemo } from 'react'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import { useFilteredData } from '../../hooks/useFilteredData'
import ContributionBurstChart from '../../components/charts/ContributionBurstChart'
import GitHubChart from '../../components/charts/GitHubChart'
import StarsVsInstallsScatter from '../../components/charts/StarsVsInstallsScatter'
import ContributionBreakdown from '../../components/cards/ContributionBreakdown'
import ContributorPanel from '../../components/cards/ContributorPanel'
import SupporterPanel from '../../components/cards/SupporterPanel'
import CorrelationCard from '../../components/cards/CorrelationCard'
import GithubRepoHealthCard from '../../components/cards/GithubRepoHealthCard'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import EmptyState from '../../components/ui/EmptyState'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import {
  computeCorrelation,
  computeLagCorrelation,
  CORRELATION_THRESHOLDS,
} from '../../metrics/correlation'
import {
  githubCommitAccessor,
  githubContributionAccessor,
  githubStarAccessor,
  marketplaceInstallAccessor,
} from '../../metrics/dailyInstalls'
import {
  alignWeeklySeries,
  buildWeeklyBurst,
  computeWeeklyDeltas,
} from '../../metrics/timeSeries'
import { buildGithubKpis } from './githubKpis'
import {
  buildDataTable,
  formatTableCount,
  githubSeriesTable,
} from '../../utils/chartTables'

/**
 * GitHub workspace — "Is community activity generating installs?" (P0 §5.7, P6).
 *
 * L1: KPI strip (stars, forks, contributors, non-owner contributions, stars
 *     added in range, correlation strength) plus the existing stars/forks/
 *     contributions chart.
 * L2: stars-vs-installs scatter with its regression line, the correlation card
 *     with the star-lead lag sweep, the normalized contribution burst, the
 *     contribution breakdown links, the repository-health summary, and the two
 *     per-person distributions — active contributors and passive supporters,
 *     each with its own by-type and by-country rollups.
 * L3: methodology — correlation is not causation, the p-value approximation is
 *     only shown from 12 buckets, weekly deltas are clamped because cumulative
 *     counters get corrected downward, and the lag sweep stops at 8 weeks.
 *
 * Every weekly bucket is measured from the collected samples inside the selected
 * range, so a paused collector never shifts a week.
 */
export default function GithubWorkspace() {
  const { extension, data, releases, range, currentInstalls, contributors, contributorsLoading } =
    useExtensionWorkspace()
  const filteredData = useFilteredData(data, range)

  const weekly = useMemo(
    () => ({
      // Installs stay as measured: a downward correction is real information,
      // while the cumulative GitHub counters are clamped because GitHub itself
      // can correct them (P0 §5.9).
      installs: computeWeeklyDeltas(filteredData, marketplaceInstallAccessor, {
        clampNegative: false,
      }),
      stars: computeWeeklyDeltas(filteredData, githubStarAccessor),
      commits: computeWeeklyDeltas(filteredData, githubCommitAccessor),
      contributions: computeWeeklyDeltas(filteredData, githubContributionAccessor),
    }),
    [filteredData]
  )

  const aligned = useMemo(() => alignWeeklySeries(weekly.stars, weekly.installs), [weekly])

  const correlation = useMemo(
    () =>
      computeCorrelation(
        aligned.map((week) => week.a),
        aligned.map((week) => week.b)
      ),
    [aligned]
  )

  const lag = useMemo(
    () =>
      computeLagCorrelation({
        installs: aligned.map((week) => week.b),
        stars: aligned.map((week) => week.a),
      }),
    [aligned]
  )

  const burst = useMemo(
    () => buildWeeklyBurst({ channels: weekly, releases }),
    [weekly, releases]
  )

  const kpis = useMemo(
    () => buildGithubKpis({ data: filteredData, correlation }),
    [filteredData, correlation]
  )

  const latestGithub = useMemo(() => {
    for (let index = filteredData.length - 1; index >= 0; index--) {
      if (filteredData[index].github) return filteredData[index].github
    }
    return null
  }, [filteredData])

  // `github` is `null` when the channel is absent and `undefined` on snapshots
  // that predate it, so the presence check must accept only an object.
  const hasGithubData = useMemo(() => data.some((point) => Boolean(point.github)), [data])

  if (!hasGithubData) {
    return (
      <WorkspaceShell>
        <SectionCard
          title="Community signals"
          measure="githubStars"
          description="Stars, forks, and contributions are collected from the repository linked in the registry."
        >
          <EmptyState
            icon="🐙"
            title={
              extension.githubRepo ? 'No GitHub data collected yet' : 'No GitHub repository linked'
            }
            description={
              extension.githubRepo
                ? `The collector records stars, forks, and contributions for ${extension.githubRepo} on its next run. Until then there is nothing to correlate.`
                : 'This extension has no githubRepo in the registry, so the collector cannot read stars or contributions. Add the repository to the registry to unlock this workspace.'
            }
          />
        </SectionCard>
      </WorkspaceShell>
    )
  }

  // Tabular alternatives for every chart in this workspace (P9-05).
  const signalTable = githubSeriesTable(
    filteredData,
    'Stars, forks, and contributions in the selected range'
  )
  const scatterTable = buildDataTable(
    'Stars vs installs by week',
    [
      { key: 'week', label: 'Week' },
      { key: 'stars', label: 'Star gains', align: 'end' },
      { key: 'installs', label: 'Install gains', align: 'end' },
    ],
    aligned.map((week) => [
      week.weekKey,
      formatTableCount(week.a),
      formatTableCount(week.b),
    ])
  )
  const burstTable = buildDataTable(
    'Contribution burst by week',
    [
      { key: 'week', label: 'Week' },
      { key: 'installs', label: 'Installs', align: 'end' },
      { key: 'stars', label: 'Stars', align: 'end' },
      { key: 'commits', label: 'Commits', align: 'end' },
      { key: 'contributions', label: 'Contributions', align: 'end' },
      { key: 'releases', label: 'Releases', align: 'end' },
    ],
    burst.map((row) => [
      row.weekKey,
      formatTableCount(row.installs),
      formatTableCount(row.stars),
      formatTableCount(row.commits),
      formatTableCount(row.contributions),
      formatTableCount(row.releases),
    ])
  )

  // Both per-person panels read the same optional file, so they share one
  // explanation for its absence — "still loading" and "not collected yet" must
  // never be confused with "nobody engaged".
  const contributorsFallback = (
    <p role="status">
      {contributorsLoading
        ? 'Loading the per-person breakdown…'
        : 'Per-person activity is not collected yet — the next collector run records who contributed, who starred or forked the repository, how often, and the location on their GitHub profile.'}
    </p>
  )

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} ariaLabel="GitHub key metrics" />

      <SectionCard
        title="Stars, forks, and contributions"
        measure="githubStars"
        description="Community signals collected alongside installs. Contributions exclude the repository owner, so the line measures outside engagement."
        dataTable={signalTable}
      >
        <GitHubChart data={filteredData} />
      </SectionCard>

      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Stars vs installs"
          measure="githubCorrelation"
          description="Weekly star gains against weekly install gains for the weeks both channels observed. One dot per ISO week."
          dataTable={scatterTable}
        >
          <StarsVsInstallsScatter weeks={aligned} correlation={correlation} />
        </SectionCard>

        <SectionCard
          title="Correlation and star lead"
          measure="githubLagCorrelation"
          description="How tightly the two signals move together, and how many weeks a star spike takes to appear in installs."
        >
          <CorrelationCard correlation={correlation} lag={lag} />
        </SectionCard>
      </div>

      <SectionCard
        title="Contribution burst"
        measure="githubBurst"
        description="Normalized weekly deltas of installs, stars, commits, and total contributions, with releases on their own axis."
        dataTable={burstTable}
      >
        <ContributionBurstChart rows={burst} />
      </SectionCard>

      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Contribution breakdown"
          measure="githubContributions"
          description="Where the outside activity came from. Each count links to the matching list on the repository."
        >
          {latestGithub?.contributionsBreakdown ? (
            <ContributionBreakdown
              breakdown={latestGithub.contributionsBreakdown}
              githubRepo={extension.githubRepo}
            />
          ) : (
            <p role="status">
              This snapshot has no contribution breakdown yet — older snapshots only recorded the
              total.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Repository health"
          measure="githubRepoHealth"
          description="Context, not a score: how much attention the repository attracts relative to its installs, and how many people committed."
        >
          <GithubRepoHealthCard
            githubRepo={extension.githubRepo}
            stars={latestGithub?.stars ?? 0}
            forks={latestGithub?.forks ?? 0}
            contributions={latestGithub?.contributions ?? 0}
            contributors={latestGithub?.contributors ?? null}
            installs={currentInstalls}
          />
        </SectionCard>
      </div>

      <SectionCard
        title="Contributors"
        measure="githubContributorDistribution"
        description="Active engagement: who committed, filed issues, opened pull requests, and reviewed them — per person, per type, and per country. Stars and forks are passive signals and live in the next panel."
      >
        {contributors && contributors.contributors.length > 0 ? (
          <ContributorPanel
            contributors={contributors.contributors}
            githubRepo={contributors.repo || extension.githubRepo}
            generatedAt={contributors.generatedAt}
          />
        ) : (
          contributorsFallback
        )}
      </SectionCard>

      <SectionCard
        title="Supporters"
        measure="githubSupporterDistribution"
        description="Passive support: which accounts starred or forked the repository and where they are from, with the share of the repository's star and fork counts that is attributed to them."
      >
        {contributors && contributors.contributors.length > 0 ? (
          <SupporterPanel
            contributors={contributors.contributors}
            githubRepo={contributors.repo || extension.githubRepo}
            generatedAt={contributors.generatedAt}
            repoStars={latestGithub?.stars ?? null}
            repoForks={latestGithub?.forks ?? null}
          />
        ) : (
          contributorsFallback
        )}
      </SectionCard>

      <CollapsibleSection title="Methodology">
        <div className="github-methodology">
          <h3>How to read these numbers</h3>
          <p>
            <strong>Correlation ≠ causation.</strong> Weekly star gains and weekly install gains are
            correlated on weeks both channels observed. A release, a Marketplace ranking change, or
            a mention somewhere else can move both at once, and none of them is in the model.
          </p>
          <p>
            The coefficient needs at least {CORRELATION_THRESHOLDS.minBuckets} paired weekly
            buckets, the p-value approximation is only shown from{' '}
            {CORRELATION_THRESHOLDS.minPValueBuckets}, and the star-lead sweep stops at{' '}
            {CORRELATION_THRESHOLDS.maxLagWeeks} weeks because a longer lead cannot be told apart
            from ordinary noise at a 6-hour collection cadence.
          </p>
          <p>
            Weekly deltas are the change between the closing samples of two consecutive ISO weeks
            (UTC). The GitHub counters are clamped at zero: stars, forks, and contributions are
            cumulative, and GitHub sometimes corrects them downward. When the collector skipped
            whole weeks, the change is spread across the weeks it spans so one gap cannot look like
            a burst.
          </p>
          <p>
            <strong>Contributions</strong> is a composite of non-owner commits, issues, pull
            requests, and code reviews, which is why the burst overlay plots commit deltas
            separately: a commit spike inside an unchanged total would otherwise stay invisible.
          </p>
          <p>
            <strong>Active and passive engagement stay apart.</strong> The contributors panel
            counts what people did — commits, issues, pull requests, reviews. The supporters
            panel counts what people signalled — a star, a fork — read per account from the
            repository&apos;s stargazer and fork lists. An account stars a repository once and a
            fork counts every copy it made; the owner is excluded from both, exactly as in the
            contributions total. The two panels never share a total or a share, because one
            click must not weigh as much as a day of work.
          </p>
          <p>
            When GitHub reports more stars or forks than the listed accounts add up to, the
            difference belongs to the owner or to accounts GitHub did not return, so the
            supporters panel states it instead of inventing rows.
          </p>
          <p>
            Stars, forks, and contributors describe the repository, not the extension. They are
            never added to install or download totals.
          </p>
        </div>
      </CollapsibleSection>
    </WorkspaceShell>
  )
}


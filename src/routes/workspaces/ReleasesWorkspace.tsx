import { useMemo } from 'react'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import { useFilteredData } from '../../hooks/useFilteredData'
import ReleaseDrilldown from '../../components/cards/ReleaseDrilldown'
import ReleaseImpactPanel from '../../components/cards/ReleaseImpactPanel'
import ChannelGrowthChart from '../../components/charts/ChannelGrowthChart'
import ReleaseAdoptionCurves from '../../components/charts/ReleaseAdoptionCurves'
import ReleaseFrequencyChart from '../../components/charts/ReleaseFrequencyChart'
import ReleaseRankingChart from '../../components/charts/ReleaseRankingChart'
import ReleaseTimelineChart from '../../components/charts/ReleaseTimelineChart'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { computeReleaseAdoptionCurves } from '../../metrics/releaseAdoption'
import { computeChannelGrowth } from '../../metrics/channelGrowth'
import { computeReleaseCadence } from '../../metrics/releaseCadence'
import { computeReleaseImpact } from '../../metrics/releaseCorrelation'
import { computeReleaseDrilldowns } from '../../metrics/releaseDrilldown'
import { computeReleaseFrequency } from '../../metrics/releaseFrequency'
import { computeReleaseTimeline } from '../../metrics/releaseTimeline'
import { buildReleaseKpis } from './releaseKpis'
import {
  buildDataTable,
  formatTableCount,
  formatTableDate,
  formatTableDecimal,
} from '../../utils/chartTables'

/**
 * Cumulative gain at (or before) a day offset, from the same curve arrays the
 * adoption chart draws. `null` when the curve ends before that offset — the
 * table must not invent a value the chart does not have.
 */
function adoptionGainAt(
  curve: { days: number[]; gains: number[] },
  day: number
): number | null {
  let gain: number | null = null
  for (let index = 0; index < curve.days.length; index += 1) {
    if (curve.days[index] > day) break
    gain = curve.gains[index]
  }
  return gain
}

/**
 * Releases workspace — "Which releases created growth?" (P0 §5.4, P4).
 *
 * L1: KPI strip (release counts, cadence, best and newest release), the daily
 *     and weekly installs/downloads trends that frame them, and the release
 *     impact ranking with its top-3 podium.
 * L2: timeline (which version was active on any date), monthly frequency with
 *     rolling intervals, and adoption curves normalised to 90 days.
 * L3: the unchanged version table with cadence cards and diff links, the
 *     per-release drill-down, and the active-window methodology.
 *
 * Every number is measured to the latest collected data point through
 * `lastDataPointMs`, so a paused collector never shifts a release window.
 */
export default function ReleasesWorkspace() {
  const {
    extension,
    data,
    releases,
    releasesLoading,
    events,
    currentInstalls,
    currentDownloads,
    lastDataPointMs,
    range,
    annotations,
  } = useExtensionWorkspace()

  const filteredData = useFilteredData(data, range)

  const channelGrowth = useMemo(
    () => computeChannelGrowth(filteredData),
    [filteredData]
  )

  const impacts = useMemo(
    () => computeReleaseImpact(releases, currentInstalls, currentDownloads, lastDataPointMs),
    [releases, currentInstalls, currentDownloads, lastDataPointMs]
  )

  const timeline = useMemo(
    () => computeReleaseTimeline({ releases, impacts, asOfMs: lastDataPointMs }),
    [releases, impacts, lastDataPointMs]
  )

  const frequency = useMemo(
    () => computeReleaseFrequency({ releases, range, asOfMs: lastDataPointMs }),
    [releases, range, lastDataPointMs]
  )

  const adoption = useMemo(
    () => computeReleaseAdoptionCurves({ releases, data }),
    [releases, data]
  )

  const drilldowns = useMemo(
    () =>
      computeReleaseDrilldowns({
        releases,
        impacts,
        data,
        events,
        githubRepo: extension.githubRepo,
        asOfMs: lastDataPointMs,
      }),
    [releases, impacts, data, events, extension.githubRepo, lastDataPointMs]
  )

  const cadence = useMemo(() => computeReleaseCadence(impacts), [impacts])

  const kpis = useMemo(
    () => buildReleaseKpis({ impacts, frequency, cadence }),
    [impacts, frequency, cadence]
  )

  // Tabular alternatives for every chart in this workspace (P9-05).
  const rankingTable = useMemo(
    () =>
      buildDataTable(
        'Release impact ranking',
        [
          { key: 'version', label: 'Version' },
          { key: 'published', label: 'Published' },
          { key: 'gained', label: 'Installs gained', align: 'end' },
          { key: 'perDay', label: 'Installs per day', align: 'end' },
          { key: 'days', label: 'Days as newest release', align: 'end' },
        ],
        impacts.map((impact) => [
          impact.version,
          formatTableDate(impact.publishedAt),
          formatTableCount(impact.installsGained),
          formatTableDecimal(impact.installsPerDay, 1),
          formatTableCount(impact.daysElapsed),
        ])
      ),
    [impacts]
  )

  const dailyChannelTable = useMemo(
    () =>
      buildDataTable(
        'Daily installs and downloads',
        [
          { key: 'date', label: 'Date' },
          { key: 'installs', label: 'Marketplace installs', align: 'end' },
          { key: 'downloads', label: 'Open VSX downloads', align: 'end' },
        ],
        channelGrowth.daily.buckets.map((bucket) => [
          bucket.startDate,
          formatTableCount(bucket.marketplaceInstalls),
          formatTableCount(bucket.openVsxDownloads),
        ])
      ),
    [channelGrowth]
  )

  const weeklyChannelTable = useMemo(
    () =>
      buildDataTable(
        'Weekly installs and downloads',
        [
          { key: 'week', label: 'Week starting' },
          { key: 'installs', label: 'Marketplace installs', align: 'end' },
          { key: 'downloads', label: 'Open VSX downloads', align: 'end' },
        ],
        channelGrowth.weekly.buckets.map((bucket) => [
          bucket.startDate,
          formatTableCount(bucket.marketplaceInstalls),
          formatTableCount(bucket.openVsxDownloads),
        ])
      ),
    [channelGrowth]
  )

  const timelineTable = useMemo(
    () =>
      buildDataTable(
        'Release timeline',
        [
          { key: 'version', label: 'Version' },
          { key: 'start', label: 'Window start' },
          { key: 'end', label: 'Window end' },
          { key: 'days', label: 'Days active', align: 'end' },
          { key: 'gained', label: 'Installs gained', align: 'end' },
        ],
        timeline.map((window) => [
          window.version,
          formatTableDate(window.publishedAt),
          formatTableDate(window.windowEndAt),
          formatTableCount(window.durationDays),
          formatTableCount(window.installsGained),
        ])
      ),
    [timeline]
  )

  const frequencyTable = useMemo(
    () =>
      buildDataTable(
        'Release frequency',
        [
          { key: 'month', label: 'Month' },
          { key: 'count', label: 'Releases', align: 'end' },
          { key: 'versions', label: 'Versions' },
          { key: 'interval', label: 'Average interval (days)', align: 'end' },
        ],
        frequency.months.map((month) => [
          month.yearMonth,
          formatTableCount(month.count),
          month.versions.length > 0 ? month.versions.join(', ') : '—',
          formatTableDecimal(month.rollingAvgInterval, 1),
        ])
      ),
    [frequency]
  )

  const adoptionTable = useMemo(
    () =>
      buildDataTable(
        'Release adoption',
        [
          { key: 'version', label: 'Version' },
          { key: 'days', label: 'Days followed', align: 'end' },
          { key: 'day7', label: 'Gain by day 7', align: 'end' },
          { key: 'day14', label: 'Gain by day 14', align: 'end' },
          { key: 'day30', label: 'Gain by day 30', align: 'end' },
          { key: 'day90', label: 'Gain by day 90', align: 'end' },
        ],
        adoption.curves.map((curve) => [
          curve.version,
          formatTableCount(curve.followUpDays),
          formatTableCount(adoptionGainAt(curve, 7)),
          formatTableCount(adoptionGainAt(curve, 14)),
          formatTableCount(adoptionGainAt(curve, 30)),
          formatTableCount(adoptionGainAt(curve, 90)),
        ])
      ),
    [adoption]
  )

  return (
    <WorkspaceShell>
      {releasesLoading ? (
        <p role="status">Loading release data…</p>
      ) : (
        <>
          <KpiStrip kpis={kpis} ariaLabel="Release key metrics" />

          <SectionCard
            title="Release impact ranking"
            measure="releaseInstallsGained"
            description="Installs gained while each version was the newest release. The top three releases are highlighted."
            dataTable={rankingTable}
          >
            <ReleaseRankingChart impacts={impacts} />
          </SectionCard>

          <SectionCard
            title="Daily installs and downloads"
            measure="dailyChannelGrowth"
            description="Marketplace installs and Open VSX downloads gained per UTC day in the selected range, with release and event markers. Each channel reads off its own axis so the smaller one stays readable."
            dataTable={dailyChannelTable}
          >
            <ChannelGrowthChart result={channelGrowth.daily} annotations={annotations} />
          </SectionCard>

          <SectionCard
            title="Weekly installs and downloads"
            measure="weeklyChannelGrowth"
            description="The same daily gains summed into ISO weeks (Monday → Sunday, UTC), with release and event markers. A partial first or current week stays a partial total."
            dataTable={weeklyChannelTable}
          >
            <ChannelGrowthChart result={channelGrowth.weekly} annotations={annotations} />
          </SectionCard>

          <div className="workspace-grid workspace-grid--2">
            <SectionCard
              title="Release timeline"
              measure="releaseTimeline"
              description="Each bar is the span in which that version was the newest release, so the active version is visible for any date."
              dataTable={timelineTable}
            >
              <ReleaseTimelineChart windows={timeline} asOfMs={lastDataPointMs} />
            </SectionCard>

            <SectionCard
              title="Release frequency"
              measure="releaseFrequency"
              description="Releases per month in the selected range, with the average interval between consecutive releases."
              dataTable={frequencyTable}
            >
              <ReleaseFrequencyChart frequency={frequency} />
            </SectionCard>
          </div>

          <SectionCard
            title="Release adoption"
            measure="releaseAdoption"
            description="Cumulative installs gained since each release, cut off at the next release or at 90 days."
            dataTable={adoptionTable}
          >
            <ReleaseAdoptionCurves result={adoption} />
          </SectionCard>

          {/* The panel owns the "Release Impact" region; wrapping it in a
              SectionCard would duplicate the region name. */}
          <ReleaseImpactPanel impacts={impacts} githubRepo={extension.githubRepo} />

          <CollapsibleSection title="Per-release drill-down">
            <ReleaseDrilldown drilldowns={drilldowns} />
          </CollapsibleSection>

          <CollapsibleSection title="Methodology">
            <div className="release-methodology">
              <h3>Active-window model</h3>
              <p>
                Every release owns the span in which it was the newest published
                version: from its own publish date to the next release&apos;s publish
                date. The newest release keeps that window open until the latest
                collected data point — never wall-clock time — so a paused collector
                cannot silently change yesterday&apos;s numbers.
              </p>
              <p>
                Installs gained are the difference between the snapshots that bracket a
                window. A superseded release stops accruing installs per day the moment
                a newer version ships; only its total gain stays frozen. That is why
                “installs per day” does not shrink every day after a new release.
              </p>
              <p>
                Adoption curves start at the release&apos;s recorded install baseline (or
                the value interpolated at its publish date) and stop at the next release,
                at the 90-day horizon, or at the last collected sample. Releases with
                fewer than three days of follow-up data are listed instead of drawn.
              </p>
              <p>
                Diff links compare consecutive GitHub tags; the oldest release links to
                its release tag page instead.
              </p>
            </div>
          </CollapsibleSection>
        </>
      )}
    </WorkspaceShell>
  )
}

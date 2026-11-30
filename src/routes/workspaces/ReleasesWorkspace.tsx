import { useMemo } from 'react'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import ReleaseDrilldown from '../../components/cards/ReleaseDrilldown'
import ReleaseImpactPanel from '../../components/cards/ReleaseImpactPanel'
import ReleaseAdoptionCurves from '../../components/charts/ReleaseAdoptionCurves'
import ReleaseFrequencyChart from '../../components/charts/ReleaseFrequencyChart'
import ReleaseRankingChart from '../../components/charts/ReleaseRankingChart'
import ReleaseTimelineChart from '../../components/charts/ReleaseTimelineChart'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { computeReleaseAdoptionCurves } from '../../metrics/releaseAdoption'
import { computeReleaseCadence } from '../../metrics/releaseCadence'
import { computeReleaseImpact } from '../../metrics/releaseCorrelation'
import { computeReleaseDrilldowns } from '../../metrics/releaseDrilldown'
import { computeReleaseFrequency } from '../../metrics/releaseFrequency'
import { computeReleaseTimeline } from '../../metrics/releaseTimeline'
import { buildReleaseKpis } from './releaseKpis'

/**
 * Releases workspace — "Which releases created growth?" (P0 §5.4, P4).
 *
 * L1: KPI strip (release counts, cadence, best and newest release) plus the
 *     release impact ranking with its top-3 podium.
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
  } = useExtensionWorkspace()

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
          >
            <ReleaseRankingChart impacts={impacts} />
          </SectionCard>

          <div className="workspace-grid workspace-grid--2">
            <SectionCard
              title="Release timeline"
              measure="releaseTimeline"
              description="Each bar is the span in which that version was the newest release, so the active version is visible for any date."
            >
              <ReleaseTimelineChart windows={timeline} asOfMs={lastDataPointMs} />
            </SectionCard>

            <SectionCard
              title="Release frequency"
              measure="releaseFrequency"
              description="Releases per month in the selected range, with the average interval between consecutive releases."
            >
              <ReleaseFrequencyChart frequency={frequency} />
            </SectionCard>
          </div>

          <SectionCard
            title="Release adoption"
            measure="releaseAdoption"
            description="Cumulative installs gained since each release, cut off at the next release or at 90 days."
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

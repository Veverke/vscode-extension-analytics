import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import { useFilteredData } from '../../hooks/useFilteredData'
import { useWorkspaceMetrics } from '../../hooks/useWorkspaceMetrics'
import InstallCohortHeatmap from '../../components/charts/InstallCohortHeatmap'
import InstallsChart from '../../components/charts/InstallsChart'
import GrowthFunnelChart from '../../components/charts/GrowthFunnelChart'
import MilestoneVelocityChart from '../../components/charts/MilestoneVelocityChart'
import MomentumGauge from '../../components/charts/MomentumGauge'
import MonthlyInstallsChart from '../../components/charts/MonthlyInstallsChart'
import VelocityChart from '../../components/charts/VelocityChart'
import InstallSpikesCard from '../../components/cards/InstallSpikesCard'
import MilestoneProgressCard from '../../components/cards/MilestoneProgressCard'
import MonthlyTableCard from '../../components/cards/MonthlyTableCard'
import ProjectionSummary from '../../components/cards/ProjectionSummary'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { computeCohortMatrices, type CohortMode } from '../../metrics/cohorts'
import { computeDailyInstalls } from '../../metrics/dailyInstalls'
import { computeGrowthFunnel } from '../../metrics/growthFunnel'
import { detectPeaks } from '../../metrics/peaks'
import { computeProjection, type ProjectionResult } from '../../metrics/projections'
import { detectInstallSpikes } from '../../metrics/spikes'
import { computeVelocity } from '../../metrics/velocity'
import { exportMonthlyCsv, exportMonthlyJson } from '../../utils/download'
import { measureTitle } from '../../metrics/measureDocs'
import { extensionWorkspaceHref } from '../workspaces'
import { buildGrowthKpis } from './growthKpis'

function compactProjections(
  candidates: Array<ProjectionResult | null>
): ProjectionResult[] {
  return candidates.filter(
    (projection): projection is ProjectionResult => projection !== null
  )
}

/**
 * Growth workspace — "How fast am I growing, and is the rate changing?" (P0 §5.3).
 *
 * L1: growth KPIs, install history (Marketplace vs Open VSX, with release/event
 * markers and projections), momentum gauge, next-milestone progress.
 * L2: cohort heatmap, growth funnel, milestone velocity, install spikes,
 * velocity/acceleration.
 * L3: monthly statistics moved here from the legacy detail page, including the
 * unchanged CSV/JSON exports.
 *
 * The range picker filters every Growth analysis; milestones and the KPI strip
 * use the full history because they describe the extension's lifetime.
 */
export default function GrowthWorkspace() {
  const {
    extension,
    data,
    range,
    annotations,
    releases,
    releasesLoading,
    rollups,
    rollupsLoading,
    events,
    clock,
  } = useExtensionWorkspace()
  const location = useLocation()
  const [projectionMonths, setProjectionMonths] = useState(1)
  const [cohortMode, setCohortMode] = useState<CohortMode>('calendar')

  const filteredData = useFilteredData(data, range)
  const currentInstalls =
    filteredData[filteredData.length - 1]?.marketplace.installs ?? 0

  const projections = useMemo(
    () =>
      compactProjections([
        computeProjection(filteredData, 'linear', projectionMonths * 30),
        computeProjection(filteredData, 'exponential', projectionMonths * 30),
      ]),
    [filteredData, projectionMonths]
  )

  const openVsxProjections = useMemo(
    () =>
      compactProjections([
        computeProjection(
          filteredData,
          'linear',
          projectionMonths * 30,
          (point) => point.openVsx?.downloads ?? 0
        ),
        computeProjection(
          filteredData,
          'exponential',
          projectionMonths * 30,
          (point) => point.openVsx?.downloads ?? 0
        ),
      ]),
    [filteredData, projectionMonths]
  )

  const peaks = useMemo(
    () => detectPeaks(computeVelocity(filteredData)),
    [filteredData]
  )

  const metrics = useWorkspaceMetrics({ data, releases, clock })
  const kpis = useMemo(() => buildGrowthKpis({ data, metrics }), [data, metrics])

  const dailyInstalls = useMemo(() => computeDailyInstalls(filteredData), [filteredData])
  const cohortMatrices = useMemo(
    () => computeCohortMatrices(dailyInstalls),
    [dailyInstalls]
  )
  const funnel = useMemo(
    () =>
      computeGrowthFunnel({
        data: filteredData,
        releases,
        events,
        granularity: 'week',
      }),
    [filteredData, releases, events]
  )
  const spikeAnalysis = useMemo(
    () => detectInstallSpikes({ data: filteredData, releases, events }),
    [filteredData, releases, events]
  )

  const insightsHref = extensionWorkspaceHref(extension.id, 'insights', location.search)

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} ariaLabel="Growth key metrics" />

      <SectionCard
        title="Installs"
        measure="marketplaceInstalls"
        description="Marketplace installs and Open VSX downloads for the selected range, with optional projection lines."
        actions={
          <div className="projection-controls">
            <label className="projection-label" htmlFor="projection-months">
              Projection horizon (months):
            </label>
            <input
              id="projection-months"
              className="projection-input"
              type="number"
              min={1}
              max={24}
              value={projectionMonths}
              onChange={(event) => {
                const value = Math.max(1, Math.min(24, Number(event.target.value) || 1))
                setProjectionMonths(value)
              }}
            />
            <button
              type="button"
              className="projection-reset-btn"
              onClick={() => setProjectionMonths(1)}
            >
              Reset
            </button>
          </div>
        }
      >
        <InstallsChart
          data={filteredData}
          projections={projections}
          openVsxProjections={openVsxProjections}
          peaks={peaks}
          annotations={annotations}
        />
        <ProjectionSummary
          data={filteredData}
          projectionMonths={projectionMonths}
          currentInstalls={currentInstalls}
        />
      </SectionCard>


      <div className="workspace-grid workspace-grid--2">
        <MomentumGauge momentum={metrics.momentum} />
        <MilestoneProgressCard
          milestones={metrics.milestones}
          currentInstalls={data[data.length - 1].marketplace.installs}
        />
      </div>

      <SectionCard
        title="Cohort heatmap"
        measure="cohortInstalls"
        description="Which days actually bring installs? Colors are quantile buckets, so one extreme day cannot flatten the rest of the grid."
      >
        <InstallCohortHeatmap
          matrices={cohortMatrices}
          mode={cohortMode}
          onModeChange={setCohortMode}
        />
      </SectionCard>

      <SectionCard
        title="Growth funnel"
        measure="growthFunnel"
        description="How much of the gain came from each channel? Marketplace and Open VSX are additive; stars and releases explain them."
      >
        <GrowthFunnelChart funnel={funnel} />
      </SectionCard>

      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Milestone velocity"
          measure="milestoneVelocity"
          description="How long each install target took to reach, interpolated between the samples that bracket it."
        >
          <MilestoneVelocityChart milestones={metrics.milestones} />
        </SectionCard>

        <SectionCard
          title="Install spikes"
          measure="installSpike"
          description="Days that beat both a z-score of 2 and twice the trailing 30-day average."
        >
          <InstallSpikesCard analysis={spikeAnalysis} insightsHref={insightsHref} />
        </SectionCard>
      </div>

      <SectionCard
        title="Growth Velocity"
        measure="velocity"
        description="Install growth velocity over the selected range."
      >
        <VelocityChart data={filteredData} />
      </SectionCard>

      <CollapsibleSection title="Monthly detail">
        <div className="growth-monthly" title={measureTitle('monthlyGained')}>
          <div className="growth-monthly__header">
            <p className="section-card__description">
              Monthly rollups always cover the full collected history. The CSV/JSON exports
              keep the legacy columns.
            </p>
            <div className="monthly-export-buttons">
              <button
                type="button"
                className="btn btn--sm"
                disabled={rollupsLoading}
                onClick={() => exportMonthlyCsv(rollups, extension.id, releases)}
              >
                Export Report (CSV)
              </button>
              <button
                type="button"
                className="btn btn--sm"
                disabled={rollupsLoading}
                onClick={() => exportMonthlyJson(rollups, extension.id)}
              >
                Export Raw Data (JSON)
              </button>
            </div>
          </div>
          <MonthlyInstallsChart rollups={rollups} />
          <MonthlyTableCard
            rollups={rollups}
            data={data}
            releases={releasesLoading ? undefined : releases}
          />
        </div>
      </CollapsibleSection>
    </WorkspaceShell>
  )
}


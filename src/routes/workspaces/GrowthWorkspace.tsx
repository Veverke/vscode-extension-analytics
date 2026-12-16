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
import PeriodHighlightsCard from '../../components/cards/PeriodHighlightsCard'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { computeCohortMatrices, type CohortMode } from '../../metrics/cohorts'
import { computeDailyInstalls } from '../../metrics/dailyInstalls'
import { computeGrowthFunnel } from '../../metrics/growthFunnel'
import { detectPeaks } from '../../metrics/peaks'
import { computePeriodHighlights } from '../../metrics/periodHighlights'
import { detectInstallSpikes } from '../../metrics/spikes'
import { computeVelocity } from '../../metrics/velocity'
import { exportMonthlyCsv, exportMonthlyJson } from '../../utils/download'
import {
  buildDataTable,
  formatTableCount,
  formatTableDate,
  installSeriesTable,
  velocitySeriesTable,
} from '../../utils/chartTables'
import { measureTitle } from '../../metrics/measureDocs'
import { extensionWorkspaceHref } from '../workspaces'
import { buildGrowthKpis } from './growthKpis'

/**
 * Growth workspace — "How fast am I growing, and is the rate changing?" (P0 §5.3).
 *
 * L1: growth KPIs, install history (Marketplace vs Open VSX, with release/event
 * markers), momentum gauge, next-milestone progress.
 * L2: cohort heatmap, growth funnel, milestone velocity, install spikes,
 * velocity/acceleration.
 * L3: monthly statistics moved here from the legacy detail page, including the
 * unchanged CSV/JSON exports.
 *
 * Projection lines, the projection horizon control, and the linear/exponential
 * summary moved to the Forecasting workspace in Phase 5: Growth reports what
 * happened, Forecasting reports what is likely to happen next.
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
  const [cohortMode, setCohortMode] = useState<CohortMode>('calendar')

  const filteredData = useFilteredData(data, range)

  const peaks = useMemo(() => detectPeaks(computeVelocity(filteredData)), [filteredData])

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

  // Lifetime records: the range picker deliberately does not apply here, so the
  // best/worst day and week never change with the selected window.
  const periodHighlights = useMemo(
    () => computePeriodHighlights({ data, releases }),
    [data, releases]
  )

  const insightsHref = extensionWorkspaceHref(extension.id, 'insights', location.search)

  // Tabular alternatives for every chart in this workspace (P9-05).
  const installTable = installSeriesTable(filteredData, 'Installs in the selected range')
  const velocityTable = velocitySeriesTable(filteredData, 'Velocity in the selected range')
  const funnelTable = buildDataTable(
    'Growth funnel',
    [
      { key: 'bucket', label: 'Week starting' },
      { key: 'marketplace', label: 'Marketplace installs', align: 'end' },
      { key: 'openVsx', label: 'Open VSX downloads', align: 'end' },
      { key: 'total', label: 'Additive total', align: 'end' },
      { key: 'stars', label: 'Stars (signal)', align: 'end' },
      { key: 'releases', label: 'Releases (signal)', align: 'end' },
    ],
    funnel.buckets.map((bucket) => [
      bucket.startDate,
      formatTableCount(bucket.marketplace),
      formatTableCount(bucket.openVsx),
      formatTableCount(bucket.total),
      formatTableCount(bucket.starDelta),
      formatTableCount(bucket.releases),
    ])
  )
  const milestoneTable = buildDataTable(
    'Milestone velocity',
    [
      { key: 'target', label: 'Install target', align: 'end' },
      { key: 'reached', label: 'Reached' },
      { key: 'crossed', label: 'Crossed on' },
      { key: 'days', label: 'Days from first sample', align: 'end' },
      { key: 'progress', label: 'Progress', align: 'end' },
    ],
    metrics.milestones.map((milestone) => [
      formatTableCount(milestone.target),
      milestone.reached ? 'Yes' : 'Not yet',
      formatTableDate(milestone.crossedAt),
      formatTableCount(milestone.daysFromStart),
      `${Math.round(milestone.progressPct)}%`,
    ])
  )

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} ariaLabel="Growth key metrics" />

      <SectionCard
        title="Installs"
        measure="marketplaceInstalls"
        description="Marketplace installs and Open VSX downloads for the selected range, with release and event markers. Projections live in the Forecasting workspace."
        dataTable={installTable}
      >
        <InstallsChart
          data={filteredData}
          peaks={peaks}
          annotations={annotations}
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
        title="Best and worst periods"
        description="The strongest day and week, the weakest week, and the same extremes inside each release's active window. Ranked by Marketplace installs + Open VSX downloads over the whole collected history, so the range picker does not apply."
      >
        <PeriodHighlightsCard result={periodHighlights} />
      </SectionCard>

      <SectionCard
        title="Growth funnel"
        measure="growthFunnel"
        description="How much of the gain came from each channel? Marketplace and Open VSX are additive; stars and releases explain them."
        dataTable={funnelTable}
      >
        <GrowthFunnelChart funnel={funnel} />
      </SectionCard>

      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Milestone velocity"
          measure="milestoneVelocity"
          description="How long each install target took to reach, interpolated between the samples that bracket it."
          dataTable={milestoneTable}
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
        dataTable={velocityTable}
      >
        <VelocityChart data={filteredData} />
      </SectionCard>

      <CollapsibleSection title="Monthly detail">
        <div className="growth-monthly" data-tooltip={measureTitle('monthlyGained')}>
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


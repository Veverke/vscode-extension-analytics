import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import { useBenchmarks } from '../../hooks/useBenchmarks'
import { useFilteredData } from '../../hooks/useFilteredData'
import { useGoals } from '../../hooks/useGoals'
import { useInsights } from '../../hooks/useInsights'
import { useWorkspaceMetrics } from '../../hooks/useWorkspaceMetrics'
import AccelerationWaterfallChart from '../../components/charts/AccelerationWaterfallChart'
import LifecycleTimeline from '../../components/charts/LifecycleTimeline'
import MomentumGauge from '../../components/charts/MomentumGauge'
import DataQualityCard from '../../components/cards/DataQualityCard'
import SpikeInvestigationCard from '../../components/cards/SpikeInvestigationCard'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import InsightList from '../../components/ui/InsightList'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import { computeBenchmarkPercentiles } from '../../metrics/benchmarks'
import { assessDataQuality, DATA_QUALITY_THRESHOLDS } from '../../metrics/dataQuality'
import { classifyLifecycle, LIFECYCLE_THRESHOLDS } from '../../metrics/lifecycle'
import { investigateSpikes, SPIKE_INVESTIGATION_THRESHOLDS } from '../../metrics/spikeInvestigation'
import { computeAccelerationWaterfall, WATERFALL_THRESHOLDS } from '../../metrics/waterfall'
import { resolvePrimaryCategory } from '../../utils/category'
import { extensionWorkspaceHref } from '../workspaces'
import { buildBenchmarkTarget } from './benchmarkTarget'
import { buildInsightsKpis } from './insightsKpis'
import { buildDataTable, formatTableCount } from '../../utils/chartTables'

/** Findings shown at L1 before the full feed. */
const TOP_INSIGHT_COUNT = 3

/**
 * Insights workspace — "Explain the data for me." (P0 §5.8, P8).
 *
 * L1: KPI strip (lifecycle stage, momentum, health, data quality, findings),
 *     the lifecycle timeline with its evidence, the top-ranked insights and the
 *     growth-quality verdict.
 * L2: the acceleration waterfall (why did 30-day growth change?), the install
 *     spike investigations (possible contributors only) and the data-quality
 *     report (which signals are missing or stale).
 * L3: the full filterable insight feed and the methodology notes.
 *
 * Every number comes from a pure `src/metrics/*` function over the data the
 * workspace layout already loaded. The only optional fetch is the benchmark
 * category file, used for the "below the category median" rule; when it is
 * unavailable that rule is simply skipped and the rest of the workspace works.
 * No AI provider and no network call is involved in producing an insight.
 */
export default function InsightsWorkspace() {
  const { extension, data, releases, events, clock, range, lastDataPointMs } =
    useExtensionWorkspace()
  const location = useLocation()
  const filteredData = useFilteredData(data, range)

  const metrics = useWorkspaceMetrics({ data, releases, clock })

  const lifecycle = useMemo(
    () => classifyLifecycle({ data, releases, clock }),
    [data, releases, clock]
  )

  const quality = useMemo(
    () => assessDataQuality({ data, releases, clock }),
    [data, releases, clock]
  )

  const waterfall = useMemo(
    () => computeAccelerationWaterfall({ data, releases }),
    [data, releases]
  )

  const spikes = useMemo(
    () =>
      investigateSpikes({
        data: filteredData,
        releases,
        events,
        limit: SPIKE_INVESTIGATION_THRESHOLDS.maxInvestigations,
      }),
    [filteredData, releases, events]
  )

  const { goal } = useGoals(extension.id)
  const category = resolvePrimaryCategory(extension)
  const { snapshots } = useBenchmarks(category)

  const benchmark = useMemo(() => {
    if (snapshots.length === 0) return null
    const target = buildBenchmarkTarget(extension, data[data.length - 1])
    const percentiles = computeBenchmarkPercentiles(snapshots, extension.id, target)
    const installs = percentiles.items.find((item) => item.key === 'installs')
    return {
      installPercentile: installs?.percentile ?? null,
      sampleSize: installs?.sampleSize ?? 0,
      category,
      snapshotAt: percentiles.snapshotAt,
    }
  }, [snapshots, extension, data, category])

  const insights = useInsights({
    data,
    releases,
    events,
    clock,
    extensionId: extension.id,
    // Keeps `?range=` on every insight link, so the target workspace opens on
    // the range this feed was read at.
    search: location.search,
    goal,
    benchmark,
  })

  const kpis = useMemo(
    () =>
      buildInsightsKpis({
        lifecycle,
        momentum: metrics.momentum,
        health: metrics.health,
        quality,
        insightCount: insights.length,
      }),
    [lifecycle, metrics.momentum, metrics.health, quality, insights.length]
  )

  // Waterfall bars as a table (P9-05). Only offered when the waterfall could be
  // computed — an empty table would claim the change had no contributors.
  const waterfallTable = useMemo(
    () =>
      buildDataTable(
        'Acceleration waterfall',
        [
          { key: 'contributor', label: 'Contributor' },
          { key: 'basis', label: 'Basis' },
          { key: 'value', label: 'Change in installs gained', align: 'end' },
        ],
        waterfall.contributors.map((contributor) => [
          contributor.label,
          contributor.kind === 'measured'
            ? 'Measured'
            : contributor.kind === 'estimate'
              ? 'Estimate'
              : 'Residual',
          formatTableCount(contributor.value),
        ])
      ),
    [waterfall.contributors]
  )

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} ariaLabel="Insight key metrics" />

      <SectionCard
        title="Lifecycle stage"
        measure="lifecycleStage"
        description="Where this extension sits in its life, with the measured evidence behind the stage."
      >
        <LifecycleTimeline lifecycle={lifecycle} />
      </SectionCard>
      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Top insights"
          description="The highest-priority findings for this extension. Each one links to the workspace that can explain it further."
          actions={<span className="section-card__hint">Top {TOP_INSIGHT_COUNT}</span>}
        >
          <InsightList insights={insights} limit={TOP_INSIGHT_COUNT} />
        </SectionCard>

        <SectionCard
          title="Growth quality"
          measure="healthScore"
          description="One verdict from the health score and momentum, so the feed is read in context."
        >
          <div className="insights-verdict">
            <p className="insights-verdict__text">
              {`Momentum is ${metrics.momentum.label.toLowerCase()}. ${metrics.health.explanation}`}
            </p>
            <MomentumGauge momentum={metrics.momentum} />
            <p className="insights-verdict__reference">
              Reference: latest collected sample{' '}
              {new Date(lastDataPointMs).toISOString().slice(0, 10)}.
            </p>
            <div className="insights-verdict__links">
              <Link to={extensionWorkspaceHref(extension.id, 'growth', location.search)}>
                Open Growth
              </Link>
              <Link to={extensionWorkspaceHref(extension.id, 'forecasts', location.search)}>
                Open Forecasting
              </Link>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Acceleration waterfall"
        measure="accelerationWaterfall"
        description={`What changed between the last ${WATERFALL_THRESHOLDS.windowDays} days of install growth and the ${WATERFALL_THRESHOLDS.windowDays} days before. Measured channels and attribution estimates are labelled separately, and the residual makes the bars add up.`}
        dataTable={waterfall.available ? waterfallTable : undefined}
      >
        <AccelerationWaterfallChart waterfall={waterfall} />
      </SectionCard>

      <SectionCard
        title="Install spike investigation"
        measure="spikeInvestigation"
        description={`Every statistically unusual install day, matched against releases, events, star bursts and active release windows within ${SPIKE_INVESTIGATION_THRESHOLDS.windowDays} days.`}
      >
        <SpikeInvestigationCard result={spikes} />
      </SectionCard>

      <SectionCard
        title="Data quality"
        measure="dataQuality"
        description="Which signals are missing, stale or too short, and what each gap costs the analyses."
      >
        <DataQualityCard report={quality} extensionId={extension.id} search={location.search} />
      </SectionCard>

      <SectionCard
        title="All insights"
        measure="insightFeed"
        description={`The full feed: ${insights.length} deterministic finding${insights.length === 1 ? '' : 's'}, most urgent first. Filter by category to investigate one area.`}
      >
        <InsightList insights={insights} filterable />
      </SectionCard>

      <CollapsibleSection title="Methodology">
        <div className="insights-methodology">
          <h3>How to read this workspace</h3>
          <p>
            <strong>Nothing here is generated by an AI model.</strong> Every insight is a rule over
            the collected data with its thresholds in one frozen config object, so the same data
            always produces the same feed — no network call is made and no text is invented.
          </p>
          <p>
            <strong>The lifecycle stage is the first rule that matched</strong>, evaluated in the
            order Discovery → Growth → Expansion → Maturity → Decline. Fewer than{' '}
            {LIFECYCLE_THRESHOLDS.minHistoryDays} days of history, or signals that contradict every
            rule, produce <em>Unknown</em> with the measurements instead of a stage the data does not
            support.
          </p>
          <p>
            <strong>Spike investigations name possible contributors, never causes.</strong> A
            release, an event or a star burst inside the{' '}
            {SPIKE_INVESTIGATION_THRESHOLDS.windowDays}-day window is a correlation in time. Every
            searched signal is listed, including the ones that found nothing.
          </p>
          <p>
            <strong>The waterfall always reconciles.</strong> Marketplace installs and Open VSX
            downloads are measured, the release-window and star-driven bars are attribution
            estimates, and the residual is whatever none of them explain. Above{' '}
            {Math.round(WATERFALL_THRESHOLDS.residualShareThreshold * 100)}% of the change, the
            residual is reported as unexplained variance instead of being spread over the channels.
          </p>
          <p>
            <strong>Data quality is part of the answer.</strong> Stale data (&gt;{' '}
            {DATA_QUALITY_THRESHOLDS.staleHours} h), collector gaps, a short history and missing
            channels are shown with their consequence: a missing GitHub channel removes the community
            health component and the correlation analyses, not just a chart.
          </p>
        </div>
      </CollapsibleSection>
    </WorkspaceShell>
  )
}


import { useMemo } from 'react';
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import { useFilteredData } from '../../hooks/useFilteredData';
import { useWorkspaceMetrics } from '../../hooks/useWorkspaceMetrics';
import { useInsights } from '../../hooks/useInsights';
import { buildOverviewKpis } from './overviewKpis';
import HealthScoreCard from '../../components/cards/HealthScoreCard';
import MilestoneProgressCard from '../../components/cards/MilestoneProgressCard';
import MomentumGauge from '../../components/charts/MomentumGauge';
import StatsCards from '../../components/cards/StatsCards';
import MetricsPanel from '../../components/cards/MetricsPanel';
import InstallsChart from '../../components/charts/InstallsChart';
import RatingChart from '../../components/charts/RatingChart';
import KpiStrip from '../../components/ui/KpiStrip';
import SectionCard from '../../components/ui/SectionCard';
import ChartFrame from '../../components/ui/ChartFrame';
import CollapsibleSection from '../../components/ui/CollapsibleSection';
import InsightList from '../../components/ui/InsightList';
import WorkspaceShell from '../../components/ui/WorkspaceShell';
import { installSeriesTable, ratingSeriesTable } from '../../utils/chartTables';

/** Number of insights shown at L1 (the full feed lives in the Insights workspace). */
const TOP_INSIGHT_COUNT = 3;

/**
 * Overview workspace — "How is my extension doing today?" (P0 §5.2).
 *
 * L1: health score, momentum gauge, milestone progress, KPI strip.
 * L2: install trend, rating trend, top insights.
 * L3: every legacy metric (StatsCards + MetricsPanel), preserved verbatim.
 */
export default function OverviewWorkspace() {
  const { extension, data, releases, clock, range, annotations } = useExtensionWorkspace();
  const rangeData = useFilteredData(data, range);

  const metrics = useWorkspaceMetrics({ data, releases, clock });
  const insights = useInsights(
    { data, releases, clock, extensionId: extension.id },
    TOP_INSIGHT_COUNT
  );

  const kpis = useMemo(
    () =>
      buildOverviewKpis(data, {
        growth30d: metrics.growth30d,
        nextMilestone: metrics.nextMilestone,
      }),
    [data, metrics.growth30d, metrics.nextMilestone]
  );

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} />

      <SectionCard
        title="Health and momentum"
        measure="healthScore"
        description="A single 0–100 read on growth, quality, community, and data freshness."
      >
        <div className="workspace-grid workspace-grid--2">
          <HealthScoreCard health={metrics.health} asOf={clock.asOf} />
          <div className="overview-hero__side">
            <MomentumGauge momentum={metrics.momentum} />
            <MilestoneProgressCard
              milestones={metrics.milestones}
              currentInstalls={data[data.length - 1].marketplace.installs}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Install trend"
        measure="marketplaceInstalls"
        description="Marketplace installs (and Open VSX downloads when published) for the selected range."
      >
        <ChartFrame
          title="Installs over time"
          measure="marketplaceInstalls"
          description="Release and event markers show what shipped when."
          dataTable={installSeriesTable(rangeData, 'Installs over time')}
        >
          <InstallsChart data={rangeData} annotations={annotations} />
        </ChartFrame>
      </SectionCard>

      <div className="workspace-grid workspace-grid--2">
        <SectionCard
          title="Rating trend"
          description="Average rating and rating count over time."
          measure="averageRating"
          dataTable={ratingSeriesTable(rangeData, 'Rating trend')}
        >
          <RatingChart data={rangeData} />
        </SectionCard>

        <SectionCard
          title="Top insights"
          description="Ranked findings that explain the numbers above."
          actions={<span className="section-card__hint">Top {TOP_INSIGHT_COUNT}</span>}
        >
          <InsightList insights={insights} />
        </SectionCard>
      </div>

      <CollapsibleSection title="All metrics">
        {/* MetricsPanel and StatsCards render their own labelled regions, so they
            stay unwrapped here to keep their accessible names unambiguous. */}
        <MetricsPanel data={data} />
        <StatsCards
          data={data}
          trackedSince={extension.trackedSince}
          githubRepo={extension.githubRepo}
        />
      </CollapsibleSection>
    </WorkspaceShell>
  );
}


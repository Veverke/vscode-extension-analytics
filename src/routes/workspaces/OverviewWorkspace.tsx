import { useMemo } from 'react';
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import { buildOverviewKpis } from './overviewKpis';
import StatsCards from '../../components/cards/StatsCards';
import MetricsPanel from '../../components/cards/MetricsPanel';
import RatingChart from '../../components/charts/RatingChart';
import KpiStrip from '../../components/ui/KpiStrip';
import SectionCard from '../../components/ui/SectionCard';
import EmptyState from '../../components/ui/EmptyState';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

/**
 * Overview workspace (P1 placeholder that preserves every legacy section).
 * Phase 2 replaces the placeholder section with the health score, insights,
 * momentum gauge, and milestone progress.
 */
export default function OverviewWorkspace() {
  const { extension, data } = useExtensionWorkspace();
  const kpis = useMemo(() => buildOverviewKpis(data), [data]);

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} />

      <SectionCard
        title="Metrics"
        description="Velocity, acceleration, momentum, and the current projection."
      >
        <MetricsPanel data={data} />
      </SectionCard>

      <SectionCard
        title="All metrics"
        description="Every metric from the original dashboard, preserved."
      >
        <StatsCards
          data={data}
          trackedSince={extension.trackedSince}
          githubRepo={extension.githubRepo}
        />
      </SectionCard>

      <SectionCard title="Rating trend">
        <RatingChart data={data} />
      </SectionCard>

      <SectionCard title="Health score and insights">
        <EmptyState
          icon="🏠"
          title="Health score arrives in Phase 2"
          description="The composite health score, momentum gauge, and top insights are built on the metrics above."
        />
      </SectionCard>
    </WorkspaceShell>
  );
}

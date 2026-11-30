import SectionCard from '../../components/ui/SectionCard';
import EmptyState from '../../components/ui/EmptyState';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

/**
 * Forecasting workspace placeholder. Phase 5 adds the forecast cone, goal
 * projection, model comparison, and backtest error.
 */
export default function ForecastingWorkspace() {
  return (
    <WorkspaceShell>
      <SectionCard title="Forecast">
        <EmptyState
          icon="🔮"
          title="Forecasting arrives in Phase 5"
          description="Projection controls and the linear/exponential summary currently live in the Growth workspace."
        />
      </SectionCard>
    </WorkspaceShell>
  );
}

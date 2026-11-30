import SectionCard from '../../components/ui/SectionCard';
import EmptyState from '../../components/ui/EmptyState';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

/**
 * Insights workspace placeholder. Phase 8 adds the lifecycle timeline, spike
 * investigation, acceleration waterfall, and the insight feed.
 */
export default function InsightsWorkspace() {
  return (
    <WorkspaceShell>
      <SectionCard title="Insights">
        <EmptyState
          icon="💡"
          title="Insights arrive in Phase 8"
          description="The rule engine builds on the health score and every workspace signal."
        />
      </SectionCard>
    </WorkspaceShell>
  );
}

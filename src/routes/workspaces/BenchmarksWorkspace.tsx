import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import CompetitorList from '../../components/cards/CompetitorList';
import SectionCard from '../../components/ui/SectionCard';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

/**
 * Benchmarks workspace (P1 placeholder). Phase 7 adds category percentiles,
 * the positioning matrix, and the leaderboard around the competitor list.
 */
export default function BenchmarksWorkspace() {
  const { extension, data, currentInstalls } = useExtensionWorkspace();
  const latest = data[data.length - 1];

  return (
    <WorkspaceShell>
      <SectionCard
        title="Competitors"
        measure="competitorComparison"
        description="Compare this extension with extensions you add manually."
      >
        <CompetitorList
          key={extension.id}
          extensionId={extension.id}
          yourInstalls={currentInstalls}
          yourRating={latest.marketplace.averageRating}
          yourRatingCount={latest.marketplace.ratingCount}
          yourGithubStars={latest.github?.stars ?? null}
          trackedSince={extension.trackedSince}
        />
      </SectionCard>
    </WorkspaceShell>
  );
}

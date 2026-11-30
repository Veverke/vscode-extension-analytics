import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import GitHubChart from '../../components/charts/GitHubChart';
import SectionCard from '../../components/ui/SectionCard';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

/**
 * GitHub workspace (P1 placeholder). Phase 6 adds contributors, correlation,
 * burst, and repo-health views on top of the existing chart.
 */
export default function GithubWorkspace() {
  const { data } = useExtensionWorkspace();

  return (
    <WorkspaceShell>
      <SectionCard
        title="Stars, forks, and contributions"
        measure="githubStars"
        description="Community signals collected alongside installs."
      >
        <GitHubChart data={data} />
      </SectionCard>
    </WorkspaceShell>
  );
}

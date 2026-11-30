import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext';
import ReleaseImpactPanel from '../../components/cards/ReleaseImpactPanel';
import SectionCard from '../../components/ui/SectionCard';
import WorkspaceShell from '../../components/ui/WorkspaceShell';
import { computeReleaseImpact } from '../../metrics/releaseCorrelation';

/**
 * Releases workspace (P1 placeholder). Phase 4 adds the timeline, frequency,
 * and adoption-curve views around the existing impact panel.
 */
export default function ReleasesWorkspace() {
  const {
    extension,
    releases,
    releasesLoading,
    currentInstalls,
    currentDownloads,
    lastDataPointMs,
  } = useExtensionWorkspace();

  const impacts = computeReleaseImpact(
    releases,
    currentInstalls,
    currentDownloads,
    lastDataPointMs
  );

  return (
    <WorkspaceShell>
      <SectionCard
        title="Release impact"
        description="Installs gained during each release window, measured up to the latest collected point."
      >
        {releasesLoading ? (
          <p role="status">Loading release data…</p>
        ) : (
          <ReleaseImpactPanel impacts={impacts} githubRepo={extension.githubRepo} />
        )}
      </SectionCard>
    </WorkspaceShell>
  );
}

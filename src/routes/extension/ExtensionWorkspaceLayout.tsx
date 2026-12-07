import { Outlet, useLocation, useParams } from 'react-router-dom';
import { useRegistry } from '../../contexts/RegistryContext';
import { useExtensionData } from '../../hooks/useExtensionData';
import { useReleaseData } from '../../hooks/useReleaseData';
import { useEvents } from '../../hooks/useEvents';
import { useMonthlyRollups } from '../../hooks/useMonthlyRollups';
import { useContributors } from '../../hooks/useContributors';
import { useRangeParam } from '../../hooks/useRangeParam';
import { buildExtensionWorkspaceValue } from '../../utils/extensionWorkspaceValue';
import { ExtensionWorkspaceContext } from '../../contexts/ExtensionWorkspaceContext';
import { getWorkspaceByPath, matchExtensionRoute } from '../workspaces';
import ExtensionHeader from '../../components/layout/ExtensionHeader';
import WorkspaceHeader from '../../components/layout/WorkspaceHeader';
import WorkspaceShell from '../../components/ui/WorkspaceShell';

function ExtensionWorkspaceSkeleton() {
  return (
    <div className="detail-skeleton" role="status" aria-label="Loading extension data">
      <div className="detail-skeleton__header">
        <div className="detail-skeleton__icon" />
        <div className="detail-skeleton__title" />
      </div>
      <div className="workspace-nav-skeleton" aria-hidden="true">
        <div className="detail-skeleton__stat" />
        <div className="detail-skeleton__stat" />
        <div className="detail-skeleton__stat" />
      </div>
      <div className="detail-skeleton__stats">
        <div className="detail-skeleton__stat" />
        <div className="detail-skeleton__stat" />
        <div className="detail-skeleton__stat" />
        <div className="detail-skeleton__stat" />
      </div>
      <div className="detail-skeleton__chart" />
      <div className="detail-skeleton__chart" style={{ animationDelay: '0.3s' }} />
      <div className="detail-skeleton__chart" style={{ animationDelay: '0.4s' }} />
    </div>
  );
}

/**
 * Shared shell for every `/extension/:extensionId/*` workspace.
 *
 * Loads the registry entry plus the core data files exactly once, renders the
 * extension header and the active workspace header, and exposes everything
 * through `ExtensionWorkspaceContext`. Loading, error, unknown-extension, and
 * no-data states are handled here so no workspace has to duplicate them.
 */
export default function ExtensionWorkspaceLayout() {
  const { extensionId = '' } = useParams<{ extensionId: string }>();
  const location = useLocation();
  const workspacePath = matchExtensionRoute(location.pathname)?.workspacePath ?? '';
  const workspace = getWorkspaceByPath(workspacePath);
  const { range } = useRangeParam();

  const {
    all: extensions,
    loading: extensionsLoading,
    error: extensionsError,
  } = useRegistry();
  const { data, loading: dataLoading, error: dataError } = useExtensionData(extensionId);
  const { releases, loading: releasesLoading } = useReleaseData(extensionId);
  const { events } = useEvents();
  const { rollups, loading: rollupsLoading } = useMonthlyRollups(extensionId);
  const { snapshot: contributors, loading: contributorsLoading } =
    useContributors(extensionId);

  const extension = extensions.find((candidate) => candidate.id === extensionId);
  const workspaceValue = buildExtensionWorkspaceValue({
    extension,
    data,
    releases,
    events,
    rollups,
    releasesLoading,
    rollupsLoading,
    contributors,
    contributorsLoading,
    range,
  });

  // Wait for the registry first so we never flash "Extension not found"
  // while the registry is still loading.
  if (extensionsLoading || dataLoading) {
    return <ExtensionWorkspaceSkeleton />;
  }

  if (extensionsError) {
    return (
      <div className="error" role="alert">
        <span>{extensionsError}</span>
      </div>
    );
  }

  if (!extension) {
    return (
      <div className="not-found">
        <span>Extension not found</span>
      </div>
    );
  }

  if (dataError) {
    return (
      <div className="error" role="alert">
        <span>{dataError}</span>
      </div>
    );
  }

  if (data.length === 0 || !workspaceValue) {
    return (
      <WorkspaceShell>
        <p>No data yet — the collector hasn&apos;t run yet.</p>
      </WorkspaceShell>
    );
  }

  return (
    <div className="extension-workspace">
      <ExtensionHeader extension={extension} />
      {workspace && <WorkspaceHeader workspace={workspace} />}
      <ExtensionWorkspaceContext.Provider value={workspaceValue}>
        <Outlet />
      </ExtensionWorkspaceContext.Provider>
    </div>
  );
}

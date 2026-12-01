import { lazy, Suspense, type ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useLocation } from 'react-router-dom';
import App from '../App';
import Layout from '../components/Layout';
import Landing from './Landing';
import DiscoverResults from './DiscoverResults';
import Overview from './Overview';
import NotFound from './NotFound';
import ErrorBoundary from '../components/ui/ErrorBoundary';
import ExtensionWorkspaceLayout from './extension/ExtensionWorkspaceLayout';
import type { WorkspaceDefinition, WorkspaceId } from './workspaces';
import { WORKSPACES } from './workspaces';

/**
 * Every extension workspace is a separate chunk (P9-01). The initial route
 * loads the shell plus one workspace instead of all seven chart bundles, and
 * Recharts stays in the shared vendor chunk that all of them reuse.
 */
const WORKSPACE_COMPONENTS: Record<WorkspaceId, ComponentType> = {
  overview: lazy(() => import('./workspaces/OverviewWorkspace')),
  growth: lazy(() => import('./workspaces/GrowthWorkspace')),
  releases: lazy(() => import('./workspaces/ReleasesWorkspace')),
  forecasts: lazy(() => import('./workspaces/ForecastingWorkspace')),
  benchmarks: lazy(() => import('./workspaces/BenchmarksWorkspace')),
  github: lazy(() => import('./workspaces/GithubWorkspace')),
  insights: lazy(() => import('./workspaces/InsightsWorkspace')),
};

/**
 * One workspace route: an error boundary scoped to the workspace, plus the
 * Suspense fallback shown while its chunk loads. The boundary is keyed by the
 * pathname so navigating to another workspace clears a previous failure.
 */
function WorkspaceRoute({ workspace }: { workspace: WorkspaceDefinition }) {
  const { pathname } = useLocation();
  const Workspace = WORKSPACE_COMPONENTS[workspace.id];

  return (
    <ErrorBoundary key={pathname} label={workspace.label}>
      <Suspense
        fallback={
          <div className="workspace-loading" role="status">
            Loading {workspace.label.toLowerCase()}…
          </div>
        }
      >
        <Workspace />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Legacy `/extension/:id` deep links redirect to the overview workspace and
 * keep the current query string (`?range=`). `replace` keeps browser Back from
 * bouncing between the two URLs.
 */
function ExtensionIndexRedirect() {
  const { search } = useLocation();
  return <Navigate to={`overview${search}`} replace />;
}

/** Router table. Kept out of `main.tsx` so tests can mount it without booting. */
export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Landing /> },
      { path: 'discover/:username', element: <DiscoverResults /> },
      {
        element: <Layout />,
        children: [
          { path: 'overview', element: <Overview /> },
          {
            path: 'extension/:extensionId',
            element: <ExtensionWorkspaceLayout />,
            children: [
              { index: true, element: <ExtensionIndexRedirect /> },
              ...WORKSPACES.map((workspace): RouteObject => ({
                path: workspace.path,
                element: <WorkspaceRoute workspace={workspace} />,
              })),
            ],
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];


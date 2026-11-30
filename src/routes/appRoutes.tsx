import type { ReactElement } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate, useLocation } from 'react-router-dom';
import App from '../App';
import Layout from '../components/Layout';
import Landing from './Landing';
import DiscoverResults from './DiscoverResults';
import Overview from './Overview';
import NotFound from './NotFound';
import ExtensionWorkspaceLayout from './extension/ExtensionWorkspaceLayout';
import OverviewWorkspace from './workspaces/OverviewWorkspace';
import GrowthWorkspace from './workspaces/GrowthWorkspace';
import ReleasesWorkspace from './workspaces/ReleasesWorkspace';
import ForecastingWorkspace from './workspaces/ForecastingWorkspace';
import BenchmarksWorkspace from './workspaces/BenchmarksWorkspace';
import GithubWorkspace from './workspaces/GithubWorkspace';
import InsightsWorkspace from './workspaces/InsightsWorkspace';
import type { WorkspaceId } from './workspaces';
import { WORKSPACES } from './workspaces';

const WORKSPACE_ELEMENTS: Record<WorkspaceId, ReactElement> = {
  overview: <OverviewWorkspace />,
  growth: <GrowthWorkspace />,
  releases: <ReleasesWorkspace />,
  forecasts: <ForecastingWorkspace />,
  benchmarks: <BenchmarksWorkspace />,
  github: <GithubWorkspace />,
  insights: <InsightsWorkspace />,
};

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
              ...WORKSPACES.map((workspace) => ({
                path: workspace.path,
                element: WORKSPACE_ELEMENTS[workspace.id],
              })),
            ],
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];

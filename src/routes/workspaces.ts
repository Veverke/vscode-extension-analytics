/**
 * Workspace metadata — the single source of truth for extension-workspace
 * navigation.
 *
 * Frozen by Phase 0 (see `docs/decisions/p0-discovery-and-decisions.md` §3.2).
 * Sidebar, breadcrumbs, quick links, and tests all read from `WORKSPACES`; no
 * component may hardcode a workspace label, path, icon, or goal.
 */

/** Stable identifier of an extension workspace. Also the `path` segment. */
export type WorkspaceId =
  | 'overview'
  | 'growth'
  | 'releases'
  | 'forecasts'
  | 'benchmarks'
  | 'github'
  | 'insights';

/** One entry of the extension workspace navigation. */
export interface WorkspaceDefinition {
  id: WorkspaceId;
  /** Path segment relative to `/extension/:extensionId/`. */
  path: string;
  label: string;
  icon: string;
  /** The question this workspace answers. */
  goal: string;
  description: string;
}

export const WORKSPACES: WorkspaceDefinition[] = [
  {
    id: 'overview',
    path: 'overview',
    label: 'Overview',
    icon: '🏠',
    goal: 'How is my extension doing today?',
    description: 'Health score, key KPIs, and top insights.',
  },
  {
    id: 'growth',
    path: 'growth',
    label: 'Growth',
    icon: '📈',
    goal: 'How fast am I growing?',
    description: 'Install history, velocity, cohorts, milestones, and spikes.',
  },
  {
    id: 'releases',
    path: 'releases',
    label: 'Releases',
    icon: '🚀',
    goal: 'Which releases created growth?',
    description:
      'Installs/downloads trends, impact ranking, timeline, cadence, and adoption curves.',
  },
  {
    id: 'forecasts',
    path: 'forecasts',
    label: 'Forecasting',
    icon: '🔮',
    goal: 'Where am I headed?',
    description: 'Forecast cone, confidence bands, and goal prediction.',
  },
  {
    id: 'benchmarks',
    path: 'benchmarks',
    label: 'Benchmarks',
    icon: '🏁',
    goal: 'How do I compare to others?',
    description: 'Percentiles, positioning, and category leaderboards.',
  },
  {
    id: 'github',
    path: 'github',
    label: 'GitHub',
    icon: '🐙',
    goal: 'Is community activity generating installs?',
    description: 'Stars, contributions, correlation, and burst signals.',
  },
  {
    id: 'insights',
    path: 'insights',
    label: 'Insights',
    icon: '💡',
    goal: 'Explain the data for me.',
    description: 'Lifecycle, spike investigations, waterfalls, and insight feed.',
  },
];

/** Workspace rendered when an extension route has no explicit workspace. */
export const DEFAULT_WORKSPACE_PATH = 'overview';

/** Looks a workspace up by its path segment (e.g. `growth`). */
export function getWorkspaceByPath(
  path: string | undefined
): WorkspaceDefinition | undefined {
  if (!path) return undefined;
  return WORKSPACES.find((workspace) => workspace.path === path);
}

/**
 * Builds the href for an extension workspace, preserving the current query
 * string (the `?range=` selection must survive workspace navigation).
 */
export function extensionWorkspaceHref(
  extensionId: string,
  workspacePath: string,
  search = ''
): string {
  const normalizedSearch = search && !search.startsWith('?') ? `?${search}` : search;
  return `/extension/${encodeURIComponent(extensionId)}/${workspacePath}${normalizedSearch}`;
}

/** Result of matching a router pathname against the extension route shape. */
export interface ExtensionRouteMatch {
  extensionId: string;
  /** Workspace path segment, or an empty string when none is present. */
  workspacePath: string;
}

const EXTENSION_ROUTE_PATTERN = /^\/extension\/([^/]+)(?:\/([^/]+))?\/?$/;

/**
 * Parses `/extension/:extensionId[/:workspacePath]` from a location pathname.
 * Returns `null` for any other route so the shell can fall back to the
 * portfolio sidebar.
 */
export function matchExtensionRoute(pathname: string): ExtensionRouteMatch | null {
  const match = EXTENSION_ROUTE_PATTERN.exec(pathname);
  if (!match) return null;
  try {
    return {
      extensionId: decodeURIComponent(match[1]),
      workspacePath: match[2] ? decodeURIComponent(match[2]) : '',
    };
  } catch {
    return null;
  }
}

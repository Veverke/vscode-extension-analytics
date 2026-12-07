import { createContext, useContext } from 'react';
import type { ReferenceLineProps } from 'recharts';
import type {
  DataPoint,
  EventAnnotation,
  ExtensionEntry,
  GitHubContributorsSnapshot,
  MonthlyRollup,
  ReleaseEntry,
} from '../types/schema';
import type { MetricClock, RangeKey } from '../types/analytics';

/**
 * Everything an extension workspace needs, loaded exactly once by
 * `ExtensionWorkspaceLayout`. Switching workspaces only swaps the `<Outlet>`,
 * so no core data is fetched twice.
 */
export interface ExtensionWorkspaceValue {
  extension: ExtensionEntry;
  data: DataPoint[];
  releases: ReleaseEntry[];
  events: EventAnnotation[];
  rollups: MonthlyRollup[];
  releasesLoading: boolean;
  rollupsLoading: boolean;
  /**
   * Latest per-contributor snapshot (`contributors.json`), or `null` until the
   * collector has written it.
   */
  contributors: GitHubContributorsSnapshot | null;
  contributorsLoading: boolean;
  /** Injectable "now" — the latest collected sample, never wall-clock time. */
  clock: MetricClock;
  currentInstalls: number;
  currentDownloads: number | null;
  /** Epoch ms of the latest collected point. */
  lastDataPointMs: number;
  /** Release/event annotation lines shared by every chart. */
  annotations: ReferenceLineProps[];
  /** Selected `?range=` value. */
  range: RangeKey;
}

export const ExtensionWorkspaceContext =
  createContext<ExtensionWorkspaceValue | null>(null);

/** Throws when a workspace is rendered outside `ExtensionWorkspaceLayout`. */
export function useExtensionWorkspace(): ExtensionWorkspaceValue {
  const value = useContext(ExtensionWorkspaceContext);
  if (!value) {
    throw new Error(
      'useExtensionWorkspace must be used inside ExtensionWorkspaceLayout'
    );
  }
  return value;
}

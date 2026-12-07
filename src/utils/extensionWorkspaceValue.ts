import type {
  DataPoint,
  EventAnnotation,
  ExtensionEntry,
  GitHubContributorsSnapshot,
  MonthlyRollup,
  ReleaseEntry,
} from '../types/schema';
import type { RangeKey } from '../types/analytics';
import type { ExtensionWorkspaceValue } from '../contexts/ExtensionWorkspaceContext';
import { buildEventReferenceLines } from '../components/annotations/EventAnnotation';
import { createMetricClock } from './metricClock';

/** Raw inputs available in `ExtensionWorkspaceLayout` before derivation. */
export interface ExtensionWorkspaceInput {
  extension: ExtensionEntry | undefined;
  data: DataPoint[];
  releases: ReleaseEntry[];
  events: EventAnnotation[];
  rollups: MonthlyRollup[];
  releasesLoading: boolean;
  rollupsLoading: boolean;
  /** Optional so tests and non-GitHub workspaces do not have to supply it. */
  contributors?: GitHubContributorsSnapshot | null;
  contributorsLoading?: boolean;
  range: RangeKey;
}

/**
 * Pure derivation of the workspace context value. Returns `null` when there is
 * no extension or no data yet, so the layout can render its not-found /
 * no-data states instead of fabricating an empty workspace.
 */
export function buildExtensionWorkspaceValue(
  input: ExtensionWorkspaceInput
): ExtensionWorkspaceValue | null {
  if (!input.extension || input.data.length === 0) return null;

  const latest = input.data[input.data.length - 1];
  const lastDataPointMs = Date.parse(latest.ts);
  const clock = createMetricClock(input.data);

  return {
    extension: input.extension,
    data: input.data,
    releases: input.releases,
    events: input.events,
    rollups: input.rollups,
    releasesLoading: input.releasesLoading,
    rollupsLoading: input.rollupsLoading,
    contributors: input.contributors ?? null,
    contributorsLoading: input.contributorsLoading ?? false,
    clock,
    currentInstalls: latest.marketplace.installs,
    currentDownloads: latest.openVsx?.downloads ?? null,
    lastDataPointMs: Number.isFinite(lastDataPointMs) ? lastDataPointMs : clock.asOfMs,
    annotations: buildEventReferenceLines(input.events, input.releases),
    range: input.range,
  };
}

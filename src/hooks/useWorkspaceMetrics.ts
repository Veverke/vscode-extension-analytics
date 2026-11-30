import { useMemo } from 'react';
import type { DataPoint, ReleaseEntry } from '../types/schema';
import type { HealthScore, MetricClock, Milestone } from '../types/analytics';
import { computeHealthScore } from '../metrics/healthScore';
import { computeMomentumGauge, type MomentumGaugeValue } from '../metrics/momentumGauge';
import {
  computeMilestones,
  countReachedMilestones,
  nextMilestone,
} from '../metrics/milestones';
import {
  changeBetween,
  changePerDay,
  installSeries,
  MS_PER_DAY,
  MS_PER_HOUR,
  relativeGrowth,
  valueAtOrBefore,
} from '../metrics/stats';

/**
 * Metrics every extension workspace needs, computed once per data/range change.
 *
 * The pure `buildWorkspaceMetrics` keeps the hooks thin and lets tests assert
 * exact values without React. Nothing here fetches: the workspace layout already
 * loaded the data, and components must not derive hidden state.
 */

export interface WorkspaceMetricsInput {
  data: readonly DataPoint[];
  releases?: readonly ReleaseEntry[];
  clock: MetricClock;
}

export interface WorkspaceMetrics {
  health: HealthScore;
  momentum: MomentumGaugeValue;
  milestones: Milestone[];
  /** Next unreached target, or `null` when every target is reached. */
  nextMilestone: Milestone | null;
  /** How many install targets have been crossed. */
  reachedMilestones: number;
  /** Install growth over the last 30 days, e.g. `0.12` for +12 %; `null` when unknown. */
  growth30d: number | null;
  /** Absolute installs gained over the last 30 days; `null` when no 30-day window exists. */
  installsGain30d: number | null;
  /** Mean installs/day over the last 30 days; `null` when no complete window exists. */
  installsPerDay30d: number | null;
  /** Mean installs/day over the 30 days before that; `null` when no complete window exists. */
  priorInstallsPerDay30d: number | null;
  /**
   * Change in installs/day between the recent and prior 30-day windows
   * (`recent − prior`). Positive means growth is speeding up.
   */
  acceleration: number | null;
}

/** Recovers the wall-clock "now" from the workspace clock (never re-reads the system time). */
export function metricNowMs(clock: MetricClock): number {
  return clock.asOfMs + clock.hoursSinceLatestPoint * MS_PER_HOUR;
}

/** Pure builder for `useWorkspaceMetrics`. */
export function buildWorkspaceMetrics(input: WorkspaceMetricsInput): WorkspaceMetrics {
  const releases = input.releases ?? [];
  const { data, clock } = input;

  const milestones = computeMilestones(data);
  const series = installSeries(data);
  const asOfMs = clock.asOfMs;
  const baselineMs = asOfMs - 30 * MS_PER_DAY;
  const priorBaselineMs = asOfMs - 60 * MS_PER_DAY;
  const baseline = valueAtOrBefore(series, baselineMs);
  const latest = valueAtOrBefore(series, asOfMs);
  const installsPerDay30d = changePerDay(series, baselineMs, asOfMs);
  const priorInstallsPerDay30d = changePerDay(series, priorBaselineMs, baselineMs);

  return {
    health: computeHealthScore(data, { releases, clock }),
    momentum: computeMomentumGauge([...data], metricNowMs(clock)),
    milestones,
    nextMilestone: nextMilestone(milestones),
    reachedMilestones: countReachedMilestones(milestones),
    growth30d:
      baseline !== null && latest !== null ? relativeGrowth(baseline, latest) : null,
    installsGain30d: changeBetween(series, baselineMs, asOfMs),
    installsPerDay30d,
    priorInstallsPerDay30d,
    acceleration:
      installsPerDay30d !== null && priorInstallsPerDay30d !== null
        ? installsPerDay30d - priorInstallsPerDay30d
        : null,
  };
}

/** Memoized workspace metrics for the active extension. */
export function useWorkspaceMetrics(input: WorkspaceMetricsInput): WorkspaceMetrics {
  return useMemo(
    () => buildWorkspaceMetrics(input),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input.data, input.releases, input.clock]
  );
}

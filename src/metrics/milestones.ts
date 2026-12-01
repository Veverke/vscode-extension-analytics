import type { Milestone } from '../types/analytics';
import type { DataPoint } from '../types/schema';
import { installSeries, MS_PER_DAY } from './stats';

/**
 * Install milestones shared by the Overview (next-target progress) and the
 * Growth workspace (milestone velocity timeline). Defined by P0 §5.4.
 */
export const MILESTONE_TARGETS: readonly number[] = Object.freeze([
  100, 500, 1_000, 5_000, 10_000, 25_000, 50_000,
]);

/**
 * Computes when each install target was crossed.
 *
 * Crossings are **interpolated** between the two surrounding samples instead of
 * snapping to the next sample, so a 6-hour collection cadence does not make a
 * milestone look hours late. The running maximum of installs is used so a
 * marketplace correction (a downward dip) can neither produce a second crossing
 * nor a negative interpolation ratio.
 *
 * @param data - Time series; order does not matter (sorted internally).
 * @param targets - Targets to evaluate; defaults to `MILESTONE_TARGETS`.
 * @returns One entry per target, ascending. Empty series → every target
 *   unreached with `progressPct: 0`.
 */
export function computeMilestones(
  data: readonly DataPoint[],
  targets: readonly number[] = MILESTONE_TARGETS
): Milestone[] {
  const series = installSeries(data);
  if (series.length === 0) {
    return targets.map((target) => ({ target, reached: false, progressPct: 0 }));
  }

  // Running maximum: a correction cannot "un-cross" a milestone.
  const runningMax: number[] = [];
  let max = Number.NEGATIVE_INFINITY;
  for (const point of series) {
    max = Math.max(max, point.value);
    runningMax.push(max);
  }

  const latestInstalls = runningMax[runningMax.length - 1];
  const startMs = series[0].ms;

  return targets.map((target) => {
    const index = runningMax.findIndex((value) => value >= target);

    if (index === -1) {
      return {
        target,
        reached: false,
        progressPct: Math.min(100, (latestInstalls / target) * 100),
      };
    }

    if (index === 0) {
      return {
        target,
        reached: true,
        crossedAt: new Date(series[0].ms).toISOString(),
        daysFromStart: 0,
        progressPct: 100,
      };
    }

    const previousValue = runningMax[index - 1];
    const currentValue = runningMax[index];
    const span = currentValue - previousValue;
    const ratio = span > 0 ? (target - previousValue) / span : 1;
    const crossedAtMs = series[index - 1].ms + ratio * (series[index].ms - series[index - 1].ms);

    return {
      target,
      reached: true,
      crossedAt: new Date(crossedAtMs).toISOString(),
      daysFromStart: (crossedAtMs - startMs) / MS_PER_DAY,
      progressPct: 100,
    };
  });
}

/**
 * The next target that has not been reached yet, or `null` when every target is
 * reached (or no targets are configured).
 */
export function nextMilestone(milestones: readonly Milestone[]): Milestone | null {
  for (const milestone of milestones) {
    if (!milestone.reached) return milestone;
  }
  return null;
}

/** How many of the supplied milestones have been reached. */
export function countReachedMilestones(milestones: readonly Milestone[]): number {
  return milestones.reduce((count, milestone) => (milestone.reached ? count + 1 : count), 0);
}

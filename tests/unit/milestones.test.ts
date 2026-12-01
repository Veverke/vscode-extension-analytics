import { describe, expect, it } from 'vitest';
import {
  computeMilestones,
  countReachedMilestones,
  MILESTONE_TARGETS,
  nextMilestone,
} from '../../src/metrics/milestones';
import { makePoint, isoAfter } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';

function dayIso(day: number): string {
  return isoAfter(START, day * 24);
}

describe('computeMilestones', () => {
  it('exposes the documented target ladder', () => {
    expect(MILESTONE_TARGETS).toEqual([100, 500, 1_000, 5_000, 10_000, 25_000, 50_000]);
  });

  it('returns every target unreached with zero progress for an empty series', () => {
    const milestones = computeMilestones([]);
    expect(milestones).toHaveLength(MILESTONE_TARGETS.length);
    for (const milestone of milestones) {
      expect(milestone.reached).toBe(false);
      expect(milestone.progressPct).toBe(0);
    }
  });

  it('marks a target already met by the first sample as crossed at the start', () => {
    const data = [makePoint(dayIso(0), { installs: 120 })];
    const [milestone] = computeMilestones(data, [100]);

    expect(milestone).toEqual({
      target: 100,
      reached: true,
      crossedAt: dayIso(0),
      daysFromStart: 0,
      progressPct: 100,
    });
  });

  it('interpolates the crossing time between the surrounding samples', () => {
    const data = [
      makePoint(dayIso(0), { installs: 100 }),
      makePoint(dayIso(1), { installs: 200 }),
    ];
    const [milestone] = computeMilestones(data, [150]);

    expect(milestone.reached).toBe(true);
    // 150 sits exactly halfway between 100 (day 0) and 200 (day 1).
    expect(milestone.crossedAt).toBe(isoAfter(START, 12));
    expect(milestone.daysFromStart).toBeCloseTo(0.5, 6);
    expect(milestone.progressPct).toBe(100);
  });

  it('reports partial progress toward a target that has not been reached', () => {
    const data = [makePoint(dayIso(0), { installs: 150 }), makePoint(dayIso(2), { installs: 300 })];
    const [milestone] = computeMilestones(data, [1_000]);

    expect(milestone.reached).toBe(false);
    expect(milestone.progressPct).toBeCloseTo(30, 6);
    expect(milestone.crossedAt).toBeUndefined();
  });

  it('uses the running maximum so a downward correction cannot un-cross a milestone', () => {
    const data = [
      makePoint(dayIso(0), { installs: 100 }),
      makePoint(dayIso(1), { installs: 1_000 }),
      makePoint(dayIso(2), { installs: 400 }),
    ];
    const [milestone] = computeMilestones(data, [600]);

    expect(milestone.reached).toBe(true);
    // 600 is reached on the way from 100 to 1,000 — never on the later dip.
    const crossedMs = Date.parse(milestone.crossedAt as string);
    expect(crossedMs).toBeGreaterThan(Date.parse(dayIso(0)));
    expect(crossedMs).toBeLessThan(Date.parse(dayIso(1)));
  });

  it('sorts an out-of-order series before measuring', () => {
    const data = [
      makePoint(dayIso(2), { installs: 300 }),
      makePoint(dayIso(0), { installs: 100 }),
      makePoint(dayIso(1), { installs: 200 }),
    ];
    const [milestone] = computeMilestones(data, [250]);

    expect(milestone.reached).toBe(true);
    expect(milestone.daysFromStart).toBeCloseTo(1.5, 6);
  });

  it('returns one entry per supplied target, in the supplied order', () => {
    const data = [makePoint(dayIso(0), { installs: 600 })];
    const milestones = computeMilestones(data, [100, 1_000, 500]);

    expect(milestones.map((milestone) => milestone.target)).toEqual([100, 1_000, 500]);
    expect(milestones.map((milestone) => milestone.reached)).toEqual([true, false, true]);
  });

  it('ignores samples without a parsable timestamp', () => {
    const data = [
      { ...makePoint('not-a-date', { installs: 10_000 }), ts: 'not-a-date' },
      makePoint(dayIso(0), { installs: 200 }),
    ];
    const milestones = computeMilestones(data, [100]);

    expect(milestones[0].reached).toBe(true);
    expect(milestones[0].crossedAt).toBe(dayIso(0));
  });
});

describe('nextMilestone', () => {
  it('returns the first unreached target', () => {
    const milestones = computeMilestones(
      [makePoint(dayIso(0), { installs: 1_200 })],
      [100, 1_000, 5_000, 10_000]
    );
    expect(nextMilestone(milestones)).toMatchObject({ target: 5_000, reached: false });
  });

  it('returns null when every target is reached', () => {
    const milestones = computeMilestones([makePoint(dayIso(0), { installs: 100_000 })], [100, 1_000]);
    expect(nextMilestone(milestones)).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(nextMilestone([])).toBeNull();
  });
});

describe('countReachedMilestones', () => {
  it('counts reached targets only', () => {
    const milestones = computeMilestones(
      [makePoint(dayIso(0), { installs: 1_200 })],
      [100, 500, 1_000, 5_000]
    );
    expect(countReachedMilestones(milestones)).toBe(3);
    expect(countReachedMilestones([])).toBe(0);
  });
});

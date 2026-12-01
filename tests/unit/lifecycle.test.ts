import { describe, expect, it } from 'vitest';
import {
  classifyLifecycle,
  LIFECYCLE_RECOMMENDATIONS,
  LIFECYCLE_STAGE_LABELS,
  LIFECYCLE_STAGE_ORDER,
  LIFECYCLE_THRESHOLDS,
} from '../../src/metrics/lifecycle';
import { createMetricClock } from '../../src/utils/metricClock';
import type { DataPoint, ReleaseEntry } from '../../src/types/schema';
import { isoAfter, makePoint, makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';

function dayIso(day: number): string {
  return isoAfter(START, day * 24);
}

/**
 * Builds a daily series from per-day install gains, so a test can describe the
 * shape it needs ("grow 23/day for 170 days, then slip 0.5/day") instead of
 * hand-computing cumulative counts.
 */
function seriesFromGains(
  gains: readonly number[],
  options: { startInstalls?: number; rating?: number; ratingCount?: number } = {}
): DataPoint[] {
  const { startInstalls = 1_000, rating = 4.6, ratingCount = 12 } = options;
  let installs = startInstalls;
  const points: DataPoint[] = [makePoint(dayIso(0), { installs, rating, ratingCount })];

  gains.forEach((gain, index) => {
    installs += gain;
    points.push(makePoint(dayIso(index + 1), { installs, rating, ratingCount }));
  });

  return points;
}

/** Repeats `value` `count` times — reads as "10/day for 40 days". */
function repeat(value: number, count: number): number[] {
  return Array.from({ length: count }, () => value);
}

/** Fresh clock: "now" is the latest sample, so recency does not distort momentum. */
function freshClock(data: readonly DataPoint[]) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts));
}

function release(version: string, day: number): ReleaseEntry {
  return { version, publishedAt: dayIso(day), installsAtRelease: 0, downloadsAtRelease: null };
}

describe('lifecycle thresholds and labels', () => {
  it('documents every stage in the display order', () => {
    expect(LIFECYCLE_STAGE_ORDER).toEqual(['discovery', 'growth', 'expansion', 'maturity', 'decline']);
    expect(Object.keys(LIFECYCLE_STAGE_LABELS)).toEqual([...LIFECYCLE_STAGE_ORDER, 'unknown']);
    expect(Object.keys(LIFECYCLE_RECOMMENDATIONS)).toHaveLength(LIFECYCLE_STAGE_ORDER.length + 1);
  });

  it('freezes the thresholds in one config object (P0 §5.11)', () => {
    expect(Object.isFrozen(LIFECYCLE_THRESHOLDS)).toBe(true);
    expect(LIFECYCLE_THRESHOLDS.minHistoryDays).toBe(30);
    expect(LIFECYCLE_THRESHOLDS.discoveryMaxAgeDays).toBe(90);
  });
});

describe('classifyLifecycle — not classifiable', () => {
  it('names no stage with less than the documented minimum history', () => {
    const data = makeSeries({ count: 20, startIso: START, installsAt: 2_000, installsStep: 40 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('unknown');
    expect(result.label).toBe('Unknown');
    expect(result.stageIndex).toBe(-1);
    expect(result.insufficientHistory).toBe(true);
    expect(result.confidence).toBe('low');
    expect(result.explanation).toContain('only 19 days of history are collected');
    expect(result.explanation).toContain(`${LIFECYCLE_THRESHOLDS.minHistoryDays} are required`);
    expect(result.evidence.some((line) => line.includes('At least 30 days'))).toBe(true);
    expect(result.recommendedAction).toBe(LIFECYCLE_RECOMMENDATIONS.unknown);
  });

  it('handles an empty series without inventing a stage', () => {
    const result = classifyLifecycle({ data: [] });

    expect(result.stage).toBe('unknown');
    expect(result.insufficientHistory).toBe(true);
    expect(result.historyDays).toBe(0);
    expect(result.dataPoints).toBe(0);
    expect(result.signals).toEqual([]);
  });

  it('reports contradicting signals as unknown instead of picking a stage', () => {
    // Net-zero 90-day slope (so neither Growth nor Decline), installs below the
    // extension's own P70, and a flat final week (no momentum to band).
    const data = seriesFromGains([
      ...repeat(0, 20),
      ...repeat(10, 40),
      ...repeat(-10, 40),
      ...repeat(0, 10),
    ]);
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('unknown');
    expect(result.insufficientHistory).toBe(false);
    expect(result.stageIndex).toBe(-1);
    expect(result.explanation).toContain('disagree');
    expect(result.evidence).toContain(
      'No stage rule matched: the measured signals point in different directions.'
    );
    expect(result.signals).toHaveLength(6);
    expect(new Set(result.evidence).size).toBe(result.evidence.length);
  });
});

describe('classifyLifecycle — discovery', () => {
  it('classifies a young listing as Discovery even when it grows', () => {
    const data = seriesFromGains(repeat(10, 60), { startInstalls: 900 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('discovery');
    expect(result.stageIndex).toBe(0);
    expect(result.label).toBe('Discovery');
    expect(result.explanation).toContain('Discovery');
    expect(result.recommendedAction).toBe(LIFECYCLE_RECOMMENDATIONS.discovery);
  });

  it('classifies a long but tiny install base as Discovery', () => {
    const data = seriesFromGains(repeat(2, 130), { startInstalls: 100 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('discovery');
    expect(result.insufficientHistory).toBe(false);
    expect(result.evidence.some((line) => line.startsWith('Install base:'))).toBe(true);
  });
});

describe('classifyLifecycle — growth', () => {
  it('classifies steady growth and lists the measured evidence', () => {
    const data = seriesFromGains(repeat(10, 130), { startInstalls: 1_000 });
    const result = classifyLifecycle({
      data,
      releases: [release('1.4.0', 120)],
      clock: freshClock(data),
    });

    expect(result.stage).toBe('growth');
    expect(result.stageIndex).toBe(1);
    expect(result.label).toBe('Growth');
    expect(result.confidence).toBe('high');
    expect(result.explanation).toMatch(/^Growth because \d+ supporting signals? agree/);
    expect(result.evidence).toEqual(
      expect.arrayContaining([
        'History covers 130 days across 131 collected samples.',
        '90-day install slope: +10.0 installs/day.',
        'Own 70th-percentile install count: 1,910.',
      ])
    );
    expect(result.signals.map((signal) => signal.id)).toEqual([
      'momentum',
      'releases',
      'installs',
      'acceleration',
      'stars',
      'rating',
    ]);
    expect(result.signals.find((signal) => signal.id === 'stars')?.detail).toBe('no GitHub channel');
    expect(result.recommendedAction).toBe(LIFECYCLE_RECOMMENDATIONS.growth);
  });

  it('has evidence for every stage that names one', () => {
    const data = seriesFromGains(repeat(10, 130), { startInstalls: 1_000 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.evidence.length).toBeGreaterThan(2);
    expect(result.evidence.every((line) => line.trim().length > 0)).toBe(true);
    expect(result.evidence.at(-1)).toMatch(/\.$/);
  });

  it('never repeats a line and states momentum exactly once', () => {
    const data = seriesFromGains(repeat(10, 130), { startInstalls: 1_000 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    // Each signal is rendered once: duplicate evidence makes the list look longer
    // without adding information, and hides a signal that is genuinely missing.
    expect(new Set(result.evidence).size).toBe(result.evidence.length);
    expect(result.evidence.filter((line) => line.startsWith('Momentum: '))).toHaveLength(1);
    expect(result.evidence.filter((line) => line.startsWith('Install base: '))).toHaveLength(1);
  });
});

describe('classifyLifecycle — expansion', () => {
  it('classifies a high install base that is still growing but decelerating', () => {
    const data = seriesFromGains([...repeat(20, 90), ...repeat(5, 30)], { startInstalls: 1_000 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('expansion');
    expect(result.stageIndex).toBe(2);
    expect(result.signals.find((signal) => signal.id === 'acceleration')?.detail).toContain(
      'installs/day vs the prior window'
    );
    expect(result.signals.find((signal) => signal.id === 'acceleration')?.supportsStage).toBe(true);
  });
});

describe('classifyLifecycle — maturity', () => {
  it('classifies a settled install base with low daily variation', () => {
    const data = seriesFromGains([...repeat(23, 170), ...repeat(-0.5, 30)], {
      startInstalls: 1_000,
    });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('maturity');
    expect(result.stageIndex).toBe(3);
    expect(result.label).toBe('Maturity');
    expect(result.signals.find((signal) => signal.id === 'momentum')?.detail).toContain(
      '/100 (Stable)'
    );
    expect(result.recommendedAction).toBe(LIFECYCLE_RECOMMENDATIONS.maturity);
  });
});

describe('classifyLifecycle — decline', () => {
  it('classifies a shrinking install base', () => {
    const data = seriesFromGains(repeat(-8, 120), { startInstalls: 5_000 });
    const result = classifyLifecycle({ data, clock: freshClock(data) });

    expect(result.stage).toBe('decline');
    expect(result.stageIndex).toBe(4);
    expect(result.label).toBe('Decline');
    expect(result.explanation).toContain('Decline');
    expect(result.recommendedAction).toBe(LIFECYCLE_RECOMMENDATIONS.decline);
  });

  it('supports a decline claim with a negative acceleration signal', () => {
    const data = seriesFromGains([...repeat(4, 90), ...repeat(-30, 40)], { startInstalls: 9_000 });
    const result = classifyLifecycle({
      data,
      releases: [release('0.9.0', 5)],
      clock: freshClock(data),
    });

    expect(result.stage).toBe('decline');
    expect(result.signals.find((signal) => signal.id === 'acceleration')?.supportsStage).toBe(true);
    expect(result.signals.find((signal) => signal.id === 'releases')?.detail).toContain('days ago');
  });
});

describe('classifyLifecycle — determinism', () => {
  it('returns the same classification for the same input', () => {
    const data = seriesFromGains(repeat(10, 130), { startInstalls: 1_000 });
    const clock = freshClock(data);

    expect(classifyLifecycle({ data, clock })).toEqual(classifyLifecycle({ data, clock }));
  });

  it('classifies both an explicit clock and the default clock identically', () => {
    const data = seriesFromGains(repeat(10, 130), { startInstalls: 1_000 });
    const explicit = classifyLifecycle({ data, clock: freshClock(data) });
    const implicit = classifyLifecycle({ data });

    expect(implicit.stage).toBe(explicit.stage);
    expect(implicit.stageIndex).toBe(explicit.stageIndex);
  });
});

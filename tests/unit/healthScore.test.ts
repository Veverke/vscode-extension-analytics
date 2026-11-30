import { describe, expect, it } from 'vitest';
import {
  computeHealthScore,
  gradeForScore,
  HEALTH_GRADE_LABELS,
  HEALTH_GRADE_ORDER,
  HEALTH_THRESHOLDS,
  HEALTH_WEIGHTS,
} from '../../src/metrics/healthScore';
import { createMetricClock } from '../../src/utils/metricClock';
import type { ReleaseEntry } from '../../src/types/schema';
import { makePoint, makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const DAY_MS = 24 * 60 * 60 * 1000;

type Series = ReturnType<typeof makeSeries>;

/** A clock whose "now" is the latest sample (data is fresh). */
function freshClock(data: Series) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts));
}

/** A clock 200 hours after the latest sample (data is stale). */
function staleClock(data: Series) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts) + 200 * 60 * 60 * 1000);
}

function releasesEndingAt(iso: string): ReleaseEntry[] {
  return [{ version: '1.0.0', publishedAt: iso, installsAtRelease: 0, downloadsAtRelease: null }];
}

/** A healthy 100-day series with both channels and a recent release. */
function healthyData() {
  return makeSeries({
    count: 100,
    startIso: START,
    installsAt: 1_000,
    installsStep: 60,
    downloadsAt: 400,
    downloadsStep: 10,
    starsAt: 20,
    starsStep: 1,
  });
}

describe('gradeForScore', () => {
  it('maps the band boundaries exactly', () => {
    expect(gradeForScore(100)).toBe('excellent');
    expect(gradeForScore(80)).toBe('excellent');
    expect(gradeForScore(79.9)).toBe('healthy');
    expect(gradeForScore(65)).toBe('healthy');
    expect(gradeForScore(64.9)).toBe('stable');
    expect(gradeForScore(45)).toBe('stable');
    expect(gradeForScore(44.9)).toBe('at-risk');
    expect(gradeForScore(25)).toBe('at-risk');
    expect(gradeForScore(24.9)).toBe('declining');
    expect(gradeForScore(0)).toBe('declining');
    expect(gradeForScore(Number.NaN)).toBe('declining');
  });

  it('exposes labels for every grade in a stable order', () => {
    expect(HEALTH_GRADE_ORDER).toHaveLength(5);
    for (const grade of HEALTH_GRADE_ORDER) {
      expect(HEALTH_GRADE_LABELS[grade]).toBeTruthy();
    }
  });
});

describe('computeHealthScore — configuration', () => {
  it('weights sum to 1', () => {
    const total = Object.values(HEALTH_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    expect(total).toBeCloseTo(1);
  });

  it('declares every threshold the formula uses', () => {
    expect(HEALTH_THRESHOLDS.minDataPoints).toBe(14);
    expect(HEALTH_THRESHOLDS.windowDays).toBe(30);
    expect(HEALTH_THRESHOLDS.freshnessHours).toBe(48);
  });
});


describe('computeHealthScore — components', () => {
  it('returns all six weighted components with labels and weights', () => {
    const data = healthyData();
    const health = computeHealthScore(data, { clock: freshClock(data) });

    expect(health.components.map((component) => component.key)).toEqual([
      'velocity',
      'acceleration',
      'rating',
      'releases',
      'community',
      'freshness',
    ]);
    for (const component of health.components) {
      expect(component.score).toBeGreaterThanOrEqual(0);
      expect(component.score).toBeLessThanOrEqual(1);
      expect(HEALTH_WEIGHTS[component.key as keyof typeof HEALTH_WEIGHTS]).toBe(component.weight);
    }
  });

  it('gives a high score to a fast, fresh, well-rated extension', () => {
    const data = healthyData();
    const health = computeHealthScore(data, {
      clock: freshClock(data),
      releases: releasesEndingAt('2026-04-10T00:00:00.000Z'),
    });

    expect(health.score).toBeGreaterThanOrEqual(80);
    expect(health.grade).toBe('excellent');
    expect(health.confidence).toBe('high');
    expect(health.insufficientData).toBe(false);
  });

  it('scores a flat extension lower than a growing one with the same history', () => {
    const growing = makeSeries({ count: 40, startIso: START, installsAt: 500, installsStep: 50 });
    const flat = makeSeries({ count: 40, startIso: START, installsAt: 500, installsStep: 0 });

    const growingScore = computeHealthScore(growing, { clock: freshClock(growing) }).score;
    const flatScore = computeHealthScore(flat, { clock: freshClock(flat) }).score;

    expect(growingScore).toBeGreaterThan(flatScore);
  });

  it('scores a declining extension below a growing one', () => {
    const growing = makeSeries({ count: 40, startIso: START, installsAt: 500, installsStep: 40 });
    const declining = makeSeries({ count: 40, startIso: START, installsAt: 2_000, installsStep: -40 });

    const growingScore = computeHealthScore(growing, { clock: freshClock(growing) }).score;
    const decliningScore = computeHealthScore(declining, { clock: freshClock(declining) }).score;

    expect(decliningScore).toBeLessThan(growingScore);
  });

  it('is deterministic for the same data and clock', () => {
    const data = healthyData();
    const clock = freshClock(data);
    const first = computeHealthScore(data, { clock, releases: [] });
    const second = computeHealthScore(data, { clock, releases: [] });
    expect(second).toEqual(first);
  });

  it('marks the score preliminary below 14 samples', () => {
    const data = makeSeries({ count: 10, startIso: START });
    const health = computeHealthScore(data, { clock: freshClock(data) });
    expect(health.insufficientData).toBe(true);
    expect(health.confidence).toBe('preliminary');
  });

  it('marks the score preliminary when there is no complete 30-day window', () => {
    // 20 samples at a 6-hour cadence = 5 days of history.
    const data = makeSeries({ count: 20, startIso: START, stepHours: 6 });
    const health = computeHealthScore(data, { clock: freshClock(data) });
    expect(health.insufficientData).toBe(true);
    expect(health.confidence).toBe('preliminary');
  });

  it('handles an empty series without throwing or emitting NaN', () => {
    const health = computeHealthScore([]);
    expect(health.score).toBeGreaterThanOrEqual(0);
    expect(health.score).toBeLessThanOrEqual(100);
    expect(health.insufficientData).toBe(true);
    expect(health.confidence).toBe('preliminary');
    expect(health.explanation).toContain('not enough install history');
  });
});


describe('computeHealthScore — missing channels and freshness', () => {
  it('uses the neutral community fallback and downgrades confidence when GitHub is absent', () => {
    const data = makeSeries({ count: 100, startIso: START });
    const health = computeHealthScore(data, {
      clock: freshClock(data),
      releases: releasesEndingAt('2026-04-01T00:00:00.000Z'),
    });

    const community = health.components.find((component) => component.key === 'community');
    expect(community?.score).toBe(HEALTH_THRESHOLDS.fallbackComponentScore);
    expect(health.confidence).toBe('medium');
    expect(health.explanation).toContain('GitHub data unavailable');
  });

  it('uses the neutral rating fallback when there are fewer than 3 ratings', () => {
    const data = makeSeries({ count: 60, startIso: START, rating: 5, ratingCount: 2 });
    const health = computeHealthScore(data, {
      clock: freshClock(data),
      releases: releasesEndingAt('2026-02-20T00:00:00.000Z'),
    });

    const rating = health.components.find((component) => component.key === 'rating');
    expect(rating?.score).toBe(HEALTH_THRESHOLDS.fallbackComponentScore);
    expect(health.explanation).toContain('rating data unavailable');
  });

  it('uses the neutral cadence fallback when no releases are supplied', () => {
    const data = makeSeries({ count: 60, startIso: START, starsAt: 10 });
    const health = computeHealthScore(data, { clock: freshClock(data) });
    const releases = health.components.find((component) => component.key === 'releases');
    expect(releases?.score).toBe(HEALTH_THRESHOLDS.fallbackComponentScore);
    expect(health.explanation).toContain('release data unavailable');
  });

  it('reaches the low-confidence floor when every fallback is used', () => {
    const data = makeSeries({ count: 40, startIso: START, rating: 4, ratingCount: 1 });
    const health = computeHealthScore(data, { clock: freshClock(data) });
    expect(health.confidence).toBe('low');
  });

  it('decays the freshness component as data ages and zeroes it past 48 hours', () => {
    const data = makeSeries({ count: 40, startIso: START, starsAt: 5 });
    const fresh = computeHealthScore(data, { clock: freshClock(data) });
    const stale = computeHealthScore(data, { clock: staleClock(data) });

    const freshComponent = fresh.components.find((component) => component.key === 'freshness');
    const staleComponent = stale.components.find((component) => component.key === 'freshness');

    expect(freshComponent?.score).toBe(1);
    expect(staleComponent?.score).toBe(0);
    expect(stale.score).toBeLessThan(fresh.score);
  });

  it('decays the release-cadence component with the age of the last release', () => {
    const data = makeSeries({ count: 100, startIso: START });
    const clock = freshClock(data);
    const asOfMs = clock.asOfMs;
    const recent = computeHealthScore(data, {
      clock,
      releases: releasesEndingAt(new Date(asOfMs - 10 * DAY_MS).toISOString()),
    });
    const old = computeHealthScore(data, {
      clock,
      releases: releasesEndingAt(new Date(asOfMs - 120 * DAY_MS).toISOString()),
    });

    const recentCadence = recent.components.find((component) => component.key === 'releases');
    const oldCadence = old.components.find((component) => component.key === 'releases');
    expect(recentCadence?.score).toBeGreaterThan(oldCadence?.score ?? 1);
    expect(oldCadence?.score).toBe(0);
  });

  it('ignores releases with unparsable dates', () => {
    const data = makeSeries({ count: 60, startIso: START });
    const health = computeHealthScore(data, {
      clock: freshClock(data),
      releases: [{ version: 'x', publishedAt: 'not-a-date', installsAtRelease: 0 }],
    });
    const cadence = health.components.find((component) => component.key === 'releases');
    expect(cadence?.score).toBe(HEALTH_THRESHOLDS.fallbackComponentScore);
  });

  it('scores a higher rating higher than a lower one', () => {
    const highRated = makeSeries({ count: 60, startIso: START, rating: 5, ratingCount: 20 });
    const lowRated = makeSeries({ count: 60, startIso: START, rating: 3.1, ratingCount: 20 });

    const high = computeHealthScore(highRated, { clock: freshClock(highRated) });
    const low = computeHealthScore(lowRated, { clock: freshClock(lowRated) });
    const highComponent = high.components.find((component) => component.key === 'rating')!;
    const lowComponent = low.components.find((component) => component.key === 'rating')!;

    expect(highComponent.score).toBeGreaterThan(lowComponent.score);
  });

  it('explains the score in one sentence that names the grade', () => {
    const data = healthyData();
    const health = computeHealthScore(data, { clock: freshClock(data) });
    expect(health.explanation.startsWith(HEALTH_GRADE_LABELS[health.grade])).toBe(true);
    expect(health.explanation.endsWith('.')).toBe(true);
  });

  it('ignores a datapoint with an invalid timestamp', () => {
    const base = makeSeries({ count: 40, startIso: START, starsAt: 4 });
    const data = [...base, makePoint('not-a-date', { installs: 1 })];
    const health = computeHealthScore(data, { clock: freshClock(base) });
    expect(Number.isFinite(health.score)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { computeAccelerationWaterfall, WATERFALL_THRESHOLDS } from '../../src/metrics/waterfall';
import type { DataPoint, ReleaseEntry } from '../../src/types/schema';
import { isoAfter, makePoint } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';

function dayIso(day: number): string {
  return isoAfter(START, day * 24);
}

interface SeriesShape {
  /** Per-day install gains. */
  installs: readonly number[];
  /** Per-day Open VSX download gains; omit for a Marketplace-only series. */
  downloads?: readonly number[];
  /** Per-day GitHub star gains; omit for a series without a GitHub channel. */
  stars?: readonly number[];
  startInstalls?: number;
  startDownloads?: number;
  startStars?: number;
}

/** Builds a cumulative series from per-day gains for each channel. */
function seriesFromGains(shape: SeriesShape): DataPoint[] {
  const {
    installs: installGains,
    downloads,
    stars,
    startInstalls = 10_000,
    startDownloads = 1_000,
    startStars = 100,
  } = shape;

  let installs = startInstalls;
  let downloadsTotal = startDownloads;
  let starsTotal = startStars;

  const point = (day: number): DataPoint =>
    makePoint(dayIso(day), {
      installs,
      ...(downloads ? { downloads: downloadsTotal } : {}),
      ...(stars ? { stars: starsTotal } : {}),
    });

  const points: DataPoint[] = [point(0)];
  installGains.forEach((gain, index) => {
    installs += gain;
    if (downloads) downloadsTotal += downloads[index] ?? 0;
    if (stars) starsTotal += stars[index] ?? 0;
    points.push(point(index + 1));
  });

  return points;
}

function repeat(value: number, count: number): number[] {
  return Array.from({ length: count }, () => value);
}

/** 60 days at +10/day, then 30 days at +20/day: growth doubled. */
function acceleratingInstalls(): number[] {
  return [...repeat(10, 60), ...repeat(20, 30)];
}

function release(version: string, day: number): ReleaseEntry {
  return { version, publishedAt: dayIso(day), installsAtRelease: 0, downloadsAtRelease: null };
}

function contributorValue(
  waterfall: ReturnType<typeof computeAccelerationWaterfall>,
  key: string
): number {
  const contributor = waterfall.contributors.find((entry) => entry.key === key);
  expect(contributor).toBeDefined();
  return contributor?.value ?? Number.NaN;
}

describe('waterfall thresholds', () => {
  it('freezes the window and residual thresholds in one config object', () => {
    expect(Object.isFrozen(WATERFALL_THRESHOLDS)).toBe(true);
    expect(WATERFALL_THRESHOLDS.windowDays).toBe(30);
    expect(WATERFALL_THRESHOLDS.minHistoryDays).toBe(60);
    expect(WATERFALL_THRESHOLDS.residualShareThreshold).toBe(0.5);
  });
});

describe('computeAccelerationWaterfall — not available', () => {
  it('explains an empty series', () => {
    const waterfall = computeAccelerationWaterfall({ data: [] });

    expect(waterfall.available).toBe(false);
    expect(waterfall.reason).toBe('No install history has been collected yet.');
    expect(waterfall.contributors).toEqual([]);
    expect(waterfall.reconciles).toBe(true);
  });

  it('refuses to compare two windows without enough history', () => {
    const data = seriesFromGains({ installs: repeat(10, 40) });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.available).toBe(false);
    expect(waterfall.reason).toContain(
      `needs at least ${WATERFALL_THRESHOLDS.minHistoryDays} days of history`
    );
    expect(waterfall.asOf).toBe(data[data.length - 1].ts);
  });
});

describe('computeAccelerationWaterfall — reconciliation', () => {
  it('reports the start, end and delta of install growth', () => {
    const data = seriesFromGains({ installs: acceleratingInstalls() });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.available).toBe(true);
    expect(waterfall.reason).toBeNull();
    expect(waterfall.windowDays).toBe(WATERFALL_THRESHOLDS.windowDays);
    expect(waterfall.start).toBe(300);
    expect(waterfall.end).toBe(600);
    expect(waterfall.delta).toBe(300);
    expect(waterfall.asOf).toBe(data[data.length - 1].ts);
  });

  it('always reconciles: contributors + residual equal the delta', () => {
    const data = seriesFromGains({
      installs: acceleratingInstalls(),
      downloads: [...repeat(5, 60), ...repeat(50, 30)],
      stars: [...repeat(1, 60), ...repeat(3, 30)],
    });
    const waterfall = computeAccelerationWaterfall({ data, releases: [release('1.4.0', 85)] });

    expect(waterfall.reconciles).toBe(true);
    const sum = waterfall.contributors.reduce((total, entry) => total + entry.value, 0);
    expect(sum).toBeCloseTo(waterfall.delta, 6);
    expect(waterfall.residual).toBeCloseTo(
      waterfall.delta -
        (contributorValue(waterfall, 'marketplace') +
          contributorValue(waterfall, 'openVsx') +
          contributorValue(waterfall, 'release') +
          contributorValue(waterfall, 'github')),
      6
    );
  });

  it('labels measured channels and attribution estimates separately', () => {
    const data = seriesFromGains({ installs: acceleratingInstalls() });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.contributors.map((entry) => [entry.key, entry.kind])).toEqual([
      ['marketplace', 'measured'],
      ['openVsx', 'measured'],
      ['release', 'estimate'],
      ['github', 'estimate'],
      ['residual', 'residual'],
    ]);
    expect(waterfall.contributors.map((entry) => entry.label)).toEqual([
      'Marketplace installs',
      'Open VSX downloads',
      'Release windows',
      'Star-driven installs',
      'Unexplained variance',
    ]);
    expect(waterfall.contributors.every((entry) => entry.description.length > 0)).toBe(true);
  });

  it('keeps the residual at zero when no other channel moved', () => {
    const data = seriesFromGains({ installs: acceleratingInstalls() });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.residual).toBe(0);
    expect(waterfall.residualShare).toBe(0);
    expect(waterfall.unexplainedVariance).toBe(false);
  });
});

describe('computeAccelerationWaterfall — channel contributions', () => {
  it('measures the Open VSX change and flags dominating variance as unexplained', () => {
    const data = seriesFromGains({
      installs: acceleratingInstalls(),
      downloads: [...repeat(5, 60), ...repeat(50, 30)],
    });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(contributorValue(waterfall, 'marketplace')).toBe(waterfall.delta);
    expect(contributorValue(waterfall, 'openVsx')).toBe(1_500 - 150);
    expect(waterfall.missingEstimates).toContain('release');
    expect(waterfall.residualShare).toBeGreaterThan(WATERFALL_THRESHOLDS.residualShareThreshold);
    expect(waterfall.unexplainedVariance).toBe(true);
  });

  it('estimates the release contribution and stops calling it missing', () => {
    const data = seriesFromGains({ installs: acceleratingInstalls() });
    const waterfall = computeAccelerationWaterfall({ data, releases: [release('1.4.0', 85)] });

    expect(waterfall.missingEstimates).not.toContain('release');
    expect(contributorValue(waterfall, 'release')).toBe(100);
  });

  it('estimates the star-driven contribution when both channels moved together', () => {
    const data = seriesFromGains({
      installs: acceleratingInstalls(),
      stars: [...repeat(1, 60), ...repeat(3, 30)],
    });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.missingEstimates).not.toContain('github');
    expect(contributorValue(waterfall, 'github')).toBeGreaterThan(0);
  });

  it('never invents an estimate for a channel that has no data', () => {
    const data = seriesFromGains({ installs: acceleratingInstalls() });
    const waterfall = computeAccelerationWaterfall({ data });

    expect(waterfall.missingEstimates).toEqual(['release', 'github']);
    expect(contributorValue(waterfall, 'openVsx')).toBe(0);
    expect(contributorValue(waterfall, 'release')).toBe(0);
    expect(contributorValue(waterfall, 'github')).toBe(0);
  });
});

describe('computeAccelerationWaterfall — determinism', () => {
  it('returns the same waterfall for the same input', () => {
    const data = seriesFromGains({
      installs: acceleratingInstalls(),
      downloads: [...repeat(5, 60), ...repeat(50, 30)],
    });
    const input = { data, releases: [release('1.4.0', 85)] };

    expect(computeAccelerationWaterfall(input)).toEqual(computeAccelerationWaterfall(input));
  });
});

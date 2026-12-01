import { describe, expect, it } from 'vitest';
import { assessDataQuality, DATA_QUALITY_THRESHOLDS } from '../../src/metrics/dataQuality';
import { createMetricClock } from '../../src/utils/metricClock';
import type { DataPoint, ReleaseEntry } from '../../src/types/schema';
import { isoAfter, makePoint, makeSeries } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const HOUR_MS = 60 * 60 * 1000;

function dayIso(day: number): string {
  return isoAfter(START, day * 24);
}

/** Fresh clock: "now" is the latest sample, so nothing is stale. */
function freshClock(data: readonly DataPoint[]) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts));
}

/** Clock `hours` after the latest sample. */
function clockAfter(data: readonly DataPoint[], hours: number) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts) + hours * HOUR_MS);
}

/** 33 daily samples (32-day span) with both channels, ratings and a release. */
function completeSeries(): DataPoint[] {
  return makeSeries({
    count: 33,
    startIso: START,
    installsAt: 1_000,
    installsStep: 10,
    downloadsAt: 400,
    downloadsStep: 5,
    starsAt: 20,
    starsStep: 1,
    rating: 4.6,
    ratingCount: 12,
  });
}

const release: ReleaseEntry = {
  version: '1.4.0',
  publishedAt: dayIso(20),
  installsAtRelease: 1_200,
  downloadsAtRelease: null,
};

/** Samples every `stepHours`, so a collector gap can be described precisely. */
function seriesEvery(stepHours: number, count: number): DataPoint[] {
  return Array.from({ length: count }, (_unused, index) =>
    makePoint(isoAfter(START, index * stepHours), { installs: 1_000 + index * 10 })
  );
}

function statusOf(report: ReturnType<typeof assessDataQuality>, id: string): string | undefined {
  return report.checks.find((check) => check.id === id)?.status;
}

describe('data quality thresholds', () => {
  it('freezes every threshold in one config object (P0 §5.11)', () => {
    expect(Object.isFrozen(DATA_QUALITY_THRESHOLDS)).toBe(true);
    expect(DATA_QUALITY_THRESHOLDS.staleHours).toBe(48);
    expect(DATA_QUALITY_THRESHOLDS.gapHours).toBe(24);
    expect(DATA_QUALITY_THRESHOLDS.minHistoryDays).toBe(30);
  });
});

describe('assessDataQuality — complete data', () => {
  it('scores a complete, fresh series 100 and reports no gap', () => {
    const data = completeSeries();
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });

    expect(report.score).toBe(100);
    expect(report.level).toBe('good');
    expect(report.stale).toBe(false);
    expect(report.gapCount).toBe(0);
    expect(report.largestGapHours).toBe(24);
    expect(report.missingChannels).toEqual([]);
    expect(report.dataPoints).toBe(33);
    expect(report.spanDays).toBe(32);
    expect(report.referenceAt).toBe(data[data.length - 1].ts);
    expect(report.checks.map((check) => check.id)).toEqual([
      'staleness',
      'gaps',
      'history',
      'openVsx',
      'github',
      'releases',
    ]);
    expect(report.checks.every((check) => check.status === 'ok')).toBe(true);
    expect(report.checks.every((check) => check.workspace.length > 0)).toBe(true);
    expect(report.checks.every((check) => check.detail.length > 0)).toBe(true);
    // Checks are addressed by id, so two rows may never share one.
    expect(new Set(report.checks.map((check) => check.id)).size).toBe(report.checks.length);
  });
});

describe('assessDataQuality — staleness', () => {
  it('warns above the staleness window and explains the cost', () => {
    const data = completeSeries();
    const report = assessDataQuality({
      data,
      releases: [release],
      clock: clockAfter(data, 72),
    });

    expect(statusOf(report, 'staleness')).toBe('warning');
    expect(report.stale).toBe(true);
    expect(report.score).toBe(100 - DATA_QUALITY_THRESHOLDS.warningPenalty);
    expect(report.level).toBe('good');
    expect(report.checks[0].detail).toContain('72 h old');
    expect(report.checks[0].detail).toContain(`${DATA_QUALITY_THRESHOLDS.staleHours} h staleness`);
  });

  it('escalates to critical when the feed is very old', () => {
    const data = completeSeries();
    const report = assessDataQuality({
      data,
      releases: [release],
      clock: clockAfter(data, DATA_QUALITY_THRESHOLDS.criticalStaleHours + 20),
    });

    expect(statusOf(report, 'staleness')).toBe('critical');
    expect(report.score).toBe(100 - DATA_QUALITY_THRESHOLDS.criticalPenalty);
  });

  it('does not flag data exactly at the threshold', () => {
    const data = completeSeries();
    const report = assessDataQuality({
      data,
      releases: [release],
      clock: clockAfter(data, DATA_QUALITY_THRESHOLDS.staleHours),
    });

    expect(report.stale).toBe(false);
    expect(statusOf(report, 'staleness')).toBe('ok');
  });
});


describe('assessDataQuality — collector gaps', () => {
  it('flags a two-day cadence as a critical gap', () => {
    const data = seriesEvery(48, 20);
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });

    expect(report.gapCount).toBe(19);
    expect(report.largestGapHours).toBe(48);
    expect(statusOf(report, 'gaps')).toBe('critical');
    expect(report.checks.find((check) => check.id === 'gaps')?.detail).toContain(
      '19 gaps longer than 24 h; the largest is 48 h'
    );
  });

  it('treats a gap longer than the critical threshold as critical even when it is rare', () => {
    const data = [
      ...Array.from({ length: 5 }, (_unused, index) =>
        makePoint(isoAfter(START, index * 24), { installs: 1_000 + index * 10 })
      ),
      ...Array.from({ length: 5 }, (_unused, index) =>
        makePoint(isoAfter(START, (5 + index) * 24 + 96), { installs: 1_050 + index * 10 })
      ),
    ];
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });
    const gaps = report.checks.find((check) => check.id === 'gaps');

    expect(report.gapCount).toBe(1);
    expect(gaps?.status).toBe('critical');
    expect(gaps?.detail).toContain('1 gap longer than 24 h');
  });

  it('keeps a single short gap at warning level', () => {
    const data = [
      makePoint(dayIso(0), { installs: 1_000 }),
      makePoint(dayIso(1), { installs: 1_010 }),
      makePoint(dayIso(2), { installs: 1_020 }),
      makePoint(dayIso(4), { installs: 1_040 }),
      makePoint(dayIso(5), { installs: 1_050 }),
    ];
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });

    expect(report.gapCount).toBe(1);
    expect(report.largestGapHours).toBe(48);
    expect(statusOf(report, 'gaps')).toBe('warning');
    expect(report.score).toBeLessThan(100);
  });
});

describe('assessDataQuality — history length', () => {
  it('marks a short history as preliminary', () => {
    const data = seriesEvery(24, 5);
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });
    const history = report.checks.find((check) => check.id === 'history');

    expect(history?.status).toBe('warning');
    expect(history?.detail).toContain('5 samples over 4 days');
    expect(history?.detail).toContain('scores are preliminary');
    expect(history?.workspace).toBe('overview');
  });

  it('accepts a long enough history', () => {
    const data = completeSeries();
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });

    expect(statusOf(report, 'history')).toBe('ok');
    expect(report.checks.find((check) => check.id === 'history')?.detail).toContain(
      'enough for scores, forecasts and lifecycle stages'
    );
  });
});

describe('assessDataQuality — missing channels', () => {
  it('names every missing channel and links to the workspace that explains it', () => {
    const data = makeSeries({ count: 30, startIso: START, installsAt: 1_000, installsStep: 10 });
    const report = assessDataQuality({ data, clock: freshClock(data) });

    expect(report.missingChannels).toEqual(['Open VSX', 'GitHub', 'Releases']);
    expect(statusOf(report, 'openVsx')).toBe('warning');
    expect(statusOf(report, 'github')).toBe('warning');
    expect(statusOf(report, 'releases')).toBe('warning');
    expect(report.checks.find((check) => check.id === 'github')?.workspace).toBe('github');
    expect(report.checks.find((check) => check.id === 'openVsx')?.detail).toContain(
      'total downloads equals Marketplace installs'
    );
    expect(report.checks.find((check) => check.id === 'releases')?.detail).toContain(
      'release impact, cadence'
    );
  });

  it('adds an explicit note when no rating has been collected', () => {
    const data = Array.from({ length: 30 }, (_unused, index) =>
      makePoint(dayIso(index), {
        installs: 1_000 + index * 10,
        downloads: 400 + index * 5,
        stars: 20 + index,
      })
    );
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });
    const rating = report.checks.find((check) => check.label === 'Rating data');

    expect(rating?.id).toBe('rating');
    expect(rating?.status).toBe('warning');
    expect(rating?.detail).toContain('neutral fallback');
    expect(report.checks).toHaveLength(7);
    // The rating note is its own signal: it must not shadow the history check.
    expect(new Set(report.checks.map((check) => check.id)).size).toBe(7);
    const history = report.checks.find((check) => check.id === 'history');
    expect(history?.label).toBe('History length');
    expect(history?.detail).toContain('30 samples over 29 days');
  });

  it('omits the rating note when a rating was collected', () => {
    const data = completeSeries();
    const report = assessDataQuality({ data, releases: [release], clock: freshClock(data) });

    expect(report.checks.some((check) => check.id === 'rating')).toBe(false);
    expect(report.checks).toHaveLength(6);
  });

  it('drops the score for every gap it finds and reports a poor level', () => {
    const data = seriesEvery(24, 4);
    const report = assessDataQuality({ data, clock: clockAfter(data, 100) });

    expect(report.level).toBe('poor');
    expect(report.score).toBeLessThan(DATA_QUALITY_THRESHOLDS.fairScore);
    expect(report.missingChannels).toHaveLength(3);
  });
});

describe('assessDataQuality — degenerate input', () => {
  it('handles an empty series without inventing a reference time', () => {
    const report = assessDataQuality({ data: [] });

    expect(report.dataPoints).toBe(0);
    expect(report.spanDays).toBe(0);
    expect(report.referenceAt).toBe('');
    expect(report.level).toBe('fair');
    expect(report.checks).toHaveLength(7);
    expect(report.checks.find((check) => check.id === 'gaps')?.status).toBe('ok');
  });

  it('ignores samples with an unparseable timestamp', () => {
    const data = [
      makePoint(dayIso(0), { installs: 1_000 }),
      makePoint('not-a-date', { installs: 1_010 }),
      makePoint(dayIso(1), { installs: 1_020 }),
    ];
    const report = assessDataQuality({ data, clock: freshClock(data.slice(0, 1)) });

    expect(report.spanDays).toBe(1);
    expect(report.dataPoints).toBe(3);
  });
});

describe('assessDataQuality — determinism', () => {
  it('returns the same report for the same input', () => {
    const data = completeSeries();
    const input = { data, releases: [release], clock: freshClock(data) };

    expect(assessDataQuality(input)).toEqual(assessDataQuality(input));
  });
});

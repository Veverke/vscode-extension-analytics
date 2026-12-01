import { describe, expect, it } from 'vitest';
import {
  investigateSpikes,
  SPIKE_INVESTIGATION_THRESHOLDS,
  type SpikeInvestigationResult,
} from '../../src/metrics/spikeInvestigation';
import type { DataPoint, EventAnnotation, ReleaseEntry } from '../../src/types/schema';
import { isoAfter, makePoint } from './helpers/series';

const START = '2026-01-01T00:00:00.000Z';
const SPIKE_GAIN = 300;

function dayIso(day: number): string {
  return isoAfter(START, day * 24);
}

interface SeriesOptions {
  startInstalls?: number;
  /** Cumulative stars start; omit for a series without a GitHub channel. */
  startStars?: number;
  /** Optional per-day star gains, aligned with the install gains. */
  starGains?: readonly number[];
}

/**
 * Builds a daily series from per-day install gains, so a test can say
 * "twelve installs a day, except one day of 300" without hand-computing the
 * cumulative counter the collector stores.
 */
function seriesFromGains(gains: readonly number[], options: SeriesOptions = {}): DataPoint[] {
  const { startInstalls = 1_000, startStars, starGains } = options;
  let installs = startInstalls;
  let stars = startStars ?? 0;

  const point = (day: number): DataPoint =>
    makePoint(dayIso(day), { installs, ...(startStars === undefined ? {} : { stars }) });

  const points: DataPoint[] = [point(0)];
  gains.forEach((gain, index) => {
    installs += gain;
    if (startStars !== undefined && starGains) stars += starGains[index] ?? 0;
    points.push(point(index + 1));
  });

  return points;
}

/** A month of mildly varying daily installs — a baseline with a real σ. */
function baselineGains(days: number): number[] {
  return Array.from({ length: days }, (_unused, index) => (index % 2 === 0 ? 10 : 14));
}

/** Varying baseline, one 300-install day at `spikeDay`, a star burst in that week. */
function spikeSeries(spikeDay = 40, totalDays = 60): DataPoint[] {
  const gains = baselineGains(totalDays);
  gains[spikeDay] = SPIKE_GAIN;
  return seriesFromGains(gains, {
    startStars: 50,
    starGains: gains.map((_unused, index) => (index === spikeDay ? 60 : 1)),
  });
}

function release(version: string, day: number): ReleaseEntry {
  return { version, publishedAt: dayIso(day), installsAtRelease: 0, downloadsAtRelease: null };
}

function event(day: number, label = 'Featured in a newsletter'): EventAnnotation {
  return { ts: dayIso(day), label, type: 'marketing' };
}

function only(result: SpikeInvestigationResult) {
  expect(result.investigations).toHaveLength(1);
  return result.investigations[0];
}

describe('spike investigation thresholds', () => {
  it('freezes the search window and thresholds in one config object', () => {
    expect(Object.isFrozen(SPIKE_INVESTIGATION_THRESHOLDS)).toBe(true);
    expect(SPIKE_INVESTIGATION_THRESHOLDS.windowDays).toBe(7);
    expect(SPIKE_INVESTIGATION_THRESHOLDS.starZScore).toBe(1.5);
    expect(SPIKE_INVESTIGATION_THRESHOLDS.maxInvestigations).toBeGreaterThan(0);
  });
});

describe('investigateSpikes — guard rails', () => {
  it('reports insufficient history instead of an empty list', () => {
    const data = seriesFromGains(baselineGains(10));
    const result = investigateSpikes({ data });

    expect(result.insufficientHistory).toBe(true);
    expect(result.investigations).toEqual([]);
    expect(result.analyzedSpikes).toBe(0);
    expect(result.historyDays).toBeLessThan(30);
  });

  it('reports no spikes when no day clears the detector gates', () => {
    const data = seriesFromGains(Array.from({ length: 60 }, () => 10));
    const result = investigateSpikes({ data });

    expect(result.insufficientHistory).toBe(false);
    expect(result.investigations).toEqual([]);
    expect(result.analyzedSpikes).toBe(0);
    expect(result.analyzedDays).toBe(60);
    expect(result.windowDays).toBe(SPIKE_INVESTIGATION_THRESHOLDS.windowDays);
  });

  it('honours the limit while still reporting how many spikes were analyzed', () => {
    const data = spikeSeries();
    const result = investigateSpikes({ data, limit: 0 });

    expect(result.investigations).toEqual([]);
    expect(result.analyzedSpikes).toBe(1);
  });

  it('handles an empty series', () => {
    const result = investigateSpikes({ data: [] });

    expect(result.insufficientHistory).toBe(true);
    expect(result.investigations).toEqual([]);
    expect(result.historyDays).toBe(0);
  });
});


describe('investigateSpikes — possible contributors', () => {
  it('finds a release, an event and a star burst around the spike', () => {
    const data = spikeSeries(40);
    const result = investigateSpikes({
      data,
      releases: [release('1.4.0', 39)],
      events: [event(40)],
    });

    const investigation = only(result);
    expect(investigation.spike.installs).toBe(SPIKE_GAIN);
    expect(investigation.spike.zScore).toBeGreaterThan(2);
    expect(investigation.causes.map((cause) => cause.kind)).toEqual([
      'star-burst',
      'event',
      'release',
    ]);
    expect(investigation.confidence).toBe('high');
    expect(investigation.verdict).toContain('Possible contributors:');
  });

  it('never claims causation and always says "possible contributor"', () => {
    const data = spikeSeries(40);
    const investigation = only(
      investigateSpikes({ data, releases: [release('1.4.0', 39)], events: [event(40)] })
    );

    const copy = [
      investigation.verdict,
      ...investigation.causes.map((cause) => `${cause.label} ${cause.detail}`),
      ...investigation.searches.map((search) => `${search.label} ${search.detail}`),
    ].join(' ');

    expect(copy.toLowerCase()).toContain('possible contributor');
    expect(copy.toLowerCase()).not.toContain('caused by');
    expect(copy.toLowerCase()).not.toContain('because of');
  });

  it('lists every searched signal, including the ones that found nothing', () => {
    const data = spikeSeries(40);
    const investigation = only(investigateSpikes({ data, releases: [release('1.4.0', 39)] }));

    expect(investigation.searches.map((search) => search.kind)).toEqual([
      'release',
      'event',
      'star-burst',
      'release-window',
    ]);
    const events = investigation.searches.find((search) => search.kind === 'event');
    expect(events?.found).toBe(0);
    expect(events?.detail).toBe('None found.');
    expect(investigation.searches.find((search) => search.kind === 'release')?.found).toBe(1);
    expect(investigation.searches.every((search) => search.label.length > 0)).toBe(true);
  });

  it('names the active release window when the release predates the search window', () => {
    const gains = baselineGains(60);
    gains[40] = SPIKE_GAIN;
    const data = seriesFromGains(gains);
    const investigation = only(
      investigateSpikes({ data, releases: [release('1.0.0', 25), release('1.1.0', 45)] })
    );

    expect(investigation.causes.map((cause) => cause.kind)).toEqual(['release-window']);
    expect(investigation.causes[0].label).toContain('Release 1.0.0 was the newest version');
    expect(investigation.verdict).toContain('Possible contributor:');
    expect(investigation.confidence).toBe('medium');
  });

  it('ranks candidates by proximity, then by signal kind', () => {
    const data = spikeSeries(40);
    const investigation = only(
      investigateSpikes({
        data,
        releases: [release('1.2.0', 34), release('1.3.0', 39)],
        events: [event(40), event(38)],
      })
    );

    expect(investigation.causes.map((cause) => `${cause.kind}:${cause.daysBefore}`)).toEqual([
      'star-burst:0',
      'event:0',
      'release:1',
      'event:2',
      'release:6',
    ]);
    const strengths = investigation.causes.map((cause) => cause.strength);
    expect(Math.max(...strengths)).toBeLessThanOrEqual(1);
    expect(Math.min(...strengths)).toBeGreaterThan(0);
  });
});

describe('investigateSpikes — no candidate found', () => {
  it('says so explicitly instead of leaving the card empty', () => {
    const data = seriesFromGains(
      baselineGains(60).map((gain, index) => (index === 40 ? SPIKE_GAIN : gain))
    );
    const investigation = only(investigateSpikes({ data }));

    expect(investigation.causes).toEqual([]);
    expect(investigation.confidence).toBe('low');
    expect(investigation.verdict).toContain('No possible contributor was found');
    expect(investigation.searches.every((search) => search.found === 0)).toBe(true);
    expect(investigation.searches.find((search) => search.kind === 'star-burst')?.detail).toContain(
      'No comparable weekly star history'
    );
  });
});

describe('investigateSpikes — determinism', () => {
  it('returns identical investigations for identical input', () => {
    const data = spikeSeries(40);
    const input = { data, releases: [release('1.4.0', 39)], events: [event(40)] };

    expect(investigateSpikes(input)).toEqual(investigateSpikes(input));
  });
});

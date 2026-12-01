import { describe, expect, it } from 'vitest';
import { createMetricClock } from '../../src/utils/metricClock';

const HOUR = 60 * 60 * 1000;

describe('createMetricClock', () => {
  it('uses the latest collected point as "now"', () => {
    const points = [
      { ts: '2026-06-01T00:00:00.000Z' },
      { ts: '2026-06-03T00:00:00.000Z' },
      { ts: '2026-06-02T00:00:00.000Z' },
    ];
    const nowMs = Date.parse('2026-06-04T00:00:00.000Z');
    const clock = createMetricClock(points, nowMs);

    expect(clock.asOf).toBe('2026-06-03T00:00:00.000Z');
    expect(clock.asOfMs).toBe(Date.parse('2026-06-03T00:00:00.000Z'));
    expect(clock.hoursSinceLatestPoint).toBe(24);
  });

  it('never reports negative staleness when the clock is behind the data', () => {
    const clock = createMetricClock(
      [{ ts: '2026-06-03T00:00:00.000Z' }],
      Date.parse('2026-06-03T00:00:00.000Z') - 5 * HOUR
    );
    expect(clock.hoursSinceLatestPoint).toBe(0);
  });

  it('returns an empty clock for an empty or invalid series', () => {
    expect(createMetricClock([])).toEqual({
      asOf: '',
      asOfMs: 0,
      hoursSinceLatestPoint: 0,
    });
    expect(createMetricClock([{ ts: 'not-a-date' }])).toEqual({
      asOf: '',
      asOfMs: 0,
      hoursSinceLatestPoint: 0,
    });
  });

  it('ignores invalid timestamps but keeps valid ones', () => {
    const clock = createMetricClock(
      [{ ts: 'not-a-date' }, { ts: '2026-06-02T00:00:00.000Z' }],
      Date.parse('2026-06-02T06:00:00.000Z')
    );
    expect(clock.asOf).toBe('2026-06-02T00:00:00.000Z');
    expect(clock.hoursSinceLatestPoint).toBe(6);
  });
});

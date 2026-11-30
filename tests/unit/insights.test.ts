import { describe, expect, it } from 'vitest';
import {
  computeInsights,
  INSIGHT_PRIORITY_LABELS,
  INSIGHT_PRIORITY_ORDER,
  INSIGHT_THRESHOLDS,
  RuleBasedInsightProvider,
  sortInsights,
} from '../../src/metrics/insights';
import { createMetricClock } from '../../src/utils/metricClock';
import type { Insight } from '../../src/types/analytics';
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

function release(version: string, day: number, installsAtRelease: number): ReleaseEntry {
  return { version, publishedAt: dayIso(day), installsAtRelease, downloadsAtRelease: null };
}

function insight(overrides: Partial<Insight> & { id: string }): Insight {
  return {
    priority: 'low',
    category: 'growth',
    title: overrides.id,
    description: 'description',
    evidence: 'evidence',
    ...overrides,
  } as Insight;
}

function ids(insights: readonly Insight[]): string[] {
  return insights.map((entry) => entry.id);
}

/** A quiet, complete series: both channels present, flat ratings, fresh data. */
function quietSeries(): DataPoint[] {
  return makeSeries({
    count: 10,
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

/** Ends with a week of decline after a month of growth. */
function slowingSeries(): DataPoint[] {
  return [
    ...makeSeries({ count: 33, startIso: START, installsAt: 1_000, installsStep: 100 }),
    ...Array.from({ length: 7 }, (_unused, index) =>
      makePoint(dayIso(33 + index), { installs: 4_200 - (index + 1) * 100 })
    ),
  ];
}

describe('insight thresholds and labels', () => {
  it('labels every priority', () => {
    expect(INSIGHT_PRIORITY_LABELS).toEqual({
      critical: 'Critical',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
    });
    expect(INSIGHT_PRIORITY_ORDER).toEqual(['critical', 'high', 'medium', 'low']);
  });

  it('declares a stale window above the documented 48 hours', () => {
    expect(INSIGHT_THRESHOLDS.staleHours).toBe(48);
    expect(INSIGHT_THRESHOLDS.minReleasesForImpact).toBeGreaterThan(1);
  });
});

describe('sortInsights', () => {
  it('orders critical first and keeps rule order for ties', () => {
    const input = [
      insight({ id: 'low-1', priority: 'low' }),
      insight({ id: 'critical-1', priority: 'critical' }),
      insight({ id: 'high-1', priority: 'high' }),
      insight({ id: 'critical-2', priority: 'critical' }),
      insight({ id: 'medium-1', priority: 'medium' }),
    ];

    expect(ids(sortInsights(input))).toEqual([
      'critical-1',
      'critical-2',
      'high-1',
      'medium-1',
      'low-1',
    ]);
  });

  it('does not mutate its input', () => {
    const input = [insight({ id: 'a', priority: 'low' }), insight({ id: 'b', priority: 'high' })];
    sortInsights(input);
    expect(ids(input)).toEqual(['a', 'b']);
  });
});

describe('computeInsights — entry points', () => {
  it('returns no insights for an empty series', () => {
    expect(computeInsights({ data: [] })).toEqual([]);
    expect(new RuleBasedInsightProvider().getInsights({ data: [] })).toEqual([]);
  });

  it('uses a pluggable provider and still sorts the result', () => {
    const provider = {
      id: 'stub',
      getInsights: () => [
        insight({ id: 'slow', priority: 'low' }),
        insight({ id: 'urgent', priority: 'critical' }),
      ],
    };

    expect(ids(computeInsights({ data: [] }, provider))).toEqual(['urgent', 'slow']);
  });

  it('always returns at least one insight: the baseline when no rule fires', () => {
    const data = quietSeries();
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    expect(ids(insights)).toEqual(['baseline']);
    expect(insights[0]).toMatchObject({
      priority: 'low',
      category: 'growth',
      title: 'Nothing notable right now',
      actionLabel: 'Open Growth',
      actionHref: '/extension/test.ext/growth',
    });
    expect(insights[0].evidence).toContain('1,090 installs');
  });

  it('omits the action link when no extension id is supplied', () => {
    const data = quietSeries();
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(insights[0].actionHref).toBeUndefined();
  });
});


describe('computeInsights — momentum band shift', () => {
  it('reports a band change over the last week', () => {
    const data = slowingSeries();
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const shift = insights.find((entry) => entry.id === 'momentum-band-shift');
    expect(shift).toBeDefined();
    expect(shift).toMatchObject({
      priority: 'high',
      category: 'growth',
      actionHref: '/extension/test.ext/growth',
    });
    expect(shift?.title).toBe('Momentum moved from Explosive Growth to Slowing');
    expect(shift?.evidence).toContain('/100 → ');
    expect(shift?.evidence).toContain(`over the last ${INSIGHT_THRESHOLDS.momentumShiftDays} days`);
  });

  it('stays silent when momentum keeps its band', () => {
    const data = quietSeries();
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).not.toContain('momentum-band-shift');
  });
});

describe('computeInsights — growth rate change', () => {
  it('reports sharply slower 30-day growth', () => {
    // +100 % in the prior 30 days, then only +10 % in the last 30 days.
    const data = [
      makePoint(dayIso(0), { installs: 1_000 }),
      makePoint(dayIso(30), { installs: 2_000 }),
      makePoint(dayIso(60), { installs: 2_200 }),
    ];
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const change = insights.find((entry) => entry.id === 'growth-rate-change');
    expect(change).toMatchObject({ priority: 'high', category: 'growth' });
    expect(change?.title).toBe('30-day growth slowed sharply');
    expect(change?.evidence).toBe('Last 30 days +10.0% vs prior 30 days +100.0%.');
  });

  it('reports sharply faster 30-day growth', () => {
    // +5 % in the prior 30 days, then +100 % in the last 30 days.
    const data = [
      makePoint(dayIso(0), { installs: 1_000 }),
      makePoint(dayIso(30), { installs: 1_050 }),
      makePoint(dayIso(60), { installs: 2_100 }),
    ];
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(insights.find((entry) => entry.id === 'growth-rate-change')?.title).toBe(
      '30-day growth accelerated sharply'
    );
  });

  it('stays silent when growth is within the tolerance band', () => {
    const data = [
      makePoint(dayIso(0), { installs: 1_000 }),
      makePoint(dayIso(30), { installs: 1_100 }),
      makePoint(dayIso(60), { installs: 1_210 }),
    ];
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).not.toContain('growth-rate-change');
  });

  it('stays silent without a complete 60-day window', () => {
    const data = [makePoint(dayIso(0), { installs: 1_000 }), makePoint(dayIso(10), { installs: 2_000 })];
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).not.toContain('growth-rate-change');
  });
});

describe('computeInsights — release gap', () => {
  it('reports a long release gap while momentum fades', () => {
    const data = [
      ...makeSeries({ count: 33, startIso: START, installsAt: 1_000, installsStep: 100 }),
      ...Array.from({ length: 88 }, (_unused, index) =>
        makePoint(dayIso(33 + index), { installs: 4_200 - (index + 1) * 20 })
      ),
    ];

    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const gap = insights.find((entry) => entry.id === 'release-gap');
    expect(gap).toMatchObject({ priority: 'high', category: 'releases' });
    expect(gap?.title).toBe('No recent release while momentum is fading');
    expect(gap?.evidence).toContain('Last release 120 days ago');
    expect(gap?.actionHref).toBe('/extension/test.ext/releases');
  });

  it('stays silent when a release shipped recently', () => {
    const data = slowingSeries();
    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 35, 0)],
      clock: freshClock(data),
    });

    expect(ids(insights)).not.toContain('release-gap');
  });

  it('stays silent when momentum is healthy', () => {
    const data = makeSeries({ count: 120, startIso: START, installsAt: 1_000, installsStep: 50 });
    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: freshClock(data),
    });

    expect(ids(insights)).not.toContain('release-gap');
  });

describe('computeInsights — rating drop', () => {
  it('reports a notable rating drop with the evidence', () => {
    const data = [
      makePoint(dayIso(0), { installs: 1_000, rating: 4.8, ratingCount: 10 }),
      makePoint(dayIso(15), { installs: 1_050, rating: 4.6, ratingCount: 12 }),
      makePoint(dayIso(45), { installs: 1_100, rating: 4.0, ratingCount: 20 }),
    ];
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const drop = insights.find((entry) => entry.id === 'rating-drop');
    expect(drop).toMatchObject({ priority: 'critical', category: 'data' });
    expect(drop?.title).toBe('Average rating dropped 0.6 points');
    expect(drop?.evidence).toBe('4.6 → 4.0 with 20 ratings.');
    expect(drop?.actionHref).toBe('/extension/test.ext/overview');
  });

  it('ignores a small drop and ratings with too few votes', () => {
    const smallDrop = [
      makePoint(dayIso(0), { installs: 1_000, rating: 4.5, ratingCount: 10 }),
      makePoint(dayIso(40), { installs: 1_100, rating: 4.3, ratingCount: 10 }),
    ];
    const untrusted = [
      makePoint(dayIso(0), { installs: 1_000, rating: 4.9, ratingCount: 1 }),
      makePoint(dayIso(40), { installs: 1_100, rating: 3.0, ratingCount: 2 }),
    ];

    expect(
      ids(computeInsights({ data: smallDrop, releases: [], clock: freshClock(smallDrop) }))
    ).not.toContain('rating-drop');
    expect(
      ids(computeInsights({ data: untrusted, releases: [], clock: freshClock(untrusted) }))
    ).not.toContain('rating-drop');
  });
});

describe('computeInsights — release impact', () => {
  it('reports the release that outperformed the median release', () => {
    const data = [makePoint(dayIso(0), { installs: 100 }), makePoint(dayIso(300), { installs: 1_000 })];
    const releases = [
      release('1.0.0', 0, 0),
      release('1.1.0', 100, 100),
      release('1.2.0', 200, 200),
    ];
    // The staged versions are the newest one's installs base; rename for clarity.
    releases[2].version = '1.3.0';

    const insights = computeInsights({
      data,
      releases,
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const impact = insights.find((entry) => entry.id === 'release-impact');
    expect(impact).toMatchObject({ priority: 'medium', category: 'releases' });
    expect(impact?.title).toBe('Release 1.3.0 outperformed your typical release');
    expect(impact?.evidence).toBe('800 installs vs median 100.');
    expect(impact?.actionHref).toBe('/extension/test.ext/releases');
  });

  it('ignores portfolios with fewer than three releases', () => {
    const data = [makePoint(dayIso(0), { installs: 100 }), makePoint(dayIso(300), { installs: 1_000 })];
    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 0, 0), release('1.1.0', 200, 100)],
      clock: freshClock(data),
    });

    expect(ids(insights)).not.toContain('release-impact');
  });

  it('stays silent when the best release is within the normal range', () => {
    const data = [makePoint(dayIso(0), { installs: 100 }), makePoint(dayIso(300), { installs: 400 })];
    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 0, 0), release('1.1.0', 100, 100), release('1.2.0', 200, 200)],
      clock: freshClock(data),
    });

    expect(ids(insights)).not.toContain('release-impact');
  });
});

describe('computeInsights — data quality', () => {
  it('reports stale data and missing channels instead of hiding them', () => {
    const data = makeSeries({ count: 10, startIso: START, installsAt: 1_000, installsStep: 10 });
    const insights = computeInsights({
      data,
      releases: [],
      clock: clockAfter(data, 72),
    });

    const stale = insights.find((entry) => entry.id === 'data-stale');
    expect(stale).toMatchObject({ priority: 'low', category: 'data' });
    expect(stale?.title).toBe('Collected data is stale');
    expect(stale?.evidence).toContain('72 hours old');

    const missing = insights.find((entry) => entry.id === 'data-channel-missing');
    expect(missing?.evidence).toBe('Missing: Open VSX, GitHub.');
  });

  it('names only the channel that is actually missing', () => {
    const data = makeSeries({
      count: 10,
      startIso: START,
      installsAt: 1_000,
      installsStep: 10,
      downloadsAt: 500,
      downloadsStep: 5,
    });
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(insights.find((entry) => entry.id === 'data-channel-missing')?.evidence).toBe(
      'Missing: GitHub.'
    );
  });

  it('stays silent when the data is fresh and every channel is present', () => {
    const data = quietSeries();
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).toEqual(['baseline']);
  });

  it('does not flag data exactly at the freshness limit', () => {
    const data = quietSeries();
    const insights = computeInsights({
      data,
      releases: [],
      clock: clockAfter(data, INSIGHT_THRESHOLDS.staleHours),
    });

    expect(ids(insights)).not.toContain('data-stale');
  });
});

describe('RuleBasedInsightProvider', () => {
  it('exposes a stable provider id', () => {
    expect(new RuleBasedInsightProvider().id).toBe('rule-based-v1');
  });

  it('produces unique insight ids', () => {
    const data = slowingSeries();
    const insights = new RuleBasedInsightProvider().getInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: clockAfter(data, 72),
      extensionId: 'test.ext',
    });

    expect(new Set(ids(insights)).size).toBe(insights.length);
  });
});

});

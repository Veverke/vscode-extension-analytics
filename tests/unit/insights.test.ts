import { describe, expect, it } from 'vitest';
import {
  computeInsights,
  INSIGHT_CATEGORY_LABELS,
  INSIGHT_CATEGORY_ORDER,
  INSIGHT_PRIORITY_LABELS,
  INSIGHT_PRIORITY_ORDER,
  INSIGHT_THRESHOLDS,
  RuleBasedInsightProvider,
  sortInsights,
} from '../../src/metrics/insights';
import type { Goal } from '../../src/metrics/goalProjection';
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
      extensionId: 'test.ext',
    });

    const stale = insights.find((entry) => entry.id === 'data-stale');
    expect(stale).toMatchObject({ priority: 'low', category: 'data' });
    expect(stale?.title).toBe('Collected data is stale');
    expect(stale?.evidence).toContain('72 hours old');
    expect(stale?.actionHref).toBe('/extension/test.ext/overview');

    const missing = insights.find((entry) => entry.id === 'data-channel-missing');
    expect(missing?.evidence).toBe('Missing: Open VSX, GitHub.');
    // Two channels are missing, so the channel mix on the Overview explains it.
    expect(missing?.actionLabel).toBe('Open Overview');
    expect(missing?.actionHref).toBe('/extension/test.ext/overview');
  });

  it('names only the channel that is actually missing and links to it', () => {
    const data = makeSeries({
      count: 10,
      startIso: START,
      installsAt: 1_000,
      installsStep: 10,
      downloadsAt: 500,
      downloadsStep: 5,
    });
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const missing = insights.find((entry) => entry.id === 'data-channel-missing');
    expect(missing?.evidence).toBe('Missing: GitHub.');
    expect(missing?.actionLabel).toBe('Open GitHub');
    expect(missing?.actionHref).toBe('/extension/test.ext/github');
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

  it('gives every insight a label and a workspace link, even when data is missing', () => {
    // Stale, GitHub-less data with a long release gap and an unreachable goal:
    // the rules that fire here include the data-quality ones that used to have
    // no link at all.
    const data = slowingSeries();
    const insights = new RuleBasedInsightProvider().getInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: clockAfter(data, 72),
      extensionId: 'test.ext',
      goal: { version: 1, metric: 'marketplaceInstalls', target: 50_000_000 },
    });

    expect(ids(insights)).toEqual(
      expect.arrayContaining(['data-stale', 'data-channel-missing'])
    );
    for (const entry of insights) {
      expect(entry.actionLabel, `${entry.id} has no action label`).toBeTruthy();
      expect(entry.actionHref, `${entry.id} has no action link`).toMatch(
        /^\/extension\/test\.ext\/[a-z]+$/
      );
    }
  });

  it('keeps the current range on every action link', () => {
    const data = slowingSeries();
    const insights = new RuleBasedInsightProvider().getInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: clockAfter(data, 72),
      extensionId: 'test.ext',
      search: '?range=30d',
    });

    expect(insights.length).toBeGreaterThan(1);
    for (const entry of insights) {
      expect(entry.actionHref, `${entry.id} dropped the range`).toMatch(
        /^\/extension\/test\.ext\/[a-z]+\?range=30d$/
      );
    }
  });

  it('ignores a search value that is not a query string', () => {
    const data = quietSeries();
    const insights = new RuleBasedInsightProvider().getInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
      search: 'range=30d',
    });

    expect(insights[0].actionHref).toBe('/extension/test.ext/growth');
  });
});

describe('insight categories', () => {
  it('labels every category the feed can filter by', () => {
    expect(INSIGHT_CATEGORY_ORDER).toEqual([
      'growth',
      'releases',
      'github',
      'benchmarks',
      'forecast',
      'data',
    ]);
    expect(Object.keys(INSIGHT_CATEGORY_LABELS)).toEqual([...INSIGHT_CATEGORY_ORDER]);
    expect(INSIGHT_CATEGORY_LABELS.benchmarks).toBe('Benchmarks');
  });

  it('only ever emits insights whose category has a filter chip', () => {
    const data = slowingSeries();
    const insights = computeInsights({
      data,
      releases: [release('1.0.0', 0, 0)],
      clock: clockAfter(data, 72),
      extensionId: 'test.ext',
    });

    expect(insights.every((entry) => INSIGHT_CATEGORY_ORDER.includes(entry.category))).toBe(true);
  });
});

/** Monday, so each 7-day block below is exactly one ISO week. */
const WEEK_START = '2026-01-05T00:00:00.000Z';

function weekDayIso(day: number): string {
  return new Date(Date.parse(WEEK_START) + day * 24 * 60 * 60 * 1000).toISOString();
}

/** Weekly install/star rates, one rate per ISO week, spread over every day. */
function weeklyRateSeries(
  installRates: readonly number[],
  starRates: readonly number[]
): DataPoint[] {
  const installGains: number[] = [];
  const starGains: number[] = [];
  installRates.forEach((rate, week) => {
    for (let day = 0; day < 7; day++) {
      installGains.push(rate);
      starGains.push(starRates[week] ?? 0);
    }
  });

  // End on a Sunday: a partial trailing week would dilute the weekly buckets.
  installGains.pop();
  starGains.pop();

  let installs = 5_000;
  let stars = 100;
  const points: DataPoint[] = [makePoint(weekDayIso(0), { installs, stars })];
  installGains.forEach((gain, index) => {
    installs += gain;
    stars += starGains[index];
    points.push(makePoint(weekDayIso(index + 1), { installs, stars }));
  });

  return points;
}

describe('computeInsights — star/install correlation', () => {
  it('reports stars and installs moving together', () => {
    const data = weeklyRateSeries(
      [10, 40, 10, 40, 10, 40, 10, 40, 10],
      [1, 5, 1, 5, 1, 5, 1, 5, 1]
    );
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
    });

    const correlation = insights.find((entry) => entry.id === 'star-install-correlation');
    expect(correlation).toMatchObject({ priority: 'medium', category: 'github' });
    expect(correlation?.title).toBe('Community activity and installs move together');
    expect(correlation?.evidence).toMatch(/^r = 1\.00 over \d+ paired weeks\.$/);
    expect(correlation?.actionHref).toBe('/extension/test.ext/github');
    expect(correlation?.description).toContain('Correlation is not causation');
  });

  it('reports stars and installs moving apart', () => {
    const data = weeklyRateSeries(
      [10, 40, 10, 40, 10, 40, 10, 40, 10],
      [5, 1, 5, 1, 5, 1, 5, 1, 5]
    );
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    const correlation = insights.find((entry) => entry.id === 'star-install-correlation');
    expect(correlation?.title).toBe('Community activity and installs moved apart');
    expect(correlation?.evidence).toMatch(/^r = -1\.00 over \d+ paired weeks\.$/);
  });

  it('stays silent when the star channel never moved', () => {
    const data = weeklyRateSeries([10, 40, 10, 40, 10, 40, 10, 40], [2, 2, 2, 2, 2, 2, 2, 2]);
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).not.toContain('star-install-correlation');
  });

  it('stays silent without a GitHub channel', () => {
    const data = quietSeries();
    const insights = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(insights)).not.toContain('star-install-correlation');
  });
});

describe('computeInsights — benchmark position', () => {
  const benchmark = {
    installPercentile: 20,
    sampleSize: 9,
    category: 'AI',
    snapshotAt: '2026-11-30T06:00:00.000Z',
  } as const;

  it('reports an install base below the category median', () => {
    const data = quietSeries();
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
      benchmark,
    });

    const position = insights.find((entry) => entry.id === 'benchmark-below-median');
    expect(position).toMatchObject({ priority: 'medium', category: 'benchmarks' });
    expect(position?.title).toBe('Install count is below the AI median');
    expect(position?.evidence).toBe('P20 among 9 comparable peers, snapshot 2026-11-30.');
    expect(position?.actionHref).toBe('/extension/test.ext/benchmarks');
    expect(position?.description).toContain('not the whole Marketplace');
  });

  it('omits the snapshot date when the percentile set has none', () => {
    const data = quietSeries();
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      benchmark: { ...benchmark, snapshotAt: null },
    });

    expect(insights.find((entry) => entry.id === 'benchmark-below-median')?.evidence).toBe(
      'P20 among 9 comparable peers.'
    );
  });

  it('stays silent at or above the median, and without a percentile', () => {
    const data = quietSeries();
    const above = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      benchmark: { ...benchmark, installPercentile: 80 },
    });
    const atMedian = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      benchmark: { ...benchmark, installPercentile: INSIGHT_THRESHOLDS.benchmarkPercentileMedian },
    });
    const unknown = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      benchmark: { ...benchmark, installPercentile: null },
    });
    const absent = computeInsights({ data, releases: [], clock: freshClock(data) });

    for (const insights of [above, atMedian, unknown, absent]) {
      expect(ids(insights)).not.toContain('benchmark-below-median');
    }
  });
});

describe('computeInsights — goal outlook', () => {
  const goal = (target: number, metric: Goal['metric'] = 'marketplaceInstalls'): Goal => ({
    version: 1,
    metric,
    target,
  });

  it('reports a goal the current trend does not reach', () => {
    const data = makeSeries({ count: 40, startIso: START, installsAt: 1_000, installsStep: 5 });
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      extensionId: 'test.ext',
      goal: goal(50_000_000),
    });

    const outlook = insights.find((entry) => entry.id === 'goal-unreachable');
    expect(outlook).toMatchObject({ priority: 'high', category: 'forecast' });
    expect(outlook?.title).toBe('Install goal is out of reach at the current trend');
    expect(outlook?.description).toContain(`${INSIGHT_THRESHOLDS.goalHorizonMonths} months`);
    expect(outlook?.evidence).toContain('Target 50,000,000 installs');
    expect(outlook?.actionHref).toBe('/extension/test.ext/forecasts');
  });

  it('names downloads when the goal tracks total downloads', () => {
    const data = makeSeries({
      count: 40,
      startIso: START,
      installsAt: 1_000,
      installsStep: 5,
      downloadsAt: 500,
      downloadsStep: 2,
    });
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      goal: goal(90_000_000, 'totalDownloads'),
    });

    expect(insights.find((entry) => entry.id === 'goal-unreachable')?.evidence).toContain(
      'Target 90,000,000 downloads'
    );
  });

  it('stays silent when the goal is already reached or no goal is set', () => {
    const data = makeSeries({ count: 40, startIso: START, installsAt: 1_000, installsStep: 5 });
    const reached = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      goal: goal(100),
    });
    const absent = computeInsights({ data, releases: [], clock: freshClock(data) });

    expect(ids(reached)).not.toContain('goal-unreachable');
    expect(ids(absent)).not.toContain('goal-unreachable');
  });

  it('stays silent when the series cannot be forecast at all', () => {
    const data = [makePoint(dayIso(0), { installs: 1_000 }), makePoint(dayIso(1), { installs: 1_010 })];
    const insights = computeInsights({
      data,
      releases: [],
      clock: freshClock(data),
      goal: goal(50_000_000),
    });

    expect(ids(insights)).not.toContain('goal-unreachable');
  });
});

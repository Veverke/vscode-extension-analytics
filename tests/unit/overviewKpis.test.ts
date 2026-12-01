import { describe, expect, it } from 'vitest';
import { buildOverviewKpis } from '../../src/routes/workspaces/overviewKpis';
import type { DataPoint } from '../../src/types/schema';

function point(options: {
  installs: number;
  downloads?: number;
  rating?: number;
  ratingCount?: number;
}): DataPoint {
  return {
    ts: '2026-06-01T00:00:00.000Z',
    marketplace: {
      installs: options.installs,
      updates: 0,
      averageRating: options.rating,
      ratingCount: options.ratingCount ?? 0,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx:
      options.downloads === undefined
        ? null
        : { downloads: options.downloads, averageRating: null, ratingCount: 0 },
    github: null,
  };
}

describe('buildOverviewKpis', () => {
  it('returns no KPIs for an empty series', () => {
    expect(buildOverviewKpis([])).toEqual([]);
  });

  it('emits only the installs KPI when channels and ratings are missing', () => {
    const kpis = buildOverviewKpis([point({ installs: 1234 })]);
    expect(kpis).toHaveLength(1);
    expect(kpis[0]).toMatchObject({
      id: 'installs',
      label: 'Marketplace installs',
      value: '1,234',
    });
  });

  it('adds total downloads and rating when present', () => {
    const kpis = buildOverviewKpis([
      point({ installs: 1000, downloads: 250, rating: 4.26, ratingCount: 7 }),
    ]);
    expect(kpis.map((kpi) => kpi.id)).toEqual(['installs', 'totalDownloads', 'rating']);
    // Total downloads = Marketplace installs + Open VSX downloads (P0 §5.2).
    expect(kpis[1].value).toBe('1,250');
    expect(kpis[1].tooltip).toBe('Marketplace installs + 250 Open VSX downloads.');
    expect(kpis[2].value).toBe('4.3');
    expect(kpis[2].tooltip).toBe('7 ratings');
  });

  it('reads the latest sample, not the first', () => {
    const kpis = buildOverviewKpis([
      point({ installs: 10 }),
      point({ installs: 99, downloads: 3 }),
    ]);
    expect(kpis[0].value).toBe('99');
    expect(kpis[1].value).toBe('102');
  });

  it('emits the 30-day growth KPI with a tone that matches its sign', () => {
    const growing = buildOverviewKpis([point({ installs: 100 })], { growth30d: 0.12 });
    const growth = growing.find((kpi) => kpi.id === 'growth');
    expect(growth).toMatchObject({ value: '+12.0%', deltaTone: 'positive' });

    const shrinking = buildOverviewKpis([point({ installs: 100 })], { growth30d: -0.04 });
    expect(shrinking.find((kpi) => kpi.id === 'growth')).toMatchObject({
      value: '-4.0%',
      deltaTone: 'negative',
    });

    const flat = buildOverviewKpis([point({ installs: 100 })], { growth30d: 0 });
    expect(flat.find((kpi) => kpi.id === 'growth')).toMatchObject({
      value: '+0.0%',
      deltaTone: 'neutral',
    });
  });

  it('emits the next-milestone KPI with the remaining progress', () => {
    const kpis = buildOverviewKpis([point({ installs: 8_420 })], {
      nextMilestone: { target: 10_000, reached: false, progressPct: 84.2 },
    });
    expect(kpis.find((kpi) => kpi.id === 'milestone')).toMatchObject({
      value: '8,420 / 10,000',
      delta: '84% of the way',
      deltaTone: 'neutral',
    });
  });

  it('keeps the strip at six cards, dropping the least important last', () => {
    const kpis = buildOverviewKpis(
      [
        {
          ...point({ installs: 1000, downloads: 250, rating: 4.5, ratingCount: 4 }),
          github: { stars: 12, forks: 1, contributions: 2 },
        },
      ],
      { growth30d: 0.1, nextMilestone: { target: 5000, reached: false, progressPct: 20 } }
    );
    expect(kpis).toHaveLength(6);
    expect(kpis.map((kpi) => kpi.id)).toEqual([
      'installs',
      'totalDownloads',
      'rating',
      'stars',
      'growth',
      'milestone',
    ]);
  });
});

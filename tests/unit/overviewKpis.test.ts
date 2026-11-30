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

  it('adds downloads and rating when present', () => {
    const kpis = buildOverviewKpis([
      point({ installs: 1000, downloads: 250, rating: 4.26, ratingCount: 7 }),
    ]);
    expect(kpis.map((kpi) => kpi.id)).toEqual(['installs', 'downloads', 'rating']);
    expect(kpis[1].value).toBe('250');
    expect(kpis[2].value).toBe('4.3');
    expect(kpis[2].tooltip).toBe('7 ratings');
  });

  it('reads the latest sample, not the first', () => {
    const kpis = buildOverviewKpis([
      point({ installs: 10 }),
      point({ installs: 99, downloads: 3 }),
    ]);
    expect(kpis[0].value).toBe('99');
    expect(kpis[1].value).toBe('3');
  });
});

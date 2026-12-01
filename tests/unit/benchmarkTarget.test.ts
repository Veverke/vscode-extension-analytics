import { describe, expect, it } from 'vitest';
import { buildBenchmarkTarget } from '../../src/routes/workspaces/benchmarkTarget';
import type { DataPoint, ExtensionEntry } from '../../src/types/schema';

const extension: ExtensionEntry = {
  id: 'test.ext',
  namespace: 'test',
  name: 'ext',
  displayName: 'Test Extension',
  githubRepo: 'test/ext',
  trackedSince: '2026-05-01T00:00:00.000Z',
  categories: ['AI', 'Chat'],
};

const latest: DataPoint = {
  ts: '2026-11-30T06:00:00.000Z',
  marketplace: {
    installs: 12_345,
    updates: 10,
    averageRating: 4.4,
    ratingCount: 21,
    trendingWeekly: 0,
    trendingMonthly: 0,
  },
  openVsx: null,
  github: { stars: 430, forks: 12, contributions: 3 },
};

describe('buildBenchmarkTarget', () => {
  it('builds the target row from the registry entry and the latest sample', () => {
    expect(buildBenchmarkTarget(extension, latest)).toEqual({
      id: 'test.ext',
      displayName: 'Test Extension',
      installs: 12_345,
      averageRating: 4.4,
      ratingCount: 21,
      githubStars: 430,
      githubRepo: 'test/ext',
      categories: ['AI', 'Chat'],
    });
  });

  it('omits the optional fields the registry does not provide', () => {
    const target = buildBenchmarkTarget(
      { ...extension, githubRepo: '', categories: undefined },
      latest
    );

    expect('githubRepo' in target).toBe(false);
    expect('categories' in target).toBe(false);
  });

  it('falls back to unknown values when no sample has been collected', () => {
    const target = buildBenchmarkTarget(
      { ...extension, githubRepo: '', categories: undefined },
      undefined
    );

    expect(target).toMatchObject({
      id: 'test.ext',
      displayName: 'Test Extension',
      installs: 0,
      averageRating: null,
      ratingCount: 0,
      githubStars: null,
    });
  });

  it('reports a missing rating and GitHub channel as unknown, not zero', () => {
    const target = buildBenchmarkTarget(extension, {
      ...latest,
      marketplace: { ...latest.marketplace, averageRating: undefined },
      github: null,
    });

    expect(target.averageRating).toBeNull();
    expect(target.githubStars).toBeNull();
  });
});

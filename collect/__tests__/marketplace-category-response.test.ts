// @vitest-environment node
import { describe, expect, it } from 'vitest';
import categoryFixture from '../../fixtures/data/marketplace-category-response.json';

/**
 * Phase 0 (P0-01) fixture contract test.
 *
 * `fixtures/data/marketplace-category-response.json` is a raw recording of the
 * VS Marketplace gallery `extensionquery` response for a *category* query:
 *
 *   filters[0].criteria = [{ filterType: 5 (Category), value: 'AI' }]
 *   filters[0].pageSize = 5, pageNumber = 1, sortBy = 4 (InstallCount, desc)
 *   flags = 918 = 914 | 4 (IncludeCategoryAndTags)
 *
 * The Benchmarks collector (Phase 7) and `benchmarks.ts` metrics map this shape,
 * so this test pins the fields they depend on. Re-record with:
 *
 *   node scripts/spike-marketplace-category.mjs --category AI --page-size 5
 *
 * Note: `resultMetadata` (category population) and `pagingToken` live on
 * `results[0]`, not on the response root.
 *
 * Contract rationale: docs/decisions/p0-discovery-and-decisions.md §1.
 */

interface GalleryStatistic {
  statisticName: string;
  value: number;
}

interface GalleryVersion {
  version: string;
  lastUpdated: string;
}

interface GalleryExtension {
  publisher?: { publisherName?: string; publisherId?: string };
  extensionName?: string;
  displayName?: string;
  lastUpdated?: string;
  categories?: string[] | null;
  statistics?: GalleryStatistic[];
  versions?: GalleryVersion[];
}

interface GalleryResponse {
  results?: Array<{
    extensions?: GalleryExtension[];
    pagingToken?: string | null;
    resultMetadata?: Array<{
      metadataType: string;
      metadataItems: Array<{ name: string; count: number }>;
    }>;
  }>;
}

const fixture = categoryFixture as unknown as GalleryResponse;
const resultGroup = fixture.results?.[0];
const peers = resultGroup?.extensions ?? [];
const queriedCategory = 'AI';
const requestedPageSize = 5;

function getStatistic(extension: GalleryExtension, name: string): number | undefined {
  return (extension.statistics ?? []).find((stat) => stat.statisticName === name)
    ?.value;
}

function categoryPopulation(): number | undefined {
  const resultCount = (resultGroup?.resultMetadata ?? []).find(
    (metadata) => metadata.metadataType === 'ResultCount'
  );
  return (resultCount?.metadataItems ?? []).find((item) => item.name === 'TotalCount')
    ?.count;
}

describe('marketplace category response fixture (P0-01)', () => {
  it('records one result group honoring the requested page size', () => {
    expect(fixture.results).toHaveLength(1);
    expect(peers).toHaveLength(requestedPageSize);
  });

  it('exposes the identity fields the benchmarks collector maps', () => {
    for (const peer of peers) {
      expect(typeof peer.publisher?.publisherName).toBe('string');
      expect(peer.publisher?.publisherName).not.toBe('');
      expect(peer.publisher?.publisherName).not.toContain(' ');
      expect(typeof peer.extensionName).toBe('string');
      expect(peer.extensionName).not.toBe('');
      expect(typeof peer.displayName).toBe('string');
      expect(peer.displayName).not.toBe('');

      // `lastUpdated` is used as the snapshot timestamp for growth windows.
      expect(typeof peer.lastUpdated).toBe('string');
      expect(Number.isNaN(Date.parse(String(peer.lastUpdated)))).toBe(false);
    }
  });

  it('exposes the numeric statistics a benchmark snapshot needs', () => {
    for (const peer of peers) {
      const installs = getStatistic(peer, 'install');
      const averageRating = getStatistic(peer, 'averagerating');
      const ratingCount = getStatistic(peer, 'ratingcount');

      expect(typeof installs).toBe('number');
      expect(Number.isFinite(installs)).toBe(true);
      expect(installs).toBeGreaterThanOrEqual(0);

      // Rating can legitimately be 0 / absent for unrated extensions; the
      // collector must treat it as "no rating", never as a 0-star rating.
      expect(typeof averageRating).toBe('number');
      expect(averageRating).toBeGreaterThanOrEqual(0);
      expect(averageRating).toBeLessThanOrEqual(5);

      expect(typeof ratingCount).toBe('number');
      expect(Number.isInteger(ratingCount)).toBe(true);
      expect(ratingCount).toBeGreaterThanOrEqual(0);
    }
  });

  it('returns categories for every peer and only peers in the queried category', () => {
    for (const peer of peers) {
      expect(Array.isArray(peer.categories)).toBe(true);
      expect(peer.categories?.length ?? 0).toBeGreaterThan(0);
      expect(peer.categories).toContain(queriedCategory);
      for (const category of peer.categories ?? []) {
        expect(category.trim()).toBe(category);
        expect(category.length).toBeGreaterThan(0);
      }
    }
  });

  it('returns peers ordered by installs descending (sortBy 4)', () => {
    const installs = peers.map((peer) => getStatistic(peer, 'install') ?? 0);
    const sorted = [...installs].sort((a, b) => b - a);
    expect(installs).toEqual(sorted);
  });

  it('returns a version and publish timestamp per peer for release signals', () => {
    for (const peer of peers) {
      const versions = peer.versions ?? [];
      expect(versions.length).toBeGreaterThanOrEqual(1);
      for (const version of versions) {
        expect(version.version).toMatch(/^\d+\.\d+\.\d+/);
        expect(Number.isNaN(Date.parse(version.lastUpdated))).toBe(false);
      }
    }
  });

  it('reports the category population so percentiles can disclose sample size', () => {
    const population = categoryPopulation();
    expect(typeof population).toBe('number');
    expect(population).toBeGreaterThanOrEqual(peers.length);
    expect(population).toBeGreaterThan(0);
  });
});

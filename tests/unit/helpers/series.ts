import type { DataPoint } from '../../../src/types/schema';

/**
 * Shared builders for Phase 2 metric tests.
 *
 * Tests construct their own series so no assertion depends on the shipped
 * fixtures' extension names, counts, or categories (P0 §6.1 rules).
 */

export interface PointOptions {
  installs: number;
  /** `undefined` → no Open VSX channel (`null`); `null` behaves the same. */
  downloads?: number | null;
  rating?: number;
  ratingCount?: number;
  /** `undefined` → no GitHub channel (`null`). */
  stars?: number | null;
  forks?: number;
  contributions?: number;
}

export function makePoint(ts: string, options: PointOptions): DataPoint {
  const hasOpenVsx = typeof options.downloads === 'number';
  const hasGithub = typeof options.stars === 'number';

  return {
    ts,
    marketplace: {
      installs: options.installs,
      updates: 0,
      averageRating: options.rating,
      ratingCount: options.ratingCount ?? 0,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: hasOpenVsx
      ? { downloads: options.downloads as number, averageRating: null, ratingCount: 0 }
      : null,
    github: hasGithub
      ? {
          stars: options.stars as number,
          forks: options.forks ?? 0,
          contributions: options.contributions ?? 0,
        }
      : null,
  };
}

export interface SeriesOptions {
  count: number;
  /** First sample timestamp. */
  startIso?: string;
  /** Interval between samples in hours (default 24). */
  stepHours?: number;
  /** Installs at the first sample. */
  installsAt?: number;
  /** Installs added per sample. */
  installsStep?: number;
  rating?: number;
  ratingCount?: number;
  /** Open VSX downloads at the first sample; omit for a Marketplace-only series. */
  downloadsAt?: number;
  downloadsStep?: number;
  /** GitHub stars at the first sample; omit for a series without GitHub data. */
  starsAt?: number;
  starsStep?: number;
}

/** Builds a monotonically growing series with optional Open VSX and GitHub channels. */
export function makeSeries(options: SeriesOptions): DataPoint[] {
  const {
    count,
    startIso = '2026-01-01T00:00:00.000Z',
    stepHours = 24,
    installsAt = 100,
    installsStep = 10,
    rating = 4.6,
    ratingCount = 12,
    downloadsAt,
    downloadsStep = 5,
    starsAt,
    starsStep = 1,
  } = options;

  const startMs = Date.parse(startIso);
  const stepMs = stepHours * 60 * 60 * 1000;

  return Array.from({ length: count }, (_unused, index) =>
    makePoint(new Date(startMs + index * stepMs).toISOString(), {
      installs: installsAt + index * installsStep,
      downloads:
        downloadsAt === undefined ? null : downloadsAt + index * downloadsStep,
      rating,
      ratingCount,
      stars: starsAt === undefined ? null : starsAt + index * starsStep,
    })
  );
}

/** ISO timestamp `hours` after the series start, for building fixed clocks. */
export function isoAfter(startIso: string, hours: number): string {
  return new Date(Date.parse(startIso) + hours * 60 * 60 * 1000).toISOString();
}

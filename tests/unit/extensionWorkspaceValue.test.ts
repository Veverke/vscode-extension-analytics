import { describe, expect, it } from 'vitest';
import { buildExtensionWorkspaceValue } from '../../src/utils/extensionWorkspaceValue';
import type {
  DataPoint,
  ExtensionEntry,
  ReleaseEntry,
} from '../../src/types/schema';

const extension: ExtensionEntry = {
  id: 'test.ext',
  namespace: 'test',
  name: 'ext',
  displayName: 'Test Extension',
  githubRepo: 'test/ext',
  trackedSince: '2026-05-01T00:00:00.000Z',
};

function point(ts: string, installs: number, downloads: number | null): DataPoint {
  return {
    ts,
    marketplace: {
      installs,
      updates: 0,
      averageRating: 4.5,
      ratingCount: 10,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx:
      downloads === null
        ? null
        : { downloads, averageRating: null, ratingCount: 0 },
    github: null,
  };
}

const data = [
  point('2026-06-01T00:00:00.000Z', 100, 10),
  point('2026-06-02T00:00:00.000Z', 150, null),
];

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-05-20T00:00:00.000Z', installsAtRelease: 90 },
];

const baseInput = {
  extension,
  data,
  releases,
  events: [
    { ts: '2026-06-02T00:00:00.000Z', label: 'Blog post', type: 'blog' as const },
  ],
  rollups: [],
  releasesLoading: false,
  rollupsLoading: false,
  range: '30d' as const,
};

describe('buildExtensionWorkspaceValue', () => {
  it('derives the context value from the latest sample', () => {
    const value = buildExtensionWorkspaceValue(baseInput);
    expect(value).not.toBeNull();
    expect(value?.extension).toBe(extension);
    expect(value?.currentInstalls).toBe(150);
    expect(value?.currentDownloads).toBeNull();
    expect(value?.clock.asOf).toBe('2026-06-02T00:00:00.000Z');
    expect(value?.lastDataPointMs).toBe(Date.parse('2026-06-02T00:00:00.000Z'));
    expect(value?.range).toBe('30d');
    // One release line + one event line.
    expect(value?.annotations).toHaveLength(2);
  });

  it('keeps an Open VSX download count when the latest point has one', () => {
    const value = buildExtensionWorkspaceValue({
      ...baseInput,
      data: [point('2026-06-02T00:00:00.000Z', 150, 42)],
    });
    expect(value?.currentDownloads).toBe(42);
    expect(value?.currentInstalls).toBe(150);
  });

  it('returns null without an extension or without data', () => {
    expect(buildExtensionWorkspaceValue({ ...baseInput, extension: undefined })).toBeNull();
    expect(buildExtensionWorkspaceValue({ ...baseInput, data: [] })).toBeNull();
  });

  it('falls back to the clock when the latest timestamp is invalid', () => {
    const value = buildExtensionWorkspaceValue({
      ...baseInput,
      data: [point('not-a-date', 5, null)],
    });
    expect(value?.clock.asOfMs).toBe(0);
    expect(value?.lastDataPointMs).toBe(0);
  });
});

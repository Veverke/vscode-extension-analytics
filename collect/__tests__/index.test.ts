// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';

vi.mock('../storage.js', () => ({
  readExtensionRegistry: vi.fn(),
  writeExtensionRegistry: vi.fn(),
  appendDataPoint: vi.fn(),
  ensureDataDir: vi.fn(),
  readReleases: vi.fn().mockReturnValue([]),
  writeReleases: vi.fn(),
  readContributors: vi.fn().mockReturnValue(null),
  writeContributors: vi.fn(),
  readTimeSeries: vi.fn().mockReturnValue([]),
  getDataDir: vi.fn().mockReturnValue('/tmp'),
  extensionDir: vi.fn().mockReturnValue('/tmp'),
  ensureExtensionDir: vi.fn().mockReturnValue('/tmp'),
  setDataDir: vi.fn(),
}));

vi.mock('../marketplace.js', () => ({
  fetchMarketplaceStats: vi.fn(),
  fetchReleaseHistory: vi.fn().mockResolvedValue([]),
  fetchMarketplaceExtensionInfo: vi.fn().mockResolvedValue({
    id: null,
    displayName: null,
    publisher: null,
    categories: [],
  }),
}));

vi.mock('../openvsx.js', () => ({
  fetchOpenVsxStats: vi.fn(),
}));

vi.mock('../github-stats.js', () => ({
  fetchGitHubStats: vi.fn().mockResolvedValue({ stars: 10, forks: 3, contributions: 25 }),
  fetchGitHubActivity: vi.fn().mockResolvedValue({
    snapshot: { stars: 10, forks: 3, contributions: 25 },
    contributors: [],
  }),
  githubHeaders: vi.fn().mockReturnValue({}),
}));

// The real enrichment reads GitHub profiles; the wiring tests below only need
// to see the people come through, so the module is stubbed and profiled in its
// own test file.
vi.mock('../github-contributors.js', () => ({
  buildProfileCache: vi.fn().mockReturnValue({}),
  createContributorsSnapshot: vi.fn(
    (repo: string, contributors: unknown[], generatedAt: string) => ({
      repo,
      contributors,
      generatedAt,
    })
  ),
  enrichGitHubContributors: vi.fn(async (contributors: unknown[]) => contributors),
}));

import { runCollector, mergeReleases } from '../index.js';
import * as storage from '../storage.js';
import * as marketplace from '../marketplace.js';
import * as openvsx from '../openvsx.js';
import type { ExtensionEntry, MarketplaceSnapshot, OpenVsxSnapshot } from '../../src/types/schema.js';

const mockEntry: ExtensionEntry = {
  id: 'Veverke.chatwizard',
  namespace: 'Veverke',
  name: 'chatwizard',
  displayName: 'Chat Wizard',
  githubRepo: 'Veverke/chatwizard',
  trackedSince: '2026-01-01T00:00:00Z',
};

const mockMarketplace: MarketplaceSnapshot = {
  installs: 1000,
  updates: 200,
  averageRating: 4.5,
  ratingCount: 5,
  trendingWeekly: 0.1,
  trendingMonthly: 0.5,
};

const mockOpenVsx: OpenVsxSnapshot = {
  downloads: 500,
  averageRating: null,
  ratingCount: 0,
};

describe('collector index', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collector-test-'));
    vi.clearAllMocks();
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns exit code 0 when registry is empty', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([]);
    const code = await runCollector();
    expect(code).toBe(0);
  });

  it('returns exit code 0 when at least one extension succeeds', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(mockOpenVsx);
    vi.mocked(storage.readReleases).mockReturnValue([]);

    const code = await runCollector();
    expect(code).toBe(0);
    expect(storage.appendDataPoint).toHaveBeenCalledOnce();
  });

  it('returns exit code 1 when all extensions fail', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockRejectedValue(
      new Error('Network error')
    );

    const code = await runCollector();
    expect(code).toBe(1);
  });

  it('constructs DataPoint with correct ts format', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(null);
    vi.mocked(storage.readReleases).mockReturnValue([]);

    await runCollector();

    const appendCall = vi.mocked(storage.appendDataPoint).mock.calls[0];
    expect(appendCall[0]).toBe('Veverke.chatwizard');
    expect(appendCall[1].ts).toBeTruthy();
    expect(new Date(appendCall[1].ts).toISOString()).toBe(appendCall[1].ts);
    expect(appendCall[1].openVsx).toBeNull();
  });

  it('writes releases when new versions are found', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00Z', installsAtRelease: 0 },
    ]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(mockOpenVsx);
    vi.mocked(storage.readReleases).mockReturnValue([]);

    const code = await runCollector();
    expect(code).toBe(0);
    expect(storage.writeReleases).toHaveBeenCalledOnce();
  });

  it('does not write releases when no new versions', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00Z', installsAtRelease: 0 },
    ]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(mockOpenVsx);
    vi.mocked(storage.readReleases).mockReturnValue([
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00Z', installsAtRelease: 100 },
    ]);

    const code = await runCollector();
    expect(code).toBe(0);
    expect(storage.writeReleases).not.toHaveBeenCalled();
  });

  it('writes the per-contributor snapshot when GitHub activity is available', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(mockOpenVsx);
    vi.mocked(storage.readReleases).mockReturnValue([]);

    const githubStats = await import('../github-stats.js');
    vi.mocked(githubStats.fetchGitHubActivity).mockResolvedValue({
      snapshot: { stars: 10, forks: 3, contributions: 6 },
      contributors: [
        { login: 'mikemikimike', commits: 0, issues: 0, prs: 1, reviews: 0, contributions: 1 },
        { login: 'yuw0001', commits: 0, issues: 1, prs: 0, reviews: 0, contributions: 1 },
        { login: 'ticzz', commits: 0, issues: 1, prs: 0, reviews: 0, contributions: 1 },
      ],
    });

    // The enrichment logger must surface a failed profile lookup as a warning.
    const githubContributors = await import('../github-contributors.js');
    vi.mocked(githubContributors.enrichGitHubContributors).mockImplementationOnce(
      async (contributors, options) => {
        options.logger?.('[github-contributors] Profile lookup failed for mikemikimike');
        return [...contributors];
      }
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const code = await runCollector();

    expect(code).toBe(0);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Profile lookup failed for mikemikimike')
    );
    warn.mockRestore();
    expect(storage.writeContributors).toHaveBeenCalledOnce();
    const [id, snapshot] = vi.mocked(storage.writeContributors).mock.calls[0];
    expect(id).toBe('Veverke.chatwizard');
    expect(snapshot.repo).toBe('Veverke/chatwizard');
    expect(snapshot.contributors.map((contributor) => contributor.login)).toEqual([
      'mikemikimike',
      'yuw0001',
      'ticzz',
    ]);
  });

  it('handles GitHub stats fetch failure gracefully', async () => {
    vi.mocked(storage.readExtensionRegistry).mockReturnValue([mockEntry]);
    vi.mocked(marketplace.fetchMarketplaceStats).mockResolvedValue(mockMarketplace);
    vi.mocked(marketplace.fetchReleaseHistory).mockResolvedValue([]);
    vi.mocked(openvsx.fetchOpenVsxStats).mockResolvedValue(mockOpenVsx);
    vi.mocked(storage.readReleases).mockReturnValue([]);

    // Import the mocked module to override the mock
    const githubStats = await import('../github-stats.js');
    vi.mocked(githubStats.fetchGitHubActivity).mockRejectedValue(new Error('API error'));

    const code = await runCollector();
    expect(code).toBe(0);
    expect(storage.appendDataPoint).toHaveBeenCalledOnce();
    // A failed scan must not erase the last known contributors list.
    expect(storage.writeContributors).not.toHaveBeenCalled();
  });
});

describe('mergeReleases', () => {
  it('new version detection — only appends versions not already stored', () => {
    const stored = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 50, downloadsAtRelease: 10 },
    ];
    const fetched = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 0 },
      { version: '1.1.0', publishedAt: '2026-04-01T00:00:00.000Z', installsAtRelease: 0 },
    ];
    const result = mergeReleases(stored, fetched, 120, 60);

    expect(result).toHaveLength(2);
    expect(result[0].installsAtRelease).toBe(50);
    expect(result[0].downloadsAtRelease).toBe(10);
    expect(result[1].version).toBe('1.1.0');
    expect(result[1].installsAtRelease).toBe(120);
    expect(result[1].downloadsAtRelease).toBe(60);
  });

  it('no new versions — returns stored unchanged', () => {
    const stored = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 50 },
    ];
    const fetched = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 0 },
    ];
    const result = mergeReleases(stored, fetched, 120, 60);
    expect(result).toHaveLength(1);
    expect(result[0].installsAtRelease).toBe(50);
  });

  it('empty stored — all fetched are new with currentInstalls and currentDownloads', () => {
    const stored: import('../../src/types/schema.js').ReleaseEntry[] = [];
    const fetched = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 0 },
      { version: '1.1.0', publishedAt: '2026-04-01T00:00:00.000Z', installsAtRelease: 0 },
    ];
    const result = mergeReleases(stored, fetched, 200, 90);
    expect(result).toHaveLength(2);
    expect(result[0].installsAtRelease).toBe(200);
    expect(result[0].downloadsAtRelease).toBe(90);
    expect(result[1].installsAtRelease).toBe(200);
    expect(result[1].downloadsAtRelease).toBe(90);
  });

  it('sets downloadsAtRelease to null when currentDownloads is null', () => {
    const stored: import('../../src/types/schema.js').ReleaseEntry[] = [];
    const fetched = [
      { version: '1.0.0', publishedAt: '2026-03-18T00:00:00.000Z', installsAtRelease: 0 },
    ];
    const result = mergeReleases(stored, fetched, 200, null);
    expect(result).toHaveLength(1);
    expect(result[0].downloadsAtRelease).toBeNull();
  });
});

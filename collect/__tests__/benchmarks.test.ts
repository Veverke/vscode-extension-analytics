// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setDataDir, getDataDir } from '../storage.js'
import {
  BENCHMARK_MAX_PEERS,
  buildBenchmarkIndex,
  buildBenchmarkSnapshot,
  dedupeBenchmarkPeers,
  groupRegistryByCategory,
  mergeCategoryPeers,
  pruneSnapshots,
  runBenchmarks,
  snapshotDayKey,
  upsertSnapshot,
} from '../benchmarks.js'
import {
  buildCategoryQuery,
  dedupeCategoryPeers,
  extractGitHubRepo,
  listCategoryPeers,
  toCategoryPeer,
} from '../marketplaceCatalog.js'
import { resolveRegistryCategories } from '../categories.js'
import { attachPeerStars, fetchRepoStars } from '../github-stars.js'
import {
  buildTargetPeer,
  loadFixturePeers,
  runBenchmarksCli,
} from '../benchmarks-cli.js'
import { slugifyCategory, UNCATEGORIZED_CATEGORY } from '../../src/utils/category.js'
import categoryFixture from '../../fixtures/data/marketplace-category-response.json'
import type {
  BenchmarkIndex,
  BenchmarkPeer,
  BenchmarkSnapshot,
  DataPoint,
  ExtensionEntry,
} from '../../src/types/schema.js'

const fixture = categoryFixture as unknown as {
  results: Array<{
    extensions: unknown[]
    resultMetadata?: Array<{
      metadataType: string
      metadataItems: Array<{ name: string; count: number }>
    }>
  }>
}

function galleryResponse(extensions: unknown[], total?: number) {
  return {
    results: [
      {
        extensions,
        resultMetadata:
          total === undefined
            ? []
            : [
                {
                  metadataType: 'ResultCount',
                  metadataItems: [{ name: 'TotalCount', count: total }],
                },
              ],
      },
    ],
  }
}

function mockJson(payload: unknown, status = 200): void {
  global.fetch = vi.fn().mockResolvedValue({
    ok: status < 400,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: () => Promise.resolve(payload),
    text: () => Promise.resolve(''),
  } as unknown as typeof fetch)
}

function mockHttpError(status: number, body = ''): void {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status,
    statusText: 'Error',
    json: () => Promise.resolve({}),
    text: () => Promise.resolve(body),
  } as unknown as typeof fetch)
}

function peer(id: string, installs: number, extra: Partial<BenchmarkPeer> = {}): BenchmarkPeer {
  return {
    id,
    displayName: id,
    installs,
    averageRating: 4,
    ratingCount: 10,
    githubStars: null,
    ...extra,
  }
}

function snapshot(capturedAt: string, peers: BenchmarkPeer[]): BenchmarkSnapshot {
  return { capturedAt, peers }
}

function entry(overrides: Partial<ExtensionEntry> = {}): ExtensionEntry {
  return {
    id: 'test.ext',
    namespace: 'test',
    name: 'ext',
    displayName: 'Test Extension',
    githubRepo: 'test/ext',
    trackedSince: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('category helpers', () => {
  it('slugs categories the way storage files are named', () => {
    expect(slugifyCategory('AI')).toBe('ai')
    expect(slugifyCategory('SCM Providers')).toBe('scm-providers')
    expect(slugifyCategory('  Data Science  ')).toBe('data-science')
    expect(slugifyCategory('Café & Crème')).toBe('cafe-creme')
  })

  it('gives non-ASCII category labels distinct deterministic slugs', () => {
    const first = slugifyCategory('日本語')
    const second = slugifyCategory('中文')
    expect(first).toMatch(/^category-[a-z0-9]+$/)
    expect(first).toBe(slugifyCategory('日本語'))
    expect(first).not.toBe(second)
  })

  it('groups the registry by resolved primary category', () => {
    const groups = groupRegistryByCategory([
      entry({ id: 'a.one', primaryCategory: 'AI' }),
      entry({ id: 'a.two', categories: ['AI', 'Chat'] }),
      entry({ id: 'a.three' }),
    ])

    expect([...groups.keys()].sort()).toEqual(
      ['AI', UNCATEGORIZED_CATEGORY].sort()
    )
    expect(groups.get('AI')).toHaveLength(2)
  })

describe('marketplaceCatalog', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('builds the verified category query (filterType 5, flags 918, sortBy 4)', () => {
    const query = buildCategoryQuery('AI', 2, 10)
    expect(query.flags).toBe(918)
    expect(query.filters[0]).toMatchObject({
      criteria: [{ filterType: 5, value: 'AI' }],
      pageNumber: 2,
      pageSize: 10,
      sortBy: 4,
      sortOrder: 0,
    })
  })

  it('extracts a GitHub repository only from Marketplace link properties', () => {
    expect(extractGitHubRepo(fixture.results[0].extensions[0] as never)).toBe(
      'microsoft/vscode-copilot-chat'
    )
    expect(extractGitHubRepo({ versions: [] })).toBeNull()
    expect(
      extractGitHubRepo({
        versions: [
          {
            version: '1.0.0',
            lastUpdated: '2026-01-01T00:00:00.000Z',
            properties: [
              {
                key: 'Microsoft.VisualStudio.Services.Links.Source',
                value: 'https://github.com/Owner/Repo.git',
              },
            ],
          },
        ],
      })
    ).toBe('Owner/Repo')
  })

  it('maps a gallery row into a benchmark peer', () => {
    const mapped = toCategoryPeer(fixture.results[0].extensions[0] as never)
    expect(mapped).toMatchObject({
      id: 'GitHub.copilot-chat',
      displayName: 'GitHub Copilot Chat',
      installs: 79502908,
      ratingCount: 425,
      githubStars: null,
      githubRepo: 'microsoft/vscode-copilot-chat',
    })
    expect(mapped?.averageRating).toBeCloseTo(2.7435, 3)
    expect(mapped?.categories).toContain('AI')
  })

  it('rejects a row with no publisher or extension name', () => {
    expect(toCategoryPeer({ extensionName: 'only-name' })).toBeNull()
    expect(toCategoryPeer({ publisher: { publisherName: 'p' } })).toBeNull()
  })

  it('treats a zero average rating as "no rating"', () => {
    const mapped = toCategoryPeer({
      publisher: { publisherName: 'p' },
      extensionName: 'e',
      statistics: [
        { statisticName: 'install', value: 5 },
        { statisticName: 'averagerating', value: 0 },
      ],
    })
    expect(mapped?.averageRating).toBeNull()
  })

  it('deduplicates peers by id, keeping the higher install count', () => {
    const deduped = dedupeCategoryPeers([
      peer('a.b', 10),
      peer('a.b', 20),
      peer('c.d', 5),
    ])
    expect(deduped).toHaveLength(2)
    expect(deduped.find((row) => row.id === 'a.b')?.installs).toBe(20)
  })

  it('lists category peers with the population and descending installs', async () => {
    mockJson(galleryResponse(fixture.results[0].extensions, 5942))

    const result = await listCategoryPeers('AI')

    expect(result.peers).toHaveLength(5)
    expect(result.population).toBe(5942)
    expect(result.pagesFetched).toBe(1)
    const installs = result.peers.map((row) => row.installs)
    expect(installs).toEqual([...installs].sort((a, b) => b - a))
  })

  it('walks pages until the peer cap and never overlaps ids', async () => {
    const all = fixture.results[0].extensions
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(galleryResponse(all.slice(0, 3), 8)),
        text: () => Promise.resolve(''),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(galleryResponse(all.slice(3, 5))),
        text: () => Promise.resolve(''),
      })
    global.fetch = fetchMock as unknown as typeof fetch

    const result = await listCategoryPeers('AI', { maxPeers: 5, pageSize: 3 })

    expect(result.peers).toHaveLength(5)
    expect(result.pagesFetched).toBe(2)
    expect(new Set(result.peers.map((row) => row.id)).size).toBe(5)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caps the result at maxPeers', async () => {
    mockJson(galleryResponse(fixture.results[0].extensions, 5942))
    const result = await listCategoryPeers('AI', { maxPeers: 2 })
    expect(result.peers).toHaveLength(2)
  })

  it('treats an unknown category (HTTP 400) as no peers', async () => {
    mockHttpError(400, "The category 'ZZZ' is not available in language 'en-us'.")
    const result = await listCategoryPeers('ZZZ')
    expect(result).toMatchObject({ category: 'ZZZ', population: null, peers: [] })
  })

  it('returns no peers when the gallery omits results', async () => {
    mockJson({ results: [] })
    const result = await listCategoryPeers('AI')
    expect(result.peers).toEqual([])
    expect(result.population).toBeNull()
  })

  it('rethrows non-400 gallery failures so the category can be marked partial', async () => {
    mockHttpError(503, 'Service Unavailable')
    await expect(listCategoryPeers('AI')).rejects.toThrow('503')
  })
})


describe('resolveRegistryCategories', () => {
  it('resolves and persists a missing primary category once', async () => {
    const fetchCategories = vi.fn().mockResolvedValue(['AI', 'Chat'])
    const persist = vi.fn()

    const result = await resolveRegistryCategories([entry()], {
      fetchCategories,
      persist,
    })

    expect(result.registry[0]).toMatchObject({
      categories: ['AI', 'Chat'],
      primaryCategory: 'AI',
    })
    expect(result.resolvedIds).toEqual(['test.ext'])
    expect(result.failures).toEqual([])
    expect(persist).toHaveBeenCalledOnce()
  })

  it('is idempotent: an existing primaryCategory is never fetched again', async () => {
    const fetchCategories = vi.fn().mockResolvedValue(['Chat'])
    const persist = vi.fn()

    const result = await resolveRegistryCategories(
      [entry({ primaryCategory: 'AI' })],
      { fetchCategories, persist }
    )

    expect(fetchCategories).not.toHaveBeenCalled()
    expect(persist).not.toHaveBeenCalled()
    expect(result.registry[0].primaryCategory).toBe('AI')
  })

  it('falls back to Uncategorized when the lookup succeeds with no categories', async () => {
    const result = await resolveRegistryCategories([entry()], {
      fetchCategories: async () => [],
      persist: () => undefined,
    })
    expect(result.registry[0].primaryCategory).toBe(UNCATEGORIZED_CATEGORY)
    expect(result.registry[0].categories).toBeUndefined()
  })

  it('keeps the entry unresolved on failure so the next run retries', async () => {
    const result = await resolveRegistryCategories([entry()], {
      fetchCategories: async () => {
        throw new Error('gallery down')
      },
      persist: () => undefined,
    })

    expect(result.failures).toEqual([{ id: 'test.ext', error: 'gallery down' }])
    expect(result.registry[0].primaryCategory).toBeUndefined()
    expect(result.resolvedIds).toEqual([])
  })

  it('uses a previously persisted category when the lookup fails', async () => {
    const result = await resolveRegistryCategories(
      [entry({ categories: ['Chat', 'AI'] })],
      {
        fetchCategories: async () => {
          throw new Error('gallery down')
        },
        persist: () => undefined,
      }
    )

    expect(result.failures).toEqual([])
    expect(result.registry[0].primaryCategory).toBe('Chat')
  })

  it('isolates per-entry failures', async () => {
    const result = await resolveRegistryCategories(
      [entry({ id: 'bad.ext' }), entry({ id: 'good.ext' })],
      {
        fetchCategories: async (id) => {
          if (id === 'bad.ext') throw new Error('nope')
          return ['AI']
        },
        persist: () => undefined,
      }
    )

    expect(result.failures).toHaveLength(1)
    expect(result.resolvedIds).toEqual(['good.ext'])
    expect(result.registry[1].primaryCategory).toBe('AI')
  })
})


describe('benchmark snapshots', () => {
  it('deduplicates peers, preferring the higher install count', () => {
    expect(dedupeBenchmarkPeers([peer('a', 1), peer('a', 2)])[0].installs).toBe(2)
  })

  it('always keeps a target outside the top peers and caps at 26', () => {
    const categoryPeers = Array.from({ length: 30 }, (_unused, index) =>
      peer(`peer.${index}`, 1000 - index)
    )
    const target = peer('target.ext', 1)
    const merged = mergeCategoryPeers(categoryPeers, [target])

    expect(merged).toHaveLength(BENCHMARK_MAX_PEERS)
    expect(merged.some((row) => row.id === 'target.ext')).toBe(true)
    expect(merged).toEqual([...merged].sort((a, b) => b.installs - a.installs))
  })

  it('respects a smaller merge cap while keeping the target', () => {
    const merged = mergeCategoryPeers(
      [peer('a', 10), peer('b', 9), peer('c', 8)],
      [peer('target', 1)],
      2
    )
    expect(merged).toHaveLength(2)
    expect(merged.map((row) => row.id)).toContain('target')
  })

  it('builds a UTC snapshot and drops unusable peers', () => {
    const built = buildBenchmarkSnapshot({
      category: 'AI',
      population: 10,
      peers: [peer('a', 1), peer('a', 2), peer('b', Number.NaN)],
      capturedAt: '2026-11-30T06:00:00+02:00',
    })

    expect(built.capturedAt).toBe('2026-11-30T04:00:00.000Z')
    expect(built.peers).toHaveLength(1)
    expect(built.population).toBe(10)
  })

  it('rejects an invalid timestamp and omits an invalid population', () => {
    expect(() =>
      buildBenchmarkSnapshot({
        category: 'AI',
        peers: [],
        capturedAt: 'not-a-date',
      })
    ).toThrow('Invalid capture timestamp')

    const built = buildBenchmarkSnapshot({
      category: 'AI',
      population: Number.NaN,
      peers: [],
      capturedAt: '2026-11-30T00:00:00.000Z',
    })
    expect(built.population).toBeUndefined()
  })

  it('replaces a snapshot captured on the same UTC day and keeps order', () => {
    const first = snapshot('2026-11-02T06:00:00.000Z', [peer('a', 1)])
    const rerun = snapshot('2026-11-02T18:00:00.000Z', [peer('a', 2)])
    const latest = snapshot('2026-11-09T06:00:00.000Z', [peer('a', 3)])

    const next = upsertSnapshot([first, latest], rerun)

    expect(next).toHaveLength(2)
    expect(next[0].capturedAt).toBe('2026-11-02T18:00:00.000Z')
    expect(next[0].peers[0].installs).toBe(2)
    expect(snapshotDayKey(rerun.capturedAt)).toBe('2026-11-02')
    expect(snapshotDayKey('bad')).toBe('')
  })

  it('prunes snapshots outside the retention window and caps at 52', () => {
    const old = snapshot('2024-01-01T00:00:00.000Z', [peer('a', 1)])
    const recent = snapshot('2026-11-02T00:00:00.000Z', [peer('a', 2)])
    const latest = snapshot('2026-11-30T00:00:00.000Z', [peer('a', 3)])

    expect(
      pruneSnapshots([old, recent, latest], {
        nowMs: Date.parse(latest.capturedAt),
        retentionDays: 364,
      }).map((row) => row.capturedAt)
    ).toEqual([recent.capturedAt, latest.capturedAt])

    const many = Array.from({ length: 60 }, (_unused, index) =>
      snapshot(
        new Date(Date.parse('2023-01-01T00:00:00.000Z') + index * 7 * 86_400_000)
          .toISOString(),
        [peer('a', index)]
      )
    )
    expect(
      pruneSnapshots(many, { nowMs: Date.now(), retentionDays: 10_000 })
    ).toHaveLength(52)
    expect(pruneSnapshots([])).toEqual([])
    expect(pruneSnapshots([snapshot('bad', [])])).toEqual([])
  })
})


describe('buildBenchmarkIndex', () => {
  it('builds entries with population, coverage and a stable order', () => {
    const index = buildBenchmarkIndex(
      [
        {
          category: 'Themes',
          slug: 'themes',
          snapshots: [snapshot('2026-11-30T00:00:00.000Z', [peer('a', 1)])],
        },
        {
          category: 'AI',
          slug: 'ai',
          snapshots: [
            snapshot('2026-11-02T00:00:00.000Z', [
              peer('a', 1),
              peer('b', 2),
              peer('c', 3),
            ]),
            snapshot('2026-11-30T00:00:00.000Z', [
              peer('a', 2),
              peer('b', 3),
              peer('c', 4),
            ]),
          ],
        },
      ],
      '2026-11-30T06:00:00.000Z'
    )

    expect(index.categories.map((row) => row.category)).toEqual(['AI', 'Themes'])
    expect(index.categories[0]).toMatchObject({
      peerCount: 3,
      snapshotCount: 2,
      file: 'ai.json',
    })
    expect(index.categories[0].lowCoverage).toBeUndefined()
    expect(index.categories[1]).toMatchObject({
      peerCount: 1,
      snapshotCount: 1,
      lowCoverage: true,
    })
  })

  it('copies the population from the latest snapshot', () => {
    const withPopulation: BenchmarkSnapshot = {
      ...snapshot('2026-11-30T00:00:00.000Z', [peer('a', 1)]),
      population: 42,
    }
    const index = buildBenchmarkIndex(
      [{ category: 'AI', slug: 'ai', snapshots: [withPopulation] }],
      '2026-11-30T06:00:00.000Z'
    )
    expect(index.categories[0].population).toBe(42)
  })

  it('fails on a slug collision and an invalid generated timestamp', () => {
    expect(() =>
      buildBenchmarkIndex(
        [
          { category: 'A B', slug: 'a-b', snapshots: [] },
          { category: 'A-B', slug: 'a-b', snapshots: [] },
        ],
        '2026-11-30T00:00:00.000Z'
      )
    ).toThrow('slug collision')

    expect(() => buildBenchmarkIndex([], 'bad')).toThrow('Invalid index timestamp')
    expect(buildBenchmarkIndex([], '2026-11-30T00:00:00.000Z').categories).toEqual([])
  })
})


describe('runBenchmarks', () => {
  const registry: ExtensionEntry[] = [
    entry({ id: 'test.ext', primaryCategory: 'AI' }),
    entry({ id: 'other.ext', primaryCategory: 'Themes' }),
  ]

  function baseOptions() {
    const writeCategory = vi.fn()
    const writeIndex = vi.fn()
    const removeCategory = vi.fn().mockReturnValue(true)
    return {
      registry,
      capturedAt: '2026-11-30T06:00:00.000Z',
      fetchPeers: vi.fn(async (category: string) => ({
        category,
        population: category === 'AI' ? 5942 : 120,
        peers: [peer(`${category}.peer`, category === 'AI' ? 1000 : 100)],
        pagesFetched: 1,
      })),
      resolveTargetPeer: (item: ExtensionEntry) =>
        peer(item.id, item.id === 'test.ext' ? 10 : 5),
      attachStars: async (peers: readonly BenchmarkPeer[]) => peers,
      readCategory: vi.fn().mockReturnValue([]),
      writeCategory,
      readIndex: vi.fn().mockReturnValue(null),
      writeIndex,
      listCategories: vi.fn().mockReturnValue([]),
      removeCategory,
      logger: () => undefined,
    }
  }

  it('writes every category snapshot and a matching index', async () => {
    const options = baseOptions()
    const result = await runBenchmarks(options)

    expect(result.failures).toEqual([])
    expect(result.writtenCategories.sort()).toEqual(['ai', 'themes'])
    expect(options.writeCategory).toHaveBeenCalledTimes(2)
    expect(options.writeIndex).toHaveBeenCalledOnce()
    expect(result.index.categories.map((row) => row.category)).toEqual([
      'AI',
      'Themes',
    ])

    const aiCall = options.writeCategory.mock.calls.find(([slug]) => slug === 'ai')
    const aiSnapshots = aiCall?.[1] as BenchmarkSnapshot[]
    expect(aiSnapshots[0].peers.map((row) => row.id).sort()).toEqual([
      'AI.peer',
      'test.ext',
    ])
  })

  it('keeps a failed category file and its previous index row', async () => {
    const options = baseOptions()
    options.fetchPeers.mockRejectedValueOnce(new Error('AI down'))
    const previousRow: BenchmarkIndex = {
      generatedAt: '2026-11-23T06:00:00.000Z',
      categories: [
        {
          category: 'AI',
          slug: 'ai',
          file: 'ai.json',
          peerCount: 2,
          firstCapturedAt: '2026-11-02T06:00:00.000Z',
          lastCapturedAt: '2026-11-23T06:00:00.000Z',
          snapshotCount: 4,
        },
      ],
    }
    options.readIndex.mockReturnValue(previousRow)
    options.listCategories.mockReturnValue(['ai', 'themes'])

    const result = await runBenchmarks(options)

    expect(result.failures.map((failure) => failure.category)).toEqual(['AI'])
    expect(result.writtenCategories).toEqual(['themes'])
    expect(result.index.categories.find((row) => row.slug === 'ai')).toMatchObject({
      snapshotCount: 4,
    })
    expect(options.removeCategory).not.toHaveBeenCalledWith('ai')
  })

  it('prunes categories that are no longer tracked', async () => {
    const options = baseOptions()
    options.registry = [entry({ primaryCategory: 'AI' })]
    options.listCategories.mockReturnValue(['ai', 'orphan'])

    const result = await runBenchmarks(options)

    expect(result.prunedCategories).toEqual(['orphan'])
    expect(options.removeCategory).toHaveBeenCalledWith('orphan')
  })

  it('handles an empty registry by writing an empty index and pruning files', async () => {
    const options = baseOptions()
    options.registry = []
    options.listCategories.mockReturnValue(['ai'])

    const result = await runBenchmarks(options)

    expect(result.index.categories).toEqual([])
    expect(result.prunedCategories).toEqual(['ai'])
    expect(options.writeCategory).not.toHaveBeenCalled()
  })

  it('fails fast on a slug collision', async () => {
    const options = baseOptions()
    options.registry = [
      entry({ id: 'a.one', primaryCategory: 'A B' }),
      entry({ id: 'a.two', primaryCategory: 'A-B' }),
    ]

    await expect(runBenchmarks(options)).rejects.toThrow('slug collision')
  })

  it('treats a failed GitHub enrichment as a failed category, not a bad index', async () => {
    const options = baseOptions()
    let first = true
    options.attachStars = async (peers) => {
      if (first) {
        first = false
        throw new Error('github down')
      }
      return peers
    }

    const result = await runBenchmarks(options)

    expect(result.failures.map((failure) => failure.category)).toContain('AI')
    expect(result.index.categories.map((row) => row.category)).toEqual(['Themes'])
  })
})


describe('peer GitHub stars', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('reads stars and forks for one repository', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ stargazers_count: 100, forks_count: 5 }),
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const result = await fetchRepoStars('owner/repo', 'token')

    expect(result).toEqual({ stars: 100, forks: 5 })
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer token'
    )
  })

  it('returns null for a non-ok, malformed or failed response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    }) as unknown as typeof fetch
    expect(await fetchRepoStars('owner/repo', '')).toBeNull()

    mockJson({ stargazers_count: 'many' })
    expect(await fetchRepoStars('owner/repo', '')).toBeNull()

    global.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch
    expect(await fetchRepoStars('owner/repo', '')).toBeNull()
  })

  it('caps lookups, keeps the peer and never fails the snapshot', async () => {
    const lookup = vi.fn(async (repo: string) =>
      repo === 'bad/repo' ? null : { stars: 42, forks: 1 }
    )
    const logger = vi.fn()
    const peers: BenchmarkPeer[] = [
      { ...peer('a', 1), githubRepo: 'good/one' },
      { ...peer('b', 2), githubRepo: 'bad/repo' },
      { ...peer('c', 3), githubRepo: 'good/two' },
      { ...peer('d', 4) },
    ]

    const result = await attachPeerStars(peers, {
      lookup,
      maxRequests: 2,
      logger,
    })

    expect(result.requested).toBe(2)
    expect(result.failed).toBe(1)
    expect(result.peers).toHaveLength(4)
    expect(result.peers[0].githubStars).toBe(42)
    expect(result.peers[1].githubStars).toBeNull()
    expect(result.peers[2].githubStars).toBeNull()
    expect(result.peers[3].githubStars).toBeNull()
    expect(logger).toHaveBeenCalled()
    // Never mutates the input.
    expect(peers[0].githubStars).toBeNull()
  })

  it('isolates a rejected lookup', async () => {
    const result = await attachPeerStars(
      [{ ...peer('a', 1), githubRepo: 'owner/repo' }],
      {
        lookup: async () => {
          throw new Error('rate limited')
        },
      }
    )

    expect(result.failed).toBe(1)
    expect(result.peers[0].githubStars).toBeNull()
  })
})


describe('benchmarks CLI', () => {
  let tmpRoot: string
  let sourceDir: string
  let originalDataDir: string
  let consoleLog: ReturnType<typeof vi.spyOn>

  const point: DataPoint = {
    ts: '2026-11-30T12:00:00.000Z',
    marketplace: {
      installs: 447,
      updates: 0,
      averageRating: 5,
      ratingCount: 1,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: null,
    github: { stars: 8, forks: 1, contributions: 2 },
  }

  beforeEach(() => {
    originalDataDir = getDataDir()
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmarks-cli-'))
    sourceDir = path.join(tmpRoot, 'data')
    fs.mkdirSync(path.join(sourceDir, 'x', 'y'), { recursive: true })
    fs.writeFileSync(
      path.join(sourceDir, 'extensions.json'),
      JSON.stringify([entry({ id: 'x.y', primaryCategory: 'AI' })])
    )
    fs.writeFileSync(
      path.join(sourceDir, 'x', 'y', 'data.json'),
      JSON.stringify([point])
    )
    setDataDir(sourceDir)
    consoleLog = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(() => {
    consoleLog.mockRestore()
    setDataDir(originalDataDir)
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  })

  it('reads synthetic peers from the recorded fixture', () => {
    const fixturePeers = loadFixturePeers()
    expect(fixturePeers.peers).toHaveLength(5)
    expect(fixturePeers.population).toBe(5942)
  })

  it('builds a target peer from the latest sample and handles missing data', () => {
    expect(buildTargetPeer(entry({ id: 'x.y' }))).toMatchObject({
      id: 'x.y',
      installs: 447,
      githubStars: 8,
      averageRating: 5,
    })
    expect(buildTargetPeer(entry({ id: 'missing.ext' }))).toBeNull()

    fs.mkdirSync(path.join(sourceDir, 'bad', 'ext'), { recursive: true })
    fs.writeFileSync(
      path.join(sourceDir, 'bad', 'ext', 'data.json'),
      JSON.stringify([{ ...point, marketplace: { ...point.marketplace, installs: null } }])
    )
    expect(buildTargetPeer(entry({ id: 'bad.ext' }))).toBeNull()
  })

  it('dry run writes valid files to a temp directory without any network call', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new Error('network must not be used'))
    global.fetch = fetchSpy as unknown as typeof fetch
    const outDir = path.join(tmpRoot, 'dry-out')

    const result = await runBenchmarksCli([
      '--dry-run',
      '--out',
      outDir,
      '--captured-at',
      '2026-11-30T06:00:00.000Z',
    ])

    expect(result.exitCode).toBe(0)
    expect(result.dryRun).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()

    const index = JSON.parse(
      fs.readFileSync(path.join(outDir, 'benchmarks', 'index.json'), 'utf-8')
    ) as BenchmarkIndex
    expect(index.categories).toHaveLength(1)
    expect(index.categories[0]).toMatchObject({
      category: 'AI',
      slug: 'ai',
      peerCount: 6,
      snapshotCount: 1,
    })

    const snapshots = JSON.parse(
      fs.readFileSync(path.join(outDir, 'benchmarks', 'ai.json'), 'utf-8')
    ) as BenchmarkSnapshot[]
    expect(snapshots).toHaveLength(1)
    expect(snapshots[0].peers.map((row) => row.id)).toContain('x.y')
  })

  it('live run writes the category file, index and peer stars', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('api.github.com')) {
        return {
          ok: true,
          status: 200,
          json: () => Promise.resolve({ stargazers_count: 10, forks_count: 1 }),
        }
      }
      return {
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve(galleryResponse(fixture.results[0].extensions, 5942)),
        text: () => Promise.resolve(''),
      }
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const result = await runBenchmarksCli([
      '--out',
      sourceDir,
      '--captured-at',
      '2026-11-30T06:00:00.000Z',
    ])

    expect(result.exitCode).toBe(0)
    expect(fs.existsSync(path.join(sourceDir, 'benchmarks', 'ai.json'))).toBe(true)
    const snapshots = JSON.parse(
      fs.readFileSync(path.join(sourceDir, 'benchmarks', 'ai.json'), 'utf-8')
    ) as BenchmarkSnapshot[]
    const alpha = snapshots[0].peers.find((row) => row.id === 'GitHub.copilot-chat')
    expect(alpha?.githubStars).toBe(10)
  })

  it('rejects invalid options and a live --out without a registry', async () => {
    await expect(runBenchmarksCli(['--max-peers', '0'])).rejects.toThrow(
      'Invalid --max-peers'
    )
    await expect(runBenchmarksCli(['--retention-days', '0'])).rejects.toThrow(
      'Invalid --retention-days'
    )
    await expect(
      runBenchmarksCli(['--captured-at', 'not-a-date'])
    ).rejects.toThrow('Invalid --captured-at')

    const emptyDir = path.join(tmpRoot, 'empty')
    fs.mkdirSync(emptyDir)
    await expect(runBenchmarksCli(['--out', emptyDir])).rejects.toThrow(
      'has no extensions.json'
    )
  })

  it('prints usage for --help', async () => {
    const result = await runBenchmarksCli(['--help'])
    expect(result.exitCode).toBe(0)
    expect(consoleLog).toHaveBeenCalledWith(expect.stringContaining('Usage:'))
  })
})

describe('benchmark workflow', () => {
  it('runs weekly with a token and commits only benchmark data', () => {
    const workflow = fs.readFileSync(
      new URL('../../.github/workflows/benchmarks.yml', import.meta.url),
      'utf-8'
    )

    expect(workflow).toContain('cron: "0 6 * * 1"')
    expect(workflow).toContain('npx tsx collect/benchmarks-cli.ts')
    expect(workflow).toContain('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}')
    expect(workflow).toContain('contents: write')
    expect(workflow).toContain('data/benchmarks data/extensions.json')
  })
})

})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchGitHubActivity } from '../github-stats'
import {
  buildProfileCache,
  createContributorsSnapshot,
  enrichGitHubContributors,
  fetchGitHubProfile,
  type GitHubProfileCache,
} from '../github-contributors'
import {
  readContributors,
  setDataDir,
  writeContributors,
} from '../storage'
import type { GitHubContributor } from '../../src/types/schema'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const mockFetch = vi.fn()
global.fetch = mockFetch

function jsonResponse(body: unknown) {
  return { ok: true, json: async () => body }
}

/**
 * Responds by URL fragment instead of by call order: the activity scan reads
 * several endpoints in parallel and paginates some of them, so a positional
 * queue would be fragile. The first matching fragment wins; anything unmatched
 * is an empty list.
 */
function mockGitHub(handlers: Array<[fragment: string, respond: (url: string) => unknown]>) {
  mockFetch.mockImplementation(async (url: string) => {
    for (const [fragment, respond] of handlers) {
      if (url.includes(fragment)) return respond(url)
    }
    return jsonResponse([])
  })
}

function contributor(overrides: Partial<GitHubContributor>): GitHubContributor {
  return {
    login: 'someone',
    commits: 0,
    issues: 0,
    prs: 0,
    reviews: 0,
    contributions: 0,
    ...overrides,
  }
}

describe('fetchGitHubActivity', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the aggregate snapshot and one row per non-owner account', async () => {
    mockGitHub([
      [
        '/stargazers?',
        () =>
          jsonResponse([
            { login: 'ticzz' },
            { login: 'starmie' },
            // The owner's own star never becomes a row.
            { login: 'testowner' },
          ]),
      ],
      ['/forks?', () => jsonResponse([{ owner: { login: 'mikemikimike' } }])],
      [
        '/pulls/1/reviews',
        () =>
          jsonResponse([
            { user: { login: 'yuw0001' } },
            // A self-review on your own PR is not a review.
            { user: { login: 'mikemikimike' } },
            { user: { login: 'dependabot[bot]' } },
          ]),
      ],
      ['/pulls/2/reviews', () => jsonResponse([{ user: { login: 'testowner' } }])],
      [
        '/stats/contributors',
        () =>
          jsonResponse([
            { author: { login: 'testowner' }, total: 10 },
            { author: { login: 'mikemikimike' }, total: 4 },
            { author: { login: 'dependabot[bot]' }, total: 2 },
            // Anonymous commits have no account: counted, never listed.
            { author: null, total: 3 },
          ]),
      ],
      [
        '/issues?',
        () =>
          jsonResponse([
            { user: { login: 'yuw0001' } },
            { user: { login: 'ticzz' } },
            { user: { login: 'ticzz' } },
            // A pull request in the issues feed is not an issue.
            { user: { login: 'yuw0001' }, pull_request: {} },
            { user: { login: 'testowner' } },
            // An issue with no author account still counts in the total.
            {},
          ]),
      ],
      [
        '/pulls?',
        () =>
          jsonResponse([
            { number: 1, user: { login: 'mikemikimike' } },
            { number: 2, user: { login: 'testowner' } },
          ]),
      ],
      [
        '/repos/testowner/test-repo',
        () =>
          jsonResponse({
            stargazers_count: 42,
            forks_count: 7,
            owner: { login: 'testowner' },
          }),
      ],
    ])

    const { snapshot, contributors } = await fetchGitHubActivity(
      'testowner/test-repo',
      'token'
    )

    expect(snapshot).toEqual({
      stars: 42,
      forks: 7,
      // 9 non-owner commits (4 + 2 bot + 3 anonymous) + 4 issues + 1 PR + 1 review
      contributions: 15,
      contributionsBreakdown: { commits: 9, issues: 4, prs: 1, reviews: 1 },
      // Distinct non-bot committers, owner included (P6-01).
      contributors: 2,
    })

    // Ranked by everything the account did, not just its activity: one fork is
    // more than one review.
    expect(contributors).toEqual([
      {
        login: 'mikemikimike',
        commits: 4,
        issues: 0,
        prs: 1,
        reviews: 0,
        forks: 1,
        contributions: 5,
      },
      {
        login: 'ticzz',
        commits: 0,
        issues: 2,
        prs: 0,
        reviews: 0,
        stars: 1,
        contributions: 2,
      },
      {
        login: 'dependabot[bot]',
        isBot: true,
        commits: 2,
        issues: 0,
        prs: 0,
        reviews: 0,
        contributions: 2,
      },
      {
        login: 'yuw0001',
        commits: 0,
        issues: 1,
        prs: 0,
        reviews: 1,
        contributions: 2,
      },
      // A supporter with no contributions keeps a row of its own.
      {
        login: 'starmie',
        commits: 0,
        issues: 0,
        prs: 0,
        reviews: 0,
        stars: 1,
        contributions: 0,
      },
    ])
  })

  it('collapses case-variant logins into one row', async () => {
    mockGitHub([
      ['/stats/contributors', () =>
        jsonResponse([
          { author: { login: 'Contributor' }, total: 2 },
          { author: { login: 'contributor' }, total: 3 },
        ])],
      ['/stargazers?', () => jsonResponse([{ login: 'Contributor' }])],
      [
        '/repos/TestOwner/repo',
        () => jsonResponse({ stargazers_count: 1, forks_count: 0, owner: { login: 'TestOwner' } }),
      ],
    ])

    const { contributors } = await fetchGitHubActivity('TestOwner/repo', '')

    expect(contributors).toEqual([
      {
        login: 'Contributor',
        commits: 5,
        issues: 0,
        prs: 0,
        reviews: 0,
        stars: 1,
        contributions: 5,
      },
    ])
  })

  it('lists nobody while the contributor statistics are still being computed', async () => {
    mockGitHub([
      ['/stats/contributors', () => ({ ok: false, status: 202 })],
      [
        '/repos/owner/repo',
        () => jsonResponse({ stargazers_count: 3, forks_count: 1, owner: { login: 'owner' } }),
      ],
    ])

    const { snapshot, contributors } = await fetchGitHubActivity('owner/repo', 'token')

    expect(snapshot.contributions).toBe(0)
    expect(contributors).toEqual([])
  })

  it('keeps the contributions when the star and fork lists cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    mockGitHub([
      ['/stargazers?', () => ({ ok: false, status: 403 })],
      [
        '/forks?',
        () => {
          throw new Error('network down')
        },
      ],
      [
        '/stats/contributors',
        () => jsonResponse([{ author: { login: 'mikemikimike' }, total: 3 }]),
      ],
      [
        '/repos/owner/repo',
        () => jsonResponse({ stargazers_count: 12, forks_count: 4, owner: { login: 'owner' } }),
      ],
    ])

    const { snapshot, contributors } = await fetchGitHubActivity('owner/repo', 'token')

    expect(snapshot.stars).toBe(12)
    expect(contributors).toEqual([
      { login: 'mikemikimike', commits: 3, issues: 0, prs: 0, reviews: 0, contributions: 3 },
    ])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('stargazers'))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('forks'))
    warn.mockRestore()
  })

  it('pages through the star and fork lists and skips nameless entries', async () => {
    const starPage1 = Array.from({ length: 100 }, (_unused, index) => ({
      login: `fan${index}`,
    }))
    const forkPage1 = Array.from({ length: 100 }, (_unused, index) => ({
      owner: { login: `forker${index}` },
    }))

    mockGitHub([
      [
        '/stargazers?per_page=100&page=2',
        // A repeated account, an entry with no account, and a broken one.
        () => jsonResponse([{ login: 'fan0' }, {}, null, { login: 42 }]),
      ],
      ['/stargazers?', () => jsonResponse(starPage1)],
      [
        '/forks?per_page=100&page=2',
        () => jsonResponse([{ owner: { login: 'forker0' } }, { owner: null }]),
      ],
      ['/forks?', () => jsonResponse(forkPage1)],
      [
        '/repos/owner/repo',
        () =>
          jsonResponse({
            stargazers_count: 104,
            forks_count: 102,
            owner: { login: 'owner' },
          }),
      ],
    ])

    const { contributors, snapshot } = await fetchGitHubActivity('owner/repo', 'token')
    const stars = Object.fromEntries(
      contributors.filter((row) => row.stars).map((row) => [row.login, row.stars])
    )
    const forks = Object.fromEntries(
      contributors.filter((row) => row.forks).map((row) => [row.login, row.forks])
    )

    // One row per account across both pages, and a repeat counts twice.
    expect(contributors).toHaveLength(200)
    expect(stars.fan0).toBe(2)
    expect(stars.fan99).toBe(1)
    expect(forks.forker0).toBe(2)
    expect(forks.forker99).toBe(1)
    // The repository's own counters are untouched by the attribution.
    expect(snapshot).toMatchObject({ stars: 104, forks: 102 })
  })

  it('ignores a star list that is not an array', async () => {
    mockGitHub([
      ['/stargazers?', () => jsonResponse({ not: 'a list' })],
      [
        '/repos/owner/repo',
        () => jsonResponse({ stargazers_count: 9, forks_count: 0, owner: { login: 'owner' } }),
      ],
    ])

    const { contributors, snapshot } = await fetchGitHubActivity('owner/repo', 'token')

    expect(contributors).toEqual([])
    expect(snapshot.stars).toBe(9)
  })
})

describe('fetchGitHubProfile', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('maps the public profile fields', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        name: 'Mike Mike',
        location: 'Berlin, Germany',
        avatar_url: 'https://avatars.example.test/mike.png',
        html_url: 'https://github.com/mikemikimike',
      })
    )

    await expect(fetchGitHubProfile('mikemikimike', 'token')).resolves.toEqual({
      name: 'Mike Mike',
      location: 'Berlin, Germany',
      avatarUrl: 'https://avatars.example.test/mike.png',
      htmlUrl: 'https://github.com/mikemikimike',
    })
  })

  it('drops empty profile fields instead of storing nulls', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ name: null, location: '', avatar_url: null, html_url: null })
    )

    await expect(fetchGitHubProfile('ghost', 'token')).resolves.toEqual({})
  })

  it('returns null when GitHub refuses the lookup', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 404 })

    await expect(fetchGitHubProfile('deleted', 'token')).resolves.toBeNull()
  })

  it('returns null for a response that is not an object', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(null))

    await expect(fetchGitHubProfile('weird', 'token')).resolves.toBeNull()
  })
})


describe('enrichGitHubContributors', () => {
  const CONTRIBUTORS: GitHubContributor[] = [
    contributor({ login: 'mikemikimike', prs: 1, contributions: 1 }),
    contributor({ login: 'yuw0001', issues: 2, contributions: 2 }),
    contributor({ login: 'dependabot[bot]', commits: 1, contributions: 1, isBot: true }),
  ]

  it('adds the profile fields and the country inferred from the location', async () => {
    const fetchProfile = vi.fn(async (login: string) =>
      login === 'mikemikimike'
        ? {
            name: 'Mike Mike',
            location: 'Berlin, Germany',
            avatarUrl: 'https://avatars.example.test/mike.png',
            htmlUrl: 'https://github.com/mikemikimike',
          }
        : { location: 'Mumbai, India' }
    )

    const enriched = await enrichGitHubContributors(CONTRIBUTORS, {
      githubToken: 'token',
      fetchProfile,
    })

    expect(enriched[0]).toMatchObject({
      login: 'mikemikimike',
      name: 'Mike Mike',
      location: 'Berlin, Germany',
      country: 'Germany',
      countryCode: 'DE',
      avatarUrl: 'https://avatars.example.test/mike.png',
      htmlUrl: 'https://github.com/mikemikimike',
    })
    expect(enriched[1]).toMatchObject({
      login: 'yuw0001',
      location: 'Mumbai, India',
      country: 'India',
      countryCode: 'IN',
    })
    // Bots are never looked up: GitHub gives them no location worth two requests.
    expect(fetchProfile).toHaveBeenCalledTimes(2)
    expect(enriched[2].country).toBeUndefined()
    expect(enriched[2].isBot).toBe(true)
  })

  it('keeps the cached fields when a lookup fails, and logs it', async () => {
    const cache: GitHubProfileCache = {
      mikemikimike: { name: 'Cached Mike', location: 'Toronto, Canada' },
    }
    const logger = vi.fn()
    const fetchProfile = vi.fn(async () => {
      throw new Error('rate limited')
    })

    const enriched = await enrichGitHubContributors([CONTRIBUTORS[0]], {
      githubToken: '',
      cache,
      fetchProfile,
      logger,
    })

    expect(enriched[0]).toMatchObject({
      name: 'Cached Mike',
      location: 'Toronto, Canada',
      country: 'Canada',
      countryCode: 'CA',
    })
    expect(logger).toHaveBeenCalledWith(
      expect.stringContaining('Profile lookup failed for mikemikimike: rate limited')
    )
  })

  it('falls back to the cache when the profile is gone (null answer)', async () => {
    const enriched = await enrichGitHubContributors([CONTRIBUTORS[1]], {
      githubToken: '',
      cache: { yuw0001: { name: 'Yuw', location: 'Remote' } },
      fetchProfile: vi.fn(async () => null),
    })

    expect(enriched[0]).toMatchObject({ name: 'Yuw', location: 'Remote' })
    // "Remote" names no country: the row stays unknown instead of guessing.
    expect(enriched[0].country).toBeUndefined()
  })

  it('leaves a contributor untouched when nothing is known about the profile', async () => {
    const enriched = await enrichGitHubContributors([CONTRIBUTORS[1]], {
      githubToken: '',
      fetchProfile: vi.fn(async () => null),
    })

    expect(enriched[0]).toEqual(CONTRIBUTORS[1])
  })

  it('survives a non-Error throw without a logger', async () => {
    const enriched = await enrichGitHubContributors([CONTRIBUTORS[1]], {
      githubToken: '',
      fetchProfile: vi.fn(async () => {
        // GitHub clients can throw strings; the collector must not crash on them.
        throw 'boom'
      }),
    })

    expect(enriched[0]).toEqual(CONTRIBUTORS[1])
  })

  it('reuses the cached profile of a supporter instead of re-reading it', async () => {
    const fetchProfile = vi.fn(async (login: string) => ({ name: login }))
    const supporter = contributor({ login: 'fan', stars: 1 })

    const enriched = await enrichGitHubContributors([CONTRIBUTORS[0], supporter], {
      githubToken: 'token',
      cache: { fan: { name: 'Cached Fan', location: 'Berlin, Germany' } },
      fetchProfile,
    })

    // The contributor is re-read; the star-only account keeps its cached row.
    expect(fetchProfile).toHaveBeenCalledTimes(1)
    expect(fetchProfile).toHaveBeenCalledWith('mikemikimike', 'token')
    expect(enriched[1]).toMatchObject({
      login: 'fan',
      name: 'Cached Fan',
      country: 'Germany',
      stars: 1,
    })
  })

  it('bounds the fresh profile lookups for unknown supporters', async () => {
    const fetchProfile = vi.fn(async (login: string) => ({ name: login }))
    const supporters = Array.from({ length: 5 }, (_unused, index) =>
      contributor({ login: `fan${index}`, stars: 1 })
    )

    const enriched = await enrichGitHubContributors(supporters, {
      githubToken: 'token',
      fetchProfile,
      maxSupporterProfiles: 2,
    })

    expect(fetchProfile).toHaveBeenCalledTimes(2)
    expect(enriched.map((person) => person.name)).toEqual([
      'fan0',
      'fan1',
      undefined,
      undefined,
      undefined,
    ])
  })
})

describe('buildProfileCache', () => {
  it('keys every known profile by lower-cased login', () => {
    const cache = buildProfileCache({
      generatedAt: '2026-12-07T10:00:00.000Z',
      repo: 'owner/repo',
      contributors: [
        contributor({ login: 'MikeMike', name: 'Mike', location: 'Berlin, Germany' }),
        contributor({ login: 'ghost' }),
      ],
    })

    expect(cache).toEqual({
      mikemike: { name: 'Mike', location: 'Berlin, Germany' },
    })
  })

  it('handles a missing snapshot', () => {
    expect(buildProfileCache(null)).toEqual({})
    expect(buildProfileCache(undefined)).toEqual({})
  })

  it('skips entries without a login or without any profile field', () => {
    const cache = buildProfileCache({
      generatedAt: '2026-12-07T10:00:00.000Z',
      repo: 'owner/repo',
      contributors: [contributor({ login: '' }), contributor({ login: 'counts-only' })],
    })

    expect(cache).toEqual({})
  })
})

describe('createContributorsSnapshot', () => {
  it('wraps the contributors with the repo and capture time', () => {
    const people = [contributor({ login: 'ticzz', issues: 1, contributions: 1 })]
    const snapshot = createContributorsSnapshot(
      'Veverke/chatwizard',
      people,
      '2026-12-07T10:00:00.000Z'
    )

    expect(snapshot.repo).toBe('Veverke/chatwizard')
    expect(snapshot.generatedAt).toBe('2026-12-07T10:00:00.000Z')
    expect(snapshot.contributors).toEqual(people)
    expect(snapshot.contributors[0]).not.toBe(people[0])
  })
})

describe('contributors storage', () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contributors-storage-'))
    setDataDir(tmpDir)
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('returns null when the file does not exist yet', () => {
    expect(readContributors('test.ext')).toBeNull()
  })

  it('writes and reads the snapshot back', () => {
    const snapshot = {
      generatedAt: '2026-12-07T10:00:00.000Z',
      repo: 'test/ext',
      contributors: [contributor({ login: 'mikemikimike', prs: 1, contributions: 1 })],
    }

    writeContributors('test.ext', snapshot)

    expect(readContributors('test.ext')).toEqual(snapshot)
    const file = path.join(tmpDir, 'test', 'ext', 'contributors.json')
    expect(fs.existsSync(file)).toBe(true)
  })

  it('ignores a corrupt file instead of crashing the collector', () => {
    const dir = path.join(tmpDir, 'test', 'ext')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'contributors.json'), '{ not json', 'utf-8')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(readContributors('test.ext')).toBeNull()
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('contributors.json is not valid JSON')
    )
    warn.mockRestore()
  })
})


import { describe, expect, it } from 'vitest'
import {
  buildContributorStats,
  buildSupporterStats,
  CONTRIBUTOR_KINDS,
  SUPPORTER_KINDS,
  UNKNOWN_COUNTRY,
} from '../../src/metrics/contributors'
import type { GitHubContributor } from '../../src/types/schema'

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

describe('buildContributorStats — active engagement', () => {
  it('ranks contributors by contributions and shares of the total', () => {
    const stats = buildContributorStats([
      contributor({
        login: 'mikemikimike',
        prs: 1,
        contributions: 1,
        country: 'Germany',
        countryCode: 'DE',
        location: 'Berlin, Germany',
      }),
      contributor({
        login: 'yuw0001',
        issues: 2,
        contributions: 2,
        country: 'India',
        countryCode: 'IN',
      }),
      contributor({
        login: 'ticzz',
        commits: 4,
        issues: 1,
        contributions: 5,
        country: 'India',
        countryCode: 'IN',
      }),
    ])

    expect(stats.people).toBe(3)
    expect(stats.total).toBe(8)
    expect(stats.rows.map((row) => row.login)).toEqual(['ticzz', 'yuw0001', 'mikemikimike'])
    expect(stats.rows[0].sharePct).toBeCloseTo(62.5, 5)
    expect(stats.rows[2].sharePct).toBeCloseTo(12.5, 5)
    expect(stats.countries).toBe(2)
    expect(stats.unknownCountryContributors).toBe(0)
  })

  it('never counts stars or forks as contributions', () => {
    const stats = buildContributorStats([
      contributor({ login: 'fan', stars: 1, forks: 3 }),
      contributor({ login: 'dev', commits: 2, contributions: 2, stars: 1 }),
    ])

    // The star-only account is not a contributor at all.
    expect(stats.people).toBe(1)
    expect(stats.total).toBe(2)
    expect(stats.rows.map((row) => row.login)).toEqual(['dev'])
    expect(stats.rows[0].sharePct).toBe(100)
    expect(stats.rows[0].stars).toBe(1)
    // Its country is not part of the contributors' geography either.
    expect(stats.byCountry.map((rollup) => rollup.country)).toEqual([UNKNOWN_COUNTRY])
  })

  it('recomputes the total from the per-kind counts', () => {
    const stats = buildContributorStats([
      contributor({
        login: 'multi',
        commits: 3,
        issues: 1,
        prs: 2,
        reviews: 4,
        // A stale stored total must not win over the parts.
        contributions: 999,
      }),
    ])

    expect(stats.rows[0].total).toBe(10)
    expect(stats.total).toBe(10)
    expect(stats.rows[0].sharePct).toBe(100)
  })

  it('rolls contributions up per country, unknown last, ties by name', () => {
    const stats = buildContributorStats([
      contributor({ login: 'a', commits: 2, country: 'Germany', countryCode: 'DE' }),
      contributor({ login: 'b', issues: 2, country: 'India', countryCode: 'IN' }),
      contributor({ login: 'c', prs: 1 }),
      contributor({ login: 'd', reviews: 3, country: 'India', countryCode: 'IN' }),
    ])

    expect(stats.byCountry.map((rollup) => rollup.country)).toEqual([
      'India',
      'Germany',
      UNKNOWN_COUNTRY,
    ])
    const india = stats.byCountry[0]
    expect(india).toMatchObject({ people: 2, total: 5, countryCode: 'IN' })
    expect(india.sharePct).toBeCloseTo(62.5, 5)
    expect(stats.byCountry[2]).toMatchObject({
      country: UNKNOWN_COUNTRY,
      countryCode: null,
      people: 1,
      total: 1,
    })
    expect(stats.unknownCountryContributors).toBe(1)
    expect(stats.countries).toBe(2)
  })

  it('breaks contribution ties by login so the order is stable', () => {
    const stats = buildContributorStats([
      contributor({ login: 'zoe', commits: 1 }),
      contributor({ login: 'adam', commits: 1 }),
      contributor({ login: 'Mia', commits: 1 }),
    ])

    expect(stats.rows.map((row) => row.login)).toEqual(['adam', 'Mia', 'zoe'])
  })

  it('sanitizes impossible counts instead of propagating NaN', () => {
    const stats = buildContributorStats([
      contributor({
        login: 'odd',
        commits: Number.NaN,
        issues: -4,
        prs: 2.6,
        reviews: Number.POSITIVE_INFINITY,
        stars: Number.NaN,
        forks: -2,
        contributions: 3,
      }),
    ])

    expect(stats.rows[0]).toMatchObject({
      commits: 0,
      issues: 0,
      prs: 3,
      reviews: 0,
      stars: 0,
      forks: 0,
    })
    expect(stats.rows[0].total).toBe(3)
  })

  it('carries the profile fields through, with nulls for missing values', () => {
    const stats = buildContributorStats([
      contributor({
        login: 'ghost',
        name: 'Ghost',
        avatarUrl: 'https://example.test/a.png',
        htmlUrl: 'https://github.com/ghost',
        location: 'Nowhere',
        isBot: true,
        commits: 1,
      }),
    ])

    expect(stats.rows[0]).toMatchObject({
      login: 'ghost',
      name: 'Ghost',
      avatarUrl: 'https://example.test/a.png',
      htmlUrl: 'https://github.com/ghost',
      location: 'Nowhere',
      country: UNKNOWN_COUNTRY,
      countryCode: null,
      isBot: true,
    })
  })

  it('distributes the same totals by type, counting the people behind each kind', () => {
    const stats = buildContributorStats([
      contributor({ login: 'a', commits: 2, prs: 1, stars: 1 }),
      contributor({ login: 'b', issues: 4, forks: 1 }),
    ])

    const byKind = Object.fromEntries(stats.byType.map((rollup) => [rollup.kind, rollup]))
    expect(byKind.commits).toMatchObject({ count: 2, people: 1 })
    expect(byKind.issues).toMatchObject({ count: 4, people: 1 })
    expect(byKind.prs).toMatchObject({ count: 1, people: 1 })
    expect(byKind.reviews).toMatchObject({ count: 0, people: 0 })
    // Support is not a contribution kind at all.
    expect(byKind.stars).toBeUndefined()
    expect(byKind.forks).toBeUndefined()

    // Every share uses the same denominator as the table and the countries.
    expect(byKind.commits.sharePct).toBeCloseTo((2 / 7) * 100, 5)
    expect(stats.byType.map((rollup) => rollup.label)).toEqual(
      CONTRIBUTOR_KINDS.map((kind) => kind.label)
    )
  })

  it('returns an empty model for an empty list', () => {
    const stats = buildContributorStats([])

    expect(stats).toMatchObject({
      people: 0,
      total: 0,
      countries: 0,
      unknownCountryContributors: 0,
      rows: [],
      byCountry: [],
    })
    expect(stats.kinds).toBe(CONTRIBUTOR_KINDS)
    expect(stats.byType).toHaveLength(CONTRIBUTOR_KINDS.length)
    expect(stats.byType.every((rollup) => rollup.count === 0 && rollup.people === 0)).toBe(
      true
    )
  })
})

describe('buildSupporterStats — passive support', () => {
  it('lists only the accounts that starred or forked, with their own shares', () => {
    const stats = buildSupporterStats([
      contributor({ login: 'fan', stars: 1, country: 'India', countryCode: 'IN' }),
      contributor({ login: 'forker', forks: 2, country: 'Germany', countryCode: 'DE' }),
      contributor({ login: 'dev', commits: 40, prs: 3, contributions: 43 }),
    ])

    // A prolific contributor who never starred anything is not a supporter.
    expect(stats.people).toBe(2)
    expect(stats.total).toBe(3)
    expect(stats.rows.map((row) => row.login)).toEqual(['forker', 'fan'])
    expect(stats.rows[0].sharePct).toBeCloseTo(66.666, 2)

    expect(stats.byCountry.map((rollup) => rollup.country)).toEqual(['Germany', 'India'])
    expect(stats.byCountry[0]).toMatchObject({ people: 1, total: 2 })

    const byKind = Object.fromEntries(stats.byType.map((rollup) => [rollup.kind, rollup]))
    expect(byKind.stars).toMatchObject({ count: 1, people: 1 })
    expect(byKind.forks).toMatchObject({ count: 2, people: 1 })
    // Active engagement is not a support kind.
    expect(byKind.commits).toBeUndefined()
    expect(stats.kinds).toBe(SUPPORTER_KINDS)
  })

  it('counts a supporter who did nothing else', () => {
    const stats = buildSupporterStats([
      contributor({ login: 'starmie', stars: 1 }),
      contributor({ login: 'quiet' }),
    ])

    expect(stats.rows.map((row) => row.login)).toEqual(['starmie'])
    expect(stats.rows[0]).toMatchObject({ commits: 0, stars: 1, total: 1 })
  })
})

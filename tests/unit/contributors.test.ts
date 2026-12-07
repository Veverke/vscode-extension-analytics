import { describe, expect, it } from 'vitest'
import {
  buildContributorStats,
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

describe('buildContributorStats', () => {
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

    expect(stats.contributors).toBe(3)
    expect(stats.contributions).toBe(8)
    expect(stats.rows.map((row) => row.login)).toEqual(['ticzz', 'yuw0001', 'mikemikimike'])
    expect(stats.rows[0].sharePct).toBeCloseTo(62.5, 5)
    expect(stats.rows[2].sharePct).toBeCloseTo(12.5, 5)
    expect(stats.countries).toBe(2)
    expect(stats.unknownCountryContributors).toBe(0)
  })

  it('recomputes each total from the per-kind counts', () => {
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

    expect(stats.rows[0].contributions).toBe(10)
    expect(stats.contributions).toBe(10)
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
    expect(india).toMatchObject({ contributors: 2, contributions: 5, countryCode: 'IN' })
    expect(india.sharePct).toBeCloseTo(62.5, 5)
    expect(stats.byCountry[2]).toMatchObject({
      country: UNKNOWN_COUNTRY,
      countryCode: null,
      contributors: 1,
      contributions: 1,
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
        contributions: 3,
      }),
    ])

    expect(stats.rows[0]).toMatchObject({ commits: 0, issues: 0, prs: 3, reviews: 0 })
    expect(stats.rows[0].contributions).toBe(3)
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

  it('returns an empty model for an empty list', () => {
    const stats = buildContributorStats([])

    expect(stats).toEqual({
      contributors: 0,
      contributions: 0,
      countries: 0,
      unknownCountryContributors: 0,
      rows: [],
      byCountry: [],
    })
  })
})

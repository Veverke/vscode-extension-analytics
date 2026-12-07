import type { GitHubContributor } from '../types/schema'

/**
 * Derived view models for the GitHub contributors panel.
 *
 * The collector stores raw per-person counts (`contributors.json`); everything
 * the panel shows — ranking, share of the total, country rollups — is computed
 * here so the table and the country summary can never disagree, and so the
 * numbers are testable without rendering React.
 */

/** Bucket used for contributors whose profile names no recognised country. */
export const UNKNOWN_COUNTRY = 'Unknown'

/** One contributor ready for display, with its share of the total. */
export interface ContributorRow {
  login: string
  name: string | null
  avatarUrl: string | null
  htmlUrl: string | null
  /** Free-text profile location, shown as a tooltip on the country cell. */
  location: string | null
  /** Country name, or `UNKNOWN_COUNTRY` when it could not be inferred. */
  country: string
  countryCode: string | null
  isBot: boolean
  commits: number
  issues: number
  prs: number
  reviews: number
  /** `commits + issues + prs + reviews`. */
  contributions: number
  /** Share of all listed contributions, 0–100. */
  sharePct: number
}

/** Contribution distribution per country. */
export interface CountryRollup {
  /** Country name, or `UNKNOWN_COUNTRY`. */
  country: string
  countryCode: string | null
  /** People from that country who contributed at least once. */
  contributors: number
  contributions: number
  /** Share of all listed contributions, 0–100. */
  sharePct: number
}

/** Everything the contributors panel needs, derived in one pass. */
export interface ContributorStats {
  /** People listed (bots included, owner excluded by the collector). */
  contributors: number
  /** Sum of the listed contributions. */
  contributions: number
  /** Distinct inferred countries, `UNKNOWN_COUNTRY` excluded. */
  countries: number
  /** People whose profile names no recognised country. */
  unknownCountryContributors: number
  /** Busiest first; ties broken by login. */
  rows: ContributorRow[]
  /** Busiest country first, `UNKNOWN_COUNTRY` last. */
  byCountry: CountryRollup[]
}

/** Non-negative integer count; anything else collapses to `0`. */
function toCount(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0
}

/** Orders two country rollups: busiest first, name ascending, unknown last. */
function compareCountry(a: CountryRollup, b: CountryRollup): number {
  const aUnknown = a.countryCode === null
  const bUnknown = b.countryCode === null
  if (aUnknown !== bUnknown) return aUnknown ? 1 : -1
  if (b.contributions !== a.contributions) return b.contributions - a.contributions
  return a.country.localeCompare(b.country)
}

/**
 * Builds the panel view model.
 *
 * An empty list returns zeroed totals and no rows — the workspace renders its
 * "not collected yet" state instead of an empty table.
 */
export function buildContributorStats(
  contributors: readonly GitHubContributor[]
): ContributorStats {
  const base = contributors.map((contributor) => {
    const commits = toCount(contributor.commits)
    const issues = toCount(contributor.issues)
    const prs = toCount(contributor.prs)
    const reviews = toCount(contributor.reviews)
    return {
      login: contributor.login,
      name: contributor.name ?? null,
      avatarUrl: contributor.avatarUrl ?? null,
      htmlUrl: contributor.htmlUrl ?? null,
      location: contributor.location ?? null,
      country: contributor.country ?? UNKNOWN_COUNTRY,
      countryCode: contributor.countryCode ?? null,
      isBot: contributor.isBot === true,
      commits,
      issues,
      prs,
      reviews,
      contributions: commits + issues + prs + reviews,
    }
  })

  const total = base.reduce((sum, row) => sum + row.contributions, 0)

  const rows: ContributorRow[] = base
    .map((row) => ({
      ...row,
      sharePct: total > 0 ? (row.contributions / total) * 100 : 0,
    }))
    .sort(
      (a, b) => b.contributions - a.contributions || a.login.localeCompare(b.login)
    )

  const groups = new Map<string, CountryRollup>()
  for (const row of rows) {
    const key = row.countryCode ?? UNKNOWN_COUNTRY
    const existing = groups.get(key)
    if (existing) {
      existing.contributors += 1
      existing.contributions += row.contributions
    } else {
      groups.set(key, {
        country: row.country,
        countryCode: row.countryCode,
        contributors: 1,
        contributions: row.contributions,
        sharePct: 0,
      })
    }
  }

  const byCountry = [...groups.values()]
    .map((rollup) => ({
      ...rollup,
      sharePct: total > 0 ? (rollup.contributions / total) * 100 : 0,
    }))
    .sort(compareCountry)

  return {
    contributors: rows.length,
    contributions: total,
    countries: byCountry.filter((rollup) => rollup.countryCode !== null).length,
    unknownCountryContributors: byCountry.find((rollup) => rollup.countryCode === null)
      ?.contributors ?? 0,
    rows,
    byCountry,
  }
}

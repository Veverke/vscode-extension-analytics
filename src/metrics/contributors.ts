import type { GitHubContributor } from '../types/schema'

/**
 * Derived view models for the two GitHub distribution panels.
 *
 * Active and passive engagement are never mixed. Contributors *do* things —
 * commits, issues, pull requests, reviews. Supporters *signal* something — a
 * star, a fork — without touching the code. Summing the two would let a single
 * click outweigh a day of work and would make "share of the total" mean two
 * different things, so each panel is built from its own kinds and its own total.
 *
 * The collector stores the raw per-person counts (`contributors.json`);
 * everything a panel shows — ranking, shares, the by-type and by-country
 * rollups — is computed here so no two views of the same numbers can disagree,
 * and so the numbers are testable without rendering React.
 */

/** Bucket used for people whose profile names no recognised country. */
export const UNKNOWN_COUNTRY = 'Unknown'

/** The kinds of *active* engagement the contributors panel distributes. */
export type ContributorKind = 'commits' | 'issues' | 'prs' | 'reviews'

/** The kinds of *passive* support the supporters panel distributes. */
export type SupporterKind = 'stars' | 'forks'

/** Any per-person count a panel distributes. */
export type DistributionKind = ContributorKind | SupporterKind

/** One distributable kind: its key, display label, and singular unit. */
export interface KindDefinition {
  kind: DistributionKind
  /** Human label, e.g. `Pull requests`. */
  label: string
  /** Singular unit used in sentences, e.g. `pull request`. */
  unit: string
}

/** Active engagement, in display order. */
export const CONTRIBUTOR_KINDS: ReadonlyArray<KindDefinition> = [
  { kind: 'commits', label: 'Commits', unit: 'commit' },
  { kind: 'issues', label: 'Issues', unit: 'issue' },
  { kind: 'prs', label: 'Pull requests', unit: 'pull request' },
  { kind: 'reviews', label: 'Reviews', unit: 'review' },
]

/** Passive support, in display order. */
export const SUPPORTER_KINDS: ReadonlyArray<KindDefinition> = [
  { kind: 'stars', label: 'Stars', unit: 'star' },
  { kind: 'forks', label: 'Forks', unit: 'fork' },
]

/** One person ready for display in one distribution, with its share of it. */
export interface DistributionRow {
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
  /** Times this account starred the repository (0 or 1). */
  stars: number
  /** Forks this account made of the repository. */
  forks: number
  /** Sum of the kinds this distribution covers. */
  total: number
  /** Share of this distribution's total, 0–100. */
  sharePct: number
}

/** One kind's totals across everyone listed in a distribution. */
export interface KindRollup {
  kind: DistributionKind
  /** Human label, e.g. `Pull requests`. */
  label: string
  /** Singular unit used in sentences, e.g. `pull request`. */
  unit: string
  /** Sum of that kind across every row. */
  count: number
  /** People who did it at least once. */
  people: number
  /** Share of the distribution's total, 0–100. */
  sharePct: number
}

/** One distribution's totals per country. */
export interface CountryRollup {
  /** Country name, or `UNKNOWN_COUNTRY`. */
  country: string
  countryCode: string | null
  /** People from that country listed with at least one interaction. */
  people: number
  /** Sum of the distribution's kinds for that country. */
  total: number
  /** Share of the distribution's total, 0–100. */
  sharePct: number
}

/** Everything one distribution panel needs, derived in one pass. */
export interface DistributionStats {
  /** Kinds this distribution covers, in display order. */
  kinds: ReadonlyArray<KindDefinition>
  /** People with at least one of those kinds. */
  people: number
  /** Sum of those kinds across everyone listed. */
  total: number
  /** Distinct inferred countries, `UNKNOWN_COUNTRY` excluded. */
  countries: number
  /** People whose profile names no recognised country. */
  unknownCountryContributors: number
  /** Busiest first; ties broken by login. */
  rows: DistributionRow[]
  /** One entry per kind, in {@link KindDefinition} order. */
  byType: KindRollup[]
  /** Busiest country first, `UNKNOWN_COUNTRY` last. */
  byCountry: CountryRollup[]
}

/** Non-negative integer count; anything else collapses to `0`. */
function toCount(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0
}

/** Share of `total` as a percentage, `0` when nothing was recorded. */
function share(value: number, total: number): number {
  return total > 0 ? (value / total) * 100 : 0
}

/** Orders two country rollups: busiest first, name ascending, unknown last. */
function compareCountry(a: CountryRollup, b: CountryRollup): number {
  const aUnknown = a.countryCode === null
  const bUnknown = b.countryCode === null
  if (aUnknown !== bUnknown) return aUnknown ? 1 : -1
  if (b.total !== a.total) return b.total - a.total
  return a.country.localeCompare(b.country)
}

/** Sum of one row over the kinds a distribution covers. */
function totalOf(row: DistributionRow, kinds: ReadonlyArray<KindDefinition>): number {
  return kinds.reduce((sum, { kind }) => sum + row[kind], 0)
}

/**
 * Builds one distribution: only the people who did at least one of `kinds` are
 * listed, and every share is a share of those kinds' own total.
 */
function buildDistribution(
  contributors: readonly GitHubContributor[],
  kinds: ReadonlyArray<KindDefinition>
): DistributionStats {
  const rows: DistributionRow[] = contributors
    .map((contributor) => ({
      login: contributor.login,
      name: contributor.name ?? null,
      avatarUrl: contributor.avatarUrl ?? null,
      htmlUrl: contributor.htmlUrl ?? null,
      location: contributor.location ?? null,
      country: contributor.country ?? UNKNOWN_COUNTRY,
      countryCode: contributor.countryCode ?? null,
      isBot: contributor.isBot === true,
      commits: toCount(contributor.commits),
      issues: toCount(contributor.issues),
      prs: toCount(contributor.prs),
      reviews: toCount(contributor.reviews),
      stars: toCount(contributor.stars),
      forks: toCount(contributor.forks),
      total: 0,
      sharePct: 0,
    }))
    .filter((row) => totalOf(row, kinds) > 0)
    .map((row) => ({ ...row, total: totalOf(row, kinds) }))
    .sort((a, b) => b.total - a.total || a.login.localeCompare(b.login))

  const total = rows.reduce((sum, row) => sum + row.total, 0)
  const shared = rows.map((row) => ({ ...row, sharePct: share(row.total, total) }))

  const groups = new Map<string, CountryRollup>()
  for (const row of shared) {
    const key = row.countryCode ?? UNKNOWN_COUNTRY
    const existing = groups.get(key)
    if (existing) {
      existing.people += 1
      existing.total += row.total
    } else {
      groups.set(key, {
        country: row.country,
        countryCode: row.countryCode,
        people: 1,
        total: row.total,
        sharePct: 0,
      })
    }
  }

  const byCountry = [...groups.values()]
    .map((rollup) => ({ ...rollup, sharePct: share(rollup.total, total) }))
    .sort(compareCountry)

  const byType: KindRollup[] = kinds.map(({ kind, label, unit }) => {
    const count = shared.reduce((sum, row) => sum + row[kind], 0)
    const people = shared.filter((row) => row[kind] > 0).length
    return { kind, label, unit, count, people, sharePct: share(count, total) }
  })

  return {
    kinds,
    people: shared.length,
    total,
    countries: byCountry.filter((rollup) => rollup.countryCode !== null).length,
    unknownCountryContributors:
      byCountry.find((rollup) => rollup.countryCode === null)?.people ?? 0,
    rows: shared,
    byType,
    byCountry,
  }
}

/**
 * Active engagement: commits, issues, pull requests, and reviews.
 *
 * An empty list returns zeroed totals and no rows — the workspace renders its
 * "not collected yet" state instead of an empty table.
 */
export function buildContributorStats(
  contributors: readonly GitHubContributor[]
): DistributionStats {
  return buildDistribution(contributors, CONTRIBUTOR_KINDS)
}

/**
 * Passive support: stars and forks.
 *
 * Someone who starred the repository without ever opening an issue is a
 * supporter, not a contributor — the two panels never share a denominator.
 */
export function buildSupporterStats(
  contributors: readonly GitHubContributor[]
): DistributionStats {
  return buildDistribution(contributors, SUPPORTER_KINDS)
}

import type { ReleaseEntry } from '../types/schema'

/** Releases published during one UTC calendar month. */
export interface MonthlyReleases {
  /** Calendar month, `YYYY-MM` (UTC) — matches `MonthlyRollup.yearMonth`. */
  yearMonth: string
  /** Number of releases published in the month (a month can have 0..N). */
  count: number
  /** Versions published in the month, ascending by publish date. */
  versions: string[]
}

/**
 * Buckets a release history by UTC calendar month.
 *
 * A month can contain any number of releases, so the result is keyed by month
 * and a missing key means "no releases that month" (count `0`). The UTC month
 * boundaries match `computeMonthlyRollup`, so the counts line up with the other
 * Monthly Statistics columns.
 *
 * Entries with an unparsable `publishedAt` are ignored rather than counted in
 * an arbitrary month.
 *
 * @param releases - Release history, as stored in `releases.json` (any order).
 * @returns Map of `YYYY-MM` → monthly release summary, ascending by month.
 */
export function computeMonthlyReleases(
  releases: ReleaseEntry[]
): Map<string, MonthlyReleases> {
  const dated = releases
    .map((release) => ({ release, ms: new Date(release.publishedAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => a.ms - b.ms)

  const byMonth = new Map<string, MonthlyReleases>()

  for (const { release, ms } of dated) {
    const d = new Date(ms)
    const yearMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    const bucket = byMonth.get(yearMonth)
    if (bucket) {
      bucket.count += 1
      bucket.versions.push(release.version)
    } else {
      byMonth.set(yearMonth, {
        yearMonth,
        count: 1,
        versions: [release.version],
      })
    }
  }

  return new Map(Array.from(byMonth.entries()).sort(([a], [b]) => a.localeCompare(b)))
}

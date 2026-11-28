import { describe, it, expect } from 'vitest'
import { computeMonthlyReleases } from '../../src/metrics/monthlyReleases'
import type { ReleaseEntry } from '../../src/types/schema'

function makeRelease(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 0 }
}

describe('computeMonthlyReleases', () => {
  it('returns an empty map for no releases', () => {
    expect(computeMonthlyReleases([]).size).toBe(0)
  })

  it('counts N releases in a single month and lists the versions', () => {
    const byMonth = computeMonthlyReleases([
      makeRelease('1.2.0', '2026-11-19T23:24:40.617Z'),
      makeRelease('1.0.0', '2026-11-01T08:00:00.000Z'),
      makeRelease('1.1.0', '2026-11-15T00:49:45.467Z'),
    ])

    expect(byMonth.size).toBe(1)
    expect(byMonth.get('2026-11')).toEqual({
      yearMonth: '2026-11',
      count: 3,
      versions: ['1.0.0', '1.1.0', '1.2.0'],
    })
  })

  it('splits releases across months, leaving months without releases absent', () => {
    const byMonth = computeMonthlyReleases([
      makeRelease('1.0.0', '2026-01-10T00:00:00.000Z'),
      makeRelease('2.0.0', '2026-03-01T00:00:00.000Z'),
      makeRelease('2.1.0', '2026-03-20T00:00:00.000Z'),
    ])

    expect(Array.from(byMonth.keys())).toEqual(['2026-01', '2026-03'])
    expect(byMonth.get('2026-01')?.count).toBe(1)
    expect(byMonth.get('2026-03')?.count).toBe(2)
    // February had no releases, so callers treat the missing key as 0.
    expect(byMonth.get('2026-02')).toBeUndefined()
  })

  it('buckets by UTC month, not local time', () => {
    const byMonth = computeMonthlyReleases([
      makeRelease('1.0.0', '2026-01-31T23:59:59.999Z'),
      makeRelease('1.1.0', '2026-02-01T00:00:00.000Z'),
    ])

    expect(byMonth.get('2026-01')?.versions).toEqual(['1.0.0'])
    expect(byMonth.get('2026-02')?.versions).toEqual(['1.1.0'])
  })

  it('ignores releases with an unparsable publish date', () => {
    const byMonth = computeMonthlyReleases([
      makeRelease('1.0.0', 'not-a-date'),
      makeRelease('1.1.0', '2026-05-05T00:00:00.000Z'),
    ])

    expect(byMonth.size).toBe(1)
    expect(byMonth.get('2026-05')?.count).toBe(1)
  })
})

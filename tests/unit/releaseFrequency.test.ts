import { describe, expect, it } from 'vitest'
import { computeReleaseFrequency } from '../../src/metrics/releaseFrequency'
import type { ReleaseEntry } from '../../src/types/schema'

function release(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 100 }
}

const AS_OF = Date.parse('2026-06-30T12:00:00.000Z')

const releases: ReleaseEntry[] = [
  release('1.0.0', '2026-04-10T10:00:00.000Z'),
  release('1.1.0', '2026-06-05T10:00:00.000Z'),
  release('1.2.0', '2026-06-20T10:00:00.000Z'),
]

describe('computeReleaseFrequency', () => {
  it('returns no window when the clock is unusable', () => {
    const frequency = computeReleaseFrequency({
      releases,
      range: 'all',
      asOfMs: Number.NaN,
    })

    expect(frequency.months).toEqual([])
    expect(frequency.firstMonth).toBe('')
    expect(frequency.lastMonth).toBe('')
    expect(frequency.insufficientReleases).toBe(true)
  })

  it('keeps the current month even with no releases at all', () => {
    const frequency = computeReleaseFrequency({
      releases: [],
      range: '90d',
      asOfMs: AS_OF,
    })

    expect(frequency.months).toHaveLength(3) // Apr, May, Jun — 90 days back from Jun 30
    expect(frequency.months[frequency.months.length - 1].yearMonth).toBe('2026-06')
    expect(frequency.months.every((month) => month.count === 0)).toBe(true)
    expect(frequency.totalReleases).toBe(0)
    expect(frequency.averageDaysBetweenReleases).toBeNull()
    expect(frequency.insufficientReleases).toBe(true)
  })

  it('counts releases per month and keeps empty months visible', () => {
    const frequency = computeReleaseFrequency({
      releases,
      range: 'all',
      asOfMs: AS_OF,
    })

    expect(frequency.firstMonth).toBe('2026-04')
    expect(frequency.lastMonth).toBe('2026-06')
    expect(frequency.months.map((month) => month.yearMonth)).toEqual([
      '2026-04',
      '2026-05',
      '2026-06',
    ])
    expect(frequency.months.map((month) => month.count)).toEqual([1, 0, 2])
    expect(frequency.months[0].versions).toEqual(['1.0.0'])
    expect(frequency.months[1].versions).toEqual([])
    expect(frequency.months[2].versions).toEqual(['1.1.0', '1.2.0'])
    expect(frequency.totalReleases).toBe(3)
  })

  it('averages intervals whose later release lands in the month', () => {
    const frequency = computeReleaseFrequency({
      releases,
      range: 'all',
      asOfMs: AS_OF,
    })

    // Apr 10 → Jun 5 = 56 days, Jun 5 → Jun 20 = 15 days: both end in June.
    expect(frequency.months[2].rollingAvgInterval).toBeCloseTo((56 + 15) / 2, 5)
    expect(frequency.months[0].rollingAvgInterval).toBeNull()
    expect(frequency.months[1].rollingAvgInterval).toBeNull()
    expect(frequency.averageDaysBetweenReleases).toBeCloseTo((56 + 15) / 2, 5)
  })

  it('measures a fixed range back from the latest collected point', () => {
    const frequency = computeReleaseFrequency({
      releases,
      range: '30d',
      asOfMs: AS_OF,
    })

    // 30 days before Jun 30 is May 31 → May and June only.
    expect(frequency.months.map((month) => month.yearMonth)).toEqual([
      '2026-05',
      '2026-06',
    ])
    expect(frequency.totalReleases).toBe(2)
    expect(frequency.insufficientReleases).toBe(false)
  })

  it('flags fewer than two releases as insufficient', () => {
    const frequency = computeReleaseFrequency({
      releases: [release('1.0.0', '2026-06-05T10:00:00.000Z')],
      range: '90d',
      asOfMs: AS_OF,
    })

    expect(frequency.totalReleases).toBe(1)
    expect(frequency.insufficientReleases).toBe(true)
    expect(frequency.averageDaysBetweenReleases).toBeNull()
    expect(frequency.months[0].rollingAvgInterval).toBeNull()
  })

  it('ignores releases with an unparsable publish date', () => {
    const frequency = computeReleaseFrequency({
      releases: [
        release('0.9.0', 'not-a-date'),
        release('1.0.0', '2026-06-05T10:00:00.000Z'),
        release('1.1.0', '2026-06-20T10:00:00.000Z'),
      ],
      range: '90d',
      asOfMs: AS_OF,
    })

    expect(frequency.totalReleases).toBe(2)
    const june = frequency.months.find((month) => month.yearMonth === '2026-06')
    expect(june?.versions).toEqual(['1.0.0', '1.1.0'])
    expect(frequency.averageDaysBetweenReleases).toBe(15)
  })

  it('caps the month window instead of building an unbounded list', () => {
    const frequency = computeReleaseFrequency({
      releases: [release('1.0.0', '2000-01-01T00:00:00.000Z')],
      range: 'all',
      asOfMs: AS_OF,
    })

    expect(frequency.months).toHaveLength(240)
    expect(frequency.firstMonth).toBe('2000-01')
    expect(frequency.lastMonth).toBe('2019-12')
    expect(frequency.totalReleases).toBe(1)
  })
})


import { describe, it, expect } from 'vitest'
import { computeReleaseCadence } from '../../src/metrics/releaseCadence'
import type { ReleaseEntry } from '../../src/types/schema'

function makeRelease(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 0 }
}

describe('computeReleaseCadence', () => {
  it('returns null measures for no releases', () => {
    const cadence = computeReleaseCadence([])

    expect(cadence.releaseCount).toBe(0)
    expect(cadence.gaps).toEqual([])
    expect(cadence.averageDaysBetweenReleases).toBeNull()
    expect(cadence.longestHiatus).toBeNull()
  })

  it('returns null measures for a single release (no completed interval yet)', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-05-18T08:00:00.000Z'),
    ])

    expect(cadence.releaseCount).toBe(1)
    expect(cadence.gaps).toEqual([])
    expect(cadence.averageDaysBetweenReleases).toBeNull()
    expect(cadence.longestHiatus).toBeNull()
  })

  it('builds one gap per consecutive pair, ascending by publish date', () => {
    // Deliberately unsorted input.
    const cadence = computeReleaseCadence([
      makeRelease('1.2.0', '2026-05-24T14:00:00.000Z'),
      makeRelease('1.0.0', '2026-05-18T08:00:00.000Z'),
      makeRelease('1.1.0', '2026-05-21T10:00:00.000Z'),
    ])

    expect(cadence.releaseCount).toBe(3)
    expect(cadence.gaps).toHaveLength(2)
    expect(cadence.gaps.map((gap) => [gap.fromVersion, gap.toVersion, gap.days])).toEqual([
      ['1.0.0', '1.1.0', 3],
      ['1.1.0', '1.2.0', 3],
    ])
  })

  it('averages the days between consecutive releases', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-01-01T00:00:00.000Z'),
      makeRelease('1.1.0', '2026-01-11T00:00:00.000Z'), // 10 days
      makeRelease('1.2.0', '2026-02-10T00:00:00.000Z'), // 30 days
    ])

    // (10 + 30) / 2 = 20
    expect(cadence.averageDaysBetweenReleases).toBeCloseTo(20)
  })

  it('averages a fractional cadence without rounding it away', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-03-01T00:00:00.000Z'),
      makeRelease('1.1.0', '2026-03-02T12:00:00.000Z'), // 1.5 days
    ])

    expect(cadence.averageDaysBetweenReleases).toBeCloseTo(1.5)
    expect(cadence.gaps[0].days).toBe(2) // rounded for display
  })

  it('finds the longest hiatus and the versions it spans', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-01-01T00:00:00.000Z'),
      makeRelease('1.1.0', '2026-01-05T00:00:00.000Z'), // 4 days
      makeRelease('2.0.0', '2026-04-15T00:00:00.000Z'), // 100 days
      makeRelease('2.1.0', '2026-04-20T00:00:00.000Z'), // 5 days
    ])

    expect(cadence.longestHiatus).toEqual({
      fromVersion: '1.1.0',
      fromPublishedAt: '2026-01-05T00:00:00.000Z',
      toVersion: '2.0.0',
      toPublishedAt: '2026-04-15T00:00:00.000Z',
      days: 100,
    })
  })

  it('resolves ties for the longest hiatus to the earliest interval', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-01-01T00:00:00.000Z'),
      makeRelease('1.1.0', '2026-01-11T00:00:00.000Z'), // 10 days (earliest)
      makeRelease('1.2.0', '2026-01-21T00:00:00.000Z'), // 10 days (tie)
    ])

    expect(cadence.longestHiatus?.fromVersion).toBe('1.0.0')
    expect(cadence.longestHiatus?.toVersion).toBe('1.1.0')
  })

  it('does not count the open-ended time since the newest release', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-01-01T00:00:00.000Z'),
      makeRelease('1.1.0', '2026-01-03T00:00:00.000Z'),
    ])

    // Only the 2-day interval between the two releases is measured, even though
    // months have passed since 1.1.0 shipped.
    expect(cadence.averageDaysBetweenReleases).toBeCloseTo(2)
    expect(cadence.longestHiatus?.days).toBe(2)
  })

  it('ignores releases with an unparsable publish date', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', 'not-a-date'),
      makeRelease('1.1.0', '2026-05-18T08:00:00.000Z'),
      makeRelease('1.2.0', '2026-05-25T08:00:00.000Z'),
    ])

    expect(cadence.releaseCount).toBe(2)
    expect(cadence.gaps).toHaveLength(1)
    expect(cadence.gaps[0]).toMatchObject({ fromVersion: '1.1.0', toVersion: '1.2.0', days: 7 })
  })

  it('treats a same-day republish as a zero-day gap', () => {
    const cadence = computeReleaseCadence([
      makeRelease('1.0.0', '2026-05-18T08:00:00.000Z'),
      makeRelease('1.0.1', '2026-05-18T15:00:00.000Z'),
    ])

    expect(cadence.gaps[0].days).toBe(0)
    expect(cadence.averageDaysBetweenReleases).toBeCloseTo(7 / 24)
    expect(cadence.longestHiatus?.days).toBe(0)
  })

  it('accepts release impacts (which carry version + publishedAt)', () => {
    const cadence = computeReleaseCadence([
      { version: '1.0.0', publishedAt: '2026-05-18T08:00:00.000Z' },
      { version: '1.1.0', publishedAt: '2026-05-21T10:00:00.000Z' },
    ])

    expect(cadence.longestHiatus?.days).toBe(3)
  })
})

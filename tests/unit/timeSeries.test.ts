import { describe, expect, it } from 'vitest'
import {
  alignWeeklySeries,
  buildWeeklyBurst,
  computeWeeklyDeltas,
  normalizeSeries,
  type WeeklyDeltaPoint,
} from '../../src/metrics/timeSeries'
import {
  githubCommitAccessor,
  githubContributionAccessor,
  githubStarAccessor,
  marketplaceInstallAccessor,
} from '../../src/metrics/dailyInstalls'
import { makePoint } from './helpers/series'
import type { DataPoint } from '../../src/types/schema'

/**
 * ISO weeks used below: Mon 2025-12-29, 2026-01-05, 2026-01-12. Samples are
 * placed on the Tuesday/Thursday of each week so "the closing sample of the
 * week" is unambiguous.
 */
const WEEK_A = { tuesday: '2025-12-30T00:00:00.000Z', thursday: '2026-01-01T00:00:00.000Z' }
const WEEK_B = { tuesday: '2026-01-06T00:00:00.000Z', thursday: '2026-01-08T00:00:00.000Z' }
const WEEK_C = { tuesday: '2026-01-13T00:00:00.000Z' }

function starsSeries(values: Array<[string, number]>): DataPoint[] {
  return values.map(([ts, stars]) => makePoint(ts, { installs: 100, stars }))
}

function weekly(
  weekStartMs: number,
  value: number,
  overrides: Partial<WeeklyDeltaPoint> = {}
): WeeklyDeltaPoint {
  return {
    weekKey: new Date(weekStartMs).toISOString().slice(0, 10),
    weekStartMs,
    value,
    rawDelta: value,
    weeksSpanned: 1,
    cumulative: 0,
    samples: 1,
    ...overrides,
  }
}

describe('computeWeeklyDeltas', () => {
  it('differences the closing sample of consecutive ISO weeks', () => {
    const data = starsSeries([
      [WEEK_A.tuesday, 10],
      [WEEK_A.thursday, 15],
      [WEEK_B.tuesday, 20],
      [WEEK_B.thursday, 25],
      [WEEK_C.tuesday, 40],
    ])

    const result = computeWeeklyDeltas(data, githubStarAccessor)

    expect(result).toHaveLength(2)
    expect(result[0].value).toBe(10) // 25 − 15: the Thursday samples close the weeks
    expect(result[1].value).toBe(15) // 40 − 25
    expect(result[0].weeksSpanned).toBe(1)
    expect(result[0].samples).toBe(2)
    expect(result[0].cumulative).toBe(25)
  })

  it('spreads a change over the weeks a collector gap spans', () => {
    const data = starsSeries([
      [WEEK_A.tuesday, 10],
      [WEEK_C.tuesday, 40],
    ])

    const [bucket] = computeWeeklyDeltas(data, githubStarAccessor)

    expect(bucket.weeksSpanned).toBe(2)
    expect(bucket.rawDelta).toBe(30)
    expect(bucket.value).toBe(15)
  })

  it('clamps a downward correction unless asked not to', () => {
    const data = starsSeries([
      [WEEK_A.tuesday, 100],
      [WEEK_B.tuesday, 90],
    ])

    expect(computeWeeklyDeltas(data, githubStarAccessor)[0]).toMatchObject({
      value: 0,
      rawDelta: 0,
    })

    expect(
      computeWeeklyDeltas(data, githubStarAccessor, { clampNegative: false })[0]
    ).toMatchObject({ value: -10, rawDelta: -10 })
  })

  it('returns nothing when the data does not span two weeks', () => {
    expect(computeWeeklyDeltas([], githubStarAccessor)).toEqual([])
    expect(
      computeWeeklyDeltas(
        starsSeries([
          [WEEK_A.tuesday, 10],
          [WEEK_A.thursday, 20],
        ]),
        githubStarAccessor
      )
    ).toEqual([])
  })

  it('skips samples the channel cannot provide and unusable timestamps', () => {
    const data: DataPoint[] = [
      // No GitHub channel at all.
      makePoint(WEEK_A.tuesday, { installs: 100 }),
      makePoint('not-a-date', { installs: 100, stars: 5 }),
      makePoint(WEEK_B.tuesday, { installs: 100, stars: 12 }),
    ]

    const result = computeWeeklyDeltas(data, githubStarAccessor)

    // Only one usable week is left, so there is no week to diff against.
    expect(result).toEqual([])
  })

  it('keeps the newest sample of a week even when the input is unordered', () => {
    const data = starsSeries([
      [WEEK_B.thursday, 25],
      [WEEK_B.tuesday, 20],
      [WEEK_A.thursday, 15],
      [WEEK_A.tuesday, 10],
    ])

    const result = computeWeeklyDeltas(data, githubStarAccessor)

    expect(result).toHaveLength(1)
    // The Thursday samples close both weeks: 25 − 15, regardless of input order.
    expect(result[0].value).toBe(10)
    expect(result[0].cumulative).toBe(25)
  })

  it('keeps install deltas measurable for the burst overlay', () => {
    const data = [
      makePoint(WEEK_A.tuesday, { installs: 200 }),
      makePoint(WEEK_B.tuesday, { installs: 150 }),
    ]

    expect(
      computeWeeklyDeltas(data, marketplaceInstallAccessor, { clampNegative: false })[0].value
    ).toBe(-50)
  })

  it('reads the optional commit breakdown and spreads a missing week', () => {
    const withBreakdown = (ts: string, commits: number): DataPoint => ({
      ...makePoint(ts, { installs: 100, stars: 1 }),
      github: {
        stars: 1,
        forks: 0,
        contributions: commits,
        contributionsBreakdown: { commits, issues: 0, prs: 0, reviews: 0 },
      },
    })

    const data: DataPoint[] = [
      withBreakdown(WEEK_A.tuesday, 4),
      // Older snapshot: no breakdown, so this week cannot produce a commit delta.
      makePoint(WEEK_B.tuesday, { installs: 100, stars: 1 }),
      withBreakdown(WEEK_C.tuesday, 10),
    ]

    const result = computeWeeklyDeltas(data, githubCommitAccessor)

    expect(result).toHaveLength(1)
    // Week B had no breakdown, so the change is spread over the two weeks it spans.
    expect(result[0]).toMatchObject({ weeksSpanned: 2, rawDelta: 6, value: 3 })
  })

  it('measures total contributions like any other cumulative counter', () => {
    const withContributions = (ts: string, contributions: number): DataPoint => ({
      ...makePoint(ts, { installs: 1, stars: 1 }),
      github: { stars: 1, forks: 0, contributions },
    })

    const data = [withContributions(WEEK_A.tuesday, 3), withContributions(WEEK_B.tuesday, 9)]

    expect(computeWeeklyDeltas(data, githubContributionAccessor)[0].value).toBe(6)
  })
})

describe('normalizeSeries', () => {
  it('returns nothing for no input', () => {
    expect(normalizeSeries([])).toEqual([])
  })

  it('centres the series on zero', () => {
    const z = normalizeSeries([0, 10])

    expect(z[0]).toBeCloseTo(-1, 6)
    expect(z[1]).toBeCloseTo(1, 6)
  })

  it('normalizes a flat series to zeros instead of dividing by zero', () => {
    expect(normalizeSeries([7, 7, 7])).toEqual([0, 0, 0])
  })

  it('uses a floor of one so small deviations stay small', () => {
    // σ = 0.816… < 1, so the floor keeps the z-scores at ±1 rather than ±1.22.
    expect(normalizeSeries([1, 2, 3])).toEqual([-1, 0, 1])
  })
})

describe('alignWeeklySeries', () => {
  const weekOne = Date.parse('2026-01-05T00:00:00.000Z')
  const weekTwo = Date.parse('2026-01-12T00:00:00.000Z')
  const weekThree = Date.parse('2026-01-19T00:00:00.000Z')

  it('keeps only the weeks both channels observed, in time order', () => {
    const a = [weekly(weekTwo, 5), weekly(weekOne, 3)]
    const b = [weekly(weekThree, 9), weekly(weekTwo, 4)]

    const aligned = alignWeeklySeries(a, b)

    expect(aligned).toHaveLength(1)
    expect(aligned[0]).toMatchObject({ a: 5, b: 4 })
  })

  it('returns nothing when the channels never share a week', () => {
    expect(alignWeeklySeries([weekly(weekOne, 1)], [weekly(weekTwo, 2)])).toEqual([])
  })
})


describe('buildWeeklyBurst', () => {
  const weekOne = Date.parse('2026-01-05T00:00:00.000Z')
  const weekTwo = Date.parse('2026-01-12T00:00:00.000Z')

  it('returns nothing without any channel', () => {
    expect(buildWeeklyBurst({ channels: { installs: [] } })).toEqual([])
  })

  it('z-scores every channel and counts releases inside their own week', () => {
    const rows = buildWeeklyBurst({
      channels: {
        installs: [weekly(weekOne, 10), weekly(weekTwo, 20)],
        stars: [weekly(weekOne, 5), weekly(weekTwo, 0)],
      },
      releases: [
        { version: '1.0.0', publishedAt: '2026-01-07T00:00:00.000Z', installsAtRelease: 10 },
      ],
    })

    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      installs: 10,
      stars: 5,
      releases: 1,
      commits: null,
      commitsZ: null,
    })
    expect(rows[1]).toMatchObject({ installs: 20, stars: 0, releases: 0 })
    expect(rows[0].installsZ).toBeCloseTo(-1, 6)
    expect(rows[1].installsZ).toBeCloseTo(1, 6)
    expect(rows[0].starsZ).toBeCloseTo(1, 6)
    expect(rows[1].starsZ).toBeCloseTo(-1, 6)
  })

  it('leaves a channel null on weeks it never observed', () => {
    const rows = buildWeeklyBurst({
      channels: {
        installs: [weekly(weekOne, 10), weekly(weekTwo, 20)],
        // Commits only arrived in the second week (newer collector).
        commits: [weekly(weekTwo, 4)],
      },
    })

    expect(rows[0].commits).toBeNull()
    expect(rows[0].commitsZ).toBeNull()
    expect(rows[1].commits).toBe(4)
    expect(rows[1].commitsZ).toBe(0)
  })

  it('normalizes a zero-variance channel to zeros', () => {
    const rows = buildWeeklyBurst({
      channels: {
        installs: [weekly(weekOne, 10), weekly(weekTwo, 10)],
        stars: [weekly(weekOne, 3), weekly(weekTwo, 3)],
      },
    })

    expect(rows.map((row) => row.installsZ)).toEqual([0, 0])
    expect(rows.map((row) => row.starsZ)).toEqual([0, 0])
  })

  it('counts a single release week without touching the others', () => {
    const rows = buildWeeklyBurst({
      channels: { installs: [weekly(weekOne, 10), weekly(weekTwo, 12)] },
      releases: [
        { version: '1.1.0', publishedAt: '2026-01-06T00:00:00.000Z', installsAtRelease: 10 },
        { version: '1.0.0', publishedAt: '2026-01-19T00:00:00.000Z', installsAtRelease: 10 },
      ],
    })

    expect(rows.map((row) => row.releases)).toEqual([1, 0])
  })

  it('ignores releases with an unparsable publish date', () => {
    const rows = buildWeeklyBurst({
      channels: { installs: [weekly(weekOne, 10)] },
      releases: [{ version: '1.0.0', publishedAt: 'not-a-date', installsAtRelease: 0 }],
    })

    expect(rows[0].releases).toBe(0)
  })

  it('draws weeks any channel observed, even without installs', () => {
    const rows = buildWeeklyBurst({
      channels: {
        installs: [weekly(weekOne, 10)],
        contributions: [weekly(weekOne, 2), weekly(weekTwo, 3)],
      },
    })

    expect(rows).toHaveLength(2)
    expect(rows[1].weekKey).toBe('2026-01-12')
    // No install bucket existed for that week, so the channel reads as 0 growth.
    expect(rows[1].installs).toBe(0)
    expect(rows[1].contributions).toBe(3)
  })
})


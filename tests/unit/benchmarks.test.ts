import { describe, expect, it } from 'vitest'
import type { BenchmarkPeer, BenchmarkSnapshot } from '../../src/types/schema'
import {
  BENCHMARK_GROWTH_WINDOW_DAYS,
  BENCHMARK_LEADERBOARD_TOP,
  BENCHMARK_MIN_GROWTH_DAYS,
  buildBenchmarkPeerRows,
  computeBenchmarkPercentiles,
  computeLeaderboardTimeline,
  computePeerGrowth,
  computePositioningMatrix,
  describeBenchmarkQuality,
  normalizeBenchmarkPeer,
  normalizeBenchmarkSnapshots,
  percentileRank,
} from '../../src/metrics/benchmarks'

const DAY = 86_400_000

function peer(
  id: string,
  installs: number,
  extra: Partial<BenchmarkPeer> = {}
): BenchmarkPeer {
  return {
    id,
    displayName: id,
    installs,
    averageRating: 4,
    ratingCount: 10,
    githubStars: null,
    ...extra,
  }
}

function snapshot(
  iso: string,
  peers: BenchmarkPeer[],
  extra: Partial<BenchmarkSnapshot> = {}
): BenchmarkSnapshot {
  return { capturedAt: iso, peers, ...extra }
}

function daysAfter(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY).toISOString()
}

const START = '2026-11-02T06:00:00.000Z'

function growthPair(): BenchmarkSnapshot[] {
  const baseline = snapshot(START, [
    peer('target', 100, { averageRating: 4.5, ratingCount: 1, githubStars: 10 }),
    peer('a', 200, { averageRating: 4, ratingCount: 10, githubStars: 5 }),
    peer('b', 400, { averageRating: null, ratingCount: 20, githubStars: null }),
  ])
  const latest = snapshot(daysAfter(START, 28), [
    peer('target', 150, { averageRating: 4.5, ratingCount: 1, githubStars: 10 }),
    peer('a', 220, { averageRating: 4, ratingCount: 10, githubStars: 5 }),
    peer('b', 800, { averageRating: null, ratingCount: 20, githubStars: null }),
  ])
  return [baseline, latest]
}

describe('normalizeBenchmarkPeer / normalizeBenchmarkSnapshots', () => {
  it('rejects rows without an id or a finite install count', () => {
    expect(normalizeBenchmarkPeer(null)).toBeNull()
    expect(normalizeBenchmarkPeer({ installs: 1 })).toBeNull()
    expect(normalizeBenchmarkPeer({ id: 'a', installs: Number.NaN })).toBeNull()
    expect(normalizeBenchmarkPeer({ id: ' ', installs: 1 })).toBeNull()
  })

  it('normalizes optional values without inventing a rating', () => {
    const normalized = normalizeBenchmarkPeer({
      id: ' a.b ',
      installs: -5,
      averageRating: 0,
      ratingCount: -3,
      githubStars: 'many',
      displayName: '  ',
      categories: [' AI ', '', 3],
    })

    expect(normalized).toEqual({
      id: 'a.b',
      displayName: 'a.b',
      installs: 0,
      averageRating: null,
      ratingCount: 0,
      githubStars: null,
      categories: ['AI'],
    })
  })

  it('keeps a valid rating and repository', () => {
    expect(
      normalizeBenchmarkPeer({
        id: 'a',
        installs: 1,
        averageRating: 4.6,
        ratingCount: 12,
        githubStars: 8,
        githubRepo: ' a/b ',
        lastUpdated: '2026-01-01T00:00:00.000Z',
      })
    ).toMatchObject({
      averageRating: 4.6,
      githubStars: 8,
      githubRepo: 'a/b',
      lastUpdated: '2026-01-01T00:00:00.000Z',
    })
  })

  it('drops unusable snapshots, dedupes capture times and sorts ascending', () => {
    const later = snapshot(daysAfter(START, 7), [peer('a', 2)])
    const earlier = snapshot(START, [peer('a', 1)])
    const replacement = snapshot(START, [peer('a', 9)])
    const empty = snapshot(daysAfter(START, 14), [])

    const normalized = normalizeBenchmarkSnapshots([
      later,
      earlier,
      replacement,
      empty,
      { capturedAt: 'bad', peers: [peer('a', 3)] },
      'nope',
    ])

    expect(normalized).toHaveLength(2)
    expect(normalized[0].capturedAt).toBe(START)
    expect(normalized[0].peers[0].installs).toBe(9)
    expect(normalized[1].capturedAt).toBe(later.capturedAt)
  })

  it('returns an empty list for a non-array payload', () => {
    expect(normalizeBenchmarkSnapshots(null)).toEqual([])
    expect(normalizeBenchmarkSnapshots({})).toEqual([])
  })
})

describe('percentileRank', () => {
  it('uses the documented mid-rank formula', () => {
    expect(percentileRank(10, [10, 20, 30])).toBeCloseTo(16.667, 3)
    expect(percentileRank(20, [10, 20, 30])).toBeCloseTo(50, 6)
    expect(percentileRank(30, [10, 20, 30])).toBeCloseTo(83.333, 3)
  })

  it('counts ties at half weight', () => {
    expect(percentileRank(20, [20, 20, 20])).toBe(50)
    expect(percentileRank(20, [10, 20, 20])).toBeCloseTo(66.667, 3)
  })

  it('handles one peer, empty input and non-finite values', () => {
    expect(percentileRank(42, [42])).toBe(50)
    expect(percentileRank(42, [])).toBeNull()
    expect(percentileRank(Number.NaN, [1])).toBeNull()
    expect(percentileRank(1, [1, Number.NaN])).toBe(50)
  })

describe('computePeerGrowth', () => {
  it('computes a 28-day window when history is long enough', () => {
    const growth = computePeerGrowth(growthPair())

    expect(growth.windowDays).toBe(BENCHMARK_GROWTH_WINDOW_DAYS)
    expect(growth.historyDays).toBe(28)
    expect(growth.windowStart).toBe(START)
    expect(growth.byId.get('target')).toMatchObject({
      baselineInstalls: 100,
      latestInstalls: 150,
      growth: 0.5,
    })
    expect(growth.byId.get('a')?.growth).toBeCloseTo(0.1, 6)
    expect(growth.byId.get('b')?.growth).toBe(1)
  })

  it('uses the available history when it is shorter than 28 days', () => {
    const short = [
      snapshot(START, [peer('a', 100)]),
      snapshot(daysAfter(START, 8), [peer('a', 120)]),
    ]
    const growth = computePeerGrowth(short)
    expect(growth.windowDays).toBe(8)
    expect(growth.byId.get('a')?.growth).toBeCloseTo(0.2, 6)
  })

  it('returns no window below the 7-day minimum or with one snapshot', () => {
    expect(
      computePeerGrowth([
        snapshot(START, [peer('a', 100)]),
        snapshot(daysAfter(START, BENCHMARK_MIN_GROWTH_DAYS - 1), [peer('a', 120)]),
      ]).windowDays
    ).toBeNull()

    const single = computePeerGrowth([snapshot(START, [peer('a', 100)])])
    expect(single.windowDays).toBeNull()
    expect(single.byId.size).toBe(0)
  })

  it('skips a peer without a baseline inside the window', () => {
    const snapshots = [
      snapshot(START, [peer('a', 100)]),
      snapshot(daysAfter(START, 28), [peer('a', 120), peer('new', 50)]),
    ]
    const growth = computePeerGrowth(snapshots)
    expect(growth.byId.has('new')).toBe(false)
  })

  it('skips a peer whose baseline is zero', () => {
    const growth = computePeerGrowth([
      snapshot(START, [peer('a', 0)]),
      snapshot(daysAfter(START, 28), [peer('a', 50)]),
    ])
    expect(growth.byId.size).toBe(0)
  })

  it('returns an empty analysis for no snapshots', () => {
    expect(computePeerGrowth([])).toMatchObject({
      windowDays: null,
      windowStart: null,
      latestCapturedAt: null,
      historyDays: 0,
    })
  })
})

describe('computeBenchmarkPercentiles', () => {
  it('computes installs, growth, rating and stars with their sample sizes', () => {
    const result = computeBenchmarkPercentiles(growthPair(), 'target')

    expect(result.snapshotCount).toBe(2)
    expect(result.windowDays).toBe(28)
    expect(result.historyReady).toBe(true)
    expect(result.population).toBeNull()

    const byKey = new Map(result.items.map((item) => [item.key, item]))
    expect(byKey.get('installs')).toMatchObject({
      value: 150,
      sampleSize: 3,
      status: 'ready',
    })
    expect(byKey.get('installs')?.percentile).toBeCloseTo(16.667, 3)
    expect(byKey.get('growth')?.percentile).toBeCloseTo(50, 6)
    expect(byKey.get('rating')?.percentile).toBeCloseTo(75, 6)
    expect(byKey.get('rating')?.sampleSize).toBe(2)
    expect(byKey.get('githubStars')?.percentile).toBeCloseTo(75, 6)
    expect(byKey.get('githubStars')?.sampleSize).toBe(2)
  })

  it('suppresses growth with a single snapshot and says why', () => {
    const result = computeBenchmarkPercentiles(
      [snapshot(START, [peer('target', 10), peer('a', 20)])],
      'target'
    )
    const growth = result.items.find((item) => item.key === 'growth')
    expect(result.historyReady).toBe(false)
    expect(growth).toMatchObject({ status: 'collecting', percentile: null })
    expect(growth?.reason).toContain('two snapshots')
  })

  it('adds a target fallback when the snapshot does not contain it', () => {
    const result = computeBenchmarkPercentiles(
      [snapshot(START, [peer('a', 100), peer('b', 200)])],
      'target',
      peer('target', 150, { averageRating: 4.8, githubStars: 3 })
    )
    const installs = result.items.find((item) => item.key === 'installs')
    expect(installs?.value).toBe(150)
    expect(installs?.sampleSize).toBe(3)
  })

  it('reports unavailable measures without inventing values', () => {
    const result = computeBenchmarkPercentiles(
      [
        snapshot(START, [
          peer('target', 10, { averageRating: null, githubStars: null }),
          peer('a', 20, { averageRating: null, githubStars: null }),
        ]),
      ],
      'target'
    )
    const byKey = new Map(result.items.map((item) => [item.key, item]))
    expect(byKey.get('rating')).toMatchObject({
      value: null,
      percentile: null,
      status: 'unavailable',
    })
    expect(byKey.get('githubStars')?.status).toBe('unavailable')
  })

  it('returns an empty percentile set for no snapshots', () => {
    const result = computeBenchmarkPercentiles([], 'target')
    expect(result).toMatchObject({
      snapshotAt: null,
      snapshotCount: 0,
      historyReady: false,
    })
    expect(result.items).toHaveLength(4)
    expect(result.items.every((item) => item.percentile === null)).toBe(true)
  })

  it('discloses the category population on every item', () => {
    const snapshots = growthPair().map((item) => ({ ...item, population: 5942 }))
    const result = computeBenchmarkPercentiles(snapshots, 'target')
    expect(result.population).toBe(5942)
    expect(result.items.every((item) => item.population === 5942)).toBe(true)
  })
})


describe('computePositioningMatrix', () => {
  it('places peers on a log install scale and clamps growth to the display range', () => {
    const matrix = computePositioningMatrix(growthPair(), 'target')

    expect(matrix.growthReady).toBe(true)
    expect(matrix.points).toHaveLength(3)
    expect(matrix.excludedCount).toBe(0)
    expect(matrix.offScaleCount).toBe(0)
    expect(matrix.points[matrix.points.length - 1].id).toBe('target')

    const target = matrix.points.find((point) => point.id === 'target')!
    expect(target.x).toBeCloseTo(Math.log10(150), 6)
    expect(target.y).toBe(50)
    expect(target.quadrant).toBe('emerging')
    expect(target.bubble).toBeCloseTo(12.472, 3)

    const b = matrix.points.find((point) => point.id === 'b')!
    expect(b.quadrant).toBe('rising-stars')
    expect(b.bubble).toBe(28)
    expect(matrix.medians?.x).toBeCloseTo(Math.log10(220), 6)
    expect(matrix.medians?.y).toBe(50)
  })

  it('marks off-scale growth and clamps it for display', () => {
    const snapshots = [
      snapshot(START, [peer('target', 100), peer('a', 100), peer('b', 100)]),
      snapshot(daysAfter(START, 28), [
        peer('target', 400),
        peer('a', 20),
        peer('b', 100),
      ]),
    ]

    const matrix = computePositioningMatrix(snapshots, 'target')
    const target = matrix.points.find((point) => point.id === 'target')!
    const a = matrix.points.find((point) => point.id === 'a')!

    expect(target.growthPercent).toBeCloseTo(300, 6)
    expect(target.y).toBe(200)
    expect(target.offScale).toBe(true)
    expect(a.growthPercent).toBeCloseTo(-80, 6)
    expect(a.y).toBe(-50)
    expect(a.offScale).toBe(true)
    expect(matrix.offScaleCount).toBe(2)
  })

  it('falls back to an install ranking without a growth window', () => {
    const matrix = computePositioningMatrix(
      [snapshot(START, [peer('target', 10), peer('a', 20)])],
      'target'
    )

    expect(matrix.growthReady).toBe(false)
    expect(matrix.points).toHaveLength(2)
    expect(matrix.medians).toBeNull()
    expect(matrix.points.every((point) => point.growth === null)).toBe(true)
    expect(matrix.points.every((point) => point.quadrant === 'unknown')).toBe(true)
    expect(matrix.excludedCount).toBe(0)
    expect(matrix.yDomain).toEqual([-50, 200])
  })

  it('excludes a target fallback that has no growth baseline', () => {
    const matrix = computePositioningMatrix(
      [
        snapshot(START, [peer('a', 100)]),
        snapshot(daysAfter(START, 28), [peer('a', 200)]),
      ],
      'target',
      peer('target', 300)
    )

    expect(matrix.points.map((point) => point.id)).toEqual(['a'])
    expect(matrix.excludedCount).toBe(1)
  })

  it('returns an empty matrix for no snapshots', () => {
    expect(computePositioningMatrix([], 'target')).toMatchObject({
      points: [],
      growthReady: false,
      snapshotAt: null,
      peerCount: 0,
      medians: null,
      excludedCount: 0,
      xDomain: [0, 1],
    })
  })

  it('stays readable with 1 and 100 peers', () => {
    const one = computePositioningMatrix(
      [snapshot(START, [peer('target', 10)])],
      'target'
    )
    expect(one.points).toHaveLength(1)
    expect(one.xDomain[0]).toBeLessThan(one.xDomain[1])

    const ids = Array.from({ length: 100 }, (_unused, index) => `peer.${index}`)
    const baseline = snapshot(
      START,
      ids.map((id, index) => peer(id, 100 + index))
    )
    const latest = snapshot(
      daysAfter(START, 28),
      ids.map((id, index) => peer(id, 200 + index))
    )
    const hundred = computePositioningMatrix([baseline, latest], 'peer.0')
    expect(hundred.points).toHaveLength(100)
    expect(hundred.targetId).toBe('peer.0')
    expect(hundred.points.every((point) => Number.isFinite(point.x))).toBe(true)
  })
})


describe('computeLeaderboardTimeline', () => {
  function weekly(): BenchmarkSnapshot[] {
    return [
      snapshot(START, [
        peer('a', 100),
        peer('b', 80),
        peer('c', 60),
        peer('target', 50),
      ]),
      snapshot(daysAfter(START, 7), [
        peer('a', 120),
        peer('target', 90),
        peer('b', 80),
        peer('c', 60),
      ]),
      snapshot(daysAfter(START, 14), [
        peer('a', 130),
        peer('target', 95),
        peer('b', 85),
        peer('c', 60),
      ]),
    ]
  }

  it('ranks peers per weekly snapshot and reports the latest move', () => {
    const leaderboard = computeLeaderboardTimeline(weekly(), 'target')

    expect(leaderboard.historyReady).toBe(true)
    expect(leaderboard.snapshotCount).toBe(3)
    expect(leaderboard.snapshots[1].entries.map((entry) => entry.rank)).toEqual([
      1, 2, 3, 4,
    ])
    expect(leaderboard.table[0]).toMatchObject({
      id: 'a',
      latestRank: 1,
      previousRank: 1,
      change: 0,
    })
    expect(leaderboard.table.find((row) => row.id === 'target')).toMatchObject({
      latestRank: 2,
      previousRank: 2,
      change: 0,
    })
    expect(leaderboard.targetId).toBe('target')
    expect(leaderboard.trackedIds[leaderboard.trackedIds.length - 1]).toBe(
      'target'
    )
  })

  it('suppresses ranks until two snapshots 7 days apart exist', () => {
    const one = computeLeaderboardTimeline([snapshot(START, [peer('a', 1)])], 'a')
    expect(one).toMatchObject({ historyReady: false, snapshots: [], table: [] })

    const sixDays = computeLeaderboardTimeline(
      [
        snapshot(START, [peer('a', 1)]),
        snapshot(daysAfter(START, 6), [peer('a', 2)]),
      ],
      'a'
    )
    expect(sixDays.historyReady).toBe(false)

    const sevenDays = computeLeaderboardTimeline(
      [
        snapshot(START, [peer('a', 1)]),
        snapshot(daysAfter(START, 7), [peer('a', 2)]),
      ],
      'a'
    )
    expect(sevenDays.historyReady).toBe(true)
  })

  it('groups peers outside the top N as Other and always includes the target', () => {
    const many = Array.from({ length: 20 }, (_unused, index) =>
      peer(`peer.${index}`, 1000 - index)
    )
    const snapshots = [
      snapshot(START, [...many, peer('target', 1)]),
      snapshot(daysAfter(START, 7), [...many, peer('target', 2)]),
    ]

    const leaderboard = computeLeaderboardTimeline(snapshots, 'target', {
      topN: BENCHMARK_LEADERBOARD_TOP,
    })

    expect(leaderboard.snapshots[1].entries).toHaveLength(
      BENCHMARK_LEADERBOARD_TOP + 1
    )
    expect(leaderboard.snapshots[1].entries.some((entry) => entry.isTarget)).toBe(
      true
    )
    expect(leaderboard.snapshots[1].otherCount).toBe(20 - BENCHMARK_LEADERBOARD_TOP)
    expect(leaderboard.trackedIds).toHaveLength(BENCHMARK_LEADERBOARD_TOP + 1)
    expect(leaderboard.otherCount).toBe(20 - BENCHMARK_LEADERBOARD_TOP)
  })
})


describe('computeLeaderboardTimeline — edge cases', () => {
  it('does not duplicate a target already inside the top N', () => {
    const leaderboard = computeLeaderboardTimeline(
      [
        snapshot(START, [peer('target', 10), peer('a', 5)]),
        snapshot(daysAfter(START, 7), [peer('target', 20), peer('a', 5)]),
      ],
      'target',
      { topN: 2 }
    )
    expect(leaderboard.snapshots[1].entries).toHaveLength(2)
    expect(
      leaderboard.snapshots[1].entries.filter((entry) => entry.isTarget)
    ).toHaveLength(1)
  })

  it('breaks install ties by id', () => {
    const leaderboard = computeLeaderboardTimeline(
      [
        snapshot(START, [peer('b', 100), peer('a', 100)]),
        snapshot(daysAfter(START, 7), [peer('b', 100), peer('a', 100)]),
      ],
      'a'
    )
    expect(leaderboard.snapshots[0].entries.map((entry) => entry.id)).toEqual([
      'a',
      'b',
    ])
  })

  it('reports a move of three or more places', () => {
    const leaderboard = computeLeaderboardTimeline(
      [
        snapshot(START, [
          peer('a', 100),
          peer('b', 90),
          peer('c', 80),
          peer('target', 70),
        ]),
        snapshot(daysAfter(START, 7), [
          peer('target', 200),
          peer('a', 100),
          peer('b', 90),
          peer('c', 80),
        ]),
      ],
      'target'
    )
    expect(leaderboard.table.find((row) => row.id === 'target')).toMatchObject({
      previousRank: 4,
      latestRank: 1,
      change: 3,
    })
  })

  it('handles no snapshots', () => {
    const leaderboard = computeLeaderboardTimeline([], 'target')
    expect(leaderboard).toMatchObject({
      historyReady: false,
      snapshotCount: 0,
      spanDays: 0,
      otherCount: 0,
      targetId: 'target',
    })
  })
})

describe('buildBenchmarkPeerRows', () => {
  it('attaches common-window growth and marks the target', () => {
    const rows = buildBenchmarkPeerRows(growthPair(), 'target')
    expect(rows.map((row) => row.id)).toEqual(['b', 'a', 'target'])
    expect(rows.find((row) => row.id === 'target')).toMatchObject({
      growth: 0.5,
      isTarget: true,
    })
  })

  it('leaves growth null when a peer has no baseline and supports a fallback', () => {
    const rows = buildBenchmarkPeerRows(
      [
        snapshot(START, [peer('a', 100)]),
        snapshot(daysAfter(START, 28), [peer('a', 200), peer('new', 50)]),
      ],
      'target',
      peer('target', 25)
    )
    expect(rows.find((row) => row.id === 'new')?.growth).toBeNull()
    expect(rows.find((row) => row.id === 'target')).toMatchObject({
      growth: null,
      isTarget: true,
    })
  })

  it('returns no rows without snapshots', () => {
    expect(buildBenchmarkPeerRows([], 'target')).toEqual([])
  })
})

describe('describeBenchmarkQuality', () => {
  it('describes collecting / single / partial / ready states', () => {
    expect(describeBenchmarkQuality([]).status).toBe('collecting')

    expect(
      describeBenchmarkQuality([snapshot(START, [peer('a', 1)])]).status
    ).toBe('single')

    const partial = describeBenchmarkQuality([
      snapshot(START, [peer('a', 1), peer('b', 2), peer('c', 3)]),
      snapshot(daysAfter(START, 14), [peer('a', 2), peer('b', 3), peer('c', 4)]),
    ])
    expect(partial.status).toBe('partial')
    expect(partial.label).toContain('14 of 28 days')

    const ready = describeBenchmarkQuality(growthPair())
    expect(ready.status).toBe('ready')
    expect(ready.snapshotCount).toBe(2)
  })

  it('discloses population, peer count and low coverage', () => {
    const quality = describeBenchmarkQuality(
      [
        {
          ...snapshot(daysAfter(START, 28), [
            peer('a', 1),
            peer('b', 2),
            peer('c', 3),
          ]),
          population: 5942,
        },
      ],
      {
        category: 'AI',
        slug: 'ai',
        file: 'ai.json',
        peerCount: 3,
        firstCapturedAt: START,
        lastCapturedAt: START,
        snapshotCount: 1,
      }
    )

    expect(quality.population).toBe(5942)
    expect(quality.peerCount).toBe(3)
    expect(quality.lowCoverage).toBe(false)
    expect(quality.description).toContain('5,942')

    const low = describeBenchmarkQuality(
      [snapshot(START, [peer('a', 1), peer('b', 2)])],
      {
        category: 'Themes',
        slug: 'themes',
        file: 'themes.json',
        peerCount: 2,
        firstCapturedAt: START,
        lastCapturedAt: START,
        snapshotCount: 1,
        lowCoverage: true,
      }
    )
    expect(low.lowCoverage).toBe(true)
    expect(low.description).toContain('2 peers')
  })
})

})

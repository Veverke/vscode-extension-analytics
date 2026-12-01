import { describe, it, expect } from 'vitest'
import {
  computeDailyDeltas,
  computeDailyInstalls,
  computeMonthlyDayStats,
  githubStarAccessor,
  marketplaceInstallAccessor,
  openVsxDownloadAccessor,
  WEEKDAY_ORDER,
  type DailyInstall,
} from '../../src/metrics/dailyInstalls'
import type { DataPoint } from '../../src/types/schema'

function makePoint(ts: string, installs: number): DataPoint {
  return {
    ts,
    marketplace: {
      installs,
      updates: 0,
      averageRating: undefined,
      ratingCount: 0,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: null,
    github: null,
  }
}

describe('computeDailyInstalls', () => {
  it('returns empty for fewer than 2 points', () => {
    expect(computeDailyInstalls([])).toEqual([])
    expect(computeDailyInstalls([makePoint('2026-05-18T00:00:00.000Z', 100)])).toEqual([])
  })

  it('splits a delta proportionally when it crosses midnight', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-18T22:00:00.000Z', 100),
      makePoint('2026-05-19T02:00:00.000Z', 140),
    ])

    // 40 installs over 4h → 20 before midnight (May 18), 20 after (May 19)
    expect(daily).toHaveLength(2)
    expect(daily[0]).toMatchObject({ date: '2026-05-18', dayOfWeek: 1, installs: 20 })
    expect(daily[1]).toMatchObject({ date: '2026-05-19', dayOfWeek: 2, installs: 20 })
  })

  it('spreads a multi-day collector gap evenly instead of creating one fake peak day', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-18T00:00:00.000Z', 100),
      // Collector was down for 3 days; 120 installs must not land on May 21 only
      makePoint('2026-05-21T00:00:00.000Z', 220),
    ])

    expect(daily.map((d) => d.date)).toEqual(['2026-05-18', '2026-05-19', '2026-05-20'])
    for (const day of daily) {
      expect(day.installs).toBeCloseTo(40, 10)
    }
    expect(Math.max(...daily.map((d) => d.installs))).toBeCloseTo(40, 10)
  })

  it('keeps flat days as zero so weekday averages stay fair', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-18T12:00:00.000Z', 100),
      makePoint('2026-05-20T12:00:00.000Z', 100),
    ])

    expect(daily.map((d) => d.date)).toEqual(['2026-05-18', '2026-05-19', '2026-05-20'])
    expect(daily.every((d) => d.installs === 0)).toBe(true)
  })

  it('clamps downward corrections to zero instead of reporting negative installs', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-18T00:00:00.000Z', 100),
      makePoint('2026-05-18T12:00:00.000Z', 90), // marketplace correction
      makePoint('2026-05-18T18:00:00.000Z', 110),
    ])

    // All three points fall on May 18: 0 (correction) + 20 growth
    expect(daily).toHaveLength(1)
    expect(daily[0].date).toBe('2026-05-18')
    expect(daily[0].installs).toBe(20)
    expect(daily.every((d) => d.installs >= 0)).toBe(true)
  })

  it('uses UTC day boundaries and reports the UTC day of week', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-24T00:00:00.000Z', 100), // Sunday
      makePoint('2026-05-25T00:00:00.000Z', 105),
    ])

    expect(daily).toHaveLength(1)
    expect(daily[0]).toMatchObject({ date: '2026-05-24', dayOfWeek: 0 })
    expect(daily[0].installs).toBe(5)
  })

  it('accepts unsorted input', () => {
    const daily = computeDailyInstalls([
      makePoint('2026-05-20T00:00:00.000Z', 120),
      makePoint('2026-05-18T00:00:00.000Z', 100),
    ])

    expect(daily.map((d) => d.date)).toEqual(['2026-05-18', '2026-05-19'])
  })
})

describe('computeMonthlyDayStats', () => {
  const daily: DailyInstall[] = [
    { date: '2026-05-04', dayOfWeek: 1, installs: 10 }, // Mon
    { date: '2026-05-05', dayOfWeek: 2, installs: 30 }, // Tue
    { date: '2026-05-11', dayOfWeek: 1, installs: 20 }, // Mon
    { date: '2026-05-12', dayOfWeek: 2, installs: 5 }, // Tue
    { date: '2026-05-13', dayOfWeek: 3, installs: 8 }, // Wed
    { date: '2026-06-01', dayOfWeek: 1, installs: 999 }, // other month
  ]

  it('returns the top 3 days descending, with day of week', () => {
    const stats = computeMonthlyDayStats(daily, '2026-05')

    expect(stats.topDays.map((d) => d.date)).toEqual([
      '2026-05-05',
      '2026-05-11',
      '2026-05-04',
    ])
    expect(stats.topDays.map((d) => d.installs)).toEqual([30, 20, 10])
    expect(stats.topDays.map((d) => d.dayOfWeek)).toEqual([2, 1, 1])
  })

  it('honors a custom topN', () => {
    expect(computeMonthlyDayStats(daily, '2026-05', 2).topDays).toHaveLength(2)
  })

  it('breaks ties by earlier date', () => {
    const stats = computeMonthlyDayStats(
      [
        { date: '2026-05-12', dayOfWeek: 2, installs: 10 },
        { date: '2026-05-11', dayOfWeek: 1, installs: 10 },
        { date: '2026-05-10', dayOfWeek: 0, installs: 10 },
      ],
      '2026-05'
    )
    expect(stats.topDays.map((d) => d.date)).toEqual([
      '2026-05-10',
      '2026-05-11',
      '2026-05-12',
    ])
  })

  it('sums, averages and shares installs per weekday in Sunday→Saturday order', () => {
    const stats = computeMonthlyDayStats(daily, '2026-05')

    expect(stats.totalInstalls).toBe(73)
    expect(stats.weekdays.map((w) => w.dayOfWeek)).toEqual([...WEEKDAY_ORDER])

    const mon = stats.weekdays.find((w) => w.dayOfWeek === 1)!
    expect(mon.installs).toBe(30)
    expect(mon.occurrences).toBe(2)
    expect(mon.avgPerDay).toBe(15)
    expect(mon.share).toBeCloseTo(30 / 73, 10)

    const tue = stats.weekdays.find((w) => w.dayOfWeek === 2)!
    expect(tue.installs).toBe(35)
    expect(tue.occurrences).toBe(2)
    expect(tue.avgPerDay).toBe(17.5)

    const sun = stats.weekdays.find((w) => w.dayOfWeek === 0)!
    expect(sun.installs).toBe(0)
    expect(sun.occurrences).toBe(0)
    expect(sun.avgPerDay).toBe(0)
    expect(sun.share).toBe(0)
  })

  it('excludes other months and handles a month without data', () => {
    const stats = computeMonthlyDayStats(daily, '2024-01')
    expect(stats.topDays).toEqual([])
    expect(stats.totalInstalls).toBe(0)
    expect(stats.weekdays).toHaveLength(7)
    expect(stats.weekdays.every((w) => w.share === 0)).toBe(true)
  })
})

describe('computeDailyDeltas', () => {
  const START = '2026-05-18T00:00:00.000Z'

  it('diffs any cumulative counter through the supplied accessor', () => {
    const data = [
      makePoint(START, 100),
      makePoint('2026-05-20T00:00:00.000Z', 160),
    ]

    const deltas = computeDailyDeltas(data, marketplaceInstallAccessor)
    expect(deltas.map((delta) => delta.date)).toEqual(['2026-05-18', '2026-05-19'])
    expect(deltas.map((delta) => delta.value)).toEqual([30, 30])
    expect(deltas[0].dayOfWeek).toBe(1)

    const doubled = computeDailyDeltas(data, openVsxDownloadAccessor)
    expect(doubled).toEqual([])
  })

  it('accepts a caller-supplied accessor', () => {
    const data = [
      makePoint(START, 100),
      makePoint('2026-05-20T00:00:00.000Z', 160),
    ]
    expect(
      computeDailyDeltas(data, (point) => point.marketplace.installs / 10).map(
        (delta) => delta.value
      )
    ).toEqual([3, 3])
  })

  it('drops samples that do not carry the channel value', () => {
    const data = [
      { ...makePoint(START, 100), openVsx: { downloads: 10, averageRating: null, ratingCount: 0 } },
      { ...makePoint('2026-05-19T00:00:00.000Z', 110), openVsx: null },
      {
        ...makePoint('2026-05-20T00:00:00.000Z', 120),
        openVsx: { downloads: 30, averageRating: null, ratingCount: 0 },
      },
    ]

    // Only May 18 and May 20 carry downloads; the 20-download gain is spread
    // across the two days between them.
    const deltas = computeDailyDeltas(data, openVsxDownloadAccessor)
    expect(deltas.map((delta) => delta.date)).toEqual(['2026-05-18', '2026-05-19'])
    expect(deltas.map((delta) => delta.value)).toEqual([10, 10])

    // Marketplace deltas see all three samples.
    expect(
      computeDailyDeltas(data, marketplaceInstallAccessor).map((delta) => delta.date)
    ).toEqual(['2026-05-18', '2026-05-19'])
  })

  it('clamps downward corrections and ignores unusable samples', () => {
    const data = [
      makePoint(START, 100),
      { ...makePoint('2026-05-19T00:00:00.000Z', 90), ts: 'not-a-date' },
      makePoint('2026-05-20T00:00:00.000Z', 100),
    ]

    const deltas = computeDailyDeltas(data, marketplaceInstallAccessor)
    expect(deltas.map((delta) => delta.date)).toEqual(['2026-05-18', '2026-05-19'])
    expect(deltas.every((delta) => delta.value === 0)).toBe(true)
  })

  it('returns empty for fewer than two usable samples', () => {
    expect(computeDailyDeltas([], marketplaceInstallAccessor)).toEqual([])
    expect(computeDailyDeltas([makePoint(START, 100)], marketplaceInstallAccessor)).toEqual([])
  })

  it('exposes accessors for each collected channel', () => {
    const full = {
      ...makePoint(START, 100),
      openVsx: { downloads: 12, averageRating: null, ratingCount: 0 },
      github: { stars: 7, forks: 1, contributions: 2 },
    }
    const noChannels = makePoint(START, 100)

    expect(marketplaceInstallAccessor(full)).toBe(100)
    expect(openVsxDownloadAccessor(full)).toBe(12)
    expect(githubStarAccessor(full)).toBe(7)

    expect(openVsxDownloadAccessor(noChannels)).toBeUndefined()
    expect(githubStarAccessor(noChannels)).toBeUndefined()
  })
})


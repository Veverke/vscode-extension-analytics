import { describe, expect, it } from 'vitest'
import { computeChannelGrowth } from '../../src/metrics/channelGrowth'
import { makePoint, makeSeries } from './helpers/series'

const JUNE = '2026-06-01T00:00:00.000Z'

/** 15 daily points: +10 installs, +5 downloads per day. */
function juneSeries() {
  return makeSeries({
    count: 15,
    startIso: JUNE,
    installsAt: 100,
    installsStep: 10,
    downloadsAt: 50,
    downloadsStep: 5,
  })
}

describe('computeChannelGrowth', () => {
  it('returns empty series for an empty history', () => {
    const result = computeChannelGrowth([])

    expect(result.daily.buckets).toEqual([])
    expect(result.weekly.buckets).toEqual([])
    expect(result.daily.hasOpenVsx).toBe(false)
    expect(result.daily.totalInstalls).toBe(0)
    expect(result.daily.totalDownloads).toBeNull()
  })

  it('returns empty series for a single sample', () => {
    const result = computeChannelGrowth([
      makePoint(JUNE, { installs: 100, downloads: 10 }),
    ])

    expect(result.daily.buckets).toEqual([])
    expect(result.weekly.buckets).toEqual([])
  })

  it('builds one daily bucket per UTC day for both channels', () => {
    const result = computeChannelGrowth(juneSeries())

    expect(result.daily.granularity).toBe('day')
    expect(result.daily.hasOpenVsx).toBe(true)
    expect(result.daily.buckets).toHaveLength(14)

    const [first] = result.daily.buckets
    expect(first).toMatchObject({
      key: '2026-06-01',
      label: 'Jun 1',
      startDate: '2026-06-01',
      marketplaceInstalls: 10,
      openVsxDownloads: 5,
    })

    expect(result.daily.totalInstalls).toBeCloseTo(140, 10)
    expect(result.daily.totalDownloads).toBeCloseTo(70, 10)
  })

  it('sums the identical daily gains into ISO weeks', () => {
    const result = computeChannelGrowth(juneSeries())

    expect(result.weekly.granularity).toBe('week')
    expect(result.weekly.buckets).toHaveLength(2)

    const [first, second] = result.weekly.buckets
    expect(first).toMatchObject({
      key: '2026-W23',
      label: 'Jun 1',
      startDate: '2026-06-01',
      marketplaceInstalls: 70,
      openVsxDownloads: 35,
    })
    expect(second).toMatchObject({
      key: '2026-W24',
      label: 'Jun 8',
      startDate: '2026-06-08',
      marketplaceInstalls: 70,
      openVsxDownloads: 35,
    })

    // Weekly totals are the daily totals, never a separately-derived figure.
    expect(result.weekly.totalInstalls).toBe(result.daily.totalInstalls)
    expect(result.weekly.totalDownloads).toBe(result.daily.totalDownloads)
  })

  it('spreads a collector gap across the days it covers', () => {
    const data = [
      makePoint(JUNE, { installs: 100, downloads: 50 }),
      makePoint('2026-06-04T00:00:00.000Z', { installs: 130, downloads: 65 }),
    ]

    const result = computeChannelGrowth(data)

    expect(result.daily.buckets.map((bucket) => bucket.startDate)).toEqual([
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
    ])
    expect(
      result.daily.buckets.map((bucket) => bucket.marketplaceInstalls)
    ).toEqual([10, 10, 10])
    expect(
      result.daily.buckets.map((bucket) => bucket.openVsxDownloads)
    ).toEqual([5, 5, 5])
    expect(result.weekly.buckets).toHaveLength(1)
    expect(result.weekly.buckets[0].marketplaceInstalls).toBeCloseTo(30, 10)
    expect(result.weekly.buckets[0].openVsxDownloads).toBeCloseTo(15, 10)
  })

  it('reports a missing Open VSX channel as null, never as zero', () => {
    const result = computeChannelGrowth(
      makeSeries({
        count: 10,
        startIso: JUNE,
        installsAt: 100,
        installsStep: 10,
      })
    )

    expect(result.daily.hasOpenVsx).toBe(false)
    expect(result.daily.totalDownloads).toBeNull()
    expect(
      result.daily.buckets.every((bucket) => bucket.openVsxDownloads === null)
    ).toBe(true)
    expect(
      result.weekly.buckets.every((bucket) => bucket.openVsxDownloads === null)
    ).toBe(true)
  })

  it('keeps days before the first Open VSX sample null', () => {
    const data = [
      makePoint(JUNE, { installs: 100, downloads: null }),
      makePoint('2026-06-02T00:00:00.000Z', { installs: 110, downloads: 10 }),
      makePoint('2026-06-03T00:00:00.000Z', { installs: 120, downloads: 20 }),
    ]

    const result = computeChannelGrowth(data)

    expect(result.daily.buckets.map((bucket) => bucket.startDate)).toEqual([
      '2026-06-01',
      '2026-06-02',
    ])
    expect(result.daily.buckets[0].openVsxDownloads).toBeNull()
    expect(result.daily.buckets[1].openVsxDownloads).toBe(10)
    expect(result.daily.totalDownloads).toBe(10)
  })
})

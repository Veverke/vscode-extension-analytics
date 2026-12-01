import { describe, expect, it } from 'vitest'
import {
  GROWTH_FUNNEL_SERIES,
  computeGrowthFunnel,
} from '../../src/metrics/growthFunnel'
import type { EventAnnotation, ReleaseEntry } from '../../src/types/schema'
import { makeSeries } from './helpers/series'

const JUNE = '2026-06-01T00:00:00.000Z'

function release(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 0 }
}

function event(ts: string, label: string): EventAnnotation {
  return { ts, label, type: 'other' }
}

/** 15 daily points: +10 installs, +5 downloads, +1 star per day. */
function juneSeries() {
  return makeSeries({
    count: 15,
    startIso: JUNE,
    installsAt: 100,
    installsStep: 10,
    downloadsAt: 50,
    downloadsStep: 5,
    starsAt: 10,
    starsStep: 1,
  })
}

describe('computeGrowthFunnel — additive channels', () => {
  it('returns no buckets for an empty series', () => {
    const funnel = computeGrowthFunnel({ data: [] })
    expect(funnel.buckets).toEqual([])
    expect(funnel.hasOpenVsx).toBe(false)
    expect(funnel.hasGithub).toBe(false)
    expect(funnel.granularity).toBe('week')
  })

  it('sums Marketplace and Open VSX per ISO week and marks both channels', () => {
    const funnel = computeGrowthFunnel({ data: juneSeries(), granularity: 'week' })

    expect(funnel.hasOpenVsx).toBe(true)
    expect(funnel.hasGithub).toBe(true)
    expect(funnel.buckets).toHaveLength(2)

    const [first, second] = funnel.buckets
    expect(first.key).toBe('2026-W23')
    expect(first.label).toBe('Jun 1')
    expect(first.startDate).toBe('2026-06-01')
    expect(first.marketplace).toBeCloseTo(70, 10)
    expect(first.openVsx).toBeCloseTo(35, 10)
    expect(first.total).toBeCloseTo(105, 10)
    expect(first.starDelta).toBeCloseTo(7, 10)

    expect(second.key).toBe('2026-W24')
    expect(second.marketplace).toBeCloseTo(70, 10)
    expect(second.openVsx).toBeCloseTo(35, 10)
  })

  it('buckets by month when asked', () => {
    const data = makeSeries({
      count: 61,
      startIso: '2026-05-01T00:00:00.000Z',
      installsAt: 0,
      installsStep: 10,
    })
    const funnel = computeGrowthFunnel({ data, granularity: 'month' })

    expect(funnel.buckets.map((bucket) => bucket.key)).toEqual(['2026-05', '2026-06'])
    expect(funnel.buckets.map((bucket) => bucket.label)).toEqual(['May 2026', 'Jun 2026'])
    expect(funnel.buckets.map((bucket) => bucket.startDate)).toEqual([
      '2026-05-01',
      '2026-06-01',
    ])
    expect(funnel.buckets[0].marketplace).toBeCloseTo(310, 10)
    expect(funnel.buckets[1].marketplace).toBeCloseTo(290, 10)
  })

  it('reports a missing Open VSX channel as zero without inventing data', () => {
    const data = makeSeries({ count: 5, startIso: JUNE, installsAt: 10, installsStep: 5 })
    const funnel = computeGrowthFunnel({ data })

    expect(funnel.hasOpenVsx).toBe(false)
    expect(funnel.hasGithub).toBe(false)
    expect(funnel.buckets.length).toBeGreaterThan(0)
    expect(funnel.buckets.every((bucket) => bucket.openVsx === 0)).toBe(true)
    expect(funnel.buckets.every((bucket) => bucket.starDelta === null)).toBe(true)
  })

  it('never folds signals into the additive total', () => {
    const funnel = computeGrowthFunnel({
      data: juneSeries(),
      releases: [release('1.0.0', '2026-06-03T00:00:00.000Z')],
      events: [event('2026-06-03T12:00:00.000Z', 'Blog post')],
    })

    const bucket = funnel.buckets[0]
    expect(bucket.releases).toBe(1)
    expect(bucket.events).toBe(1)
    // Release/event/star gains are not part of the additive channel total.
    expect(bucket.total).toBeCloseTo(bucket.marketplace + bucket.openVsx, 10)
  })
})

describe('computeGrowthFunnel — signal overlays', () => {
  it('counts releases and events only inside existing buckets', () => {
    const funnel = computeGrowthFunnel({
      data: juneSeries(),
      releases: [
        release('1.0.0', '2026-06-03T00:00:00.000Z'),
        release('1.1.0', '2026-06-09T00:00:00.000Z'),
        release('0.9.0', '2025-01-01T00:00:00.000Z'),
        release('broken', 'not-a-date'),
      ],
      events: [
        event('2026-06-10T00:00:00.000Z', 'Conf talk'),
        event('2025-01-01T00:00:00.000Z', 'Old news'),
        event('not-a-date', 'Broken'),
      ],
    })

    const byKey = new Map(funnel.buckets.map((bucket) => [bucket.key, bucket]))
    expect(byKey.get('2026-W23')?.releases).toBe(1)
    expect(byKey.get('2026-W24')?.releases).toBe(1)
    expect(byKey.get('2026-W24')?.events).toBe(1)
    expect(funnel.buckets.reduce((sum, bucket) => sum + bucket.releases, 0)).toBe(2)
  })

  it('exposes additive metadata so labels cannot drift from behavior', () => {
    expect(GROWTH_FUNNEL_SERIES.marketplace.additive).toBe(true)
    expect(GROWTH_FUNNEL_SERIES.openVsx.additive).toBe(true)
    expect(GROWTH_FUNNEL_SERIES.stars.additive).toBe(false)
    expect(GROWTH_FUNNEL_SERIES.releases.additive).toBe(false)
  })
})

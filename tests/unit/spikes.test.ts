import { describe, expect, it } from 'vitest'
import {
  SPIKE_THRESHOLDS,
  detectInstallSpikes,
  topInstallSpikes,
  type InstallSpike,
} from '../../src/metrics/spikes'
import type { DataPoint, EventAnnotation, ReleaseEntry } from '../../src/types/schema'
import { makePoint, makeSeries } from './helpers/series'

const DAY_MS = 24 * 60 * 60 * 1000
const START = '2026-01-01T00:00:00.000Z'

interface SeriesOptions {
  startIso?: string
  starsPerDay?: number
}

/** Builds daily samples from explicit per-day install deltas (day 0 … n-1). */
function seriesFromDeltas(deltas: number[], options: SeriesOptions = {}): DataPoint[] {
  const startMs = Date.parse(options.startIso ?? START)
  let installs = 1_000
  let stars = 100
  const withStars = typeof options.starsPerDay === 'number'

  const points: DataPoint[] = [
    makePoint(new Date(startMs).toISOString(), {
      installs,
      stars: withStars ? stars : null,
    }),
  ]

  deltas.forEach((delta, index) => {
    installs += delta
    if (withStars) stars += options.starsPerDay as number
    points.push(
      makePoint(new Date(startMs + (index + 1) * DAY_MS).toISOString(), {
        installs,
        stars: withStars ? stars : null,
      })
    )
  })

  return points
}

/** Alternating 10/12 per-day growth: mean 11, population σ 1. */
function noisyDeltas(length: number): number[] {
  return Array.from({ length }, (_unused, index) => (index % 2 === 0 ? 10 : 12))
}

function spikeDeltas(spikeInstalls: number): number[] {
  const deltas = noisyDeltas(40)
  deltas[35] = spikeInstalls
  return deltas
}

function release(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 0 }
}

function event(ts: string, label: string): EventAnnotation {
  return { ts, label, type: 'marketing' }
}

describe('detectInstallSpikes — history gates', () => {
  it('reports insufficient history instead of an empty spike list', () => {
    const analysis = detectInstallSpikes({ data: seriesFromDeltas(noisyDeltas(10)) })

    expect(analysis.insufficientHistory).toBe(true)
    expect(analysis.spikes).toEqual([])
    expect(analysis.analyzedDays).toBe(10)
    expect(analysis.historyDays).toBeLessThan(SPIKE_THRESHOLDS.minHistoryDays)
  })

  it('handles an empty series', () => {
    const analysis = detectInstallSpikes({ data: [] })
    expect(analysis).toEqual({
      spikes: [],
      insufficientHistory: true,
      analyzedDays: 0,
      historyDays: 0,
    })
  })

  it('analyzes a series that reaches the 30-day threshold', () => {
    const deltas = noisyDeltas(31)
    const analysis = detectInstallSpikes({ data: seriesFromDeltas(deltas) })

    expect(analysis.insufficientHistory).toBe(false)
    expect(analysis.historyDays).toBe(30)
  })
})

describe('detectInstallSpikes — detection', () => {
  it('flags a day that beats the z-score and absolute gates', () => {
    const analysis = detectInstallSpikes({ data: seriesFromDeltas(spikeDeltas(100)) })

    expect(analysis.insufficientHistory).toBe(false)
    expect(analysis.spikes).toHaveLength(1)
    expect(analysis.spikes[0]).toMatchObject({
      date: '2026-02-05',
      installs: 100,
      baseline: 11,
      zScore: 89,
    })
    expect(analysis.spikes[0].standardDeviation).toBe(1)
  })

  it('does not flag a day that only passes the z-score gate', () => {
    // 20 passes z (9) but not max(10, 2 × 11) = 22.
    const belowGate = detectInstallSpikes({ data: seriesFromDeltas(spikeDeltas(20)) })
    expect(belowGate.spikes).toEqual([])

    // At the absolute gate the day is a spike (installs >= gate).
    const atGate = detectInstallSpikes({ data: seriesFromDeltas(spikeDeltas(22)) })
    expect(atGate.spikes).toHaveLength(1)
    expect(atGate.spikes[0].installs).toBe(22)
  })

  it('returns no spikes for a perfectly flat series', () => {
    const flat = Array.from({ length: 40 }, () => 10)
    const analysis = detectInstallSpikes({ data: seriesFromDeltas(flat) })

    expect(analysis.insufficientHistory).toBe(false)
    expect(analysis.spikes).toEqual([])
  })

  it('keeps the minimum absolute install floor', () => {
    // Tiny noise (0/1) around a zero baseline: a 2-install day has a high
    // z-score but never clears the absolute floor.
    const deltas: number[] = Array.from({ length: 40 }, (_unused, index) =>
      index % 2 === 0 ? 0 : 1
    )
    deltas[35] = 2
    const analysis = detectInstallSpikes({ data: seriesFromDeltas(deltas) })

    expect(analysis.spikes).toEqual([])
  })

  it('does not depend on wall-clock time (stale data still detects)', () => {
    const analysis = detectInstallSpikes({
      data: seriesFromDeltas(spikeDeltas(100), { startIso: '2020-01-01T00:00:00.000Z' }),
    })

    expect(analysis.spikes).toHaveLength(1)
    expect(analysis.spikes[0].date).toBe('2020-02-05')
  })
})

describe('detectInstallSpikes — evidence', () => {
  it('collects nearby releases and events, ignoring distant or invalid ones', () => {
    const analysis = detectInstallSpikes({
      data: seriesFromDeltas(spikeDeltas(100)),
      releases: [
        release('2.0.0', '2026-02-04T00:00:00.000Z'),
        release('2.0.1', '2026-02-06T00:00:00.000Z'),
        release('1.0.0', '2026-01-01T00:00:00.000Z'),
        release('broken', 'not-a-date'),
      ],
      events: [
        event('2026-02-06T00:00:00.000Z', 'Launch tweet'),
        event('2026-02-03T00:00:00.000Z', 'Demo video'),
        event('2026-01-01T00:00:00.000Z', 'Old announcement'),
        event('not-a-date', 'Broken event'),
      ],
    })

    const [spike] = analysis.spikes
    expect(spike.nearbyReleases).toEqual([
      { version: '2.0.0', publishedAt: '2026-02-04T00:00:00.000Z' },
      { version: '2.0.1', publishedAt: '2026-02-06T00:00:00.000Z' },
    ])
    expect(spike.nearbyEvents).toEqual([
      { ts: '2026-02-03T00:00:00.000Z', label: 'Demo video', type: 'marketing' },
      { ts: '2026-02-06T00:00:00.000Z', label: 'Launch tweet', type: 'marketing' },
    ])
  })

  it('reports the star delta when GitHub data exists and null otherwise', () => {
    const withStars = detectInstallSpikes({
      data: seriesFromDeltas(spikeDeltas(100), { starsPerDay: 3 }),
    })
    expect(withStars.spikes[0].starDelta).toBeCloseTo(3, 10)

    const withoutStars = detectInstallSpikes({ data: seriesFromDeltas(spikeDeltas(100)) })
    expect(withoutStars.spikes[0].starDelta).toBeNull()
  })

  it('analyzes a real multi-channel series from the helpers', () => {
    const analysis = detectInstallSpikes({
      data: makeSeries({
        count: 61,
        startIso: START,
        installsAt: 1_000,
        installsStep: 5,
        starsAt: 10,
        starsStep: 1,
      }),
    })

    expect(analysis.insufficientHistory).toBe(false)
    expect(analysis.analyzedDays).toBe(60)
  })
})

describe('topInstallSpikes', () => {
  const base: Omit<InstallSpike, 'date' | 'installs'> = {
    dayOfWeek: 0,
    baseline: 10,
    standardDeviation: 1,
    zScore: 10,
    nearbyReleases: [],
    nearbyEvents: [],
    starDelta: null,
  }

  it('sorts by installs descending and respects the limit', () => {
    const spikes: InstallSpike[] = [
      { ...base, date: '2026-02-01', installs: 50 },
      { ...base, date: '2026-02-02', installs: 200 },
      { ...base, date: '2026-02-03', installs: 100 },
    ]

    expect(topInstallSpikes(spikes, 2).map((spike) => spike.installs)).toEqual([200, 100])
    expect(topInstallSpikes(spikes)).toHaveLength(3)
    expect(topInstallSpikes(spikes, 0)).toEqual([])
  })

  it('breaks ties by date and does not mutate the input', () => {
    const spikes: InstallSpike[] = [
      { ...base, date: '2026-02-03', installs: 100 },
      { ...base, date: '2026-02-01', installs: 100 },
    ]

    expect(topInstallSpikes(spikes).map((spike) => spike.date)).toEqual([
      '2026-02-01',
      '2026-02-03',
    ])
    expect(spikes.map((spike) => spike.date)).toEqual(['2026-02-03', '2026-02-01'])
  })
})


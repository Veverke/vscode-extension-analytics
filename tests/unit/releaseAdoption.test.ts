import { describe, expect, it } from 'vitest'
import {
  computeReleaseAdoptionCurves,
  interpolateInstalls,
  resolveReleaseBaseline,
} from '../../src/metrics/releaseAdoption'
import { installSeries } from '../../src/metrics/stats'
import type { ReleaseEntry } from '../../src/types/schema'
import { makeSeries } from './helpers/series'

const START = '2026-01-01T00:00:00.000Z'

/** 61 daily samples: installs = 100 + 10 × dayIndex (200 on Jan 11). */
const data = makeSeries({
  count: 61,
  startIso: START,
  installsAt: 100,
  installsStep: 10,
})

function release(
  version: string,
  publishedAt: string,
  installsAtRelease: number
): ReleaseEntry {
  return { version, publishedAt, installsAtRelease }
}

describe('interpolateInstalls', () => {
  const series = installSeries(data)

  it('returns the exact value on a sample', () => {
    expect(interpolateInstalls(series, Date.parse('2026-01-11T00:00:00.000Z'))).toBe(200)
  })

  it('interpolates linearly between two samples', () => {
    expect(interpolateInstalls(series, Date.parse('2026-01-11T12:00:00.000Z'))).toBe(205)
  })

  it('returns null outside the collected span', () => {
    expect(interpolateInstalls(series, Date.parse('2025-12-31T00:00:00.000Z'))).toBeNull()
    expect(interpolateInstalls(series, Date.parse('2026-04-01T00:00:00.000Z'))).toBeNull()
    expect(interpolateInstalls([], Date.parse(START))).toBeNull()
    expect(interpolateInstalls(series, Number.NaN)).toBeNull()
  })
})

describe('resolveReleaseBaseline', () => {
  const series = installSeries(data)

  it('prefers a positive recorded snapshot', () => {
    expect(
      resolveReleaseBaseline(release('1.0.0', '2026-01-11T00:00:00.000Z', 200), series)
    ).toEqual({ value: 200, source: 'snapshot' })
  })

  it('interpolates when the snapshot is missing or zero', () => {
    expect(
      resolveReleaseBaseline(release('1.0.0', '2026-01-11T12:00:00.000Z', 0), series)
    ).toEqual({ value: 205, source: 'interpolated' })
  })


describe('computeReleaseAdoptionCurves', () => {
  it('builds a daily cumulative curve from the recorded baseline', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T00:00:00.000Z', 200)],
      data,
    })

    expect(result.omitted).toEqual([])
    expect(result.maxDays).toBe(90)
    expect(result.curves).toHaveLength(1)

    const [curve] = result.curves
    expect(curve.baseline).toBe(200)
    expect(curve.baselineSource).toBe('snapshot')
    expect(curve.days[0]).toBe(0)
    expect(curve.gains[0]).toBe(0)
    expect(curve.days).toHaveLength(51)
    expect(curve.followUpDays).toBe(50)
    expect(curve.truncated).toBe(true)
    expect(curve.gains[5]).toBe(50)
    for (let index = 1; index < curve.gains.length; index++) {
      expect(curve.gains[index]).toBeGreaterThanOrEqual(curve.gains[index - 1])
    }
  })

  it('uses an interpolated baseline when the release snapshot is not positive', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T12:00:00.000Z', 0)],
      data,
    })

    const [curve] = result.curves
    expect(curve.baseline).toBe(205)
    expect(curve.baselineSource).toBe('interpolated')
    expect(curve.gains[0]).toBe(0)
    expect(curve.gains[1]).toBe(10)
  })

  it('stops a curve at the next release', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [
        release('1.0.0', '2026-01-11T00:00:00.000Z', 200),
        release('1.1.0', '2026-01-15T00:00:00.000Z', 240),
      ],
      data,
    })

    expect(result.curves).toHaveLength(2)
    const first = result.curves[0]
    expect(first.days).toEqual([0, 1, 2, 3, 4])
    expect(first.followUpDays).toBe(4)
    expect(first.truncated).toBe(true)
  })

  it('honours an explicit horizon', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T00:00:00.000Z', 200)],
      data,
      maxDays: 5,
    })

    expect(result.maxDays).toBe(5)
    expect(result.curves[0].followUpDays).toBe(5)
    expect(result.curves[0].truncated).toBe(false)
  })

  it('omits releases with fewer than three days of follow-up data', () => {
    const lastSample = data[data.length - 1]
    const result = computeReleaseAdoptionCurves({
      releases: [release('2.0.0', lastSample.ts, lastSample.marketplace.installs)],
      data,
    })

    expect(result.curves).toEqual([])
    expect(result.omitted).toEqual([
      {
        version: '2.0.0',
        publishedAt: lastSample.ts,
        reason: 'insufficient-follow-up',
        followUpDays: 0,
      },
    ])
  })

  it('omits a release published after the latest collected sample', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [release('3.0.0', '2026-06-01T00:00:00.000Z', 900)],
      data,
    })

    expect(result.curves).toEqual([])
    expect(result.omitted[0].reason).toBe('no-data')
    expect(result.omitted[0].followUpDays).toBe(0)
  })

  it('reports a missing baseline separately from missing data', () => {
    const noBaseline = computeReleaseAdoptionCurves({ releases: [], data: [] })
    expect(noBaseline.curves).toEqual([])
    expect(noBaseline.omitted).toEqual([])

    const emptyData = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T00:00:00.000Z', 0)],
      data: [],
    })
    expect(emptyData.omitted[0].reason).toBe('no-baseline')

    const snapshotOnly = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T00:00:00.000Z', 200)],
      data: [],
    })
    expect(snapshotOnly.omitted[0].reason).toBe('no-data')
  })

  it('ignores releases with an unparsable publish date', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [
        release('0.9.0', 'not-a-date', 100),
        release('1.0.0', '2026-01-11T00:00:00.000Z', 200),
      ],
      data,
    })

    expect(result.curves.map((curve) => curve.version)).toEqual(['1.0.0'])
    expect(result.omitted).toEqual([])
  })

  it('clamps a negative horizon instead of looping', () => {
    const result = computeReleaseAdoptionCurves({
      releases: [release('1.0.0', '2026-01-11T00:00:00.000Z', 200)],
      data,
      maxDays: -5,
    })

    expect(result.maxDays).toBe(0)
    expect(result.curves).toEqual([])
    expect(result.omitted[0].reason).toBe('insufficient-follow-up')
    expect(result.omitted[0].followUpDays).toBe(0)
  })
})

  it('returns null when neither a snapshot nor data covers the release', () => {
    expect(
      resolveReleaseBaseline(release('1.0.0', '2025-01-01T00:00:00.000Z', 0), series)
    ).toBeNull()
    expect(
      resolveReleaseBaseline(release('1.0.0', 'not-a-date', 0), series)
    ).toBeNull()
  })
})

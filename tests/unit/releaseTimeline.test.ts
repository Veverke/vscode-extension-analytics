import { describe, expect, it } from 'vitest'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import { computeReleaseTimeline } from '../../src/metrics/releaseTimeline'
import type { ReleaseEntry } from '../../src/types/schema'

function release(
  version: string,
  publishedAt: string,
  installsAtRelease: number
): ReleaseEntry {
  return { version, publishedAt, installsAtRelease }
}

const AS_OF = Date.parse('2026-07-01T00:00:00.000Z')

describe('computeReleaseTimeline', () => {
  it('returns no windows for an empty release list', () => {
    expect(
      computeReleaseTimeline({ releases: [], impacts: [], asOfMs: AS_OF })
    ).toEqual([])
  })

  it('measures each window from its release to the next release', () => {
    const releases = [
      release('1.0.0', '2026-06-01T00:00:00.000Z', 100),
      release('1.1.0', '2026-06-11T00:00:00.000Z', 300),
      release('1.2.0', '2026-06-21T00:00:00.000Z', 400),
    ]
    const impacts = computeReleaseImpact(releases, 600, null, AS_OF)
    const windows = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    expect(windows.map((window) => window.version)).toEqual([
      '1.0.0',
      '1.1.0',
      '1.2.0',
    ])
    expect(windows.map((window) => window.durationDays)).toEqual([10, 10, 10])
    expect(windows.map((window) => window.installsGained)).toEqual([200, 100, 200])
    expect(windows.map((window) => window.installsPerDay)).toEqual([20, 10, 20])
  })

  it('keeps the newest release active up to the latest collected point, not wall clock', () => {
    const releases = [release('2.0.0', '2026-06-21T00:00:00.000Z', 400)]
    const impacts = computeReleaseImpact(releases, 460, null, AS_OF)
    const [window] = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    expect(window.active).toBe(true)
    expect(window.durationDays).toBe(10)
    expect(window.windowEndAt).toBe('2026-07-01T00:00:00.000Z')
  })

  it('never overlaps: each window ends where the next one starts', () => {
    const releases = [
      release('1.0.0', '2026-06-01T00:00:00.000Z', 100),
      release('1.1.0', '2026-06-04T00:00:00.000Z', 160),
      release('1.2.0', '2026-06-10T00:00:00.000Z', 280),
    ]
    const impacts = computeReleaseImpact(releases, 400, null, AS_OF)
    const windows = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    for (let index = 0; index < windows.length - 1; index++) {
      expect(windows[index].windowEndAt).toBe(windows[index + 1].publishedAt)
    }
    expect(windows[windows.length - 1].active).toBe(true)
    expect(windows.filter((window) => window.active)).toHaveLength(1)
  })

  it('sorts releases by publish date regardless of input order', () => {
    const releases = [
      release('1.2.0', '2026-06-21T00:00:00.000Z', 400),
      release('1.0.0', '2026-06-01T00:00:00.000Z', 100),
      release('1.1.0', '2026-06-11T00:00:00.000Z', 300),
    ]
    const impacts = computeReleaseImpact(releases, 600, null, AS_OF)
    const windows = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    expect(windows[0].version).toBe('1.0.0')
    expect(windows[2].version).toBe('1.2.0')
  })

  it('ignores releases with an unparsable publish date', () => {
    const releases = [
      release('1.0.0', 'not-a-date', 100),
      release('1.1.0', '2026-06-11T00:00:00.000Z', 300),
    ]
    const impacts = computeReleaseImpact([releases[1]], 500, null, AS_OF)
    const windows = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    expect(windows).toHaveLength(1)
    expect(windows[0].version).toBe('1.1.0')
    expect(windows[0].durationDays).toBe(20)
  })

  it('skips a release without a matching impact row', () => {
    const releases = [
      release('1.0.0', '2026-06-01T00:00:00.000Z', 100),
      release('1.1.0', '2026-06-11T00:00:00.000Z', 300),
    ]
    const impacts = computeReleaseImpact([releases[1]], 500, null, AS_OF)
    const windows = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    expect(windows.map((window) => window.version)).toEqual(['1.1.0'])
    expect(windows[0].durationDays).toBe(20)
  })

  it('clamps a newest release published after the latest sample to one day', () => {
    const releases = [release('3.0.0', '2026-07-05T00:00:00.000Z', 500)]
    const impacts = computeReleaseImpact(releases, 520, null, AS_OF)
    const [window] = computeReleaseTimeline({ releases, impacts, asOfMs: AS_OF })

    // The window may not end before it starts, so a sample that predates the
    // release yields a one-day window instead of a negative duration.
    expect(window.durationDays).toBe(1)
    expect(window.windowEndAt).toBe('2026-07-05T00:00:00.000Z')
  })

  it('falls back to the release date when the clock is unusable', () => {
    const releases = [release('1.0.0', '2026-06-01T00:00:00.000Z', 100)]
    const impacts = computeReleaseImpact(releases, 150, null, Number.NaN)
    const [window] = computeReleaseTimeline({
      releases,
      impacts,
      asOfMs: Number.NaN,
    })

    expect(window.durationDays).toBe(1)
    expect(window.windowEndAt).toBe('2026-06-01T00:00:00.000Z')
  })
})

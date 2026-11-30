import { describe, expect, it } from 'vitest'
import { computeReleaseDrilldowns } from '../../src/metrics/releaseDrilldown'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import type { EventAnnotation, ReleaseEntry } from '../../src/types/schema'
import { makeSeries } from './helpers/series'

const data = makeSeries({
  count: 41,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

const AS_OF = Date.parse(data[data.length - 1].ts) // Feb 10, installs 500

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 200 },
  { version: '1.1.0', publishedAt: '2026-01-21T00:00:00.000Z', installsAtRelease: 300 },
]

const events: EventAnnotation[] = [
  { ts: '2026-01-12T00:00:00.000Z', label: 'Blog post', type: 'blog', url: 'https://example.com/post' },
  { ts: '2026-01-05T00:00:00.000Z', label: 'Teaser tweet', type: 'social' },
  { ts: '2026-03-01T00:00:00.000Z', label: 'Unrelated', type: 'other' },
]

function impactsFor(releaseList: ReleaseEntry[], currentInstalls: number) {
  return computeReleaseImpact(releaseList, currentInstalls, null, AS_OF)
}

describe('computeReleaseDrilldowns', () => {
  it('returns nothing when there are no releases', () => {
    expect(
      computeReleaseDrilldowns({ releases: [], impacts: [], data, asOfMs: AS_OF })
    ).toEqual([])
  })

  it('orders drill-downs newest first', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      asOfMs: AS_OF,
    })

    expect(drilldowns.map((entry) => entry.version)).toEqual(['1.1.0', '1.0.0'])
  })

  it('measures the newest release to the latest collected point', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      asOfMs: AS_OF,
    })

    const newest = drilldowns[0]
    expect(newest.version).toBe('1.1.0')
    expect(newest.windowEndAt).toBe('2026-02-10T00:00:00.000Z')
    expect(newest.daysElapsed).toBe(20)
    expect(newest.installsGained).toBe(200)
    expect(newest.installsPerDay).toBe(10)
    expect(newest.baseline).toBe(300)
  })

  it('reports first 7/14/30 day installs and null beyond the data', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      asOfMs: AS_OF,
    })

    const newest = drilldowns[0]
    expect(newest.horizonGains).toEqual([
      { days: 7, installsGained: 70 },
      { days: 14, installsGained: 140 },
      { days: 30, installsGained: null },
    ])

    const oldest = drilldowns[1]
    expect(oldest.horizonGains).toEqual([
      { days: 7, installsGained: 70 },
      { days: 14, installsGained: 140 },
      { days: 30, installsGained: 300 },
    ])
  })

  it('lists events within the window with their signed day offset', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      events,
      asOfMs: AS_OF,
    })

    expect(drilldowns[1].nearbyEvents).toEqual([
      {
        ts: '2026-01-05T00:00:00.000Z',
        label: 'Teaser tweet',
        type: 'social',
        daysFromRelease: -6,
      },
      {
        ts: '2026-01-12T00:00:00.000Z',
        label: 'Blog post',
        type: 'blog',
        url: 'https://example.com/post',
        daysFromRelease: 1,
      },
    ])
  })

  it('narrows the event window when asked', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      events,
      asOfMs: AS_OF,
      eventWindowDays: 2,
    })

    expect(drilldowns[1].nearbyEvents.map((event) => event.label)).toEqual(['Blog post'])
    expect(
      drilldowns[0].nearbyEvents.map((event) => event.label)
    ).not.toContain('Unrelated')
  })

  it('builds compare links with the shared GitHub helpers', () => {
    const withRepo = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      githubRepo: 'Veverke/chatwizard.git',
      asOfMs: AS_OF,
    })

    expect(withRepo[0].githubUrl).toBe(
      'https://github.com/Veverke/chatwizard/compare/v1.0.0...v1.1.0'
    )
    expect(withRepo[1].githubUrl).toBe(
      'https://github.com/Veverke/chatwizard/releases/tag/v1.0.0'
    )

    const withoutRepo = computeReleaseDrilldowns({
      releases,
      impacts: impactsFor(releases, 500),
      data,
      asOfMs: AS_OF,
    })
    expect(withoutRepo.every((entry) => entry.githubUrl === null)).toBe(true)
  })

  it('skips releases the impact list does not describe', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases: [
        { version: '0.9.0', publishedAt: '2026-01-02T00:00:00.000Z', installsAtRelease: 120 },
        ...releases,
      ],
      impacts: impactsFor(releases, 500),
      data,
      asOfMs: AS_OF,
    })

    expect(drilldowns.map((entry) => entry.version)).toEqual(['1.1.0', '1.0.0'])
  })

  it('marks horizons unavailable when no baseline can be resolved', () => {
    const drilldowns = computeReleaseDrilldowns({
      releases: [
        { version: '1.0.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 0 },
      ],
      impacts: impactsFor(releases, 500),
      data: [],
      asOfMs: AS_OF,
    })

    expect(drilldowns).toHaveLength(1)
    expect(drilldowns[0].baseline).toBeNull()
    expect(drilldowns[0].horizonGains.every((gain) => gain.installsGained === null)).toBe(
      true
    )
  })
})

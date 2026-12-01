import { describe, expect, it } from 'vitest'
import { buildReleaseKpis } from '../../src/routes/workspaces/releaseKpis'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import { computeReleaseCadence } from '../../src/metrics/releaseCadence'
import type { Kpi } from '../../src/types/analytics'
import type { ReleaseEntry } from '../../src/types/schema'

const AS_OF = Date.parse('2026-01-31T00:00:00.000Z')

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-01T00:00:00.000Z', installsAtRelease: 100 },
  { version: '1.1.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 300 },
  { version: '1.2.0', publishedAt: '2026-01-21T00:00:00.000Z', installsAtRelease: 500 },
]

function kpi(kpis: Kpi[], id: string): Kpi | undefined {
  return kpis.find((candidate) => candidate.id === id)
}

function build(releaseList: ReleaseEntry[], currentInstalls: number) {
  const impacts = computeReleaseImpact(releaseList, currentInstalls, null, AS_OF)
  return buildReleaseKpis({
    impacts,
    frequency: { totalReleases: 2 },
    cadence: computeReleaseCadence(impacts),
  })
}

describe('buildReleaseKpis', () => {
  it('returns no cards without releases', () => {
    expect(
      buildReleaseKpis({
        impacts: [],
        frequency: { totalReleases: 0 },
        cadence: { averageDaysBetweenReleases: null },
      })
    ).toEqual([])
  })

  it('builds the five release cards in reading order', () => {
    const kpis = build(releases, 600)

    expect(kpis.map((card) => card.id)).toEqual([
      'totalReleases',
      'releasesInRange',
      'releaseInterval',
      'bestRelease',
      'newestRelease',
    ])

    expect(kpi(kpis, 'totalReleases')).toMatchObject({
      value: '3',
      delta: 'in the release history',
    })
    expect(kpi(kpis, 'releasesInRange')).toMatchObject({
      value: '2',
      delta: 'published in this range',
    })
    expect(kpi(kpis, 'releaseInterval')).toMatchObject({
      value: '10.0 days',
      deltaTone: 'neutral',
    })
    expect(kpi(kpis, 'bestRelease')).toMatchObject({
      // 1.0.0 and 1.1.0 both gained 200; the earlier release wins the tie.
      value: '1.0.0',
      delta: '+200 installs',
      deltaTone: 'positive',
    })
    expect(kpi(kpis, 'newestRelease')).toMatchObject({
      value: '10.0 installs/day',
      delta: '10 days active',
      deltaTone: 'neutral',
    })
  })

  it('omits the interval card when fewer than two releases exist', () => {
    const kpis = build([releases[0]], 150)

    expect(kpi(kpis, 'releaseInterval')).toBeUndefined()
    expect(kpi(kpis, 'bestRelease')).toMatchObject({ value: '1.0.0', delta: '+50 installs' })
    expect(kpi(kpis, 'newestRelease')).toMatchObject({ delta: '30 days active' })
  })

  it('marks a negative best-release gain with the negative tone', () => {
    const declining: ReleaseEntry[] = [
      { version: '2.0.0', publishedAt: '2026-01-01T00:00:00.000Z', installsAtRelease: 500 },
      { version: '2.1.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 400 },
    ]
    const kpis = build(declining, 350)

    expect(kpi(kpis, 'bestRelease')).toMatchObject({
      // 2.1.0 lost 50 (−50 vs −100 for 2.0.0), the least-bad window.
      value: '2.1.0',
      delta: '-50 installs',
      deltaTone: 'negative',
    })
  })

  it('uses the neutral tone for a flat release', () => {
    const flat: ReleaseEntry[] = [
      { version: '3.0.0', publishedAt: '2026-01-01T00:00:00.000Z', installsAtRelease: 200 },
    ]
    const kpis = build(flat, 200)

    expect(kpi(kpis, 'bestRelease')).toMatchObject({
      value: '3.0.0',
      delta: '+0 installs',
      deltaTone: 'neutral',
    })
  })
})

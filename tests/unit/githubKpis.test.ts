import { describe, expect, it } from 'vitest'
import { buildGithubKpis } from '../../src/routes/workspaces/githubKpis'
import type { CorrelationResult } from '../../src/metrics/correlation'
import { makePoint } from './helpers/series'
import type { DataPoint, GitHubSnapshot } from '../../src/types/schema'

const STRONG: CorrelationResult = { r: 0.82, n: 12, strength: 'strong', reason: null }
const UNKNOWN: CorrelationResult = {
  r: null,
  n: 3,
  strength: 'unknown',
  reason: 'Needs at least 6 paired weekly buckets; this range has 3.',
}

function point(ts: string, installs: number, github: GitHubSnapshot): DataPoint {
  return { ...makePoint(ts, { installs, stars: github.stars }), github }
}

const FULL_SNAPSHOT: GitHubSnapshot = {
  stars: 120,
  forks: 30,
  contributions: 45,
  contributors: 9,
  contributionsBreakdown: { commits: 40, issues: 2, prs: 2, reviews: 1 },
}

const SERIES: DataPoint[] = [
  point('2026-01-05T00:00:00.000Z', 1_000, { ...FULL_SNAPSHOT, stars: 100, contributions: 40 }),
  point('2026-01-12T00:00:00.000Z', 1_200, FULL_SNAPSHOT),
]

function byId(kpis: ReturnType<typeof buildGithubKpis>) {
  return Object.fromEntries(kpis.map((kpi) => [kpi.id, kpi]))
}

describe('buildGithubKpis', () => {
  it('returns nothing without data or without a GitHub channel', () => {
    expect(buildGithubKpis({ data: [], correlation: STRONG })).toEqual([])
    expect(
      buildGithubKpis({
        data: [makePoint('2026-01-05T00:00:00.000Z', { installs: 10 })],
        correlation: STRONG,
      })
    ).toEqual([])
  })

  it('describes the repository, its range gain, and the correlation', () => {
    const kpis = buildGithubKpis({ data: SERIES, correlation: STRONG })
    const map = byId(kpis)

    expect(kpis).toHaveLength(6)
    expect(map.githubStars).toMatchObject({ value: '120', delta: '+20 in range', deltaTone: 'positive' })
    expect(map.githubForks).toMatchObject({ value: '30' })
    expect(map.githubContributors).toMatchObject({ value: '9' })
    expect(map.githubContributions).toMatchObject({
      value: '45',
      delta: '40 commits · 2 issues · 2 PRs',
    })
    expect(map.githubStarsAdded).toMatchObject({ value: '+20' })
    expect(map.githubCorrelation).toMatchObject({
      label: 'Stars ↔ installs',
      value: '0.82',
      delta: 'strong · n = 12',
    })
  })

  it('keeps every card documented so the tooltip explains the number', () => {
    const kpis = buildGithubKpis({ data: SERIES, correlation: STRONG })

    expect(kpis.every((kpi) => typeof kpi.measure === 'string')).toBe(true)
    expect(kpis.every((kpi) => typeof kpi.tooltip === 'string')).toBe(true)
  })

  it('says a value is unavailable instead of inventing one', () => {
    const legacyOnly = SERIES.map((entry) => ({
      ...entry,
      github: { stars: entry.github!.stars, forks: 0, contributions: 4 },
    }))

    const map = byId(buildGithubKpis({ data: legacyOnly, correlation: UNKNOWN }))

    expect(map.githubContributors).toMatchObject({
      value: 'n/a',
      delta: 'not reported by GitHub yet',
    })
    expect(map.githubContributions).toMatchObject({ delta: 'breakdown not collected' })
    expect(map.githubCorrelation.value).toBe('n/a')
    expect(map.githubCorrelation.delta).toBe('needs 3 more buckets')
  })
})

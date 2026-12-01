import { describe, expect, it } from 'vitest'
import { buildBenchmarkKpis } from '../../src/routes/workspaces/benchmarkKpis'
import { measureTitle } from '../../src/metrics/measureDocs'
import type {
  BenchmarkPercentile,
  BenchmarkPercentileSet,
  BenchmarkQuality,
} from '../../src/metrics/benchmarks'

/**
 * L1 KPI strip of the Benchmarks workspace (P7-12/P7-14).
 *
 * These assertions are the reason the strip has no JSX-only logic: every tone,
 * every "Collecting"/"n/a" label and every missing-item fallback is decided in
 * this pure function.
 */

function percentile(
  overrides: Partial<BenchmarkPercentile> &
    Pick<BenchmarkPercentile, 'key' | 'label'>
): BenchmarkPercentile {
  return {
    value: 10,
    percentile: 50,
    sampleSize: 5,
    population: null,
    snapshotAt: null,
    windowDays: null,
    status: 'ready',
    ...overrides,
  }
}

function set(items: BenchmarkPercentile[]): BenchmarkPercentileSet {
  return {
    snapshotAt: '2026-11-30T06:00:00.000Z',
    population: 5942,
    windowDays: null,
    snapshotCount: 2,
    historyReady: true,
    items,
  }
}

function quality(overrides: Partial<BenchmarkQuality> = {}): BenchmarkQuality {
  return {
    status: 'ready',
    snapshotCount: 2,
    spanDays: 28,
    peerCount: 6,
    population: 5942,
    lowCoverage: false,
    label: 'Ready',
    description: '',
    ...overrides,
  }
}

function readyItems(): BenchmarkPercentile[] {
  return [
    percentile({
      key: 'installs',
      label: 'Installs',
      percentile: 80,
      sampleSize: 6,
    }),
    percentile({
      key: 'growth',
      label: 'Growth',
      percentile: 50,
      sampleSize: 6,
      value: 0.2,
      windowDays: 28,
    }),
    percentile({
      key: 'rating',
      label: 'Rating',
      percentile: 20,
      sampleSize: 4,
      value: 4.5,
    }),
    percentile({
      key: 'githubStars',
      label: 'GitHub stars',
      percentile: 90,
      sampleSize: 3,
      value: 8,
    }),
  ]
}

describe('buildBenchmarkKpis', () => {
  it('builds the six documented KPIs with their evidence', () => {
    const kpis = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set(readyItems()),
      quality: quality(),
    })

    expect(kpis.map((kpi) => kpi.id)).toEqual([
      'category',
      'installs-percentile',
      'growth-percentile',
      'rating-percentile',
      'github-percentile',
      'sample-size',
    ])

    const byId = new Map(kpis.map((kpi) => [kpi.id, kpi]))
    expect(byId.get('category')).toMatchObject({
      value: 'AI',
      delta: '6 stored peers',
      deltaTone: 'neutral',
      measure: 'benchmarkCategory',
    })
    expect(byId.get('installs-percentile')).toMatchObject({
      value: 'P80',
      delta: 'n = 6',
      deltaTone: 'positive',
      tooltip: measureTitle('benchmarkInstallsPercentile'),
    })
    expect(byId.get('growth-percentile')).toMatchObject({
      value: 'P50',
      delta: 'n = 6',
      deltaTone: 'neutral',
    })
    expect(byId.get('rating-percentile')).toMatchObject({
      value: 'P20',
      delta: 'n = 4',
      deltaTone: 'negative',
    })
    expect(byId.get('github-percentile')).toMatchObject({
      value: 'P90',
      delta: 'n = 3',
      deltaTone: 'positive',
    })
    expect(byId.get('sample-size')).toMatchObject({
      value: '6',
      delta: 'of 5,942 in category',
      deltaTone: 'neutral',
    })
  })

  it('rounds percentiles and applies the raw-value tone boundaries', () => {
    const kpis = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set([
        percentile({ key: 'installs', label: 'Installs', percentile: 65.6 }),
        percentile({ key: 'growth', label: 'Growth', percentile: 67 }),
        percentile({ key: 'rating', label: 'Rating', percentile: 33 }),
        percentile({
          key: 'githubStars',
          label: 'GitHub stars',
          percentile: null,
          status: 'unavailable',
        }),
      ]),
      quality: quality(),
    })

    const byId = new Map(kpis.map((kpi) => [kpi.id, kpi]))
    expect(byId.get('installs-percentile')?.value).toBe('P66')
    expect(byId.get('installs-percentile')?.deltaTone).toBe('neutral')
    expect(byId.get('growth-percentile')?.deltaTone).toBe('positive')
    expect(byId.get('rating-percentile')?.deltaTone).toBe('negative')
    expect(byId.get('github-percentile')?.value).toBe('n/a')
    expect(byId.get('github-percentile')?.deltaTone).toBe('neutral')
  })

  it('names the window when a percentile is unavailable but the window exists', () => {
    const kpis = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set([
        percentile({
          key: 'growth',
          label: 'Growth',
          value: null,
          percentile: null,
          status: 'unavailable',
          windowDays: 28,
          reason: 'Your extension has no value for this measure yet.',
        }),
      ]),
      quality: quality(),
    })

    const growth = kpis.find((kpi) => kpi.id === 'growth-percentile')
    expect(growth).toMatchObject({
      value: 'n/a',
      delta: '28-day window',
      deltaTone: 'neutral',
    })
  })

  it('says a growth percentile is collecting and surfaces the reason', () => {
    const kpis = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set([
        percentile({
          key: 'growth',
          label: 'Growth',
          percentile: null,
          status: 'collecting',
          sampleSize: 0,
          reason: 'Growth needs two snapshots.',
        }),
      ]),
      quality: quality(),
    })

    const growth = kpis.find((kpi) => kpi.id === 'growth-percentile')
    expect(growth).toMatchObject({
      value: 'Collecting',
      delta: 'n = 0',
      tooltip: 'Growth needs two snapshots.',
    })
  })

  it('falls back to "n/a" and "no peers" when a measure has no item', () => {
    const kpis = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set([]),
      quality: quality({ peerCount: 0 }),
    })

    const installs = kpis.find((kpi) => kpi.id === 'installs-percentile')
    expect(installs).toMatchObject({
      value: 'n/a',
      delta: 'no peers',
      deltaTone: 'neutral',
      tooltip: measureTitle('benchmarkInstallsPercentile'),
    })
  })

  it('describes the sample size with a population, snapshots or low coverage', () => {
    const withPopulation = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set(readyItems()),
      quality: quality(),
    }).find((kpi) => kpi.id === 'sample-size')
    expect(withPopulation?.delta).toBe('of 5,942 in category')

    const single = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set(readyItems()),
      quality: quality({
        population: null,
        snapshotCount: 1,
        lowCoverage: true,
        peerCount: 2,
      }),
    }).find((kpi) => kpi.id === 'sample-size')
    expect(single).toMatchObject({
      value: '2',
      delta: '1 snapshot',
      deltaTone: 'negative',
    })

    const multiple = buildBenchmarkKpis({
      category: 'AI',
      percentiles: set(readyItems()),
      quality: quality({ population: null, snapshotCount: 3, peerCount: 2 }),
    }).find((kpi) => kpi.id === 'sample-size')
    expect(multiple?.delta).toBe('3 snapshots')
  })
})

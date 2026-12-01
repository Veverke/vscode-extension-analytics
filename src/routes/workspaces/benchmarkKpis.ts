import type { Kpi, KpiDeltaTone } from '../../types/analytics'
import type {
  BenchmarkPercentile,
  BenchmarkPercentileSet,
  BenchmarkQuality,
} from '../../metrics/benchmarks'
import { measureTitle, type MeasureKey } from '../../metrics/measureDocs'

/**
 * L1 KPI strip for the Benchmarks workspace (P7-12/P7-14).
 *
 * Reads only derived view models, so the workspace never recomputes a formula
 * in JSX and the strip can be tested without React.
 */

export interface BenchmarkKpiInput {
  category: string
  percentiles: BenchmarkPercentileSet
  quality: BenchmarkQuality
}

function tone(percentile: number | null): KpiDeltaTone {
  if (percentile === null) return 'neutral'
  if (percentile >= 66) return 'positive'
  if (percentile <= 33) return 'negative'
  return 'neutral'
}

function percentileValue(item: BenchmarkPercentile | undefined): string {
  if (!item) return 'n/a'
  if (item.percentile !== null) return `P${Math.round(item.percentile)}`
  return item.status === 'collecting' ? 'Collecting' : 'n/a'
}

function percentileKpi(
  id: string,
  label: string,
  item: BenchmarkPercentile | undefined,
  measure: MeasureKey,
  extraDelta?: string
): Kpi {
  const sample = item ? `n = ${item.sampleSize}` : 'no peers'
  const delta =
    extraDelta ??
    (item?.windowDays !== null && item?.windowDays !== undefined
      ? `${item.windowDays.toFixed(0)}-day window`
      : sample)

  return {
    id,
    label,
    value: percentileValue(item),
    delta: item?.percentile !== null && item?.percentile !== undefined ? sample : delta,
    deltaTone: tone(item?.percentile ?? null),
    tooltip: item?.reason ?? measureTitle(measure),
    measure,
  }
}

export function buildBenchmarkKpis(input: BenchmarkKpiInput): Kpi[] {
  const byKey = new Map(
    input.percentiles.items.map((item) => [item.key, item])
  )

  return [
    {
      id: 'category',
      label: 'Category',
      value: input.category,
      delta: `${input.quality.peerCount} stored peers`,
      deltaTone: 'neutral',
      tooltip: measureTitle('benchmarkCategory'),
      measure: 'benchmarkCategory',
    },
    percentileKpi(
      'installs-percentile',
      'Install percentile',
      byKey.get('installs'),
      'benchmarkInstallsPercentile'
    ),
    percentileKpi(
      'growth-percentile',
      'Growth percentile',
      byKey.get('growth'),
      'benchmarkGrowthPercentile'
    ),
    percentileKpi(
      'rating-percentile',
      'Rating percentile',
      byKey.get('rating'),
      'benchmarkRatingPercentile'
    ),
    percentileKpi(
      'github-percentile',
      'GitHub percentile',
      byKey.get('githubStars'),
      'benchmarkGithubPercentile'
    ),
    {
      id: 'sample-size',
      label: 'Sample size',
      value: `${input.quality.peerCount}`,
      delta:
        input.quality.population !== null
          ? `of ${input.quality.population.toLocaleString('en-US')} in category`
          : `${input.quality.snapshotCount} snapshot${
              input.quality.snapshotCount === 1 ? '' : 's'
            }`,
      deltaTone: input.quality.lowCoverage ? 'negative' : 'neutral',
      tooltip: measureTitle('benchmarkSampleSize'),
      measure: 'benchmarkSampleSize',
    },
  ]
}

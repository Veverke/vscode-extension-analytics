import MeasureTooltip from '../annotations/MeasureTooltip'
import type {
  BenchmarkMeasureKey,
  BenchmarkPercentile,
  BenchmarkPercentileSet,
} from '../../metrics/benchmarks'
import { measureTitle, type MeasureKey } from '../../metrics/measureDocs'

/**
 * Category percentile bars (P7-13, L2).
 *
 * Deliberately bars, not a chart: each row must be readable as text
 * ("Installs P42, n = 6") by a screen reader, and every row carries its sample
 * size, snapshot date and — when it cannot be computed — the reason.
 */

const MEASURE_BY_KEY: Record<BenchmarkMeasureKey, MeasureKey> = {
  installs: 'benchmarkInstallsPercentile',
  growth: 'benchmarkGrowthPercentile',
  rating: 'benchmarkRatingPercentile',
  githubStars: 'benchmarkGithubPercentile',
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

export function formatMeasureValue(item: BenchmarkPercentile): string {
  if (item.value === null) return '—'

  switch (item.key) {
    case 'growth':
      return `${item.value >= 0 ? '+' : ''}${(item.value * 100).toFixed(1)}%`
    case 'rating':
      return item.value.toFixed(2)
    case 'installs':
    case 'githubStars':
      return formatCount(item.value)
  }
}

/** `P42`, `Collecting` or `n/a` — never a fake percentile. */
export function formatPercentileLabel(item: BenchmarkPercentile): string {
  if (item.percentile !== null) return `P${Math.round(item.percentile)}`
  if (item.status === 'collecting') return 'Collecting'
  return 'n/a'
}

function tone(percentile: number | null): 'positive' | 'warning' | 'negative' | 'none' {
  if (percentile === null) return 'none'
  if (percentile >= 66) return 'positive'
  if (percentile >= 33) return 'warning'
  return 'negative'
}

interface Props {
  percentiles: BenchmarkPercentileSet
}

export default function PercentileBars({ percentiles }: Props) {
  if (percentiles.items.length === 0) {
    return <p role="status">No benchmark percentiles available yet.</p>
  }

  const snapshotDate = percentiles.snapshotAt?.slice(0, 10) ?? null

  return (
    <div className="percentile-bars" data-tooltip={measureTitle('benchmarkSampleSize')}>
      <p className="percentile-bars__hint">
        Percentile rank inside the stored category peers, from 0 to 100. The target
        extension is part of the peer set. Sample sizes are shown on every row.
      </p>

      <ul className="percentile-bars__list" aria-label="Category percentiles">
        {percentiles.items.map((item) => {
          const label = formatPercentileLabel(item)
          const value = formatMeasureValue(item)
          const tick = tone(item.percentile)
          const population =
            item.population !== null ? ` · category ${formatCount(item.population)}` : ''

          return (
            <li
              key={item.key}
              className="percentile-bars__row"
              data-measure={item.key}
              data-status={item.status}
              aria-label={`${item.label}: ${value}, ${label}, n equals ${item.sampleSize}${population}`}
            >
              <div className="percentile-bars__heading">
                <span className="percentile-bars__label">
                  <MeasureTooltip measure={MEASURE_BY_KEY[item.key]}>
                    {item.label}
                  </MeasureTooltip>
                </span>
                <span className="percentile-bars__values">
                  <span className="percentile-bars__value">{value}</span>
                  <span className={`percentile-bars__percentile percentile-bars__percentile--${tick}`}>
                    {label}
                  </span>
                </span>
              </div>

              <div
                className="percentile-bars__track"
                role="img"
                aria-label={
                  item.percentile === null
                    ? `${item.label} percentile unavailable`
                    : `${item.label} percentile ${Math.round(item.percentile)} out of 100`
                }
              >
                <span
                  className={`percentile-bars__fill percentile-bars__fill--${tick}`}
                  style={{ width: `${item.percentile ?? 0}%` }}
                />
              </div>

              <p className="percentile-bars__meta">
                n = {item.sampleSize}
                {population}
                {snapshotDate ? ` · ${snapshotDate}` : ''}
                {item.windowDays !== null ? ` · ${item.windowDays.toFixed(0)}-day window` : ''}
              </p>

              {item.reason && item.percentile === null && (
                <p className="percentile-bars__reason" role="status">
                  {item.reason}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

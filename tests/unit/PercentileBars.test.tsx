import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import PercentileBars, {
  formatMeasureValue,
  formatPercentileLabel,
} from '../../src/components/charts/PercentileBars'
import {
  computeBenchmarkPercentiles,
  type BenchmarkPercentile,
} from '../../src/metrics/benchmarks'
import type { BenchmarkPeer, BenchmarkSnapshot } from '../../src/types/schema'

const DAY = 86_400_000
const START = '2026-11-02T06:00:00.000Z'

function peer(
  id: string,
  installs: number,
  extra: Partial<BenchmarkPeer> = {}
): BenchmarkPeer {
  return {
    id,
    displayName: id,
    installs,
    averageRating: 4,
    ratingCount: 10,
    githubStars: null,
    ...extra,
  }
}

function snapshots(history: boolean): BenchmarkSnapshot[] {
  const baseline: BenchmarkSnapshot = {
    capturedAt: START,
    category: 'AI',
    population: 5942,
    peers: [
      peer('target', 100, { averageRating: 4.5, ratingCount: 1, githubStars: 10 }),
      peer('a', 200, { averageRating: 4, ratingCount: 10, githubStars: 5 }),
      peer('b', 400, { averageRating: null, ratingCount: 20, githubStars: null }),
    ],
  }
  if (!history) return [baseline]

  return [
    baseline,
    {
      capturedAt: new Date(Date.parse(START) + 28 * DAY).toISOString(),
      category: 'AI',
      population: 5942,
      peers: [
        peer('target', 150, { averageRating: 4.5, ratingCount: 1, githubStars: 10 }),
        peer('a', 220, { averageRating: 4, ratingCount: 10, githubStars: 5 }),
        peer('b', 800, { averageRating: null, ratingCount: 20, githubStars: null }),
      ],
    },
  ]
}

function percentiles(history: boolean) {
  return computeBenchmarkPercentiles(snapshots(history), 'target')
}

describe('formatMeasureValue / formatPercentileLabel', () => {
  const base: BenchmarkPercentile = {
    key: 'installs',
    label: 'Installs',
    value: 1234,
    percentile: 42.4,
    sampleSize: 3,
    population: null,
    snapshotAt: null,
    windowDays: null,
    status: 'ready',
  }

  it('formats every measure without inventing precision', () => {
    expect(formatMeasureValue(base)).toBe('1,234')
    expect(formatMeasureValue({ ...base, key: 'growth', value: 0.1234 })).toBe(
      '+12.3%'
    )
    expect(formatMeasureValue({ ...base, key: 'growth', value: -0.05 })).toBe(
      '-5.0%'
    )
    expect(formatMeasureValue({ ...base, key: 'rating', value: 4.6 })).toBe('4.60')
    expect(formatMeasureValue({ ...base, value: null })).toBe('—')
  })

  it('shows a percentile, collecting or n/a', () => {
    expect(formatPercentileLabel(base)).toBe('P42')
    expect(
      formatPercentileLabel({ ...base, percentile: null, status: 'collecting' })
    ).toBe('Collecting')
    expect(
      formatPercentileLabel({ ...base, percentile: null, status: 'unavailable' })
    ).toBe('n/a')
  })
})

describe('PercentileBars', () => {
  it('renders a row per measure with sample size, population and date', () => {
    render(<PercentileBars percentiles={percentiles(true)} />)

    const list = screen.getByRole('list', { name: 'Category percentiles' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(list).toHaveTextContent('Installs')
    expect(list).toHaveTextContent('P17')
    expect(list).toHaveTextContent('n = 3')
    expect(list).toHaveTextContent('category 5,942')
    expect(list).toHaveTextContent('2026-11-30')
    expect(list).toHaveTextContent('28-day window')
    expect(list).toHaveTextContent('Growth')
    expect(list).toHaveTextContent('+50.0%')
  })

  it('renders the collecting reason for growth with one snapshot', () => {
    render(<PercentileBars percentiles={percentiles(false)} />)

    const list = screen.getByRole('list', { name: 'Category percentiles' })
    const growth = within(list)
      .getAllByRole('listitem')
      .find((item) => item.getAttribute('data-measure') === 'growth')!
    expect(growth).toHaveTextContent('Collecting')
    expect(growth).toHaveTextContent('two snapshots')
  })

  it('renders n = 1 and P50 for a single peer without hiding the caveat', () => {
    const single = computeBenchmarkPercentiles(
      [
        {
          capturedAt: START,
          peers: [peer('target', 10)],
        },
      ],
      'target'
    )
    render(<PercentileBars percentiles={single} />)

    const list = screen.getByRole('list', { name: 'Category percentiles' })
    expect(list).toHaveTextContent('n = 1')
    expect(list).toHaveTextContent('P50')
  })

  it('renders an empty state when there are no items', () => {
    render(
      <PercentileBars
        percentiles={{
          snapshotAt: null,
          population: null,
          windowDays: null,
          snapshotCount: 0,
          historyReady: false,
          items: [],
        }}
      />
    )
    expect(
      screen.getByText('No benchmark percentiles available yet.')
    ).toBeInTheDocument()
  })
})

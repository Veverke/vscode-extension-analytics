import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import PositioningMatrix from '../../src/components/charts/PositioningMatrix'
import {
  computePositioningMatrix,
  type PositioningMatrixData,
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

function snap(iso: string, peers: BenchmarkPeer[]): BenchmarkSnapshot {
  return { capturedAt: iso, peers }
}

function matrixFrom(
  baseline: BenchmarkPeer[],
  latest: BenchmarkPeer[]
): PositioningMatrixData {
  return computePositioningMatrix(
    [
      snap(START, baseline),
      snap(new Date(Date.parse(START) + 28 * DAY).toISOString(), latest),
    ],
    'target'
  )
}

describe('PositioningMatrix', () => {
  it('renders quadrant counts and the target last', () => {
    const matrix = matrixFrom(
      [peer('target', 100), peer('a', 200), peer('b', 400)],
      [peer('target', 150), peer('a', 220), peer('b', 800)]
    )

    render(<PositioningMatrix matrix={matrix} targetLabel="Test Extension" />)

    expect(screen.getByText(/Installs on a log scale/)).toBeInTheDocument()
    const quadrants = screen.getByRole('list', {
      name: 'Positioning quadrants',
    })
    expect(within(quadrants).getAllByRole('listitem')).toHaveLength(4)
    expect(quadrants).toHaveTextContent('Rising stars')
    expect(quadrants).toHaveTextContent('Market leaders')
    expect(screen.getByText(/3 peers plotted/)).toBeInTheDocument()
    expect(screen.getByText(/Test Extension is drawn last/)).toBeInTheDocument()
  })

  it('falls back to an install ranking while growth is collecting', () => {
    const matrix = computePositioningMatrix(
      [snap(START, [peer('target', 10), peer('a', 20)])],
      'target'
    )

    render(<PositioningMatrix matrix={matrix} targetLabel="Test Extension" />)

    expect(
      screen.getByText(/Growth positioning is being collected/)
    ).toBeInTheDocument()
    const ranking = screen.getByRole('list', {
      name: 'Category install ranking',
    })
    expect(within(ranking).getAllByRole('listitem')).toHaveLength(2)
    expect(ranking).toHaveTextContent('a20')
    expect(ranking).toHaveTextContent('target')
  })

  it('says so when no peer data exists at all', () => {
    render(<PositioningMatrix matrix={computePositioningMatrix([], 'target')} />)
    expect(
      screen.getByText(/No peer data is stored for this category yet/)
    ).toBeInTheDocument()
  })

  it('discloses off-scale and excluded peers', () => {
    const matrix = matrixFrom(
      [peer('target', 100), peer('a', 100), peer('b', 100)],
      [peer('target', 400), peer('a', 20), peer('b', 100), peer('new', 50)]
    )

    render(<PositioningMatrix matrix={matrix} targetLabel="Test Extension" />)

    expect(screen.getByText(/2 off-scale point/)).toBeInTheDocument()
    expect(screen.getByText(/1 without a growth baseline/)).toBeInTheDocument()
  })
})


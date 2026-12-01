import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import PositioningMatrix, {
  MatrixTooltip,
  PeerBubble,
  TargetBubble,
  formatMatrixInstalls,
} from '../../src/components/charts/PositioningMatrix'
import type {
  PositioningMatrixData,
  PositioningPoint,
} from '../../src/metrics/benchmarks'

/**
 * Branch-level coverage for the positioning matrix (P7-13).
 *
 * The default test file proves the plotted chart and the collecting fallback;
 * this one covers the tooltip, the bubble shapes and the optional disclosures
 * that only appear for unusual data (off-scale points, no medians, long labels).
 */

function point(overrides: Partial<PositioningPoint> = {}): PositioningPoint {
  return {
    id: 'peer.a',
    displayName: 'Peer A',
    installs: 1000,
    growth: 0.5,
    growthPercent: 50,
    rating: 4.2,
    ratingCount: 10,
    x: 3,
    y: 50,
    bubble: 12,
    isTarget: false,
    offScale: false,
    quadrant: 'emerging',
    ...overrides,
  }
}

function matrix(
  overrides: Partial<PositioningMatrixData> = {}
): PositioningMatrixData {
  return {
    points: [point()],
    targetId: 'target',
    growthReady: true,
    windowDays: 28,
    snapshotAt: '2026-11-30T06:00:00.000Z',
    peerCount: 1,
    medians: { x: 3, y: 50 },
    quadrantCounts: {
      emerging: 1,
      'rising-stars': 0,
      'market-leaders': 0,
      declining: 0,
    },
    offScaleCount: 0,
    excludedCount: 0,
    xDomain: [2, 4],
    yDomain: [-50, 200],
    ...overrides,
  }
}

describe('formatMatrixInstalls', () => {
  it('renders compact install counts', () => {
    expect(formatMatrixInstalls(1_500)).toBe('1.5K')
    expect(formatMatrixInstalls(2_000_000)).toBe('2M')
  })
})

describe('MatrixTooltip', () => {
  it('renders nothing without an active point', () => {
    const { container, rerender } = render(<MatrixTooltip />)
    expect(container.firstChild).toBeNull()

    rerender(<MatrixTooltip active />)
    expect(container.firstChild).toBeNull()

    rerender(<MatrixTooltip active payload={[]} />)
    expect(container.firstChild).toBeNull()
  })

  it('discloses the target, a missing rating, off-scale points and missing growth', () => {
    render(
      <MatrixTooltip
        active
        payload={[
          {
            payload: point({
              isTarget: true,
              rating: null,
              offScale: true,
              growthPercent: null,
            }),
          },
        ]}
      />
    )

    expect(screen.getByText('Peer A · your extension')).toBeInTheDocument()
    expect(screen.getByText('1,000')).toBeInTheDocument()
    expect(screen.getByText('collecting history')).toBeInTheDocument()
    expect(screen.getByText(/Rating: none/)).toBeInTheDocument()
    expect(screen.getByText(/off-scale/)).toBeInTheDocument()
  })

  it('formats a real rating and growth rate', () => {
    render(
      <MatrixTooltip
        active
        payload={[
          {
            payload: point({ growthPercent: -12.5 }),
          },
        ]}
      />
    )

    expect(screen.getByText('-12.5%')).toBeInTheDocument()
    expect(screen.getByText(/Rating: 4\.20/)).toBeInTheDocument()
    expect(screen.queryByText(/off-scale/)).not.toBeInTheDocument()
  })
})

describe('bubble shapes', () => {
  it('draws a peer bubble with its scaled radius', () => {
    const { container, rerender } = render(<PeerBubble />)
    expect(container.querySelector('circle')).toBeNull()

    rerender(<PeerBubble cx={10} cy={20} payload={point()} />)
    const circle = container.querySelector('circle')
    expect(circle).toHaveAttribute('r', '12')
    expect(circle).toHaveAttribute('cx', '10')
  })

  it('draws the target bubble slightly larger than the peer bubble', () => {
    const { container, rerender } = render(
      <TargetBubble cx={undefined} cy={20} payload={point()} />
    )
    expect(container.querySelector('circle')).toBeNull()

    rerender(<TargetBubble cx={10} cy={20} payload={point({ isTarget: true })} />)
    expect(container.querySelector('circle')).toHaveAttribute('r', '15')
  })
})

describe('PositioningMatrix optional disclosures', () => {
  it('omits the median reference lines and falls back to a generic target label', () => {
    render(<PositioningMatrix matrix={matrix({ medians: null })} />)

    expect(
      screen.getByText(/Your extension is drawn last with a ring/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Installs on a log scale/)
    ).toBeInTheDocument()
  })

  it('truncates a long target label', () => {
    const label =
      'An extremely long extension display name used for the legend'
    render(<PositioningMatrix matrix={matrix()} targetLabel={label} />)

    const paragraph = screen.getByText(/is drawn last with a ring/)
    expect(paragraph).toHaveTextContent('…')
    expect(paragraph).not.toHaveTextContent(label)
  })

  it('keeps the collecting note readable without a growth window', () => {
    render(
      <PositioningMatrix
        matrix={matrix({
          growthReady: false,
          windowDays: null,
          medians: null,
          points: [point(), point({ id: 'target', isTarget: true })],
        })}
        targetLabel="Test Extension"
      />
    )

    expect(
      screen.getByText(/Growth positioning is being collected/)
    ).toHaveTextContent(
      'The category install ranking is shown instead.'
    )
    expect(screen.getByText('Peer A (you)')).toBeInTheDocument()
  })
})

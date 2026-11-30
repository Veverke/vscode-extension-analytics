import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import GrowthFunnelChart, {
  GROWTH_FUNNEL_EMPTY_MESSAGE,
  formatFunnelTooltipValue,
  formatFunnelValue,
} from '../../src/components/charts/GrowthFunnelChart'
import { computeGrowthFunnel } from '../../src/metrics/growthFunnel'
import { makeSeries } from './helpers/series'

vi.mock('recharts', async () => {
  const recharts = await vi.importActual<typeof import('recharts')>('recharts')
  return {
    ...recharts,
    ResponsiveContainer: ({
      children,
    }: {
      children: React.ReactElement<{ width?: number; height?: number }>
    }) => React.cloneElement(children, { width: 800, height: 300 }),
  }
})

function juneFunnel() {
  return computeGrowthFunnel({
    data: makeSeries({
      count: 15,
      startIso: '2026-06-01T00:00:00.000Z',
      installsAt: 100,
      installsStep: 10,
      downloadsAt: 50,
      downloadsStep: 5,
      starsAt: 10,
      starsStep: 1,
    }),
    releases: [
      { version: '1.0.0', publishedAt: '2026-06-03T00:00:00.000Z', installsAtRelease: 0 },
    ],
  })
}

describe('GrowthFunnelChart', () => {
  it('shows an explicit status when there is no history', () => {
    render(<GrowthFunnelChart funnel={computeGrowthFunnel({ data: [] })} />)
    expect(screen.getByRole('status')).toHaveTextContent(GROWTH_FUNNEL_EMPTY_MESSAGE)
  })

  it('renders the stacked channels and the additive-vs-signal note', () => {
    const { container } = render(<GrowthFunnelChart funnel={juneFunnel()} />)

    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(screen.getByText('Additive:')).toBeInTheDocument()
    expect(screen.getByText(/stack together/)).toBeInTheDocument()
    expect(screen.getByText('Signals (not additive):')).toBeInTheDocument()
    expect(screen.getByText(/explain the channels/)).toBeInTheDocument()
  })

  it('renders with a single channel and no GitHub signal', () => {
    const funnel = computeGrowthFunnel({
      data: makeSeries({ count: 10, startIso: '2026-06-01T00:00:00.000Z' }),
    })
    const { container } = render(<GrowthFunnelChart funnel={funnel} />)

    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(screen.getByText('Signals (not additive):')).toBeInTheDocument()
    expect(screen.getByText(/explain the channels/)).toBeInTheDocument()
  })

  it('formats tooltip values without losing the channel name', () => {
    expect(formatFunnelValue(1_234.56)).toBe('1,234.6')
    expect(formatFunnelValue(null)).toBe('N/A')
    expect(formatFunnelTooltipValue(5, 'Marketplace installs')).toEqual([
      '5',
      'Marketplace installs',
    ])
    expect(formatFunnelTooltipValue(5, undefined)).toEqual(['5', ''])
  })
})

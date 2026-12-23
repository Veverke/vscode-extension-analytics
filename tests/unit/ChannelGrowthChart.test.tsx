import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ChannelGrowthChart, {
  CHANNEL_GROWTH_EMPTY_MESSAGE,
  buildChannelGrowthChartData,
  formatChannelGrowthTooltipValue,
} from '../../src/components/charts/ChannelGrowthChart'
import { computeChannelGrowth } from '../../src/metrics/channelGrowth'
import { makeSeries } from './helpers/series'

vi.mock('recharts', () => {
  const Container = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  )
  const MockLine = ({ name }: { name?: string }) => <div>{name ?? 'Line'}</div>
  return {
    ResponsiveContainer: Container,
    ComposedChart: Container,
    CartesianGrid: () => null,
    XAxis: () => <div>XAxis</div>,
    YAxis: ({ orientation }: { orientation?: string }) => (
      <div>YAxis {orientation ?? 'left'}</div>
    ),
    Tooltip: () => <div>Tooltip</div>,
    Legend: () => <div>Legend</div>,
    ReferenceLine: ({
      label,
    }: {
      label?:
        | { value?: string }
        | ((props: {
            viewBox?: {
              x?: number
              y?: number
              width?: number
              height?: number
            }
          }) => React.ReactNode)
    }) => (
      <div>
        <svg>
          {typeof label === 'function'
            ? label({ viewBox: { x: 0, y: 0, width: 300, height: 0 } })
            : (label?.value ?? 'ReferenceLine')}
        </svg>
      </div>
    ),
    Line: MockLine,
    default: {},
  }
})

function juneSeries() {
  return makeSeries({
    count: 15,
    startIso: '2026-06-01T00:00:00.000Z',
    installsAt: 100,
    installsStep: 10,
    downloadsAt: 50,
    downloadsStep: 5,
  })
}

describe('buildChannelGrowthChartData', () => {
  it('maps day starts to epoch milliseconds and keeps both channels', () => {
    const result = computeChannelGrowth(juneSeries())
    const rows = buildChannelGrowthChartData(result.daily)

    expect(rows).toHaveLength(14)
    expect(rows[0]).toEqual({
      ts: Date.parse('2026-06-01T00:00:00.000Z'),
      marketplaceInstalls: 10,
      openVsxDownloads: 5,
    })
  })
})

describe('formatChannelGrowthTooltipValue', () => {
  it('formats numbers and keeps the channel name', () => {
    expect(
      formatChannelGrowthTooltipValue(1234.56, 'Marketplace installs')
    ).toEqual(['1,234.6', 'Marketplace installs'])
    expect(formatChannelGrowthTooltipValue(null, 'Open VSX downloads')).toEqual(
      ['N/A', 'Open VSX downloads']
    )
    expect(formatChannelGrowthTooltipValue(5, undefined)).toEqual(['5', ''])
  })
})

describe('ChannelGrowthChart', () => {
  it('shows an explicit status when there is no history', () => {
    render(<ChannelGrowthChart result={computeChannelGrowth([]).daily} />)
    expect(screen.getByRole('status')).toHaveTextContent(
      CHANNEL_GROWTH_EMPTY_MESSAGE
    )
  })

  it('draws both channel lines and the release markers', () => {
    const result = computeChannelGrowth(juneSeries()).daily
    render(
      <ChannelGrowthChart
        result={result}
        annotations={[{ x: Date.parse('2026-06-03T00:00:00.000Z') }]}
      />
    )

    expect(screen.getByText('Marketplace installs')).toBeInTheDocument()
    expect(screen.getByText('Open VSX downloads')).toBeInTheDocument()
    expect(screen.getByText('ReferenceLine')).toBeInTheDocument()
    expect(screen.getByText(/Max 10 .*installs/)).toBeInTheDocument()
    expect(screen.getByText(/Max 5 .*downloads/)).toBeInTheDocument()
    expect(
      screen.getByText(/Marketplace installs read off the left axis/)
    ).toBeInTheDocument()
  })

  it('hides the downloads line and explains the missing channel', () => {
    const result = computeChannelGrowth(
      makeSeries({ count: 10, startIso: '2026-06-01T00:00:00.000Z' })
    ).weekly
    render(<ChannelGrowthChart result={result} />)

    expect(screen.getByText('Marketplace installs')).toBeInTheDocument()
    expect(screen.queryByText('Open VSX downloads')).not.toBeInTheDocument()
    expect(
      screen.getByText(/Open VSX downloads are not available/)
    ).toBeInTheDocument()
  })

  it('renders the weekly series with week-start rows', () => {
    const weekly = computeChannelGrowth(juneSeries()).weekly
    render(<ChannelGrowthChart result={weekly} />)

    expect(screen.getByText('Marketplace installs')).toBeInTheDocument()
    expect(screen.getByText('Open VSX downloads')).toBeInTheDocument()
    expect(weekly.buckets).toHaveLength(2)
  })
})

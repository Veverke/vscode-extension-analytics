import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { WeeklyBurstRow } from '../../src/metrics/timeSeries'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ComposedChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Line: ({ name }: { name?: string }) => <div>Line {name ?? ''}</div>,
  Bar: ({ name }: { name?: string }) => <div>Bar {name ?? ''}</div>,
  XAxis: () => <div>XAxis</div>,
  YAxis: ({ yAxisId }: { yAxisId?: string }) => <div>YAxis {yAxisId}</div>,
  Tooltip: () => <div>Tooltip</div>,
  Legend: () => <div>Legend</div>,
  CartesianGrid: () => <div>Grid</div>,
  ReferenceLine: () => <div>ReferenceLine</div>,
}))

import ContributionBurstChart, {
  BURST_EMPTY_MESSAGE,
  formatBurstTooltip,
} from '../../src/components/charts/ContributionBurstChart'

function row(overrides: Partial<WeeklyBurstRow> = {}): WeeklyBurstRow {
  return {
    weekKey: '2026-W02',
    label: 'Jan 5',
    installs: 10,
    stars: 2,
    commits: 4,
    contributions: 5,
    releases: 0,
    installsZ: 0.5,
    starsZ: -0.5,
    commitsZ: 1,
    contributionsZ: 1,
    ...overrides,
  }
}

describe('formatBurstTooltip', () => {
  it('pairs the z-score with the raw weekly value', () => {
    expect(
      formatBurstTooltip(1.25, 'Stars (z)', { dataKey: 'starsZ', payload: row({ stars: 12 }) })
    ).toEqual(['12 (z 1.3)', 'Stars (z)'])
  })

  it('prints releases without a z-score', () => {
    expect(
      formatBurstTooltip(2, 'Releases', { dataKey: 'releases', payload: row({ releases: 2 }) })
    ).toEqual(['2', 'Releases'])
  })

  it('falls back to the z-score when the raw value is missing', () => {
    expect(
      formatBurstTooltip(0.5, 'Commits (z)', { dataKey: 'commitsZ', payload: row({ commits: null }) })
    ).toEqual(['z 0.5', 'Commits (z)'])
    expect(formatBurstTooltip(0.5, 'Stars (z)')).toEqual(['z 0.5', 'Stars (z)'])
  })

  it('reports a non-numeric value as n/a', () => {
    expect(formatBurstTooltip(undefined, 'Stars (z)', { dataKey: 'starsZ' })).toEqual([
      'N/A',
      'Stars (z)',
    ])
    expect(formatBurstTooltip(1, undefined, { dataKey: 'starsZ' })).toEqual(['z 1.0', ''])
  })
})

describe('ContributionBurstChart', () => {
  it('asks for more history instead of drawing a single point', () => {
    render(<ContributionBurstChart rows={[row()]} />)

    expect(screen.getByRole('status')).toHaveTextContent(BURST_EMPTY_MESSAGE)
  })

  it('draws every channel the snapshot recorded', () => {
    render(<ContributionBurstChart rows={[row(), row({ weekKey: '2026-W03', releases: 2 })]} />)

    expect(screen.getByText('Line Installs (z)')).toBeInTheDocument()
    expect(screen.getByText('Line Stars (z)')).toBeInTheDocument()
    expect(screen.getByText('Line Commits (z)')).toBeInTheDocument()
    expect(screen.getByText('Line Contributions (z)')).toBeInTheDocument()
    expect(screen.getByText('Bar Releases')).toBeInTheDocument()
    // Releases get their own categorical axis.
    expect(screen.getByText('YAxis releases')).toBeInTheDocument()
    expect(screen.getByText(/z-scores over 2 weeks/)).toBeInTheDocument()
  })

  it('omits channels an older snapshot never recorded', () => {
    const legacy = row({ commits: null, commitsZ: null, contributions: null, contributionsZ: null })

    render(<ContributionBurstChart rows={[legacy, { ...legacy, weekKey: '2026-W03' }]} />)

    expect(screen.getByText('Line Installs (z)')).toBeInTheDocument()
    expect(screen.getByText('Line Stars (z)')).toBeInTheDocument()
    expect(screen.queryByText('Line Commits (z)')).not.toBeInTheDocument()
    expect(screen.queryByText('Bar Releases')).not.toBeInTheDocument()
    expect(screen.queryByText('YAxis releases')).not.toBeInTheDocument()
  })

  it('keeps a zero-variance burst on the chart instead of hiding it', () => {
    const flat = row({ installsZ: 0, starsZ: 0, commitsZ: 0, contributionsZ: 0 })

    render(<ContributionBurstChart rows={[flat, { ...flat, weekKey: '2026-W03' }]} />)

    expect(screen.getByText('Line Installs (z)')).toBeInTheDocument()
  })
})

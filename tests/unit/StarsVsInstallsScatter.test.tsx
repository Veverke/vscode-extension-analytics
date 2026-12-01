import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { buildScatterData, SCATTER_EMPTY_MESSAGE } from '../../src/components/charts/StarsVsInstallsScatter'
import { computeCorrelation } from '../../src/metrics/correlation'
import type { AlignedWeek } from '../../src/metrics/timeSeries'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  ScatterChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Scatter: ({ name }: { name?: string }) => <div>{name ?? 'Scatter'}</div>,
  ReferenceLine: () => <div>Regression line</div>,
  XAxis: () => <div>XAxis</div>,
  YAxis: () => <div>YAxis</div>,
  Tooltip: () => <div>Tooltip</div>,
  CartesianGrid: () => <div>Grid</div>,
}))

import StarsVsInstallsScatter from '../../src/components/charts/StarsVsInstallsScatter'

/** Six aligned weeks: `a` = star gain, `b` = install gain (the correlation minimum). */
const WEEKS: AlignedWeek[] = [
  { weekKey: '2026-W02', weekStartMs: Date.parse('2026-01-05T00:00:00.000Z'), a: 1, b: 10 },
  { weekKey: '2026-W03', weekStartMs: Date.parse('2026-01-12T00:00:00.000Z'), a: 2, b: 20 },
  { weekKey: '2026-W04', weekStartMs: Date.parse('2026-01-19T00:00:00.000Z'), a: 3, b: 30 },
  { weekKey: '2026-W05', weekStartMs: Date.parse('2026-01-26T00:00:00.000Z'), a: 4, b: 40 },
  { weekKey: '2026-W06', weekStartMs: Date.parse('2026-02-02T00:00:00.000Z'), a: 5, b: 50 },
  { weekKey: '2026-W07', weekStartMs: Date.parse('2026-02-09T00:00:00.000Z'), a: 6, b: 60 },
]

describe('buildScatterData', () => {
  it('maps the aligned pair onto the two axes', () => {
    expect(buildScatterData(WEEKS)[0]).toEqual({ weekKey: '2026-W02', stars: 1, installs: 10 })
  })

  it('returns nothing for no weeks', () => {
    expect(buildScatterData([])).toEqual([])
  })
})

describe('StarsVsInstallsScatter', () => {
  it('explains that there is nothing to plot', () => {
    render(
      <StarsVsInstallsScatter weeks={[]} correlation={computeCorrelation([], [])} />
    )

    expect(screen.getByRole('status')).toHaveTextContent(SCATTER_EMPTY_MESSAGE)
  })

  it('plots the weeks, the fit line, and the coefficient with its sample size', () => {
    const correlation = computeCorrelation(
      WEEKS.map((week) => week.a),
      WEEKS.map((week) => week.b)
    )

    render(<StarsVsInstallsScatter weeks={WEEKS} correlation={correlation} />)

    expect(screen.getByText('Weekly gains')).toBeInTheDocument()
    expect(screen.getByText('Regression line')).toBeInTheDocument()
    expect(screen.getByText(/r = 1.00 across n = 6 weekly buckets\./)).toBeInTheDocument()
  })

  it('shows why no coefficient exists instead of an empty footer', () => {
    const weeks = WEEKS.slice(0, 2)
    const correlation = computeCorrelation(
      weeks.map((week) => week.a),
      weeks.map((week) => week.b)
    )

    render(<StarsVsInstallsScatter weeks={weeks} correlation={correlation} />)

    expect(screen.getByText(/at least 6 paired weekly buckets/)).toBeInTheDocument()
  })

  it('omits the fit line when every week gained the same number of stars', () => {
    const flatStars = WEEKS.map((week) => ({ ...week, a: 5 }))
    const correlation = computeCorrelation(
      flatStars.map((week) => week.a),
      flatStars.map((week) => week.b)
    )

    render(<StarsVsInstallsScatter weeks={flatStars} correlation={correlation} />)

    expect(screen.queryByText('Regression line')).not.toBeInTheDocument()
    expect(screen.getByText('Weekly gains')).toBeInTheDocument()
  })
})

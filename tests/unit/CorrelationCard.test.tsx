import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import CorrelationCard, { CORRELATION_CAVEAT, formatPValue } from '../../src/components/cards/CorrelationCard'
import {
  computeCorrelation,
  computeLagCorrelation,
  CORRELATION_THRESHOLDS,
} from '../../src/metrics/correlation'

/** Twelve weekly buckets: enough for a coefficient, the p-value, and the lag sweep. */
const BUCKETS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const INSTALLS = BUCKETS.map((value) => value * 10)

function renderCard(x: number[] = BUCKETS, y: number[] = INSTALLS) {
  const correlation = computeCorrelation(x, y)
  const lag = computeLagCorrelation({
    installs: y,
    stars: x,
    minBuckets: CORRELATION_THRESHOLDS.minLagBuckets,
  })
  return render(<CorrelationCard correlation={correlation} lag={lag} />)
}

describe('formatPValue', () => {
  it('collapses very small values and keeps three decimals otherwise', () => {
    expect(formatPValue(0.0000001)).toBe('p < 0.001')
    expect(formatPValue(0.0316)).toBe('p = 0.032')
  })
})

describe('CorrelationCard', () => {
  it('always shows the coefficient, its strength, and the sample size', () => {
    renderCard()

    expect(screen.getByText('r = 1.00')).toBeInTheDocument()
    expect(screen.getByText('Strong relationship')).toBeInTheDocument()
    expect(
      screen.getByText('Sample: 12 weekly buckets with both star and install data.')
    ).toBeInTheDocument()
    expect(screen.getByText(CORRELATION_CAVEAT)).toBeInTheDocument()
  })

  it('adds the p-value approximation only once there are 12 buckets', () => {
    const small = render(
      <CorrelationCard
        correlation={computeCorrelation(BUCKETS.slice(0, 6), INSTALLS.slice(0, 6))}
        lag={computeLagCorrelation({ installs: INSTALLS.slice(0, 6), stars: BUCKETS.slice(0, 6) })}
      />
    )
    expect(screen.queryByText(/Approximate two-tailed/)).not.toBeInTheDocument()
    small.unmount()

    renderCard()
    expect(screen.getByText(/Approximate two-tailed p/)).toBeInTheDocument()
  })

  it('explains a missing coefficient without pretending it is zero', () => {
    renderCard([1, 1, 1, 1, 1, 1], [1, 2, 3, 4, 5, 6])

    expect(screen.getByText('r = n/a')).toBeInTheDocument()
    expect(screen.getByText('Not enough evidence')).toBeInTheDocument()
    expect(screen.getByText(/never changed/)).toBeInTheDocument()
    expect(screen.getByText(CORRELATION_CAVEAT)).toBeInTheDocument()
  })

  it('lists every explored lag and highlights the strongest', () => {
    renderCard()

    const table = screen.getByRole('table', { name: 'Correlation by star-lead lag' })
    expect(table).toBeInTheDocument()
    expect(screen.getByText('Same week')).toBeInTheDocument()
    expect(screen.getByText(/Strongest at a 0-week lead/)).toBeInTheDocument()

    const rows = table.querySelectorAll('tbody tr')
    expect(rows).toHaveLength(CORRELATION_THRESHOLDS.maxLagWeeks + 1)
    expect(rows[0]).toHaveAttribute('data-best', 'true')
  })

  it('refuses to name a lag with too few paired buckets', () => {
    const correlation = computeCorrelation(BUCKETS.slice(0, 6), INSTALLS.slice(0, 6))

    render(
      <CorrelationCard
        correlation={correlation}
        lag={computeLagCorrelation({ installs: INSTALLS.slice(0, 6), stars: BUCKETS.slice(0, 6) })}
      />
    )

    expect(screen.getByText(/Lag analysis needs at least 8 paired weekly buckets/)).toBeInTheDocument()
    expect(
      screen.queryByRole('table', { name: 'Correlation by star-lead lag' })
    ).not.toBeInTheDocument()
  })
})

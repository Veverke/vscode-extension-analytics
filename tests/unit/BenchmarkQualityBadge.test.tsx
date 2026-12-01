import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import BenchmarkQualityBadge from '../../src/components/cards/BenchmarkQualityBadge'
import type { BenchmarkQuality } from '../../src/metrics/benchmarks'

function quality(overrides: Partial<BenchmarkQuality> = {}): BenchmarkQuality {
  return {
    status: 'ready',
    snapshotCount: 4,
    spanDays: 28,
    peerCount: 6,
    population: 5942,
    lowCoverage: false,
    label: '4 weekly snapshots · 28-day window',
    description: '6 peers shown out of 5,942 in the category.',
    ...overrides,
  }
}

describe('BenchmarkQualityBadge', () => {
  it('renders the quality label as a status', () => {
    render(<BenchmarkQualityBadge quality={quality()} />)
    expect(screen.getByRole('status')).toHaveTextContent(
      '4 weekly snapshots · 28-day window'
    )
    expect(screen.queryByText('Limited peer coverage')).not.toBeInTheDocument()
  })

  it('calls out limited peer coverage', () => {
    render(
      <BenchmarkQualityBadge
        quality={quality({ status: 'single', lowCoverage: true })}
      />
    )
    expect(screen.getByText('Limited peer coverage')).toBeInTheDocument()
  })
})

import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReleaseFrequencyChart, {
  RELEASE_FREQUENCY_EMPTY_MESSAGE,
  RELEASE_FREQUENCY_INSUFFICIENT_MESSAGE,
  buildReleaseFrequencyData,
} from '../../src/components/charts/ReleaseFrequencyChart'
import { computeReleaseFrequency } from '../../src/metrics/releaseFrequency'
import type { ReleaseEntry } from '../../src/types/schema'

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

const AS_OF = Date.parse('2026-06-30T12:00:00.000Z')

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-04-10T10:00:00.000Z', installsAtRelease: 100 },
  { version: '1.1.0', publishedAt: '2026-06-05T10:00:00.000Z', installsAtRelease: 200 },
  { version: '1.2.0', publishedAt: '2026-06-20T10:00:00.000Z', installsAtRelease: 300 },
]

describe('buildReleaseFrequencyData', () => {
  it('adds human month labels and keeps empty months', () => {
    const frequency = computeReleaseFrequency({ releases, range: 'all', asOfMs: AS_OF })
    const data = buildReleaseFrequencyData(frequency)

    expect(data.map((datum) => datum.yearMonth)).toEqual(['2026-04', '2026-05', '2026-06'])
    expect(data.map((datum) => datum.label)).toEqual(['Apr 2026', 'May 2026', 'Jun 2026'])
    expect(data.map((datum) => datum.count)).toEqual([1, 0, 2])
    expect(data[0].rollingAvgInterval).toBeNull()
    expect(data[2].rollingAvgInterval).toBeCloseTo(35.5, 5)
  })
})

describe('ReleaseFrequencyChart', () => {
  it('shows an explicit status when no window can be built', () => {
    const frequency = computeReleaseFrequency({
      releases,
      range: 'all',
      asOfMs: Number.NaN,
    })
    render(<ReleaseFrequencyChart frequency={frequency} />)
    expect(screen.getByRole('status')).toHaveTextContent(RELEASE_FREQUENCY_EMPTY_MESSAGE)
  })

  it('shows the empty status when the range holds no releases', () => {
    const frequency = computeReleaseFrequency({
      releases: [],
      range: '30d',
      asOfMs: AS_OF,
    })
    render(<ReleaseFrequencyChart frequency={frequency} />)
    expect(screen.getByRole('status')).toHaveTextContent(RELEASE_FREQUENCY_EMPTY_MESSAGE)
  })

  it('renders the monthly bars with the interval summary', () => {
    const { container } = render(
      <ReleaseFrequencyChart
        frequency={computeReleaseFrequency({ releases, range: 'all', asOfMs: AS_OF })}
      />
    )

    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(screen.getByText(/Bars: releases published each month/)).toBeInTheDocument()
    expect(screen.getByText(/Mean interval in this range:/)).toBeInTheDocument()
    expect(screen.getByText('35.5 days')).toBeInTheDocument()
    expect(
      screen.queryByText(RELEASE_FREQUENCY_INSUFFICIENT_MESSAGE)
    ).not.toBeInTheDocument()
  })

  it('explains when fewer than two releases make intervals unmeasurable', () => {
    render(
      <ReleaseFrequencyChart
        frequency={computeReleaseFrequency({
          releases: [releases[0]],
          range: 'all',
          asOfMs: AS_OF,
        })}
      />
    )

    expect(screen.getByText(RELEASE_FREQUENCY_INSUFFICIENT_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText(/Mean interval in this range:/)).not.toBeInTheDocument()
  })
})

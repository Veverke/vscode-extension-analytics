import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReleaseRankingChart, {
  RELEASE_RANKING_EMPTY_MESSAGE,
  buildReleaseRankingData,
  formatRankingGain,
} from '../../src/components/charts/ReleaseRankingChart'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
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

const AS_OF = Date.parse('2026-02-01T00:00:00.000Z')

const releases: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2026-01-01T00:00:00.000Z', installsAtRelease: 100 },
  { version: '1.1.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 300 },
  { version: '1.2.0', publishedAt: '2026-01-21T00:00:00.000Z', installsAtRelease: 700 },
  { version: '1.3.0', publishedAt: '2026-01-26T00:00:00.000Z', installsAtRelease: 800 },
]

function impacts(currentInstalls = 900) {
  return computeReleaseImpact(releases, currentInstalls, null, AS_OF)
}

describe('buildReleaseRankingData', () => {
  it('ranks by installs gained and marks the top three', () => {
    const data = buildReleaseRankingData(impacts())

    expect(data.map((datum) => datum.version)).toEqual([
      '1.1.0',
      '1.0.0',
      '1.2.0',
      '1.3.0',
    ])
    expect(data.map((datum) => datum.rank)).toEqual([1, 2, 3, 4])
    expect(data.map((datum) => datum.isTop)).toEqual([true, true, true, false])
  })

  it('breaks ties by publish date', () => {
    const data = buildReleaseRankingData([
      {
        version: 'b',
        publishedAt: '2026-01-02T00:00:00.000Z',
        installsAtRelease: 0,
        installsAtWindowEnd: 0,
        installsGained: 10,
        daysElapsed: 1,
        installsPerDay: 10,
        downloadsAtRelease: null,
        downloadsAtWindowEnd: null,
        downloadsGained: null,
        downloadsPerDay: null,
      },
      {
        version: 'a',
        publishedAt: '2026-01-01T00:00:00.000Z',
        installsAtRelease: 0,
        installsAtWindowEnd: 0,
        installsGained: 10,
        daysElapsed: 1,
        installsPerDay: 10,
        downloadsAtRelease: null,
        downloadsAtWindowEnd: null,
        downloadsGained: null,
        downloadsPerDay: null,
      },
    ])

    expect(data.map((datum) => datum.version)).toEqual(['a', 'b'])
  })
})

describe('ReleaseRankingChart', () => {
  it('shows an explicit status when there are no impacts', () => {
    render(<ReleaseRankingChart impacts={[]} />)
    expect(screen.getByRole('status')).toHaveTextContent(RELEASE_RANKING_EMPTY_MESSAGE)
  })

  it('renders the top-3 podium and the bar chart', () => {
    const { container } = render(<ReleaseRankingChart impacts={impacts()} />)

    const podium = screen.getByRole('list', { name: 'Top releases' })
    expect(podium.children).toHaveLength(3)
    expect(podium.children[0]).toHaveTextContent('1.1.0')
    expect(podium.children[0]).toHaveAttribute('data-rank', '1')
    expect(screen.getByText(/The top 3 releases are highlighted/)).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeInTheDocument()
  })

  it('renders a single-item podium with singular copy', () => {
    render(<ReleaseRankingChart impacts={impacts().slice(0, 1)} />)

    const podium = screen.getByRole('list', { name: 'Top releases' })
    expect(podium.children).toHaveLength(1)
    expect(screen.getByText(/The top 1 release is highlighted/)).toBeInTheDocument()
  })

  it('keeps the sign of a negative gain', () => {
    expect(formatRankingGain(1234)).toBe('+1,234')
    expect(formatRankingGain(-5)).toBe('-5')
    expect(formatRankingGain(0)).toBe('+0')
  })
})

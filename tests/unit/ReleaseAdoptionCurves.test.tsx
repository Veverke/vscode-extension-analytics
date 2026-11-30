import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReleaseAdoptionCurves, {
  RELEASE_ADOPTION_EMPTY_MESSAGE,
  buildReleaseAdoptionChartData,
  describeOmittedRelease,
} from '../../src/components/charts/ReleaseAdoptionCurves'
import { computeReleaseAdoptionCurves } from '../../src/metrics/releaseAdoption'
import type { ReleaseEntry } from '../../src/types/schema'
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

const data = makeSeries({
  count: 61,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

const releases: ReleaseEntry[] = [
  { version: '0.9.0', publishedAt: '2025-12-20T00:00:00.000Z', installsAtRelease: 90 },
  { version: '1.0.0', publishedAt: '2026-01-11T00:00:00.000Z', installsAtRelease: 200 },
  { version: '1.1.0', publishedAt: '2026-01-20T00:00:00.000Z', installsAtRelease: 290 },
  { version: '2.0.0', publishedAt: '2026-03-02T00:00:00.000Z', installsAtRelease: 700 },
]

function result() {
  return computeReleaseAdoptionCurves({ releases, data })
}

describe('buildReleaseAdoptionChartData', () => {
  it('pivots curves into day rows and stops each line where its data ends', () => {
    const rows = buildReleaseAdoptionChartData(result())

    expect(rows).toHaveLength(42)
    expect(rows[0]).toMatchObject({ day: 0, '1.0.0': 0, '1.1.0': 0 })
    expect(rows[5]).toMatchObject({ day: 5, '1.0.0': 50, '1.1.0': 50 })
    expect(rows[10]['1.0.0']).toBeNull()
    expect(rows[10]['1.1.0']).toBe(100)
  })

  it('returns no rows without curves', () => {
    expect(buildReleaseAdoptionChartData({ curves: [] })).toEqual([])
  })
})

describe('describeOmittedRelease', () => {
  it('explains every omission reason', () => {
    expect(
      describeOmittedRelease({
        version: '2.0.0',
        publishedAt: '2026-03-02T00:00:00.000Z',
        reason: 'insufficient-follow-up',
        followUpDays: 1,
      })
    ).toBe('2.0.0 needs at least 3 days of follow-up data (1 available)')

    expect(
      describeOmittedRelease({
        version: '0.1.0',
        publishedAt: '2025-01-01T00:00:00.000Z',
        reason: 'no-baseline',
        followUpDays: 0,
      })
    ).toBe('0.1.0 has no install baseline at its publish date')

    expect(
      describeOmittedRelease({
        version: '3.0.0',
        publishedAt: '2026-06-01T00:00:00.000Z',
        reason: 'no-data',
        followUpDays: 0,
      })
    ).toBe('3.0.0 has no collected installs covering its publish date')
  })
})

describe('ReleaseAdoptionCurves', () => {
  it('renders the curves, the explanation, and the omitted releases', () => {
    const { container } = render(<ReleaseAdoptionCurves result={result()} />)

    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(screen.getByText(/cut off at the next release or at 90 days/)).toBeInTheDocument()

    const omitted = screen.getByRole('list', {
      name: 'Releases without adoption curves',
    })
    expect(omitted.children).toHaveLength(2)
    expect(omitted).toHaveTextContent('2.0.0 needs at least 3 days of follow-up data')
    expect(omitted).toHaveTextContent('0.9.0 has no collected installs covering its publish date')
  })

  it('shows the empty state with reasons instead of a blank chart', () => {
    const empty = computeReleaseAdoptionCurves({
      releases: [
        {
          version: '9.9.9',
          publishedAt: '2026-06-01T00:00:00.000Z',
          installsAtRelease: 100,
        },
      ],
      data,
    })
    render(<ReleaseAdoptionCurves result={empty} />)

    expect(screen.getByRole('status')).toHaveTextContent(RELEASE_ADOPTION_EMPTY_MESSAGE)
    expect(
      screen.getByRole('list', { name: 'Releases without adoption curves' })
    ).toHaveTextContent('9.9.9')
  })

  it('renders without an omission list when every release has a curve', () => {
    const complete = computeReleaseAdoptionCurves({
      releases: [releases[1]],
      data,
    })
    render(<ReleaseAdoptionCurves result={complete} />)

    expect(
      screen.queryByRole('list', { name: 'Releases without adoption curves' })
    ).not.toBeInTheDocument()
  })
})

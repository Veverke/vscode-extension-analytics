import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import PeriodHighlightsCard, {
  formatHighlightDay,
  formatHighlightTimestamp,
  formatHighlightWeek,
} from '../../src/components/cards/PeriodHighlightsCard'
import type {
  DayHighlight,
  PeriodHighlightsResult,
  ReleasePeriodHighlights,
  WeekHighlight,
} from '../../src/metrics/periodHighlights'

function day(overrides: Partial<DayHighlight> = {}): DayHighlight {
  return {
    date: '2026-02-05',
    dayOfWeek: 4,
    installs: 100,
    downloads: 20,
    total: 120,
    ...overrides,
  }
}

function week(overrides: Partial<WeekHighlight> = {}): WeekHighlight {
  return {
    key: '2026-W06',
    startDate: '2026-02-02',
    endDate: '2026-02-08',
    installs: 500,
    downloads: 50,
    total: 550,
    ...overrides,
  }
}

function releaseRow(
  overrides: Partial<ReleasePeriodHighlights> = {}
): ReleasePeriodHighlights {
  return {
    version: '2.0.0',
    publishedAt: '2026-02-01T10:00:00.000Z',
    startDate: '2026-02-01',
    endDate: '2026-02-08',
    daysCovered: 8,
    bestDay: day(),
    bestWeek: week(),
    worstWeek: week({ key: '2026-W03', startDate: '2026-01-12', endDate: '2026-01-18', installs: 10, downloads: 2, total: 12 }),
    ...overrides,
  }
}

function result(
  overrides: Partial<PeriodHighlightsResult> = {}
): PeriodHighlightsResult {
  return {
    bestDay: day(),
    bestWeek: week(),
    worstWeek: week({ key: '2026-W03', startDate: '2026-01-12', endDate: '2026-01-18', installs: 10, downloads: 2, total: 12 }),
    completeWeeks: 8,
    hasDownloads: true,
    perRelease: [
      releaseRow(),
      releaseRow({
        version: '1.9.0',
        publishedAt: '2026-01-20T10:00:00.000Z',
        startDate: '2026-01-20',
        endDate: '2026-01-31',
        daysCovered: 12,
        bestDay: null,
        bestWeek: null,
        worstWeek: null,
      }),
    ],
    ...overrides,
  }
}

describe('PeriodHighlightsCard', () => {
  it('shows the empty state without a fully observed day', () => {
    render(
      <PeriodHighlightsCard
        result={result({ bestDay: null, bestWeek: null, worstWeek: null, completeWeeks: 0 })}
      />
    )

    expect(
      screen.getByText('Not enough history for best and worst periods')
    ).toBeInTheDocument()
  })

  it('renders the three tiles and the per-release table', () => {
    render(<PeriodHighlightsCard result={result()} className="custom" />)

    const tiles = screen.getByRole('list', {
      name: 'Best and worst periods across all collections',
    })
    expect(tiles.children).toHaveLength(3)
    expect(tiles).toHaveTextContent('Best day')
    expect(tiles).toHaveTextContent('Best week')
    expect(tiles).toHaveTextContent('Worst week')

    expect(tiles).toHaveTextContent('+120')
    expect(tiles).toHaveTextContent('+550')
    expect(tiles).toHaveTextContent('+12')
    expect(tiles).toHaveTextContent('Feb 5, 2026 (Thu)')
    expect(tiles).toHaveTextContent('Feb 2, 2026 – Feb 8, 2026')

    expect(
      screen.getByText(/8 complete ISO weeks of\s+collected history/)
    ).toBeInTheDocument()

    const table = screen.getByRole('table', {
      name: 'Best and worst periods per release',
    })
    expect(table).toBeInTheDocument()
    expect(screen.getByText('2.0.0')).toBeInTheDocument()
    expect(screen.getByText('1.9.0')).toBeInTheDocument()
    expect(screen.getByText('Feb 1, 2026')).toBeInTheDocument()

    // The second release has no full day and no complete week inside its window.
    expect(screen.getAllByText('—')).toHaveLength(3)
    expect(
      document.querySelectorAll(
        '[data-tooltip="No complete ISO week lies fully inside this release window"]'
      )
    ).toHaveLength(2)
    expect(
      document.querySelectorAll(
        '[data-tooltip="No fully observed UTC day inside this release window"]'
      )
    ).toHaveLength(1)
  })

  it('omits Open VSX from the breakdown when the channel is absent', () => {
    const withoutDownloads = result({
      hasDownloads: false,
      bestDay: day({ downloads: null, total: 100 }),
      bestWeek: week({ downloads: null, total: 500 }),
      worstWeek: week({ downloads: null, total: 10 }),
    })

    render(<PeriodHighlightsCard result={withoutDownloads} />)

    const tiles = screen.getByRole('list', {
      name: 'Best and worst periods across all collections',
    })
    expect(tiles).toHaveTextContent('100 Marketplace installs · total 100')
    expect(tiles).not.toHaveTextContent('Open VSX downloads')
  })

  it('shows a placeholder week and an Open VSX gap when nothing covers them', () => {
    render(
      <PeriodHighlightsCard
        result={result({
          bestDay: day({ downloads: null, total: 100 }),
          bestWeek: null,
          worstWeek: null,
          completeWeeks: 1,
          hasDownloads: true,
        })}
      />
    )

    const tiles = screen.getByRole('list', {
      name: 'Best and worst periods across all collections',
    })
    expect(tiles).toHaveTextContent('No complete ISO week yet')
    expect(tiles).toHaveTextContent('no Open VSX download data')
    expect(
      screen.getByText(/1 complete ISO week of\s+collected history/)
    ).toBeInTheDocument()
  })

  it('notes when there is no release history to break down', () => {
    render(<PeriodHighlightsCard result={result({ perRelease: [] })} />)

    expect(
      screen.getByText('No releases recorded yet, so there is no per-release breakdown.')
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('table', { name: 'Best and worst periods per release' })
    ).not.toBeInTheDocument()
  })

  it('labels every highlight with its documented measure', () => {
    render(<PeriodHighlightsCard result={result()} />)

    const tiles = screen.getByRole('list', {
      name: 'Best and worst periods across all collections',
    })
    const tooltips = Array.from(tiles.querySelectorAll('[data-tooltip]')).map(
      (element) => element.getAttribute('data-tooltip') ?? ''
    )

    expect(tooltips.some((text) => text.startsWith('Best day —'))).toBe(true)
    expect(tooltips.some((text) => text.startsWith('Best week —'))).toBe(true)
    expect(tooltips.some((text) => text.startsWith('Worst week —'))).toBe(true)
  })

  it('formats days, weeks and timestamps defensively', () => {
    expect(formatHighlightDay('2026-02-05')).toBe('Feb 5, 2026')
    expect(formatHighlightDay('not-a-date')).toBe('not-a-date')

    expect(
      formatHighlightWeek({ startDate: '2026-02-02', endDate: '2026-02-08' })
    ).toBe('Feb 2, 2026 – Feb 8, 2026')

    expect(formatHighlightTimestamp('2026-02-01T10:00:00.000Z')).toBe(
      'Feb 1, 2026'
    )
    expect(formatHighlightTimestamp('not-a-timestamp')).toBe('not-a-timestamp')
  })
})

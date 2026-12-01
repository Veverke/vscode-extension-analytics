import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import MonthlyTableCard from '../../src/components/cards/MonthlyTableCard'
import type { DataPoint, MonthlyRollup, ReleaseEntry } from '../../src/types/schema'

const mockRollups: MonthlyRollup[] = [
  { yearMonth: '2025-01', installsEndOfMonth: 1000, installsGained: 200, avgRating: 4.5, ratingCountEndOfMonth: 50, openVsxDownloadsEndOfMonth: 100, dataPointsInMonth: 10, starsEndOfMonth: 50, forksEndOfMonth: 10, contributionsEndOfMonth: 5 },
  { yearMonth: '2025-02', installsEndOfMonth: 1500, installsGained: 500, avgRating: 4.2, ratingCountEndOfMonth: 60, openVsxDownloadsEndOfMonth: 150, dataPointsInMonth: 12, starsEndOfMonth: 60, forksEndOfMonth: 12, contributionsEndOfMonth: 8 },
  { yearMonth: '2025-03', installsEndOfMonth: 2000, installsGained: 0, avgRating: 0, ratingCountEndOfMonth: 0, openVsxDownloadsEndOfMonth: 200, dataPointsInMonth: 15, starsEndOfMonth: 70, forksEndOfMonth: 15, contributionsEndOfMonth: 10 },
]

function makePoint(ts: string, installs: number): DataPoint {
  return {
    ts,
    marketplace: {
      installs,
      updates: 0,
      averageRating: undefined,
      ratingCount: 0,
      trendingWeekly: 0,
      trendingMonthly: 0,
    },
    openVsx: null,
    github: null,
  }
}

// Jan 2025: Jan 5 = Sunday, Jan 6 = Monday, Jan 7 = Tuesday
// Daily installs: Sun Jan 5 = 10, Mon Jan 6 = 40, Tue Jan 7 = 10 (total 60)
const dataFixture: DataPoint[] = [
  makePoint('2025-01-05T00:00:00.000Z', 1000),
  makePoint('2025-01-06T00:00:00.000Z', 1010),
  makePoint('2025-01-07T00:00:00.000Z', 1050),
  makePoint('2025-01-08T00:00:00.000Z', 1060),
]

// Jan 2025: two releases, Feb 2025: none, Mar 2025: one.
const releasesFixture: ReleaseEntry[] = [
  { version: '1.0.0', publishedAt: '2025-01-04T10:00:00.000Z', installsAtRelease: 900 },
  { version: '1.1.0', publishedAt: '2025-01-20T10:00:00.000Z', installsAtRelease: 950 },
  { version: '1.2.0', publishedAt: '2025-03-02T10:00:00.000Z', installsAtRelease: 1900 },
]

describe('MonthlyTableCard', () => {
  it('renders table with rollup data', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('Jan 2025')).toBeInTheDocument()
    expect(screen.getByText('Feb 2025')).toBeInTheDocument()
    expect(screen.getByText('Mar 2025')).toBeInTheDocument()
  })

  it('renders formatted numbers', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('1,000')).toBeInTheDocument()
    expect(screen.getByText('1,500')).toBeInTheDocument()
    expect(screen.getByText('2,000')).toBeInTheDocument()
  })

  it('shows empty state when no rollups', () => {
    render(<MonthlyTableCard rollups={[]} />)
    expect(screen.getByText('No monthly data available yet')).toBeInTheDocument()
  })

  it('shows FormulaTooltip when installsGained is 0', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('+0')).toBeInTheDocument()
  })

  it('shows FormulaTooltip when avgRating is 0', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('0.00')).toBeInTheDocument()
  })

  it('shows non-zero installs gained with + prefix', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('+200')).toBeInTheDocument()
    expect(screen.getByText('+500')).toBeInTheDocument()
  })

  it('shows non-zero avgRating with 2 decimal places', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('4.50')).toBeInTheDocument()
    expect(screen.getByText('4.20')).toBeInTheDocument()
  })

  it('sorts by yearMonth descending by default', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const rows = screen.getAllByRole('row')
    // First data row should be Mar 2025 (most recent)
    expect(rows[1]).toHaveTextContent('Mar 2025')
  })

  it('toggles sort direction when clicking same column header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const monthHeader = screen.getByText('Month')
    fireEvent.click(monthHeader)
    // Should now be ascending
    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Jan 2025')
  })

  it('sorts by installsEndOfMonth when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const installsHeader = screen.getByText('Installs (EOM)')
    fireEvent.click(installsHeader)
    const rows = screen.getAllByRole('row')
    // Descending by default: highest first
    expect(rows[1]).toHaveTextContent('2,000')
  })

  it('sorts by installsGained when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const gainedHeader = screen.getByText('Gained')
    fireEvent.click(gainedHeader)
    const rows = screen.getAllByRole('row')
    // Descending by default: highest first
    expect(rows[1]).toHaveTextContent('+500')
  })

  it('sorts by avgRating when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const ratingHeader = screen.getByText('Avg Rating')
    fireEvent.click(ratingHeader)
    const rows = screen.getAllByRole('row')
    // Descending by default: highest first
    expect(rows[1]).toHaveTextContent('4.50')
  })

  it('sorts by dataPointsInMonth when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const dpHeader = screen.getByText('Data Points')
    fireEvent.click(dpHeader)
    const rows = screen.getAllByRole('row')
    // Descending by default: highest first
    expect(rows[1]).toHaveTextContent('15')
  })

  it('sorts by starsEndOfMonth when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const starsHeader = screen.getByText('Stars')
    fireEvent.click(starsHeader)
    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('70')
  })

  it('sorts by forksEndOfMonth when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const forksHeader = screen.getByText('Forks')
    fireEvent.click(forksHeader)
    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('15')
  })

  it('sorts by contributionsEndOfMonth when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const contribHeader = screen.getByText('Contributions')
    fireEvent.click(contribHeader)
    const rows = screen.getAllByRole('row')
    expect(rows[1]).toHaveTextContent('10')
  })

  it('counts the releases published in each month', () => {
    render(<MonthlyTableCard rollups={mockRollups} releases={releasesFixture} />)

    const jan = screen.getByText('Jan 2025').closest('tr')!
    expect(jan.querySelector('[data-tooltip="2 releases: 1.0.0, 1.1.0"]')).toHaveTextContent('2')

    const feb = screen.getByText('Feb 2025').closest('tr')!
    expect(feb.querySelector('[data-tooltip="No releases published in this month"]')).toHaveTextContent('0')

    const mar = screen.getByText('Mar 2025').closest('tr')!
    expect(mar.querySelector('[data-tooltip="1 release: 1.2.0"]')).toHaveTextContent('1')
  })

  it('sorts by number of releases when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} releases={releasesFixture} />)
    fireEvent.click(screen.getByText('Releases'))
    const rows = screen.getAllByRole('row')
    // Descending by default: Jan 2025 has the most releases (2), Feb 2025 none.
    expect(rows[1]).toHaveTextContent('Jan 2025')
    expect(rows[2]).toHaveTextContent('Mar 2025')
    expect(rows[3]).toHaveTextContent('Feb 2025')
  })

  it('renders an em dash for the Releases column when release history is unavailable', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const table = screen.getByRole('table')
    expect(table.querySelectorAll('[data-tooltip="No release data for this extension"]')).toHaveLength(3)
  })

  it('renders all column headers', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    expect(screen.getByText('Month')).toBeInTheDocument()
    expect(screen.getByText('Installs (EOM)')).toBeInTheDocument()
    expect(screen.getByText('Gained')).toBeInTheDocument()
    expect(screen.getByText('Releases')).toBeInTheDocument()
    expect(screen.getByText('Avg Rating')).toBeInTheDocument()
    expect(screen.getByText('Data Points')).toBeInTheDocument()
    expect(screen.getByText('Stars')).toBeInTheDocument()
    expect(screen.getByText('Forks')).toBeInTheDocument()
    expect(screen.getByText('Contributions')).toBeInTheDocument()
    expect(screen.getByText('Top Install Days')).toBeInTheDocument()
    expect(screen.getByText('Weekday Distribution')).toBeInTheDocument()
  })

  it('lists the top 3 install days with day of week and count, highest first', () => {
    render(<MonthlyTableCard rollups={mockRollups} data={dataFixture} />)
    const row = screen.getByText('Jan 2025').closest('tr')!
    const list = within(row).getByRole('list', { name: 'Top install days' })
    const items = within(list).getAllByRole('listitem')

    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Jan 6')
    expect(items[0]).toHaveTextContent('(Mon)')
    expect(items[0]).toHaveTextContent('+40')
    expect(items[1]).toHaveTextContent('Jan 5')
    expect(items[1]).toHaveTextContent('(Sun)')
    expect(items[1]).toHaveTextContent('+10')
    expect(items[2]).toHaveTextContent('Jan 7')
    expect(items[2]).toHaveTextContent('(Tue)')
  })

  it('renders the weekday distribution with shares and highlights the busiest weekday', () => {
    render(<MonthlyTableCard rollups={mockRollups} data={dataFixture} />)
    const row = screen.getByText('Jan 2025').closest('tr')!
    const distribution = within(row).getByLabelText('Installs by day of week')

    const labels = within(distribution)
      .getAllByText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/)
      .map((el) => el.textContent)
    expect(labels).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])

    const monday = distribution.querySelector(
      '[data-tooltip^="Monday: 40 installs"]'
    ) as HTMLElement
    expect(monday).toHaveClass('monthly-table__weekday--peak')
    expect(monday).toHaveTextContent('67%')
    // Sunday and Tuesday each account for 17% of the month
    expect(within(distribution).getAllByText('17%')).toHaveLength(2)

    const bar = monday.querySelector('.monthly-table__weekday-bar > span')
    expect(bar).toHaveStyle({ width: '100%' })
  })

  it('renders em dashes when no time-series data is provided', () => {
    render(<MonthlyTableCard rollups={mockRollups} />)
    const table = screen.getByRole('table')
    // 3 months × (top day, weekday distribution, releases)
    expect(within(table).getAllByText('—')).toHaveLength(9)
    expect(screen.queryByText(/Daily installs are derived/)).toBeNull()
  })

  it('renders em dashes for months without daily data and explains the derivation', () => {
    render(<MonthlyTableCard rollups={mockRollups} data={dataFixture} />)
    const table = screen.getByRole('table')
    // Feb 2025 and Mar 2025 have no daily points in the fixture (2 cols each),
    // plus the Releases column for all three months
    expect(within(table).getAllByText('—')).toHaveLength(7)
    expect(screen.getByText(/Daily installs are derived/)).toBeInTheDocument()
  })

  it('sorts by top install day when clicking that header', () => {
    render(<MonthlyTableCard rollups={mockRollups} data={dataFixture} />)
    fireEvent.click(screen.getByText('Top Install Days'))
    const rows = screen.getAllByRole('row')
    // Jan has the only daily data (top day +40); desc puts it first
    expect(rows[1]).toHaveTextContent('Jan 2025')
  })
})
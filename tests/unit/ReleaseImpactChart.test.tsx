import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReleaseImpactChart, {
  DAILY_AVG_COLOR,
  EMPTY_DATA_MESSAGE,
  INSTALLS_GAINED_COLOR,
  ReleaseImpactTooltip,
  buildReleaseImpactChartData,
  formatReleaseDate,
} from '../../src/components/charts/ReleaseImpactChart'
import { computeReleaseImpact } from '../../src/metrics/releaseCorrelation'
import type { ReleaseImpact } from '../../src/metrics/releaseCorrelation'
import type { ReleaseEntry } from '../../src/types/schema'
import releasesFixture from '../../fixtures/data/Veverke.chatwizard.releases.json'

vi.mock('recharts', () => {
  const MockContainer = ({ children }: { children?: React.ReactNode }) => (
    <div>{children}</div>
  )
  const MockBar = ({ name }: { name?: string }) => <div>{name ?? 'Bar'}</div>
  const MockLine = ({ name }: { name?: string }) => <div>{name ?? 'Line'}</div>
  return {
    ResponsiveContainer: MockContainer,
    ComposedChart: MockContainer,
    CartesianGrid: () => null,
    XAxis: () => <div>XAxis</div>,
    YAxis: ({ orientation }: { orientation?: string }) => (
      <div>YAxis {orientation ?? 'left'}</div>
    ),
    Tooltip: () => <div>Tooltip</div>,
    Legend: () => <div>Legend</div>,
    ReferenceLine: ({
      y,
      label,
    }: {
      y?: number
      label?:
        | { value?: string }
        | ((props: { viewBox?: { x?: number; y?: number; width?: number; height?: number } }) => React.ReactNode)
    }) => (
      <div>
        <svg>
          {typeof label === 'function'
            ? label({ viewBox: { x: 0, y: 0, width: 300, height: 0 } })
            : label?.value ??
              (y !== undefined ? `ReferenceLine y=${y}` : 'ReferenceLine')}
        </svg>
      </div>
    ),
    Bar: MockBar,
    Line: MockLine,
    default: {},
  }
})

const CURRENT_INSTALLS = 1380
const CURRENT_DOWNLOADS = 400

function getImpacts(): ReleaseImpact[] {
  return computeReleaseImpact(
    releasesFixture as ReleaseEntry[],
    CURRENT_INSTALLS,
    CURRENT_DOWNLOADS
  )
}

/** Minimal `ReleaseImpact` factory for edge-case rows. */
function makeImpact(overrides: Partial<ReleaseImpact>): ReleaseImpact {
  return {
    version: '1.0.0',
    publishedAt: '2026-05-18T08:00:00.000Z',
    installsAtRelease: 0,
    installsAtWindowEnd: 0,
    installsGained: 0,
    daysElapsed: 1,
    installsPerDay: 0,
    downloadsAtRelease: null,
    downloadsAtWindowEnd: null,
    downloadsGained: null,
    downloadsPerDay: null,
    ...overrides,
  }
}

describe('buildReleaseImpactChartData', () => {
  it('orders releases chronologically, oldest first', () => {
    const rows = buildReleaseImpactChartData(getImpacts())

    expect(rows.map((row) => row.version)).toEqual(['1.0.0', '1.1.0', '1.2.0'])
    expect(rows.map((row) => row.publishedAt)).toEqual([
      '2026-05-18T08:00:00.000Z',
      '2026-05-21T10:00:00.000Z',
      '2026-05-24T14:00:00.000Z',
    ])
  })

  it('maps installs gained, daily average and days for each release', () => {
    const [first] = buildReleaseImpactChartData(getImpacts())

    // 1.0.0: 450 → 620 installs over the 3 days until 1.1.0 shipped.
    expect(first).toEqual({
      version: '1.0.0',
      publishedAt: '2026-05-18T08:00:00.000Z',
      installsGained: 170,
      installsPerDay: 170 / 3,
      daysElapsed: 3,
    })
  })

  it('does not mutate the input array', () => {
    const impacts = getImpacts()
    const before = impacts.map((impact) => impact.version)
    buildReleaseImpactChartData(impacts)
    expect(impacts.map((impact) => impact.version)).toEqual(before)
  })

  it('returns an empty array for no impacts', () => {
    expect(buildReleaseImpactChartData([])).toEqual([])
  })
})

describe('ReleaseImpactChart', () => {
  it('renders the empty state when there are no impacts', () => {
    render(<ReleaseImpactChart impacts={[]} />)
    expect(screen.getByRole('status')).toHaveTextContent(EMPTY_DATA_MESSAGE)
  })

  it('renders the installs-gained bar and the daily-average line', () => {
    render(<ReleaseImpactChart impacts={getImpacts()} />)

    expect(screen.getByText('Installs gained')).toBeInTheDocument()
    expect(screen.getByText('Daily Install Avg')).toBeInTheDocument()
    expect(screen.getByText('Legend')).toBeInTheDocument()
  })

  it('explains both series in the figure caption', () => {
    const { container } = render(<ReleaseImpactChart impacts={getImpacts()} />)
    const caption = container.querySelector('figcaption')

    expect(caption).not.toBeNull()
    expect(caption).toHaveTextContent(/installs gained per release/i)
    expect(caption).toHaveTextContent(/average installs per day/i)
  })

  it('keeps a left axis for gained installs and a right axis for the daily average', () => {
    render(<ReleaseImpactChart impacts={getImpacts()} />)

    expect(screen.getByText('YAxis left')).toBeInTheDocument()
    expect(screen.getByText('YAxis right')).toBeInTheDocument()
  })

  it('omits the zero baseline when every release gained installs', () => {
    render(<ReleaseImpactChart impacts={getImpacts()} />)
    expect(screen.queryByText('ReferenceLine y=0')).not.toBeInTheDocument()
    expect(screen.getByText(/Max .*installs gained/)).toBeInTheDocument()
  })

  it('draws a zero baseline when a release lost installs (marketplace correction)', () => {
    render(
      <ReleaseImpactChart
        impacts={[
          makeImpact({ version: '1.0.0', installsGained: 100, installsPerDay: 50 }),
          makeImpact({
            version: '1.1.0',
            publishedAt: '2026-05-20T08:00:00.000Z',
            installsGained: -20,
            installsPerDay: -10,
          }),
        ]}
      />
    )

    expect(screen.getByText('ReferenceLine y=0')).toBeInTheDocument()
  })

  it('exports distinct series colours for the legend and tooltip', () => {
    expect(INSTALLS_GAINED_COLOR).toMatch(/^#[0-9a-f]{6}$/i)
    expect(DAILY_AVG_COLOR).toMatch(/^#[0-9a-f]{6}$/i)
    expect(INSTALLS_GAINED_COLOR).not.toBe(DAILY_AVG_COLOR)
  })
})

describe('ReleaseImpactTooltip', () => {
  const point = {
    version: '1.2.0',
    publishedAt: '2026-05-24T14:00:00.000Z',
    installsGained: 400,
    installsPerDay: 2.1,
    daysElapsed: 190,
  }

  it('shows the version, date, installs gained and daily average', () => {
    render(<ReleaseImpactTooltip active payload={[{ payload: point }]} />)

    expect(screen.getByText('1.2.0')).toBeInTheDocument()
    expect(screen.getByText('May 24, 2026')).toBeInTheDocument()
    expect(screen.getByText('400')).toBeInTheDocument()
    expect(screen.getByText('2.1')).toBeInTheDocument()
    expect(screen.getByText(/190 days as newest release/)).toBeInTheDocument()
  })

  it('uses the singular "day" for a one-day window', () => {
    render(
      <ReleaseImpactTooltip
        active
        payload={[{ payload: { ...point, daysElapsed: 1 } }]}
      />
    )

    expect(screen.getByText(/1 day as newest release/)).toBeInTheDocument()
  })

  it('renders nothing when inactive or without a payload', () => {
    const { container: inactive } = render(
      <ReleaseImpactTooltip active={false} payload={[{ payload: point }]} />
    )
    expect(inactive).toBeEmptyDOMElement()

    const { container: empty } = render(<ReleaseImpactTooltip active />)
    expect(empty).toBeEmptyDOMElement()
  })
})

describe('formatReleaseDate', () => {
  it('formats an ISO timestamp as a UTC calendar date', () => {
    expect(formatReleaseDate('2026-05-18T08:00:00.000Z')).toBe('May 18, 2026')
  })

  it('falls back to the raw value for an unparsable date', () => {
    expect(formatReleaseDate('not-a-date')).toBe('not-a-date')
  })
})

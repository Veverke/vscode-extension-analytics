import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ForecastConeChart, {
  buildForecastConeRows,
  CONFIDENCE_LEVEL_LABEL,
  coneTableRows,
  FORECAST_CONE_EMPTY_MESSAGE,
} from '../../src/components/charts/ForecastConeChart'
import {
  computeForecastCone,
  FORECAST_THRESHOLDS,
  type ForecastCone,
} from '../../src/metrics/forecastCone'
import { makeSeries } from './helpers/series'
import type { DataPoint } from '../../src/types/schema'

/** Twenty noisy daily samples: enough for a band, short enough to be low confidence. */
function noisySeries(): DataPoint[] {
  const values = [100, 130, 120, 160, 150, 190, 210, 200, 240, 260]
  return makeSeries({ count: 10, installsAt: 0, installsStep: 0 }).map((point, index) => ({
    ...point,
    marketplace: { ...point.marketplace, installs: values[index] },
  }))
}

function cone(options: { horizonDays?: number; level?: 50 | 80 | 95 } = {}): ForecastCone {
  return computeForecastCone({
    data: noisySeries(),
    horizonDays: options.horizonDays ?? 90,
    level: options.level ?? 80,
  })!
}

describe('buildForecastConeRows', () => {
  it('draws the history, then the cone, on one time axis', () => {
    const history = noisySeries()
    const rows = buildForecastConeRows(cone({ horizonDays: 10 }), history)

    expect(rows).toHaveLength(history.length + 10)
    // Sorted ascending so the x axis never folds back on itself.
    expect(rows.map((row) => row.ts)).toEqual([...rows.map((row) => row.ts)].sort((a, b) => a - b))

    const lastHistory = rows[history.length - 1]
    expect(lastHistory.actual).toBe(260)
    // The dashed line starts where the solid one ends.
    expect(lastHistory.expected).toBe(260)
    expect(lastHistory.lower).toBe(260)
    expect(lastHistory.band).toBe(0)

    const firstForecast = rows[history.length]
    expect(firstForecast.actual).toBeNull()
    expect(firstForecast.band).toBeCloseTo(
      (cone({ horizonDays: 10 }).points[0].upper ?? 0) - cone({ horizonDays: 10 }).points[0].lower,
      6,
    )
  })

  it('skips history samples with an unparsable timestamp', () => {
    const history = noisySeries()
    const broken: DataPoint = { ...history[0], ts: 'not-a-date' }

    const rows = buildForecastConeRows(cone({ horizonDays: 1 }), [broken, ...history.slice(1)])

    expect(rows).toHaveLength(history.length)
  })

  it('plots total downloads when the cone is fitted on that metric', () => {
    const history: DataPoint[] = makeSeries({
      count: 10,
      installsAt: 100,
      installsStep: 10,
      downloadsAt: 500,
      downloadsStep: 10,
    })
    const downloads = computeForecastCone({
      data: history,
      metric: 'totalDownloads',
      horizonDays: 3,
    })!

    const rows = buildForecastConeRows(downloads, history)

    // 190 installs + 590 downloads on the last sample.
    expect(rows[9].actual).toBe(780)
    expect(rows[10].actual).toBeNull()
  })
})

describe('coneTableRows', () => {
  it('keeps one row per month plus the final point', () => {
    const full = cone({ horizonDays: 90 })
    const rows = coneTableRows(full)

    expect(rows.map((row) => row.day)).toEqual([30, 60, 90])
  })

  it('always includes the last point of the horizon', () => {
    const rows = coneTableRows(cone({ horizonDays: 70 }))

    expect(rows[rows.length - 1].day).toBe(70)
  })
})

describe('ForecastConeChart', () => {
  it('renders the chart, the explanation, and the data table toggle', () => {
    const history = noisySeries()
    const { container } = render(
      <ForecastConeChart
        cone={cone()}
        history={history}
        level={80}
        onLevelChange={() => undefined}
      />,
    )

    expect(container.querySelector('.recharts-responsive-container')).toBeInTheDocument()
    expect(screen.getByText(/the shaded area is the 80% band/)).toBeInTheDocument()

    // The chart's data table lives behind the shared disclosure (P9-05).
    expect(screen.queryByRole('table', { name: 'Forecast by month' })).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: /^view data table for Forecast by month/i })
    )
    expect(screen.getByRole('table', { name: 'Forecast by month' })).toBeInTheDocument()
  })

  it('toggles the confidence level through the controlled prop', () => {
    const onLevelChange = vi.fn()
    render(
      <ForecastConeChart
        cone={cone()}
        history={noisySeries()}
        level={80}
        onLevelChange={onLevelChange}
      />,
    )

    const group = screen.getByRole('group', { name: CONFIDENCE_LEVEL_LABEL })
    expect(screen.getByRole('button', { name: '80%' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: '95%' }))
    fireEvent.click(screen.getByRole('button', { name: '50%' }))

    expect(onLevelChange).toHaveBeenNthCalledWith(1, 95)
    expect(onLevelChange).toHaveBeenNthCalledWith(2, 50)
    expect(group).toBeInTheDocument()
  })

  it('warns visibly when the forecast is low confidence', () => {
    render(
      <ForecastConeChart
        cone={cone()}
        history={noisySeries()}
        level={80}
        onLevelChange={() => undefined}
      />,
    )

    const warning = screen.getByRole('status')
    expect(warning).toHaveTextContent('Low confidence')
    expect(warning).toHaveTextContent(
      `Only ${noisySeries().length} samples back this forecast; ${FORECAST_THRESHOLDS.minSampleSize} are needed`,
    )
  })

  it('shows no warning for a trustworthy forecast', () => {
    const data = makeSeries({ count: 30, installsAt: 100, installsStep: 10 })
    const reliable = computeForecastCone({ data, horizonDays: 30 })!

    render(
      <ForecastConeChart
        cone={reliable}
        history={data}
        level={80}
        onLevelChange={() => undefined}
      />,
    )

    expect(screen.queryByText('Low confidence')).not.toBeInTheDocument()
  })

  it('explains the empty state instead of drawing an empty cone', () => {
    const empty: ForecastCone = { ...cone(), points: [] }

    render(
      <ForecastConeChart cone={empty} history={[]} level={80} onLevelChange={() => undefined} />,
    )

    expect(screen.getByRole('status')).toHaveTextContent(FORECAST_CONE_EMPTY_MESSAGE)
  })
})

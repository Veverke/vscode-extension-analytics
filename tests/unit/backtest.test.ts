import { describe, expect, it } from 'vitest'
import { BACKTEST, backtestForecast } from '../../src/metrics/backtest'
import { makeSeries } from './helpers/series'

/** Daily samples over `days` days, so the 30-day hold-out window is meaningful. */
function dailySeries(days: number, installsAt = 100, installsStep = 10) {
  return makeSeries({
    count: days,
    startIso: '2026-01-01T00:00:00.000Z',
    installsAt,
    installsStep,
  })
}

describe('backtestForecast', () => {
  it('reports no error at all when there is not enough history', () => {
    // Everything sits inside the hold-out window, so nothing is left to fit.
    expect(backtestForecast(dailySeries(20))).toBeNull()
    expect(backtestForecast([])).toBeNull()
  })

  it('measures a near-perfect fit on a perfectly linear series', () => {
    const result = backtestForecast(dailySeries(45))!

    expect(result).not.toBeNull()
    expect(result.model).toBe('linear')
    expect(result.windowDays).toBe(BACKTEST.windowDays)
    expect(result.trainingSize).toBe(15)
    expect(result.sampleSize).toBe(30)
    expect(result.mae).toBeCloseTo(0, 6)
    expect(result.mape).toBeCloseTo(0, 6)
  })

  it('reports a real error when the trend bends inside the hold-out window', () => {
    // Flat for 15 days, then accelerating: a straight line fitted on the flat
    // part keeps predicting the flat value it memorised.
    const data = dailySeries(45, 100, 0).map((point, index) => ({
      ...point,
      marketplace: {
        ...point.marketplace,
        installs: 100 + (index < 15 ? 0 : (index - 14) * (index - 14) * 5),
      },
    }))

    const result = backtestForecast(data)!

    expect(result.mae).toBeGreaterThan(0)
    expect(result.mape).toBeGreaterThan(0)
    expect(result.trainingSize).toBe(15)
    expect(result.sampleSize).toBe(30)
  })

  it('honours the requested model and value accessor', () => {
    const data = makeSeries({
      count: 45,
      startIso: '2026-01-01T00:00:00.000Z',
      installsAt: 100,
      installsStep: 10,
      downloadsAt: 500,
      downloadsStep: 20,
    })

    const result = backtestForecast(
      data,
      'exponential',
      (point) => (point.openVsx?.downloads ?? 0) + point.marketplace.installs,
    )!

    expect(result.model).toBe('exponential')
    expect(result.trainingSize).toBe(15)
  })

  it('omits MAPE when every held-out actual is zero', () => {
    const data = dailySeries(45, 100, 0).map((point, index) => ({
      ...point,
      marketplace: { ...point.marketplace, installs: index < 15 ? 100 : 0 },
    }))

    const result = backtestForecast(data)!

    expect(result.mae).toBeGreaterThan(0)
    expect(result.mape).toBeNull()
  })
})

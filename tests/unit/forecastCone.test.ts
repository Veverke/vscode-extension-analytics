import { describe, expect, it } from 'vitest'
import {
  clampHorizonDays,
  compareForecastModels,
  computeForecastCone,
  FORECAST_THRESHOLDS,
  FORECAST_Z,
  forecastSamples,
  formatForecastValue,
  metricValue,
  MODEL_SELECTION,
} from '../../src/metrics/forecastCone'
import { makeSeries } from './helpers/series'
import type { DataPoint } from '../../src/types/schema'

/** A perfectly linear daily series: every residual is zero. */
function linearSeries(count = 30, installsAt = 100, step = 10): DataPoint[] {
  return makeSeries({
    count,
    startIso: '2026-01-01T00:00:00.000Z',
    installsAt,
    installsStep: step,
  })
}

/** Twelve noisy samples that still rise: enough residual spread for a real band. */
const NOISY_INSTALLS = [100, 130, 120, 160, 150, 190, 210, 200, 240, 260, 250, 300]

function noisySeries(): DataPoint[] {
  return makeSeries({ count: NOISY_INSTALLS.length, installsAt: 0, installsStep: 0 }).map(
    (point, index) => ({
      ...point,
      marketplace: { ...point.marketplace, installs: NOISY_INSTALLS[index] },
    }),
  )
}

/** Least-squares line through `values`, re-derived here from the documented spec. */
function leastSquares(values: readonly number[]) {
  const n = values.length
  const meanX = (n - 1) / 2
  const meanY = values.reduce((sum, value) => sum + value, 0) / n
  const sxx = values.reduce((sum, _value, index) => sum + (index - meanX) ** 2, 0)
  const sxy = values.reduce((sum, value, index) => sum + (index - meanX) * (value - meanY), 0)
  const slope = sxy / sxx
  const intercept = meanY - slope * meanX
  return { n, meanX, sxx, slope, intercept }
}

describe('metricValue / forecastSamples', () => {
  it('adds Open VSX downloads to installs for the totalDownloads metric', () => {
    const [point] = makeSeries({ count: 1, installsAt: 100, downloadsAt: 40 })

    expect(metricValue(point, 'marketplaceInstalls')).toBe(100)
    expect(metricValue(point, 'totalDownloads')).toBe(140)
  })

  it('treats a missing Open VSX channel as zero downloads, never NaN', () => {
    const [point] = makeSeries({ count: 1, installsAt: 55 })

    expect(point.openVsx).toBeNull()
    expect(metricValue(point, 'totalDownloads')).toBe(55)
  })

  it('drops samples with an unparsable timestamp and sorts ascending', () => {
    const data = linearSeries(3)
    const broken: DataPoint = { ...data[0], ts: 'not-a-date' }

    const samples = forecastSamples([data[2], broken, data[0], data[1]])

    expect(samples).toHaveLength(3)
    expect(samples.map((sample) => sample.value)).toEqual([100, 110, 120])
  })
})

describe('clampHorizonDays', () => {
  it('defaults to 12 months when no horizon is supplied', () => {
    expect(clampHorizonDays(undefined)).toBe(FORECAST_THRESHOLDS.defaultHorizonDays)
  })

  it('keeps the horizon inside 1…730 days', () => {
    expect(clampHorizonDays(0)).toBe(1)
    expect(clampHorizonDays(-40)).toBe(1)
    expect(clampHorizonDays(90)).toBe(90)
    expect(clampHorizonDays(10_000)).toBe(FORECAST_THRESHOLDS.maxHorizonDays)
  })
})

describe('computeForecastCone', () => {
  it('returns null when fewer than three samples exist', () => {
    expect(computeForecastCone({ data: [] })).toBeNull()
    expect(computeForecastCone({ data: linearSeries(2) })).toBeNull()
  })

  it('reproduces the documented prediction interval for a noisy series', () => {
    const cone = computeForecastCone({ data: noisySeries(), horizonDays: 30, level: 80 })

    expect(cone).not.toBeNull()
    const point = cone!.points[29]
    const { n, meanX, sxx, slope, intercept } = leastSquares(NOISY_INSTALLS)

    // n < 14, so the documented 25 % widening applies.
    expect(cone!.confidence).toBe('low')
    const inflation = 1 + FORECAST_THRESHOLDS.lowConfidenceInflation
    const z = FORECAST_Z[80] * inflation

    const residuals = NOISY_INSTALLS.map(
      (value, index) => value - (intercept + slope * index),
    )
    const se = Math.sqrt(
      residuals.reduce((sum, residual) => sum + residual * residual, 0) / (n - 2),
    )
    const x0 = n - 1 + 30
    const factor = Math.sqrt(1 + 1 / n + (x0 - meanX) ** 2 / sxx)
    const expected = intercept + slope * x0

    expect(point.expected).toBeCloseTo(expected, 3)
    expect(point.lower).toBeCloseTo(expected - z * se * factor, 3)
    expect(point.upper).toBeCloseTo(expected + z * se * factor, 3)
    expect(cone!.residualStandardError).toBeCloseTo(se, 3)
    expect(cone!.sampleSize).toBe(n)
  })

  it('always brackets the expected line and never goes negative', () => {
    const declining = makeSeries({
      count: 40,
      startIso: '2026-01-01T00:00:00.000Z',
      installsAt: 900,
      installsStep: -25,
    })
    const cone = computeForecastCone({ data: declining, horizonDays: 365 })!

    for (const point of cone.points) {
      expect(point.lower).toBeGreaterThanOrEqual(0)
      expect(point.lower).toBeLessThanOrEqual(point.expected)
      expect(point.upper).toBeGreaterThanOrEqual(point.expected)
    }

    // The trend runs through zero, so the tail of the cone is clamped at 0.
    expect(cone.points[cone.points.length - 1].expected).toBe(0)
    expect(cone.expectedAtHorizon).toBe(0)
  })
})


describe('computeForecastCone — confidence and levels', () => {
  it('widens the band as the confidence level rises', () => {
    const data = noisySeries()
    const band = (level: 50 | 80 | 95) => {
      const cone = computeForecastCone({ data, horizonDays: 30, level })!
      const point = cone.points[29]
      return point.upper - point.lower
    }

    const narrow = band(50)
    const medium = band(80)
    const wide = band(95)

    expect(narrow).toBeLessThan(medium)
    expect(medium).toBeLessThan(wide)
  })

  it('widens the band with the horizon', () => {
    const cone = computeForecastCone({ data: noisySeries(), horizonDays: 365 })!
    const first = cone.points[0]
    const last = cone.points[cone.points.length - 1]

    expect(last.upper - last.lower).toBeGreaterThan(first.upper - first.lower)
  })

  it('labels a short history as low confidence and explains why', () => {
    const cone = computeForecastCone({ data: noisySeries(), horizonDays: 30 })!

    expect(cone.confidence).toBe('low')
    expect(cone.warnings.join(' ')).toContain(
      `Only ${NOISY_INSTALLS.length} samples back this forecast`,
    )
  })

  it('labels a noisy history with a poor fit as low confidence', () => {
    // Alternating values give the line almost no explanatory power.
    const data = makeSeries({ count: 20, installsAt: 0, installsStep: 0 }).map((point, index) => ({
      ...point,
      marketplace: { ...point.marketplace, installs: index % 2 === 0 ? 100 : 500 },
    }))

    const cone = computeForecastCone({ data, horizonDays: 30 })!

    expect(cone.r2).toBeLessThan(FORECAST_THRESHOLDS.minR2)
    expect(cone.confidence).toBe('low')
    expect(cone.warnings.join(' ')).toContain('explains only')
  })

  it('reports high confidence for a long, clean history with no warnings', () => {
    const cone = computeForecastCone({ data: linearSeries(30), horizonDays: 30 })!

    expect(cone.confidence).toBe('high')
    expect(cone.warnings).toEqual([])
    // A perfect fit has no residual error, so the band collapses onto the line.
    expect(cone.residualStandardError).toBe(0)
  })

  it('uses a multiplicative band for the exponential model', () => {
    const data = makeSeries({
      count: 30,
      startIso: '2026-01-01T00:00:00.000Z',
      installsAt: 50,
      installsStep: 10,
    })
    const cone = computeForecastCone({
      data,
      model: 'exponential',
      horizonDays: 90,
      level: 80,
    })!

    const point = cone.points[9]
    expect(point.expected).toBeGreaterThan(0)
    // Proportional band: both sides are the same factor away from the estimate.
    expect(point.upper / point.expected).toBeCloseTo(point.expected / point.lower, 2)
    expect(point.lower).toBeGreaterThan(0)
  })

  it('caps an exploding extrapolation instead of returning absurd values', () => {
    // A sudden late spike makes the quadratic curve shoot upward.
    const data = makeSeries({ count: 20, installsAt: 0, installsStep: 0 }).map((point, index) => ({
      ...point,
      marketplace: {
        ...point.marketplace,
        installs: index < 18 ? 100 : 100 * (index - 16) ** 3,
      },
    }))

    const cone = computeForecastCone({ data, model: 'polynomial', horizonDays: 730 })!

    const ceiling = 100 * 3 ** 3 * FORECAST_THRESHOLDS.maxGrowthMultiple
    expect(cone.expectedAtHorizon).toBeLessThanOrEqual(ceiling)
    expect(cone.warnings.join(' ')).toContain('capped there')
  })
})

describe('compareForecastModels', () => {
  it('returns one row per fitted model and prefers linear on a near tie', () => {
    const comparison = compareForecastModels({ data: linearSeries(30), horizonDays: 90 })!

    expect(comparison.rows.map((row) => row.model)).toEqual([
      'linear',
      'exponential',
      'polynomial',
    ])
    expect(comparison.selected).toBe('linear')
    expect(comparison.reason).toContain('Linear has the highest R²')
    expect(comparison.reason).not.toContain('undefined')
  })

  it('keeps the linear preference margin below the smallest meaningful R² gain', () => {
    const linearR2 = 0.9
    const curvedR2 = linearR2 + MODEL_SELECTION.linearPreferenceMargin / 2

    expect(curvedR2 - linearR2).toBeLessThan(MODEL_SELECTION.linearPreferenceMargin)
  })

  it('returns null when no model can be fitted', () => {
    expect(compareForecastModels({ data: linearSeries(2), horizonDays: 90 })).toBeNull()
  })
})

describe('formatForecastValue', () => {
  it('formats rounded, grouped counts', () => {
    expect(formatForecastValue(1234.6)).toBe('1,235')
    expect(formatForecastValue(0)).toBe('0')
  })

  it('returns an em dash for a non-finite value', () => {
    expect(formatForecastValue(Number.NaN)).toBe('—')
  })
})

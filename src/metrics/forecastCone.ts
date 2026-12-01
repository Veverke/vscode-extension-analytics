import type { DataPoint } from '../types/schema'
import {
  fitSamples,
  REGRESSION_MODELS,
  sampleIntervalMs,
  type RegressionModel,
} from './projections'
import { clamp, MS_PER_DAY } from './stats'

/**
 * Forecast cone with confidence bands (P5-01, P0 §5.7).
 *
 * The cone is the honest version of a projection line: instead of one number it
 * answers "where will installs land, and how wrong could that be?". The band is
 * a **prediction interval** — it widens with distance from the centre of the
 * fitted history, because a straight line through old samples says less about
 * next year than about tomorrow.
 *
 * Everything here is pure and deterministic for the same input series: future
 * timestamps are derived from the collected samples, never from wall-clock
 * time, so a paused collector does not move the forecast.
 */

/** Two-sided confidence levels the UI can switch between. */
export type ConfidenceLevel = 50 | 80 | 95

/** Levels in display order, loosest first. */
export const FORECAST_LEVELS: readonly ConfidenceLevel[] = [50, 80, 95]

/** Which collected counter a forecast is fitted on. */
export type ForecastMetric = 'marketplaceInstalls' | 'totalDownloads'

/** Display labels for the metrics. */
export const FORECAST_METRIC_LABELS: Readonly<Record<ForecastMetric, string>> = Object.freeze({
  marketplaceInstalls: 'Marketplace installs',
  totalDownloads: 'Total downloads',
})

/** Two-sided z multipliers for the prediction interval. */
export const FORECAST_Z: Readonly<Record<ConfidenceLevel, number>> = Object.freeze({
  50: 0.6745,
  80: 1.2816,
  95: 1.96,
})

/**
 * Every threshold the cone uses, in one place (P0 §5.11).
 * No component may hard-code any of these numbers.
 */
export const FORECAST_THRESHOLDS = Object.freeze({
  /** Below this many samples the forecast is labelled low confidence. */
  minSampleSize: 14,
  /** Below this R² the forecast is labelled low confidence. */
  minR2: 0.3,
  /** Band widening applied to a low-confidence forecast (+25 %). */
  lowConfidenceInflation: 0.25,
  /** Longest horizon a forecast may cover: 24 months. */
  maxHorizonDays: 730,
  /** Default horizon: 12 months. */
  defaultHorizonDays: 365,
  /** Hard ceiling on the expected line, as a multiple of the highest observed value. */
  maxGrowthMultiple: 10,
})

/** Why a forecast is not fully trustworthy. */
export type ForecastConfidence = 'high' | 'low'


/** One future day of the cone. */
export interface ForecastConePoint {
  /** Days after the latest collected sample (1…`horizonDays`). */
  day: number
  /** Epoch ms of the predicted instant. */
  ms: number
  /** Fitted value, never negative. */
  expected: number
  /** Lower band edge, never negative and never above `expected`. */
  lower: number
  /** Upper band edge, never below `expected`. */
  upper: number
}

export interface ForecastCone {
  model: RegressionModel
  metric: ForecastMetric
  level: ConfidenceLevel
  /** R² of the fit — the confidence number quoted in the UI. */
  r2: number
  /** Fitted equation, e.g. `y = 1.2x + 90`. */
  equation: string
  /** Samples the fit was computed on. */
  sampleSize: number
  confidence: ForecastConfidence
  /** Readable reasons for a `low` confidence; empty when `high`. */
  warnings: string[]
  /** Residual standard error, in the metric's units. */
  residualStandardError: number
  horizonDays: number
  /** Future days, ascending. */
  points: ForecastConePoint[]
  /** Expected value at the end of the horizon. */
  expectedAtHorizon: number
  lowerAtHorizon: number
  upperAtHorizon: number
}

export interface ForecastConeInput {
  data: readonly DataPoint[]
  /** Defaults to `linear`. */
  model?: RegressionModel
  /** Defaults to `80`. */
  level?: ConfidenceLevel
  /** Defaults to 365 days; always capped at 730. */
  horizonDays?: number
  /** Defaults to `marketplaceInstalls`. */
  metric?: ForecastMetric
}

/** One dated sample a forecast is fitted on. */
export interface ForecastSample {
  ms: number
  value: number
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

/** Value of one counter, treating a missing Open VSX channel as zero downloads. */
export function metricValue(
  point: DataPoint,
  metric: ForecastMetric = 'marketplaceInstalls',
): number {
  const installs = point.marketplace?.installs ?? 0
  if (metric === 'marketplaceInstalls') return installs

  const downloads = point.openVsx?.downloads
  return installs + (typeof downloads === 'number' && Number.isFinite(downloads) ? downloads : 0)
}

/**
 * Extracts the ascending, finite series a forecast is fitted on.
 * Samples with an unparsable timestamp or a non-finite value are dropped
 * instead of poisoning the regression.
 */
export function forecastSamples(
  data: readonly DataPoint[],
  metric: ForecastMetric = 'marketplaceInstalls',
): ForecastSample[] {
  const samples: ForecastSample[] = []
  for (const point of data) {
    const ms = Date.parse(point.ts)
    const value = metricValue(point, metric)
    if (Number.isFinite(ms) && Number.isFinite(value)) samples.push({ ms, value })
  }
  return samples.sort((a, b) => a.ms - b.ms)
}

/** Clamps a requested horizon into the documented range (1…730 days). */
export function clampHorizonDays(days: number | undefined): number {
  const requested = Number.isFinite(days) ? (days as number) : FORECAST_THRESHOLDS.defaultHorizonDays
  return Math.round(clamp(requested, 1, FORECAST_THRESHOLDS.maxHorizonDays))
}

/** Residual standard error `sqrt(Σe² / (n − 2))`; `0` when it cannot be measured. */
function residualStandardError(residuals: readonly number[], sampleSize: number): number {
  const degreesOfFreedom = sampleSize - 2
  if (degreesOfFreedom <= 0 || residuals.length === 0) return 0
  const sumSquares = residuals.reduce((sum, residual) => sum + residual * residual, 0)
  if (!Number.isFinite(sumSquares)) return 0
  return Math.sqrt(sumSquares / degreesOfFreedom)
}

/**
 * Leverage factor `sqrt(1 + 1/n + (x0 − x̄)² / Sxx)` for a future index.
 * Multiplying the residual standard error by it is what makes the band widen
 * the further the forecast reaches from the fitted history.
 */
function predictionFactor(x0: number, xs: readonly number[], sampleSize: number): number {
  const meanX = xs.reduce((sum, x) => sum + x, 0) / xs.length
  const sxx = xs.reduce((sum, x) => sum + (x - meanX) * (x - meanX), 0)
  const spread = sxx > 0 ? ((x0 - meanX) * (x0 - meanX)) / sxx : 0
  return Math.sqrt(1 + 1 / sampleSize + spread)
}

/** `1` for a trustworthy fit, `1 + inflation` when the band must be widened. */
function bandInflation(lowConfidence: boolean): number {
  return lowConfidence ? 1 + FORECAST_THRESHOLDS.lowConfidenceInflation : 1
}

/** Explains why a forecast is labelled low confidence. */
function confidenceWarnings(sampleSize: number, r2: number, model: RegressionModel): string[] {
  const warnings: string[] = []
  if (sampleSize < FORECAST_THRESHOLDS.minSampleSize) {
    warnings.push(
      `Only ${sampleSize} samples back this forecast; ${FORECAST_THRESHOLDS.minSampleSize} are needed for a reliable one.`,
    )
  }
  if (r2 < FORECAST_THRESHOLDS.minR2) {
    warnings.push(
      `The ${model} model explains only ${Math.round(r2 * 100)}% of the collected history (R² ${r2.toFixed(2)}).`,
    )
  }
  return warnings
}

/**
 * Computes the forecast cone: expected line plus prediction-interval bands.
 *
 * - Additive models use `expected ± z × predictionSE`.
 * - Exponential models use a multiplicative band (`expected × exp(±z × seLog)`)
 *   so the band cannot cross zero or collapse for a compounding series.
 * - `n < 14` or `r² < 0.3` widens the band by 25 % and reports `confidence: 'low'`.
 * - Bands are clamped at 0, always bracket the expected line, and stop at
 *   `FORECAST_THRESHOLDS.maxGrowthMultiple ×` the latest value so a quadratic
 *   fit cannot paint an absurd Y axis.
 *
 * @returns `null` when the series has fewer than three usable samples.
 */
export function computeForecastCone(input: ForecastConeInput): ForecastCone | null {
  const metric = input.metric ?? 'marketplaceInstalls'
  const model = input.model ?? 'linear'
  const level = input.level ?? 80
  const horizonDays = clampHorizonDays(input.horizonDays)
  const samples = forecastSamples(input.data, metric)
  const fitted = fitSamples(
    samples.map((sample, index) => [index, sample.value] as const),
    model,
  )
  if (!fitted) return null

  const sampleSize = samples.length
  const residuals = fitted.xs.map((x, index) => fitted.ys[index] - fitted.predict(x))
  const se = residualStandardError(residuals, sampleSize)
  const warnings = confidenceWarnings(sampleSize, fitted.r2, model)
  const inflation = bandInflation(warnings.length > 0)
  const z = FORECAST_Z[level] * inflation

  // Exponential bands are multiplicative: fit the log residuals separately so a
  // compounding series gets a proportional band instead of a constant one.
  const logResiduals =
    model === 'exponential'
      ? fitted.xs
          .map((x, index) => ({ actual: fitted.ys[index], predicted: fitted.predict(x) }))
          .filter((pair) => pair.actual > 0 && pair.predicted > 0)
          .map((pair) => Math.log(pair.actual) - Math.log(pair.predicted))
      : []
  const useLogBand = model === 'exponential' && logResiduals.length >= 3
  const seLog = useLogBand ? residualStandardError(logResiduals, logResiduals.length) : 0

  const lastSample = samples[sampleSize - 1]
  const daysPerIndex = Math.max(1 / 24, sampleIntervalMs(input.data) / MS_PER_DAY)
  const latestValue = lastSample.value
  // Sanity bound relative to the highest value ever collected, so a quadratic
  // fit cannot paint an absurd Y axis — and a series ending at 0 is still
  // allowed to forecast growth.
  const maxObserved = samples.reduce((max, sample) => Math.max(max, sample.value), 0)
  const ceiling = Math.max(1, maxObserved) * FORECAST_THRESHOLDS.maxGrowthMultiple

  const points: ForecastConePoint[] = []
  let capped = false

  for (let day = 1; day <= horizonDays; day++) {
    const x0 = sampleSize - 1 + day / daysPerIndex
    const factor = predictionFactor(x0, fitted.xs, sampleSize)
    const rawExpected = Math.max(0, fitted.predict(x0))

    if (rawExpected > ceiling) capped = true
    const expected = Math.min(rawExpected, ceiling)

    let lower: number
    let upper: number
    if (useLogBand) {
      const logSpread = Math.abs(z * seLog * factor)
      lower = expected * Math.exp(-logSpread)
      upper = expected * Math.exp(logSpread)
    } else {
      const spread = Math.abs(z * se * factor)
      lower = expected - spread
      upper = expected + spread
    }

    points.push({
      day,
      ms: lastSample.ms + day * MS_PER_DAY,
      expected,
      // Never negative, never above the expected line.
      lower: clamp(Math.min(lower, expected), 0, expected),
      // Never below the expected line, never above the documented ceiling.
      upper: clamp(Math.max(upper, expected), expected, Math.max(ceiling, expected)),
    })
  }

  if (capped) {
    warnings.push(
      `The ${model} model reaches beyond ${FORECAST_THRESHOLDS.maxGrowthMultiple}× the latest value; the forecast is capped there.`,
    )
  }

  const lastPoint = points[points.length - 1]

  return {
    model,
    metric,
    level,
    r2: fitted.r2,
    equation: fitted.equation,
    sampleSize,
    confidence: warnings.length > 0 ? 'low' : 'high',
    warnings,
    residualStandardError: se,
    horizonDays,
    points,
    expectedAtHorizon: lastPoint ? lastPoint.expected : latestValue,
    lowerAtHorizon: lastPoint ? lastPoint.lower : latestValue,
    upperAtHorizon: lastPoint ? lastPoint.upper : latestValue,
  }
}

/** One row of the model comparison table. */
export interface ForecastModelRow {
  model: RegressionModel
  r2: number
  equation: string
  expectedAtHorizon: number
  lowerAtHorizon: number
  upperAtHorizon: number
}

export interface ForecastModelComparison {
  /** Model the cone is built with. */
  selected: RegressionModel
  /** Plain-language reason for the selection — always shown to the user. */
  reason: string
  /** One row per model that could be fitted, in `REGRESSION_MODELS` order. */
  rows: ForecastModelRow[]
}

/** Rules used to pick a model, in one place. */
export const MODEL_SELECTION = Object.freeze({
  /**
   * R² gap below which the simpler linear model wins: a 0.02 improvement does
   * not pay for a curve that is harder to explain and less stable to extrapolate.
   */
  linearPreferenceMargin: 0.02,
})

/**
 * Fits every model on the same series and ranks them by R².
 *
 * Linear wins ties and near-ties (`MODEL_SELECTION.linearPreferenceMargin`)
 * because it is the most stable curve to extrapolate and the easiest to explain.
 * The returned `reason` states which rule decided, so the UI never has to guess.
 */
export function compareForecastModels(
  input: Omit<ForecastConeInput, 'model'>,
): ForecastModelComparison | null {
  const rows: ForecastModelRow[] = []
  for (const model of REGRESSION_MODELS) {
    const cone = computeForecastCone({ ...input, model })
    if (!cone) continue
    rows.push({
      model,
      r2: cone.r2,
      equation: cone.equation,
      expectedAtHorizon: cone.expectedAtHorizon,
      lowerAtHorizon: cone.lowerAtHorizon,
      upperAtHorizon: cone.upperAtHorizon,
    })
  }

  if (rows.length === 0) return null

  const best = rows.reduce((winner, row) => (row.r2 > winner.r2 ? row : winner))
  const linear = rows.find((row) => row.model === 'linear')
  const preferLinear =
    linear !== undefined &&
    best.model !== 'linear' &&
    best.r2 - linear.r2 < MODEL_SELECTION.linearPreferenceMargin

  const selected = preferLinear && linear ? linear : best
  const gap = linear ? best.r2 - linear.r2 : 0

  let reason: string
  if (preferLinear && linear) {
    reason =
      `Linear explains the history almost as well (R² ${linear.r2.toFixed(2)} vs ` +
      `${best.r2.toFixed(2)} for ${best.model}, a gap under ` +
      `${MODEL_SELECTION.linearPreferenceMargin}) and is the more stable model to extrapolate.`
  } else if (selected.model === 'linear' && linear) {
    reason = `Linear has the highest R² (${linear.r2.toFixed(2)}), ahead of every curved model.`
  } else {
    const label = selected.model.charAt(0).toUpperCase() + selected.model.slice(1)
    reason = `${label} has the highest R² (${selected.r2.toFixed(2)}), ${gap.toFixed(2)} above linear.`
  }

  return { selected: selected.model, reason, rows }
}

/** Formats an install/download count for forecast copy. */
export function formatForecastValue(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return NUMBER_FORMAT.format(Math.round(value))
}

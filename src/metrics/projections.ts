import regression from 'regression'
import { DataPoint } from '../types/schema'

export type RegressionModel = 'linear' | 'exponential' | 'polynomial'

export interface ProjectionResult {
  model: RegressionModel
  r2: number
  points: { ts: number; value: number }[]
  equation: string
}

/** Every regression model the app can fit, in display order. */
export const REGRESSION_MODELS: readonly RegressionModel[] = [
  'linear',
  'exponential',
  'polynomial',
]

const MIN_DATA_POINTS = 3

/**
 * A fitted regression curve, independent of any future timestamps.
 *
 * `forecastCone` needs the curve itself — residuals, the prediction at an
 * arbitrary index, and the input samples — not just the future points that
 * `computeProjection` renders. Both therefore share `fitSamples`, so a cone and
 * a projection line can never disagree about the same model.
 */
export interface FittedModel {
  model: RegressionModel
  /** Coefficient of determination, clamped to a finite number (1 when undefined). */
  r2: number
  /** Human-readable fitted equation, e.g. `y = 12.5x + 90`. */
  equation: string
  /** Number of samples the curve was fitted on. */
  sampleSize: number
  /** Sample indices the curve was fitted on, ascending. */
  xs: number[]
  /** Sample values matching `xs`, in the same order. */
  ys: number[]
  /** Raw prediction at index `x` (0 = first sample). Not clamped at zero. */
  predict(x: number): number
}

/**
 * Fits one regression model on `(x, y)` pairs.
 *
 * @returns The fitted curve, or `null` when there are fewer than three points
 * (a line through two points explains everything and forecasts nothing).
 */
export function fitSamples(
  samples: readonly (readonly [number, number])[],
  model: RegressionModel,
): FittedModel | null {
  if (samples.length < MIN_DATA_POINTS) return null

  const regressionInput: [number, number][] = samples.map(([x, y]) => [x, y])
  const options = { precision: 6 }
  let result: ReturnType<typeof regression.linear>

  if (model === 'linear') {
    result = regression.linear(regressionInput, options)
  } else if (model === 'exponential') {
    result = regression.exponential(regressionInput, options)
  } else {
    result = regression.polynomial(regressionInput, { ...options, order: 2 })
  }

  return {
    model,
    r2: isNaN(result.r2) ? 1 : result.r2,
    equation: result.string,
    sampleSize: samples.length,
    xs: regressionInput.map(([x]) => x),
    ys: regressionInput.map(([, y]) => y),
    predict: (x: number) => result.predict(x)[1],
  }
}

/**
 * Fits a regression model to a value extracted from each `DataPoint`.
 * The sample index (`0…n-1`) is the regression's x axis, so predictions are
 * expressed in collection intervals rather than milliseconds.
 */
export function fitModel(
  data: readonly DataPoint[],
  model: RegressionModel,
  getValue: (point: DataPoint) => number = (p) => p.marketplace.installs,
): FittedModel | null {
  return fitSamples(
    data.map((point, index) => [index, getValue(point)] as const),
    model,
  )
}

/**
 * Mean interval between consecutive samples, in milliseconds.
 *
 * Falls back to one day when the series is too short or its timestamps are
 * unusable, so a forecast always has a time base to multiply.
 */
export function sampleIntervalMs(data: readonly DataPoint[]): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000
  if (data.length < 2) return MS_PER_DAY

  const firstMs = Date.parse(data[0].ts)
  const lastMs = Date.parse(data[data.length - 1].ts)
  const span = lastMs - firstMs
  if (!Number.isFinite(span) || span <= 0) return MS_PER_DAY

  return span / (data.length - 1)
}

/**
 * Fits a regression model to a time series extracted from DataPoint[].
 * Returns projected values for the next `daysAhead` days, or null if insufficient data.
 * @param getValue - Function to extract the numeric value from each DataPoint (default: marketplace.installs)
 */
export function computeProjection(
  data: DataPoint[],
  model: RegressionModel,
  daysAhead: number,
  getValue: (point: DataPoint) => number = (p) => p.marketplace.installs,
): ProjectionResult | null {
  const fitted = fitModel(data, model, getValue)
  if (!fitted) return null

  const lastTs = new Date(data[data.length - 1].ts).getTime()
  const msPerPoint = daysAhead > 0 && data.length > 1
    ? (new Date(data[data.length - 1].ts).getTime() - new Date(data[0].ts).getTime()) / (data.length - 1)
    : 24 * 60 * 60 * 1000

  const projectedPoints: { ts: number; value: number }[] = []
  const totalFuturePoints = Math.max(1, Math.round((daysAhead * 24 * 60 * 60 * 1000) / msPerPoint))

  for (let step = 1; step <= totalFuturePoints; step++) {
    const xIndex = data.length - 1 + step
    const predictedValue = fitted.predict(xIndex)
    const ts = lastTs + step * msPerPoint
    projectedPoints.push({ ts, value: Math.max(0, predictedValue) })
  }

  return {
    model,
    r2: fitted.r2,
    points: projectedPoints,
    equation: fitted.equation,
  }
}

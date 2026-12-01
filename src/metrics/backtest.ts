import type { DataPoint } from '../types/schema'
import { fitSamples, type RegressionModel } from './projections'
import { MS_PER_DAY } from './stats'

/**
 * Forecast backtest (P5-03, P0 §5.7).
 *
 * A forecast is only worth reading if it has been right before. The backtest
 * fits the model on history up to `BACKTEST.windowDays` ago, predicts the
 * samples it never saw, and reports the typical error in installs and percent.
 *
 * It is deliberately hidden when there is not enough history: a "typical error"
 * computed from two predictions would be worse than no number at all.
 */

/** Backtest configuration, in one place (P0 §5.11). */
export const BACKTEST = Object.freeze({
  /** Length of the hold-out window, in days. */
  windowDays: 30,
  /** Minimum training samples — a line through three points is not a model. */
  minTrainingSamples: 5,
  /** Minimum hold-out samples that must be predicted. */
  minHoldoutSamples: 3,
})

export interface BacktestResult {
  model: RegressionModel
  /** Mean absolute error, in installs. */
  mae: number
  /** Mean absolute percentage error, e.g. `0.08` for ±8 %; `null` at a zero baseline. */
  mape: number | null
  /** Samples the model was fitted on. */
  trainingSize: number
  /** Held-out samples that were compared against the prediction. */
  sampleSize: number
  /** Length of the hold-out window, in days. */
  windowDays: number
}

/**
 * Backtests `model` by fitting on everything up to `windowDays` before the latest
 * sample and predicting the rest.
 *
 * @param getValue - Value extractor; defaults to Marketplace installs.
 * @returns `null` when either side of the split is too small to be meaningful.
 */
export function backtestForecast(
  data: readonly DataPoint[],
  model: RegressionModel = 'linear',
  getValue: (point: DataPoint) => number = (point) => point.marketplace.installs,
  windowDays: number = BACKTEST.windowDays,
): BacktestResult | null {
  const samples = data
    .map((point, index) => ({
      index,
      ms: Date.parse(point.ts),
      value: getValue(point),
    }))
    .filter((sample) => Number.isFinite(sample.ms) && Number.isFinite(sample.value))
    .sort((a, b) => a.ms - b.ms)

  if (samples.length === 0) return null

  const lastMs = samples[samples.length - 1].ms
  const cutoffMs = lastMs - windowDays * MS_PER_DAY
  const training = samples.filter((sample) => sample.ms <= cutoffMs)
  const holdout = samples.filter((sample) => sample.ms > cutoffMs)

  if (
    training.length < BACKTEST.minTrainingSamples ||
    holdout.length < BACKTEST.minHoldoutSamples
  ) {
    return null
  }

  // Training samples are a time-ordered prefix of the series, so the original
  // sample index stays a valid regression x for every held-out point.
  const fitted = fitSamples(
    training.map((sample) => [sample.index, sample.value] as const),
    model,
  )
  if (!fitted) return null

  let absoluteErrorSum = 0
  let percentageErrorSum = 0
  let percentageSamples = 0

  for (const sample of holdout) {
    const predicted = fitted.predict(sample.index)
    const absoluteError = Math.abs(sample.value - predicted)
    absoluteErrorSum += absoluteError
    if (sample.value > 0) {
      percentageErrorSum += absoluteError / sample.value
      percentageSamples += 1
    }
  }

  return {
    model,
    mae: absoluteErrorSum / holdout.length,
    mape: percentageSamples > 0 ? percentageErrorSum / percentageSamples : null,
    trainingSize: training.length,
    sampleSize: holdout.length,
    windowDays,
  }
}

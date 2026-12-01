import { DataPoint } from '../types/schema'
import { computeVelocity } from './velocity'
import { computeAcceleration } from './acceleration'
import { mean } from './stats'

// Re-exported so the existing imports (`momentum.internal.test.ts`) keep working
// while the implementation lives in the shared `stats` module.
export { mean } from './stats'

export function signedNormalize(values: number[]): number[] {
  if (values.length === 0) return []
  const maxAbs = Math.max(...values.map(Math.abs), 1)
  return values.map(v => v / maxAbs)
}

/**
 * Computes a momentum score for an extension based on recent metrics.
 * Positive = growing, negative = declining, near-zero = flat.
 * Returns a value in the range [-1, 1].
 *
 * @param data - Time series in collection order.
 * @param nowMs - Reference "wall clock" instant used for the recency factor.
 *   Defaults to `Date.now()`; tests inject a fixed value so the output is
 *   deterministic. Only the recency term depends on it — every other term is
 *   derived from `data` alone.
 */
export function computeMomentum(data: DataPoint[], nowMs: number = Date.now()): number {
  if (data.length <= 1) return 0

  const window = Math.min(7, data.length)
  const velocity = computeVelocity(data)
  const acceleration = computeAcceleration(velocity)

  const recentVelocity = velocity.slice(-window)
  const recentAcceleration = acceleration.slice(-window)

  // If all velocity values are zero (flat data), return 0
  if (recentVelocity.every(v => v === 0)) return 0

  const normalizedVelocity = signedNormalize(recentVelocity)
  const normalizedAcceleration = signedNormalize(recentAcceleration)

  const meanVelocityScore = mean(normalizedVelocity)
  const meanAccelerationScore = mean(normalizedAcceleration)

  const lastTs = new Date(data[data.length - 1].ts).getTime()
  const referenceMs = Number.isFinite(nowMs) ? nowMs : Date.now()
  const daysSinceLastPoint = (referenceMs - lastTs) / (1000 * 60 * 60 * 24)
  const recencyFactor = Math.max(0, Math.min(1, 1 - daysSinceLastPoint / 30))

  const rawScore =
    0.5 * meanVelocityScore +
    0.3 * meanAccelerationScore +
    0.2 * recencyFactor

  // Return signed score in [-1, 1] range
  return Math.max(-1, Math.min(1, rawScore))
}
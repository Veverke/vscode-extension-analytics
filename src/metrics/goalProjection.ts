import type { DataPoint } from '../types/schema'
import {
  computeForecastCone,
  forecastSamples,
  type ConfidenceLevel,
  type ForecastCone,
  type ForecastConfidence,
  type ForecastMetric,
} from './forecastCone'
import type { RegressionModel } from './projections'

/**
 * Goal achievement predictor (P5-02, P0 §5.7).
 *
 * Given a target, it answers "when will installs reach it?" by searching the
 * forecast cone day by day — never by solving an equation, because the cone
 * already applies the small-sample rules (widening, caps, low-confidence flag)
 * that a closed-form solution would bypass.
 *
 * Best and worst case are the cone's own band edges, so the ETA range and the
 * shaded chart can never contradict each other. An unreachable goal returns
 * `reachable: false` plus the highest value the forecast reaches — never a
 * misleading date.
 */

/** A persisted goal. Versioned so a future shape change can migrate safely. */
export interface Goal {
  /** Persisted schema version (P0 decision: versioned from the first writer). */
  version: 1
  metric: ForecastMetric
  target: number
  /** Optional deadline the goal should be met by (ISO 8601). */
  targetDate?: string
}

/** Goal bounds, in one place so the editor and the predictor agree. */
export const GOAL_LIMITS = Object.freeze({
  /** Smallest target a goal may have. */
  minTarget: 1,
  /** Search window: 24 months, matching the cone's horizon cap. */
  maxHorizonDays: 730,
  /** Same window in months, for user-facing copy. */
  maxHorizonMonths: 24,
})

export interface GoalProjection {
  goal: Goal
  /** Cone the dates were read from — reused by the chart so both agree. */
  cone: ForecastCone
  /** Metric value at the latest collected sample. */
  currentValue: number
  model: RegressionModel
  confidence: ForecastConfidence
  /** True when the target is reached inside the 24-month horizon. */
  reachable: boolean
  /** ISO instant the expected line crosses the target; `null` when unreachable. */
  estimatedDate: string | null
  /** Whole days from the latest sample to `estimatedDate`; `null` when unreachable. */
  daysRemaining: number | null
  /** ISO instant the optimistic (upper) band crosses the target. */
  bestCaseDate: string | null
  /** ISO instant the pessimistic (lower) band crosses the target. */
  worstCaseDate: string | null
  /** Highest value the expected line reaches inside the horizon. */
  maxProjected: number
  /** `null` when the goal has no deadline or is unreachable. */
  onTime: boolean | null
}

export interface GoalProjectionInput {
  goal: Goal
  data: readonly DataPoint[]
  /** Confidence level the bands are computed at; defaults to `80`. */
  level?: ConfidenceLevel
  /** Model override; defaults to the cone's `linear`. */
  model?: RegressionModel
}

/**
 * Predicts when a goal will be reached.
 *
 * @returns `null` when the series cannot be fitted (fewer than three samples).
 */
export function computeGoalProjection(input: GoalProjectionInput): GoalProjection | null {
  const { goal } = input
  const cone = computeForecastCone({
    data: input.data,
    metric: goal.metric,
    level: input.level,
    model: input.model,
    horizonDays: GOAL_LIMITS.maxHorizonDays,
  })
  if (!cone) return null

  const samples = forecastSamples(input.data, goal.metric)
  const currentValue = samples.length > 0 ? samples[samples.length - 1].value : 0
  const latestMs = samples.length > 0 ? samples[samples.length - 1].ms : 0

  const maxProjected = cone.points.reduce(
    (max, point) => Math.max(max, point.expected),
    currentValue,
  )

  // Already there: report the latest sample instead of a bogus future date.
  if (currentValue >= goal.target) {
    const reachedAt = new Date(latestMs).toISOString()
    return finish(goal, cone, currentValue, maxProjected, {
      reachable: true,
      estimatedDate: reachedAt,
      daysRemaining: 0,
      bestCaseDate: reachedAt,
      worstCaseDate: reachedAt,
    })
  }

  const estimated = cone.points.find((point) => point.expected >= goal.target) ?? null
  const best = cone.points.find((point) => point.upper >= goal.target) ?? null
  const worst = cone.points.find((point) => point.lower >= goal.target) ?? null

  return finish(goal, cone, currentValue, maxProjected, {
    reachable: estimated !== null,
    estimatedDate: estimated ? new Date(estimated.ms).toISOString() : null,
    daysRemaining: estimated ? estimated.day : null,
    bestCaseDate: best ? new Date(best.ms).toISOString() : null,
    worstCaseDate: worst ? new Date(worst.ms).toISOString() : null,
  })
}

/** Assembles the projection and evaluates the optional deadline. */
function finish(
  goal: Goal,
  cone: ForecastCone,
  currentValue: number,
  maxProjected: number,
  dates: Pick<
    GoalProjection,
    'reachable' | 'estimatedDate' | 'daysRemaining' | 'bestCaseDate' | 'worstCaseDate'
  >,
): GoalProjection {
  const deadlineMs = goal.targetDate ? Date.parse(goal.targetDate) : NaN
  const estimatedMs = dates.estimatedDate ? Date.parse(dates.estimatedDate) : NaN
  const onTime =
    dates.reachable && Number.isFinite(deadlineMs) && Number.isFinite(estimatedMs)
      ? estimatedMs <= deadlineMs
      : null

  return {
    goal,
    cone,
    currentValue,
    model: cone.model,
    confidence: cone.confidence,
    reachable: dates.reachable,
    estimatedDate: dates.estimatedDate,
    daysRemaining: dates.daysRemaining,
    bestCaseDate: dates.bestCaseDate,
    worstCaseDate: dates.worstCaseDate,
    maxProjected,
    onTime,
  }
}

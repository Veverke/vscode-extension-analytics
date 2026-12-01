import type { Kpi } from '../../types/analytics'
import type { ForecastCone, ForecastModelComparison } from '../../metrics/forecastCone'
import { formatForecastValue } from '../../metrics/forecastCone'
import { GOAL_LIMITS, type GoalProjection } from '../../metrics/goalProjection'

/**
 * Pure builder for the Forecasting workspace KPI strip (P5).
 *
 * Answers "where am I headed?" with the expected value at the chosen horizon,
 * the width of the band around it, how far the model can be trusted, which
 * model produced it, and — when a goal exists — when the target is expected.
 *
 * Cards whose input does not exist are omitted, never filled with a
 * fabricated zero: no goal means no goal card.
 */

/** Capitalised model name, e.g. `Exponential`. */
function modelLabel(model: string): string {
  return model.charAt(0).toUpperCase() + model.slice(1)
}

/** `2027-03-01T00:00:00.000Z` → `2027-03-01`. */
function isoDay(iso: string): string {
  return iso.slice(0, 10)
}

function horizonLabel(months: number): string {
  return months === 1 ? 'in 1 month' : `in ${months} months`
}

export interface ForecastKpiInput {
  cone: ForecastCone
  /** Model comparison that produced `cone.model`; `null` when it could not run. */
  comparison: ForecastModelComparison | null
  /** Projection for the stored goal; `null` when there is no goal. */
  projection: GoalProjection | null
  /** Selected horizon in months (the control's value). */
  horizonMonths: number
}

/** Builds the Forecasting KPI strip (at most five cards). */
export function buildForecastKpis({
  cone,
  comparison,
  projection,
  horizonMonths,
}: ForecastKpiInput): Kpi[] {
  const kpis: Kpi[] = [
    {
      id: 'expectedInstalls',
      label: 'Expected installs',
      value: formatForecastValue(cone.expectedAtHorizon),
      delta: horizonLabel(horizonMonths),
      deltaTone: 'neutral',
      tooltip:
        'Where the fitted model puts the install count at the end of the selected horizon, assuming the collected trend continues.',
      measure: 'forecastExpected',
    },
    {
      id: 'forecastRange',
      label: `${cone.level}% range`,
      value: `${formatForecastValue(cone.lowerAtHorizon)} – ${formatForecastValue(cone.upperAtHorizon)}`,
      delta: 'confidence band at the horizon',
      deltaTone: 'neutral',
      tooltip:
        'The range the forecast could plausibly land in at the selected confidence level. A wide band means the trend alone does not pin the future down.',
      measure: 'forecastCone',
    },
    {
      id: 'forecastConfidence',
      label: 'R²',
      value: cone.r2.toFixed(2),
      delta: cone.confidence === 'low' ? 'low confidence' : 'high confidence',
      deltaTone: cone.confidence === 'low' ? 'negative' : 'positive',
      tooltip:
        'Share of the collected install variation the fitted model explains. Below 0.3 the forecast is labelled low confidence.',
      measure: 'forecastConfidence',
    },
    {
      id: 'forecastModel',
      label: 'Model',
      value: modelLabel(cone.model),
      delta: comparison
        ? `${comparison.rows.length} models compared`
        : 'fitted on the selected range',
      deltaTone: 'neutral',
      tooltip:
        'Curve the forecast is drawn from. Linear wins near-ties (R² gap under 0.02) because it extrapolates most stably.',
      measure: 'forecastModel',
    },
  ]

  if (projection) {
    const reachable = projection.reachable && projection.estimatedDate !== null
    kpis.push({
      id: 'goalEta',
      label: 'Goal ETA',
      value: reachable ? isoDay(projection.estimatedDate as string) : 'Not reachable',
      delta: reachable
        ? `target ${formatForecastValue(projection.goal.target)}`
        : `inside ${GOAL_LIMITS.maxHorizonMonths} months`,
      deltaTone: reachable
        ? projection.onTime === false
          ? 'negative'
          : 'positive'
        : 'negative',
      tooltip:
        'First day the forecast expects the stored goal to be reached, with best/worst case from the confidence band. Unreachable goals never show a date.',
      measure: 'goalEta',
    })
  }

  return kpis.slice(0, 5)
}

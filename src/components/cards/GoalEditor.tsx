import { useId, useState } from 'react'
import MeasureTooltip from '../annotations/MeasureTooltip'
import {
  FORECAST_METRIC_LABELS,
  formatForecastValue,
  type ForecastMetric,
} from '../../metrics/forecastCone'
import { GOAL_LIMITS, type Goal, type GoalProjection } from '../../metrics/goalProjection'

/**
 * Goal achievement predictor (P5-05, L2).
 *
 * Owns the Goal Editor: pick the metric, type a target, optionally set a
 * deadline, and read back the projected date plus its best/worst cases. The
 * component is presentational — the workspace owns `useGoals` and the
 * projection, so the same numbers feed the chart and the KPI strip.
 */

/** Metric options in display order. */
const METRIC_OPTIONS: readonly ForecastMetric[] = ['marketplaceInstalls', 'totalDownloads']

/** `2027-03-01T00:00:00.000Z` → `2027-03-01`. */
function isoDay(iso: string): string {
  return iso.slice(0, 10)
}

interface Props {
  goal: Goal | null
  /** Projection for `goal`; `null` when the history cannot be fitted. */
  projection: GoalProjection | null
  onSave: (goal: Goal) => void
  onClear: () => void
}

export default function GoalEditor({ goal, projection, onSave, onClear }: Props) {
  const metricId = useId()
  const targetId = useId()
  const dateId = useId()

  const [metric, setMetric] = useState<ForecastMetric>(goal?.metric ?? 'marketplaceInstalls')
  const [target, setTarget] = useState(goal ? String(goal.target) : '')
  const [deadline, setDeadline] = useState(goal?.targetDate ? isoDay(goal.targetDate) : '')
  const [error, setError] = useState<string | null>(null)

  // Keep the form in sync when the stored goal changes (save, clear, or a
  // different extension) without an effect that would clobber typing.
  const [syncedGoal, setSyncedGoal] = useState<Goal | null>(goal)
  if (syncedGoal !== goal) {
    setSyncedGoal(goal)
    setMetric(goal?.metric ?? 'marketplaceInstalls')
    setTarget(goal ? String(goal.target) : '')
    setDeadline(goal?.targetDate ? isoDay(goal.targetDate) : '')
    setError(null)
  }

  const handleSave = () => {
    const parsed = Number(target)
    if (!target.trim() || !Number.isFinite(parsed) || parsed < GOAL_LIMITS.minTarget) {
      setError(`Enter a target of ${GOAL_LIMITS.minTarget} or more.`)
      return
    }

    // `type="date"` yields either an empty value or a valid ISO date, so an
    // unparsable deadline is simply dropped instead of blocking the save.
    const deadlineMs = deadline.trim()
      ? Date.parse(`${deadline}T00:00:00.000Z`)
      : Number.NaN

    setError(null)
    const next: Goal = {
      version: 1,
      metric,
      target: Math.round(parsed),
      ...(Number.isFinite(deadlineMs)
        ? { targetDate: new Date(deadlineMs).toISOString() }
        : {}),
    }
    onSave(next)
  }

  return (
    <div className="goal-editor">
      <div className="goal-editor__form">
        <div className="goal-editor__field">
          <div className="goal-editor__label-row">
            <label className="goal-editor__label" htmlFor={metricId}>
              Track
            </label>
            <MeasureTooltip measure="goalTarget" />
          </div>
          <select
            id={metricId}
            className="goal-editor__input"
            value={metric}
            onChange={(event) => setMetric(event.target.value as ForecastMetric)}
          >
            {METRIC_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {FORECAST_METRIC_LABELS[option]}
              </option>
            ))}
          </select>
        </div>

        <div className="goal-editor__field">
          <label className="goal-editor__label" htmlFor={targetId}>
            Target
          </label>
          <input
            id={targetId}
            className="goal-editor__input"
            type="number"
            min={GOAL_LIMITS.minTarget}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </div>

        <div className="goal-editor__field">
          <label className="goal-editor__label" htmlFor={dateId}>
            Deadline (optional)
          </label>
          <input
            id={dateId}
            className="goal-editor__input"
            type="date"
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </div>

        <div className="goal-editor__actions">
          <button type="button" className="btn btn--sm" onClick={handleSave}>
            Save goal
          </button>
          <button
            type="button"
            className="btn btn--sm goal-editor__clear"
            disabled={!goal}
            onClick={onClear}
          >
            Clear goal
          </button>
        </div>
      </div>

      {error && (
        <p className="goal-editor__error" role="alert">
          {error}
        </p>
      )}

      {goal && !projection && (
        <p role="status" className="goal-editor__outcome">
          Not enough collected history to project this goal yet — at least 3 samples are needed.
        </p>
      )}

      {projection && (
        <div className="goal-editor__outcome" data-reachable={projection.reachable}>
          {projection.reachable && projection.estimatedDate ? (
            <>
              <p>
                Expected to reach {formatForecastValue(projection.goal.target)} on{' '}
                <strong>{isoDay(projection.estimatedDate)}</strong>
                {projection.daysRemaining !== null && (
                  <> (in {projection.daysRemaining.toLocaleString('en-US')} days)</>
                )}
                , between{' '}
                <time>{projection.bestCaseDate ? isoDay(projection.bestCaseDate) : '—'}</time> and{' '}
                <time>{projection.worstCaseDate ? isoDay(projection.worstCaseDate) : '—'}</time> at
                the {projection.cone.level}% confidence level.
              </p>
              <p className="goal-editor__meta">
                Model {projection.model} · progress{' '}
                {Math.round(Math.min(100, (projection.currentValue / projection.goal.target) * 100))}
                % of the target
                {projection.confidence === 'low' && (
                  <span className="goal-editor__badge">Low confidence forecast</span>
                )}
              </p>
            </>
          ) : (
            <>
              <p>
                Not reachable within {GOAL_LIMITS.maxHorizonMonths} months: the forecast peaks
                at {formatForecastValue(projection.maxProjected)} against a target of{' '}
                {formatForecastValue(projection.goal.target)}.
              </p>
              <p className="goal-editor__meta">
                Model {projection.model} · raise the pace or lower the target to make it reachable.
              </p>
            </>
          )}

          {projection.onTime !== null && (
            <p
              className="goal-editor__deadline"
              data-on-time={projection.onTime ? 'true' : 'false'}
              role="status"
            >
              {projection.onTime
                ? `On track for the deadline of ${isoDay(projection.goal.targetDate ?? '')}.`
                : `The forecast misses the deadline of ${isoDay(projection.goal.targetDate ?? '')}.`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

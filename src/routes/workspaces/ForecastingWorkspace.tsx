import { useMemo, useState } from 'react'
import { useExtensionWorkspace } from '../../contexts/ExtensionWorkspaceContext'
import { useFilteredData } from '../../hooks/useFilteredData'
import { useGoals } from '../../hooks/useGoals'
import ForecastConeChart from '../../components/charts/ForecastConeChart'
import GoalProjectionChart from '../../components/charts/GoalProjectionChart'
import GoalEditor from '../../components/cards/GoalEditor'
import ModelComparisonTable from '../../components/cards/ModelComparisonTable'
import ProjectionSummary from '../../components/cards/ProjectionSummary'
import CollapsibleSection from '../../components/ui/CollapsibleSection'
import EmptyState from '../../components/ui/EmptyState'
import KpiStrip from '../../components/ui/KpiStrip'
import SectionCard from '../../components/ui/SectionCard'
import WorkspaceShell from '../../components/ui/WorkspaceShell'
import {
  compareForecastModels,
  computeForecastCone,
  FORECAST_THRESHOLDS,
  formatForecastValue,
  type ConfidenceLevel,
} from '../../metrics/forecastCone'
import { BACKTEST, backtestForecast } from '../../metrics/backtest'
import { computeGoalProjection, GOAL_LIMITS } from '../../metrics/goalProjection'
import { buildForecastKpis } from './forecastKpis'
import {
  buildDataTable,
  formatTableCount,
  formatTableDate,
} from '../../utils/chartTables'

/** Horizon control bounds, in months (1–24 = the documented 24-month cap). */
const MIN_HORIZON_MONTHS = 1
const MAX_HORIZON_MONTHS = FORECAST_THRESHOLDS.maxHorizonDays / 30

/** Clamps the horizon control; an unparsable value keeps the minimum. */
function clampHorizonMonths(value: number): number {
  if (!Number.isFinite(value)) return MIN_HORIZON_MONTHS
  return Math.round(Math.min(MAX_HORIZON_MONTHS, Math.max(MIN_HORIZON_MONTHS, value)))
}

/**
 * Forecasting workspace — "Where am I headed?" (P0 §5.5, P5).
 *
 * L1: KPI strip (expected installs, band, R², model, goal ETA) and the primary
 *     install forecast cone with its 50/80/95 % confidence toggle and horizon
 *     control. That control moved here from Growth in this phase.
 * L2: model comparison (why this curve), goal predictor (editor + projection
 *     chart), and the 30-day backtest that calibrates trust.
 * L3: methodology — fitted equation, residual standard error, sample size,
 *     selection reason, assumptions — plus the linear/exponential summary.
 *
 * Every number is fitted on the range-filtered history and measured to the
 * latest collected sample, so a paused collector never produces empty charts.
 */
export default function ForecastingWorkspace() {
  const { extension, data, range } = useExtensionWorkspace()
  const filteredData = useFilteredData(data, range)

  const [horizonMonths, setHorizonMonths] = useState(12)
  const [level, setLevel] = useState<ConfidenceLevel>(80)

  const horizonDays = Math.min(
    FORECAST_THRESHOLDS.maxHorizonDays,
    clampHorizonMonths(horizonMonths) * 30,
  )

  const comparison = useMemo(
    () => compareForecastModels({ data: filteredData, horizonDays, level }),
    [filteredData, horizonDays, level],
  )
  const model = comparison?.selected ?? 'linear'

  const cone = useMemo(
    () => computeForecastCone({ data: filteredData, model, level, horizonDays }),
    [filteredData, model, level, horizonDays],
  )

  const backtest = useMemo(() => backtestForecast(filteredData, model), [filteredData, model])

  const { goal, saveGoal, clearGoal } = useGoals(extension.id)

  const projection = useMemo(
    () => (goal ? computeGoalProjection({ goal, data: filteredData, level, model }) : null),
    [goal, filteredData, level, model],
  )

  const kpis = useMemo(
    () =>
      cone
        ? buildForecastKpis({ cone, comparison, projection, horizonMonths: horizonDays / 30 })
        : [],
    [cone, comparison, projection, horizonDays],
  )

  const currentInstalls = filteredData[filteredData.length - 1]?.marketplace.installs ?? 0

  // Goal projection table: the chart's own cone sampled at 30-day steps, so the
  // rows stay readable while covering up to the 24-month horizon (P9-05).
  const goalTable = goal
    ? buildDataTable(
        'Goal projection',
        [
          { key: 'date', label: 'Date' },
          { key: 'expected', label: 'Expected installs', align: 'end' },
          { key: 'lower', label: 'Lower band', align: 'end' },
          { key: 'upper', label: 'Upper band', align: 'end' },
        ],
        (projection?.cone.points ?? [])
          .filter((point) => point.day % 30 === 0)
          .map((point) => [
            formatTableDate(new Date(point.ms).toISOString()),
            formatTableCount(point.expected),
            formatTableCount(point.lower),
            formatTableCount(point.upper),
          ])
      )
    : undefined

  if (!cone) {
    return (
      <WorkspaceShell>
        <SectionCard title="Install forecast">
          <EmptyState
            icon="🔮"
            title="Not enough history to forecast"
            description={`A forecast needs at least 3 collected samples; this range has ${filteredData.length}. Widen the range or wait for the next collector run.`}
          />
        </SectionCard>
      </WorkspaceShell>
    )
  }

  return (
    <WorkspaceShell>
      <KpiStrip kpis={kpis} ariaLabel="Forecast key metrics" />

      <SectionCard
        title="Install forecast"
        measure="forecastCone"
        description="Collected installs, the fitted expectation, and the confidence band. The band widens with the horizon because a trend says less about next year than about tomorrow."
        actions={
          <div className="projection-controls">
            <label className="projection-label" htmlFor="forecast-horizon">
              Projection horizon (months):
            </label>
            <input
              id="forecast-horizon"
              className="projection-input"
              type="number"
              min={MIN_HORIZON_MONTHS}
              max={MAX_HORIZON_MONTHS}
              value={horizonMonths}
              onChange={(event) => setHorizonMonths(clampHorizonMonths(Number(event.target.value)))}
            />
            <button
              type="button"
              className="projection-reset-btn"
              onClick={() => setHorizonMonths(12)}
            >
              Reset
            </button>
          </div>
        }
      >
        <ForecastConeChart
          cone={cone}
          history={filteredData}
          level={level}
          onLevelChange={setLevel}
        />
      </SectionCard>

      <SectionCard
        title="Model comparison"
        measure="forecastModel"
        description={`All three models fitted on the same ${cone.sampleSize} samples, ranked by R².`}
      >
        {comparison ? (
          <ModelComparisonTable comparison={comparison} />
        ) : (
          <p role="status">No model could be fitted to this history yet.</p>
        )}
      </SectionCard>

      <SectionCard
        title="Goal projection"
        measure="goalEta"
        description="Set a target and see when the forecast expects to reach it — with the optimistic and pessimistic dates from the confidence band."
        dataTable={goalTable}
      >
        <GoalEditor goal={goal} projection={projection} onSave={saveGoal} onClear={clearGoal} />
        {projection && <GoalProjectionChart projection={projection} history={filteredData} />}
      </SectionCard>

      <SectionCard
        title="Backtest"
        measure="forecastBacktest"
        description={`The selected model fitted on everything up to ${BACKTEST.windowDays} days before the latest point, then compared with what actually happened.`}
      >
        {backtest ? (
          <div className="forecast-backtest">
            <p className="forecast-backtest__headline">
              Typical error: ±{formatForecastValue(backtest.mae)} installs
              {backtest.mape !== null && <> (±{(backtest.mape * 100).toFixed(1)}%)</>}
            </p>
            <p className="forecast-backtest__meta">
              {backtest.model} model · fitted on {backtest.trainingSize} samples · compared with{' '}
              {backtest.sampleSize} held-out samples over the last {backtest.windowDays} days.
            </p>
          </div>
        ) : (
          <EmptyState
            title="Not enough history to backtest"
            description={`A backtest needs at least ${BACKTEST.minTrainingSamples} samples before the hold-out window and ${BACKTEST.minHoldoutSamples} inside it, so no error is reported rather than a misleading one.`}
          />
        )}
      </SectionCard>

      <CollapsibleSection title="Methodology">
        <div className="forecast-methodology">
          <h3>How this forecast is built</h3>
          <ul className="forecast-methodology__facts">
            <li>
              <span>Fitted equation</span>
              <code>{cone.equation}</code>
            </li>
            <li>
              <span>R²</span>
              <code>{cone.r2.toFixed(3)}</code>
            </li>
            <li>
              <span>Residual standard error</span>
              <code>{formatForecastValue(cone.residualStandardError)}</code>
            </li>
            <li>
              <span>Samples</span>
              <code>{cone.sampleSize}</code>
            </li>
            <li>
              <span>Horizon</span>
              <code>{cone.horizonDays} days</code>
            </li>
            <li>
              <span>Confidence level</span>
              <code>{cone.level}%</code>
            </li>
          </ul>
          {comparison && <p className="forecast-methodology__reason">{comparison.reason}</p>}
          <p>
            A forecast continues the trend of the selected range; it is not a causal prediction.
            Releases, marketing, and Marketplace ranking changes are not in the model, so it cannot
            anticipate them.
          </p>
          <p>
            The band is a prediction interval: it widens with the distance from the collected
            history and with the chosen confidence level. It is clamped at zero, never excludes the
            expected line, and horizons stop at {FORECAST_THRESHOLDS.maxHorizonDays} days (
            {GOAL_LIMITS.maxHorizonDays / 30} months) so the model cannot extrapolate without limit.
          </p>
          {cone.confidence === 'low' && (
            <p className="forecast-methodology__warning">
              This forecast is low confidence: {cone.warnings.join(' ')}
            </p>
          )}
          {filteredData.length < FORECAST_THRESHOLDS.minSampleSize && (
            <p className="forecast-methodology__warning">
              Fewer than {FORECAST_THRESHOLDS.minSampleSize} samples are in the selected range;
              widen the range for a better-supported fit.
            </p>
          )}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Linear vs exponential summary">
        <ProjectionSummary
          data={filteredData}
          projectionMonths={horizonDays / 30}
          currentInstalls={currentInstalls}
        />
      </CollapsibleSection>
    </WorkspaceShell>
  )
}


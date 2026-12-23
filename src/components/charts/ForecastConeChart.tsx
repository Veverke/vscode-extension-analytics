import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DataPoint } from '../../types/schema'
import {
  FORECAST_LEVELS,
  type ConfidenceLevel,
  type ForecastCone,
} from '../../metrics/forecastCone'
import ChartDataTable from '../ui/ChartDataTable'
import { buildDataTable, formatTableCount, formatTableDate } from '../../utils/chartTables'
import { formatDate } from '../../utils/normalize'
import MaxValueLine from './MaxValueLine'

/**
 * Install forecast cone (P5-05, L1 primary chart).
 *
 * History is drawn as a solid line, the fitted expectation as a dashed line,
 * and the confidence band as a shaded area that widens with the horizon. The
 * band is built from two stacked areas (`lower` + `band = upper − lower`)
 * because SVG has no native "range" mark; stacking keeps the lower edge exact.
 *
 * The component owns no state beyond presentation: the level is a controlled
 * prop, and every number comes from the cone the workspace computed.
 */

/** Shown instead of a chart when there is nothing to fit. */
export const FORECAST_CONE_EMPTY_MESSAGE =
  'Not enough collected history to fit a forecast — at least 3 samples are required.'

/** Accessible name of the confidence-level control group. */
export const CONFIDENCE_LEVEL_LABEL = 'Confidence level'

/** One chart row: history and forecast share the time axis. */
export interface ForecastConeRow {
  ts: number
  actual: number | null
  expected: number | null
  lower: number | null
  /** `upper − lower`, stacked on top of `lower` to draw the band. */
  band: number | null
}

/** Metric value of one sample, mirroring `metricValue` for the chart's needs. */
function historyValue(cone: ForecastCone, point: DataPoint): number {
  const installs = point.marketplace?.installs ?? 0
  if (cone.metric === 'marketplaceInstalls') return installs
  const downloads = point.openVsx?.downloads
  return installs + (typeof downloads === 'number' && Number.isFinite(downloads) ? downloads : 0)
}

/**
 * Builds the chart rows: the collected history first, then the cone.
 * The last history row also carries the first expected value so the dashed
 * line starts where the solid one ends instead of hanging in space.
 */
export function buildForecastConeRows(
  cone: ForecastCone,
  history: readonly DataPoint[],
): ForecastConeRow[] {
  const rows: ForecastConeRow[] = []
  for (const point of history) {
    const ts = Date.parse(point.ts)
    if (!Number.isFinite(ts)) continue
    const value = historyValue(cone, point)
    if (!Number.isFinite(value)) continue
    rows.push({ ts, actual: value, expected: null, lower: null, band: null })
  }

  const lastHistory = rows[rows.length - 1]
  if (lastHistory) {
    lastHistory.expected = lastHistory.actual
    lastHistory.lower = lastHistory.actual
    lastHistory.band = 0
  }

  for (const point of cone.points) {
    rows.push({
      ts: point.ms,
      actual: null,
      expected: point.expected,
      lower: point.lower,
      band: point.upper - point.lower,
    })
  }

  return rows.sort((a, b) => a.ts - b.ts)
}

/**
 * Every month of the horizon plus the final point, so the data table stays
 * readable for a 24-month forecast instead of listing 730 rows.
 */
export function coneTableRows(cone: ForecastCone): ForecastCone['points'] {
  return cone.points.filter(
    (point, index) => point.day % 30 === 0 || index === cone.points.length - 1,
  )
}

/** Top of the shaded band, needed for the Y axis. */
function bandTop(row: ForecastConeRow): number {
  if (row.lower === null || row.band === null) return 0
  return row.lower + row.band
}

interface Props {
  cone: ForecastCone
  /** Range-filtered history drawn before the cone. */
  history: readonly DataPoint[]
  level: ConfidenceLevel
  onLevelChange: (level: ConfidenceLevel) => void
}

export default function ForecastConeChart({ cone, history, level, onLevelChange }: Props) {
  if (cone.points.length === 0) {
    return <p role="status">{FORECAST_CONE_EMPTY_MESSAGE}</p>
  }

  const rows = buildForecastConeRows(cone, history)
  const yMax = rows.reduce((max, row) => {
    const candidates = [row.actual ?? 0, row.expected ?? 0, bandTop(row)]
    return candidates.reduce((inner, value) => (value > inner ? value : inner), max)
  }, 0)

  return (
    <div className="forecast-cone" data-confidence={cone.confidence}>
      <div className="forecast-cone__controls">
        <span className="forecast-cone__controls-label" id="forecast-level-label">
          {CONFIDENCE_LEVEL_LABEL}
        </span>
        <div
          className="forecast-cone__levels"
          role="group"
          aria-labelledby="forecast-level-label"
        >
          {FORECAST_LEVELS.map((option) => (
            <button
              key={option}
              type="button"
              className="forecast-cone__level"
              aria-pressed={option === level}
              onClick={() => onLevelChange(option)}
            >
              {option}%
            </button>
          ))}
        </div>
      </div>

      {cone.confidence === 'low' && (
        <div className="forecast-cone__warning" role="status">
          <strong>Low confidence</strong>
          <ul className="forecast-cone__warning-list">
            {cone.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="forecast-cone__hint">
        The dashed line is the {cone.model} forecast; the shaded area is the {level}% band,
        widening because a trend says less about next year than about tomorrow.
      </p>

      <ResponsiveContainer width="100%" height={320}>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={formatDate}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickMargin={6}
          />
          <YAxis
            width={62}
            domain={[0, Math.ceil(yMax * 1.05) || 'auto']}
            tickFormatter={(value: number) => value.toLocaleString('en-US')}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <Tooltip
            labelFormatter={(label: unknown) => formatDate(label as number)}
            formatter={(value: unknown, name: string | number | undefined) => [
              typeof value === 'number' ? value.toLocaleString('en-US') : '—',
              name === undefined ? '' : String(name),
            ]}
          />
          <MaxValueLine
            values={rows.map((row) =>
              row.lower !== null && row.band !== null ? row.lower + row.band : null
            )}
            labels={rows.map((row) => formatDate(row.ts))}
            name="projected upper bound"
          />
          <Area
            type="monotone"
            dataKey="lower"
            name="Band lower"
            stackId="band"
            stroke="none"
            fill="transparent"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="band"
            name="Confidence band"
            stackId="band"
            stroke="none"
            fill="rgba(124, 140, 248, 0.22)"
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="actual"
            name="Collected"
            stroke="#8884d8"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="expected"
            name={`Expected (${cone.model})`}
            stroke="#38bdf8"
            strokeWidth={2}
            strokeDasharray="6 3"
            dot={false}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>

      <ChartDataTable
        spec={buildDataTable(
          'Forecast by month',
          [
            { key: 'day', label: 'Day', align: 'end' },
            { key: 'date', label: 'Date' },
            { key: 'expected', label: 'Expected', align: 'end' },
            { key: 'lower', label: 'Lower', align: 'end' },
            { key: 'upper', label: 'Upper', align: 'end' },
          ],
          coneTableRows(cone).map((point) => [
            point.day,
            formatTableDate(new Date(point.ms).toISOString()),
            formatTableCount(Math.round(point.expected)),
            formatTableCount(Math.round(point.lower)),
            formatTableCount(Math.round(point.upper)),
          ])
        )}
      />
    </div>
  )
}

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DataPoint } from '../../types/schema'
import { forecastSamples, formatForecastValue } from '../../metrics/forecastCone'
import type { GoalProjection } from '../../metrics/goalProjection'
import { formatDate } from '../../utils/normalize'
import MaxValueLine from './MaxValueLine'

/**
 * Goal projection chart (P5-05, L2).
 *
 * Shows the goal as a horizontal line, the forecast expectation as a dashed
 * line, the confidence band around it, and the expected crossing date as a
 * vertical marker. It reuses the cone stored on the projection, so the chart
 * and the estimated date can never disagree.
 *
 * Unreachable goals are not drawn as an open-ended cone: the chart stops at the
 * 24-month horizon and the reason is stated by `GoalEditor`.
 */

/** One chart row: collected history, then the goal cone. */
export interface GoalProjectionRow {
  ts: number
  actual: number | null
  expected: number | null
  lower: number | null
  /** `upper − lower`, stacked on top of `lower`. */
  band: number | null
}

/** Builds chart rows from the goal metric's history plus the stored cone. */
export function buildGoalProjectionRows(
  projection: GoalProjection,
  history: readonly DataPoint[],
): GoalProjectionRow[] {
  const rows: GoalProjectionRow[] = forecastSamples(history, projection.goal.metric).map(
    (sample) => ({
      ts: sample.ms,
      actual: sample.value,
      expected: null,
      lower: null,
      band: null,
    }),
  )

  const lastHistory = rows[rows.length - 1]
  if (lastHistory) {
    lastHistory.expected = lastHistory.actual
    lastHistory.lower = lastHistory.actual
    lastHistory.band = 0
  }

  for (const point of projection.cone.points) {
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

interface Props {
  projection: GoalProjection
  /** Range-filtered history of the goal metric. */
  history: readonly DataPoint[]
}

export default function GoalProjectionChart({ projection, history }: Props) {
  const rows = buildGoalProjectionRows(projection, history)
  const yMax = rows.reduce((max, row) => {
    const top = row.lower !== null && row.band !== null ? row.lower + row.band : 0
    return Math.max(max, row.actual ?? 0, row.expected ?? 0, top, projection.goal.target)
  }, 0)
  const estimatedMs = projection.estimatedDate ? Date.parse(projection.estimatedDate) : NaN

  return (
    <div className="goal-chart">
      <p className="goal-chart__hint">
        Goal: {formatForecastValue(projection.goal.target)} — the dashed line is the expected
        path, the shaded area the confidence band.
      </p>
      <ResponsiveContainer width="100%" height={280}>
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
            fill="rgba(74, 222, 128, 0.18)"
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
            name="Expected"
            stroke="#4ade80"
            strokeWidth={2}
            strokeDasharray="6 3"
            dot={false}
            connectNulls
          />
          <ReferenceLine
            y={projection.goal.target}
            stroke="#fbbf24"
            strokeDasharray="4 4"
            label={{
              value: `Goal ${formatForecastValue(projection.goal.target)}`,
              position: 'insideTopLeft',
              fill: '#fbbf24',
              fontSize: 11,
            }}
          />
          {Number.isFinite(estimatedMs) && (
            <ReferenceLine
              x={estimatedMs}
              stroke="#4ade80"
              strokeDasharray="4 4"
              label={{ value: 'ETA', position: 'top', fill: '#4ade80', fontSize: 11 }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

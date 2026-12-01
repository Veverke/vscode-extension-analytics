import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { linearFit, type CorrelationResult } from '../../metrics/correlation'
import { measureTitle } from '../../metrics/measureDocs'
import type { AlignedWeek } from '../../metrics/timeSeries'

/**
 * Weekly star gains against weekly install gains (P6-04, L2).
 *
 * One dot per ISO week both channels observed, plus the least-squares line. The
 * chart is the evidence behind the correlation card: a tight diagonal is a
 * relationship, a cloud is not, and both are drawn the same way on purpose.
 */

export const SCATTER_EMPTY_MESSAGE =
  'No week has both star and install data in this range yet, so there is nothing to plot.'

/** One plotted week. `stars` is the x axis, `installs` the y axis. */
export interface ScatterDatum {
  weekKey: string
  stars: number
  installs: number
}

/** Shapes aligned weeks (`a` = stars, `b` = installs) into chart rows. */
export function buildScatterData(weeks: readonly AlignedWeek[]): ScatterDatum[] {
  return weeks.map((week) => ({
    weekKey: week.weekKey,
    stars: week.a,
    installs: week.b,
  }))
}

function formatGain(value: unknown): string {
  return typeof value === 'number'
    ? value.toLocaleString('en-US', { maximumFractionDigits: 1 })
    : 'N/A'
}

function formatTooltipValue(
  value: unknown,
  name: string | number | undefined
): [string, string] {
  return [formatGain(value), name === undefined ? '' : String(name)]
}

interface Props {
  /** Weeks both channels observed; see `alignWeeklySeries`. */
  weeks: readonly AlignedWeek[]
  /** Coefficient shown in the footer so the sample size is never hidden. */
  correlation: CorrelationResult
}

export default function StarsVsInstallsScatter({ weeks, correlation }: Props) {
  const data = buildScatterData(weeks)

  if (data.length === 0) {
    return <p role="status">{SCATTER_EMPTY_MESSAGE}</p>
  }

  const stars = data.map((datum) => datum.stars)
  const installs = data.map((datum) => datum.installs)
  const fit = linearFit(stars, installs)
  const minX = Math.min(...stars)
  const maxX = Math.max(...stars)

  return (
    <div className="stars-installs" data-tooltip={measureTitle('githubCorrelation')}>
      <p className="stars-installs__hint">
        Each point is one ISO week: star gains on the x axis, install gains on the y axis. The
        dashed line is the least-squares fit, not a prediction.
      </p>

      <ResponsiveContainer width="100%" height={300}>
        <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis
            type="number"
            dataKey="stars"
            name="Stars gained"
            tickFormatter={formatGain}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <YAxis
            type="number"
            dataKey="installs"
            name="Installs gained"
            tickFormatter={formatGain}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            width={56}
          />
          <Tooltip formatter={formatTooltipValue} cursor={{ strokeDasharray: '3 3' }} />
          <Scatter name="Weekly gains" data={data} fill="#f59e0b" />
          {fit && maxX > minX && (
            <ReferenceLine
              segment={[
                { x: minX, y: fit.slope * minX + fit.intercept },
                { x: maxX, y: fit.slope * maxX + fit.intercept },
              ]}
              stroke="#94a3b8"
              strokeDasharray="4 4"
            />
          )}
        </ScatterChart>
      </ResponsiveContainer>

      <p className="stars-installs__summary">
        {correlation.r === null
          ? correlation.reason
          : `r = ${correlation.r.toFixed(2)} across n = ${correlation.n} weekly buckets.`}
      </p>
    </div>
  )
}

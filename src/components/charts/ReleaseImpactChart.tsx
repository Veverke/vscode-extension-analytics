import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReleaseImpact } from '../../metrics/releaseCorrelation'
import MaxValueLine from './MaxValueLine'

export const EMPTY_DATA_MESSAGE = 'No release impact data available yet'

/** Bars: installs gained while each version was the newest release. */
export const INSTALLS_GAINED_COLOR = '#7c8cf8'
/** Line: average installs per day inside that same release window. */
export const DAILY_AVG_COLOR = '#4ade80'

/** One bar + one point of the daily-average line. */
export interface ReleaseImpactChartPoint {
  version: string
  publishedAt: string
  /** Installs gained while this version was the newest release. */
  installsGained: number
  /** `installsGained / daysElapsed` — the daily install average. */
  installsPerDay: number
  /** Days this version was the newest release. */
  daysElapsed: number
}

/**
 * Shapes `ReleaseImpact[]` into chart rows ordered **chronologically** (oldest
 * release first) so the daily-average line reads left-to-right as a trend.
 *
 * `computeReleaseImpact` returns impacts sorted by `installsGained` descending —
 * that order is right for the table, wrong for a time axis — so the sort here is
 * deliberate. Values are passed through unchanged (a marketplace correction can
 * make a window negative and that must stay visible).
 */
export function buildReleaseImpactChartData(
  impacts: readonly ReleaseImpact[]
): ReleaseImpactChartPoint[] {
  return [...impacts]
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
    .map((impact) => ({
      version: impact.version,
      publishedAt: impact.publishedAt,
      installsGained: impact.installsGained,
      installsPerDay: impact.installsPerDay,
      daysElapsed: impact.daysElapsed,
    }))
}

/** Release publish date as `Mon D, YYYY` (UTC, matching the rest of the app). */
export function formatReleaseDate(iso: string): string {
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms)) return iso
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(ms))
}

interface ReleaseImpactTooltipProps {
  active?: boolean
  payload?: Array<{ payload?: ReleaseImpactChartPoint }>
}

/** Shared tooltip: one release's installs-gained total and daily average. */
export function ReleaseImpactTooltip({
  active,
  payload,
}: ReleaseImpactTooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  return (
    <div className="release-chart-tooltip">
      <div className="release-chart-tooltip__title">{point.version}</div>
      <div className="release-chart-tooltip__date">
        {formatReleaseDate(point.publishedAt)}
      </div>
      <div className="release-chart-tooltip__row">
        <span
          className="release-chart-tooltip__swatch"
          style={{ background: INSTALLS_GAINED_COLOR }}
          aria-hidden="true"
        />
        <span>
          Installs gained: <strong>{point.installsGained.toLocaleString()}</strong>
        </span>
      </div>
      <div className="release-chart-tooltip__row">
        <span
          className="release-chart-tooltip__swatch"
          style={{ background: DAILY_AVG_COLOR }}
          aria-hidden="true"
        />
        <span>
          Daily install avg: <strong>{point.installsPerDay.toFixed(1)}</strong>
        </span>
      </div>
      <div className="release-chart-tooltip__meta">
        {point.daysElapsed} {point.daysElapsed === 1 ? 'day' : 'days'} as newest
        release
      </div>
    </div>
  )
}

interface Props {
  impacts: ReleaseImpact[]
}

export default function ReleaseImpactChart({ impacts }: Props) {
  if (impacts.length === 0) {
    return <p role="status">{EMPTY_DATA_MESSAGE}</p>
  }

  const chartData = buildReleaseImpactChartData(impacts)
  // Cumulative counters can dip after marketplace corrections; keep a visible
  // zero baseline whenever either series drops below it.
  const hasNegativeGained = chartData.some((point) => point.installsGained < 0)
  const hasNegativePerDay = chartData.some((point) => point.installsPerDay < 0)

  return (
    <figure className="release-chart">
      <figcaption className="release-chart__hint">
        Bars: installs gained per release · Line: average installs per day in
        the same window
      </figcaption>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis
            dataKey="version"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickMargin={6}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="gained"
            width={56}
            domain={hasNegativeGained ? ['auto', 'auto'] : [0, 'auto']}
            tickFormatter={(v: number) => v.toLocaleString()}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <YAxis
            yAxisId="perDay"
            orientation="right"
            width={48}
            domain={hasNegativePerDay ? ['auto', 'auto'] : [0, 'auto']}
            tickFormatter={(v: number) => v.toLocaleString()}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <Tooltip content={<ReleaseImpactTooltip />} />
          <Legend />
          <MaxValueLine
            yAxisId="gained"
            values={chartData.map((point) => point.installsGained)}
            labels={chartData.map((point) => point.version)}
            name="installs gained"
          />
          {hasNegativeGained && (
            <ReferenceLine yAxisId="gained" y={0} stroke="#888" strokeDasharray="4 4" />
          )}
          <Bar
            yAxisId="gained"
            dataKey="installsGained"
            name="Installs gained"
            fill={INSTALLS_GAINED_COLOR}
            radius={[4, 4, 0, 0]}
            maxBarSize={48}
          />
          <Line
            yAxisId="perDay"
            type="monotone"
            dataKey="installsPerDay"
            name="Daily Install Avg"
            stroke={DAILY_AVG_COLOR}
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  )
}

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReleaseFrequency } from '../../metrics/releaseFrequency'
import { formatMonthLabel } from '../../utils/dateBuckets'
import MaxValueLine from './MaxValueLine'

/**
 * Release frequency (P4-04, L2).
 *
 * Bars: releases per UTC month inside the selected range (months without a
 * release stay visible as zero, so gaps are not compressed away).
 * Line: mean days between consecutive releases whose later release lands in
 * that month — only completed intervals, never the open time since the newest
 * release.
 */

export const RELEASE_FREQUENCY_EMPTY_MESSAGE = 'No releases in the selected range'

export const RELEASE_FREQUENCY_INSUFFICIENT_MESSAGE =
  'Needs at least two releases in this range to measure intervals.'

/** One chart row: a month with its count and rolling interval. */
export interface ReleaseFrequencyDatum {
  yearMonth: string
  /** Short axis label, e.g. `Jun 2026`. */
  label: string
  count: number
  rollingAvgInterval: number | null
}

/** Shapes the frequency window into chart rows (labels included). */
export function buildReleaseFrequencyData(
  frequency: Pick<ReleaseFrequency, 'months'>
): ReleaseFrequencyDatum[] {
  return frequency.months.map((month) => ({
    yearMonth: month.yearMonth,
    label: formatMonthLabel(month.yearMonth),
    count: month.count,
    rollingAvgInterval: month.rollingAvgInterval,
  }))
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function formatInterval(value: number): string {
  return `${value.toFixed(1)} days`
}

interface Props {
  frequency: ReleaseFrequency
}

export default function ReleaseFrequencyChart({ frequency }: Props) {
  if (frequency.months.length === 0 || frequency.totalReleases === 0) {
    return <p role="status">{RELEASE_FREQUENCY_EMPTY_MESSAGE}</p>
  }

  const data = buildReleaseFrequencyData(frequency)

  return (
    <div className="release-frequency">
      <p className="release-frequency__hint">
        Bars: releases published each month · Line: average days between consecutive
        releases ending in that month.
      </p>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickMargin={6}
            interval="preserveStartEnd"
          />
          <YAxis
            yAxisId="releases"
            allowDecimals={false}
            width={40}
            tickFormatter={formatCount}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <YAxis
            yAxisId="interval"
            orientation="right"
            width={56}
            tickFormatter={formatCount}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <Tooltip />
          <Legend />
          <MaxValueLine
            yAxisId="releases"
            values={data.map((datum) => datum.count)}
            labels={data.map((datum) => datum.label)}
            name="releases"
          />
          <Bar
            yAxisId="releases"
            dataKey="count"
            name="Releases"
            fill="#7c8cf8"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
          <Line
            yAxisId="interval"
            type="monotone"
            dataKey="rollingAvgInterval"
            name="Avg. days between releases"
            stroke="#fbbf24"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>

      {frequency.insufficientReleases && (
        <p className="release-frequency__note" role="status">
          {RELEASE_FREQUENCY_INSUFFICIENT_MESSAGE}
        </p>
      )}

      {!frequency.insufficientReleases &&
        frequency.averageDaysBetweenReleases !== null && (
          <p className="release-frequency__summary">
            Mean interval in this range:{' '}
            <strong>{formatInterval(frequency.averageDaysBetweenReleases)}</strong>{' '}
            across {frequency.totalReleases} releases.
          </p>
        )}
    </div>
  )
}

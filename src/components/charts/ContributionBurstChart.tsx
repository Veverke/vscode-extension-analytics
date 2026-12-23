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
import { measureTitle } from '../../metrics/measureDocs'
import { TIME_SERIES_THRESHOLDS, type WeeklyBurstRow } from '../../metrics/timeSeries'
import MaxValueLine from './MaxValueLine'

/**
 * Contribution burst overlay (P6-04, L2).
 *
 * Every channel is z-scored (`(value − mean) / max(σ, 1)`) so a star burst and
 * an install burst are comparable on one axis. Raw weekly values stay in the
 * tooltip, and releases are counted on their own axis: a release count is not a
 * z-score and must not be drawn as if it were.
 */

export const BURST_EMPTY_MESSAGE =
  'Not enough weekly history for a burst comparison yet — the overlay needs at least two collected weeks.'

/** Which raw column backs a plotted z-score series. */
const BURST_RAW_KEYS: Record<string, keyof WeeklyBurstRow> = {
  installsZ: 'installs',
  starsZ: 'stars',
  commitsZ: 'commits',
  contributionsZ: 'contributions',
}

/** The subset of Recharts' tooltip item this formatter reads. */
export interface BurstTooltipItem {
  /** Series key; typed loosely because Recharts also allows accessor functions. */
  dataKey?: unknown
  /** The chart row the hovered point came from. */
  payload?: unknown
}

/**
 * Tooltip text for a plotted z-score: the normalized value plus the raw weekly
 * value it came from, because "z = 1.4" alone tells nobody what happened.
 */
export function formatBurstTooltip(
  value: unknown,
  name: string | number | undefined,
  item?: BurstTooltipItem
): [string, string] {
  const label = name === undefined ? '' : String(name)
  if (typeof value !== 'number') return ['N/A', label]

  const dataKey = typeof item?.dataKey === 'string' ? item.dataKey : ''
  if (dataKey === 'releases') return [value.toLocaleString('en-US'), label]

  const rawKey = BURST_RAW_KEYS[dataKey]
  const row = item?.payload as Partial<WeeklyBurstRow> | undefined
  const raw = rawKey && row ? row[rawKey] : undefined

  return [
    typeof raw === 'number'
      ? `${raw.toLocaleString('en-US', { maximumFractionDigits: 1 })} (z ${value.toFixed(1)})`
      : `z ${value.toFixed(1)}`,
    label,
  ]
}

interface Props {
  rows: readonly WeeklyBurstRow[]
}

export default function ContributionBurstChart({ rows }: Props) {
  if (rows.length < TIME_SERIES_THRESHOLDS.minBuckets) {
    return <p role="status">{BURST_EMPTY_MESSAGE}</p>
  }

  // A channel older snapshots never recorded is absent, not a flat zero line.
  const hasStars = rows.some((row) => row.starsZ !== null)
  const hasCommits = rows.some((row) => row.commitsZ !== null)
  const hasContributions = rows.some((row) => row.contributionsZ !== null)
  const hasReleases = rows.some((row) => row.releases > 0)

  return (
    <div className="contribution-burst" data-tooltip={measureTitle('githubBurst')}>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={[...rows]} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} />
          <YAxis
            yAxisId="burst"
            tickFormatter={(value: number) => value.toFixed(1)}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            width={48}
          />
          {hasReleases && (
            <YAxis
              yAxisId="releases"
              orientation="right"
              allowDecimals={false}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              width={36}
            />
          )}
          <Tooltip formatter={formatBurstTooltip} />
          <Legend />

          <MaxValueLine
            yAxisId="burst"
            values={rows.map((row) => row.installsZ)}
            labels={rows.map((row) => row.label)}
            name="installs z-score"
            formatValue={(value) => value.toFixed(2)}
          />

          {hasReleases && (
            <Bar
              yAxisId="releases"
              dataKey="releases"
              name="Releases"
              fill="rgba(248, 113, 113, 0.35)"
              maxBarSize={28}
            />
          )}
          <Line
            yAxisId="burst"
            type="monotone"
            dataKey="installsZ"
            name="Installs (z)"
            stroke="#8884d8"
            strokeWidth={2}
            dot={false}
          />
          {hasStars && (
            <Line
              yAxisId="burst"
              type="monotone"
              dataKey="starsZ"
              name="Stars (z)"
              stroke="#fbbf24"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            />
          )}
          {hasCommits && (
            <Line
              yAxisId="burst"
              type="monotone"
              dataKey="commitsZ"
              name="Commits (z)"
              stroke="#86efac"
              dot={false}
              connectNulls={false}
            />
          )}
          {hasContributions && (
            <Line
              yAxisId="burst"
              type="monotone"
              dataKey="contributionsZ"
              name="Contributions (z)"
              stroke="#22c55e"
              strokeDasharray="4 4"
              dot={false}
              connectNulls={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>

      <p className="contribution-burst__note">
        All lines are z-scores over {rows.length} weeks, so 0 is an average week and ±2 is a
        strong one. Releases are counted on the right axis; hover a point for the raw value.
      </p>
    </div>
  )
}

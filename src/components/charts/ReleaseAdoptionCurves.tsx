import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  RELEASE_ADOPTION,
  type OmittedReleaseAdoption,
  type ReleaseAdoptionResult,
} from '../../metrics/releaseAdoption'
import MaxValueLine from './MaxValueLine'

/**
 * Release adoption curves (P4-04, L2).
 *
 * One line per release: cumulative installs gained since its publish date,
 * plotted against days since release. Curves stop where the next release
 * shipped (or where the horizon / collected data ends), so lines never suggest
 * data that does not exist. Releases with fewer than three days of follow-up
 * are omitted and the reason is printed under the chart.
 */

export const RELEASE_ADOPTION_EMPTY_MESSAGE =
  'No release has enough post-release data for an adoption curve yet'

/** Line colours, cycled when there are more releases than colours. */
export const RELEASE_ADOPTION_COLORS = [
  '#7c8cf8',
  '#4ade80',
  '#fbbf24',
  '#f472b6',
  '#38bdf8',
  '#a78bfa',
  '#fb923c',
] as const

/** One row per day offset; each release adds its cumulative gain for that day. */
export type ReleaseAdoptionChartRow = Record<string, number | null>

/**
 * Pivots the per-release curves into day-major rows for a multi-line chart.
 * Days a curve does not cover stay `null` so its line stops instead of
 * dropping to zero.
 */
export function buildReleaseAdoptionChartData(
  result: Pick<ReleaseAdoptionResult, 'curves'>
): ReleaseAdoptionChartRow[] {
  if (result.curves.length === 0) return []

  const lastDay = Math.max(
    ...result.curves.map((curve) => curve.days[curve.days.length - 1] ?? 0),
    0
  )
  const pointsByVersion = result.curves.map((curve) => ({
    version: curve.version,
    gains: new Map(curve.days.map((day, index) => [day, curve.gains[index]])),
  }))

  const rows: ReleaseAdoptionChartRow[] = []
  for (let day = 0; day <= lastDay; day++) {
    const row: ReleaseAdoptionChartRow = { day }
    for (const point of pointsByVersion) {
      row[point.version] = point.gains.get(day) ?? null
    }
    rows.push(row)
  }

  return rows
}

/** Human explanation for a release that has no curve. */
export function describeOmittedRelease(omitted: OmittedReleaseAdoption): string {
  switch (omitted.reason) {
    case 'insufficient-follow-up':
      return `${omitted.version} needs at least ${RELEASE_ADOPTION.minFollowUpDays} days of follow-up data (${omitted.followUpDays} available)`
    case 'no-baseline':
      return `${omitted.version} has no install baseline at its publish date`
    case 'no-data':
      return `${omitted.version} has no collected installs covering its publish date`
  }
}

interface Props {
  result: ReleaseAdoptionResult
}

export default function ReleaseAdoptionCurves({ result }: Props) {
  if (result.curves.length === 0) {
    return (
      <div className="release-adoption">
        <p role="status">{RELEASE_ADOPTION_EMPTY_MESSAGE}</p>
        {result.omitted.length > 0 && (
          <ul
            className="release-adoption__omitted"
            aria-label="Releases without adoption curves"
          >
            {result.omitted.map((omitted) => (
              <li key={omitted.version} className="release-adoption__omitted-item">
                {describeOmittedRelease(omitted)}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  const data = buildReleaseAdoptionChartData(result)

  return (
    <div className="release-adoption">
      <p className="release-adoption__hint">
        Each line is one release: cumulative installs gained since its publish date,
        cut off at the next release or at {result.maxDays} days.
      </p>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.1)" />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            tickMargin={6}
            label={{
              value: 'Days since release',
              position: 'insideBottom',
              offset: -2,
              fontSize: 11,
              fill: '#94a3b8',
            }}
          />
          <YAxis
            width={56}
            tickFormatter={(value: number) => value.toLocaleString('en-US')}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <Tooltip />
          <Legend />
          <MaxValueLine
            values={result.curves.flatMap((curve) => curve.gains)}
            labels={result.curves.flatMap((curve) =>
              curve.days.map((day) => `${curve.version} · day ${day}`)
            )}
            name="cumulative gain"
          />
          {result.curves.map((curve, index) => (
            <Line
              key={curve.version}
              type="monotone"
              dataKey={curve.version}
              name={curve.version}
              stroke={
                RELEASE_ADOPTION_COLORS[index % RELEASE_ADOPTION_COLORS.length]
              }
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>

      {result.omitted.length > 0 && (
        <div className="release-adoption__omissions">
          <p className="release-adoption__omissions-title">
            Releases without a curve ({result.minFollowUpDays}-day minimum follow-up):
          </p>
          <ul
            className="release-adoption__omitted"
            aria-label="Releases without adoption curves"
          >
            {result.omitted.map((omitted) => (
              <li key={omitted.version} className="release-adoption__omitted-item">
                {describeOmittedRelease(omitted)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

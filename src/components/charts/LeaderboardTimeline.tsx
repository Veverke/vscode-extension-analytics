import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  LeaderboardTableRow,
  LeaderboardTimelineData,
} from '../../metrics/benchmarks'
import { measureTitle } from '../../metrics/measureDocs'

/**
 * Growth leaderboard bump chart (P7-13, L2).
 *
 * Rank 1 is at the top (inverted axis). Only the top peers plus the target are
 * drawn; the remainder is disclosed as "Other". A table below repeats the latest
 * ranks with the move since the previous snapshot so the chart is never the only
 * way to read the result. Ranks are suppressed until two snapshots at least
 * seven days apart exist.
 */

const SERIES_COLORS = [
  '#7c8cf8',
  '#fbbf24',
  '#f472b6',
  '#60a5fa',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#f87171',
  '#22d3ee',
  '#c084fc',
]
const TARGET_COLOR = '#4ade80'

export const LEADERBOARD_EMPTY_MESSAGE =
  'Leaderboard ranks appear after two snapshots at least 7 days apart.'

export const LEADERBOARD_BIG_MOVE = 3

interface ChartRow {
  capturedAt: string
  [extensionId: string]: string | number | null
}

function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length]
}

function formatDate(capturedAt: string): string {
  return capturedAt.slice(0, 10)
}

export function formatChange(row: LeaderboardTableRow): string {
  if (row.change === null) return 'new'
  if (row.change === 0) return '—'
  return row.change > 0 ? `▲ ${row.change}` : `▼ ${Math.abs(row.change)}`
}

interface TooltipEntry {
  dataKey?: string | number
  value?: number | string
  payload?: ChartRow
}

interface TooltipProps {
  active?: boolean
  label?: string | number
  payload?: TooltipEntry[]
}

function buildRows(leaderboard: LeaderboardTimelineData): ChartRow[] {
  return leaderboard.snapshots.map((snapshot) => {
    const row: ChartRow = { capturedAt: snapshot.capturedAt }
    for (const id of leaderboard.trackedIds) {
      const entry = snapshot.entries.find((candidate) => candidate.id === id)
      row[id] = entry ? entry.rank : null
    }
    return row
  })
}

export function LeaderboardTooltip({
  active,
  label,
  payload,
  leaderboard,
}: TooltipProps & { leaderboard: LeaderboardTimelineData }) {
  if (!active || !payload?.length) return null

  const snapshotIndex = leaderboard.snapshots.findIndex(
    (snapshot) => snapshot.capturedAt === label
  )
  const previous =
    snapshotIndex > 0 ? leaderboard.snapshots[snapshotIndex - 1] : null

  return (
    <div className="benchmark-chart-tooltip">
      <div className="benchmark-chart-tooltip__title">
        {typeof label === 'string' ? formatDate(label) : ''}
      </div>
      {payload
        .filter((entry) => typeof entry.value === 'number')
        .sort((a, b) => Number(a.value) - Number(b.value))
        .map((entry) => {
          const id = String(entry.dataKey)
          const rank = Number(entry.value)
          const previousRank = previous?.entries.find(
            (candidate) => candidate.id === id
          )?.rank
          const change =
            previousRank === undefined ? null : previousRank - rank
          return (
            <div
              key={id}
              className="benchmark-chart-tooltip__row"
              data-big-move={
                change !== null && Math.abs(change) >= LEADERBOARD_BIG_MOVE
                  ? 'true'
                  : undefined
              }
            >
              {change !== null && Math.abs(change) >= LEADERBOARD_BIG_MOVE
                ? change > 0
                  ? '▲ '
                  : '▼ '
                : ''}
              #{rank} {leaderboard.names[id] ?? id}
            </div>
          )
        })}
    </div>
  )
}

interface Props {
  leaderboard: LeaderboardTimelineData
  targetLabel?: string
}

export default function LeaderboardTimeline({ leaderboard, targetLabel }: Props) {
  if (!leaderboard.historyReady || leaderboard.trackedIds.length === 0) {
    return (
      <p role="status">
        {LEADERBOARD_EMPTY_MESSAGE} ({leaderboard.snapshotCount} snapshot
        {leaderboard.snapshotCount === 1 ? '' : 's'} so far
        {leaderboard.spanDays > 0
          ? `, ${leaderboard.spanDays.toFixed(0)} days apart`
          : ''}
        .)
      </p>
    )
  }

  const rows = buildRows(leaderboard)
  const colorById = new Map(
    leaderboard.trackedIds.map((id, index) => [id, seriesColor(index)])
  )

  return (
    <div className="leaderboard" data-tooltip={measureTitle('benchmarkLeaderboard')}>
      <p className="leaderboard__hint">
        Rank by installs at each weekly snapshot; rank 1 is at the top. Top{' '}
        {Math.min(leaderboard.trackedIds.length, 11)} series plus{' '}
        {leaderboard.otherCount > 0
          ? `${leaderboard.otherCount} more grouped as Other`
          : 'every stored peer'}
        . Moves of {LEADERBOARD_BIG_MOVE}+ places are highlighted in the tooltip
        and the table.
      </p>

      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={rows} margin={{ top: 12, right: 28, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 140, 248, 0.12)" />
          <XAxis
            dataKey="capturedAt"
            tickFormatter={(value: string) => formatDate(value)}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
          />
          <YAxis
            reversed
            allowDecimals={false}
            domain={[leaderboard.maxRank + 0.5, 0.5]}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            width={40}
            label={{ value: 'Rank', angle: -90, position: 'insideLeft', fill: '#94a3b8' }}
          />
          <Tooltip
            content={<LeaderboardTooltip leaderboard={leaderboard} />}
            cursor={{ strokeDasharray: '3 3' }}
          />
          {leaderboard.trackedIds.map((id) => {
            const isTarget = id === leaderboard.targetId
            return (
              <Line
                key={id}
                type="monotone"
                dataKey={id}
                name={
                  isTarget
                    ? `${targetLabel ?? leaderboard.names[id] ?? id} (you)`
                    : leaderboard.names[id] ?? id
                }
                stroke={
                  isTarget ? TARGET_COLOR : colorById.get(id) ?? SERIES_COLORS[0]
                }
                strokeWidth={isTarget ? 3 : 2}
                dot={{ r: isTarget ? 3 : 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )
          })}
        </LineChart>
      </ResponsiveContainer>

      <ul className="leaderboard__legend" aria-label="Leaderboard series">
        {leaderboard.trackedIds.map((id) => (
          <li key={id} data-target={id === leaderboard.targetId ? 'true' : undefined}>
            <span
              className="leaderboard__swatch"
              style={{ background: colorById.get(id) }}
              aria-hidden="true"
            />
            {leaderboard.names[id] ?? id}
            {id === leaderboard.targetId ? ' (you)' : ''}
          </li>
        ))}
      </ul>

      <div className="leaderboard__table-wrap">
        <table className="leaderboard__table" aria-label="Latest leaderboard ranks">
          <caption>
            Latest ranks with the change since the previous snapshot.
          </caption>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Extension</th>
              <th scope="col">Installs</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.table.map((row) => (
              <tr
                key={row.id}
                data-target={row.isTarget ? 'true' : undefined}
                data-big-move={
                  row.change !== null &&
                  Math.abs(row.change) >= LEADERBOARD_BIG_MOVE
                    ? 'true'
                    : undefined
                }
              >
                <td>{row.latestRank}</td>
                <th scope="row">
                  {row.displayName}
                  {row.isTarget ? ' (you)' : ''}
                </th>
                <td>{row.installs.toLocaleString('en-US')}</td>
                <td>{formatChange(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

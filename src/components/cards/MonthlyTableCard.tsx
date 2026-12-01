import { useState, useMemo } from 'react'
import { DataPoint, MonthlyRollup, ReleaseEntry } from '../../types/schema'
import FormulaTooltip from '../annotations/FormulaTooltip'
import { measureTitle } from '../../metrics/measureDocs'
import {
  computeDailyInstalls,
  computeMonthlyDayStats,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
  type MonthlyDayStats,
} from '../../metrics/dailyInstalls'
import {
  computeMonthlyReleases,
  type MonthlyReleases,
} from '../../metrics/monthlyReleases'

interface Props {
  rollups: MonthlyRollup[]
  /**
   * Time-series used to derive per-day install peaks and the weekday
   * distribution. When omitted, those two columns render an em dash.
   */
  data?: DataPoint[]
  /**
   * Release history used to count how many versions shipped each month.
   * When omitted, the Releases column renders an em dash.
   */
  releases?: ReleaseEntry[]
}

type SortKey =
  | 'yearMonth'
  | 'installsEndOfMonth'
  | 'installsGained'
  | 'releasesInMonth'
  | 'topDayInstalls'
  | 'avgRating'
  | 'dataPointsInMonth'
  | 'starsEndOfMonth'
  | 'forksEndOfMonth'
  | 'contributionsEndOfMonth'
type SortDir = 'asc' | 'desc'

interface MonthlyHeadProps {
  column: SortKey
  label: string
  tooltip?: string
  sortKey: SortKey
  sortDir: SortDir
  onSort: (key: SortKey) => void
}

/**
 * Sortable month header (P9-03): a real button inside the cell, with the
 * current direction exposed through `aria-sort` so it is not conveyed by the
 * arrow glyph alone.
 */
function MonthlyHead({
  column,
  label,
  tooltip,
  sortKey,
  sortDir,
  onSort,
}: MonthlyHeadProps) {
  const active = sortKey === column
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      data-tooltip={tooltip}
    >
      <button
        type="button"
        className="monthly-table__sort"
        onClick={() => onSort(column)}
      >
        {label}
        <span aria-hidden="true" className="monthly-table__sort-icon">
          {active ? (sortDir === 'desc' ? '↓' : '↑') : '↕'}
        </span>
      </button>
    </th>
  )
}

function formatMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split('-')
  const date = new Date(Number(year), Number(month) - 1)
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
}

function formatNum(n: number): string {
  return new Intl.NumberFormat('en-US').format(n)
}

/** `YYYY-MM-DD` (a UTC day) → "Nov 25". */
function formatDay(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

const NO_DAILY_DATA_TITLE = 'No daily data for this month'
const NO_RELEASE_DATA_TITLE = 'No release data for this extension'

function TopInstallDaysCell({ stats }: { stats: MonthlyDayStats | undefined }) {
  const topDays = stats?.topDays ?? []
  if (topDays.length === 0 || topDays[0].installs <= 0) {
    return (
      <span className="monthly-table__muted" data-tooltip={NO_DAILY_DATA_TITLE}>
        —
      </span>
    )
  }

  return (
    <ol className="monthly-table__peaks" aria-label="Top install days">
      {topDays.map((day) => (
        <li key={day.date}>
          <span className="monthly-table__peak-date">{formatDay(day.date)}</span>{' '}
          <span className="monthly-table__peak-dow">({WEEKDAY_SHORT[day.dayOfWeek]})</span>{' '}
          <span className="monthly-table__peak-count">
            +{formatNum(Math.round(day.installs))}
          </span>
        </li>
      ))}
    </ol>
  )
}

function WeekdayDistributionCell({ stats }: { stats: MonthlyDayStats | undefined }) {
  if (!stats || stats.totalInstalls <= 0) {
    return (
      <span className="monthly-table__muted" data-tooltip={NO_DAILY_DATA_TITLE}>
        —
      </span>
    )
  }

  const maxAvg = Math.max(...stats.weekdays.map((w) => w.avgPerDay))

  return (
    <div className="monthly-table__weekdays" aria-label="Installs by day of week">
      {stats.weekdays.map((weekday) => {
        const isPeak = maxAvg > 0 && weekday.avgPerDay === maxAvg
        const tooltip =
          `${WEEKDAY_LONG[weekday.dayOfWeek]}: ` +
          `${formatNum(Math.round(weekday.installs))} installs over ${weekday.occurrences} ` +
          `${weekday.occurrences === 1 ? 'day' : 'days'} ` +
          `(avg ${weekday.avgPerDay.toFixed(1)}/day · ` +
          `${(weekday.share * 100).toFixed(1)}% of the month)`
        return (
          <div
            key={weekday.dayOfWeek}
            className={
              'monthly-table__weekday' + (isPeak ? ' monthly-table__weekday--peak' : '')
            }
            data-tooltip={tooltip}
          >
            <span className="monthly-table__weekday-label">
              {WEEKDAY_SHORT[weekday.dayOfWeek]}
            </span>
            <span className="monthly-table__weekday-bar">
              <span
                style={{
                  width: `${maxAvg > 0 ? (weekday.avgPerDay / maxAvg) * 100 : 0}%`,
                }}
              />
            </span>
            <span className="monthly-table__weekday-pct">
              {(weekday.share * 100).toFixed(0)}%
            </span>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Number of versions published during the month. The tooltip lists the versions
 * so a busy month can be inspected without leaving the table.
 */
function ReleasesCell({ stats }: { stats: MonthlyReleases | undefined }) {
  const count = stats?.count ?? 0
  if (count === 0) {
    return (
      <span className="monthly-table__muted" data-tooltip="No releases published in this month">
        0
      </span>
    )
  }

  const versions = stats!.versions.join(', ')
  return (
    <span data-tooltip={`${count} ${count === 1 ? 'release' : 'releases'}: ${versions}`}>
      {formatNum(count)}
    </span>
  )
}

export default function MonthlyTableCard({ rollups, data, releases }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('yearMonth')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const maxInstallsGained = useMemo(() => {
    if (rollups.length === 0) return 0
    return Math.max(...rollups.map(r => r.installsGained))
  }, [rollups])

  // Per-month daily install summaries (peak days + weekday breakdown).
  const dayStatsByMonth = useMemo(() => {
    const map = new Map<string, MonthlyDayStats>()
    if (!data || data.length < 2 || rollups.length === 0) return map
    const daily = computeDailyInstalls(data)
    if (daily.length === 0) return map
    for (const rollup of rollups) {
      map.set(rollup.yearMonth, computeMonthlyDayStats(daily, rollup.yearMonth))
    }
    return map
  }, [data, rollups])

  // Release counts per month (`null` = release history not available).
  const releasesByMonth = useMemo(
    () => (releases ? computeMonthlyReleases(releases) : null),
    [releases]
  )

  const sorted = useMemo(() => {
    const sorted = [...rollups].sort((a, b) => {
      let cmp = 0
      switch (sortKey) {
        case 'yearMonth':
          cmp = a.yearMonth.localeCompare(b.yearMonth)
          break
        case 'installsEndOfMonth':
          cmp = a.installsEndOfMonth - b.installsEndOfMonth
          break
        case 'installsGained':
          cmp = a.installsGained - b.installsGained
          break
        case 'releasesInMonth':
          cmp =
            (releasesByMonth?.get(a.yearMonth)?.count ?? 0) -
            (releasesByMonth?.get(b.yearMonth)?.count ?? 0)
          break
        case 'topDayInstalls': {
          const aTop = dayStatsByMonth.get(a.yearMonth)?.topDays[0]?.installs ?? -1
          const bTop = dayStatsByMonth.get(b.yearMonth)?.topDays[0]?.installs ?? -1
          cmp = aTop - bTop
          break
        }
        case 'avgRating':
          cmp = a.avgRating - b.avgRating
          break
        case 'dataPointsInMonth':
          cmp = a.dataPointsInMonth - b.dataPointsInMonth
          break
        case 'starsEndOfMonth':
          cmp = a.starsEndOfMonth - b.starsEndOfMonth
          break
        case 'forksEndOfMonth':
          cmp = a.forksEndOfMonth - b.forksEndOfMonth
          break
        case 'contributionsEndOfMonth':
          cmp = a.contributionsEndOfMonth - b.contributionsEndOfMonth
          break
      }
      return sortDir === 'desc' ? -cmp : cmp
    })
    return sorted
  }, [rollups, dayStatsByMonth, releasesByMonth, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  if (rollups.length === 0) {
    return <p role="status" style={{ color: 'var(--color-text-muted)' }}>No monthly data available yet</p>
  }

  return (
    <div className="monthly-table-wrapper">
      <table className="monthly-table">
        <thead>
          <tr>
            <MonthlyHead
              column="yearMonth"
              label="Month"
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="installsEndOfMonth"
              label="Installs (EOM)"
              tooltip={measureTitle('monthlyInstallsEndOfMonth')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="installsGained"
              label="Gained"
              tooltip={measureTitle('monthlyGained')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="releasesInMonth"
              label="Releases"
              tooltip="Number of Marketplace versions published in the month (by publish date, UTC). A month can have any number of releases."
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="topDayInstalls"
              label="Top Install Days"
              tooltip="The three days with the most installs in the month (UTC calendar days), highest first"
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <th
              scope="col"
              data-tooltip="Installs per weekday within the month. Bars compare the average installs per occurrence of each weekday; % is the weekday's share of the month's installs (UTC days)."
            >
              Weekday Distribution
            </th>
            <MonthlyHead
              column="avgRating"
              label="Avg Rating"
              tooltip={measureTitle('monthlyAvgRating')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="dataPointsInMonth"
              label="Data Points"
              tooltip={measureTitle('dataPoints')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="starsEndOfMonth"
              label="Stars"
              tooltip={measureTitle('githubStars')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="forksEndOfMonth"
              label="Forks"
              tooltip={measureTitle('githubForks')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
            <MonthlyHead
              column="contributionsEndOfMonth"
              label="Contributions"
              tooltip={measureTitle('githubContributions')}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={toggleSort}
            />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.yearMonth} className={row.installsGained === maxInstallsGained && maxInstallsGained > 0 ? 'monthly-table__row--best' : ''}>
              <td>{formatMonth(row.yearMonth)}</td>
              <td>{formatNum(row.installsEndOfMonth)}</td>
              <td>
                {row.installsGained === 0 ? (
                  <FormulaTooltip
                    label="Installs Gained = 0"
                    formula="installsGained = currentMonthEnd − previousMonthEnd"
                    description="Zero means this is the first tracked month, so there's no prior month to compute a difference from."
                  >
                    <span>+0</span>
                  </FormulaTooltip>
                ) : (
                  <span>+{formatNum(row.installsGained)}</span>
                )}
              </td>
              <td>
                {releasesByMonth === null ? (
                  <span className="monthly-table__muted" data-tooltip={NO_RELEASE_DATA_TITLE}>
                    —
                  </span>
                ) : (
                  <ReleasesCell stats={releasesByMonth.get(row.yearMonth)} />
                )}
              </td>
              <td>
                <TopInstallDaysCell stats={dayStatsByMonth.get(row.yearMonth)} />
              </td>
              <td>
                <WeekdayDistributionCell stats={dayStatsByMonth.get(row.yearMonth)} />
              </td>
              <td>
                {row.avgRating === 0 ? (
                  <FormulaTooltip
                    label="Avg Rating = 0"
                    formula="avgRating = Σ ratings / count"
                    description="Zero means no rating data was available for this month. This can happen if no user submitted ratings during this period."
                  >
                    <span>0.00</span>
                  </FormulaTooltip>
                ) : (
                  <span>{row.avgRating.toFixed(2)}</span>
                )}
              </td>
              <td>{row.dataPointsInMonth}</td>
              <td>{formatNum(row.starsEndOfMonth)}</td>
              <td>{formatNum(row.forksEndOfMonth)}</td>
              <td>{formatNum(row.contributionsEndOfMonth)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data && data.length >= 2 && (
        <p className="monthly-table__note">
          Daily installs are derived from the collected snapshots (UTC calendar days); growth
          spanning a collector gap is spread evenly across the missing days. Weekday bars compare
          the average installs per occurrence of that weekday in the month, and % is its share of
          the month&apos;s installs.
        </p>
      )}
    </div>
  )
}

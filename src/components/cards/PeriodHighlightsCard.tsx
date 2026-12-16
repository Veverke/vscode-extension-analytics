import EmptyState from '../ui/EmptyState'
import { measureTitle, type MeasureKey } from '../../metrics/measureDocs'
import { WEEKDAY_SHORT } from '../../metrics/dailyInstalls'
import { parseIsoDate } from '../../utils/dateBuckets'
import type {
  DayHighlight,
  PeriodHighlightsResult,
  WeekHighlight,
} from '../../metrics/periodHighlights'

interface Props {
  result: PeriodHighlightsResult
  className?: string
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `YYYY-MM-DD` → `Feb 5, 2026`; the raw value when it cannot be parsed. */
export function formatHighlightDay(date: string): string {
  const ms = parseIsoDate(date)
  if (!Number.isFinite(ms)) return date
  return DAY_FORMAT.format(ms)
}

/** `Oct 5, 2026 – Oct 11, 2026` for a complete ISO week. */
export function formatHighlightWeek(
  week: Pick<WeekHighlight, 'startDate' | 'endDate'>
): string {
  return `${formatHighlightDay(week.startDate)} – ${formatHighlightDay(week.endDate)}`
}

/** ISO timestamp → the same UTC day label as `formatHighlightDay`. */
export function formatHighlightTimestamp(iso: string): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return iso
  return DAY_FORMAT.format(ms)
}

function formatGain(value: number): string {
  // Daily deltas are clamped at zero, so a period gain is never negative.
  return `+${NUMBER.format(value)}`
}

/** Channel breakdown for the tooltip, e.g. `1,024 Marketplace installs · 128 Open VSX downloads`. */
function breakdown(period: DayHighlight | WeekHighlight, hasDownloads: boolean): string {
  const parts = [`${NUMBER.format(period.installs)} Marketplace installs`]
  if (hasDownloads) {
    parts.push(
      period.downloads === null
        ? 'no Open VSX download data'
        : `${NUMBER.format(period.downloads)} Open VSX downloads`
    )
  }
  parts.push(`total ${NUMBER.format(period.total)}`)
  return parts.join(' · ')
}

type TileKind = 'best-day' | 'best-week' | 'worst-week'

interface TileProps {
  kind: TileKind
  label: string
  measure: MeasureKey
  highlight: DayHighlight | WeekHighlight | null
  /** Period label shown under the number; empty when nothing could be ranked. */
  periodLabel: string
  hasDownloads: boolean
  emptyHint: string
}

function HighlightTile({
  kind,
  label,
  measure,
  highlight,
  periodLabel,
  hasDownloads,
  emptyHint,
}: TileProps) {
  return (
    <li className={`period-highlights__tile period-highlights__tile--${kind}`}>
      <p className="period-highlights__tile-label" data-tooltip={measureTitle(measure)}>
        {label}
      </p>
      {highlight ? (
        <>
          <p
            className="period-highlights__tile-value"
            data-tooltip={breakdown(highlight, hasDownloads)}
          >
            {formatGain(highlight.total)}
          </p>
          <p className="period-highlights__tile-period">{periodLabel}</p>
          <p className="period-highlights__tile-breakdown">
            {breakdown(highlight, hasDownloads)}
          </p>
        </>
      ) : (
        <>
          <p className="period-highlights__tile-value period-highlights__tile-value--empty">
            —
          </p>
          <p className="period-highlights__tile-period">{emptyHint}</p>
        </>
      )}
    </li>
  )
}

interface DayCellProps {
  day: DayHighlight | null
  hasDownloads: boolean
}

function DayCell({ day, hasDownloads }: DayCellProps) {
  if (!day) {
    return (
      <span
        className="period-highlights__muted"
        data-tooltip="No fully observed UTC day inside this release window"
      >
        —
      </span>
    )
  }
  return (
    <span data-tooltip={breakdown(day, hasDownloads)}>
      <span className="period-highlights__cell-value">{formatGain(day.total)}</span>{' '}
      <span className="period-highlights__cell-period">
        {formatHighlightDay(day.date)}
      </span>
    </span>
  )
}

interface WeekCellProps {
  week: WeekHighlight | null
  hasDownloads: boolean
}

function WeekCell({ week, hasDownloads }: WeekCellProps) {
  if (!week) {
    return (
      <span
        className="period-highlights__muted"
        data-tooltip="No complete ISO week lies fully inside this release window"
      >
        —
      </span>
    )
  }
  return (
    <span data-tooltip={`${week.key} · ${breakdown(week, hasDownloads)}`}>
      <span className="period-highlights__cell-value">{formatGain(week.total)}</span>{' '}
      <span className="period-highlights__cell-period">
        {formatHighlightWeek(week)}
      </span>
    </span>
  )
}

/**
 * Best day, best week and worst week — overall and per release.
 *
 * The three tiles answer the lifetime question ("when did the extension grow
 * most / least?") and the table repeats the same extremes inside each version's
 * active window. Every number is ranked by additive growth (Marketplace
 * installs + Open VSX downloads); partial days and weeks are never ranked, so a
 * half-collected current week cannot masquerade as the worst one.
 */
export default function PeriodHighlightsCard({ result, className }: Props) {
  const { bestDay, bestWeek, worstWeek, completeWeeks, hasDownloads, perRelease } =
    result

  if (bestDay === null) {
    return (
      <EmptyState
        icon="📆"
        title="Not enough history for best and worst periods"
        description="Daily growth needs at least two collected samples covering one full UTC day. Keep collecting and check back."
      />
    )
  }

  return (
    <div className={['period-highlights', className].filter(Boolean).join(' ')}>
      <ul
        className="period-highlights__tiles"
        aria-label="Best and worst periods across all collections"
      >
        <HighlightTile
          kind="best-day"
          label="Best day"
          measure="bestPeriodDay"
          highlight={bestDay}
          periodLabel={`${formatHighlightDay(bestDay.date)} (${WEEKDAY_SHORT[bestDay.dayOfWeek]})`}
          hasDownloads={hasDownloads}
          emptyHint="No fully observed day yet"
        />
        <HighlightTile
          kind="best-week"
          label="Best week"
          measure="bestPeriodWeek"
          highlight={bestWeek}
          periodLabel={bestWeek ? formatHighlightWeek(bestWeek) : ''}
          hasDownloads={hasDownloads}
          emptyHint="No complete ISO week yet"
        />
        <HighlightTile
          kind="worst-week"
          label="Worst week"
          measure="worstPeriodWeek"
          highlight={worstWeek}
          periodLabel={worstWeek ? formatHighlightWeek(worstWeek) : ''}
          hasDownloads={hasDownloads}
          emptyHint="No complete ISO week yet"
        />
      </ul>

      <p className="period-highlights__summary">
        Ranked by additive growth — Marketplace installs + Open VSX downloads —
        over {completeWeeks} complete ISO {completeWeeks === 1 ? 'week' : 'weeks'} of
        collected history. Partial days and weeks are never ranked.
      </p>

      {perRelease.length === 0 ? (
        <p className="period-highlights__empty">
          No releases recorded yet, so there is no per-release breakdown.
        </p>
      ) : (
        <div className="period-highlights__table-wrapper">
          <table
            className="period-highlights__table"
            aria-label="Best and worst periods per release"
          >
            <thead>
              <tr>
                <th scope="col">Release</th>
                <th scope="col">Published</th>
                <th scope="col" data-tooltip={measureTitle('bestPeriodDay')}>
                  Best day
                </th>
                <th scope="col" data-tooltip={measureTitle('bestPeriodWeek')}>
                  Best week
                </th>
                <th scope="col" data-tooltip={measureTitle('worstPeriodWeek')}>
                  Worst week
                </th>
              </tr>
            </thead>
            <tbody>
              {perRelease.map((release) => (
                <tr key={`${release.version}-${release.publishedAt}`}>
                  <th scope="row">{release.version}</th>
                  <td>{formatHighlightTimestamp(release.publishedAt)}</td>
                  <td>
                    <DayCell day={release.bestDay} hasDownloads={hasDownloads} />
                  </td>
                  <td>
                    <WeekCell week={release.bestWeek} hasDownloads={hasDownloads} />
                  </td>
                  <td>
                    <WeekCell week={release.worstWeek} hasDownloads={hasDownloads} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="period-highlights__note">
        Each release owns the span in which it was the newest published version. A
        release that stayed active for less than one complete ISO week shows “—” for
        its weeks instead of being compared on a partial one.
      </p>
    </div>
  )
}

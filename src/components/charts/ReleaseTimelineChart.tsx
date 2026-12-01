import type { ReleaseTimelineWindow } from '../../metrics/releaseTimeline'
import { formatReleaseDate } from './ReleaseImpactChart'

/**
 * Release timeline (P4-04, L2).
 *
 * A Gantt-style row per release: the bar spans the time the version was the
 * newest release, so the chart answers "which version was active on this date?"
 * without opening raw JSON. Rendered as a list rather than an SVG so every row
 * is readable text for assistive technology.
 */

export const RELEASE_TIMELINE_EMPTY_MESSAGE = 'No release windows available yet'

const MS_PER_DAY = 24 * 60 * 60 * 1000

export interface ReleaseTimelineRow extends ReleaseTimelineWindow {
  /** Percent from the left of the timeline track. */
  offsetPct: number
  /** Percent width of the bar (always visible, even for a one-day window). */
  widthPct: number
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

/**
 * Positions each window inside the full timeline span (oldest release → the
 * latest collected point). `minimumWidthPct` keeps sub-day windows visible.
 */
export function buildReleaseTimelineRows(
  windows: readonly ReleaseTimelineWindow[],
  asOfMs: number,
  minimumWidthPct = 1
): ReleaseTimelineRow[] {
  if (windows.length === 0) return []

  const starts = windows
    .map((window) => Date.parse(window.publishedAt))
    .filter((ms) => Number.isFinite(ms))
  const ends = windows
    .map((window) => Date.parse(window.windowEndAt))
    .filter((ms) => Number.isFinite(ms))

  if (starts.length === 0) return []

  const spanStart = Math.min(...starts)
  const rawEnd = Number.isFinite(asOfMs) ? Math.max(asOfMs, ...ends) : Math.max(...ends)
  const span = Math.max(1, rawEnd - spanStart)

  return windows.map((window) => {
    const startMs = Date.parse(window.publishedAt)
    const endMs = Date.parse(window.windowEndAt)
    const safeStart = Number.isFinite(startMs) ? startMs : spanStart
    const safeEnd = Number.isFinite(endMs) ? endMs : safeStart + MS_PER_DAY

    const offsetPct = clampPercent(((safeStart - spanStart) / span) * 100)
    const rawWidthPct = ((Math.max(safeEnd, safeStart + MS_PER_DAY) - safeStart) / span) * 100
    const widthPct = Math.max(
      Math.min(minimumWidthPct, 100 - offsetPct),
      Math.min(rawWidthPct, 100 - offsetPct)
    )

    return { ...window, offsetPct, widthPct }
  })
}

interface Props {
  windows: ReleaseTimelineWindow[]
  /** Latest collected point; used to size the timeline when it is the last window's end. */
  asOfMs: number
}

export default function ReleaseTimelineChart({ windows, asOfMs }: Props) {
  if (windows.length === 0) {
    return <p role="status">{RELEASE_TIMELINE_EMPTY_MESSAGE}</p>
  }

  const rows = buildReleaseTimelineRows(windows, asOfMs)
  const active = rows.find((row) => row.active)

  return (
    <div className="release-timeline">
      <p className="release-timeline__hint">
        Each bar is the span in which that version was the newest published release.
        {active
          ? ` ${active.version} is still active until the latest collected point (${formatReleaseDate(
              active.windowEndAt
            )}).`
          : ''}
      </p>
      <ol className="release-timeline__list" aria-label="Release timeline">
        {rows.map((row) => (
          <li
            key={row.version}
            className={[
              'release-timeline__row',
              row.active ? 'release-timeline__row--active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            data-active={row.active}
          >
            <div className="release-timeline__meta">
              <span className="release-timeline__version">{row.version}</span>
              {row.active && (
                <span className="release-timeline__badge">Active</span>
              )}
              <span className="release-timeline__dates">
                {formatReleaseDate(row.publishedAt)} →{' '}
                {formatReleaseDate(row.windowEndAt)}
              </span>
            </div>
            <div className="release-timeline__track">
              <span
                className="release-timeline__bar"
                style={{ left: `${row.offsetPct}%`, width: `${row.widthPct}%` }}
                data-tooltip={`${row.version}: ${row.durationDays} ${
                  row.durationDays === 1 ? 'day' : 'days'
                } as newest release`}
              />
            </div>
            <p className="release-timeline__detail">
              {row.durationDays} {row.durationDays === 1 ? 'day' : 'days'} as newest
              release · {row.installsPerDay.toFixed(1)} installs/day ·{' '}
              {row.installsGained.toLocaleString('en-US')} installs gained
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}

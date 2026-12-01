import type { Milestone } from '../../types/analytics'
import { countReachedMilestones } from '../../metrics/milestones'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  milestones: readonly Milestone[]
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `12.3 days` / `0 days`; an absent value renders as an em dash. */
export function formatDaysToReach(days: number | undefined): string {
  if (typeof days !== 'number' || !Number.isFinite(days)) return '—'
  if (days <= 0) return '0 days'
  return `${days.toFixed(1)} days`
}

/** `Nov 25, 2026` for an ISO timestamp; an absent value renders as an em dash. */
export function formatCrossedAt(crossedAt: string | undefined): string {
  if (!crossedAt) return '—'
  const ms = Date.parse(crossedAt)
  if (!Number.isFinite(ms)) return '—'
  return DATE_FORMAT.format(ms)
}

/**
 * Milestone velocity timeline.
 *
 * Reached targets show the interpolated crossing date and how long they took;
 * unreached targets show progress toward the target. A milestone is never
 * snapped to the next sample — the crossing time comes from
 * `computeMilestones` interpolation, so a 6-hour collection cadence does not
 * make a target look hours late.
 */
export default function MilestoneVelocityChart({ milestones }: Props) {
  if (milestones.length === 0) {
    return <p role="status">No install targets are configured.</p>
  }

  const reached = countReachedMilestones(milestones)

  return (
    <div className="milestone-velocity">
      <p className="milestone-velocity__summary" data-tooltip={measureTitle('milestoneVelocity')}>
        {reached} of {milestones.length} targets reached. Crossings are interpolated between
        the samples that bracket each target.
      </p>
      <ol className="milestone-velocity__list" aria-label="Milestone crossings">
        {milestones.map((milestone) => {
          const progress = Math.max(0, Math.min(100, milestone.progressPct))
          return (
            <li
              key={milestone.target}
              className="milestone-velocity__item"
              data-reached={milestone.reached}
            >
              <span className="milestone-velocity__target">
                {NUMBER_FORMAT.format(milestone.target)}
              </span>
              {milestone.reached ? (
                <>
                  <span className="milestone-velocity__days">
                    {formatDaysToReach(milestone.daysFromStart)} to reach
                  </span>
                  <span className="milestone-velocity__date">
                    {formatCrossedAt(milestone.crossedAt)}
                  </span>
                </>
              ) : (
                <>
                  <div
                    className="milestone-velocity__bar"
                    role="progressbar"
                    aria-label={`Progress to ${NUMBER_FORMAT.format(milestone.target)} installs`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progress)}
                  >
                    <span
                      className="milestone-velocity__fill"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <span className="milestone-velocity__days">
                    {Math.round(progress)}% there
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

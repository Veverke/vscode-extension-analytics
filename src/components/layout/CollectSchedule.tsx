import { useEffect, useState } from 'react'
import { formatCountdown, useCountdown } from '../../hooks/useCountdown'
import {
  COLLECT_SCHEDULE_LABEL,
  formatCollectTime,
  nextScheduledRun,
} from '../../hooks/useCollectSchedule'

interface Props {
  /** ISO timestamp of the most recent data collection run, or null. */
  lastRun: string | null
  /** ISO timestamp of the next scheduled collection run, or null. */
  nextRun: string | null
}

/**
 * Header badge with the collector's last and next run, plus a live countdown
 * to the next run.
 *
 * Rendered as a highlighted pill (gradient fill, glow border, clock icon,
 * stacked label/value pairs) so the collection schedule is easy to spot in the
 * otherwise quiet top bar. Hovering reveals the full cron description.
 */
export default function CollectSchedule({ lastRun, nextRun }: Props) {
  // The badge keeps counting down to a future run: once the scheduled time is
  // reached it rolls forward to the following cron boundary, so a dashboard
  // left open overnight never shows a stale target.
  const [target, setTarget] = useState(nextRun)

  useEffect(() => {
    setTarget(nextRun)
  }, [nextRun])

  const { remainingMs, isDue } = useCountdown(target)

  useEffect(() => {
    if (!isDue) return
    setTarget(nextScheduledRun(new Date()).toISOString())
  }, [isDue])

  return (
    <div
      className="app__collect-schedule"
      role="group"
      aria-label="Data collection schedule"
      data-tooltip={COLLECT_SCHEDULE_LABEL}
    >
      <span className="app__collect-schedule-icon" aria-hidden="true">
        🕒
      </span>
      <span className="app__collect-schedule-item">
        <span className="app__collect-schedule-label">Last run</span>
        <span className="app__collect-schedule-value">
          {formatCollectTime(lastRun)}
        </span>
      </span>
      <span className="app__collect-schedule-separator" aria-hidden="true" />
      <span className="app__collect-schedule-item">
        <span className="app__collect-schedule-label">Next run</span>
        <span className="app__collect-schedule-value-row">
          <span className="app__collect-schedule-value app__collect-schedule-value--next">
            {formatCollectTime(target)}
          </span>
          {target && (
            <span className="app__collect-schedule-countdown">
              {isDue ? 'due now' : `in ${formatCountdown(remainingMs)}`}
            </span>
          )}
        </span>
      </span>
    </div>
  )
}

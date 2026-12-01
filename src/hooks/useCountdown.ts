import { useEffect, useState } from 'react'

/** How often the countdown re-reads the wall clock. */
export const COUNTDOWN_TICK_MS = 1000

export interface Countdown {
  /** Milliseconds left until the target, clamped at 0. Null without a target. */
  remainingMs: number | null
  /** True once the target time has been reached (or passed). */
  isDue: boolean
}

const SECOND_MS = 1000
const SECONDS_PER_HOUR = 3600
const SECONDS_PER_MINUTE = 60

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * Milliseconds between `nowMs` and `targetIso`, clamped at zero so an elapsed
 * target never reports a negative remainder.
 */
export function remainingUntil(
  targetIso: string | null,
  nowMs: number = Date.now()
): number | null {
  if (!targetIso) return null
  const targetMs = Date.parse(targetIso)
  if (!Number.isFinite(targetMs)) return null
  return Math.max(0, targetMs - nowMs)
}

/**
 * Formats a remaining duration as a compact countdown: `2h 05m`, `12m 30s`,
 * `45s`, or `now` once it has elapsed. Rounds up so the displayed value only
 * reaches zero when the target really is reached.
 */
export function formatCountdown(remainingMs: number | null): string {
  if (remainingMs == null) return '—'
  if (remainingMs <= 0) return 'now'

  const totalSeconds = Math.ceil(remainingMs / SECOND_MS)
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR)
  const minutes = Math.floor(
    (totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE
  )
  const seconds = totalSeconds % SECONDS_PER_MINUTE

  if (hours > 0) return `${hours}h ${pad(minutes)}m`
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`
  return `${seconds}s`
}

/**
 * Ticks once a second and reports how long is left until `targetIso`.
 *
 * The interval lives in this hook — not in the shared layout — so only the
 * countdown re-renders every tick, and it stops when there is no target.
 */
export function useCountdown(targetIso: string | null): Countdown {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!targetIso) return

    // Re-read immediately so a freshly rolled target does not wait a full tick.
    setNowMs(Date.now())
    const intervalId = window.setInterval(
      () => setNowMs(Date.now()),
      COUNTDOWN_TICK_MS
    )
    return () => window.clearInterval(intervalId)
  }, [targetIso])

  const remainingMs = remainingUntil(targetIso, nowMs)
  return { remainingMs, isDue: remainingMs === 0 }
}

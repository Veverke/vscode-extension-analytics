import { useCallback, useState } from 'react'
import type { Goal } from '../metrics/goalProjection'
import { GOAL_LIMITS } from '../metrics/goalProjection'
import type { ForecastMetric } from '../metrics/forecastCone'

/**
 * Per-extension goal persistence (P5-04, P0 §5.7).
 *
 * Goals are a local preference, not collected data: they live in
 * `localStorage` under `analytics:goals:<extensionId>` and never leave the
 * browser. A missing, corrupted, or unwritable entry degrades to "no goal" —
 * `localStorage` may be disabled or full, and neither case may break a page.
 */

/** Storage key prefix; the extension id completes it. */
export const GOALS_STORAGE_PREFIX = 'analytics:goals:'

/** Metrics a goal may target. */
const GOAL_METRICS: readonly ForecastMetric[] = ['marketplaceInstalls', 'totalDownloads']

/** `analytics:goals:<extensionId>` */
export function goalsStorageKey(extensionId: string): string {
  return `${GOALS_STORAGE_PREFIX}${extensionId}`
}

/** Returns the browser storage when it exists and is usable, else `null`. */
function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    // Access can throw when storage is blocked by the host environment.
    return null
  }
}

/**
 * Validates a persisted goal.
 *
 * Tolerant on purpose: a missing `version` is treated as `1` (the only version
 * ever written), and any other malformed field collapses to `null` so a hand
 * edited or half-written entry cannot crash the workspace.
 */
export function parseGoal(raw: unknown): Goal | null {
  if (raw === null || typeof raw !== 'object') return null
  const candidate = raw as Record<string, unknown>

  const metric = candidate.metric
  if (typeof metric !== 'string' || !GOAL_METRICS.includes(metric as ForecastMetric)) {
    return null
  }

  const target = candidate.target
  if (typeof target !== 'number' || !Number.isFinite(target) || target < GOAL_LIMITS.minTarget) {
    return null
  }

  const version = candidate.version ?? 1
  if (version !== 1) return null

  const targetDate = candidate.targetDate
  const parsed: Goal = { version: 1, metric: metric as ForecastMetric, target }
  if (typeof targetDate === 'string' && Number.isFinite(Date.parse(targetDate))) {
    parsed.targetDate = targetDate
  }

  return parsed
}

/** Reads the stored goal for one extension; never throws. */
export function readGoal(extensionId: string, storage?: Storage): Goal | null {
  const store = resolveStorage(storage)
  if (!store) return null

  try {
    const raw = store.getItem(goalsStorageKey(extensionId))
    if (!raw) return null
    return parseGoal(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/** Persists (`goal`) or removes (`null`) the goal for one extension; never throws. */
export function writeGoal(extensionId: string, goal: Goal | null, storage?: Storage): void {
  const store = resolveStorage(storage)
  if (!store) return

  try {
    if (goal) {
      store.setItem(goalsStorageKey(extensionId), JSON.stringify(goal))
    } else {
      store.removeItem(goalsStorageKey(extensionId))
    }
  } catch {
    // Quota exceeded or storage disabled: the goal simply does not persist.
  }
}

export interface GoalsState {
  goal: Goal | null
  /** Persists a goal and re-renders the caller. */
  saveGoal: (goal: Goal) => void
  /** Removes the stored goal. */
  clearGoal: () => void
}

/**
 * Per-extension goal state.
 *
 * The stored value is re-read when `extensionId` changes (switching extensions
 * keeps this hook mounted), which is why the state carries the id it belongs to
 * instead of relying on a mount effect.
 */
export function useGoals(extensionId: string): GoalsState {
  const [state, setState] = useState<{ extensionId: string; goal: Goal | null }>(() => ({
    extensionId,
    goal: readGoal(extensionId),
  }))

  if (state.extensionId !== extensionId) {
    setState({ extensionId, goal: readGoal(extensionId) })
  }

  const saveGoal = useCallback(
    (goal: Goal) => {
      writeGoal(extensionId, goal)
      setState({ extensionId, goal })
    },
    [extensionId],
  )

  const clearGoal = useCallback(() => {
    writeGoal(extensionId, null)
    setState({ extensionId, goal: null })
  }, [extensionId])

  return { goal: state.goal, saveGoal, clearGoal }
}

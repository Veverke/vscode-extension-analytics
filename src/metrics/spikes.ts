import type { DataPoint, EventAnnotation, ReleaseEntry } from '../types/schema'
import {
  computeDailyDeltas,
  computeDailyInstalls,
  githubStarAccessor,
} from './dailyInstalls'
import { mean, MS_PER_DAY } from './stats'
import { parseIsoDate } from '../utils/dateBuckets'

/**
 * Statistical install spikes (P0 §5.5).
 *
 * A day is a spike when it clears **both** gates:
 *
 * ```text
 * zScore   >= 2
 * installs >= max(10, 2 × trailing 30-day mean)
 * ```
 *
 * The z-score gate alone would flag a single extra install when the recent
 * baseline is perfectly flat, and the absolute gate alone would flag a normal
 * day on a rapidly growing extension. Requiring both keeps the list short and
 * actionable. Fewer than 30 days of history returns an explicit
 * `insufficientHistory` result instead of a misleading empty list.
 */

/** Every threshold used by the detector, in one place (P0 §5.11). */
export const SPIKE_THRESHOLDS = Object.freeze({
  /** Minimum z-score for a spike. */
  zScore: 2,
  /** Trailing baseline window, in days. */
  windowDays: 30,
  /** Minimum baseline days before a z-score is trusted. */
  minBaselineDays: 7,
  /** Absolute floor: a spike must gain at least this many installs. */
  minInstalls: 10,
  /** …and at least this multiple of the trailing mean. */
  baselineMultiple: 2,
  /** Releases/events within ± this many days are reported as possible causes. */
  nearbyDays: 3,
  /** Below this much daily history, spike detection is not attempted. */
  minHistoryDays: 30,
})

export interface NearbyReleaseSignal {
  version: string
  publishedAt: string
}

export interface NearbyEventSignal {
  ts: string
  label: string
  type: EventAnnotation['type']
}

/** One statistically unusual day. */
export interface InstallSpike {
  /** UTC day, `YYYY-MM-DD`. */
  date: string
  /** 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number
  /** Installs gained that day. */
  installs: number
  /** Trailing 30-day mean installs/day (the baseline). */
  baseline: number
  /** Trailing 30-day standard deviation. */
  standardDeviation: number
  zScore: number
  /** Releases published within `SPIKE_THRESHOLDS.nearbyDays` of the spike. */
  nearbyReleases: NearbyReleaseSignal[]
  /** Events annotated within `SPIKE_THRESHOLDS.nearbyDays` of the spike. */
  nearbyEvents: NearbyEventSignal[]
  /** GitHub stars gained that day; `null` when there is no GitHub data. */
  starDelta: number | null
}

export interface InstallSpikeAnalysis {
  /** Spikes sorted by date ascending; empty when insufficient history. */
  spikes: InstallSpike[]
  /** True when the series covers fewer than `SPIKE_THRESHOLDS.minHistoryDays` days. */
  insufficientHistory: boolean
  /** Number of days with a derived install delta. */
  analyzedDays: number
  /** Days between the first and last analyzed day. */
  historyDays: number
}

export interface InstallSpikeInput {
  data: readonly DataPoint[]
  releases?: readonly ReleaseEntry[]
  events?: readonly EventAnnotation[]
}

function standardDeviation(values: readonly number[], average: number): number {
  if (values.length === 0) return 0
  const variance = mean(values.map((value) => (value - average) ** 2))
  return Math.sqrt(Math.max(0, variance))
}

function nearbyReleases(
  releases: readonly ReleaseEntry[],
  dayMs: number
): NearbyReleaseSignal[] {
  const windowMs = SPIKE_THRESHOLDS.nearbyDays * MS_PER_DAY
  return releases
    .map((release) => ({ release, ms: Date.parse(release.publishedAt) }))
    .filter((entry) => Number.isFinite(entry.ms) && Math.abs(entry.ms - dayMs) <= windowMs)
    .sort((a, b) => a.ms - b.ms)
    .map(({ release }) => ({
      version: release.version,
      publishedAt: release.publishedAt,
    }))
}

function nearbyEvents(
  events: readonly EventAnnotation[],
  dayMs: number
): NearbyEventSignal[] {
  const windowMs = SPIKE_THRESHOLDS.nearbyDays * MS_PER_DAY
  return events
    .map((event) => ({ event, ms: Date.parse(event.ts) }))
    .filter((entry) => Number.isFinite(entry.ms) && Math.abs(entry.ms - dayMs) <= windowMs)
    .sort((a, b) => a.ms - b.ms)
    .map(({ event }) => ({ ts: event.ts, label: event.label, type: event.type }))
}

/**
 * Finds statistically unusual install days.
 *
 * @param input - Time series plus optional releases/events used to explain a spike.
 */
export function detectInstallSpikes(input: InstallSpikeInput): InstallSpikeAnalysis {
  const releases = input.releases ?? []
  const events = input.events ?? []
  const daily = computeDailyInstalls(input.data)

  if (daily.length === 0) {
    return { spikes: [], insufficientHistory: true, analyzedDays: 0, historyDays: 0 }
  }

  const dayMs = daily.map((day) => parseIsoDate(day.date))
  const historyDays = (dayMs[dayMs.length - 1] - dayMs[0]) / MS_PER_DAY
  const insufficientHistory = historyDays < SPIKE_THRESHOLDS.minHistoryDays

  if (insufficientHistory) {
    return {
      spikes: [],
      insufficientHistory: true,
      analyzedDays: daily.length,
      historyDays,
    }
  }

  const starDeltas = new Map(
    computeDailyDeltas(input.data, githubStarAccessor).map((delta) => [delta.date, delta.value])
  )
  const hasGithub = starDeltas.size > 0
  const windowMs = SPIKE_THRESHOLDS.windowDays * MS_PER_DAY

  const spikes: InstallSpike[] = []
  let windowStart = 0

  for (let index = 0; index < daily.length; index++) {
    const cutoff = dayMs[index] - windowMs
    while (windowStart < index && dayMs[windowStart] < cutoff) windowStart += 1

    const baselineValues = daily.slice(windowStart, index).map((day) => day.installs)

    // Not enough trailing days yet: a mean/sigma from 1–2 samples is noise.
    if (baselineValues.length < SPIKE_THRESHOLDS.minBaselineDays) continue

    const baseline = mean(baselineValues)
    const deviation = standardDeviation(baselineValues, baseline)
    // A perfectly flat baseline has no statistical outliers by definition.
    const zScore = deviation > 0 ? (daily[index].installs - baseline) / deviation : 0
    const absoluteGate = Math.max(
      SPIKE_THRESHOLDS.minInstalls,
      SPIKE_THRESHOLDS.baselineMultiple * baseline
    )

    if (zScore < SPIKE_THRESHOLDS.zScore || daily[index].installs < absoluteGate) continue

    spikes.push({
      date: daily[index].date,
      dayOfWeek: daily[index].dayOfWeek,
      installs: daily[index].installs,
      baseline,
      standardDeviation: deviation,
      zScore,
      nearbyReleases: nearbyReleases(releases, dayMs[index]),
      nearbyEvents: nearbyEvents(events, dayMs[index]),
      starDelta: hasGithub ? starDeltas.get(daily[index].date) ?? 0 : null,
    })
  }

  return {
    spikes,
    insufficientHistory: false,
    analyzedDays: daily.length,
    historyDays,
  }
}

/**
 * The `limit` biggest spikes (by installs, then date) — the Growth workspace
 * shows the top 5 and links into the Insights investigation view.
 */
export function topInstallSpikes(
  spikes: readonly InstallSpike[],
  limit = 5
): InstallSpike[] {
  return [...spikes]
    .sort((a, b) => b.installs - a.installs || a.date.localeCompare(b.date))
    .slice(0, Math.max(0, limit))
}


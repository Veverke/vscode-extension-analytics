import type { DataPoint, ReleaseEntry } from '../types/schema'
import type { DeltaAccessor } from './dailyInstalls'
import { formatDayLabel, isoDate, isoWeekKey, isoWeekStartMs } from '../utils/dateBuckets'
import { mean, MS_PER_DAY } from './stats'

/**
 * Weekly (ISO-8601, UTC) time-series helpers for the GitHub workspace (P6-02).
 *
 * The collected counters are cumulative, so a "burst" is only visible once the
 * samples are bucketed. Everything here is pure, UTC-based, rendered nowhere,
 * and defensive about gaps: a collector outage must not look like a spike.
 */

const MS_PER_WEEK = 7 * MS_PER_DAY

/** Thresholds shared by the burst overlay and the correlation analysis. */
export const TIME_SERIES_THRESHOLDS = Object.freeze({
  /** Bucket length in weeks (ISO weeks, Monday → Sunday, UTC). */
  weeksPerBucket: 1,
  /** Weekly gain charts need at least this many buckets to be worth drawing. */
  minBuckets: 2,
})

/** One week of change for a cumulative counter. */
export interface WeeklyDeltaPoint {
  /** ISO-8601 week key, `YYYY-Www`. */
  weekKey: string
  /** Epoch ms of the Monday starting that week (UTC). */
  weekStartMs: number
  /**
   * Change over one week of the counter. When the collector skipped whole
   * weeks, `rawDelta` is divided by the number of weeks it spans, so every
   * bucket keeps representing exactly one week of growth.
   */
  value: number
  /**
   * Change between the two observed weeks before it is spread over
   * `weeksSpanned` — clamped at 0 unless the caller passed
   * `clampNegative: false`.
   */
  rawDelta: number
  /** Weeks the measurable change spans; `1` for consecutive weeks. */
  weeksSpanned: number
  /** Counter value at the end of the week. */
  cumulative: number
  /** Samples collected inside the week. */
  samples: number
}

export interface WeeklyDeltaOptions {
  /**
   * Clamp the change at 0. Cumulative counters (stars, forks, contributions)
   * can be corrected downward, and a negative "growth" bar would be a registry
   * correction, not lost interest — default `true`.
   */
  clampNegative?: boolean
}

interface WeekBucket {
  weekStartMs: number
  /** Timestamp of the newest sample seen in the week. */
  lastMs: number
  /** Counter value of the newest sample in the week. */
  lastValue: number
  samples: number
}


/**
 * Buckets a series into ISO weeks and returns the weekly change of a counter.
 *
 * `weeklyDelta(week) = last(metric, week) − last(metric, previousWeek)`.
 *
 * The first observed week has no previous week, so it yields no bucket: it is
 * the baseline, not growth. Weeks the collector skipped are not invented — the
 * change is spread over the weeks it actually spans and flagged through
 * `weeksSpanned`.
 *
 * @param data - Time series; any order accepted (sorted internally).
 * @param getValue - Accessor for the cumulative counter to diff.
 * @param options - `clampNegative` (default `true`).
 * @returns Weekly buckets sorted by week start; empty when fewer than 2 weeks of data.
 */
export function computeWeeklyDeltas(
  data: readonly DataPoint[],
  getValue: DeltaAccessor,
  options: WeeklyDeltaOptions = {}
): WeeklyDeltaPoint[] {
  const { clampNegative = true } = options
  const buckets = new Map<string, WeekBucket>()

  for (const point of data) {
    const ms = Date.parse(point.ts)
    const value = getValue(point)
    if (!Number.isFinite(ms) || typeof value !== 'number' || !Number.isFinite(value)) continue

    const weekKey = isoWeekKey(ms)
    const existing = buckets.get(weekKey)
    if (!existing) {
      buckets.set(weekKey, {
        weekStartMs: isoWeekStartMs(ms),
        lastMs: ms,
        lastValue: value,
        samples: 1,
      })
      continue
    }

    existing.samples += 1
    // Keep the newest sample of the week as the week's closing value.
    if (ms >= existing.lastMs) {
      existing.lastMs = ms
      existing.lastValue = value
    }
  }

  const weeks = Array.from(buckets.entries())
    .map(([weekKey, bucket]) => ({ weekKey, ...bucket }))
    .sort((left, right) => left.weekStartMs - right.weekStartMs)

  const result: WeeklyDeltaPoint[] = []
  for (let index = 1; index < weeks.length; index++) {
    const previous = weeks[index - 1]
    const current = weeks[index]
    const weeksSpanned = Math.max(
      1,
      Math.round((current.weekStartMs - previous.weekStartMs) / MS_PER_WEEK)
    )
    const measured = current.lastValue - previous.lastValue
    const rawDelta = clampNegative ? Math.max(0, measured) : measured

    result.push({
      weekKey: current.weekKey,
      weekStartMs: current.weekStartMs,
      value: rawDelta / weeksSpanned,
      rawDelta,
      weeksSpanned,
      cumulative: current.lastValue,
      samples: current.samples,
    })
  }

  return result
}

/**
 * Z-score normalization used by the burst overlay: `z = (value − mean) / max(σ, 1)`.
 *
 * The `max(σ, 1)` floor keeps a perfectly flat series (σ = 0) from producing
 * `±Infinity`; it normalizes to a row of zeros, which is the honest picture of
 * "nothing moved relative to nothing".
 *
 * @param values - Raw weekly values.
 * @returns One z-score per input value, in the same order.
 */
export function normalizeSeries(values: readonly number[]): number[] {
  if (values.length === 0) return []

  const average = mean(values)
  const variance = mean(values.map((value) => (value - average) ** 2))
  const deviation = Math.sqrt(Math.max(0, variance))
  const denominator = Math.max(deviation, 1)

  return values.map((value) => (value - average) / denominator)
}

/** One pair of weekly values that both series observed in the same week. */
export interface AlignedWeek {
  weekKey: string
  weekStartMs: number
  /** Value of the first series in that week. */
  a: number
  /** Value of the second series in that week. */
  b: number
}

/**
 * Inner-joins two weekly series on their week key.
 *
 * Correlating two channels is only meaningful on weeks both channels observed:
 * pairing a GitHub week with a Marketplace week that had no GitHub sample would
 * fabricate a zero.
 */
export function alignWeeklySeries(
  a: readonly WeeklyDeltaPoint[],
  b: readonly WeeklyDeltaPoint[]
): AlignedWeek[] {
  const byWeek = new Map(b.map((point) => [point.weekKey, point]))
  const aligned: AlignedWeek[] = []

  for (const point of a) {
    const other = byWeek.get(point.weekKey)
    if (!other) continue
    aligned.push({
      weekKey: point.weekKey,
      weekStartMs: point.weekStartMs,
      a: point.value,
      b: other.value,
    })
  }

  return aligned.sort((left, right) => left.weekStartMs - right.weekStartMs)
}


/** The channels the burst overlay can draw. Every channel except `installs` is optional. */
export interface BurstChannels {
  installs: readonly WeeklyDeltaPoint[]
  stars?: readonly WeeklyDeltaPoint[]
  commits?: readonly WeeklyDeltaPoint[]
  contributions?: readonly WeeklyDeltaPoint[]
}

/** One row of the burst overlay: raw weekly values plus their z-scores. */
export interface WeeklyBurstRow {
  weekKey: string
  /** Short axis label, e.g. `Jun 1`. */
  label: string
  /** Raw weekly install gain. */
  installs: number
  /** Raw weekly star gain; `null` when GitHub was not collected that week. */
  stars: number | null
  /** Raw weekly non-owner commit gain; `null` when the breakdown is absent. */
  commits: number | null
  /** Raw weekly non-owner contribution gain; `null` when GitHub was not collected. */
  contributions: number | null
  /** Releases published inside the week. */
  releases: number
  installsZ: number
  starsZ: number | null
  commitsZ: number | null
  contributionsZ: number | null
}

export interface WeeklyBurstInput {
  channels: BurstChannels
  /** Releases drawn as bars on their own categorical axis. */
  releases?: readonly ReleaseEntry[]
}

/** Z-scores a channel, leaving missing weeks as `null` instead of a fake mean. */
function zScores(values: readonly (number | null)[]): (number | null)[] {
  const present = values.filter((value): value is number => value !== null)
  const normalized = normalizeSeries(present)
  let cursor = 0
  return values.map((value) => (value === null ? null : normalized[cursor++]))
}

/**
 * Builds the burst-overlay rows (normalized weekly deltas + release counts).
 *
 * Rows cover the union of weeks observed by any channel, so a week with stars
 * but no installs still shows up instead of shifting the x-axis. Release counts
 * use their own axis: a week with three releases and a week with three stars are
 * not the same magnitude.
 */
export function buildWeeklyBurst(input: WeeklyBurstInput): WeeklyBurstRow[] {
  const { channels, releases = [] } = input

  const weeks = new Map<string, number>()
  const collect = (series: readonly WeeklyDeltaPoint[] | undefined) => {
    for (const point of series ?? []) weeks.set(point.weekKey, point.weekStartMs)
  }
  collect(channels.installs)
  collect(channels.stars)
  collect(channels.commits)
  collect(channels.contributions)

  const ordered = Array.from(weeks.entries()).sort(([, left], [, right]) => left - right)
  if (ordered.length === 0) return []

  const bySeries = (series: readonly WeeklyDeltaPoint[] | undefined) =>
    new Map((series ?? []).map((point) => [point.weekKey, point.value]))
  const installs = bySeries(channels.installs)
  const stars = bySeries(channels.stars)
  const commits = bySeries(channels.commits)
  const contributions = bySeries(channels.contributions)

  const releaseMs = releases
    .map((release) => Date.parse(release.publishedAt))
    .filter((ms) => Number.isFinite(ms))

  const rows: WeeklyBurstRow[] = ordered.map(([weekKey, weekStartMs]) => {
    const weekEndMs = weekStartMs + MS_PER_WEEK
    return {
      weekKey,
      label: formatDayLabel(isoDate(weekStartMs)),
      installs: installs.get(weekKey) ?? 0,
      stars: stars.get(weekKey) ?? null,
      commits: commits.get(weekKey) ?? null,
      contributions: contributions.get(weekKey) ?? null,
      releases: releaseMs.filter((ms) => ms >= weekStartMs && ms < weekEndMs).length,
      installsZ: 0,
      starsZ: null,
      commitsZ: null,
      contributionsZ: null,
    }
  })

  const installsZ = normalizeSeries(rows.map((row) => row.installs))
  const starsZ = zScores(rows.map((row) => row.stars))
  const commitsZ = zScores(rows.map((row) => row.commits))
  const contributionsZ = zScores(rows.map((row) => row.contributions))

  return rows.map((row, index) => ({
    ...row,
    installsZ: installsZ[index],
    starsZ: starsZ[index],
    commitsZ: commitsZ[index],
    contributionsZ: contributionsZ[index],
  }))
}


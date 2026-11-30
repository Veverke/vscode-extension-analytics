import { WEEKDAY_SHORT, type DailyInstall } from './dailyInstalls'
import { percentile } from './stats'
import {
  daysInMonth,
  formatDayLabel,
  formatMonthLabel,
  isoDate,
  isoWeekKey,
  isoWeekStartMs,
  monthStartDate,
  parseIsoDate,
  utcDayStartMs,
} from '../utils/dateBuckets'

/**
 * Install cohort matrix for the Growth workspace (P0 §5.5).
 *
 * Two groupings are supported:
 *
 * - `calendar`: rows are UTC months (`YYYY-MM`), columns are days 1–31.
 * - `weekday`: rows are ISO-8601 weeks (Monday → Sunday), columns are Sun–Sat.
 *
 * Intensity uses **quantile buckets (0–4)** instead of `value / max`, so a
 * single extreme day cannot flatten every other cell into the lowest color.
 * Missing days (outside the collected span, or a day the month does not have)
 * stay `null` and render neutral — they are never reported as zero growth.
 */

export type CohortMode = 'calendar' | 'weekday'

/** 0 = no data / no installs, 1 = lowest quartile … 4 = above the 75th percentile. */
export type CohortIntensity = 0 | 1 | 2 | 3 | 4

export const COHORT_MODES: readonly CohortMode[] = ['calendar', 'weekday']

export const COHORT_MODE_LABELS: Readonly<Record<CohortMode, string>> = Object.freeze({
  calendar: 'Calendar',
  weekday: 'Weekday',
})

/** Highest intensity bucket; the UI renders `0..COHORT_MAX_INTENSITY` swatches. */
export const COHORT_MAX_INTENSITY: CohortIntensity = 4

/** Quantiles (of the positive cells) that separate intensity buckets 1–4. */
export const COHORT_QUANTILES: readonly number[] = Object.freeze([0.25, 0.5, 0.75])

/** Legend order, least → most intense. */
export const COHORT_INTENSITIES: readonly CohortIntensity[] = Object.freeze([
  0, 1, 2, 3, 4,
])

/** One heatmap cell. */
export interface CohortCell {
  /** 1–31 in calendar mode, 0–6 (Sunday → Saturday) in weekday mode. */
  column: number
  /** Short column label that also names the cell for screen readers. */
  label: string
  /** UTC day this cell represents; `null` when the calendar has no such day. */
  date: string | null
  /** Installs gained that day; `null` when no sample covers it. */
  installs: number | null
  intensity: CohortIntensity
}

/** One heatmap row (a month or an ISO week). */
export interface CohortRow {
  /** Stable row key: `YYYY-MM` or `YYYY-Www`. */
  key: string
  /** Short row label, e.g. `Jun 2026` or `W23`. */
  label: string
  /** First UTC day covered by the row. */
  startDate: string
  /** Longer description used as the row header's tooltip. */
  title: string
  cells: CohortCell[]
}

/** Complete heatmap matrix for one mode. */
export interface CohortMatrix {
  mode: CohortMode
  /** Row-header caption, e.g. `Month` or `ISO week`. */
  rowHeading: string
  /** Column-header caption, e.g. `Day of month` or `Weekday`. */
  columnHeading: string
  /** Column labels, in render order. */
  columns: string[]
  rows: CohortRow[]
  /** Quantile boundaries applied to positive values, ascending. */
  thresholds: number[]
  /** Installs across every cell in the matrix. */
  totalInstalls: number
  /** Largest single-day install value in the matrix; `0` when empty. */
  maxInstalls: number
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

const CALENDAR_COLUMNS = Array.from({ length: 31 }, (_unused, index) => String(index + 1))

/**
 * Quantile boundaries for the intensity buckets.
 * No positive values → three zeros, so every positive cell maps to bucket 1.
 */
export function cohortThresholds(values: readonly (number | null)[]): number[] {
  const positive = values.filter(
    (value): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value > 0
  )
  if (positive.length === 0) return COHORT_QUANTILES.map(() => 0)
  return COHORT_QUANTILES.map((q) => percentile(positive, q))
}

/**
 * Maps a daily value onto its intensity bucket.
 * `null`, zero, and non-finite values are bucket `0` (neutral); bucket `1` is
 * "at or below the 25th percentile" and bucket `4` is "above the 75th".
 */
export function cohortIntensity(
  value: number | null,
  thresholds: readonly number[]
): CohortIntensity {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0
  if (value <= thresholds[0]) return 1
  if (value <= thresholds[1]) return 2
  if (value <= thresholds[2]) return 3
  return 4
}

function buildCalendarMatrix(daily: readonly DailyInstall[]): CohortMatrix {
  const byMonth = new Map<string, Map<number, number>>()

  for (const day of daily) {
    const yearMonth = day.date.slice(0, 7)
    const dayOfMonth = Number(day.date.slice(8, 10))
    const bucket = byMonth.get(yearMonth)
    if (bucket) {
      bucket.set(dayOfMonth, day.installs)
    } else {
      byMonth.set(yearMonth, new Map([[dayOfMonth, day.installs]]))
    }
  }

  const rows: CohortRow[] = Array.from(byMonth.keys())
    .sort((a, b) => a.localeCompare(b))
    .map((yearMonth) => {
      const values = byMonth.get(yearMonth) ?? new Map<number, number>()
      const dayCount = daysInMonth(yearMonth)
      const cells: CohortCell[] = CALENDAR_COLUMNS.map((label) => {
        const column = Number(label)
        if (column > dayCount) {
          return { column, label, date: null, installs: null, intensity: 0 }
        }
        const date = `${yearMonth}-${String(column).padStart(2, '0')}`
        return {
          column,
          label,
          date,
          installs: values.get(column) ?? null,
          intensity: 0,
        }
      })

      return {
        key: yearMonth,
        label: formatMonthLabel(yearMonth),
        startDate: monthStartDate(yearMonth),
        title: formatMonthLabel(yearMonth),
        cells,
      }
    })

  return finishMatrix({
    mode: 'calendar',
    rowHeading: 'Month',
    columnHeading: 'Day of month',
    columns: CALENDAR_COLUMNS,
    rows,
  })
}

interface WeekBucket {
  startDate: string
  values: Map<string, number>
}

function buildWeekdayMatrix(daily: readonly DailyInstall[]): CohortMatrix {
  const byWeek = new Map<string, WeekBucket>()

  for (const day of daily) {
    const ms = parseIsoDate(day.date)
    if (!Number.isFinite(ms)) continue
    const key = isoWeekKey(ms)
    const bucket = byWeek.get(key)
    if (bucket) {
      bucket.values.set(day.date, day.installs)
    } else {
      byWeek.set(key, {
        startDate: isoDate(isoWeekStartMs(ms)),
        values: new Map([[day.date, day.installs]]),
      })
    }
  }

  const columns = [...WEEKDAY_SHORT]

  const rows: CohortRow[] = Array.from(byWeek.entries())
    .sort(([, a], [, b]) => a.startDate.localeCompare(b.startDate))
    .map(([key, bucket]) => {
      const mondayMs = parseIsoDate(bucket.startDate)
      // Rows are ISO weeks (Mon → Sun) rendered in Sun → Sat columns, so the
      // Sunday cell is the ISO week's own closing day (Monday + 6); Monday
      // through Saturday follow in columns 1–6.
      const cells: CohortCell[] = columns.map((label, column) => {
        const offsetFromMonday = column === 0 ? 6 : column - 1
        const date = isoDate(utcDayStartMs(mondayMs) + offsetFromMonday * MS_PER_DAY)
        return {
          column,
          label,
          date,
          installs: bucket.values.get(date) ?? null,
          intensity: 0,
        }
      })

      return {
        key,
        label: `W${key.slice(-2)}`,
        startDate: bucket.startDate,
        title: `Week of ${formatDayLabel(bucket.startDate)}`,
        cells,
      }
    })

  return finishMatrix({
    mode: 'weekday',
    rowHeading: 'ISO week',
    columnHeading: 'Weekday',
    columns,
    rows,
  })
}

/** Computes thresholds over the finished cells, then assigns intensities. */
function finishMatrix(
  matrix: Omit<CohortMatrix, 'thresholds' | 'totalInstalls' | 'maxInstalls'>
): CohortMatrix {
  const values = matrix.rows.flatMap((row) => row.cells.map((cell) => cell.installs))
  const thresholds = cohortThresholds(values)

  let totalInstalls = 0
  let maxInstalls = 0
  for (const row of matrix.rows) {
    for (const cell of row.cells) {
      if (cell.installs === null) continue
      cell.intensity = cohortIntensity(cell.installs, thresholds)
      totalInstalls += cell.installs
      maxInstalls = Math.max(maxInstalls, cell.installs)
    }
  }

  return { ...matrix, thresholds, totalInstalls, maxInstalls }
}

/**
 * Builds the heatmap matrix for one mode.
 *
 * @param daily - Output of `computeDailyInstalls` (any order accepted).
 * @param mode - `calendar` (months × days) or `weekday` (ISO weeks × Sun–Sat).
 */
export function computeCohortMatrix(
  daily: readonly DailyInstall[],
  mode: CohortMode
): CohortMatrix {
  return mode === 'weekday' ? buildWeekdayMatrix(daily) : buildCalendarMatrix(daily)
}

/** Builds both matrices so the workspace can toggle modes without recomputing. */
export function computeCohortMatrices(
  daily: readonly DailyInstall[]
): Record<CohortMode, CohortMatrix> {
  return {
    calendar: computeCohortMatrix(daily, 'calendar'),
    weekday: computeCohortMatrix(daily, 'weekday'),
  }
}


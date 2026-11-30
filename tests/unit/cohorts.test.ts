import { describe, expect, it } from 'vitest'
import {
  COHORT_MAX_INTENSITY,
  COHORT_MODES,
  cohortIntensity,
  cohortThresholds,
  computeCohortMatrices,
  computeCohortMatrix,
  type CohortMatrix,
} from '../../src/metrics/cohorts'
import type { DailyInstall } from '../../src/metrics/dailyInstalls'

function day(date: string, dayOfWeek: number, installs: number): DailyInstall {
  return { date, dayOfWeek, installs }
}

function cell(matrix: CohortMatrix, rowKey: string, column: number) {
  const row = matrix.rows.find((candidate) => candidate.key === rowKey)
  if (!row) throw new Error(`Missing row ${rowKey}`)
  const found = row.cells.find((candidate) => candidate.column === column)
  if (!found) throw new Error(`Missing column ${column}`)
  return found
}

describe('cohortIntensity / cohortThresholds', () => {
  it('maps missing, zero, and non-finite values to the neutral bucket', () => {
    const thresholds = [1, 2, 3]
    expect(cohortIntensity(null, thresholds)).toBe(0)
    expect(cohortIntensity(0, thresholds)).toBe(0)
    expect(cohortIntensity(Number.NaN, thresholds)).toBe(0)
    expect(cohortIntensity(-5, thresholds)).toBe(0)
  })

  it('places values into the four quartile buckets', () => {
    const thresholds = [10, 20, 30]
    expect(cohortIntensity(5, thresholds)).toBe(1)
    expect(cohortIntensity(10, thresholds)).toBe(1)
    expect(cohortIntensity(15, thresholds)).toBe(2)
    expect(cohortIntensity(25, thresholds)).toBe(3)
    expect(cohortIntensity(100, thresholds)).toBe(4)
  })

  it('uses quantiles of the positive values only', () => {
    // Positive values: 1, 2, 3, 4 → p25 1.75, p50 2.5, p75 3.25
    expect(cohortThresholds([0, 1, 2, 3, 4, null])).toEqual([1.75, 2.5, 3.25])
  })

  it('returns three zero boundaries when there is no positive data', () => {
    expect(cohortThresholds([])).toEqual([0, 0, 0])
    expect(cohortThresholds([0, null])).toEqual([0, 0, 0])
  })
})

describe('computeCohortMatrix — calendar', () => {
  it('returns the documented shape for an empty series', () => {
    const matrix = computeCohortMatrix([], 'calendar')
    expect(matrix.mode).toBe('calendar')
    expect(matrix.rowHeading).toBe('Month')
    expect(matrix.columnHeading).toBe('Day of month')
    expect(matrix.columns).toHaveLength(31)
    expect(matrix.rows).toEqual([])
    expect(matrix.totalInstalls).toBe(0)
    expect(matrix.maxInstalls).toBe(0)
  })

  it('groups days by UTC month, in ascending order', () => {
    const matrix = computeCohortMatrix(
      [
        day('2026-05-31', 0, 4),
        day('2026-05-01', 5, 1),
        day('2026-06-02', 2, 9),
        day('2026-06-03', 3, 0),
      ],
      'calendar'
    )

    expect(matrix.rows.map((row) => row.key)).toEqual(['2026-05', '2026-06'])
    expect(matrix.rows.map((row) => row.label)).toEqual(['May 2026', 'Jun 2026'])
    expect(cell(matrix, '2026-05', 1).installs).toBe(1)
    expect(cell(matrix, '2026-05', 31).installs).toBe(4)
    expect(cell(matrix, '2026-06', 2).installs).toBe(9)
    expect(cell(matrix, '2026-06', 3).installs).toBe(0)
    // A day without a sample is null (neutral), never 0.
    expect(cell(matrix, '2026-06', 4).installs).toBeNull()
    expect(cell(matrix, '2026-06', 4).date).toBe('2026-06-04')
    expect(matrix.totalInstalls).toBe(14)
    expect(matrix.maxInstalls).toBe(9)
  })

  it('marks days that do not exist in a month as unavailable', () => {
    const matrix = computeCohortMatrix([day('2026-02-01', 0, 1)], 'calendar')
    const february = matrix.rows[0]

    expect(february.cells).toHaveLength(31)
    expect(february.cells[27]).toMatchObject({ column: 28, date: '2026-02-28' })
    expect(february.cells[28]).toMatchObject({
      column: 29,
      date: null,
      installs: null,
      intensity: 0,
    })
    expect(february.cells[30].date).toBeNull()
  })

  it('keeps an extreme day from flattening the rest of the grid', () => {
    const matrix = computeCohortMatrix(
      [
        day('2026-06-01', 1, 1),
        day('2026-06-02', 2, 2),
        day('2026-06-03', 3, 3),
        day('2026-06-04', 4, 4),
        day('2026-06-05', 5, 5),
        day('2026-06-06', 6, 1_000),
      ],
      'calendar'
    )

    const intensities = [1, 2, 3, 4, 5, 6].map(
      (column) => cell(matrix, '2026-06', column).intensity
    )

    expect(intensities[5]).toBe(COHORT_MAX_INTENSITY)
    expect(new Set(intensities.slice(0, 5)).size).toBeGreaterThan(1)
  })
})

describe('computeCohortMatrix — weekday', () => {
  it('builds ISO-week rows with Sunday-first columns', () => {
    // 2026-06-01 is a Monday, so the row starts on Sunday 2026-05-31.
    const matrix = computeCohortMatrix(
      [day('2026-06-01', 1, 10), day('2026-06-02', 2, 20), day('2026-06-07', 0, 30)],
      'weekday'
    )

    expect(matrix.mode).toBe('weekday')
    expect(matrix.rowHeading).toBe('ISO week')
    expect(matrix.columnHeading).toBe('Weekday')
    expect(matrix.columns).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])

    expect(matrix.rows).toHaveLength(1)
    expect(matrix.rows[0].key).toBe('2026-W23')
    expect(matrix.rows[0].label).toBe('W23')
    expect(matrix.rows[0].startDate).toBe('2026-06-01')

    // Sunday cell is the Sunday that closes the ISO week (2026-06-07).
    expect(cell(matrix, '2026-W23', 0)).toMatchObject({
      date: '2026-06-07',
      installs: 30,
    })
    expect(cell(matrix, '2026-W23', 1)).toMatchObject({
      date: '2026-06-01',
      installs: 10,
    })
    expect(cell(matrix, '2026-W23', 2)).toMatchObject({
      date: '2026-06-02',
      installs: 20,
    })
    expect(cell(matrix, '2026-W23', 3).installs).toBeNull()
  })

  it('splits weeks across a year boundary by ISO week key', () => {
    const matrix = computeCohortMatrix(
      [day('2026-12-31', 4, 5), day('2027-01-01', 5, 6)],
      'weekday'
    )

    expect(matrix.rows.map((row) => row.key)).toEqual(['2026-W53'])
    expect(matrix.totalInstalls).toBe(11)
  })

  it('skips unparsable dates', () => {
    const matrix = computeCohortMatrix([day('nope', 0, 5)], 'weekday')
    expect(matrix.rows).toEqual([])
  })
})

describe('computeCohortMatrices', () => {
  it('returns one matrix per mode with the same totals', () => {
    const matrices = computeCohortMatrices([
      day('2026-06-01', 1, 10),
      day('2026-06-02', 2, 20),
    ])

    expect(Object.keys(matrices).sort()).toEqual([...COHORT_MODES].sort())
    expect(matrices.calendar.totalInstalls).toBe(30)
    expect(matrices.weekday.totalInstalls).toBe(30)
    expect(matrices.calendar.mode).toBe('calendar')
    expect(matrices.weekday.mode).toBe('weekday')
  })
})


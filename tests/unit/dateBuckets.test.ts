import { describe, expect, it } from 'vitest'
import {
  daysInMonth,
  formatDayLabel,
  formatMonthLabel,
  isoDate,
  isoWeekKey,
  isoWeekStartMs,
  monthKey,
  monthStartDate,
  parseIsoDate,
  utcDayStartMs,
} from '../../src/utils/dateBuckets'

const DAY_MS = 24 * 60 * 60 * 1000

describe('utcDayStartMs / isoDate', () => {
  it('floors to UTC midnight regardless of the time of day', () => {
    const ms = Date.UTC(2026, 4, 18, 22, 45)
    expect(utcDayStartMs(ms)).toBe(Date.UTC(2026, 4, 18))
    expect(isoDate(ms)).toBe('2026-05-18')
  })

  it('formats the UTC day, not the local day', () => {
    // 00:30 UTC is still the same UTC day even if it is the previous day locally.
    expect(isoDate(Date.UTC(2026, 0, 1, 0, 30))).toBe('2026-01-01')
  })
})

describe('parseIsoDate', () => {
  it('parses YYYY-MM-DD as UTC midnight', () => {
    expect(parseIsoDate('2026-06-01')).toBe(Date.UTC(2026, 5, 1))
  })

  it('rejects malformed dates', () => {
    expect(parseIsoDate('2026-6-1')).toBeNaN()
    expect(parseIsoDate('not-a-date')).toBeNaN()
    expect(parseIsoDate('')).toBeNaN()
  })
})

describe('isoWeekStartMs / isoWeekKey', () => {
  it('treats Monday as the start of the ISO week', () => {
    // 2026-06-01 is a Monday.
    expect(isoDate(isoWeekStartMs(Date.UTC(2026, 5, 1)))).toBe('2026-06-01')
    expect(isoDate(isoWeekStartMs(Date.UTC(2026, 5, 7)))).toBe('2026-06-01')
  })

  it('puts Sunday in the week that started the previous Monday', () => {
    // 2026-06-07 is a Sunday; its ISO week starts 2026-06-01.
    expect(isoWeekKey(Date.UTC(2026, 5, 7))).toBe('2026-W23')
    expect(isoWeekKey(Date.UTC(2026, 5, 8))).toBe('2026-W24')
  })

  it('numbers weeks across a year boundary by the dominant ISO year', () => {
    // 2026 starts on a Thursday, so it has 53 ISO weeks:
    // 2027-01-01 (Friday) still belongs to 2026-W53.
    expect(isoWeekKey(Date.UTC(2027, 0, 1))).toBe('2026-W53')
    expect(isoWeekKey(Date.UTC(2027, 0, 4))).toBe('2027-W01')
  })

  it('assigns the first days of January to the previous ISO year when needed', () => {
    // 2025-01-01 is a Wednesday; 2024 has 52 weeks, so Jan 1 2025 is 2025-W01.
    expect(isoWeekKey(Date.UTC(2025, 0, 1))).toBe('2025-W01')
    // 2021-01-01 (Friday) belongs to 2020-W53.
    expect(isoWeekKey(Date.UTC(2021, 0, 1))).toBe('2020-W53')
  })
})

describe('month helpers', () => {
  it('builds month keys and first days', () => {
    const ms = Date.UTC(2026, 5, 17)
    expect(monthKey(ms)).toBe('2026-06')
    expect(monthStartDate('2026-06')).toBe('2026-06-01')
  })

  it('counts days per month including leap years', () => {
    expect(daysInMonth('2026-01')).toBe(31)
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2024-02')).toBe(29)
    expect(daysInMonth('2026-04')).toBe(30)
  })

  it('returns 0 for an invalid month', () => {
    expect(daysInMonth('not-a-month')).toBe(0)
  })
})

describe('labels', () => {
  it('formats months and days in UTC', () => {
    expect(formatMonthLabel('2026-06')).toBe('Jun 2026')
    expect(formatDayLabel('2026-06-01')).toBe('Jun 1')
  })

  it('falls back to the raw input when it cannot be parsed', () => {
    expect(formatMonthLabel('nope')).toBe('nope')
    expect(formatDayLabel('nope')).toBe('nope')
  })

  it('keeps a day at the end of a month in that month', () => {
    const ms = Date.UTC(2026, 5, 30, 23, 59)
    expect(isoDate(ms + DAY_MS)).toBe('2026-07-01')
  })
})

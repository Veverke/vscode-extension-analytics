import { describe, expect, it } from 'vitest'
import { computePeriodHighlights } from '../../src/metrics/periodHighlights'
import type { ReleaseEntry } from '../../src/types/schema'
import { makePoint } from './helpers/series'

const MS_PER_DAY = 24 * 60 * 60 * 1000
/** Monday, ISO week 2026-W02. */
const START = '2026-01-05T00:00:00.000Z'

function release(version: string, publishedAt: string): ReleaseEntry {
  return { version, publishedAt, installsAtRelease: 0 }
}

/**
 * Daily samples starting at `START` (UTC midnight). `installsByDay[i]` and
 * `downloadsByDay[i]` are the gains credited to day `i` (the difference between
 * sample `i` and `i + 1`), so a one-day-later sample closes each day fully.
 */
function series(
  installsByDay: readonly number[],
  downloadsByDay?: readonly number[]
) {
  const startMs = Date.parse(START)
  let installs = 1000
  let downloads = 500
  const hasDownloads = downloadsByDay !== undefined

  const points = [
    makePoint(START, { installs, downloads: hasDownloads ? downloads : null }),
  ]

  installsByDay.forEach((gain, index) => {
    installs += gain
    downloads += downloadsByDay?.[index] ?? 0
    points.push(
      makePoint(new Date(startMs + (index + 1) * MS_PER_DAY).toISOString(), {
        installs,
        downloads: hasDownloads ? downloads : null,
      })
    )
  })

  return points
}

/** 21 days: 280 installs in week 1, 35 in week 2, 100 in week 3. */
const THREE_WEEKS = [
  10, 20, 30, 40, 50, 60, 70,
  5, 5, 5, 5, 5, 5, 5,
  100, 0, 0, 0, 0, 0, 0,
]

describe('computePeriodHighlights', () => {
  it('returns null extremes when there is no full day of history', () => {
    expect(computePeriodHighlights({ data: [] })).toMatchObject({
      bestDay: null,
      bestWeek: null,
      worstWeek: null,
      completeWeeks: 0,
      hasDownloads: false,
      perRelease: [],
    })

    const sameInstant = [
      makePoint(START, { installs: 100 }),
      makePoint(START, { installs: 120 }),
    ]
    expect(computePeriodHighlights({ data: sameInstant })).toMatchObject({
      bestDay: null,
      bestWeek: null,
      perRelease: [],
    })
  })

  it('ignores samples without a usable install count', () => {
    const result = computePeriodHighlights({
      data: [
        makePoint(START, { installs: Number.NaN }),
        makePoint('2026-01-06T00:00:00.000Z', { installs: 110 }),
      ],
    })

    expect(result.bestDay).toBeNull()
    expect(result.completeWeeks).toBe(0)
  })

  it('ranks days and complete ISO weeks by additive growth', () => {
    const result = computePeriodHighlights({
      data: series(THREE_WEEKS, THREE_WEEKS.map(() => 1)),
    })

    expect(result.bestDay).toMatchObject({
      date: '2026-01-19',
      dayOfWeek: 1,
      installs: 100,
      downloads: 1,
      total: 101,
    })

    expect(result.bestWeek).toMatchObject({
      key: '2026-W02',
      startDate: '2026-01-05',
      endDate: '2026-01-11',
      installs: 280,
      downloads: 7,
      total: 287,
    })

    expect(result.worstWeek).toMatchObject({
      key: '2026-W03',
      startDate: '2026-01-12',
      endDate: '2026-01-18',
      installs: 35,
      downloads: 7,
      total: 42,
    })

    expect(result.completeWeeks).toBe(3)
    expect(result.hasDownloads).toBe(true)
  })

  it('never ranks the partial first and last day, so the week at the edge is skipped', () => {
    // Samples at 12:00 every day: the first and last calendar day are partial.
    const startMs = Date.parse('2026-01-05T12:00:00.000Z')
    const data = Array.from({ length: 8 }, (_unused, index) =>
      makePoint(new Date(startMs + index * MS_PER_DAY).toISOString(), {
        installs: 1000 + index * 10,
      })
    )

    const result = computePeriodHighlights({ data })

    // Fully observed days are Jan 6 – Jan 11; the ISO week would also need Jan 5.
    expect(result.bestDay).toMatchObject({ date: '2026-01-06', installs: 10 })
    expect(result.bestWeek).toBeNull()
    expect(result.worstWeek).toBeNull()
    expect(result.completeWeeks).toBe(0)
  })

  it('works without an Open VSX channel', () => {
    const result = computePeriodHighlights({ data: series(THREE_WEEKS) })

    expect(result.hasDownloads).toBe(false)
    expect(result.bestDay).toMatchObject({ downloads: null, total: 100 })
    expect(result.bestWeek).toMatchObject({ downloads: null, total: 280 })
    expect(result.worstWeek).toMatchObject({ downloads: null, total: 35 })
  })

  it('leaves downloads null on days the Open VSX series does not cover', () => {
    const result = computePeriodHighlights({
      data: [
        makePoint('2026-01-05T00:00:00.000Z', { installs: 1000 }),
        makePoint('2026-01-06T00:00:00.000Z', { installs: 1010, downloads: 500 }),
        makePoint('2026-01-07T00:00:00.000Z', { installs: 1020, downloads: 510 }),
      ],
    })

    expect(result.hasDownloads).toBe(true)
    // Jan 5 has installs only; Jan 6 carries the 10-download delta.
    expect(result.bestDay).toMatchObject({
      date: '2026-01-06',
      installs: 10,
      downloads: 10,
      total: 20,
    })
  })

  it('breaks ties toward the earlier day and week', () => {
    const result = computePeriodHighlights({
      data: series([10, 0, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, 0]),
    })

    expect(result.bestDay).toMatchObject({ date: '2026-01-05', total: 10 })
    expect(result.bestWeek).toMatchObject({ key: '2026-W02', total: 10 })
    expect(result.worstWeek).toMatchObject({ key: '2026-W02', total: 10 })
  })

  it('computes the best day and complete weeks inside each release window', () => {
    const result = computePeriodHighlights({
      data: series(THREE_WEEKS, THREE_WEEKS.map(() => 1)),
      releases: [
        release('1.0.0', '2026-01-05T00:00:00.000Z'),
        release('1.1.0', '2026-01-12T00:00:00.000Z'),
        release('1.2.0', '2026-01-19T00:00:00.000Z'),
      ],
    })

    // Newest release first.
    expect(result.perRelease.map((entry) => entry.version)).toEqual([
      '1.2.0',
      '1.1.0',
      '1.0.0',
    ])

    const [newest, middle, oldest] = result.perRelease

    expect(newest).toMatchObject({
      startDate: '2026-01-19',
      endDate: '2026-01-25',
      daysCovered: 7,
    })
    expect(newest.bestDay).toMatchObject({ date: '2026-01-19', total: 101 })
    expect(newest.bestWeek).toMatchObject({ key: '2026-W04', total: 107 })
    expect(newest.worstWeek).toMatchObject({ key: '2026-W04' })

    expect(middle.bestDay).toMatchObject({ date: '2026-01-12', total: 6 })
    expect(middle.bestWeek).toMatchObject({ key: '2026-W03', total: 42 })

    expect(oldest.bestDay).toMatchObject({ date: '2026-01-11', total: 71 })
    expect(oldest.bestWeek).toMatchObject({ key: '2026-W02', total: 287 })
  })

  it('reports null weeks for releases shorter than a complete ISO week', () => {
    const gains = [1, 2, 3, ...Array.from({ length: 18 }, () => 10)]
    const result = computePeriodHighlights({
      data: series(gains),
      releases: [
        release('1.0.0', '2026-01-05T00:00:00.000Z'),
        release('1.1.0', '2026-01-08T00:00:00.000Z'),
        release('1.1.1', '2026-01-08T12:00:00.000Z'),
      ],
    })

    const byVersion = new Map(
      result.perRelease.map((entry) => [entry.version, entry])
    )

    // Three active days → a best day, but no complete week.
    expect(byVersion.get('1.0.0')).toMatchObject({
      startDate: '2026-01-05',
      endDate: '2026-01-07',
      daysCovered: 3,
    })
    expect(byVersion.get('1.0.0')?.bestDay).toMatchObject({
      date: '2026-01-07',
      total: 3,
    })
    expect(byVersion.get('1.0.0')?.bestWeek).toBeNull()
    expect(byVersion.get('1.0.0')?.worstWeek).toBeNull()

    // Replaced on the same UTC day: the earlier version has no window at all.
    expect(byVersion.get('1.1.0')).toMatchObject({
      endDate: '2026-01-07',
      daysCovered: 0,
      bestDay: null,
      bestWeek: null,
      worstWeek: null,
    })

    // The newest release stays open until the last collected day.
    expect(byVersion.get('1.1.1')?.endDate).toBe('2026-01-25')
    expect(byVersion.get('1.1.1')?.bestWeek).toMatchObject({ key: '2026-W03' })
  })

  it('skips undated releases and releases published after the last sample', () => {
    const result = computePeriodHighlights({
      data: series(THREE_WEEKS),
      releases: [
        release('broken', 'not-a-date'),
        release('future', '2026-02-01T00:00:00.000Z'),
      ],
    })

    expect(result.perRelease).toHaveLength(1)
    expect(result.perRelease[0]).toMatchObject({
      version: 'future',
      daysCovered: 0,
      bestDay: null,
      bestWeek: null,
      worstWeek: null,
    })
  })

  it('returns no per-release rows without a release history', () => {
    const result = computePeriodHighlights({ data: series(THREE_WEEKS) })
    expect(result.perRelease).toEqual([])
  })
})

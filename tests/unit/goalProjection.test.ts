import { describe, expect, it } from 'vitest'
import { computeGoalProjection, GOAL_LIMITS, type Goal } from '../../src/metrics/goalProjection'
import { makeSeries } from './helpers/series'

/** A clean rising series: installs grow by exactly 10 per day. */
function growingSeries(count = 30): ReturnType<typeof makeSeries> {
  return makeSeries({
    count,
    startIso: '2026-01-01T00:00:00.000Z',
    installsAt: 100,
    installsStep: 10,
  })
}

const goal = (target: number, extra: Partial<Goal> = {}): Goal => ({
  version: 1,
  metric: 'marketplaceInstalls',
  target,
  ...extra,
})

describe('computeGoalProjection', () => {
  it('returns null when fewer than three samples exist', () => {
    expect(computeGoalProjection({ goal: goal(500), data: growingSeries(2) })).toBeNull()
  })

  it('predicts the day the target is crossed and its best/worst cases', () => {
    const projection = computeGoalProjection({ goal: goal(600), data: growingSeries() })!

    // The series ends at 390 installs and grows 10/day: day 21 hits 600.
    expect(projection.reachable).toBe(true)
    expect(projection.daysRemaining).toBe(21)
    expect(projection.estimatedDate).toBe('2026-02-20T00:00:00.000Z')
    expect(projection.currentValue).toBe(390)
    expect(projection.model).toBe('linear')

    // The optimistic band crosses earlier than the expected line, the
    // pessimistic one later — the order can never flip.
    const best = Date.parse(projection.bestCaseDate as string)
    const expected = Date.parse(projection.estimatedDate as string)
    const worst = Date.parse(projection.worstCaseDate as string)
    expect(best).toBeLessThanOrEqual(expected)
    expect(expected).toBeLessThanOrEqual(worst)
  })

  it('reports an unreachable goal instead of inventing a date', () => {
    const projection = computeGoalProjection({ goal: goal(1_000_000), data: growingSeries() })!

    expect(projection.reachable).toBe(false)
    expect(projection.estimatedDate).toBeNull()
    expect(projection.daysRemaining).toBeNull()
    expect(projection.bestCaseDate).toBeNull()
    expect(projection.worstCaseDate).toBeNull()
    expect(projection.maxProjected).toBeGreaterThan(projection.currentValue)
    expect(projection.maxProjected).toBeLessThan(1_000_000)
    expect(projection.onTime).toBeNull()
  })

  it('says "reached" when the target is already met', () => {
    const projection = computeGoalProjection({ goal: goal(200), data: growingSeries() })!

    expect(projection.reachable).toBe(true)
    expect(projection.daysRemaining).toBe(0)
    expect(projection.estimatedDate).toBe('2026-01-30T00:00:00.000Z')
    expect(projection.onTime).toBeNull()
  })

  it('compares the projection against an optional deadline', () => {
    const data = growingSeries()
    const onTime = computeGoalProjection({
      goal: goal(600, { targetDate: '2026-06-01T00:00:00.000Z' }),
      data,
    })!
    const late = computeGoalProjection({
      goal: goal(600, { targetDate: '2026-01-10T00:00:00.000Z' }),
      data,
    })!

    expect(onTime.onTime).toBe(true)
    expect(late.onTime).toBe(false)
  })

  it('fits the requested metric, not always Marketplace installs', () => {
    const data = makeSeries({
      count: 20,
      installsAt: 100,
      installsStep: 5,
      downloadsAt: 1_000,
      downloadsStep: 100,
    })
    const projection = computeGoalProjection({
      goal: { version: 1, metric: 'totalDownloads', target: 4_000 },
      data,
    })!

    expect(projection.cone.metric).toBe('totalDownloads')
    // 2 900 Open VSX downloads + 195 installs at the last sample.
    expect(projection.currentValue).toBe(3_095)
    expect(projection.reachable).toBe(true)
    expect(projection.daysRemaining).toBeGreaterThan(0)
  })

  it('searches the full 24-month window', () => {
    expect(GOAL_LIMITS.maxHorizonDays).toBe(730)

    const data = makeSeries({
      count: 20,
      startIso: '2026-01-01T00:00:00.000Z',
      installsAt: 100,
      installsStep: 1,
    })
    const projection = computeGoalProjection({ goal: goal(500), data })!

    expect(projection.reachable).toBe(true)
    expect(projection.daysRemaining).toBeLessThanOrEqual(GOAL_LIMITS.maxHorizonDays)
  })
})

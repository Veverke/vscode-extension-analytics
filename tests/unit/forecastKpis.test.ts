import { describe, expect, it } from 'vitest'
import { buildForecastKpis } from '../../src/routes/workspaces/forecastKpis'
import { compareForecastModels, computeForecastCone } from '../../src/metrics/forecastCone'
import { computeGoalProjection, type Goal } from '../../src/metrics/goalProjection'
import { makeSeries } from './helpers/series'

const data = makeSeries({
  count: 40,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

function cone(horizonDays = 365) {
  return computeForecastCone({ data, horizonDays, level: 80 })!
}

function goal(target: number, extra: Partial<Goal> = {}) {
  return computeGoalProjection({
    goal: { version: 1, metric: 'marketplaceInstalls', target, ...extra },
    data,
  })
}

/** Ids of the rendered KPI cards, in order. */
function ids(kpis: ReturnType<typeof buildForecastKpis>): string[] {
  return kpis.map((kpi) => kpi.id)
}

describe('buildForecastKpis', () => {
  it('summarises the forecast without a goal', () => {
    const kpis = buildForecastKpis({
      cone: cone(),
      comparison: compareForecastModels({ data, horizonDays: 365 }),
      projection: null,
      horizonMonths: 12,
    })

    expect(ids(kpis)).toEqual([
      'expectedInstalls',
      'forecastRange',
      'forecastConfidence',
      'forecastModel',
    ])
    expect(kpis[0].value).toBe((Math.round(cone().expectedAtHorizon)).toLocaleString('en-US'))
    expect(kpis[0].delta).toBe('in 12 months')
    expect(kpis[1].label).toBe('80% range')
    expect(kpis[2].delta).toBe('high confidence')
    expect(kpis[2].deltaTone).toBe('positive')
    expect(kpis.every((kpi) => kpi.measure !== undefined)).toBe(true)
  })

  it('adds the goal ETA card when a reachable goal exists', () => {
    const projection = goal(600)!
    const kpis = buildForecastKpis({
      cone: cone(),
      comparison: null,
      projection,
      horizonMonths: 12,
    })

    const eta = kpis[kpis.length - 1]
    expect(eta.id).toBe('goalEta')
    expect(eta.label).toBe('Goal ETA')
    expect(eta.value).toBe(projection.estimatedDate?.slice(0, 10))
    expect(eta.delta).toBe('target 600')
    expect(eta.deltaTone).toBe('positive')
  })

  it('says so when the goal is not reachable', () => {
    const kpis = buildForecastKpis({
      cone: cone(),
      comparison: null,
      projection: goal(5_000_000),
      horizonMonths: 12,
    })

    const eta = kpis[kpis.length - 1]
    expect(eta.value).toBe('Not reachable')
    expect(eta.delta).toBe('inside 24 months')
    expect(eta.deltaTone).toBe('negative')
  })

  it('flags a reachable goal that misses its deadline', () => {
    const kpis = buildForecastKpis({
      cone: cone(),
      comparison: null,
      projection: goal(600, { targetDate: '2026-01-05T00:00:00.000Z' }),
      horizonMonths: 12,
    })

    expect(kpis[kpis.length - 1].deltaTone).toBe('negative')
  })

  it('labels a one-month horizon in the singular', () => {
    const kpis = buildForecastKpis({
      cone: cone(30),
      comparison: null,
      projection: null,
      horizonMonths: 1,
    })

    expect(kpis[0].delta).toBe('in 1 month')
  })

  it('marks a low-confidence forecast as a negative signal', () => {
    const shortData = data.slice(0, 10)
    const kpis = buildForecastKpis({
      cone: computeForecastCone({ data: shortData, horizonDays: 30 })!,
      comparison: null,
      projection: null,
      horizonMonths: 1,
    })

    expect(kpis[2].delta).toBe('low confidence')
    expect(kpis[2].deltaTone).toBe('negative')
  })
})

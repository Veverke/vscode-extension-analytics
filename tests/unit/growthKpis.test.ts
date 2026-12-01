import { describe, expect, it } from 'vitest'
import { buildGrowthKpis, type GrowthKpiInput } from '../../src/routes/workspaces/growthKpis'
import { buildWorkspaceMetrics } from '../../src/hooks/useWorkspaceMetrics'
import { createMetricClock } from '../../src/utils/metricClock'
import { momentumGaugeFromSigned } from '../../src/metrics/momentumGauge'
import type { Kpi } from '../../src/types/analytics'
import { makeSeries } from './helpers/series'

const START = '2026-01-01T00:00:00.000Z'

function sixtyDays() {
  return makeSeries({ count: 61, startIso: START, installsAt: 1_000, installsStep: 10 })
}

function freshClock(data: ReturnType<typeof makeSeries>) {
  return createMetricClock(data, Date.parse(data[data.length - 1].ts))
}

function kpi(kpis: Kpi[], id: string): Kpi | undefined {
  return kpis.find((candidate) => candidate.id === id)
}

describe('buildGrowthKpis', () => {
  it('returns no cards for an empty series', () => {
    const metrics = buildWorkspaceMetrics({
      data: [],
      clock: { asOf: '', asOfMs: 0, hoursSinceLatestPoint: 0 },
    })
    expect(buildGrowthKpis({ data: [], metrics })).toEqual([])
  })

  it('builds installs/day, growth, acceleration, momentum, and milestone cards', () => {
    const data = sixtyDays()
    const metrics = buildWorkspaceMetrics({ data, clock: freshClock(data) })
    const kpis = buildGrowthKpis({ data, metrics })

    expect(kpis.map((card) => card.id)).toEqual([
      'installsPerDay',
      'growth',
      'acceleration',
      'momentum',
      'milestone',
    ])

    expect(kpi(kpis, 'installsPerDay')?.value).toBe('10.0')
    expect(kpi(kpis, 'installsPerDay')?.delta).toBe('mean over the last 30 days')

    expect(kpi(kpis, 'growth')?.value).toBe('+23.1%')
    expect(kpi(kpis, 'growth')?.deltaTone).toBe('positive')

    expect(kpi(kpis, 'acceleration')?.value).toBe('0.0 / day')
    expect(kpi(kpis, 'acceleration')?.deltaTone).toBe('neutral')

    expect(kpi(kpis, 'momentum')?.delta).toMatch(/^Score \d+\/100$/)

    expect(kpi(kpis, 'milestone')).toMatchObject({
      value: '1,600 / 5,000',
      delta: '32% of the way',
      deltaTone: 'neutral',
    })
  })

  it('emits only the cards whose window exists', () => {
    const data = makeSeries({ count: 5, startIso: START })
    const metrics = buildWorkspaceMetrics({ data, clock: freshClock(data) })
    const kpis = buildGrowthKpis({ data, metrics })

    expect(kpi(kpis, 'installsPerDay')).toBeUndefined()
    expect(kpi(kpis, 'growth')).toBeUndefined()
    expect(kpi(kpis, 'acceleration')).toBeUndefined()
    expect(kpi(kpis, 'momentum')).toBeDefined()
    expect(kpi(kpis, 'milestone')).toBeDefined()
  })

  it('marks negative and flat values with the matching tone', () => {
    const data = makeSeries({ count: 3, startIso: START })
    const metrics: GrowthKpiInput['metrics'] = {
      growth30d: -0.2,
      installsPerDay30d: 0,
      acceleration: -2,
      momentum: momentumGaugeFromSigned(-0.9),
      nextMilestone: null,
    }
    const kpis = buildGrowthKpis({ data, metrics })

    expect(kpi(kpis, 'growth')).toMatchObject({ value: '-20.0%', deltaTone: 'negative' })
    expect(kpi(kpis, 'acceleration')).toMatchObject({
      value: '-2.0 / day',
      deltaTone: 'negative',
    })
    expect(kpi(kpis, 'momentum')?.deltaTone).toBe('negative')
    expect(kpi(kpis, 'milestone')).toBeUndefined()
  })

  it('treats zero growth and mid-band momentum as neutral', () => {
    const data = makeSeries({ count: 3, startIso: START })
    const metrics: GrowthKpiInput['metrics'] = {
      growth30d: 0,
      installsPerDay30d: 1.5,
      acceleration: 0,
      momentum: momentumGaugeFromSigned(0),
      nextMilestone: null,
    }
    const kpis = buildGrowthKpis({ data, metrics })

    expect(kpi(kpis, 'growth')).toMatchObject({ value: '+0.0%', deltaTone: 'neutral' })
    expect(kpi(kpis, 'acceleration')?.deltaTone).toBe('neutral')
    expect(kpi(kpis, 'momentum')?.deltaTone).toBe('neutral')
    expect(kpi(kpis, 'installsPerDay')?.value).toBe('1.5')
  })

  it('marks strongly positive momentum as positive', () => {
    const data = makeSeries({ count: 3, startIso: START })
    const metrics: GrowthKpiInput['metrics'] = {
      growth30d: 0.4,
      installsPerDay30d: 12,
      acceleration: 3,
      momentum: momentumGaugeFromSigned(0.9),
      nextMilestone: null,
    }
    const kpis = buildGrowthKpis({ data, metrics })

    expect(kpi(kpis, 'momentum')?.deltaTone).toBe('positive')
    expect(kpi(kpis, 'acceleration')?.deltaTone).toBe('positive')
  })
})

import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import GoalProjectionChart, {
  buildGoalProjectionRows,
} from '../../src/components/charts/GoalProjectionChart'
import { computeGoalProjection, type Goal } from '../../src/metrics/goalProjection'
import { makeSeries } from './helpers/series'
import type { DataPoint } from '../../src/types/schema'

const data = makeSeries({
  count: 30,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
  downloadsAt: 400,
  downloadsStep: 10,
})

function projection(target = 600, metric: Goal['metric'] = 'marketplaceInstalls') {
  return computeGoalProjection({
    goal: { version: 1, metric, target },
    data,
  })!
}

describe('buildGoalProjectionRows', () => {
  it('plots the goal metric history, then the cone', () => {
    const result = projection()
    const rows = buildGoalProjectionRows(result, data)

    expect(rows).toHaveLength(data.length + result.cone.points.length)
    expect(rows.map((row) => row.ts)).toEqual([...rows.map((row) => row.ts)].sort((a, b) => a - b))

    const lastHistory = rows[data.length - 1]
    expect(lastHistory.actual).toBe(390)
    expect(lastHistory.expected).toBe(390)
    expect(lastHistory.band).toBe(0)
    expect(rows[data.length].actual).toBeNull()
  })

  it('plots the downloads metric when the goal targets it', () => {
    const result = projection(3_000, 'totalDownloads')
    const rows = buildGoalProjectionRows(result, data)

    // 400 + 290 downloads plus 390 installs on the last sample.
    expect(rows[data.length - 1].actual).toBe(1_080)
  })

  it('handles a history without usable samples', () => {
    const result = projection()
    const rows = buildGoalProjectionRows(result, [
      { ...data[0], ts: 'not-a-date' } as DataPoint,
    ])

    // No history rows survive, so the chart starts at the cone.
    expect(rows).toHaveLength(result.cone.points.length)
    expect(rows[0].actual).toBeNull()
  })
})

describe('GoalProjectionChart', () => {
  it('renders the chart frame and the goal hint', () => {
    const result = projection()
    const { container } = render(<GoalProjectionChart projection={result} history={data} />)

    expect(container.querySelector('.recharts-responsive-container')).toBeInTheDocument()
    expect(screen.getByText(/Goal: 600/)).toBeInTheDocument()
    expect(screen.getByText(/the shaded area the confidence band/)).toBeInTheDocument()
  })

  it('renders an unreachable goal without an estimated date marker', () => {
    const result = projection(5_000_000)
    render(<GoalProjectionChart projection={result} history={data} />)

    expect(result.reachable).toBe(false)
    expect(screen.getByText(/Goal: 5,000,000/)).toBeInTheDocument()
  })
})

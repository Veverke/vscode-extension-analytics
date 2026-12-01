import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ExtensionWorkspaceContext } from '../../src/contexts/ExtensionWorkspaceContext'
import {
  buildExtensionWorkspaceValue,
  type ExtensionWorkspaceInput,
} from '../../src/utils/extensionWorkspaceValue'
import { goalsStorageKey } from '../../src/hooks/useGoals'
import { makePoint } from './helpers/series'
import type { DataPoint } from '../../src/types/schema'

vi.mock('../../src/components/charts/ForecastConeChart', () => ({
  default: () => <div>ForecastConeChart</div>,
}))
vi.mock('../../src/components/charts/GoalProjectionChart', () => ({
  default: () => <div>GoalProjectionChart</div>,
}))

import ForecastingWorkspace from '../../src/routes/workspaces/ForecastingWorkspace'

const EXTENSION_ID = 'test.ext'

/** 40 daily samples that grow by 10 a day: a clean, forecastable history. */
function longSeries(): DataPoint[] {
  const startMs = Date.parse('2026-01-01T00:00:00.000Z')
  return Array.from({ length: 40 }, (_unused, index) =>
    makePoint(new Date(startMs + index * 24 * 60 * 60 * 1000).toISOString(), {
      installs: 100 + index * 10,
      downloads: 500 + index * 5,
      rating: 4.5,
      ratingCount: 10,
      stars: 20 + index,
    }),
  )
}

function workspaceValue(options: { data?: DataPoint[] } = {}) {
  const input: ExtensionWorkspaceInput = {
    extension: {
      id: EXTENSION_ID,
      namespace: 'test',
      name: 'ext',
      displayName: 'Test Extension',
      githubRepo: 'test/ext',
      trackedSince: '2026-01-01T00:00:00.000Z',
    },
    data: options.data ?? longSeries(),
    releases: [],
    events: [],
    rollups: [],
    releasesLoading: false,
    rollupsLoading: false,
    range: 'all',
  }
  return buildExtensionWorkspaceValue(input)!
}

function renderWorkspace(options: { data?: DataPoint[] } = {}) {
  return render(
    <MemoryRouter>
      <ExtensionWorkspaceContext.Provider value={workspaceValue(options)}>
        <ForecastingWorkspace />
      </ExtensionWorkspaceContext.Provider>
    </MemoryRouter>,
  )
}

describe('ForecastingWorkspace', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('answers "where am I headed?" from L1 through L3', () => {
    renderWorkspace()

    // L1: KPI strip and the primary cone with its horizon control.
    const kpis = screen.getByRole('list', { name: 'Forecast key metrics' })
    expect(kpis).toHaveTextContent('Expected installs')
    expect(kpis).toHaveTextContent('R²')
    expect(kpis).toHaveTextContent('Model')
    expect(screen.getByRole('region', { name: 'Install forecast' })).toBeInTheDocument()
    expect(screen.getByText('ForecastConeChart')).toBeInTheDocument()
    expect(screen.getByLabelText('Projection horizon (months):')).toHaveValue(12)

    // L2: model comparison, goal predictor, backtest.
    expect(screen.getByRole('region', { name: 'Model comparison' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Forecast models' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Goal projection' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save goal' })).toBeInTheDocument()

    // L3: methodology and the linear/exponential summary moved from Growth.
    expect(screen.getByText('Methodology')).toBeInTheDocument()
    expect(screen.getByText('How this forecast is built')).toBeInTheDocument()
    expect(screen.getByText('Linear vs exponential summary')).toBeInTheDocument()
  })

  it('reports a backtest error once there is enough history', () => {
    renderWorkspace()

    expect(screen.getByRole('region', { name: 'Backtest' })).toBeInTheDocument()
    expect(screen.getByText(/Typical error: ±/)).toBeInTheDocument()
  })

  it('clamps the horizon to 1–24 months and resets to the default', () => {
    renderWorkspace()
    const input = screen.getByLabelText('Projection horizon (months):')

    fireEvent.change(input, { target: { value: '3' } })
    expect(input).toHaveValue(3)

    fireEvent.change(input, { target: { value: '0' } })
    expect(input).toHaveValue(1)

    fireEvent.change(input, { target: { value: '100' } })
    expect(input).toHaveValue(24)

    fireEvent.change(input, { target: { value: '6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(input).toHaveValue(12)
  })

  it('persists a saved goal and shows its projection after a reload', () => {
    const first = renderWorkspace()

    fireEvent.change(screen.getByLabelText('Target'), { target: { value: '600' } })
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))
    })

    expect(
      JSON.parse(localStorage.getItem(goalsStorageKey(EXTENSION_ID)) as string),
    ).toMatchObject({ version: 1, metric: 'marketplaceInstalls', target: 600 })

    first.unmount()
    renderWorkspace()

    // The goal survived the remount, so its KPI and chart are rendered again.
    expect(screen.getByRole('list', { name: 'Forecast key metrics' })).toHaveTextContent('Goal ETA')
    expect(screen.getByText('GoalProjectionChart')).toBeInTheDocument()
    expect(screen.getByLabelText('Target')).toHaveValue(600)
  })

  it('clears a stored goal', () => {
    localStorage.setItem(
      goalsStorageKey(EXTENSION_ID),
      JSON.stringify({ version: 1, metric: 'marketplaceInstalls', target: 5_000_000 }),
    )
    renderWorkspace()

    fireEvent.click(screen.getByRole('button', { name: 'Clear goal' }))

    expect(localStorage.getItem(goalsStorageKey(EXTENSION_ID))).toBeNull()
    expect(screen.getByRole('button', { name: 'Clear goal' })).toBeDisabled()
  })

  it('explains an unreachable goal instead of showing a date', () => {
    localStorage.setItem(
      goalsStorageKey(EXTENSION_ID),
      JSON.stringify({ version: 1, metric: 'marketplaceInstalls', target: 5_000_000 }),
    )
    renderWorkspace()

    const outcome = screen
      .getByText(/raise the pace or lower the target/)
      .closest('.goal-editor__outcome')
    expect(outcome).toHaveAttribute('data-reachable', 'false')
    expect(screen.getByRole('list', { name: 'Forecast key metrics' })).toHaveTextContent(
      'Not reachable',
    )
  })

  it('explains what is missing when the history cannot be fitted', () => {
    renderWorkspace({ data: [makePoint('2026-01-01T00:00:00.000Z', { installs: 10 })] })

    expect(screen.getByText('Not enough history to forecast')).toBeInTheDocument()
    expect(screen.queryByText('ForecastConeChart')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Forecast key metrics' })).not.toBeInTheDocument()
  })

})

import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import ModelComparisonTable, {
  modelLabel,
} from '../../src/components/cards/ModelComparisonTable'
import {
  compareForecastModels,
  type ForecastModelComparison,
} from '../../src/metrics/forecastCone'
import { makeSeries } from './helpers/series'

const data = makeSeries({ count: 30, installsAt: 100, installsStep: 10 })

function comparison(): ForecastModelComparison {
  return compareForecastModels({ data, horizonDays: 90 })!
}

describe('modelLabel', () => {
  it('capitalises the model name', () => {
    expect(modelLabel('linear')).toBe('Linear')
    expect(modelLabel('polynomial')).toBe('Polynomial')
  })
})

describe('ModelComparisonTable', () => {
  it('shows every model with its R², projection, and band', () => {
    const result = comparison()
    render(<ModelComparisonTable comparison={result} />)

    const table = screen.getByRole('table', { name: 'Forecast models' })
    const rows = within(table).getAllByRole('row')

    // Header + one row per fitted model.
    expect(rows).toHaveLength(result.rows.length + 1)
    expect(within(table).getByRole('rowheader', { name: 'Linear' })).toBeInTheDocument()
    expect(within(table).getByRole('rowheader', { name: 'Exponential' })).toBeInTheDocument()
    expect(within(table).getByRole('rowheader', { name: 'Polynomial' })).toBeInTheDocument()
    expect(table).toHaveTextContent(result.rows[0].r2.toFixed(2))
  })

  it('marks exactly one model as selected', () => {
    const result = comparison()
    const { container } = render(<ModelComparisonTable comparison={result} />)

    const selected = container.querySelectorAll('tr[data-selected="true"]')
    expect(selected).toHaveLength(1)
    expect(selected[0]).toHaveTextContent(modelLabel(result.selected))
  })

  it('always explains why the model was selected', () => {
    const result = comparison()
    render(<ModelComparisonTable comparison={result} />)

    expect(screen.getByText(result.reason)).toBeInTheDocument()
    expect(screen.getByText('Why this model')).toBeInTheDocument()
  })

  it('explains the empty state when no model could be fitted', () => {
    render(<ModelComparisonTable comparison={{ selected: 'linear', reason: '', rows: [] }} />)

    expect(screen.getByRole('status')).toHaveTextContent(
      'No model could be fitted to this history yet.',
    )
  })
})

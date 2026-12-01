import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import GoalEditor from '../../src/components/cards/GoalEditor'
import { computeGoalProjection, type Goal } from '../../src/metrics/goalProjection'
import { makeSeries } from './helpers/series'

const data = makeSeries({
  count: 30,
  startIso: '2026-01-01T00:00:00.000Z',
  installsAt: 100,
  installsStep: 10,
})

function projection(target: number, extra: Partial<Goal> = {}) {
  return computeGoalProjection({
    goal: { version: 1, metric: 'marketplaceInstalls', target, ...extra },
    data,
  })
}

function renderEditor(
  options: { goal?: Goal | null; projection?: ReturnType<typeof projection> } = {},
) {
  const onSave = vi.fn()
  const onClear = vi.fn()
  render(
    <GoalEditor
      goal={options.goal ?? null}
      projection={options.projection ?? null}
      onSave={onSave}
      onClear={onClear}
    />,
  )
  return { onSave, onClear }
}

describe('GoalEditor', () => {
  it('saves a target and a deadline as a versioned goal', () => {
    const { onSave } = renderEditor()

    fireEvent.change(screen.getByLabelText('Target'), { target: { value: '10000' } })
    fireEvent.change(screen.getByLabelText('Deadline (optional)'), {
      target: { value: '2027-06-01' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))

    expect(onSave).toHaveBeenCalledWith({
      version: 1,
      metric: 'marketplaceInstalls',
      target: 10_000,
      targetDate: '2027-06-01T00:00:00.000Z',
    })
  })

  it('saves a goal without a deadline, omitting the field entirely', () => {
    const { onSave } = renderEditor()

    fireEvent.change(screen.getByLabelText('Track'), { target: { value: 'totalDownloads' } })
    fireEvent.change(screen.getByLabelText('Target'), { target: { value: '42' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))

    expect(onSave).toHaveBeenCalledWith({ version: 1, metric: 'totalDownloads', target: 42 })
  })

  it('refuses an unusable target with an accessible error', () => {
    const { onSave } = renderEditor()

    fireEvent.change(screen.getByLabelText('Target'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save goal' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a target of 1 or more.')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('prefills the form from the stored goal and can clear it', () => {
    const goal: Goal = { version: 1, metric: 'totalDownloads', target: 7_500 }
    const { onClear } = renderEditor({ goal })

    expect(screen.getByLabelText('Track')).toHaveValue('totalDownloads')
    expect(screen.getByLabelText('Target')).toHaveValue(7500)

    fireEvent.click(screen.getByRole('button', { name: 'Clear goal' }))

    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it('shows the stored deadline in the form', () => {
    const goal: Goal = {
      version: 1,
      metric: 'marketplaceInstalls',
      target: 600,
      targetDate: '2026-01-05T00:00:00.000Z',
    }
    renderEditor({ goal })

    expect(screen.getByLabelText('Deadline (optional)')).toHaveValue('2026-01-05')
  })

  it('disables clearing when no goal is stored', () => {
    renderEditor()

    expect(screen.getByRole('button', { name: 'Clear goal' })).toBeDisabled()
  })

  it('reports the estimated date with best and worst cases', () => {
    const goal: Goal = { version: 1, metric: 'marketplaceInstalls', target: 600 }
    renderEditor({ goal, projection: projection(600) })

    const outcome = screen.getByText(/Expected to reach/)
    expect(outcome).toHaveTextContent('600')
    expect(outcome).toHaveTextContent('2026-02-20')
    expect(outcome).toHaveTextContent('at the 80% confidence level')
    expect(screen.getByText(/progress 65% of the target/)).toBeInTheDocument()
  })

  it('states clearly when the goal is unreachable instead of showing a date', () => {
    const goal: Goal = { version: 1, metric: 'marketplaceInstalls', target: 5_000_000 }
    renderEditor({ goal, projection: projection(5_000_000) })

    const outcome = screen
      .getByText(/raise the pace or lower the target/)
      .closest('.goal-editor__outcome')
    expect(outcome).toHaveAttribute('data-reachable', 'false')
    expect(outcome?.textContent).toContain('Not reachable within 24 months')
    expect(screen.queryByText(/Expected to reach/)).not.toBeInTheDocument()
  })

  it('flags a missed deadline', () => {
    const goal: Goal = {
      version: 1,
      metric: 'marketplaceInstalls',
      target: 600,
      targetDate: '2026-01-05T00:00:00.000Z',
    }
    renderEditor({ goal, projection: projection(600, { targetDate: goal.targetDate }) })

    expect(screen.getByText(/The forecast misses the deadline of 2026-01-05/)).toHaveAttribute(
      'data-on-time',
      'false',
    )
  })

  it('explains that a goal cannot be projected yet', () => {
    const goal: Goal = { version: 1, metric: 'marketplaceInstalls', target: 600 }
    renderEditor({ goal, projection: null })

    expect(screen.getByRole('status')).toHaveTextContent(
      'Not enough collected history to project this goal yet',
    )
  })
})

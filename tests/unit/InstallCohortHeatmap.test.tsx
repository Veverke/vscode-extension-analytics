import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import InstallCohortHeatmap, {
  cohortCellTitle,
} from '../../src/components/charts/InstallCohortHeatmap'
import {
  computeCohortMatrices,
  type CohortMode,
} from '../../src/metrics/cohorts'
import type { DailyInstall } from '../../src/metrics/dailyInstalls'

const daily: DailyInstall[] = [
  { date: '2026-06-01', dayOfWeek: 1, installs: 10 },
  { date: '2026-06-02', dayOfWeek: 2, installs: 20 },
  { date: '2026-06-03', dayOfWeek: 3, installs: 0 },
]

function Harness({ series = daily }: { series?: DailyInstall[] }) {
  const [mode, setMode] = useState<CohortMode>('calendar')
  return (
    <InstallCohortHeatmap
      matrices={computeCohortMatrices(series)}
      mode={mode}
      onModeChange={setMode}
    />
  )
}

describe('InstallCohortHeatmap', () => {
  it('renders the calendar matrix with a working weekday toggle', () => {
    render(<Harness />)

    expect(
      screen.getByRole('table', { name: /calendar view/i })
    ).toBeInTheDocument()
    const calendar = screen.getByRole('button', { name: 'Calendar' })
    const weekday = screen.getByRole('button', { name: 'Weekday' })
    expect(calendar).toHaveAttribute('aria-pressed', 'true')
    expect(weekday).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(weekday)

    expect(
      screen.getByRole('table', { name: /weekday view/i })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Weekday' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('columnheader', { name: 'Weekday' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Sun' })).toBeInTheDocument()
  })

  it('labels valued and missing cells for screen readers', () => {
    render(<Harness />)

    const valued = screen.getByLabelText('2026-06-01: 10 installs')
    expect(valued).toHaveAttribute('data-intensity', '1')

    const zero = screen.getByLabelText('2026-06-03: 0 installs')
    expect(zero).toHaveAttribute('data-intensity', '0')

    const missing = screen.getByLabelText(/2026-06-04 — no data collected/)
    expect(missing).toHaveAttribute('data-intensity', '0')

    // Days that do not exist in the month are also neutral.
    expect(screen.getByLabelText(/Unavailable day — no data collected/)).toBeInTheDocument()
  })

  it('shows the intensity legend only when there is data', () => {
    const { rerender } = render(<Harness />)
    expect(
      screen.getByRole('group', { name: 'Intensity legend' })
    ).toBeInTheDocument()

    rerender(<Harness series={[]} />)
    expect(
      screen.queryByRole('group', { name: 'Intensity legend' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'No daily install history yet'
    )
  })

  it('describes a cell with its date and value', () => {
    expect(
      cohortCellTitle({
        column: 1,
        label: '1',
        date: '2026-06-01',
        installs: 1_234.6,
        intensity: 3,
      })
    ).toBe('2026-06-01: 1,235 installs')

    expect(
      cohortCellTitle({ column: 29, label: '29', date: null, installs: null, intensity: 0 })
    ).toBe('Unavailable day — no data collected')
  })
})

import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import MilestoneVelocityChart, {
  formatCrossedAt,
  formatDaysToReach,
} from '../../src/components/charts/MilestoneVelocityChart'
import { computeMilestones } from '../../src/metrics/milestones'
import { makePoint } from './helpers/series'

const data = [
  makePoint('2026-01-01T00:00:00.000Z', { installs: 100 }),
  makePoint('2026-01-11T00:00:00.000Z', { installs: 1_000 }),
]

describe('MilestoneVelocityChart', () => {
  it('shows an explicit status when no targets are configured', () => {
    render(<MilestoneVelocityChart milestones={[]} />)
    expect(screen.getByRole('status')).toHaveTextContent('No install targets are configured.')
  })

  it('lists reached crossings with interpolated days and progress for the rest', () => {
    const milestones = computeMilestones(data, [100, 500, 1_000, 5_000])
    render(<MilestoneVelocityChart milestones={milestones} />)

    expect(screen.getByText(/3 of 4 targets reached/)).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Milestone crossings' })
    expect(list.children).toHaveLength(4)

    expect(screen.getByText('0 days to reach')).toBeInTheDocument()
    expect(screen.getByText('4.4 days to reach')).toBeInTheDocument()
    expect(screen.getByText('10.0 days to reach')).toBeInTheDocument()

    const progress = screen.getByRole('progressbar', {
      name: 'Progress to 5,000 installs',
    })
    expect(progress).toHaveAttribute('aria-valuenow', '20')
    expect(screen.getByText('20% there')).toBeInTheDocument()
  })

  it('marks reached and unreached rows with data attributes', () => {
    const milestones = computeMilestones(data, [100, 5_000])
    const { container } = render(<MilestoneVelocityChart milestones={milestones} />)

    const rows = container.querySelectorAll('.milestone-velocity__item')
    expect(rows[0]).toHaveAttribute('data-reached', 'true')
    expect(rows[1]).toHaveAttribute('data-reached', 'false')
  })

  it('formats days-to-reach defensively', () => {
    expect(formatDaysToReach(12.345)).toBe('12.3 days')
    expect(formatDaysToReach(1.26)).toBe('1.3 days')
    expect(formatDaysToReach(0)).toBe('0 days')
    expect(formatDaysToReach(undefined)).toBe('—')
    expect(formatDaysToReach(Number.NaN)).toBe('—')
  })

  it('formats crossing dates defensively', () => {
    expect(formatCrossedAt('2026-01-11T12:00:00.000Z')).toBe('Jan 11, 2026')
    expect(formatCrossedAt(undefined)).toBe('—')
    expect(formatCrossedAt('not-a-date')).toBe('—')
  })
})

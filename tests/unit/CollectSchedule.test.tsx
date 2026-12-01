import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import CollectSchedule from '../../src/components/layout/CollectSchedule'

describe('CollectSchedule', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-05T10:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows both runs and a live countdown to the next one', () => {
    render(
      <CollectSchedule
        lastRun="2026-08-05T06:00:00.000Z"
        nextRun="2026-08-05T12:00:00.000Z"
      />
    )

    expect(screen.getByText('Last run')).toBeInTheDocument()
    expect(screen.getByText('Next run')).toBeInTheDocument()
    expect(screen.getByText('in 2h 00m')).toBeInTheDocument()
  })

  it('counts down as time passes', () => {
    const { container } = render(
      <CollectSchedule
        lastRun="2026-08-05T06:00:00.000Z"
        nextRun="2026-08-05T10:30:00.000Z"
      />
    )

    expect(screen.getByText('in 30m 00s')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(2000)
    })

    expect(
      container.querySelector('.app__collect-schedule-countdown')?.textContent
    ).toBe('in 29m 58s')
  })

  it('rolls forward to the following boundary once the next run is due', () => {
    // The stored target already passed at 09:00, so the badge should roll to 12:00.
    render(
      <CollectSchedule
        lastRun="2026-08-05T06:00:00.000Z"
        nextRun="2026-08-05T09:00:00.000Z"
      />
    )

    expect(screen.getByText('in 2h 00m')).toBeInTheDocument()
    expect(screen.getByText('Aug 5, 12:00 UTC')).toBeInTheDocument()
  })

  it('renders placeholders and no countdown without a schedule', () => {
    const { container } = render(
      <CollectSchedule lastRun={null} nextRun={null} />
    )

    expect(screen.getAllByText('—')).toHaveLength(2)
    expect(
      container.querySelector('.app__collect-schedule-countdown')
    ).toBeNull()
  })
})

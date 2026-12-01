import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  COUNTDOWN_TICK_MS,
  formatCountdown,
  remainingUntil,
  useCountdown,
} from '../../src/hooks/useCountdown'

describe('remainingUntil', () => {
  it('returns the gap between now and the target', () => {
    const now = Date.parse('2026-08-05T10:00:00.000Z')
    expect(remainingUntil('2026-08-05T12:30:00.000Z', now)).toBe(
      2.5 * 60 * 60 * 1000
    )
  })

  it('clamps an elapsed target at zero', () => {
    const now = Date.parse('2026-08-05T13:00:00.000Z')
    expect(remainingUntil('2026-08-05T12:30:00.000Z', now)).toBe(0)
  })

  it('returns null without a target or with an unparseable one', () => {
    expect(remainingUntil(null)).toBeNull()
    expect(remainingUntil('not-a-date')).toBeNull()
  })
})

describe('formatCountdown', () => {
  it('formats hours and zero-padded minutes', () => {
    expect(formatCountdown(2 * 60 * 60 * 1000 + 5 * 60 * 1000)).toBe('2h 05m')
  })

  it('formats minutes and zero-padded seconds below an hour', () => {
    expect(formatCountdown(12 * 60 * 1000 + 30 * 1000)).toBe('12m 30s')
  })

  it('formats seconds below a minute', () => {
    expect(formatCountdown(45 * 1000)).toBe('45s')
  })

  it('rounds up so the value only reaches zero when the target is reached', () => {
    expect(formatCountdown(1)).toBe('1s')
    expect(formatCountdown(1900)).toBe('2s')
  })

  it('reports now for an elapsed countdown and an em dash without a target', () => {
    expect(formatCountdown(0)).toBe('now')
    expect(formatCountdown(-5000)).toBe('now')
    expect(formatCountdown(null)).toBe('—')
  })
})

describe('useCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-05T10:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('ticks down once per second', () => {
    const { result } = renderHook(() =>
      useCountdown('2026-08-05T12:30:00.000Z')
    )

    expect(result.current.remainingMs).toBe(2.5 * 60 * 60 * 1000)
    expect(result.current.isDue).toBe(false)

    act(() => {
      vi.advanceTimersByTime(COUNTDOWN_TICK_MS)
    })

    expect(result.current.remainingMs).toBe(
      2.5 * 60 * 60 * 1000 - COUNTDOWN_TICK_MS
    )
    expect(result.current.isDue).toBe(false)
  })

  it('marks the countdown as due once the target has passed', () => {
    const { result } = renderHook(() =>
      useCountdown('2026-08-05T10:00:05.000Z')
    )

    act(() => {
      vi.advanceTimersByTime(5000)
    })

    expect(result.current.remainingMs).toBe(0)
    expect(result.current.isDue).toBe(true)
  })

  it('re-reads the clock when the target changes', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useCountdown(target),
      {
        initialProps: { target: '2026-08-05T12:00:00.000Z' },
      }
    )

    expect(result.current.remainingMs).toBe(2 * 60 * 60 * 1000)

    // The clock moves on without a tick reaching the component.
    vi.setSystemTime(new Date('2026-08-05T11:00:00.000Z'))
    rerender({ target: '2026-08-05T13:00:00.000Z' })

    expect(result.current.remainingMs).toBe(2 * 60 * 60 * 1000)
  })

  it('does not schedule a timer without a target', () => {
    const { result, unmount } = renderHook(() => useCountdown(null))

    expect(result.current.remainingMs).toBeNull()
    expect(result.current.isDue).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    unmount()
  })

  it('clears the timer on unmount', () => {
    const { unmount } = renderHook(() =>
      useCountdown('2026-08-05T23:00:00.000Z')
    )

    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

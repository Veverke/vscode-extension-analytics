import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useContributors } from '../../src/hooks/useContributors'

const SNAPSHOT = {
  generatedAt: '2026-12-07T10:00:00.000Z',
  repo: 'Veverke/chatwizard',
  contributors: [
    {
      login: 'mikemikimike',
      commits: 0,
      issues: 0,
      prs: 1,
      reviews: 0,
      contributions: 1,
    },
  ],
}

describe('useContributors', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('loads the contributor snapshot', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(SNAPSHOT),
    } as Response)

    const { result } = renderHook(() => useContributors('Veverke.chatwizard'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.snapshot).toEqual(SNAPSHOT)
    expect(result.current.error).toBeNull()
  })

  it('treats a missing file as "not collected yet" instead of an error', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('HTTP 404'))

    const { result } = renderHook(() => useContributors('Veverke.chatwizard'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.snapshot).toBeNull()
    expect(result.current.error).toBeNull()
  })

  it('rejects a payload without a contributors array', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ repo: 'Veverke/chatwizard' }),
    } as Response)

    const { result } = renderHook(() => useContributors('Veverke.chatwizard'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.snapshot).toBeNull()
  })

  it('reports a real fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'))

    const { result } = renderHook(() => useContributors('Veverke.chatwizard'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Network error')
    expect(result.current.snapshot).toBeNull()
  })

  it('falls back to a readable message for a non-Error rejection', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce('boom')

    const { result } = renderHook(() => useContributors('Veverke.chatwizard'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Failed to load the contributor snapshot')
  })

  it('does not update state after unmount (cancelled flag in .then)', async () => {
    let resolvePromise!: (value: Response) => void
    const deferredPromise = new Promise<Response>((resolve) => {
      resolvePromise = resolve
    })
    vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferredPromise)

    const { result, unmount } = renderHook(() => useContributors('Veverke.chatwizard'))

    await new Promise<void>((r) => setTimeout(r, 10))
    unmount()
    resolvePromise({
      ok: true,
      json: () => Promise.resolve(SNAPSHOT),
    } as Response)
    await new Promise<void>((r) => setTimeout(r, 100))

    expect(result.current.loading).toBe(true)
  })

  it('does not update state after unmount (cancelled flag in .catch)', async () => {
    let rejectPromise!: (reason: Error) => void
    const deferredPromise = new Promise<Response>((_resolve, reject) => {
      rejectPromise = reject
    })
    vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferredPromise)

    const { result, unmount } = renderHook(() => useContributors('Veverke.chatwizard'))

    await new Promise<void>((r) => setTimeout(r, 10))
    unmount()
    rejectPromise(new Error('Network error'))
    await new Promise<void>((r) => setTimeout(r, 100))

    expect(result.current.loading).toBe(true)
  })
})

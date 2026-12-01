import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import {
  normalizeBenchmarkIndex,
  useBenchmarks,
} from '../../src/hooks/useBenchmarks'
import indexFixture from '../../fixtures/data/benchmarks/index.json'
import aiFixture from '../../fixtures/data/benchmarks/ai.json'

function jsonResponse(payload: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(payload),
  }
}

function notFound() {
  return { ok: false, status: 404, json: () => Promise.resolve(null) }
}

describe('normalizeBenchmarkIndex', () => {
  it('accepts the fixture and fills defaults', () => {
    const index = normalizeBenchmarkIndex(indexFixture)
    expect(index?.categories.map((entry) => entry.slug)).toEqual(['ai', 'themes'])
    expect(index?.categories[0].file).toBe('ai.json')
  })

  it('falls back to <slug>.json when file is missing', () => {
    const index = normalizeBenchmarkIndex({
      generatedAt: '2026-11-30T00:00:00.000Z',
      categories: [
        {
          category: 'AI',
          slug: 'ai',
          peerCount: 2,
          firstCapturedAt: '2026-11-02T00:00:00.000Z',
          lastCapturedAt: '2026-11-30T00:00:00.000Z',
          snapshotCount: 2,
        },
      ],
    })
    expect(index?.categories[0].file).toBe('ai.json')
  })

  it('rejects malformed indexes instead of trusting them', () => {
    expect(normalizeBenchmarkIndex(null)).toBeNull()
    expect(normalizeBenchmarkIndex({})).toBeNull()
    expect(
      normalizeBenchmarkIndex({ generatedAt: 'x', categories: [{}] })
    ).toBeNull()
    expect(
      normalizeBenchmarkIndex({
        generatedAt: 1,
        categories: [],
      })
    ).toBeNull()
  })
})

describe('useBenchmarks', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('starts missing and makes no request when there is no category', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => useBenchmarks(null))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.missing).toBe(true)
    expect(result.current.error).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('loads the index and the matching category file', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(indexFixture))
      .mockResolvedValueOnce(jsonResponse(aiFixture))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => useBenchmarks('AI'))

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBeNull()
    expect(result.current.missing).toBe(false)
    expect(result.current.entry?.slug).toBe('ai')
    expect(result.current.snapshots).toHaveLength(2)
    expect(result.current.snapshots[1].capturedAt).toBe(
      '2026-11-30T06:00:00.000Z'
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('matches the category case-insensitively through its slug', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(indexFixture))
        .mockResolvedValueOnce(jsonResponse(aiFixture))
    )

    const { result } = renderHook(() => useBenchmarks('ai'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.entry?.slug).toBe('ai')
    expect(result.current.missing).toBe(false)
  })

  it('returns missing when the index itself does not exist', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(notFound()))

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.missing).toBe(true)
    expect(result.current.error).toBeNull()
    expect(result.current.index).toBeNull()
  })

  it('returns missing when the category has no index row', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(indexFixture)))

    const { result } = renderHook(() => useBenchmarks('Unknown Category'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.missing).toBe(true)
    expect(result.current.entry).toBeNull()
    expect(result.current.snapshots).toEqual([])
  })

  it('returns missing when the category file is gone', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(indexFixture))
        .mockResolvedValueOnce(notFound())
    )

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.missing).toBe(true)
    expect(result.current.error).toBeNull()
    expect(result.current.entry?.slug).toBe('ai')
  })

describe('useBenchmarks — malformed and failure states', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('reports a malformed index as an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse({})))

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe('Benchmark index is malformed.')
    expect(result.current.missing).toBe(false)
  })

  it('reports a malformed category file as an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(indexFixture))
        .mockResolvedValueOnce(jsonResponse({ not: 'an array' }))
    )

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe('Benchmark category file is malformed.')
  })

  it('distinguishes an empty category file from corrupt snapshots', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(indexFixture))
        .mockResolvedValueOnce(jsonResponse([]))
    )
    const empty = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(empty.result.current.loading).toBe(false))
    expect(empty.result.current.missing).toBe(true)

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(indexFixture))
        .mockResolvedValueOnce(
          jsonResponse([{ capturedAt: 'bad', peers: [] }, { nope: true }])
        )
    )
    const corrupt = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(corrupt.result.current.loading).toBe(false))
    expect(corrupt.result.current.error).toBe(
      'Benchmark category file has no usable snapshots.'
    )
  })

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network failure')))

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe('Network failure')
    expect(result.current.snapshots).toEqual([])
  })

  it('uses a fallback message for a non-Error rejection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('nope'))

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toBe('Failed to load benchmark data.')
  })

  it('rejects an unsafe category file name from the index', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({
            generatedAt: '2026-11-30T00:00:00.000Z',
            categories: [
              {
                category: 'AI',
                slug: 'ai',
                file: '../secrets.json',
                peerCount: 1,
                firstCapturedAt: '2026-11-30T00:00:00.000Z',
                lastCapturedAt: '2026-11-30T00:00:00.000Z',
                snapshotCount: 1,
              },
            ],
          })
        )
    )

    const { result } = renderHook(() => useBenchmarks('AI'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.error).toContain('Invalid benchmark category file')
  })

  it('does not update state after unmount', async () => {
    let resolveFetch!: (value: unknown) => void
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveFetch = resolve
        })
      )
    )

    const { result, unmount } = renderHook(() => useBenchmarks('AI'))
    unmount()

    await act(async () => {
      resolveFetch(jsonResponse(indexFixture))
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    })

    expect(result.current.loading).toBe(true)
    expect(result.current.index).toBeNull()
  })
})

})

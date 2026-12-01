import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  GOALS_STORAGE_PREFIX,
  goalsStorageKey,
  parseGoal,
  readGoal,
  useGoals,
  writeGoal,
} from '../../src/hooks/useGoals'
import type { Goal } from '../../src/metrics/goalProjection'

const EXTENSION_ID = 'test.ext'

const storedGoal: Goal = { version: 1, metric: 'marketplaceInstalls', target: 10_000 }

/** In-memory Storage stand-in so tests never depend on real browser storage. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('goalsStorageKey', () => {
  it('namespaces the key per extension', () => {
    expect(goalsStorageKey('a.b')).toBe(`${GOALS_STORAGE_PREFIX}a.b`)
    expect(GOALS_STORAGE_PREFIX).toBe('analytics:goals:')
  })
})

describe('parseGoal', () => {
  it('accepts a valid goal', () => {
    expect(parseGoal(storedGoal)).toEqual(storedGoal)
  })

  it('treats a missing version as the current version', () => {
    expect(parseGoal({ metric: 'totalDownloads', target: 500 })).toEqual({
      version: 1,
      metric: 'totalDownloads',
      target: 500,
    })
  })

  it('keeps a valid deadline and drops an unparsable one', () => {
    const withDeadline = parseGoal({ ...storedGoal, targetDate: '2027-01-01T00:00:00.000Z' })
    const withBadDeadline = parseGoal({ ...storedGoal, targetDate: 'soon' })

    expect(withDeadline?.targetDate).toBe('2027-01-01T00:00:00.000Z')
    expect(withBadDeadline?.targetDate).toBeUndefined()
  })

  it('rejects every shape it cannot use instead of throwing', () => {
    expect(parseGoal(null)).toBeNull()
    expect(parseGoal('nope')).toBeNull()
    expect(parseGoal({ ...storedGoal, metric: 'stars' })).toBeNull()
    expect(parseGoal({ ...storedGoal, target: 0 })).toBeNull()
    expect(parseGoal({ ...storedGoal, target: 'many' })).toBeNull()
    expect(parseGoal({ ...storedGoal, target: Number.NaN })).toBeNull()
    expect(parseGoal({ ...storedGoal, version: 2 })).toBeNull()
  })
})

describe('readGoal / writeGoal', () => {
  it('round-trips a goal through storage', () => {
    const storage = memoryStorage()

    writeGoal(EXTENSION_ID, storedGoal, storage)

    expect(readGoal(EXTENSION_ID, storage)).toEqual(storedGoal)
  })

  it('returns null for an extension without a goal', () => {
    expect(readGoal(EXTENSION_ID, memoryStorage())).toBeNull()
  })

  it('removes the entry when the goal is cleared', () => {
    const storage = memoryStorage()
    writeGoal(EXTENSION_ID, storedGoal, storage)

    writeGoal(EXTENSION_ID, null, storage)

    expect(storage.getItem(goalsStorageKey(EXTENSION_ID))).toBeNull()
    expect(readGoal(EXTENSION_ID, storage)).toBeNull()
  })

  it('treats corrupted JSON as "no goal"', () => {
    const storage = memoryStorage({ [goalsStorageKey(EXTENSION_ID)]: '{not json' })

    expect(readGoal(EXTENSION_ID, storage)).toBeNull()
  })

  it('survives storage that throws (disabled or full)', () => {
    const throwing: Storage = {
      length: 0,
      clear: () => undefined,
      getItem: () => {
        throw new Error('blocked')
      },
      key: () => null,
      removeItem: () => undefined,
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }

    expect(readGoal(EXTENSION_ID, throwing)).toBeNull()
    expect(() => writeGoal(EXTENSION_ID, storedGoal, throwing)).not.toThrow()
  })
})

describe('useGoals', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('reads the stored goal on mount', () => {
    localStorage.setItem(goalsStorageKey(EXTENSION_ID), JSON.stringify(storedGoal))

    const { result } = renderHook(() => useGoals(EXTENSION_ID))

    expect(result.current.goal).toEqual(storedGoal)
  })

  it('persists a saved goal and exposes it immediately', () => {
    const { result } = renderHook(() => useGoals(EXTENSION_ID))

    act(() => result.current.saveGoal(storedGoal))

    expect(result.current.goal).toEqual(storedGoal)
    expect(JSON.parse(localStorage.getItem(goalsStorageKey(EXTENSION_ID)) as string)).toEqual(
      storedGoal,
    )
  })

  it('clears the goal from state and storage', () => {
    localStorage.setItem(goalsStorageKey(EXTENSION_ID), JSON.stringify(storedGoal))
    const { result } = renderHook(() => useGoals(EXTENSION_ID))

    act(() => result.current.clearGoal())

    expect(result.current.goal).toBeNull()
    expect(localStorage.getItem(goalsStorageKey(EXTENSION_ID))).toBeNull()
  })

  it('re-reads the goal when the extension changes', () => {
    localStorage.setItem('analytics:goals:other.ext', JSON.stringify(storedGoal))
    const { result, rerender } = renderHook(({ id }) => useGoals(id), {
      initialProps: { id: EXTENSION_ID },
    })

    expect(result.current.goal).toBeNull()

    rerender({ id: 'other.ext' })

    expect(result.current.goal).toEqual(storedGoal)
  })
})

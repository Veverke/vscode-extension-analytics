import { useEffect, useState } from 'react'
import type {
  BenchmarkIndex,
  BenchmarkIndexEntry,
  BenchmarkSnapshot,
} from '../types/schema'
import { normalizeBenchmarkSnapshots } from '../metrics/benchmarks'
import { slugifyCategory } from '../utils/category'
import {
  benchmarkCategoryPath,
  benchmarkIndexPath,
  loadData,
} from '../utils/dataLoader'

/**
 * Loads the benchmark index and one category file (P7-11).
 *
 * Optional data must not be able to break the workspace: a missing index or
 * category file is a valid "collecting history" state (`missing: true`, no
 * error), while malformed JSON is surfaced as an error the workspace can show
 * next to the competitor comparison. Everything is validated at this boundary
 * — the UI never trusts a committed JSON shape.
 */

export interface UseBenchmarksResult {
  index: BenchmarkIndex | null
  /** The matched index row, or `null` when this category has no snapshots. */
  entry: BenchmarkIndexEntry | null
  category: string
  snapshots: BenchmarkSnapshot[]
  loading: boolean
  error: string | null
  /** True when the file/category simply does not exist yet. */
  missing: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function parseIndexEntry(raw: unknown): BenchmarkIndexEntry | null {
  if (!isRecord(raw)) return null
  const category = typeof raw.category === 'string' ? raw.category.trim() : ''
  const slug = typeof raw.slug === 'string' ? raw.slug.trim() : ''
  if (!category || !slug) return null

  const file =
    typeof raw.file === 'string' && raw.file.trim()
      ? raw.file.trim()
      : `${slug}.json`

  const peerCount =
    typeof raw.peerCount === 'number' && Number.isFinite(raw.peerCount)
      ? Math.max(0, raw.peerCount)
      : 0
  const snapshotCount =
    typeof raw.snapshotCount === 'number' && Number.isFinite(raw.snapshotCount)
      ? Math.max(1, raw.snapshotCount)
      : 1

  return {
    category,
    slug,
    file,
    peerCount,
    snapshotCount,
    firstCapturedAt:
      typeof raw.firstCapturedAt === 'string' ? raw.firstCapturedAt : '',
    lastCapturedAt:
      typeof raw.lastCapturedAt === 'string' ? raw.lastCapturedAt : '',
    ...(typeof raw.population === 'number' && Number.isFinite(raw.population)
      ? { population: Math.max(0, raw.population) }
      : {}),
    ...(raw.lowCoverage === true ? { lowCoverage: true } : {}),
  }
}

/** Validates `data/benchmarks/index.json`; `null` means malformed. */
export function normalizeBenchmarkIndex(raw: unknown): BenchmarkIndex | null {
  if (!isRecord(raw) || !Array.isArray(raw.categories)) return null
  if (typeof raw.generatedAt !== 'string') return null

  const categories: BenchmarkIndexEntry[] = []
  for (const entry of raw.categories) {
    const parsed = parseIndexEntry(entry)
    if (!parsed) return null
    categories.push(parsed)
  }

  return { generatedAt: raw.generatedAt, categories }
}

export function useBenchmarks(category: string | null): UseBenchmarksResult {
  const [index, setIndex] = useState<BenchmarkIndex | null>(null)
  const [entry, setEntry] = useState<BenchmarkIndexEntry | null>(null)
  const [snapshots, setSnapshots] = useState<BenchmarkSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false

    setIndex(null)
    setEntry(null)
    setSnapshots([])
    setError(null)
    setMissing(false)
    setLoading(true)

    const normalizedCategory = category?.trim() ?? ''
    if (!normalizedCategory) {
      setMissing(true)
      setLoading(false)
      return () => {
        cancelled = true
      }
    }

    const load = async () => {
      const rawIndex = await loadData<unknown>(benchmarkIndexPath(), {
        tolerate404: true,
      })
      if (cancelled) return
      if (rawIndex === null) {
        setMissing(true)
        return
      }

      const parsedIndex = normalizeBenchmarkIndex(rawIndex)
      if (!parsedIndex) {
        setError('Benchmark index is malformed.')
        return
      }
      setIndex(parsedIndex)

      const slug = slugifyCategory(normalizedCategory)
      const matched =
        parsedIndex.categories.find(
          (candidate) =>
            candidate.slug === slug ||
            slugifyCategory(candidate.category) === slug
        ) ?? null
      setEntry(matched)
      if (!matched) {
        setMissing(true)
        return
      }

      const rawCategory = await loadData<unknown>(
        benchmarkCategoryPath(matched.file),
        { tolerate404: true }
      )
      if (cancelled) return
      if (rawCategory === null) {
        setMissing(true)
        return
      }

      if (!Array.isArray(rawCategory)) {
        setError('Benchmark category file is malformed.')
        return
      }

      const normalizedSnapshots = normalizeBenchmarkSnapshots(rawCategory)
      if (normalizedSnapshots.length === 0) {
        if (rawCategory.length === 0) {
          setMissing(true)
        } else {
          setError('Benchmark category file has no usable snapshots.')
        }
        return
      }

      setSnapshots(normalizedSnapshots)
    }

    load()
      .catch((reason: unknown) => {
        if (cancelled) return
        setError(
          reason instanceof Error
            ? reason.message
            : 'Failed to load benchmark data.'
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [category])

  return {
    index,
    entry,
    category: category?.trim() ?? '',
    snapshots,
    loading,
    error,
    missing,
  }
}

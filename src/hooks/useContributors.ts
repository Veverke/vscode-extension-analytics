import { useState, useEffect } from 'react'
import type { GitHubContributorsSnapshot } from '../types/schema'
import { loadData, extensionContributorsPath } from '../utils/dataLoader'

export interface UseContributorsResult {
  /** Latest per-contributor snapshot; `null` when the collector has not written it yet. */
  snapshot: GitHubContributorsSnapshot | null
  loading: boolean
  error: string | null
}

/**
 * Loads `data/<namespace>/<name>/contributors.json`.
 *
 * The file is optional: it appears on the first collector run after the
 * feature was added, so a 404 is an ordinary state the panel explains instead
 * of an error.
 */
export function useContributors(extensionId: string): UseContributorsResult {
  const [snapshot, setSnapshot] = useState<GitHubContributorsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    loadData<GitHubContributorsSnapshot>(extensionContributorsPath(extensionId), {
      tolerate404: true,
    })
      .then((raw) => {
        if (cancelled) return
        setSnapshot(
          raw && typeof raw === 'object' && Array.isArray(raw.contributors) ? raw : null
        )
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof Error ? err.message : 'Failed to load the contributor snapshot'
        )
        setSnapshot(null)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [extensionId])

  return { snapshot, loading, error }
}

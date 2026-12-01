import { useState, useEffect, useMemo } from 'react'
import { ExtensionEntry, ExtensionRegistry } from '../types/schema'
import { loadData } from '../utils/dataLoader'
import { filterRegistryForUser } from '../contexts/RegistryContext'

export interface UseExtensionsResult {
  /** Extensions requested by the given user (the whole registry without one). */
  extensions: ExtensionEntry[]
  /** Every tracked extension from the same fetch — see `RegistryContext`. */
  all: ExtensionEntry[]
  loading: boolean
  error: string | null
}

/**
 * Loads the extension registry.
 *
 * When a username is provided, `extensions` is filtered to the extensions
 * requested by that user. When no username is given, `extensions` is the whole
 * registry. `all` is always unfiltered, so callers do not need a second fetch
 * to resolve an extension that is tracked but not requested by this user.
 *
 * This is the only loader of `data/extensions.json` in the app: `App` calls it
 * once and publishes the result through `RegistryContext` (P9-02).
 */
export function useExtensions(username?: string): UseExtensionsResult {
  const [all, setAll] = useState<ExtensionEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    // Reset state immediately when the username changes so stale
    // extensions from a previous user are never shown while the
    // new user's data is being fetched.
    setLoading(true)
    setError(null)
    setAll([])

    loadData<ExtensionRegistry>('./data/extensions.json')
      .then((data) => {
        if (cancelled) return
        if (!data || !Array.isArray(data)) {
          setError('Invalid extensions data: expected an array')
          setAll([])
        } else {
          setAll(data)
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const message =
          err instanceof Error ? err.message : 'Failed to load extensions'
        setError(message)
        setAll([])
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [username])

  // Filtering itself is pure and memoized. The fetch above still restarts when
  // the user changes, because a user switch must never show the previous
  // user's extensions while the request is in flight.
  const extensions = useMemo(
    () => filterRegistryForUser(all, username),
    [all, username]
  )

  return { extensions, all, loading, error }
}

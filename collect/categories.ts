import type {
  ExtensionEntry,
  ExtensionRegistry,
} from '../src/types/schema.js'
import {
  normalizeCategoryLabel,
  UNCATEGORIZED_CATEGORY,
} from '../src/utils/category.js'
import { fetchMarketplaceExtensionInfo } from './marketplace.js'
import { writeExtensionRegistry } from './storage.js'

/**
 * Resolves and persists each tracked extension's primary benchmark category
 * (P7-03, P0 §2.1).
 *
 * Priority: registry override → Marketplace `categories[0]` → `Uncategorized`.
 * The operation is idempotent: an entry that already has a non-empty
 * `primaryCategory` is never fetched again, so the 6-hourly collector does not
 * pay a metadata request per run.
 *
 * A failed lookup leaves the entry unresolved (so the next run retries) and is
 * reported through `failures`; it never fails the collection run.
 */

export interface ResolveCategoriesOptions {
  /** Fetches categories for one extension; injectable for tests. */
  fetchCategories?: (extensionId: string) => Promise<string[]>
  /** Persists the registry; defaults to `writeExtensionRegistry`. */
  persist?: (registry: ExtensionRegistry) => void
  logger?: (message: string) => void
}

export interface CategoryResolutionFailure {
  id: string
  error: string
}

export interface ResolveCategoriesResult {
  registry: ExtensionRegistry
  /** Ids whose category was set or refreshed by this run. */
  resolvedIds: string[]
  failures: CategoryResolutionFailure[]
}

function cleanCategories(categories: readonly string[]): string[] {
  return categories
    .map((category) => normalizeCategoryLabel(category))
    .filter((category): category is string => category !== null)
}

interface EntryResolution {
  entry: ExtensionEntry
  changed: boolean
}

async function resolveEntry(
  entry: ExtensionEntry,
  fetchCategories: (extensionId: string) => Promise<string[]>
): Promise<EntryResolution> {
  // Registry override wins and makes the entry idempotent (P0 §2.1).
  if (normalizeCategoryLabel(entry.primaryCategory)) {
    return { entry, changed: false }
  }

  const existingCategories = cleanCategories(entry.categories ?? [])

  try {
    const fetched = cleanCategories(await fetchCategories(entry.id))
    if (fetched.length === 0) {
      return {
        entry: {
          ...entry,
          categories: existingCategories.length > 0 ? existingCategories : undefined,
          primaryCategory: UNCATEGORIZED_CATEGORY,
        },
        changed: true,
      }
    }

    return {
      entry: {
        ...entry,
        categories: fetched,
        primaryCategory: fetched[0],
      },
      changed: true,
    }
  } catch (error) {
    // A previously persisted category is still better than dropping the entry
    // to `Uncategorized` because one metadata request failed.
    if (existingCategories.length > 0) {
      return {
        entry: {
          ...entry,
          categories: existingCategories,
          primaryCategory: existingCategories[0],
        },
        changed: true,
      }
    }
    throw error
  }
}

export async function resolveRegistryCategories(
  registry: ExtensionRegistry,
  options: ResolveCategoriesOptions = {}
): Promise<ResolveCategoriesResult> {
  const fetchCategories =
    options.fetchCategories ??
    (async (extensionId: string) =>
      (await fetchMarketplaceExtensionInfo(extensionId)).categories)
  const persist = options.persist ?? writeExtensionRegistry
  const logger = options.logger ?? (() => undefined)

  const settled = await Promise.allSettled(
    registry.map((entry) => resolveEntry(entry, fetchCategories))
  )

  const failures: CategoryResolutionFailure[] = []
  const resolvedIds: string[] = []
  const nextRegistry = registry.map((entry, index) => {
    const result = settled[index]
    if (result.status === 'rejected') {
      const message =
        result.reason instanceof Error ? result.reason.message : String(result.reason)
      failures.push({ id: entry.id, error: message })
      logger(`[benchmarks] Could not resolve the category for ${entry.id}: ${message}`)
      return entry
    }
    if (result.value.changed) resolvedIds.push(entry.id)
    return result.value.entry
  })

  if (resolvedIds.length > 0) {
    persist(nextRegistry)
  }

  return { registry: nextRegistry, resolvedIds, failures }
}

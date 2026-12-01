/**
 * Category helpers shared by the benchmark collector and the Benchmarks
 * workspace.
 *
 * The collector groups the registry by category and writes one benchmark file
 * per category, while the workspace must recover the same category and the
 * same file slug from the registry entry alone. Keeping both derivations in one
 * module is what makes "adding a tracked extension needs zero UI changes" true
 * (P0 §2.1, §3.6).
 */

/** Sentinel used when an extension exposes no category at all (P0 §2.1). */
export const UNCATEGORIZED_CATEGORY = 'Uncategorized'

/** Source of category information: a registry entry or a marketplace row. */
export interface CategorySource {
  primaryCategory?: string
  categories?: readonly string[]
}

/** Trims a category label, treating blank strings as absent. */
export function normalizeCategoryLabel(
  category: string | null | undefined
): string | null {
  if (typeof category !== 'string') return null
  const trimmed = category.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * Resolves the category used for benchmark grouping, in the frozen priority
 * order (P0 §2.1):
 *
 * 1. the registry override (`primaryCategory`),
 * 2. the first non-empty Marketplace category,
 * 3. `Uncategorized`.
 */
export function resolvePrimaryCategory(source: CategorySource): string {
  const override = normalizeCategoryLabel(source.primaryCategory)
  if (override) return override

  for (const category of source.categories ?? []) {
    const normalized = normalizeCategoryLabel(category)
    if (normalized) return normalized
  }

  return UNCATEGORIZED_CATEGORY
}

/**
 * Stable, filesystem-safe slug for a category label.
 *
 * `AI` → `ai`, `SCM Providers` → `scm-providers` (P0 §2.3). A label that
 * contains no ASCII letter or digit gets a deterministic hash suffix instead of
 * collapsing every such category onto `uncategorized`, because the writer
 * refuses to merge two categories into one file.
 */
export function slugifyCategory(category: string): string {
  const normalized = category
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (normalized) return normalized

  let hash = 0
  for (const character of category) {
    hash = (hash * 31 + character.codePointAt(0)!) | 0
  }
  return `category-${(hash >>> 0).toString(36)}`
}

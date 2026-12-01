import type { BenchmarkPeer } from '../src/types/schema.js'
import {
  MarketplaceRequestError,
  MARKETPLACE_FILTER_TYPE,
  MARKETPLACE_FLAGS,
  queryMarketplaceGallery,
  readMarketplaceStatistic,
  type MarketplaceExtension,
  type MarketplaceQueryBody,
  type MarketplaceResponse,
} from './marketplace.js'

/**
 * Category / peer adapter for the VS Marketplace gallery (P7-02).
 *
 * Everything the collector needs to know about `filterType: 5`, paging and the
 * response metadata lives here, so `benchmarks.ts` can stay a pure
 * build/prune module and the CLI never touches gallery details.
 *
 * Contract (verified in Phase 0, docs/decisions/p0-discovery-and-decisions.md §1):
 * - category filter = `filterType 5`, `sortBy 4` (installs desc), `sortOrder 0`
 * - categories need `flags 918` (`914 | IncludeCategoryAndTags`)
 * - paging lives on the filter object, not on the request root
 * - an unknown category is an HTTP 400 with no `results` → "no peers", not a failure
 */

/** Production page size and peer cap (P0 §1.5, §2.2). */
export const CATEGORY_PEER_PAGE_SIZE = 25
export const CATEGORY_PEER_LIMIT = 25

/** Gallery `sortBy` value for InstallCount (descending with sortOrder 0). */
export const CATEGORY_INSTALL_SORT = 4

/** A peer row ready for a benchmark snapshot. */
export interface CategoryPeer extends BenchmarkPeer {
  /** Repository exposed by the Marketplace metadata, when there is one. */
  githubRepo?: string
}

export interface CategoryPeerResult {
  category: string
  /** `ResultCount/TotalCount`; `null` when the gallery did not report it. */
  population: number | null
  peers: CategoryPeer[]
  /** Number of gallery pages read; useful for logs and tests. */
  pagesFetched: number
}

export interface ListCategoryPeersOptions {
  /** Maximum peers to return; clamped to at least 1. */
  maxPeers?: number
  /** Gallery page size; clamped to at least 1. */
  pageSize?: number
}

/** Builds the category query verified in Phase 0. */
export function buildCategoryQuery(
  category: string,
  pageNumber = 1,
  pageSize = CATEGORY_PEER_PAGE_SIZE
): MarketplaceQueryBody {
  return {
    filters: [
      {
        criteria: [{ filterType: MARKETPLACE_FILTER_TYPE.category, value: category }],
        pageNumber,
        pageSize,
        sortBy: CATEGORY_INSTALL_SORT,
        sortOrder: 0,
      },
    ],
    assetTypes: [],
    flags: MARKETPLACE_FLAGS.withCategories,
  }
}

/**
 * Extracts `owner/repo` from the Marketplace version properties.
 *
 * The gallery does not expose a first-class repository field; vendors publish
 * the GitHub URL through `Microsoft.VisualStudio.Services.Links.*`. Only those
 * links are trusted — inferring `publisher/extension` would invent repositories.
 */
export function extractGitHubRepo(extension: MarketplaceExtension): string | null {
  const properties = extension.versions?.[0]?.properties ?? []
  const preferredKeys = [
    'Microsoft.VisualStudio.Services.Links.GitHub',
    'Microsoft.VisualStudio.Services.Links.Source',
    'Microsoft.VisualStudio.Services.Links.Getstarted',
  ]

  for (const key of preferredKeys) {
    const value = properties.find((property) => property.key === key)?.value
    if (!value) continue
    const match = value.match(/github\.com\/([^/\s]+)\/([^/\s?#]+)/i)
    if (match) {
      return `${match[1]}/${match[2].replace(/\.git$/i, '')}`
    }
  }

  return null
}


/** Converts one gallery row into a benchmark peer; `null` when it has no id. */
export function toCategoryPeer(extension: MarketplaceExtension): CategoryPeer | null {
  const publisher = extension.publisher?.publisherName?.trim() ?? ''
  const name = extension.extensionName?.trim() ?? ''
  if (!publisher || !name) return null

  const installs = readMarketplaceStatistic(extension.statistics, 'install')
  const averageRating = readMarketplaceStatistic(extension.statistics, 'averagerating')
  const ratingCount = readMarketplaceStatistic(extension.statistics, 'ratingcount')
  const githubRepo = extractGitHubRepo(extension)

  return {
    id: `${publisher}.${name}`,
    displayName: extension.displayName?.trim() || name,
    installs: Number.isFinite(installs) ? Math.max(0, installs) : 0,
    averageRating: averageRating > 0 ? averageRating : null,
    ratingCount: Number.isFinite(ratingCount) ? Math.max(0, Math.trunc(ratingCount)) : 0,
    githubStars: null,
    ...(githubRepo ? { githubRepo } : {}),
    categories: (extension.categories ?? [])
      .map((category) => category.trim())
      .filter((category) => category.length > 0),
    lastUpdated: extension.lastUpdated,
  }
}

/**
 * Deduplicates peers by full id, keeping the entry with the higher install
 * count (P0 §7.2). Ties keep the first (gallery order) entry.
 */
export function dedupeCategoryPeers(peers: readonly CategoryPeer[]): CategoryPeer[] {
  const byId = new Map<string, CategoryPeer>()
  for (const peer of peers) {
    const existing = byId.get(peer.id)
    if (!existing || peer.installs > existing.installs) {
      byId.set(peer.id, peer)
    }
  }
  return Array.from(byId.values())
}

function readPopulation(response: MarketplaceResponse): number | null {
  const metadata = response.results?.[0]?.resultMetadata ?? []
  const resultCount = metadata.find(
    (entry) => entry.metadataType === 'ResultCount'
  )
  const total = resultCount?.metadataItems.find((item) => item.name === 'TotalCount')
  return typeof total?.count === 'number' && Number.isFinite(total.count)
    ? Math.max(0, total.count)
    : null
}

function isUnknownCategoryError(error: unknown): boolean {
  return error instanceof MarketplaceRequestError && error.status === 400
}

/**
 * Lists the top peers of a category.
 *
 * Paging stops at `maxPeers` or when the gallery returns a short page. A
 * category the gallery rejects (HTTP 400) or has no `results` for yields an
 * empty peer list — never a thrown failure that would blank a weekly run.
 */
export async function listCategoryPeers(
  category: string,
  options: ListCategoryPeersOptions = {}
): Promise<CategoryPeerResult> {
  const maxPeers = Math.max(1, Math.trunc(options.maxPeers ?? CATEGORY_PEER_LIMIT))
  const pageSize = Math.max(1, Math.trunc(options.pageSize ?? CATEGORY_PEER_PAGE_SIZE))
  const maxPages = Math.ceil(maxPeers / pageSize) + 1

  const peers: CategoryPeer[] = []
  let population: number | null = null
  let pagesFetched = 0

  for (
    let pageNumber = 1;
    pageNumber <= maxPages && peers.length < maxPeers;
    pageNumber++
  ) {
    let response: MarketplaceResponse
    try {
      response = await queryMarketplaceGallery(
        buildCategoryQuery(category, pageNumber, pageSize),
        `Failed to list peers for category ${category}`
      )
    } catch (error) {
      if (isUnknownCategoryError(error)) {
        return { category, population: null, peers: [], pagesFetched }
      }
      throw error
    }

    const extensions = response.results?.[0]?.extensions ?? []
    pagesFetched++
    if (population === null) population = readPopulation(response)

    const pagePeers = extensions
      .map(toCategoryPeer)
      .filter((peer): peer is CategoryPeer => peer !== null)
    peers.push(...pagePeers)

    if (extensions.length < pageSize) break
  }

  return {
    category,
    population,
    peers: dedupeCategoryPeers(peers).slice(0, maxPeers),
    pagesFetched,
  }
}

/** Re-export for callers that resolve categories per registry entry. */
export { fetchMarketplaceExtensionInfo as fetchExtensionCategoryInfo } from './marketplace.js'

import type { MarketplaceSnapshot, ReleaseEntry } from '../src/types/schema.js'

/**
 * VS Marketplace gallery client.
 *
 * Phase 0 verified the request/response contract the Benchmarks collector
 * depends on (docs/decisions/p0-discovery-and-decisions.md §1). This module
 * owns the *low-level* gallery call plus the per-extension reads; category peer
 * listing lives in `marketplaceCatalog.ts` so the collector does not depend on
 * gallery filter details in two places.
 */

export const MARKETPLACE_QUERY_URL =
  'https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery'

const GALLERY_ACCEPT = 'application/json;api-version=7.2-preview.1'

/** Categories are evaluated against `en-us`; pin it so labels never vary. */
const GALLERY_LANGUAGE = 'en-us'

/** Gallery `filterType` values verified in Phase 0. */
export const MARKETPLACE_FILTER_TYPE = {
  category: 5,
  extensionName: 7,
} as const

/** Gallery flag bitmasks verified in Phase 0. */
export const MARKETPLACE_FLAGS = {
  /** Existing stats/release flags — no categories, no tags. */
  legacy: 914,
  /** `914 | 4` (IncludeCategoryAndTags) — the response carries `categories`. */
  withCategories: 918,
  /** `914 | 512` — includes version history. */
  withVersions: 1022,
} as const

export interface MarketplaceStatistic {
  statisticName: string
  value: number
}

export interface MarketplaceProperty {
  key: string
  value: string
}

export interface MarketplaceVersion {
  version: string
  lastUpdated: string
  targetPlatform?: string
  properties?: MarketplaceProperty[]
}

export interface MarketplacePublisher {
  publisherName?: string
  publisherId?: string
  displayName?: string
}

export interface MarketplaceExtension {
  publisher?: MarketplacePublisher
  extensionId?: string
  extensionName?: string
  displayName?: string
  lastUpdated?: string
  publishedDate?: string
  categories?: string[] | null
  tags?: string[]
  statistics?: MarketplaceStatistic[]
  versions?: MarketplaceVersion[]
}

export interface MarketplaceResultMetadata {
  metadataType: string
  metadataItems: Array<{ name: string; count: number }>
}

export interface MarketplaceResponse {
  results?: Array<{
    extensions?: MarketplaceExtension[]
    pagingToken?: string | null
    /** `resultMetadata` and `pagingToken` live here, not on the root (P0 §1.2). */
    resultMetadata?: MarketplaceResultMetadata[]
  }>
}

export interface MarketplaceQueryBody {
  filters: Array<{
    criteria: Array<{ filterType: number; value: string }>
    pageNumber?: number
    pageSize?: number
    sortBy?: number
    sortOrder?: number
  }>
  assetTypes?: string[]
  flags: number
}

/**
 * A gallery response that was received but rejected with an HTTP error.
 * The status is exposed so callers can treat the documented "unknown category"
 * 400 as "no peers" instead of a failed run (P0 §1.5).
 */
export class MarketplaceRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'MarketplaceRequestError'
    this.status = status
  }
}

/** Low-level JSON-POST to the gallery `extensionquery` endpoint. */
export async function queryMarketplaceGallery(
  body: MarketplaceQueryBody,
  label: string
): Promise<MarketplaceResponse> {
  const response = await fetch(MARKETPLACE_QUERY_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'Content-Type': 'application/json',
      Accept: GALLERY_ACCEPT,
      'Accept-Language': GALLERY_LANGUAGE,
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const responseBody = await response.text().catch(() => '')
    throw new MarketplaceRequestError(
      `[marketplace] ${label}: ${response.status} ${response.statusText}${
        responseBody ? ` - ${responseBody}` : ''
      }`,
      response.status
    )
  }

  return (await response.json()) as MarketplaceResponse
}

/** Reads one numeric statistic; a missing statistic is `0`, never `NaN`. */
export function readMarketplaceStatistic(
  statistics: readonly MarketplaceStatistic[] | undefined,
  name: string
): number {
  const stat = (statistics ?? []).find((candidate) => candidate.statisticName === name)
  return stat?.value ?? 0
}

function firstExtension(
  response: MarketplaceResponse
): MarketplaceExtension | undefined {
  return response.results?.[0]?.extensions?.[0]
}


/**
 * Extracts unique release versions from the marketplace versions array.
 * The API may return multiple entries per version (one per target platform).
 * We deduplicate by version string, keeping the earliest lastUpdated date.
 */
export function extractUniqueVersions(versions: MarketplaceVersion[]): MarketplaceVersion[] {
  const seen = new Map<string, MarketplaceVersion>();
  for (const v of versions) {
    const existing = seen.get(v.version);
    if (!existing || v.lastUpdated < existing.lastUpdated) {
      seen.set(v.version, v);
    }
  }
  return Array.from(seen.values());
}

export async function fetchMarketplaceStats(
  extensionId: string
): Promise<MarketplaceSnapshot> {
  const data = await queryMarketplaceGallery(
    {
      filters: [
        {
          criteria: [
            { filterType: MARKETPLACE_FILTER_TYPE.extensionName, value: extensionId },
          ],
        },
      ],
      flags: MARKETPLACE_FLAGS.legacy,
    },
    `Failed to fetch ${extensionId}`
  )

  const extension = firstExtension(data)
  if (!extension?.statistics) {
    throw new Error(`[marketplace] No marketplace result for ${extensionId}`)
  }

  const statistics = extension.statistics
  const averageRating = readMarketplaceStatistic(statistics, 'averagerating')

  return {
    installs: readMarketplaceStatistic(statistics, 'install'),
    updates: readMarketplaceStatistic(statistics, 'updateCount'),
    averageRating: averageRating === 0 ? undefined : averageRating,
    ratingCount: readMarketplaceStatistic(statistics, 'ratingcount'),
    trendingWeekly: readMarketplaceStatistic(statistics, 'trendingweekly'),
    trendingMonthly: readMarketplaceStatistic(statistics, 'trendingmonthly'),
  }
}

/** Category metadata resolved for one registry entry (P7-01). */
export interface MarketplaceExtensionInfo {
  id: string | null
  displayName: string | null
  publisher: string | null
  categories: string[]
}

/**
 * Reads the categories of a single extension with `flags: 918`.
 *
 * A missing extension is **not** an error: it means "no categories", and the
 * caller falls back to `Uncategorized` (P0 §2.1). Only HTTP failures throw.
 */
export async function fetchMarketplaceExtensionInfo(
  extensionId: string
): Promise<MarketplaceExtensionInfo> {
  const data = await queryMarketplaceGallery(
    {
      filters: [
        {
          criteria: [
            { filterType: MARKETPLACE_FILTER_TYPE.extensionName, value: extensionId },
          ],
        },
      ],
      flags: MARKETPLACE_FLAGS.withCategories,
    },
    `Failed to fetch metadata for ${extensionId}`
  )

  const extension = firstExtension(data)
  if (!extension) {
    return { id: null, displayName: null, publisher: null, categories: [] }
  }

  const publisherName = extension.publisher?.publisherName?.trim() ?? ''
  const extensionName = extension.extensionName?.trim() ?? ''
  const categories = (extension.categories ?? [])
    .map((category) => category.trim())
    .filter((category) => category.length > 0)

  return {
    id: publisherName && extensionName ? `${publisherName}.${extensionName}` : null,
    displayName: extension.displayName?.trim() || null,
    publisher: publisherName || null,
    categories,
  }
}

/**
 * Fetches the release history for an extension from the VS Marketplace.
 * Uses flags bitmask 914 | 512 = 1022 to include version history.
 * Returns deduplicated ReleaseEntry[] sorted by publishedAt ascending.
 * installsAtRelease is set to 0 here — the caller populates it on first detection.
 */
export async function fetchReleaseHistory(
  extensionId: string
): Promise<ReleaseEntry[]> {
  const data = await queryMarketplaceGallery(
    {
      filters: [
        {
          criteria: [
            { filterType: MARKETPLACE_FILTER_TYPE.extensionName, value: extensionId },
          ],
        },
      ],
      flags: MARKETPLACE_FLAGS.withVersions,
    },
    `Failed to fetch release history for ${extensionId}`
  )

  const extension = firstExtension(data)
  if (!extension) {
    throw new Error(`[marketplace] No marketplace result for ${extensionId}`)
  }

  const unique = extractUniqueVersions(extension.versions ?? [])

  return unique
    .map(
      (version): ReleaseEntry => ({
        version: version.version,
        publishedAt: version.lastUpdated,
        installsAtRelease: 0, // populated by caller on first detection
      })
    )
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))
}
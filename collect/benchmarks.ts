import type {
  BenchmarkIndex,
  BenchmarkIndexEntry,
  BenchmarkPeer,
  BenchmarkSnapshot,
  ExtensionEntry,
} from '../src/types/schema.js'
import { resolvePrimaryCategory, slugifyCategory } from '../src/utils/category.js'
import {
  listCategoryPeers,
  type CategoryPeerResult,
} from './marketplaceCatalog.js'
import {
  listBenchmarkCategories,
  readBenchmarkCategory,
  readBenchmarkIndex,
  removeBenchmarkCategory,
  writeBenchmarkCategory,
  writeBenchmarkIndex,
} from './storage.js'

/**
 * Benchmark snapshot build/prune/orchestration (P7-05).
 *
 * Everything that depends on the network or the filesystem is injected, so the
 * retention/prune rules and the partial-failure behaviour are tested without a
 * live Marketplace call (`collect/__tests__/benchmarks.test.ts`).
 */

/** Top fetched peers per category (P0 §2.2). */
export const BENCHMARK_FETCH_LIMIT = 25
/** 25 fetched peers + the tracked target extension (P0 §2.2). */
export const BENCHMARK_MAX_PEERS = 26
/** 52 weekly snapshots (P0 §7.2). */
export const BENCHMARK_MAX_SNAPSHOTS = 52
/** 52 weeks of retention (P0 §7.2). */
export const BENCHMARK_RETENTION_DAYS = 364
/** Below this many peers the category is marked `lowCoverage` (P0 §7.3). */
export const BENCHMARK_MIN_PEERS = 3

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Groups the registry by resolved primary category. */
export function groupRegistryByCategory(
  registry: readonly ExtensionEntry[]
): Map<string, ExtensionEntry[]> {
  const groups = new Map<string, ExtensionEntry[]>()
  for (const entry of registry) {
    const category = resolvePrimaryCategory(entry)
    const group = groups.get(category)
    if (group) group.push(entry)
    else groups.set(category, [entry])
  }
  return groups
}

/** Deduplicates peers by id, preferring the higher install count. */
export function dedupeBenchmarkPeers(
  peers: readonly BenchmarkPeer[]
): BenchmarkPeer[] {
  const byId = new Map<string, BenchmarkPeer>()
  for (const peer of peers) {
    const existing = byId.get(peer.id)
    if (!existing || peer.installs > existing.installs) {
      byId.set(peer.id, peer)
    }
  }
  return [...byId.values()]
}

/**
 * Merges the top category peers with the tracked targets.
 *
 * The target extension is always included even when it is outside the top 25
 * (P0 §2.2), which is exactly why the cap is 26 rather than 25.
 */
export function mergeCategoryPeers(
  categoryPeers: readonly BenchmarkPeer[],
  targets: readonly BenchmarkPeer[],
  maxPeers = BENCHMARK_MAX_PEERS
): BenchmarkPeer[] {
  const targetIds = new Set(targets.map((peer) => peer.id))
  const merged = dedupeBenchmarkPeers([...categoryPeers, ...targets]).sort(
    (a, b) => b.installs - a.installs || a.id.localeCompare(b.id)
  )

  if (merged.length <= maxPeers) return merged

  // Target rows are kept first so a 0-install tracked extension is never
  // pushed out by 25 larger peers, then the remaining slots go to the top peers.
  const keptTargets = merged.filter((peer) => targetIds.has(peer.id))
  const others = merged.filter((peer) => !targetIds.has(peer.id))
  const slots = Math.max(0, maxPeers - keptTargets.length)
  return [...keptTargets, ...others.slice(0, slots)].sort(
    (a, b) => b.installs - a.installs || a.id.localeCompare(b.id)
  )
}

function isFiniteInstall(peer: BenchmarkPeer): boolean {
  return typeof peer.id === 'string' && Number.isFinite(peer.installs)
}

export interface BuildSnapshotInput {
  category: string
  population?: number | null
  peers: readonly BenchmarkPeer[]
  capturedAt: string
}

/** Builds one snapshot with a UTC-normalised `capturedAt`. */
export function buildBenchmarkSnapshot(
  input: BuildSnapshotInput
): BenchmarkSnapshot {
  const ms = Date.parse(input.capturedAt)
  if (Number.isNaN(ms)) {
    throw new Error(`[benchmarks] Invalid capture timestamp: ${input.capturedAt}`)
  }

  const peers = dedupeBenchmarkPeers(input.peers.filter(isFiniteInstall)).map(
    (peer) => ({ ...peer })
  )

  return {
    capturedAt: new Date(ms).toISOString(),
    category: input.category,
    ...(typeof input.population === 'number' && Number.isFinite(input.population)
      ? { population: Math.max(0, input.population) }
      : {}),
    peers,
  }
}

/** `YYYY-MM-DD` (UTC) — the key a rerun replaces instead of appending. */
export function snapshotDayKey(capturedAt: string): string {
  const ms = Date.parse(capturedAt)
  if (Number.isNaN(ms)) return ''
  return new Date(ms).toISOString().slice(0, 10)
}

/**
 * Inserts a snapshot, replacing any existing snapshot captured on the same UTC
 * day. A rerun therefore refreshes that week instead of creating a second
 * snapshot hours later (P0 §7.3 step 4).
 */
export function upsertSnapshot(
  existing: readonly BenchmarkSnapshot[],
  snapshot: BenchmarkSnapshot
): BenchmarkSnapshot[] {
  const key = snapshotDayKey(snapshot.capturedAt)
  const next = existing.filter(
    (candidate) => snapshotDayKey(candidate.capturedAt) !== key
  )
  next.push(snapshot)
  return next.sort(
    (a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt)
  )
}

export interface PruneSnapshotsOptions {
  /** Reference "now"; defaults to the latest snapshot's timestamp. */
  nowMs?: number
  retentionDays?: number
}

/** Keeps snapshots inside the retention window, then the newest 52. */
export function pruneSnapshots(
  snapshots: readonly BenchmarkSnapshot[],
  options: PruneSnapshotsOptions = {}
): BenchmarkSnapshot[] {
  const valid = [...snapshots]
    .filter((snapshot) => !Number.isNaN(Date.parse(snapshot.capturedAt)))
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))

  if (valid.length === 0) return []

  const retentionDays = Math.max(1, options.retentionDays ?? BENCHMARK_RETENTION_DAYS)
  const nowMs = options.nowMs ?? Date.parse(valid[valid.length - 1].capturedAt)
  const cutoff = nowMs - retentionDays * MS_PER_DAY

  const retained = valid.filter(
    (snapshot) => Date.parse(snapshot.capturedAt) >= cutoff
  )
  return retained.slice(-BENCHMARK_MAX_SNAPSHOTS)
}

export interface CategorySnapshotSet {
  category: string
  slug: string
  snapshots: readonly BenchmarkSnapshot[]
}

/** Builds `index.json` from the category snapshot sets. */
export function buildBenchmarkIndex(
  sets: readonly CategorySnapshotSet[],
  generatedAt: string
): BenchmarkIndex {
  const generatedMs = Date.parse(generatedAt)
  if (Number.isNaN(generatedMs)) {
    throw new Error(`[benchmarks] Invalid index timestamp: ${generatedAt}`)
  }

  const slugOwners = new Map<string, string>()
  const categories: BenchmarkIndexEntry[] = []

  for (const set of sets) {
    const owner = slugOwners.get(set.slug)
    if (owner !== undefined && owner !== set.category) {
      throw new Error(
        `[benchmarks] Category slug collision: "${owner}" and "${set.category}" both map to "${set.slug}".`
      )
    }
    slugOwners.set(set.slug, set.category)

    const snapshots = pruneSnapshots(set.snapshots, { nowMs: generatedMs })
    if (snapshots.length === 0) continue

    const latest = snapshots[snapshots.length - 1]
    const peerCount = latest.peers.length

    categories.push({
      category: set.category,
      slug: set.slug,
      file: `${set.slug}.json`,
      ...(typeof latest.population === 'number'
        ? { population: latest.population }
        : {}),
      peerCount,
      firstCapturedAt: snapshots[0].capturedAt,
      lastCapturedAt: latest.capturedAt,
      snapshotCount: snapshots.length,
      ...(peerCount < BENCHMARK_MIN_PEERS ? { lowCoverage: true } : {}),
    })
  }

  categories.sort((a, b) => a.category.localeCompare(b.category))
  return { generatedAt: new Date(generatedMs).toISOString(), categories }
}


export interface BenchmarkRunDependencies {
  /** Categories adapter; defaults to the live gallery listing. */
  fetchPeers?: (category: string) => Promise<CategoryPeerResult>
  /** Best-effort GitHub stars lookup; defaults to identity (no requests). */
  attachStars?: (
    peers: readonly BenchmarkPeer[]
  ) => Promise<readonly BenchmarkPeer[]>
  /** Builds a target row from the registry/time series; defaults to none. */
  resolveTargetPeer?: (entry: ExtensionEntry) => BenchmarkPeer | null
  readCategory?: (slug: string) => BenchmarkSnapshot[]
  writeCategory?: (slug: string, snapshots: BenchmarkSnapshot[]) => void
  readIndex?: () => BenchmarkIndex | null
  writeIndex?: (index: BenchmarkIndex) => void
  listCategories?: () => string[]
  removeCategory?: (slug: string) => boolean
  logger?: (message: string) => void
}

export interface BenchmarkRunOptions extends BenchmarkRunDependencies {
  registry: readonly ExtensionEntry[]
  /** Capture timestamp; defaults to wall clock. Injected in tests. */
  capturedAt?: string
  /** Maximum peers fetched per category (targets are added on top). */
  maxPeers?: number
  retentionDays?: number
}

export interface BenchmarkCategoryFailure {
  category: string
  slug: string
  error: string
}

export interface BenchmarkRunResult {
  generatedAt: string
  index: BenchmarkIndex
  sets: CategorySnapshotSet[]
  writtenCategories: string[]
  prunedCategories: string[]
  failures: BenchmarkCategoryFailure[]
}

/**
 * Runs one weekly benchmark collection.
 *
 * Categories are independent: one failed category keeps its previously
 * committed file and does not stop the others (P0 §7.3 failure behavior).
 * Orphaned files — categories no longer present in the registry — are pruned,
 * which is what makes adding/removing a tracked extension need zero code
 * changes.
 */
export async function runBenchmarks(
  options: BenchmarkRunOptions
): Promise<BenchmarkRunResult> {
  const capturedMs = Date.parse(options.capturedAt ?? new Date().toISOString())
  if (Number.isNaN(capturedMs)) {
    throw new Error(`[benchmarks] Invalid capturedAt: ${options.capturedAt}`)
  }
  const generatedAt = new Date(capturedMs).toISOString()
  const maxFetchedPeers = Math.max(
    1,
    Math.trunc(options.maxPeers ?? BENCHMARK_FETCH_LIMIT)
  )
  const retentionDays = Math.max(
    1,
    Math.trunc(options.retentionDays ?? BENCHMARK_RETENTION_DAYS)
  )

  const fetchPeers =
    options.fetchPeers ??
    ((category: string) =>
      listCategoryPeers(category, { maxPeers: maxFetchedPeers }))
  const attachStars = options.attachStars ?? (async (peers) => peers)
  const resolveTargetPeer = options.resolveTargetPeer ?? (() => null)
  const readCategory = options.readCategory ?? readBenchmarkCategory
  const writeCategory = options.writeCategory ?? writeBenchmarkCategory
  const readIndex = options.readIndex ?? readBenchmarkIndex
  const writeIndex = options.writeIndex ?? writeBenchmarkIndex
  const listCategories = options.listCategories ?? listBenchmarkCategories
  const removeCategory = options.removeCategory ?? removeBenchmarkCategory
  const logger = options.logger ?? (() => undefined)

  const groups = [...groupRegistryByCategory(options.registry).entries()].map(
    ([category, entries]) => ({
      category,
      entries,
      slug: slugifyCategory(category),
    })
  )

  // Fail fast on a slug collision instead of silently merging two categories
  // (P0 §2.3).
  const slugOwners = new Map<string, string>()
  for (const group of groups) {
    const owner = slugOwners.get(group.slug)
    if (owner !== undefined && owner !== group.category) {
      throw new Error(
        `[benchmarks] Category slug collision: "${owner}" and "${group.category}" both map to "${group.slug}".`
      )
    }
    slugOwners.set(group.slug, group.category)
  }

  const failures: BenchmarkCategoryFailure[] = []
  const writtenCategories: string[] = []


  const settled = await Promise.allSettled(
    groups.map(async (group): Promise<CategorySnapshotSet> => {
      const fetched = await fetchPeers(group.category)

      const targets = group.entries
        .map((entry) => resolveTargetPeer(entry))
        .filter((peer): peer is BenchmarkPeer => peer !== null)

      // Keep every tracked target plus the fetched top peers, capped at 26.
      const mergeCap = Math.min(
        BENCHMARK_MAX_PEERS,
        maxFetchedPeers + Math.max(1, group.entries.length)
      )
      const merged = mergeCategoryPeers(fetched.peers, targets, mergeCap)
      const peers = await attachStars(merged)

      const snapshot = buildBenchmarkSnapshot({
        category: group.category,
        population: fetched.population,
        peers,
        capturedAt: generatedAt,
      })

      const existing = readCategory(group.slug)
      const snapshots = pruneSnapshots(upsertSnapshot(existing, snapshot), {
        nowMs: capturedMs,
        retentionDays,
      })
      writeCategory(group.slug, snapshots)
      writtenCategories.push(group.slug)
      logger(
        `[benchmarks] ${group.category}: ${snapshots.length} snapshot(s), ${snapshot.peers.length} peer(s)`
      )

      return { category: group.category, slug: group.slug, snapshots }
    })
  )

  const sets: CategorySnapshotSet[] = []
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      sets.push(result.value)
      return
    }
    const group = groups[index]
    const message =
      result.reason instanceof Error ? result.reason.message : String(result.reason)
    failures.push({ category: group.category, slug: group.slug, error: message })
    logger(`[benchmarks] ${group.category} failed: ${message}`)
  })

  // Every group is active even if its run failed: its previous file must stay.
  const activeSlugs = new Set(groups.map((group) => group.slug))
  const prunedCategories = listCategories()
    .filter((slug) => !activeSlugs.has(slug))
    .sort()
  for (const slug of prunedCategories) {
    removeCategory(slug)
    logger(`[benchmarks] Pruned orphan category file ${slug}.json`)
  }

  const index = buildBenchmarkIndex(sets, generatedAt)

  // A failed category keeps its previous file. Its previous index row must stay
  // too; otherwise the workspace would lose benchmark data because one category
  // hit a transient API error.
  if (failures.length > 0) {
    const previous = readIndex()
    const filesOnDisk = new Set(listCategories())
    const indexedSlugs = new Set(index.categories.map((entry) => entry.slug))
    const previousRows = new Map(
      (previous?.categories ?? []).map((entry) => [entry.slug, entry])
    )
    for (const failure of failures) {
      const row = previousRows.get(failure.slug)
      if (row && filesOnDisk.has(row.slug) && !indexedSlugs.has(row.slug)) {
        index.categories.push({ ...row })
        indexedSlugs.add(row.slug)
      }
    }
    index.categories.sort((a, b) => a.category.localeCompare(b.category))
  }

  writeIndex(index)

  logger(
    `[benchmarks] Summary: ${writtenCategories.length} written, ${failures.length} failed, ${prunedCategories.length} pruned, ${index.categories.length} categories indexed.`
  )

  return {
    generatedAt,
    index,
    sets,
    writtenCategories,
    prunedCategories,
    failures,
  }
}

import type {
  BenchmarkIndexEntry,
  BenchmarkPeer,
  BenchmarkSnapshot,
} from '../types/schema'
import { clamp } from './stats'

/**
 * Benchmark metrics for the Benchmarks workspace (P7-12).
 *
 * Pure functions only: they take snapshots parsed from
 * `data/benchmarks/<slug>.json`, the target extension id, and optional fallback
 * data from the workspace. No React, no DOM and no fetching, so the formulas can
 * be tested against 1 / 2 / N snapshots, ties and outliers exactly.
 *
 * Contract: docs/decisions/p0-discovery-and-decisions.md §5.8.
 */

/** Longest growth window a snapshot pair can produce. */
export const BENCHMARK_GROWTH_WINDOW_DAYS = 28
/** Below this span there is no growth history to report. */
export const BENCHMARK_MIN_GROWTH_DAYS = 7
/** Leaderboard ranks need two snapshots at least this far apart. */
export const BENCHMARK_MIN_LEADERBOARD_DAYS = 7
/** Peers drawn as individual lines in the bump chart, plus the target. */
export const BENCHMARK_LEADERBOARD_TOP = 10
export const POSITIONING_GROWTH_MIN = -50
export const POSITIONING_GROWTH_MAX = 200
export const POSITIONING_MIN_BUBBLE = 8
export const POSITIONING_MAX_BUBBLE = 28

const MS_PER_DAY = 24 * 60 * 60 * 1000

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function nonNegative(value: unknown): number | null {
  const number = finiteNumber(value)
  return number === null ? null : Math.max(0, number)
}

/** Validates one snapshot peer; returns `null` for anything unusable. */
export function normalizeBenchmarkPeer(raw: unknown): BenchmarkPeer | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!id) return null

  const installs = nonNegative(raw.installs)
  if (installs === null) return null

  const rating = finiteNumber(raw.averageRating)
  const stars = nonNegative(raw.githubStars)
  const ratingCount = nonNegative(raw.ratingCount)

  const categories = Array.isArray(raw.categories)
    ? raw.categories
        .filter((category): category is string => typeof category === 'string')
        .map((category) => category.trim())
        .filter((category) => category.length > 0)
    : undefined

  return {
    id,
    displayName:
      typeof raw.displayName === 'string' && raw.displayName.trim()
        ? raw.displayName.trim()
        : id,
    installs,
    averageRating: rating !== null && rating > 0 && rating <= 5 ? rating : null,
    ratingCount: ratingCount === null ? 0 : Math.trunc(ratingCount),
    githubStars: stars,
    ...(typeof raw.githubRepo === 'string' && raw.githubRepo.trim()
      ? { githubRepo: raw.githubRepo.trim() }
      : {}),
    ...(categories && categories.length > 0 ? { categories } : {}),
    ...(typeof raw.lastUpdated === 'string' ? { lastUpdated: raw.lastUpdated } : {}),
  }
}

/**
 * Validates a category file at the data boundary. Snapshots that cannot be
 * parsed are dropped; duplicate capture times keep the last one. The result is
 * sorted ascending so every downstream window starts from real history.
 */
export function normalizeBenchmarkSnapshots(raw: unknown): BenchmarkSnapshot[] {
  if (!Array.isArray(raw)) return []

  const byCapturedAt = new Map<number, BenchmarkSnapshot>()
  for (const item of raw) {
    if (!isRecord(item)) continue
    const capturedMs =
      typeof item.capturedAt === 'string' ? Date.parse(item.capturedAt) : NaN
    if (!Number.isFinite(capturedMs) || !Array.isArray(item.peers)) continue

    const peers = item.peers
      .map(normalizeBenchmarkPeer)
      .filter((peer): peer is BenchmarkPeer => peer !== null)
    if (peers.length === 0) continue

    const population = nonNegative(item.population)

    byCapturedAt.set(capturedMs, {
      capturedAt: new Date(capturedMs).toISOString(),
      ...(typeof item.category === 'string' && item.category.trim()
        ? { category: item.category.trim() }
        : {}),
      ...(population !== null ? { population } : {}),
      peers,
    })
  }

  return [...byCapturedAt.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, snapshot]) => snapshot)
}

export function latestBenchmarkSnapshot(
  snapshots: readonly BenchmarkSnapshot[]
): BenchmarkSnapshot | null {
  return snapshots.length > 0 ? snapshots[snapshots.length - 1] : null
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
 * Percentile rank of `value` inside `peerValues` (P0 §5.8):
 *
 * `(count(peer < value) + 0.5 × count(peer == value)) / count(peer) × 100`
 *
 * The target is part of the peer set, so a single peer scores 50 — which the
 * UI discloses as "limited peer data" instead of pretending it is a real rank.
 */
export function percentileRank(
  value: number,
  peerValues: readonly number[]
): number | null {
  if (!Number.isFinite(value)) return null
  const peers = peerValues.filter((candidate) => Number.isFinite(candidate))
  if (peers.length === 0) return null

  let below = 0
  let equal = 0
  for (const peer of peers) {
    if (peer < value) below++
    else if (peer === value) equal++
  }

  return ((below + 0.5 * equal) / peers.length) * 100
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle]
}


/* ---------------------------------------------------------------------------
   Growth window
   --------------------------------------------------------------------------- */

export interface PeerGrowthPoint {
  id: string
  baselineInstalls: number
  latestInstalls: number
  /** Fractional growth, e.g. `0.12` for +12 %. */
  growth: number
}

export interface PeerGrowthAnalysis {
  /** Length of the common window in days, or `null` when history is too short. */
  windowDays: number | null
  /** ISO timestamp of the window start, or `null` when unavailable. */
  windowStart: string | null
  latestCapturedAt: string | null
  /** Span between the first and last snapshot, in days. */
  historyDays: number
  byId: Map<string, PeerGrowthPoint>
}

/**
 * Computes one common growth window for every peer.
 *
 * The window is the last `min(28, history)` days of snapshots, so a peer table
 * never compares a 7-day rate with a 28-day rate. A peer without a baseline
 * sample inside the window gets **no** growth entry — the UI says "collecting
 * history" rather than inventing a rate (P0 §2.5, §5.8).
 */
export function computePeerGrowth(
  snapshots: readonly BenchmarkSnapshot[]
): PeerGrowthAnalysis {
  const ordered = [...snapshots]
    .filter((snapshot) => !Number.isNaN(Date.parse(snapshot.capturedAt)))
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))

  if (ordered.length === 0) {
    return {
      windowDays: null,
      windowStart: null,
      latestCapturedAt: null,
      historyDays: 0,
      byId: new Map(),
    }
  }

  const latest = ordered[ordered.length - 1]
  const latestMs = Date.parse(latest.capturedAt)
  const history = spanDays(ordered)

  if (ordered.length < 2 || history < BENCHMARK_MIN_GROWTH_DAYS) {
    return {
      windowDays: null,
      windowStart: null,
      latestCapturedAt: latest.capturedAt,
      historyDays: history,
      byId: new Map(),
    }
  }

  const windowDays = Math.min(BENCHMARK_GROWTH_WINDOW_DAYS, history)
  const windowStartMs = latestMs - windowDays * MS_PER_DAY

  const byId = new Map<string, PeerGrowthPoint>()
  for (const peer of dedupeBenchmarkPeers(latest.peers)) {
    if (peer.installs <= 0) continue

    let baseline: number | null = null
    for (let index = ordered.length - 2; index >= 0; index--) {
      const snapshot = ordered[index]
      if (Date.parse(snapshot.capturedAt) > windowStartMs) continue
      const candidate = snapshot.peers.find((row) => row.id === peer.id)
      if (candidate && candidate.installs > 0) {
        baseline = candidate.installs
        break
      }
    }

    if (baseline === null) continue
    byId.set(peer.id, {
      id: peer.id,
      baselineInstalls: baseline,
      latestInstalls: peer.installs,
      growth: (peer.installs - baseline) / baseline,
    })
  }

  return {
    windowDays,
    windowStart: new Date(windowStartMs).toISOString(),
    latestCapturedAt: latest.capturedAt,
    historyDays: history,
    byId,
  }
}

function spanDays(snapshots: readonly BenchmarkSnapshot[]): number {
  if (snapshots.length < 2) return 0
  const first = Date.parse(snapshots[0].capturedAt)
  const last = Date.parse(snapshots[snapshots.length - 1].capturedAt)
  return Math.max(0, (last - first) / MS_PER_DAY)
}

function withTarget(
  peers: readonly BenchmarkPeer[],
  targetId: string,
  fallback?: BenchmarkPeer
): BenchmarkPeer[] {
  const deduped = dedupeBenchmarkPeers(peers)
  if (!fallback || deduped.some((peer) => peer.id === targetId)) return deduped
  return [...deduped, fallback]
}

/* ---------------------------------------------------------------------------
   Percentiles
   --------------------------------------------------------------------------- */

export type BenchmarkMeasureKey = 'installs' | 'growth' | 'rating' | 'githubStars'
export type BenchmarkPercentileStatus = 'ready' | 'collecting' | 'unavailable'

export interface BenchmarkPercentile {
  key: BenchmarkMeasureKey
  label: string
  /** Target value; `null` when the target has no value for this measure. */
  value: number | null
  /** 0–100 percentile, or `null` when it cannot be computed honestly. */
  percentile: number | null
  /** Number of comparable peers used, including the target. */
  sampleSize: number
  /** Category population reported at capture, when available. */
  population: number | null
  snapshotAt: string | null
  /** Growth window in days; `null` for the point-in-time measures. */
  windowDays: number | null
  status: BenchmarkPercentileStatus
  reason?: string
}

export interface BenchmarkPercentileSet {
  snapshotAt: string | null
  population: number | null
  windowDays: number | null
  snapshotCount: number
  /** True when a growth window exists (2+ snapshots, 7+ days apart). */
  historyReady: boolean
  items: BenchmarkPercentile[]
}

interface PercentileInput {
  key: BenchmarkMeasureKey
  label: string
  value: number | null
  values: readonly number[]
  windowDays?: number | null
}

function buildPercentile(input: PercentileInput): BenchmarkPercentile {
  const sampleSize = input.values.length
  const percentile =
    input.value === null ? null : percentileRank(input.value, input.values)

  const reason =
    input.value === null
      ? 'Your extension has no value for this measure yet.'
      : percentile === null
        ? 'No comparable peer has a value for this measure yet.'
        : undefined

  return {
    key: input.key,
    label: input.label,
    value: input.value,
    percentile,
    sampleSize,
    population: null,
    snapshotAt: null,
    windowDays: input.windowDays ?? null,
    status:
      percentile !== null
        ? 'ready'
        : input.key === 'growth' && input.windowDays === null
          ? 'collecting'
          : 'unavailable',
    ...(reason ? { reason } : {}),
  }
}

/**
 * Percentiles for installs, growth, rating and GitHub stars against the
 * category peers (P0 §5.8). Every item carries `sampleSize` and `population`
 * so no percentile is ever shown without its evidence.
 */
export function computeBenchmarkPercentiles(
  snapshots: readonly BenchmarkSnapshot[],
  targetId: string,
  targetFallback?: BenchmarkPeer
): BenchmarkPercentileSet {
  const ordered = [...snapshots].sort(
    (a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt)
  )
  const latest = ordered.length > 0 ? ordered[ordered.length - 1] : null
  const growth = computePeerGrowth(ordered)

  if (!latest) {
    const items = (
      [
        ['installs', 'Installs'],
        ['growth', 'Growth'],
        ['rating', 'Rating'],
        ['githubStars', 'GitHub stars'],
      ] as const
    ).map(([key, label]) =>
      buildPercentile({
        key,
        label,
        value: null,
        values: [],
        windowDays: null,
      })
    )
    return {
      snapshotAt: null,
      population: null,
      windowDays: null,
      snapshotCount: 0,
      historyReady: false,
      items,
    }
  }

  const peers = withTarget(latest.peers, targetId, targetFallback)
  const target = peers.find((peer) => peer.id === targetId) ?? null

  const installValues = peers
    .map((peer) => peer.installs)
    .filter((value) => Number.isFinite(value))
  const ratingValues = peers
    .map((peer) => peer.averageRating)
    .filter((value): value is number => value !== null && value > 0)
  const starValues = peers
    .map((peer) => peer.githubStars)
    .filter((value): value is number => value !== null)
  const growthPoint = growth.byId.get(targetId)
  const growthValues = [...growth.byId.values()].map((point) => point.growth)

  const items = [
    buildPercentile({
      key: 'installs',
      label: 'Installs',
      value: target ? target.installs : null,
      values: installValues,
    }),
    {
      ...buildPercentile({
        key: 'growth',
        label: 'Growth',
        value: growthPoint ? growthPoint.growth : null,
        values: growthValues,
        windowDays: growth.windowDays,
      }),
      ...(growth.windowDays === null
        ? {
            status: 'collecting' as const,
            reason: `Growth needs two snapshots at least ${BENCHMARK_MIN_GROWTH_DAYS} days apart.`,
          }
        : {}),
    },
    buildPercentile({
      key: 'rating',
      label: 'Rating',
      value: target?.averageRating ?? null,
      values: ratingValues,
    }),
    buildPercentile({
      key: 'githubStars',
      label: 'GitHub stars',
      value: target?.githubStars ?? null,
      values: starValues,
    }),
  ].map((item) => ({
    ...item,
    population: latest.population ?? null,
    snapshotAt: latest.capturedAt,
    windowDays: item.key === 'growth' ? growth.windowDays : null,
  }))

  return {
    snapshotAt: latest.capturedAt,
    population: latest.population ?? null,
    windowDays: growth.windowDays,
    snapshotCount: ordered.length,
    historyReady: growth.windowDays !== null,
    items,
  }
}

/* ---------------------------------------------------------------------------
   Positioning matrix
   --------------------------------------------------------------------------- */

export type PositioningQuadrant =
  | 'emerging'
  | 'rising-stars'
  | 'market-leaders'
  | 'declining'
  | 'unknown'

export interface PositioningPoint {
  id: string
  displayName: string
  installs: number
  /** Fractional growth, or `null` when the peer has no baseline. */
  growth: number | null
  /** Growth in percent, or `null`. */
  growthPercent: number | null
  rating: number | null
  ratingCount: number
  /** `log10(max(1, installs))` — the x axis (P0 §5.8). */
  x: number
  /** Growth percent clamped to the display range; `0` when growth is unavailable. */
  y: number
  /** Bubble radius in px (8–28). */
  bubble: number
  isTarget: boolean
  /** True when the real growth sits outside the ±50 / +200 display range. */
  offScale: boolean
  quadrant: PositioningQuadrant
}

export type PositioningQuadrantCounts = Record<
  Exclude<PositioningQuadrant, 'unknown'>,
  number
>

export interface PositioningMatrixData {
  points: PositioningPoint[]
  targetId: string
  /** True when a growth window exists and at least one peer has growth. */
  growthReady: boolean
  windowDays: number | null
  snapshotAt: string | null
  peerCount: number
  medians: { x: number; y: number } | null
  quadrantCounts: PositioningQuadrantCounts
  offScaleCount: number
  /** Peers with no baseline inside the window, so they cannot be plotted. */
  excludedCount: number
  /** Padded x domain in log10 units. */
  xDomain: [number, number]
  /** Padded y domain in growth percent. */
  yDomain: [number, number]
}

function computeBubbleSizes(counts: readonly number[]): number[] {
  const roots = counts.map((count) => Math.sqrt(Math.max(0, count)))
  const maxRoot = Math.max(0, ...roots)
  return roots.map((root) =>
    maxRoot === 0
      ? POSITIONING_MIN_BUBBLE
      : POSITIONING_MIN_BUBBLE +
        (root / maxRoot) * (POSITIONING_MAX_BUBBLE - POSITIONING_MIN_BUBBLE)
  )
}

function domainPadded(
  values: readonly number[],
  minimumSpan: number
): [number, number] {
  if (values.length === 0) return [0, 1]
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (min === max) return [min - minimumSpan / 2, max + minimumSpan / 2]

  const padding = Math.max(minimumSpan / 2, (max - min) * 0.08)
  return [min - padding, max + padding]
}


/**
 * Builds the extension positioning matrix (P0 §5.8).
 *
 * X is a log10 install scale, Y is the common-window growth percent clamped to
 * `[-50, +200]`, and the bubble is `sqrt(ratingCount)` scaled to 8–28 px. The
 * target is sorted last so the chart can draw it on top with a ring.
 *
 * Peers without growth are excluded from the plotted points (they are still in
 * the peer table); drawing them at 0 % would invent a rate.
 */
export function computePositioningMatrix(
  snapshots: readonly BenchmarkSnapshot[],
  targetId: string,
  targetFallback?: BenchmarkPeer
): PositioningMatrixData {
  const ordered = [...snapshots].sort(
    (a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt)
  )
  const latest = ordered.length > 0 ? ordered[ordered.length - 1] : null
  const growth = computePeerGrowth(ordered)

  if (!latest) {
    return {
      points: [],
      targetId,
      growthReady: false,
      windowDays: null,
      snapshotAt: null,
      peerCount: 0,
      medians: null,
      quadrantCounts: {
        emerging: 0,
        'rising-stars': 0,
        'market-leaders': 0,
        declining: 0,
      },
      offScaleCount: 0,
      excludedCount: 0,
      xDomain: [0, 1],
      yDomain: [POSITIONING_GROWTH_MIN, POSITIONING_GROWTH_MAX],
    }
  }

  const peers = withTarget(latest.peers, targetId, targetFallback)
  const growthReady = growth.windowDays !== null && growth.byId.size > 0

  const plottable = peers
    .map((peer) => ({ peer, point: growth.byId.get(peer.id) ?? null }))
    .filter(
      (entry): entry is { peer: BenchmarkPeer; point: PeerGrowthPoint } =>
        entry.point !== null
    )

  // Without a growth window the chart cannot position peers on the y axis.
  // Return them anyway so the component can show an install ranking instead of
  // an empty box; `growthReady: false` tells it not to plot them.
  const pointSource: Array<{ peer: BenchmarkPeer; point: PeerGrowthPoint | null }> =
    growthReady ? plottable : peers.map((peer) => ({ peer, point: null }))

  const bubbleSizes = computeBubbleSizes(peers.map((peer) => peer.ratingCount))
  const bubbleById = new Map(
    peers.map((peer, index) => [peer.id, bubbleSizes[index]])
  )

  const medianX = plottable.length
    ? median(plottable.map(({ peer }) => Math.log10(Math.max(1, peer.installs))))
    : 0
  const medianY = plottable.length
    ? median(
        plottable.map(({ point }) =>
          clamp(
            point.growth * 100,
            POSITIONING_GROWTH_MIN,
            POSITIONING_GROWTH_MAX
          )
        )
      )
    : 0

  const quadrantCounts: PositioningQuadrantCounts = {
    emerging: 0,
    'rising-stars': 0,
    'market-leaders': 0,
    declining: 0,
  }
  let offScaleCount = 0

  const points: PositioningPoint[] = pointSource.map(({ peer, point }) => {
    const x = Math.log10(Math.max(1, peer.installs))
    const growthPercent = point ? point.growth * 100 : null
    const y =
      growthPercent === null
        ? 0
        : clamp(growthPercent, POSITIONING_GROWTH_MIN, POSITIONING_GROWTH_MAX)
    const offScale =
      growthPercent !== null &&
      (growthPercent < POSITIONING_GROWTH_MIN ||
        growthPercent > POSITIONING_GROWTH_MAX)
    if (offScale) offScaleCount++

    const quadrant: PositioningQuadrant = !growthReady
      ? 'unknown'
      : x >= medianX && y >= medianY
        ? 'rising-stars'
        : x >= medianX
          ? 'market-leaders'
          : y >= medianY
            ? 'emerging'
            : 'declining'
    if (quadrant !== 'unknown') quadrantCounts[quadrant]++

    return {
      id: peer.id,
      displayName: peer.displayName,
      installs: peer.installs,
      growth: point?.growth ?? null,
      growthPercent,
      rating: peer.averageRating,
      ratingCount: peer.ratingCount,
      x,
      y,
      bubble: bubbleById.get(peer.id) ?? POSITIONING_MIN_BUBBLE,
      isTarget: peer.id === targetId,
      offScale,
      quadrant,
    }
  })

  // The target is always drawn last (P0 §5.8).
  points.sort(
    (a, b) => Number(a.isTarget) - Number(b.isTarget) || b.installs - a.installs
  )

  return {
    points,
    targetId,
    growthReady,
    windowDays: growth.windowDays,
    snapshotAt: latest.capturedAt,
    peerCount: peers.length,
    medians: plottable.length > 0 ? { x: medianX, y: medianY } : null,
    quadrantCounts,
    offScaleCount,
    excludedCount: growthReady ? peers.length - plottable.length : 0,
    xDomain: domainPadded(
      peers.map((peer) => Math.log10(Math.max(1, peer.installs))),
      1
    ),
    yDomain: growthReady
      ? (domainPadded(
          points.map((point) => point.y),
          POSITIONING_GROWTH_MAX - POSITIONING_GROWTH_MIN
        ).map((value) =>
          clamp(value, POSITIONING_GROWTH_MIN, POSITIONING_GROWTH_MAX)
        ) as [number, number])
      : [POSITIONING_GROWTH_MIN, POSITIONING_GROWTH_MAX],
  }
}


/* ---------------------------------------------------------------------------
   Leaderboard timeline
   --------------------------------------------------------------------------- */

export interface LeaderboardEntry {
  id: string
  displayName: string
  rank: number
  installs: number
  isTarget: boolean
}

export interface LeaderboardSnapshotPoint {
  capturedAt: string
  entries: LeaderboardEntry[]
  /** Peers not drawn individually (grouped as "Other"). */
  otherCount: number
  totalPeers: number
}

export interface LeaderboardTableRow {
  id: string
  displayName: string
  latestRank: number
  previousRank: number | null
  /** `previousRank − latestRank`; positive means the peer climbed. */
  change: number | null
  installs: number
  isTarget: boolean
}

export interface LeaderboardTimelineData {
  /** Empty until the history gate passes. */
  snapshots: LeaderboardSnapshotPoint[]
  /** Ids drawn as lines (union over snapshots), target last. */
  trackedIds: string[]
  names: Record<string, string>
  table: LeaderboardTableRow[]
  historyReady: boolean
  snapshotCount: number
  spanDays: number
  maxRank: number
  otherCount: number
  targetId: string
}

function emptyLeaderboard(
  snapshotCount: number,
  days: number,
  targetId: string
): LeaderboardTimelineData {
  return {
    snapshots: [],
    trackedIds: [],
    names: {},
    table: [],
    historyReady: false,
    snapshotCount,
    spanDays: days,
    maxRank: 1,
    otherCount: 0,
    targetId,
  }
}

/**
 * Ranks peers by installs across the weekly snapshots (P0 §5.8).
 *
 * Only the top `topN` peers plus the target are drawn; the remainder is
 * disclosed as "Other". Ranks are suppressed entirely until two snapshots at
 * least 7 days apart exist, so a single snapshot never pretends to be a
 * leaderboard history.
 */
export function computeLeaderboardTimeline(
  snapshots: readonly BenchmarkSnapshot[],
  targetId: string,
  options: { topN?: number } = {}
): LeaderboardTimelineData {
  const ordered = [...snapshots]
    .filter((snapshot) => !Number.isNaN(Date.parse(snapshot.capturedAt)))
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
  const days = spanDays(ordered)

  if (ordered.length < 2 || days < BENCHMARK_MIN_LEADERBOARD_DAYS) {
    return emptyLeaderboard(ordered.length, days, targetId)
  }

  const topN = Math.max(1, Math.trunc(options.topN ?? BENCHMARK_LEADERBOARD_TOP))
  const names: Record<string, string> = {}
  const union = new Map<string, LeaderboardEntry>()

  const points: LeaderboardSnapshotPoint[] = ordered.map((snapshot) => {
    const ranked = dedupeBenchmarkPeers(snapshot.peers)
      .sort((a, b) => b.installs - a.installs || a.id.localeCompare(b.id))
      .map(
        (peer, index): LeaderboardEntry => ({
          id: peer.id,
          displayName: peer.displayName,
          rank: index + 1,
          installs: peer.installs,
          isTarget: peer.id === targetId,
        })
      )

    const selected = ranked.slice(0, topN)
    if (!selected.some((entry) => entry.isTarget)) {
      const target = ranked.find((entry) => entry.id === targetId)
      if (target) selected.push(target)
    }

    for (const entry of selected) {
      names[entry.id] = entry.displayName
      union.set(entry.id, entry)
    }

    return {
      capturedAt: snapshot.capturedAt,
      entries: selected,
      otherCount: Math.max(0, ranked.length - selected.length),
      totalPeers: ranked.length,
    }
  })

  const latestPoint = points[points.length - 1]
  const previousPoint = points[points.length - 2]

  const table: LeaderboardTableRow[] = latestPoint.entries
    .map((entry) => {
      const previous = previousPoint.entries.find(
        (candidate) => candidate.id === entry.id
      )
      return {
        id: entry.id,
        displayName: entry.displayName,
        latestRank: entry.rank,
        previousRank: previous ? previous.rank : null,
        change: previous ? previous.rank - entry.rank : null,
        installs: entry.installs,
        isTarget: entry.isTarget,
      }
    })
    .sort((a, b) => a.latestRank - b.latestRank)

  const trackedIds = [...union.keys()].sort((a, b) => {
    if (a === targetId) return 1
    if (b === targetId) return -1
    return (union.get(a)?.rank ?? 0) - (union.get(b)?.rank ?? 0) ||
      a.localeCompare(b)
  })

  return {
    snapshots: points,
    trackedIds,
    names,
    table,
    historyReady: true,
    snapshotCount: ordered.length,
    spanDays: days,
    maxRank: Math.max(1, ...latestPoint.entries.map((entry) => entry.rank)),
    otherCount: latestPoint.otherCount,
    targetId,
  }
}


/* ---------------------------------------------------------------------------
   Peer table + quality
   --------------------------------------------------------------------------- */

export interface BenchmarkPeerRow extends BenchmarkPeer {
  /** Fractional growth inside the common window, or `null`. */
  growth: number | null
  isTarget: boolean
}

/** Latest peer rows with the common-window growth attached. */
export function buildBenchmarkPeerRows(
  snapshots: readonly BenchmarkSnapshot[],
  targetId: string,
  targetFallback?: BenchmarkPeer
): BenchmarkPeerRow[] {
  const ordered = [...snapshots].sort(
    (a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt)
  )
  const latest = ordered.length > 0 ? ordered[ordered.length - 1] : null
  if (!latest) return []

  const growth = computePeerGrowth(ordered)
  return withTarget(latest.peers, targetId, targetFallback)
    .map((peer) => ({
      ...peer,
      growth: growth.byId.get(peer.id)?.growth ?? null,
      isTarget: peer.id === targetId,
    }))
    .sort((a, b) => b.installs - a.installs || a.id.localeCompare(b.id))
}

export type BenchmarkQualityStatus =
  | 'collecting'
  | 'single'
  | 'partial'
  | 'ready'

export interface BenchmarkQuality {
  status: BenchmarkQualityStatus
  snapshotCount: number
  spanDays: number
  peerCount: number
  population: number | null
  lowCoverage: boolean
  label: string
  description: string
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}

function snapshotDate(capturedAt: string): string {
  return capturedAt.slice(0, 10)
}

/**
 * Human-readable snapshot quality: how many weeks exist, whether the growth
 * window is full, and how many peers back the percentiles.
 *
 * The workspace shows this next to every percentile, so "collecting history" is
 * a fact from the data, not a hard-coded placeholder.
 */
export function describeBenchmarkQuality(
  snapshots: readonly BenchmarkSnapshot[],
  indexEntry?: BenchmarkIndexEntry | null
): BenchmarkQuality {
  const ordered = [...snapshots]
    .filter((snapshot) => !Number.isNaN(Date.parse(snapshot.capturedAt)))
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt))
  const latest = ordered.length > 0 ? ordered[ordered.length - 1] : null
  const days = spanDays(ordered)
  const peerCount = latest?.peers.length ?? indexEntry?.peerCount ?? 0
  const population = latest?.population ?? indexEntry?.population ?? null
  const lowCoverage = Boolean(indexEntry?.lowCoverage) || peerCount < 3

  const peersText =
    population !== null
      ? `${formatCount(peerCount)} peers shown out of ${formatCount(population)} in the category`
      : `${formatCount(peerCount)} peers shown`

  if (ordered.length === 0) {
    return {
      status: 'collecting',
      snapshotCount: 0,
      spanDays: 0,
      peerCount,
      population,
      lowCoverage,
      label: 'Benchmark data is being collected',
      description: `The weekly collector has not stored a snapshot for this category yet. ${peersText}.`,
    }
  }

  if (ordered.length === 1) {
    return {
      status: 'single',
      snapshotCount: 1,
      spanDays: 0,
      peerCount,
      population,
      lowCoverage,
      label: '1 snapshot — history is being collected',
      description: `Captured ${snapshotDate(latest!.capturedAt)} · ${peersText}. Growth percentiles need two snapshots at least ${BENCHMARK_MIN_GROWTH_DAYS} days apart.`,
    }
  }

  if (days < BENCHMARK_GROWTH_WINDOW_DAYS) {
    return {
      status: 'partial',
      snapshotCount: ordered.length,
      spanDays: days,
      peerCount,
      population,
      lowCoverage,
      label: `History collecting — ${Math.floor(days)} of ${BENCHMARK_GROWTH_WINDOW_DAYS} days`,
      description: `${ordered.length} snapshots since ${snapshotDate(ordered[0].capturedAt)} · ${peersText}. Percentiles use a ${Math.floor(days)}-day window until ${BENCHMARK_GROWTH_WINDOW_DAYS} days of history exist.`,
    }
  }

  return {
    status: 'ready',
    snapshotCount: ordered.length,
    spanDays: days,
    peerCount,
    population,
    lowCoverage,
    label: `${ordered.length} weekly snapshots · ${BENCHMARK_GROWTH_WINDOW_DAYS}-day window`,
    description: `${peersText}. Latest capture ${snapshotDate(latest!.capturedAt)}.`,
  }
}

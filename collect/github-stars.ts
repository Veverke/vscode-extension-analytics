import type { BenchmarkPeer } from '../src/types/schema.js'

/**
 * Lightweight GitHub stars/forks lookup for benchmark peers (P7-06).
 *
 * This is deliberately *not* `github-stats.ts`: the contribution scan makes
 * several paginated requests per repository, which is far too expensive for up
 * to 25 peers per category per week. One `GET /repos/{owner}/{repo}` per peer is
 * enough for the GitHub percentile, and a failure stores `githubStars: null`
 * instead of dropping the peer or failing the snapshot (P0 §7.2).
 */

export interface RepoStars {
  stars: number
  forks: number
}

export type RepoStarsLookup = (repo: string) => Promise<RepoStars | null>

/** Cap on GitHub requests per category per week (P0 §7.2). */
export const PEER_STAR_REQUEST_LIMIT = 25

function buildHeaders(githubToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  }
  if (githubToken) {
    headers['Authorization'] = `Bearer ${githubToken}`
  }
  return headers
}

/**
 * Reads stars/forks for one repository. Any failure — network, rate limit,
 * 404 — is a `null` result: the snapshot must not fail because a peer's
 * repository is private or unreachable.
 */
export async function fetchRepoStars(
  repo: string,
  githubToken: string
): Promise<RepoStars | null> {
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: buildHeaders(githubToken),
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) return null

    const data = (await response.json()) as {
      stargazers_count?: unknown
      forks_count?: unknown
    }
    if (
      typeof data.stargazers_count !== 'number' ||
      !Number.isFinite(data.stargazers_count)
    ) {
      return null
    }

    return {
      stars: Math.max(0, data.stargazers_count),
      forks:
        typeof data.forks_count === 'number' && Number.isFinite(data.forks_count)
          ? Math.max(0, data.forks_count)
          : 0,
    }
  } catch {
    // Deliberate failure isolation: a peer without stars is still a peer.
    return null
  }
}

export interface AttachPeerStarsOptions {
  githubToken?: string
  /** Maximum repositories looked up; defaults to 25. */
  maxRequests?: number
  lookup?: RepoStarsLookup
  logger?: (message: string) => void
}

export interface PeerStarsResult {
  peers: BenchmarkPeer[]
  /** Repositories actually requested (after the cap). */
  requested: number
  /** Requests that returned no stars. */
  failed: number
}

/**
 * Enriches peers that expose a GitHub repository with stars/forks.
 *
 * Runs the (capped) lookups in parallel and uses `allSettled`, so one failing
 * repository cannot reject the snapshot. Peers without a repository keep
 * `githubStars: null`.
 */
export async function attachPeerStars(
  peers: readonly BenchmarkPeer[],
  options: AttachPeerStarsOptions = {}
): Promise<PeerStarsResult> {
  const githubToken = options.githubToken ?? ''
  const maxRequests = Math.max(
    1,
    Math.trunc(options.maxRequests ?? PEER_STAR_REQUEST_LIMIT)
  )
  const lookup =
    options.lookup ??
    ((repo: string) => fetchRepoStars(repo, githubToken))
  const logger = options.logger ?? (() => undefined)

  const next = peers.map((peer) => ({ ...peer }))
  const candidates = next
    .map((peer, index) => ({ peer, index }))
    .filter(({ peer }) => Boolean(peer.githubRepo))
    .slice(0, maxRequests)

  const settled = await Promise.allSettled(
    candidates.map(async ({ peer, index }) => {
      const result = await lookup(peer.githubRepo as string)
      return { index, result }
    })
  )

  let failed = 0
  settled.forEach((outcome, candidateIndex) => {
    const candidate = candidates[candidateIndex]
    if (outcome.status === 'rejected' || !outcome.value.result) {
      failed++
      logger(
        `[benchmarks] No GitHub stars for ${candidate.peer.id} (${candidate.peer.githubRepo}).`
      )
      next[candidate.index] = { ...next[candidate.index], githubStars: null }
      return
    }
    next[candidate.index] = {
      ...next[candidate.index],
      githubStars: outcome.value.result.stars,
    }
  })

  return { peers: next, requested: candidates.length, failed }
}

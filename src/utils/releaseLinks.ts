/**
 * GitHub link helpers shared by the release table (`ReleaseImpactPanel`) and the
 * per-release drill-down.
 *
 * The registry stores `githubRepo` either as a bare `owner/repo` or as a full
 * clone URL, and Marketplace versions never carry the `v` tag prefix GitHub
 * uses. Both normalizations live here so the two call sites can never disagree
 * about the URL they build.
 */

/** Minimal release shape needed to link two consecutive versions. */
export interface DatedVersion {
  version: string
  /** ISO 8601 publish timestamp. */
  publishedAt: string
}

/**
 * Normalize a registry `githubRepo` value (a bare "owner/repo" or a full
 * "https://github.com/owner/repo.git" URL) into a clean base GitHub URL.
 */
export function toBaseRepoUrl(githubRepo: string): string {
  const trimmed = githubRepo.trim().replace(/\/+$/, '').replace(/\.git$/, '')
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  return `https://github.com/${trimmed.replace(/^\/+/, '')}`
}

/** GitHub tags use a "v" prefix ("v1.6.0") — ensure exactly one, whatever the data has. */
export function toGithubTag(version: string): string {
  return `v${version.trim().replace(/^v/i, '')}`
}

/**
 * GitHub compare link for a release: `compare/prev...next` when a previous
 * version exists, otherwise the release tag page.
 */
export function buildGithubCompareUrl(
  githubRepo: string,
  prevVersion: string | undefined,
  version: string
): string {
  const base = toBaseRepoUrl(githubRepo)
  if (prevVersion) {
    return `${base}/compare/${toGithubTag(prevVersion)}...${toGithubTag(version)}`
  }
  return `${base}/releases/tag/${toGithubTag(version)}`
}

/**
 * Version → previous version map, ordered by publish date ascending.
 *
 * The oldest release maps to `undefined` so its link falls back to the tag
 * page. Entries with an unparsable date keep their input order at the end
 * instead of being treated as epoch releases.
 */
export function previousVersionMap(
  releases: readonly DatedVersion[]
): Map<string, string | undefined> {
  const byDate = [...releases].sort((a, b) => {
    const left = Date.parse(a.publishedAt)
    const right = Date.parse(b.publishedAt)
    if (!Number.isFinite(left) && !Number.isFinite(right)) return 0
    if (!Number.isFinite(left)) return 1
    if (!Number.isFinite(right)) return -1
    return left - right
  })

  const map = new Map<string, string | undefined>()
  byDate.forEach((release, index) => {
    map.set(release.version, byDate[index - 1]?.version)
  })
  return map
}

import type { GitHubContributionBreakdown } from '../../types/schema'

interface Props {
  breakdown: GitHubContributionBreakdown
  /** Repository full name (`owner/name`); links are omitted when it is unknown. */
  githubRepo?: string
}

interface BreakdownItem {
  key: string
  count: number
  label: string
  /** Path appended to the repository URL. */
  path: string
  color: string
}

/**
 * Commits / issues / PRs / reviews with links to the matching GitHub lists.
 *
 * Extracted from `StatsCards` in P6 so the GitHub workspace can show the same
 * breakdown without copying the markup. When the registry has no
 * `githubRepo`, the counts render as plain text instead of links to
 * `github.com/undefined`.
 */
export default function ContributionBreakdown({ breakdown, githubRepo }: Props) {
  const base = githubRepo ? `https://github.com/${githubRepo}` : null

  const items: BreakdownItem[] = [
    {
      key: 'commits',
      count: breakdown.commits,
      label: 'commits',
      path: '/graphs/contributors',
      color: '#86efac',
    },
    { key: 'issues', count: breakdown.issues, label: 'issues', path: '/issues', color: '#a7f3d0' },
    { key: 'prs', count: breakdown.prs, label: 'PRs', path: '/pulls', color: '#6ee7b7' },
    {
      key: 'reviews',
      count: breakdown.reviews,
      label: 'reviews',
      path: '/pulls',
      color: '#34d399',
    },
  ]

  return (
    <div className="contributions-breakdown">
      {items.map((item) => {
        const content = (
          <>
            <span className="contributions-breakdown__dot" style={{ background: item.color }} />
            {item.count} {item.label}
          </>
        )

        return base ? (
          <a
            key={item.key}
            href={`${base}${item.path}`}
            target="_blank"
            rel="noreferrer"
            className="contributions-breakdown__item"
          >
            {content}
          </a>
        ) : (
          <span key={item.key} className="contributions-breakdown__item">
            {content}
          </span>
        )
      })}
    </div>
  )
}

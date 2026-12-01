import MeasureTooltip from '../annotations/MeasureTooltip'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  /** Repository full name (`owner/name`) when the registry has one. */
  githubRepo?: string
  stars: number
  forks: number
  /** Cumulative non-owner contributions. */
  contributions: number
  /** `null` when the snapshot has no contributor count (older data, or GitHub `202`). */
  contributors: number | null
  /** Latest Marketplace installs, used for the stars-per-install ratio. */
  installs: number
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const RATIO = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/**
 * Repository health summary (P6-05, L2).
 *
 * Deliberately context instead of a score: stars per fork, stars per thousand
 * installs, and how many people committed. Every item states when its input is
 * missing rather than printing `0`, so an older snapshot is not mistaken for a
 * repository nobody touched.
 */
export default function GithubRepoHealthCard({
  githubRepo,
  stars,
  forks,
  contributions,
  contributors,
  installs,
}: Props) {
  const starsPerFork = forks > 0 ? `${RATIO.format(stars / forks)} : 1` : null
  const starsPerThousandInstalls =
    installs > 0 ? `${RATIO.format((stars / installs) * 1000)} per 1,000` : null

  return (
    <ul
      className="github-repo-health"
      aria-label="Repository health"
      data-tooltip={measureTitle('githubRepoHealth')}
    >
      <li className="github-repo-health__item">
        <span className="github-repo-health__label">Repository</span>
        <span className="github-repo-health__value">
          {githubRepo ? (
            <a href={`https://github.com/${githubRepo}`} target="_blank" rel="noreferrer">
              {githubRepo}
            </a>
          ) : (
            'No repository linked'
          )}
        </span>
      </li>

      <li className="github-repo-health__item">
        <span className="github-repo-health__label">Stars / forks</span>
        <span className="github-repo-health__value">
          {starsPerFork ?? 'n/a (no forks yet)'}
        </span>
      </li>

      <li className="github-repo-health__item">
        <span className="github-repo-health__label">
          <MeasureTooltip measure="githubStarsPerInstall">Stars / 1,000 installs</MeasureTooltip>
        </span>
        <span className="github-repo-health__value">
          {starsPerThousandInstalls ?? 'n/a (no installs yet)'}
        </span>
      </li>

      <li className="github-repo-health__item">
        <span className="github-repo-health__label">
          <MeasureTooltip measure="githubContributors">Contributors</MeasureTooltip>
        </span>
        <span className="github-repo-health__value">
          {contributors === null ? 'Not reported yet' : NUMBER.format(contributors)}
        </span>
      </li>

      <li className="github-repo-health__item">
        <span className="github-repo-health__label">Contributions (non-owner)</span>
        <span className="github-repo-health__value">{NUMBER.format(contributions)}</span>
      </li>
    </ul>
  )
}

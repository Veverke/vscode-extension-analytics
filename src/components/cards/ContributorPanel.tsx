import type { GitHubContributor } from '../../types/schema'
import { buildContributorStats, UNKNOWN_COUNTRY } from '../../metrics/contributors'
import { countryFlag } from '../../metrics/country'
import { measureTitle } from '../../metrics/measureDocs'
import { formatTableDate } from '../../utils/chartTables'

interface Props {
  /** Non-owner contributors from `contributors.json` (busiest first). */
  contributors: readonly GitHubContributor[]
  /** Repository full name, used as a link fallback when a profile has no `htmlUrl`. */
  githubRepo?: string
  /** Snapshot capture time (ISO 8601), shown in the caption. */
  generatedAt?: string | null
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** `3 contributions · 1 person · 42%`, singular-aware. */
function describeCountry(contributions: number, people: number, sharePct: number): string {
  const contributionLabel = contributions === 1 ? 'contribution' : 'contributions'
  const personLabel = people === 1 ? 'person' : 'people'
  return `${NUMBER.format(contributions)} ${contributionLabel} · ${NUMBER.format(people)} ${personLabel} · ${Math.round(sharePct)}%`
}

/**
 * Contributions distributed per person (P6, GitHub workspace).
 *
 * One row per non-owner account with its commits, issues, PRs, reviews and
 * total, the country inferred from the profile's self-reported location, and a
 * share bar; below the table, the same totals rolled up per country.
 *
 * The numbers are the collector's all-time counts, so the panel never claims a
 * time window it cannot measure. A contributor whose profile names no
 * recognised country is listed under "Unknown" instead of being dropped —
 * missing geography must not look like missing activity.
 */
export default function ContributorPanel({
  contributors,
  githubRepo,
  generatedAt,
}: Props) {
  const stats = buildContributorStats(contributors)

  if (stats.rows.length === 0) {
    return (
      <p role="status">
        No outside contributions recorded yet — the collector will add a row for each
        contributor on its next run.
      </p>
    )
  }

  const collected = generatedAt ? formatTableDate(generatedAt) : null

  return (
    <div
      className="contributor-panel"
      data-tooltip={measureTitle('githubContributorDistribution')}
    >
      <dl className="contributor-panel__summary" aria-label="Contributor summary">
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">Contributors</dt>
          <dd className="contributor-panel__summary-value">
            {NUMBER.format(stats.contributors)}
          </dd>
        </div>
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">Contributions</dt>
          <dd className="contributor-panel__summary-value">
            {NUMBER.format(stats.contributions)}
          </dd>
        </div>
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">Countries</dt>
          <dd className="contributor-panel__summary-value">
            {NUMBER.format(stats.countries)}
          </dd>
        </div>
      </dl>

      <table className="contributor-panel__table">
        <caption>
          Contribution distribution per contributor, all time
          {collected ? `, collected ${collected}` : ''}. The repository owner is excluded;
          shares refer to the listed contributions only.
        </caption>
        <thead>
          <tr>
            <th scope="col">Contributor</th>
            <th scope="col">Country</th>
            <th scope="col" className="contributor-panel__num">
              Commits
            </th>
            <th scope="col" className="contributor-panel__num">
              Issues
            </th>
            <th scope="col" className="contributor-panel__num">
              PRs
            </th>
            <th scope="col" className="contributor-panel__num">
              Reviews
            </th>
            <th scope="col" className="contributor-panel__num">
              Contributions
            </th>
          </tr>
        </thead>
        <tbody>
          {stats.rows.map((row) => (
            <tr key={row.login}>
              <th scope="row">
                <span className="contributor-panel__person">
                  {row.avatarUrl ? (
                    <img
                      className="contributor-panel__avatar"
                      src={row.avatarUrl}
                      alt=""
                      width={28}
                      height={28}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="contributor-panel__avatar" aria-hidden="true">
                      {row.login.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="contributor-panel__identity">
                    <a
                      href={row.htmlUrl ?? `https://github.com/${row.login}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {row.login}
                    </a>
                    {row.name && (
                      <span className="contributor-panel__name">{row.name}</span>
                    )}
                    {row.isBot && (
                      <span className="contributor-panel__badge">bot</span>
                    )}
                  </span>
                </span>
              </th>
              <td
                className="contributor-panel__country"
                title={row.location ?? 'No location on the GitHub profile'}
              >
                {row.countryCode ? (
                  <>
                    <span aria-hidden="true">{countryFlag(row.countryCode)} </span>
                    {row.country}
                  </>
                ) : (
                  UNKNOWN_COUNTRY
                )}
              </td>
              <td className="contributor-panel__num">{NUMBER.format(row.commits)}</td>
              <td className="contributor-panel__num">{NUMBER.format(row.issues)}</td>
              <td className="contributor-panel__num">{NUMBER.format(row.prs)}</td>
              <td className="contributor-panel__num">{NUMBER.format(row.reviews)}</td>
              <td className="contributor-panel__num">
                <span className="contributor-panel__total">
                  <span className="contributor-panel__bar" aria-hidden="true">
                    <span style={{ width: `${row.sharePct}%` }} />
                  </span>
                  <span className="contributor-panel__count">
                    {NUMBER.format(row.contributions)}
                  </span>
                  <span className="contributor-panel__share">
                    {Math.round(row.sharePct)}%
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="contributor-panel__by-country">
        <h3 className="contributor-panel__subtitle">By country</h3>
        <ul
          className="contributor-panel__country-list"
          aria-label="Contributions by country"
        >
          {stats.byCountry.map((rollup) => (
            <li
              key={rollup.countryCode ?? UNKNOWN_COUNTRY}
              className="contributor-panel__country-item"
            >
              <span className="contributor-panel__country-name">
                {rollup.countryCode && (
                  <span aria-hidden="true">{countryFlag(rollup.countryCode)} </span>
                )}
                {rollup.country}
              </span>
              <span className="contributor-panel__country-value">
                {describeCountry(
                  rollup.contributions,
                  rollup.contributors,
                  rollup.sharePct
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="contributor-panel__note">
        Country is inferred from the free-text location on each contributor&apos;s public
        GitHub profile, so it is a best effort, never a fact; accounts with no recognisable
        location are counted under &ldquo;{UNKNOWN_COUNTRY}&rdquo;.
        {githubRepo ? ` Counts describe ${githubRepo}, all time.` : ''}
      </p>
    </div>
  )
}

import { UNKNOWN_COUNTRY, type DistributionStats, type KindRollup } from '../../metrics/contributors'
import { countryFlag } from '../../metrics/country'
import { measureTitle, type MeasureKey } from '../../metrics/measureDocs'
import { formatTableDate } from '../../utils/chartTables'

/** Singular and plural forms of the unit a distribution's total is counted in. */
export interface DistributionUnit {
  one: string
  many: string
}

interface Props {
  /** One distribution's derived view model. */
  stats: DistributionStats
  /** Documented measure behind this panel; drives the tooltip. */
  measure: MeasureKey
  /** Summary tile label for `stats.total`, e.g. `Contributions`. */
  totalLabel: string
  /** Unit used when the total appears in a sentence. */
  totalUnit: DistributionUnit
  /** Header of the person column, e.g. `Contributor`. */
  personHeader: string
  /** Accessible name of the per-type list. */
  typeListLabel: string
  /** Accessible name of the per-country list. */
  countryListLabel: string
  /** Caption tail: what the table distributes, before the collection date. */
  caption: string
  /** Shown instead of the table when nobody is listed. */
  emptyMessage: string
  /** Snapshot capture time (ISO 8601), shown in the caption. */
  generatedAt?: string | null
  /** Extra sentence appended to the shared country disclaimer. */
  note?: string
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** `3 contributions` / `1 contribution`. */
function countLabel(count: number, unit: DistributionUnit): string {
  return `${NUMBER.format(count)} ${count === 1 ? unit.one : unit.many}`
}

/** `1 person` / `2 people`. */
function peopleLabel(people: number): string {
  return `${NUMBER.format(people)} ${people === 1 ? 'person' : 'people'}`
}

/** `18 commits · 3 people · 45%`. */
function describeKind(rollup: KindRollup): string {
  const unit: DistributionUnit = { one: rollup.unit, many: `${rollup.unit}s` }
  return `${countLabel(rollup.count, unit)} · ${peopleLabel(rollup.people)} · ${Math.round(
    rollup.sharePct
  )}%`
}

/**
 * One distribution: per person, per type, and per country.
 *
 * Both GitHub distributions — active contributions and passive support — render
 * through this component, so the two panels cannot drift apart in structure,
 * wording, or arithmetic: they only differ in the kinds they distribute and in
 * the sentences that describe them. Neither ever shares a denominator with the
 * other: `stats` already belongs to one distribution only.
 *
 * An account whose profile names no recognised country is listed under
 * "Unknown" instead of being dropped — missing geography must not look like
 * missing activity.
 */
export default function DistributionPanel({
  stats,
  measure,
  totalLabel,
  totalUnit,
  personHeader,
  typeListLabel,
  countryListLabel,
  caption,
  emptyMessage,
  generatedAt,
  note,
}: Props) {
  if (stats.rows.length === 0) {
    return <p role="status">{emptyMessage}</p>
  }

  const collected = generatedAt ? formatTableDate(generatedAt) : null

  return (
    <div className="contributor-panel" data-tooltip={measureTitle(measure)}>
      <dl className="contributor-panel__summary" aria-label="Distribution summary">
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">People</dt>
          <dd className="contributor-panel__summary-value">
            {NUMBER.format(stats.people)}
          </dd>
        </div>
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">{totalLabel}</dt>
          <dd className="contributor-panel__summary-value">{NUMBER.format(stats.total)}</dd>
        </div>
        <div className="contributor-panel__summary-item">
          <dt className="contributor-panel__summary-label">Countries</dt>
          <dd className="contributor-panel__summary-value">
            {NUMBER.format(stats.countries)}
          </dd>
        </div>
      </dl>

      <div className="contributor-panel__scroll">
        <table className="contributor-panel__table">
          <caption>
            {caption}
            {collected ? `, collected ${collected}` : ''}. The repository owner is
            excluded, and shares refer to this panel&apos;s own total only.
          </caption>
          <thead>
            <tr>
              <th scope="col">{personHeader}</th>
              <th scope="col">Country</th>
              {stats.kinds.map(({ kind, label }) => (
                <th key={kind} scope="col" className="contributor-panel__num">
                  {label}
                </th>
              ))}
              <th scope="col" className="contributor-panel__num">
                Total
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
                {stats.kinds.map(({ kind }) => (
                  <td key={kind} className="contributor-panel__num">
                    {NUMBER.format(row[kind])}
                  </td>
                ))}
                <td className="contributor-panel__num">
                  <span className="contributor-panel__total">
                    <span className="contributor-panel__bar" aria-hidden="true">
                      <span style={{ width: `${row.sharePct}%` }} />
                    </span>
                    <span className="contributor-panel__count">
                      {NUMBER.format(row.total)}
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
      </div>
      <div className="contributor-panel__rollups">
        <section className="contributor-panel__rollup-group">
          <h3 className="contributor-panel__subtitle">By type</h3>
          <ul className="contributor-panel__rollup-list" aria-label={typeListLabel}>
            {stats.byType.map((rollup) => (
              <li key={rollup.kind} className="contributor-panel__rollup-item">
                <span className="contributor-panel__rollup-name">{rollup.label}</span>
                <span className="contributor-panel__rollup-value">
                  {describeKind(rollup)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="contributor-panel__rollup-group">
          <h3 className="contributor-panel__subtitle">By country</h3>
          <ul className="contributor-panel__rollup-list" aria-label={countryListLabel}>
            {stats.byCountry.map((rollup) => (
              <li
                key={rollup.countryCode ?? UNKNOWN_COUNTRY}
                className="contributor-panel__rollup-item"
              >
                <span className="contributor-panel__rollup-name">
                  {rollup.countryCode && (
                    <span aria-hidden="true">{countryFlag(rollup.countryCode)} </span>
                  )}
                  {rollup.country}
                </span>
                <span className="contributor-panel__rollup-value">
                  {`${countLabel(rollup.total, totalUnit)} · ${peopleLabel(
                    rollup.people
                  )} · ${Math.round(rollup.sharePct)}%`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="contributor-panel__note">
        Country is inferred from the free-text location on each public GitHub profile, so
        it is a best effort, never a fact; accounts with no recognisable location are
        counted under &ldquo;{UNKNOWN_COUNTRY}&rdquo;.
        {note}
      </p>
    </div>
  )
}

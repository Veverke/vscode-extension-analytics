import { useState } from 'react'
import EmptyState from '../ui/EmptyState'
import {
  RELEASE_DRILLDOWN,
  type ReleaseDrilldown as ReleaseDrilldownData,
} from '../../metrics/releaseDrilldown'
import { formatReleaseDate } from '../charts/ReleaseImpactChart'
import { measureTitle } from '../../metrics/measureDocs'

/**
 * Per-release drill-down (P4-05, L3).
 *
 * Answers "what happened right after this release shipped?" for one version:
 * the first 7/14/30 days of installs, the events published around it, and the
 * GitHub compare link built with the same helper the version table uses.
 *
 * Horizons the collected data does not cover are reported as "not enough
 * follow-up data" instead of being extrapolated.
 */

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

function formatGain(value: number): string {
  return `${value >= 0 ? '+' : ''}${NUMBER_FORMAT.format(value)}`
}

interface Props {
  drilldowns: ReleaseDrilldownData[]
}

export default function ReleaseDrilldown({ drilldowns }: Props) {
  const [selectedVersion, setSelectedVersion] = useState(
    drilldowns[0]?.version ?? ''
  )

  if (drilldowns.length === 0) {
    return (
      <EmptyState
        icon="🗂️"
        title="No release drill-down available yet"
        description="Releases appear here once the collector has recorded at least one published version."
      />
    )
  }

  const drilldown =
    drilldowns.find((candidate) => candidate.version === selectedVersion) ??
    drilldowns[0]

  return (
    <div className="release-drilldown">
      <div className="release-drilldown__controls">
        <label className="release-drilldown__label" htmlFor="release-drilldown-version">
          Release
        </label>
        <select
          id="release-drilldown-version"
          className="release-drilldown__select"
          value={drilldown.version}
          onChange={(event) => setSelectedVersion(event.target.value)}
        >
          {drilldowns.map((candidate) => (
            <option key={candidate.version} value={candidate.version}>
              {candidate.version} · {formatReleaseDate(candidate.publishedAt)}
            </option>
          ))}
        </select>
      </div>

      <div
        className="release-drilldown__body"
        role="group"
        aria-label={`Drill-down for ${drilldown.version}`}
      >
        <dl className="release-drilldown__facts">
          <div className="release-drilldown__fact">
            <dt>Released</dt>
            <dd>{formatReleaseDate(drilldown.publishedAt)}</dd>
          </div>
          <div className="release-drilldown__fact">
            <dt data-tooltip={measureTitle('releaseTimeline')}>Newest until</dt>
            <dd>{formatReleaseDate(drilldown.windowEndAt)}</dd>
          </div>
          <div className="release-drilldown__fact">
            <dt data-tooltip={measureTitle('releaseInstallsGained')}>Installs gained in window</dt>
            <dd>{formatGain(drilldown.installsGained)}</dd>
          </div>
          <div className="release-drilldown__fact">
            <dt data-tooltip={measureTitle('releaseInstallsPerDay')}>Installs / day</dt>
            <dd>{drilldown.installsPerDay.toFixed(1)}</dd>
          </div>
          <div className="release-drilldown__fact">
            <dt data-tooltip={measureTitle('releaseBaseline')}>Baseline installs</dt>
            <dd>
              {drilldown.baseline === null
                ? 'Not available'
                : NUMBER_FORMAT.format(drilldown.baseline)}
            </dd>
          </div>
        </dl>

        <section className="release-drilldown__section">
          <h3 className="release-drilldown__heading" data-tooltip={measureTitle('releaseDrilldownHorizon')}>
            Installs in the first {RELEASE_DRILLDOWN.horizons.join('/')} days
          </h3>
          <ul
            className="release-drilldown__horizons"
            aria-label={`Installs gained after ${drilldown.version}`}
          >
            {drilldown.horizonGains.map((gain) => (
              <li
                key={gain.days}
                className="release-drilldown__horizon"
                data-available={gain.installsGained !== null}
              >
                <span className="release-drilldown__horizon-days">{gain.days} days</span>
                <span className="release-drilldown__horizon-value">
                  {gain.installsGained === null
                    ? 'Not enough follow-up data'
                    : `${formatGain(gain.installsGained)} installs`}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="release-drilldown__section">
          <h3 className="release-drilldown__heading">
            Nearby events (± {RELEASE_DRILLDOWN.eventWindowDays} days)
          </h3>
          {drilldown.nearbyEvents.length === 0 ? (
            <p className="release-drilldown__empty">
              No events were recorded around this release.
            </p>
          ) : (
            <ul className="release-drilldown__events" aria-label="Nearby events">
              {drilldown.nearbyEvents.map((event) => (
                <li key={`${event.ts}-${event.label}`} className="release-drilldown__event">
                  <span className="release-drilldown__event-day">
                    {event.daysFromRelease === 0
                      ? 'same day'
                      : `${event.daysFromRelease > 0 ? '+' : ''}${event.daysFromRelease} d`}
                  </span>
                  {event.url ? (
                    <a href={event.url} target="_blank" rel="noreferrer">
                      {event.label}
                    </a>
                  ) : (
                    <span>{event.label}</span>
                  )}
                  <span className="release-drilldown__event-type">{event.type}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {drilldown.githubUrl && (
          <a
            className="release-drilldown__link"
            href={drilldown.githubUrl}
            target="_blank"
            rel="noreferrer"
          >
            View diff on GitHub
          </a>
        )}
      </div>
    </div>
  )
}

import { Link } from 'react-router-dom'
import EmptyState from '../ui/EmptyState'
import {
  SPIKE_THRESHOLDS,
  topInstallSpikes,
  type InstallSpike,
  type InstallSpikeAnalysis,
} from '../../metrics/spikes'
import { measureTitle } from '../../metrics/measureDocs'

interface Props {
  analysis: InstallSpikeAnalysis
  /** How many spikes to show (default 5). */
  limit?: number
  /** Link to the full investigation view in the Insights workspace. */
  insightsHref?: string
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatSpikeDay(date: string): string {
  const ms = Date.parse(`${date}T00:00:00.000Z`)
  if (!Number.isFinite(ms)) return date
  return DAY_FORMAT.format(ms)
}

function formatInstalls(value: number): string {
  return NUMBER_FORMAT.format(value)
}

function SpikeSignals({ spike }: { spike: InstallSpike }) {
  if (spike.nearbyReleases.length === 0 && spike.nearbyEvents.length === 0) {
    return null
  }

  return (
    <ul className="install-spikes__tags" aria-label={`Signals near ${spike.date}`}>
      {spike.nearbyReleases.map((release) => (
        <li key={`release-${release.version}`} className="install-spikes__tag">
          Release {release.version}
        </li>
      ))}
      {spike.nearbyEvents.map((event) => (
        <li key={`event-${event.ts}-${event.label}`} className="install-spikes__tag">
          {event.label}
        </li>
      ))}
    </ul>
  )
}

/**
 * Top install spikes with their evidence.
 *
 * Two distinct empty states: "not enough history" (fewer than 30 days, so the
 * detector never ran) and "no statistical spikes" (the detector ran and found
 * nothing). Conflating them would make a young extension look healthy.
 */
export default function InstallSpikesCard({ analysis, limit = 5, insightsHref }: Props) {
  if (analysis.insufficientHistory) {
    return (
      <EmptyState
        icon="⏳"
        title="Not enough history for spike detection"
        description={`Spikes need at least ${SPIKE_THRESHOLDS.minHistoryDays} days of daily install history. Keep collecting and check back.`}
      />
    )
  }

  const spikes = topInstallSpikes(analysis.spikes, limit)

  if (spikes.length === 0) {
    return (
      <EmptyState
        icon="✅"
        title="No statistical spikes in this range"
        description={`No day reached a z-score of ${SPIKE_THRESHOLDS.zScore} and twice the trailing ${SPIKE_THRESHOLDS.windowDays}-day average.`}
      />
    )
  }

  return (
    <div className="install-spikes">
      <p className="install-spikes__summary">
        Showing the top {spikes.length} of {analysis.spikes.length} spike
        {analysis.spikes.length === 1 ? '' : 's'} across {analysis.analyzedDays} analyzed days.
      </p>
      <ul className="install-spikes__list" aria-label="Install spikes">
        {spikes.map((spike) => (
          <li key={spike.date} className="install-spikes__item">
            <div className="install-spikes__header">
              <span className="install-spikes__date">{formatSpikeDay(spike.date)}</span>
              <span className="install-spikes__value">
                +{formatInstalls(spike.installs)} installs
              </span>
            </div>
            <p className="install-spikes__meta" data-tooltip={measureTitle('installSpike')}>
              z-score {spike.zScore.toFixed(1)} · baseline {formatInstalls(spike.baseline)}
              /day
              {spike.starDelta !== null &&
                ` · ${spike.starDelta >= 0 ? '+' : ''}${formatInstalls(spike.starDelta)} stars`}
            </p>
            <SpikeSignals spike={spike} />
          </li>
        ))}
      </ul>
      {insightsHref && (
        <Link className="install-spikes__link" to={insightsHref}>
          Investigate in Insights
        </Link>
      )}
    </div>
  )
}

import type { SpikeInvestigationResult } from '../../metrics/spikeInvestigation';
import { SPIKE_INVESTIGATION_THRESHOLDS } from '../../metrics/spikeInvestigation';
import { measureTitle } from '../../metrics/measureDocs';
import EmptyState from '../ui/EmptyState';
import { formatSpikeDay } from './InstallSpikesCard';

interface Props {
  result: SpikeInvestigationResult;
  className?: string;
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

const CONFIDENCE_LABELS = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
} as const;

/**
 * Install spike investigations: each statistically unusual day, expanded into
 * the signals that could explain it.
 *
 * Every card lists **all** searched signals — including the ones that found
 * nothing — and the wording is always "possible contributor", never "caused by".
 */
export default function SpikeInvestigationCard({ result, className }: Props) {
  if (result.insufficientHistory) {
    return (
      <EmptyState
        icon="⏳"
        title="Not enough history for spike investigation"
        description={`Spikes need at least 30 days of daily install history before they can be investigated. The collected series covers ${Math.round(result.historyDays)} days.`}
      />
    );
  }

  if (result.investigations.length === 0) {
    return (
      <EmptyState
        icon="✅"
        title="No statistical spikes in this range"
        description={`No day cleared the spike gates across ${result.analyzedDays} analyzed days, so there is nothing to investigate.`}
      />
    );
  }

  return (
    <div className={['spike-investigation', className].filter(Boolean).join(' ')}>
      <p className="spike-investigation__summary">
        Investigating the top {result.investigations.length} of {result.analyzedSpikes} spike
        {result.analyzedSpikes === 1 ? '' : 's'} across {result.analyzedDays} analyzed days. Possible
        contributors are searched within {result.windowDays} days before each spike.
      </p>

      <ul className="spike-investigation__list" aria-label="Spike investigations">
        {result.investigations.map((investigation) => {
          const spike = investigation.spike;
          return (
            <li key={spike.date} className="spike-investigation__entry">
              <details
                className="spike-investigation__item"
                data-confidence={investigation.confidence}
              >
                <summary className="spike-investigation__header">
                  <span className="spike-investigation__date">{formatSpikeDay(spike.date)}</span>
                  <span className="spike-investigation__gain">
                    +{NUMBER.format(spike.installs)} installs
                  </span>
                  <span className="spike-investigation__z" data-tooltip={measureTitle('installSpike')}>
                    z-score {spike.zScore.toFixed(1)}
                  </span>
                  <span
                    className={`spike-investigation__confidence spike-investigation__confidence--${investigation.confidence}`}
                  >
                    {CONFIDENCE_LABELS[investigation.confidence]}
                  </span>
                </summary>

                <div className="spike-investigation__body">
                  <p className="spike-investigation__verdict">{investigation.verdict}</p>

                  {investigation.causes.length > 0 && (
                    <ul
                      className="spike-investigation__causes"
                      aria-label={`Possible contributors for ${spike.date}`}
                    >
                      {investigation.causes.map((cause) => (
                        <li
                          key={`${cause.kind}-${cause.label}`}
                          className={`spike-investigation__cause spike-investigation__cause--${cause.kind}`}
                        >
                          <span className="spike-investigation__cause-tag">Possible contributor</span>
                          <span className="spike-investigation__cause-label">{cause.label}</span>
                          <span className="spike-investigation__cause-detail">{cause.detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <h3 className="spike-investigation__searches-title">Signals searched</h3>
                  <ul
                    className="spike-investigation__searches"
                    aria-label={`Signals searched for ${spike.date}`}
                  >
                    {investigation.searches.map((search) => (
                      <li
                        key={search.kind}
                        className={`spike-investigation__search spike-investigation__search--${search.found > 0 ? 'found' : 'none'}`}
                      >
                        <span className="spike-investigation__search-label">{search.label}</span>
                        <span className="spike-investigation__search-detail">{search.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </li>
          );
        })}
      </ul>

      <p className="spike-investigation__method">
        A nearby release, event or star burst is a signal in time, not proof:
        {` the investigation stops at ${SPIKE_INVESTIGATION_THRESHOLDS.windowDays} days and never claims a cause.`}
      </p>
    </div>
  );
}

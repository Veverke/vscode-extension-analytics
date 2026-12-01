import type { AccelerationWaterfall, WaterfallContributor } from '../../metrics/waterfall';
import { WATERFALL_THRESHOLDS } from '../../metrics/waterfall';
import { measureTitle } from '../../metrics/measureDocs';
import EmptyState from '../ui/EmptyState';

interface Props {
  waterfall: AccelerationWaterfall;
  className?: string;
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

const KIND_LABELS: Readonly<Record<WaterfallContributor['kind'], string>> = {
  measured: 'measured',
  estimate: 'estimate',
  residual: 'residual',
};

function signed(value: number): string {
  const rounded = Math.round(value);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${NUMBER.format(Math.abs(rounded))}`;
}

/**
 * Waterfall of the change in install growth: previous 30-day gain → current
 * 30-day gain, split into measured channels, attribution estimates and the
 * residual that makes the bars add up.
 *
 * The reconciliation is printed, not implied: every bar is labelled with its
 * value, the residual always appears (even at zero), and when it dominates the
 * delta the chart says "Unexplained variance" with the share instead of
 * attributing the change to a channel.
 */
export default function AccelerationWaterfallChart({ waterfall, className }: Props) {
  if (!waterfall.available) {
    return (
      <EmptyState
        icon="🧮"
        title="Not enough history for the waterfall"
        description={
          waterfall.reason ??
          `Comparing two ${WATERFALL_THRESHOLDS.windowDays}-day windows needs ${WATERFALL_THRESHOLDS.minHistoryDays} days of history.`
        }
      />
    );
  }

  const maxAbs = waterfall.contributors.reduce(
    (max, contributor) => Math.max(max, Math.abs(contributor.value)),
    0
  );

  return (
    <div
      className={['waterfall', className].filter(Boolean).join(' ')}
      data-unexplained={waterfall.unexplainedVariance ? 'true' : 'false'}
    >
      <div className="waterfall__summary">
        <p className="waterfall__change">
          <span className="waterfall__change-label">Installs gained</span>
          <span className="waterfall__change-value">
            {NUMBER.format(waterfall.start)} → {NUMBER.format(waterfall.end)}
          </span>
          <span className="waterfall__change-delta">
            {signed(waterfall.delta)} in the last {waterfall.windowDays} days vs the {waterfall.windowDays} before
          </span>
        </p>
      </div>

      {waterfall.unexplainedVariance && (
        <p className="waterfall__variance" role="note">
          <strong>Unexplained variance:</strong> the residual is{' '}
          {Math.round(waterfall.residualShare * 100)}% of the change, above the{' '}
          {Math.round(WATERFALL_THRESHOLDS.residualShareThreshold * 100)}% threshold — the measured
          channels and the estimates do not explain this change.
        </p>
      )}

      <ul className="waterfall__rows" aria-label="Waterfall contributors">
        {waterfall.contributors.map((contributor) => {
          const width = maxAbs > 0 ? (Math.abs(contributor.value) / maxAbs) * 100 : 0;
          return (
            <li
              key={contributor.key}
              className={`waterfall__row waterfall__row--${contributor.kind}`}
              data-contributor={contributor.key}
              data-kind={contributor.kind}
              data-tooltip={contributor.description}
            >
              <span className="waterfall__label">
                {contributor.label}
                <span className="waterfall__kind">{KIND_LABELS[contributor.kind]}</span>
              </span>
              <span className="waterfall__track" aria-hidden="true">
                <span
                  className={`waterfall__bar waterfall__bar--${contributor.value < 0 ? 'negative' : 'positive'} waterfall__bar--${contributor.kind}`}
                  style={{ width: `${width}%` }}
                />
              </span>
              <span className="waterfall__value">{signed(contributor.value)}</span>
            </li>
          );
        })}
      </ul>

      <p className="waterfall__reconcile" data-tooltip={measureTitle('accelerationWaterfall')}>
        {waterfall.reconciles
          ? 'Contributors + residual reconcile to the change.'
          : 'Contributors and residual do not reconcile to the change.'}{' '}
        Unexplained share: {Math.round(waterfall.residualShare * 100)}%.
      </p>

      {waterfall.missingEstimates.length > 0 && (
        <p className="waterfall__missing">
          Not estimated: {waterfall.missingEstimates.join(', ')} — the matching signal is missing from
          the collected data, so the bar stays at zero instead of being invented.
        </p>
      )}
    </div>
  );
}

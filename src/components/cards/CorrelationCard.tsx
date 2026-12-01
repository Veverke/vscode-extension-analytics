import {
  approximatePValue,
  CORRELATION_THRESHOLDS,
  type CorrelationResult,
  type CorrelationStrength,
  type LagCorrelationResult,
} from '../../metrics/correlation'
import { measureTitle } from '../../metrics/measureDocs'

/**
 * Correlation card (P6-04, L2/L3).
 *
 * Shows the coefficient, its strength label, the sample size it is based on,
 * the lag sweep, and the one sentence that keeps the whole workspace honest.
 * When a coefficient cannot be computed the card explains why instead of
 * showing `0` — an undefined correlation is not a weak one.
 */

/** The caveat that must accompany every correlation in the product. */
export const CORRELATION_CAVEAT =
  'Correlation ≠ causation: two signals moving together does not show that one caused the other. Releases, Marketplace ranking and outside traffic move both numbers.'

const STRENGTH_LABELS: Record<CorrelationStrength, string> = {
  strong: 'Strong relationship',
  moderate: 'Moderate relationship',
  weak: 'Weak relationship',
  negligible: 'No meaningful relationship',
  unknown: 'Not enough evidence',
}

/** `0.0004` → `p < 0.001`; larger values keep three decimals. */
export function formatPValue(p: number): string {
  return p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`
}

function bucketLabel(count: number): string {
  return `${count} weekly bucket${count === 1 ? '' : 's'}`
}

interface Props {
  correlation: CorrelationResult
  lag: LagCorrelationResult
}

export default function CorrelationCard({ correlation, lag }: Props) {
  // The p-value approximation is only shown once the sample is big enough.
  const pValue =
    correlation.r === null ? null : approximatePValue(correlation.r, correlation.n)

  return (
    <div className="correlation-card" data-tooltip={measureTitle('githubCorrelation')}>
      <div className="correlation-card__headline">
        <span className="correlation-card__value">
          {correlation.r === null ? 'r = n/a' : `r = ${correlation.r.toFixed(2)}`}
        </span>
        <span
          className="correlation-card__strength"
          data-strength={correlation.strength}
        >
          {STRENGTH_LABELS[correlation.strength]}
        </span>
      </div>

      <p className="correlation-card__sample">
        Sample: {bucketLabel(correlation.n)} with both star and install data.
      </p>

      {correlation.r === null && (
        <p className="correlation-card__reason" role="status">
          {correlation.reason}
        </p>
      )}

      {pValue !== null && (
        <p className="correlation-card__pvalue">
          Approximate two-tailed {formatPValue(pValue)} — a rough guide computed with the Fisher
          transform, shown only with at least {CORRELATION_THRESHOLDS.minPValueBuckets} buckets.
        </p>
      )}

      <p className="correlation-card__caveat">{CORRELATION_CAVEAT}</p>

      <h4 className="correlation-card__lag-title">Star-lead lag</h4>
      {lag.available && lag.best ? (
        <>
          <table className="correlation-card__lag" aria-label="Correlation by star-lead lag">
            <thead>
              <tr>
                <th scope="col">Star lead</th>
                <th scope="col">r</th>
                <th scope="col">n</th>
              </tr>
            </thead>
            <tbody>
              {lag.points.map((point) => (
                <tr key={point.lagWeeks} data-best={point === lag.best ? 'true' : 'false'}>
                  <th scope="row">
                    {point.lagWeeks === 0 ? 'Same week' : `${point.lagWeeks}w`}
                  </th>
                  <td>{point.r === null ? 'n/a' : point.r.toFixed(2)}</td>
                  <td>{point.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="correlation-card__lag-note">
            Strongest at a {lag.best.lagWeeks}-week lead (|r| = {Math.abs(lag.best.r ?? 0).toFixed(2)}),
            out of {lag.maxLagWeeks + 1} lags explored — a hypothesis, not a finding.
          </p>
        </>
      ) : (
        <p className="correlation-card__lag-note" role="status">
          {lag.reason ??
            `Lag analysis needs at least ${CORRELATION_THRESHOLDS.minLagBuckets} paired weekly buckets.`}
        </p>
      )}
    </div>
  )
}

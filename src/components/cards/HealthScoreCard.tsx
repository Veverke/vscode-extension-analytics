import type { HealthScore } from '../../types/analytics';
import {
  HEALTH_CONFIDENCE_LABELS,
  HEALTH_GRADE_LABELS,
} from '../../metrics/healthScore';
import ScoreRing from '../ui/ScoreRing';
import { measureTitle } from '../../metrics/measureDocs';
import MeasureTooltip from '../annotations/MeasureTooltip';

interface Props {
  health: HealthScore;
  /** ISO timestamp of the reference ("latest collected") point. */
  asOf?: string;
  /** Optional tooltip: the formula and its reference time. */
  tooltip?: string;
}

const COMPONENT_TITLES: Record<string, string> = {
  velocity: measureTitle('velocity'),
  acceleration: measureTitle('acceleration'),
  rating: measureTitle('averageRating'),
  releases: measureTitle('releaseInterval'),
  community: measureTitle('githubStars'),
  freshness: measureTitle('dataFreshness'),
};

function formatAsOf(asOf: string | undefined): string | null {
  if (!asOf) return null;
  const ms = Date.parse(asOf);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Health score card: 0–100 ring, grade, one-line reason, confidence, and the
 * weighted component breakdown.
 *
 * The breakdown is not decoration — it is how the number stays explainable, so
 * every component shows its normalized score and the weight applied to it.
 */
export default function HealthScoreCard({ health, asOf, tooltip }: Props) {
  const reference = formatAsOf(asOf);

  return (
    <section
      className="health-card"
      aria-label="Health score"
      data-tooltip={tooltip ?? health.explanation}
    >
      <header className="health-card__header">
        <div className="health-card__title-row">
          <h3 className="health-card__title">Health score</h3>
          <MeasureTooltip measure="healthScore" />
        </div>
        <span
          className={`health-card__confidence health-card__confidence--${health.confidence}`}
          data-confidence={health.confidence}
        >
          {HEALTH_CONFIDENCE_LABELS[health.confidence]}
        </span>
      </header>

      <div className="health-card__main">
        <ScoreRing
          score={health.score}
          label="Health score"
          gradeLabel={HEALTH_GRADE_LABELS[health.grade]}
          tooltip={health.explanation}
        />
        <div className="health-card__summary">
          <p className="health-card__grade">{HEALTH_GRADE_LABELS[health.grade]}</p>
          <p className="health-card__explanation">{health.explanation}</p>
          {health.insufficientData && (
            <p className="health-card__preliminary" role="status">
              Preliminary — more history needed
            </p>
          )}
          {reference && (
            <p className="health-card__reference">
              Reference: latest collected point {reference}
            </p>
          )}
        </div>
      </div>

      <ul className="health-card__components" aria-label="Health score components">
        {health.components.map((component) => {
          const percent = Math.round(component.score * 100);
          return (
            <li
              key={component.key}
              className="health-card__component"
              data-component={component.key}
            >
              <span className="health-card__component-label" data-tooltip={COMPONENT_TITLES[component.key]}>{component.label}</span>
              <span
                className="health-card__component-bar"
                role="progressbar"
                aria-label={`${component.label} score`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span
                  className="health-card__component-fill"
                  style={{ width: `${percent}%` }}
                />
              </span>
              <span className="health-card__component-value">
                {percent}%
                <span className="health-card__component-weight">
                  {' '}
                  × {Math.round(component.weight * 100)}%
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

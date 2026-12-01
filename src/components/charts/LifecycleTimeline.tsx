import MeasureTooltip from '../annotations/MeasureTooltip';
import {
  LIFECYCLE_STAGE_LABELS,
  LIFECYCLE_STAGE_ORDER,
  LIFECYCLE_THRESHOLDS,
  type LifecycleClassification,
  type LifecycleConfidence,
} from '../../metrics/lifecycle';

interface Props {
  lifecycle: LifecycleClassification;
  className?: string;
}

/** Display labels for the confidence levels. */
const CONFIDENCE_LABELS: Readonly<Record<LifecycleConfidence, string>> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

/**
 * Horizontal stage timeline: Discovery → Growth → Expansion → Maturity → Decline,
 * with a marker on the current stage.
 *
 * The stage is text, not colour alone, and every classification ships its
 * evidence bullets underneath — a stage a reader cannot verify is not an
 * insight. `unknown` renders the same evidence with no marker, because "not
 * classifiable" is a legitimate, explainable result.
 */
export default function LifecycleTimeline({ lifecycle, className }: Props) {
  const hasStage = lifecycle.stageIndex >= 0;

  return (
    <div className={['lifecycle-timeline', className].filter(Boolean).join(' ')}>
      <ol className="lifecycle-timeline__stages" aria-label="Lifecycle stages">
        {LIFECYCLE_STAGE_ORDER.map((stage, index) => {
          const active = hasStage && lifecycle.stageIndex === index;
          const passed = hasStage && lifecycle.stageIndex > index;
          return (
            <li
              key={stage}
              className="lifecycle-timeline__stage"
              data-stage={stage}
              data-active={active ? 'true' : 'false'}
              data-passed={passed ? 'true' : 'false'}
              aria-current={active ? 'step' : undefined}
            >
              <span className="lifecycle-timeline__marker" aria-hidden="true" />
              <span className="lifecycle-timeline__stage-label">
                {LIFECYCLE_STAGE_LABELS[stage]}
              </span>
              {active && <span className="lifecycle-timeline__current">Current stage</span>}
            </li>
          );
        })}
      </ol>

      <div className="lifecycle-timeline__summary">
        <p className="lifecycle-timeline__stage-name">
          {lifecycle.label}
          <span
            className={`lifecycle-timeline__confidence lifecycle-timeline__confidence--${lifecycle.confidence}`}
            data-confidence={lifecycle.confidence}
          >
            {CONFIDENCE_LABELS[lifecycle.confidence]}
          </span>
        </p>
        <p className="lifecycle-timeline__explanation">{lifecycle.explanation}</p>
      </div>

      <div className="lifecycle-timeline__evidence">
        <h3 className="lifecycle-timeline__evidence-title">
          Evidence <MeasureTooltip measure="lifecycleStage" />
        </h3>
        <ul className="lifecycle-timeline__evidence-list" aria-label="Lifecycle evidence">
          {lifecycle.evidence.map((line) => (
            <li key={line} className="lifecycle-timeline__evidence-item">
              {line}
            </li>
          ))}
        </ul>
      </div>

      {lifecycle.insufficientHistory && (
        <p className="lifecycle-timeline__hint">
          At least {LIFECYCLE_THRESHOLDS.minHistoryDays} days of history are required; the collected
          series covers {Math.round(lifecycle.historyDays)}.
        </p>
      )}

      <p className="lifecycle-timeline__action">
        <strong>Suggested next step:</strong> {lifecycle.recommendedAction}
      </p>
    </div>
  );
}

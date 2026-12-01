import type { HealthGrade } from '../../types/analytics';
import { HEALTH_GRADE_LABELS } from '../../metrics/healthScore';

interface Props {
  /** 0–100 health score. */
  score: number;
  grade: HealthGrade;
  /** Tooltip text — pass the health explanation. */
  tooltip?: string;
}

/**
 * Compact health badge for the portfolio table. Uses the same 0–100 score as
 * `ScoreRing`/`HealthScoreCard`, only smaller, so the table and the Overview can
 * never disagree about what "health 72" means.
 */
export default function HealthBadge({ score, grade, tooltip }: Props) {
  const value = Math.round(Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0)));
  const gradeLabel = HEALTH_GRADE_LABELS[grade];

  return (
    <span
      className={`health-badge health-badge--${grade}`}
      aria-label={`health ${value} ${gradeLabel.toLowerCase()}`}
      data-tooltip={tooltip ?? gradeLabel}
    >
      <span className="health-badge__score">{value}</span>
      <span className="health-badge__grade">{gradeLabel}</span>
    </span>
  );
}

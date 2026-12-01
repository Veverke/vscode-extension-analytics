interface Props {
  /** 0–100 score; values outside the range are clamped. */
  score: number;
  /** Accessible name prefix, e.g. `Health score`. */
  label?: string;
  /** Grade/band text rendered under the number. */
  gradeLabel?: string;
  /** `sm` for table cells, `md` for workspace cards. */
  size?: 'sm' | 'md';
  /** Tooltip text — typically the score explanation. */
  tooltip?: string;
}

const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Visual tone thresholds; deliberately aligned with the health band table. */
const TONE_THRESHOLDS = { positive: 65, warning: 45 };

/** CSS modifier for a 0–100 score: positive / warning / negative. */
export function scoreTone(score: number): 'positive' | 'warning' | 'negative' {
  const value = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  if (value >= TONE_THRESHOLDS.positive) return 'positive';
  if (value >= TONE_THRESHOLDS.warning) return 'warning';
  return 'negative';
}

/**
 * Circular 0–100 score gauge.
 *
 * The number is the accessible value (`role="img"` + `aria-label`), so screen
 * readers get "Health score 72 out of 100" instead of a decorative SVG.
 */
export default function ScoreRing({
  score,
  label = 'Score',
  gradeLabel,
  size = 'md',
  tooltip,
}: Props) {
  const value = Math.round(Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0)));
  const offset = CIRCUMFERENCE * (1 - value / 100);

  return (
    <div
      className={`score-ring score-ring--${size} score-ring--${scoreTone(value)}`}
      role="img"
      aria-label={`${label} ${value} out of 100`}
      data-tooltip={tooltip}
    >
      <svg className="score-ring__svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <circle className="score-ring__track" cx="32" cy="32" r={RADIUS} />
        <circle
          className="score-ring__progress"
          cx="32"
          cy="32"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="score-ring__value">{value}</span>
      {gradeLabel && <span className="score-ring__grade">{gradeLabel}</span>}
    </div>
  );
}

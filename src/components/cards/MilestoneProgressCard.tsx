import type { Milestone } from '../../types/analytics';
import MeasureTooltip from '../annotations/MeasureTooltip';

interface Props {
  milestones: readonly Milestone[];
  /** Latest Marketplace install count. */
  currentInstalls: number;
  className?: string;
}

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

/**
 * Progress toward the next install milestone (e.g. `8,420 / 10,000`).
 *
 * Shows how many milestones are already crossed so the card stays useful after
 * every target is reached instead of collapsing into an empty state.
 */
export default function MilestoneProgressCard({ milestones, currentInstalls, className }: Props) {
  if (milestones.length === 0) {
    return null;
  }

  const next = milestones.find((milestone) => !milestone.reached) ?? null;
  const reachedCount = milestones.filter((milestone) => milestone.reached).length;
  const topTarget = milestones[milestones.length - 1].target;

  const progressPct = next ? Math.max(0, Math.min(100, next.progressPct)) : 100;
  const remaining = next ? Math.max(0, next.target - currentInstalls) : 0;

  return (
    <section
      className={['milestone-progress', className].filter(Boolean).join(' ')}
      aria-label="Milestone progress"
    >
      <header className="milestone-progress__header">
        <div className="milestone-progress__title-row">
          <h3 className="milestone-progress__title">Milestone progress</h3>
          <MeasureTooltip measure="milestoneProgress" />
        </div>
        <span className="milestone-progress__count">
          {reachedCount} of {milestones.length} reached
        </span>
      </header>

      {next ? (
        <>
          <p className="milestone-progress__value">
            {NUMBER_FORMAT.format(currentInstalls)} / {NUMBER_FORMAT.format(next.target)}
          </p>
          <div
            className="milestone-progress__bar"
            role="progressbar"
            aria-label={`Progress to ${NUMBER_FORMAT.format(next.target)} installs`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPct)}
          >
            <span
              className="milestone-progress__fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="milestone-progress__remaining">
            {NUMBER_FORMAT.format(remaining)} installs to go
          </p>
        </>
      ) : (
        <p className="milestone-progress__value milestone-progress__value--complete">
          Every tracked milestone reached — next target above {NUMBER_FORMAT.format(topTarget)}.
        </p>
      )}
    </section>
  );
}

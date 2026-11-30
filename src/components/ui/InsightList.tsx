import { Link } from 'react-router-dom';
import type { Insight } from '../../types/analytics';
import { INSIGHT_PRIORITY_LABELS } from '../../metrics/insights';
import EmptyState from './EmptyState';

interface Props {
  insights: readonly Insight[];
  /** Optional cap, e.g. 3 for the Overview's L1 summary. */
  limit?: number;
  className?: string;
}

/**
 * Ranked insight cards. Each card states the finding, the evidence behind it,
 * and — when a workspace can explain it further — a link to that workspace.
 *
 * Insights arrive pre-sorted by priority from `computeInsights`; this component
 * never re-orders or re-computes them.
 */
export default function InsightList({ insights, limit, className }: Props) {
  const visible =
    typeof limit === 'number' ? insights.slice(0, Math.max(0, limit)) : insights;

  if (visible.length === 0) {
    return (
      <EmptyState
        title="No insights yet"
        description="Insights appear once enough history has been collected to compare periods."
      />
    );
  }

  return (
    <ul className={['insight-list', className].filter(Boolean).join(' ')} aria-label="Insights">
      {visible.map((insight) => (
        <li
          key={insight.id}
          className={`insight-card insight-card--${insight.priority}`}
          data-priority={insight.priority}
          data-category={insight.category}
        >
          <div className="insight-card__header">
            <span className="insight-card__priority">
              {INSIGHT_PRIORITY_LABELS[insight.priority]}
            </span>
            <span className="insight-card__category">{insight.category}</span>
          </div>
          <p className="insight-card__title">{insight.title}</p>
          <p className="insight-card__description">{insight.description}</p>
          <p className="insight-card__evidence">{insight.evidence}</p>
          {insight.actionHref && (
            <Link className="insight-card__action" to={insight.actionHref}>
              {insight.actionLabel ?? 'Open workspace'}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

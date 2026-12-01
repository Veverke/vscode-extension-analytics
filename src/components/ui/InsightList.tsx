import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Insight, InsightCategory } from '../../types/analytics';
import {
  INSIGHT_CATEGORY_LABELS,
  INSIGHT_CATEGORY_ORDER,
  INSIGHT_PRIORITY_LABELS,
} from '../../metrics/insights';
import EmptyState from './EmptyState';

interface Props {
  insights: readonly Insight[];
  /** Optional cap, e.g. 3 for the Overview's L1 summary. */
  limit?: number;
  className?: string;
  /**
   * Renders category filter chips and filters the list client-side. Used by the
   * Insights workspace's full feed; the Overview's top-3 list leaves it off.
   */
  filterable?: boolean;
}

type CategoryFilter = InsightCategory | 'all';

/**
 * Ranked insight cards. Each card states the finding, the evidence behind it,
 * and — when a workspace can explain it further — a link to that workspace.
 *
 * Insights arrive pre-sorted by priority from `computeInsights`; this component
 * never re-orders or re-computes them. Filtering (opt-in) only hides cards; it
 * never changes their order or invents a category with no insight.
 */
export default function InsightList({ insights, limit, className, filterable }: Props) {
  const [active, setActive] = useState<CategoryFilter>('all');

  const capped =
    typeof limit === 'number' ? insights.slice(0, Math.max(0, limit)) : insights;
  const categories = INSIGHT_CATEGORY_ORDER.filter((category) =>
    capped.some((insight) => insight.category === category)
  );
  const visible =
    filterable && active !== 'all'
      ? capped.filter((insight) => insight.category === active)
      : capped;

  if (capped.length === 0) {
    return (
      <EmptyState
        title="No insights yet"
        description="Insights appear once enough history has been collected to compare periods."
      />
    );
  }

  return (
    <div className={['insight-feed', className].filter(Boolean).join(' ')}>
      {filterable && categories.length > 1 && (
        <div className="insight-filter" role="group" aria-label="Filter insights by category">
          <button
            type="button"
            className={`insight-filter__button ${active === 'all' ? 'insight-filter__button--active' : ''}`}
            aria-pressed={active === 'all'}
            onClick={() => setActive('all')}
          >
            All ({capped.length})
          </button>
          {categories.map((category) => {
            const count = capped.filter((insight) => insight.category === category).length;
            return (
              <button
                key={category}
                type="button"
                className={`insight-filter__button ${active === category ? 'insight-filter__button--active' : ''}`}
                aria-pressed={active === category}
                onClick={() => setActive(category)}
              >
                {INSIGHT_CATEGORY_LABELS[category]} ({count})
              </button>
            );
          })}
        </div>
      )}

      <ul className="insight-list" aria-label="Insights">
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
              <span className="insight-card__category">
                {INSIGHT_CATEGORY_LABELS[insight.category]}
              </span>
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
    </div>
  );
}


import { Link } from 'react-router-dom';
import type { PortfolioMover, PortfolioSummary } from '../../hooks/usePortfolioSummary';
import { formatGrowthPercent } from '../../hooks/usePortfolioSummary';
import { measureTitle } from '../../metrics/measureDocs';

interface Props {
  summary: PortfolioSummary;
}

interface MoverListProps {
  title: string;
  movers: readonly PortfolioMover[];
  emptyMessage: string;
  tone: 'positive' | 'negative';
}

function MoverList({ title, movers, emptyMessage, tone }: MoverListProps) {
  return (
    <div className={`top-movers__column top-movers__column--${tone}`}>
      <h3 className="top-movers__subtitle">{title}</h3>
      {movers.length === 0 ? (
        <p className="top-movers__empty">{emptyMessage}</p>
      ) : (
        <ul className="top-movers__list">
          {movers.map((mover) => (
            <li key={mover.id} className="top-movers__item">
              <Link
                className="top-movers__name"
                to={`/extension/${encodeURIComponent(mover.id)}/overview`}
              >
                {mover.displayName}
              </Link>
              <span className={`top-movers__delta top-movers__delta--${tone}`}>
                {formatGrowthPercent(mover.growth30d)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Two-column "Top movers" panel: up to three rising extensions and up to three
 * that need attention. Only the extensions that exist are rendered, so a
 * portfolio with one extension shows one item — never empty placeholder rows.
 */
export default function TopMovers({ summary }: Props) {
  if (summary.extensionCount === 0) return null;

  return (
    <section className="top-movers" aria-label="Top movers" data-tooltip={measureTitle('topMovers')}>
      <h2 className="top-movers__title">Top movers</h2>
      <div className="top-movers__grid">
        <MoverList
          title="Rising"
          movers={summary.rising}
          emptyMessage="No extension gained installs in the last 30 days."
          tone="positive"
        />
        <MoverList
          title="Needs attention"
          movers={summary.needsAttention}
          emptyMessage="Nothing is losing momentum right now."
          tone="negative"
        />
      </div>
    </section>
  );
}

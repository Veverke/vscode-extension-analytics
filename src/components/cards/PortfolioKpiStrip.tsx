import type { PortfolioSummary } from '../../hooks/usePortfolioSummary';
import KpiStrip from '../ui/KpiStrip';

interface Props {
  summary: PortfolioSummary;
}

/**
 * Portfolio KPI strip. Values come from `buildPortfolioSummary`, which derives
 * everything from the extensions currently displayed — with zero extensions the
 * strip renders nothing rather than implying data exists.
 */
export default function PortfolioKpiStrip({ summary }: Props) {
  if (summary.extensionCount === 0 || summary.kpis.length === 0) {
    return null;
  }

  return (
    <div className="portfolio-kpis">
      <KpiStrip kpis={summary.kpis} ariaLabel="Portfolio key metrics" />
    </div>
  );
}

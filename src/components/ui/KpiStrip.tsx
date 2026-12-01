import type { Kpi } from '../../types/analytics';
import MeasureTooltip from '../annotations/MeasureTooltip';
import EmptyState from './EmptyState';

interface Props {
  kpis: readonly Kpi[];
  ariaLabel?: string;
}

/**
 * Compact KPI strip. Values arrive pre-formatted through `Kpi` so this
 * component never computes or fetches; Phase 2 fills it with health metrics.
 */
export default function KpiStrip({ kpis, ariaLabel = 'Key metrics' }: Props) {
  if (kpis.length === 0) {
    return (
      <EmptyState
        title="No key metrics yet"
        description="Metrics appear once the first data points are collected."
      />
    );
  }

  return (
    <ul className="kpi-strip" aria-label={ariaLabel}>
      {kpis.map((kpi) => (
        <li
          key={kpi.id}
          className="kpi-card"
          data-kpi-id={kpi.id}
          data-tooltip={kpi.tooltip}
        >
          <span className="kpi-card__label">
            {kpi.measure ? (
              <MeasureTooltip measure={kpi.measure}>{kpi.label}</MeasureTooltip>
            ) : (
              kpi.label
            )}
          </span>
          <span className="kpi-card__value">{kpi.value}</span>
          {kpi.delta && (
            <span
              className={`kpi-card__delta kpi-card__delta--${kpi.deltaTone ?? 'neutral'}`}
            >
              {kpi.delta}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

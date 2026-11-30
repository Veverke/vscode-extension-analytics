import type { ReactNode } from 'react';
import MeasureTooltip from '../annotations/MeasureTooltip';
import type { MeasureKey } from '../../metrics/measureDocs';

interface Props {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Overrides the accessible name when the visible title is not unique. */
  ariaLabel?: string;
  /**
   * Documented measure this chart shows. Renders an info icon next to the title
   * that explains what the measure is and how it is computed.
   */
  measure?: MeasureKey;
}

/**
 * Frame around a chart. Owns the title, legend/toggle slot, and the chart
 * body so later phases can add tooltips and data-table fallbacks in one place.
 */
export default function ChartFrame({
  title,
  description,
  actions,
  children,
  ariaLabel,
  measure,
}: Props) {
  return (
    <section className="chart-frame" aria-label={ariaLabel ?? title}>
      <header className="chart-frame__header">
        <div>
          <div className="chart-frame__title-row">
            <h3 className="chart-frame__title">{title}</h3>
            {measure && <MeasureTooltip measure={measure} />}
          </div>
          {description && <p className="chart-frame__description">{description}</p>}
        </div>
        {actions && <div className="chart-frame__actions">{actions}</div>}
      </header>
      <div className="chart-frame__body">{children}</div>
    </section>
  );
}

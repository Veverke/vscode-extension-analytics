import type { ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Overrides the accessible name when the visible title is not unique. */
  ariaLabel?: string;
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
}: Props) {
  return (
    <section className="chart-frame" aria-label={ariaLabel ?? title}>
      <header className="chart-frame__header">
        <div>
          <h3 className="chart-frame__title">{title}</h3>
          {description && <p className="chart-frame__description">{description}</p>}
        </div>
        {actions && <div className="chart-frame__actions">{actions}</div>}
      </header>
      <div className="chart-frame__body">{children}</div>
    </section>
  );
}

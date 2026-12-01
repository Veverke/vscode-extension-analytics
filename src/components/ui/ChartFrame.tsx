import type { ReactNode } from 'react';
import MeasureTooltip from '../annotations/MeasureTooltip';
import ChartDataTable from './ChartDataTable';
import type { MeasureKey } from '../../metrics/measureDocs';
import type { DataTableSpec } from '../../utils/chartTables';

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
  /**
   * Tabular alternative for this chart (P9-05). When present the frame renders
   * a "View data table" toggle that exposes the plotted numbers as a table.
   */
  dataTable?: DataTableSpec;
}

/**
 * Frame around a chart. Owns the title, legend/toggle slot, the chart body, and
 * the accessible data-table alternative so a chart cannot ship without one.
 */
export default function ChartFrame({
  title,
  description,
  actions,
  children,
  ariaLabel,
  measure,
  dataTable,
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
      {dataTable && <ChartDataTable spec={dataTable} />}
    </section>
  );
}

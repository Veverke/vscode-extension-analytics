import type { ReactNode } from 'react';
import MeasureTooltip from '../annotations/MeasureTooltip';
import ChartDataTable from './ChartDataTable';
import type { MeasureKey } from '../../metrics/measureDocs';
import type { DataTableSpec } from '../../utils/chartTables';

interface Props {
  title: string;
  description?: string;
  /** Buttons/links rendered on the right side of the header. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /**
   * Documented measure this section is about. Renders an info icon next to the
   * title that explains what the measure is and how it is computed.
   */
  measure?: MeasureKey;
  /**
   * Tabular alternative for the chart in this section. Required for every
   * section that draws a chart (P9-05): the numbers must be readable without
   * seeing the picture.
   */
  dataTable?: DataTableSpec;
}

/**
 * Titled section container used by every workspace. The `title` doubles as the
 * section's accessible name so tests and screen readers can find it.
 */
export default function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  measure,
  dataTable,
}: Props) {
  return (
    <section
      className={['section-card', className].filter(Boolean).join(' ')}
      aria-label={title}
    >
      <header className="section-card__header">
        <div className="section-card__heading">
          <div className="section-card__title-row">
            <h2 className="section-card__title">{title}</h2>
            {measure && <MeasureTooltip measure={measure} />}
          </div>
          {description && <p className="section-card__description">{description}</p>}
        </div>
        {actions && <div className="section-card__actions">{actions}</div>}
      </header>
      <div className="section-card__body">
        {children}
        {dataTable && <ChartDataTable spec={dataTable} />}
      </div>
    </section>
  );
}

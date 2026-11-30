import type { ReactNode } from 'react';
import MeasureTooltip from '../annotations/MeasureTooltip';
import type { MeasureKey } from '../../metrics/measureDocs';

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
      <div className="section-card__body">{children}</div>
    </section>
  );
}

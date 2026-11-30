import type { ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  /** Buttons/links rendered on the right side of the header. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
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
}: Props) {
  return (
    <section
      className={['section-card', className].filter(Boolean).join(' ')}
      aria-label={title}
    >
      <header className="section-card__header">
        <div className="section-card__heading">
          <h2 className="section-card__title">{title}</h2>
          {description && <p className="section-card__description">{description}</p>}
        </div>
        {actions && <div className="section-card__actions">{actions}</div>}
      </header>
      <div className="section-card__body">{children}</div>
    </section>
  );
}

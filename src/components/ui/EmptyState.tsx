import type { ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  icon?: string;
  children?: ReactNode;
}

/**
 * Neutral empty/placeholder state. Used for "not enough data yet" and for
 * workspaces whose implementation lands in a later phase.
 */
export default function EmptyState({ title, description, icon, children }: Props) {
  return (
    <div className="empty-state">
      {icon && (
        <div className="empty-state__icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="empty-state__title">{title}</p>
      {description && <p className="empty-state__description">{description}</p>}
      {children && <div className="empty-state__actions">{children}</div>}
    </div>
  );
}

import { useState, type ReactNode } from 'react';

interface Props {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Accessible disclosure section built on `<details>`, so keyboard and screen
 * reader behaviour comes for free. Used for "All metrics" and the sidebar's
 * "All extensions" list.
 */
export default function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
  className,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details
      className={['collapsible', className].filter(Boolean).join(' ')}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="collapsible__summary">{title}</summary>
      <div className="collapsible__content">{children}</div>
    </details>
  );
}

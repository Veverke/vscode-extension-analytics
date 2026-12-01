import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/**
 * Standard page container for an extension workspace. Keeps vertical rhythm
 * and the maximum content width in one place so every workspace lines up.
 */
export default function WorkspaceShell({ children, className }: Props) {
  return (
    <div className={['workspace', className].filter(Boolean).join(' ')}>
      <div className="workspace__body">{children}</div>
    </div>
  );
}

interface Props {
  open: boolean;
  onToggle: () => void;
  /** id of the sidebar the button controls. */
  controlsId: string;
}

/**
 * Header button that opens the off-canvas sidebar on small screens. Hidden by
 * CSS on desktop, where the sidebar is always visible.
 */
export default function MobileNavToggle({ open, onToggle, controlsId }: Props) {
  return (
    <button
      type="button"
      className="app__menu-toggle"
      aria-label={open ? 'Close navigation' : 'Open navigation'}
      aria-expanded={open}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      <span aria-hidden="true">{open ? '✕' : '☰'}</span>
    </button>
  );
}

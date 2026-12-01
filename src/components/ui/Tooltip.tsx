import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Attribute that turns any element into a tooltip trigger:
 *
 *   <th data-tooltip="Installs per weekday…">Weekday</th>
 *
 * Rendering is handled once, globally, by `<TooltipLayer />` — so a trigger is
 * just an attribute and never needs a wrapper element. That matters in dense
 * tables, `<dt>`/`<dd>` pairs, and inline badges where an extra `<span>` would
 * change the layout.
 */
export const TOOLTIP_ATTR = 'data-tooltip';

/**
 * Opt-out for a subtree. Rich popovers (the measure info icon) use it so the
 * global tooltip never stacks behind the popover they already show.
 */
export const TOOLTIP_IGNORE_ATTR = 'data-tooltip-ignore';

/** `id` of the single tooltip element, also used for `aria-describedby`. */
export const TOOLTIP_ID = 'app-tooltip';

const TRIGGER_SELECTOR = `[${TOOLTIP_ATTR}]`;
const IGNORE_SELECTOR = `[${TOOLTIP_IGNORE_ATTR}]`;

/** Small pause so sweeping the cursor across a table does not strobe. */
const SHOW_DELAY_MS = 200;
/** Grace period for moving between two adjacent triggers. */
const HIDE_DELAY_MS = 80;
/** Distance kept from the viewport edges. */
const EDGE_PADDING = 8;
/** Gap between the anchor and the tooltip bubble. */
const ANCHOR_GAP = 8;
/** Minimum room kept on both sides for the arrow. */
const ARROW_INSET = 12;

export type TooltipPlacement = 'top' | 'bottom';

export interface TooltipPosition {
  placement: TooltipPlacement;
  /** Viewport (`position: fixed`) coordinate of the bubble's top edge. */
  top: number;
  /** Viewport coordinate of the bubble's left edge. */
  left: number;
  /** Arrow offset in px, relative to the bubble's left edge. */
  arrowLeft: number;
}

interface AnchorBox {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

export interface TooltipContentParts {
  /** Leading label, when the copy is shaped like `Label — Description`. */
  title?: string;
  /** The explanatory sentence. */
  body?: string;
  /** Trailing `Formula: …` fragment, rendered as a monospace chip. */
  formula?: string;
}

/**
 * Splits tooltip copy into the three pieces the styled bubble can show.
 *
 * `measureTitle()` produces `"Label — Description Formula: …"`, so most
 * tooltips get a bold label plus a mono formula chip for free. Plain strings
 * ("Rising", "Not enough history…") stay a single body line.
 *
 * Exported for tests — it is pure.
 */
export function parseTooltipContent(raw: string): TooltipContentParts {
  const text = raw.trim();
  if (!text) return {};

  const separator = text.indexOf(' — ');
  if (separator === -1) return { body: text };

  // `text` is already trimmed, so the label before the separator is never empty.
  const title = text.slice(0, separator);
  const rest = text.slice(separator + ' — '.length).trim();

  const formulaAt = rest.lastIndexOf('Formula: ');
  if (formulaAt === -1) return { title, body: rest };

  return {
    title,
    body: rest.slice(0, formulaAt).trim() || undefined,
    formula: rest.slice(formulaAt + 'Formula: '.length).trim(),
  };
}

/**
 * Places the bubble above the anchor, flipping below when there is not enough
 * room, and clamps it into the viewport. Pure so the maths stays testable.
 */
export function computeTooltipPosition(
  anchor: AnchorBox,
  size: { width: number; height: number },
  viewportWidth: number
): Omit<TooltipPosition, 'arrowLeft'> {
  const width = Math.max(0, size.width);
  const height = Math.max(0, size.height);

  const above = anchor.top - height - ANCHOR_GAP;
  const placement: TooltipPlacement = above >= EDGE_PADDING ? 'top' : 'bottom';
  const top = placement === 'top' ? above : anchor.bottom + ANCHOR_GAP;

  const centred = anchor.left + anchor.width / 2 - width / 2;
  const maxLeft = Math.max(EDGE_PADDING, viewportWidth - EDGE_PADDING - width);
  const left = Math.min(Math.max(centred, EDGE_PADDING), maxLeft);

  return { placement, top, left };
}

/** Keeps the arrow pointing at the anchor even after the bubble was clamped. */
export function computeArrowOffset(
  anchorCentre: number,
  bubbleLeft: number,
  bubbleWidth: number
): number {
  const raw = anchorCentre - bubbleLeft;
  const max = Math.max(ARROW_INSET, bubbleWidth - ARROW_INSET);
  return Math.min(Math.max(raw, ARROW_INSET), max);
}

/**
 * Resolves the trigger element for an event target, or `null` when the event
 * should be ignored. The innermost `[data-tooltip]` ancestor wins, and
 * `[data-tooltip-ignore]` subtrees opt out entirely.
 */
export function findTooltipTrigger(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;

  const trigger = target.closest<HTMLElement>(TRIGGER_SELECTOR);
  if (!trigger) return null;

  const ignored = target.closest(IGNORE_SELECTOR);
  if (ignored && trigger.contains(ignored)) return null;

  return trigger;
}

interface ActiveTooltip {
  element: HTMLElement;
  content: string;
}

/**
 * Global, themed replacement for the browser's native `title` tooltip.
 *
 * Mount it once (see `App.tsx`). It listens for hover/focus on any element
 * carrying `[data-tooltip]` and renders a single bubble into `document.body`,
 * so it is never clipped by a card's `overflow: hidden`. Hover shows after a
 * short delay, keyboard focus shows immediately, `Escape` dismisses, and the
 * bubble follows (`scroll`/`resize`) or disappears when the anchor unmounts.
 *
 * The trigger also receives `aria-describedby` while the bubble is open, which
 * preserves the description native `title` used to provide.
 */
export default function TooltipLayer() {
  const [active, setActive] = useState<ActiveTooltip | null>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  // Scroll/resize re-measure by bumping `tick`; see the layout effect below.
  const [tick, reflow] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let current: HTMLElement | null = null;

    const clearShow = () => {
      if (showTimer !== undefined) {
        clearTimeout(showTimer);
        showTimer = undefined;
      }
    };

    const clearHide = () => {
      if (hideTimer !== undefined) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
      }
    };

    const hideNow = () => {
      clearShow();
      clearHide();
      current = null;
      setActive(null);
    };

    const show = (trigger: HTMLElement, delay: number) => {
      clearHide();

      const content = (trigger.getAttribute(TOOLTIP_ATTR) ?? '').trim();
      if (!content) {
        hideNow();
        return;
      }

      current = trigger;
      clearShow();

      if (delay <= 0) {
        setActive({ element: trigger, content });
        return;
      }

      showTimer = setTimeout(() => {
        showTimer = undefined;
        setActive({ element: trigger, content });
      }, delay);
    };

    const onMouseOver = (event: MouseEvent) => {
      const trigger = findTooltipTrigger(event.target);
      if (!trigger || trigger === current) return;
      show(trigger, SHOW_DELAY_MS);
    };

    const onMouseOut = (event: MouseEvent) => {
      const trigger = findTooltipTrigger(event.target);
      if (!trigger || trigger !== current) return;

      // Moving between children of the same trigger is not a "leave".
      const next = event.relatedTarget;
      if (next instanceof Node && trigger.contains(next)) return;

      clearShow();
      clearHide();
      hideTimer = setTimeout(() => {
        hideTimer = undefined;
        current = null;
        setActive(null);
      }, HIDE_DELAY_MS);
    };

    const onFocusIn = (event: FocusEvent) => {
      const trigger = findTooltipTrigger(event.target);
      if (trigger) show(trigger, 0);
    };

    const onFocusOut = (event: FocusEvent) => {
      const trigger = findTooltipTrigger(event.target);
      if (trigger && trigger === current) hideNow();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && current) hideNow();
    };

    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKeyDown);
      clearShow();
      clearHide();
    };
  }, []);

  // Keep the bubble glued to its anchor while the page scrolls or resizes.
  useEffect(() => {
    if (!active) return;
    const handle = () => reflow();
    window.addEventListener('scroll', handle, true);
    window.addEventListener('resize', handle);
    return () => {
      window.removeEventListener('scroll', handle, true);
      window.removeEventListener('resize', handle);
    };
  }, [active]);

  // Measure + position before paint, so the bubble never flashes at 0,0 and
  // stays correct after a scroll-driven re-render.
  useLayoutEffect(() => {
    if (!active) {
      setPosition(null);
      return;
    }

    const bubble = bubbleRef.current;
    if (!bubble) return;

    if (!active.element.isConnected) {
      setActive(null);
      return;
    }

    const rect = active.element.getBoundingClientRect();
    const size = { width: bubble.offsetWidth, height: bubble.offsetHeight };
    const { placement, top, left } = computeTooltipPosition(
      rect,
      size,
      window.innerWidth
    );
    const next: TooltipPosition = {
      placement,
      top,
      left,
      arrowLeft: computeArrowOffset(rect.left + rect.width / 2, left, size.width),
    };

    setPosition((previous) =>
      previous &&
      previous.top === next.top &&
      previous.left === next.left &&
      previous.placement === next.placement &&
      previous.arrowLeft === next.arrowLeft
        ? previous
        : next
    );
  }, [active, tick]);

  // Keep the accessibility native `title` used to give us: the open bubble is
  // the trigger's description while it is visible.
  useLayoutEffect(() => {
    if (!active) return;
    const { element } = active;
    if (element.hasAttribute('aria-describedby')) return;
    element.setAttribute('aria-describedby', TOOLTIP_ID);
    return () => {
      element.removeAttribute('aria-describedby');
    };
  }, [active]);

  if (!active) return null;

  const parts = parseTooltipContent(active.content);

  return createPortal(
    <div
      ref={bubbleRef}
      id={TOOLTIP_ID}
      role="tooltip"
      className="app-tooltip"
      data-placement={position?.placement ?? 'top'}
      style={{
        top: position ? `${position.top}px` : '-9999px',
        left: position ? `${position.left}px` : '0px',
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      <span
        className="app-tooltip__arrow"
        aria-hidden="true"
        style={{ left: position ? `${position.arrowLeft}px` : '50%' }}
      />
      {parts.title && <span className="app-tooltip__title">{parts.title}</span>}
      {parts.body && <span className="app-tooltip__body">{parts.body}</span>}
      {parts.formula && <span className="app-tooltip__formula">{parts.formula}</span>}
    </div>,
    document.body
  );
}

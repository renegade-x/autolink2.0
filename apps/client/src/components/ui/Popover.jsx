import { useEffect, useId, useRef } from 'react';

import { cn } from '../../lib/cn.js';
import { useMediaQuery } from '../../lib/useMediaQuery.js';
import { Sheet } from './Sheet.jsx';

/** From `sm` (640 px) a popover fits next to its chip; below that it is a sheet. */
const WIDE = '(min-width: 40rem)';

/**
 * Closes on Escape and on a press outside the panel and its anchor; focus moves
 * in on open and back to the anchor on close.
 */
function usePopoverBehaviour(open, onClose, panelRef, anchorRef) {
  // Callers often pass an inline onClose. Read it through a ref so a re-render while
  // open does not re-run the effect, which would pull focus back to the first button.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return undefined;
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    panel.querySelector('button, input, select, a[href]')?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    const onPointerDown = (event) => {
      if (!panel.contains(event.target) && !anchor?.contains(event.target)) onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      anchor?.focus();
    };
  }, [open, panelRef, anchorRef]);
}

/** @param {Record<string, any>} props */
function FloatingPanel({
  open,
  onClose,
  anchorRef,
  title,
  children,
  footer,
  testId,
  align,
  panelClassName = 'w-80',
}) {
  const panelRef = useRef(null);
  const titleId = useId();
  usePopoverBehaviour(open, onClose, panelRef, anchorRef);
  if (!open) return null;
  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby={titleId}
      data-testid={testId}
      className={cn(
        'absolute top-full z-(--z-dropdown) mt-2 flex flex-col gap-4 rounded-md border border-hairline bg-surface-1 p-5 animate-fade-in',
        align === 'end' ? 'right-0' : 'left-0',
        panelClassName,
      )}
    >
      <h2 id={titleId} className="eyebrow">
        {title}
      </h2>
      {children}
      {footer && (
        <div className="flex justify-end gap-3 border-t border-hairline pt-4">{footer}</div>
      )}
    </div>
  );
}

/**
 * A panel opened from a chip or button (DESIGN_SYSTEM 7, FilterChip): a popover
 * under the anchor on wide screens, a bottom sheet on phones. Place it inside a
 * `relative` wrapper together with its anchor.
 * @param {{ open: boolean, onClose: () => void, anchorRef: import('react').RefObject<HTMLElement>,
 *   title: string, children: import('react').ReactNode, footer?: import('react').ReactNode,
 *   testId?: string, align?: 'start' | 'end', panelClassName?: string }} props
 */
export function Popover(props) {
  const wide = useMediaQuery(WIDE);
  if (wide) return <FloatingPanel {...props} />;
  const { open, onClose, title, children, footer, testId } = props;
  return (
    <Sheet open={open} onClose={onClose} title={title} footer={footer} data-testid={testId}>
      {children}
    </Sheet>
  );
}

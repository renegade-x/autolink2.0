import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../../lib/cn.js';
import { IconButton } from './IconButton.jsx';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusables = (root) => [...root.querySelectorAll(FOCUSABLE)];

/** Keeps Tab and Shift+Tab inside the panel. */
function trapTab(event, panel) {
  const items = focusables(panel);
  if (items.length === 0) {
    event.preventDefault();
    panel.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Focus moves in on open and back to the opener on close; the page behind does not scroll. */
function useDialogFocus(open, panelRef) {
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const panel = panelRef.current;
    (focusables(panel)[0] ?? panel).focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [open, panelRef]);
}

/**
 * Shared modal behaviour for Modal and Sheet: portal, scrim, focus trap,
 * Escape and scrim click close, focus returns to the opener (DESIGN_SYSTEM 7).
 * @param {{ open: boolean, onClose: () => void, title: string, description?: string,
 *   children?: import('react').ReactNode, footer?: import('react').ReactNode,
 *   placement: 'center' | 'bottom' | 'full', testId?: string,
 *   onKeyDown?: (event: import('react').KeyboardEvent) => void }} props
 *   onKeyDown gets every other key (e.g. arrows in a photo viewer).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  placement,
  testId,
  onKeyDown: onOtherKey,
}) {
  const panelRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  useDialogFocus(open, panelRef);

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Tab') {
      trapTab(event, panelRef.current);
    } else {
      onOtherKey?.(event);
    }
  };

  const bottom = placement === 'bottom';
  const full = placement === 'full';
  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-(--z-overlay) flex bg-scrim animate-fade-in',
        bottom && 'items-end justify-center',
        placement === 'center' && 'items-center justify-center p-5',
      )}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-testid={testId}
        className={cn(
          'flex w-full flex-col border-hairline bg-surface-1 text-fg',
          full ? 'h-dvh animate-fade-in' : 'max-h-[90dvh] border',
          bottom && 'max-w-xl rounded-t-md animate-sheet-up md:mb-8 md:rounded-md',
          placement === 'center' && 'max-w-lg rounded-md animate-fade-in',
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-hairline p-5 pr-3">
          <div className="flex flex-col gap-1 pt-2">
            <h2 id={titleId} className="heading text-base">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-sm text-fg-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton
            label="Close"
            onClick={onClose}
            data-testid={testId ? `${testId}-close` : undefined}
          >
            <X aria-hidden="true" />
          </IconButton>
        </header>
        {children && (
          <div className={cn('overflow-y-auto p-5', full && 'flex min-h-0 flex-1 flex-col')}>
            {children}
          </div>
        )}
        {footer && (
          <footer className="flex flex-wrap justify-end gap-3 border-t border-hairline p-5">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

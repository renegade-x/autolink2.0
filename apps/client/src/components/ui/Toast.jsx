import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { cn } from '../../lib/cn.js';

export const TOAST_DURATION_MS = 5_000;

const TONES = {
  success: { icon: CircleCheck, className: 'text-success' },
  error: { icon: CircleAlert, className: 'text-danger' },
  info: { icon: Info, className: 'text-info' },
};

const ToastContext = createContext(null);

/**
 * Toasts: bottom-right on desktop, bottom on mobile; auto-dismiss after 5 s;
 * announced through a polite live region (DESIGN_SYSTEM 7).
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (tone, message) => {
      nextId.current += 1;
      const id = nextId.current;
      setToasts((current) => [...current, { id, tone, message }]);
      setTimeout(() => dismiss(id), TOAST_DURATION_MS);
      return id;
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (message) => show('success', message),
      error: (message) => show('error', message),
      info: (message) => show('info', message),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        data-toast-region
        className="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-toast) flex flex-col items-center gap-3 p-5 md:items-end"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </div>
    </ToastContext>
  );
}

function ToastItem({ toast, onDismiss }) {
  const { icon: Icon, className } = TONES[toast.tone];
  return (
    <div
      data-testid={`toast-${toast.tone}`}
      className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border border-hairline bg-surface-1 p-4 text-sm text-fg animate-fade-in"
    >
      <Icon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', className)} />
      <p className="flex-1 pt-0.5">{toast.message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-m-2 inline-flex size-touch shrink-0 items-center justify-center rounded-sm text-fg-muted hover:text-fg"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

/** @returns {{ success: (m: string) => number, error: (m: string) => number, info: (m: string) => number, dismiss: (id: number) => void }} */
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>.');
  return context;
}

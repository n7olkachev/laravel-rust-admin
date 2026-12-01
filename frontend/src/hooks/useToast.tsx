import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  /** Shows a short message that goes away by itself. */
  notify: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi>({ notify: () => {} });

/** An error stays longer than a confirmation, since the user has to act on it. */
const DURATION_MS: Record<ToastTone, number> = { success: 4000, info: 4000, error: 8000 };

/** The most toasts on screen at once. Older ones make room for newer ones. */
const MAX_VISIBLE = 4;

const ICONS = {
  success: <CircleCheck className="size-4 shrink-0 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />,
  error: <CircleAlert className="size-4 shrink-0 text-red-500 dark:text-red-400" aria-hidden="true" />,
  info: <Info className="size-4 shrink-0 text-zinc-400" aria-hidden="true" />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), DURATION_MS[tone]);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed end-0 bottom-0 z-[70] flex w-full max-w-sm flex-col gap-2 p-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className="admin-menu animate-pop-in pointer-events-auto flex items-start gap-3 rounded-xl border p-3 shadow-lg"
          >
            <span className="mt-0.5">{ICONS[toast.tone]}</span>
            <p className="min-w-0 flex-1 text-sm font-medium break-words text-zinc-800 dark:text-white">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
              className="admin-focus -m-1 flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-white"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

interface ToastItem extends Required<Pick<ToastInput, 'title' | 'variant' | 'durationMs'>> {
  id: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  exiting: boolean;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => '',
  dismissToast: () => {}
});

export function AnimatedCheck({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4.2 10.6L8.2 14.4L15.8 6.2"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="cx-draw-check"
      />
    </svg>
  );
}

const VARIANT_DOT: Record<ToastVariant, string> = {
  success: 'bg-[#a6e275]',
  info: 'bg-[#8f9994]',
  warning: 'bg-[#f59e0b]',
  error: 'bg-[#ef4444]'
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts(prev => prev.map(t => (t.id === id ? { ...t, exiting: true } : t)));
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 160);
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      clearTimer(id);
      if (durationMs <= 0) return;
      const t = setTimeout(() => dismissToast(id), durationMs);
      timersRef.current.set(id, t);
    },
    [clearTimer, dismissToast]
  );

  const showToast = useCallback(
    (input: ToastInput): string => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        variant: input.variant || 'success',
        durationMs: input.durationMs ?? (input.actionLabel ? 5500 : 2600),
        actionLabel: input.actionLabel,
        onAction: input.onAction,
        exiting: false
      };

      setToasts(prev => {
        const deduped = prev.filter(t => t.title !== item.title || t.variant !== item.variant);
        const removed = prev.filter(t => t.title === item.title && t.variant === item.variant);
        removed.forEach(r => clearTimer(r.id));
        return [...deduped.slice(-1), item];
      });
      scheduleDismiss(id, item.durationMs);
      return id;
    },
    [clearTimer, scheduleDismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(t => clearTimeout(t));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      <div
        aria-label="System notifications"
        className="pointer-events-none fixed bottom-5 right-4 sm:right-6 z-50 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]"
      >
        {toasts.map(toast => {
          const dotColor = VARIANT_DOT[toast.variant];
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              aria-live={toast.variant === 'error' ? 'assertive' : 'polite'}
              onMouseEnter={() => clearTimer(toast.id)}
              onMouseLeave={() => scheduleDismiss(toast.id, 1800)}
              className={`pointer-events-auto w-fit max-w-[340px] rounded-xl border border-[var(--bt-shell-line,#ffffff1a)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-text,#f2f4f2)] backdrop-blur-md shadow-[0_10px_32px_rgba(0,0,0,0.32)] ${
                toast.exiting ? 'cx-toast-exit' : 'cx-toast-enter'
              }`}
            >
              <div className="flex items-center gap-2.5 pl-3.5 pr-1.5 min-h-[44px]">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />

                <div className="min-w-0 py-1.5">
                  <p className="text-[12.5px] font-medium leading-snug">{toast.title}</p>
                  {toast.description && (
                    <p className="text-[11px] opacity-65 leading-snug mt-0.5">{toast.description}</p>
                  )}
                </div>

                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={async () => {
                      await toast.onAction?.();
                      dismissToast(toast.id);
                    }}
                    className="min-h-[44px] px-2.5 text-xs font-semibold text-[#2f6f1e] dark:text-[#a6e275] hover:underline shrink-0"
                  >
                    {toast.actionLabel}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="min-h-[44px] min-w-[32px] inline-flex items-center justify-center rounded-lg opacity-50 hover:opacity-100 transition-opacity shrink-0"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

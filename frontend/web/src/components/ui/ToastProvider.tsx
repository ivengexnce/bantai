'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, Info, ShieldAlert, X } from 'lucide-react';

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
  paused: boolean;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => '',
  dismissToast: () => {}
});

/** Stroke-drawn SVG checkmark (Phase 7D Rule #8: Draw the check, never swap statically). */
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

const VARIANT_STYLES: Record<ToastVariant, { border: string; accent: string; badge: string }> = {
  success: {
    border: 'border-[#10b981]',
    accent: 'text-[#10b981]',
    badge: 'bg-[#10b981]/18 text-[#10b981]'
  },
  info: {
    border: 'border-[#ffc619]',
    accent: 'text-[#ffc619]',
    badge: 'bg-[#ffc619]/18 text-[#ffc619]'
  },
  warning: {
    border: 'border-[#fbbf24]',
    accent: 'text-[#fbbf24]',
    badge: 'bg-[#fbbf24]/18 text-[#fbbf24]'
  },
  error: {
    border: 'border-[#ef4444]',
    accent: 'text-[#fca5a5]',
    badge: 'bg-[#ef4444]/18 text-[#fca5a5]'
  }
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
      }, 175);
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
        durationMs: input.durationMs ?? (input.actionLabel ? 6000 : 4200),
        actionLabel: input.actionLabel,
        onAction: input.onAction,
        exiting: false,
        paused: false
      };

      setToasts(prev => [...prev.slice(-3), item]);
      scheduleDismiss(id, item.durationMs);
      return id;
    },
    [scheduleDismiss]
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

      {/* Floating Edge-Anchored Notification Stack (Phase 7C + Phase 7D Rule #3 & #9) */}
      <div
        aria-label="System notifications"
        className="pointer-events-none fixed top-16 inset-x-3 sm:inset-x-auto sm:top-20 sm:right-5 z-50 flex flex-col gap-2.5 sm:w-96"
      >
        {toasts.map(toast => {
          const style = VARIANT_STYLES[toast.variant];
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              aria-live={toast.variant === 'error' ? 'assertive' : 'polite'}
              onMouseEnter={() => {
                clearTimer(toast.id);
                setToasts(prev => prev.map(t => (t.id === toast.id ? { ...t, paused: true } : t)));
              }}
              onMouseLeave={() => {
                setToasts(prev => prev.map(t => (t.id === toast.id ? { ...t, paused: false } : t)));
                scheduleDismiss(toast.id, 2200);
              }}
              className={`pointer-events-auto relative overflow-hidden rounded-xl border-2 ${style.border} bg-[#14110f] text-[#f8f6f1] shadow-[5px_5px_0_#14110f] ${
                toast.exiting ? 'cx-toast-exit' : 'cx-toast-enter'
              }`}
            >
              <div className="flex items-start gap-3 p-3.5 pr-2">
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.badge}`}
                >
                  {toast.variant === 'success' ? (
                    <AnimatedCheck size={16} />
                  ) : toast.variant === 'error' ? (
                    <AlertCircle size={16} aria-hidden="true" />
                  ) : toast.variant === 'warning' ? (
                    <ShieldAlert size={16} aria-hidden="true" />
                  ) : (
                    <Info size={16} aria-hidden="true" />
                  )}
                </span>

                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
                  <p className="text-xs font-black text-white leading-snug">{toast.title}</p>
                  {toast.description && (
                    <p className="text-[11px] text-[#c8c1b6] leading-relaxed">{toast.description}</p>
                  )}
                  {toast.actionLabel && toast.onAction && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await toast.onAction?.();
                          dismissToast(toast.id);
                        }}
                        className="min-h-[44px] inline-flex items-center px-3 py-1.5 rounded-lg bg-[#ffc619] text-[#14110f] text-xs font-black hover:bg-[#ffd754]"
                      >
                        {toast.actionLabel}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#c8c1b6] hover:bg-white/10 hover:text-white shrink-0"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              {/* Countdown Progress Track */}
              <div
                aria-hidden="true"
                className="h-[2px] w-full bg-white/10 overflow-hidden"
              >
                <div
                  className={`h-full w-full origin-left ${
                    toast.variant === 'success'
                      ? 'bg-[#10b981]'
                      : toast.variant === 'error'
                      ? 'bg-[#ef4444]'
                      : 'bg-[#ffc619]'
                  }`}
                  style={{
                    animation: `cx-toast-countdown ${toast.durationMs}ms linear forwards`,
                    animationPlayState: toast.paused ? 'paused' : 'running'
                  }}
                />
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

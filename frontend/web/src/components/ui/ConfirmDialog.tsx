'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

/**
 * Accessible themed confirmation modal for destructive actions (single/bulk chat deletion, settings reset).
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onCancel,
  onConfirm
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => dialogRef.current?.focus({ preventScroll: true }), 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  const isDanger = tone === 'danger';

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-4"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        style={{ outline: 'none' }}
        className="w-full max-w-[420px] rounded-[20px] bg-[var(--bt-shell-card,#0c0d10)] border border-[var(--bt-shell-line,#ffffff1a)] shadow-[0_24px_70px_rgba(0,0,0,0.45)] text-[var(--bt-shell-text,#f2f4f2)] overflow-hidden animate-panel-swap"
      >
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center border ${
                  isDanger
                    ? 'bg-[#ef4444]/12 border-[#ef4444]/30 text-[#ef4444]'
                    : 'bg-[#f59e0b]/12 border-[#f59e0b]/30 text-[#f59e0b]'
                }`}
                aria-hidden="true"
              >
                {isDanger ? <Trash2 size={18} /> : <AlertTriangle size={18} />}
              </div>

              <div className="min-w-0 space-y-1.5 pt-0.5">
                <h2
                  id={titleId}
                  className="font-display text-[17px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)] leading-snug"
                >
                  {title}
                </h2>
                <p
                  id={descId}
                  className="text-[13px] leading-relaxed text-[var(--bt-shell-mute,#8f9994)] break-words"
                >
                  {description}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              aria-label="Close confirmation dialog"
              className="min-h-[34px] min-w-[34px] -mt-1 -mr-1 inline-flex items-center justify-center rounded-lg text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:opacity-40 transition-colors shrink-0"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--bt-shell-line,#ffffff1a)] bg-black/[0.04] dark:bg-white/[0.04] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] text-xs font-semibold text-[var(--bt-shell-text,#f2f4f2)] focus-visible:!outline-[var(--bt-shell-green,#a6e275)] disabled:opacity-40 transition-colors"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bt-shell-panel,#0c0d10)] disabled:opacity-50 transition-all ${
                isDanger
                  ? 'bg-[#ef4444] hover:bg-[#dc2626] text-white focus-visible:ring-[#ef4444] shadow-[0_6px_18px_rgba(239,68,68,0.28)]'
                  : 'bg-[#f59e0b] hover:bg-[#d97706] text-[#111315] focus-visible:ring-[#f59e0b] shadow-[0_6px_18px_rgba(245,158,11,0.25)]'
              }`}
            >
              {busy && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

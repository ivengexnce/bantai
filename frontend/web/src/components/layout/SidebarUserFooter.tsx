'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp, AppView } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';
import {
  Settings,
  Globe,
  HelpCircle,
  Gauge,
  MonitorSmartphone,
  ChevronDown,
  ChevronRight,
  LogOut,
  Sparkles,
  MessageSquare,
  Lock,
  RotateCcw,
  Sun,
  Moon
} from 'lucide-react';

interface SidebarUserFooterProps {
  showOnboarding?: boolean;
  onboardingPct?: number;
  onNavigate?: () => void;
}

export interface UserAccountMenuProps {
  placement?: 'sidebar' | 'rail';
  onClose: () => void;
  onNavigate?: () => void;
  menuRef?: React.Ref<HTMLDivElement>;
}

export function openSettingsSection(
  setActiveView: (v: AppView) => void,
  tab: string,
  onDone?: () => void
) {
  try {
    window.sessionStorage.setItem('bantai_target_settings_tab', tab);
  } catch {
  }
  setActiveView('settings');
  setTimeout(() => {
    window.dispatchEvent(new CustomEvent('bantai:open-settings-tab', { detail: tab }));
  }, 40);
  onDone?.();
}

/**
 * Unified account & quick-actions menu shared by both the expanded sidebar footer
 * and the collapsed navigation-rail avatar trigger.
 */
export function UserAccountMenu({
  placement = 'sidebar',
  onClose,
  onNavigate,
  menuRef
}: UserAccountMenuProps) {
  const { user, theme, toggleTheme, setActiveView, logout, resetDemoProfile } = useApp();
  const { showToast } = useToast();

  const positionClass =
    placement === 'rail'
      ? 'bottom-full mb-2 right-0 sm:right-auto sm:mb-0 sm:left-full sm:ml-3 sm:bottom-0 w-64'
      : 'bottom-14 left-2 right-2';

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="User account menu"
      className={`animate-panel-swap absolute ${positionClass} p-1.5 rounded-2xl bg-[var(--bt-shell-card,#0c0d10)] border border-[var(--bt-shell-line,#ffffff14)] shadow-[0_18px_48px_rgba(0,0,0,0.6)] z-50 text-xs font-sans space-y-0.5 text-[var(--bt-shell-text,#f2f4f2)]`}
    >
      <div className="px-2.5 py-2 border-b border-[var(--bt-shell-line,#ffffff14)] mb-1">
        <div className="font-bold truncate">{user?.name || 'BANTAI User'}</div>
        <div className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)] truncate">
          {user?.email || 'local@bantai'}
        </div>
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsSection(setActiveView, 'general', onNavigate);
        }}
        className="w-full min-h-[36px] flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <span className="flex items-center gap-2">
          <Settings size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
          <span>Settings</span>
        </span>
        <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">Ctrl+Shift+,</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => toggleTheme()}
        className="w-full min-h-[36px] flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <span className="flex items-center gap-2">
          {theme === 'dark' ? (
            <Sun size={14} className="text-[#ffcc33]" />
          ) : (
            <Moon size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
          )}
          <span>Theme</span>
        </span>
        <span className="capitalize text-[10px] font-mono text-[var(--bt-shell-green,#a6e275)]">
          {theme}
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsSection(setActiveView, 'general', onNavigate);
        }}
        className="w-full min-h-[36px] flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <span className="flex items-center gap-2">
          <Globe size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
          <span>Language</span>
        </span>
        <span className="capitalize text-[10px] font-mono text-[var(--bt-shell-green,#a6e275)]">
          {user?.preferences?.language || 'hinglish'}
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsSection(setActiveView, 'shortcuts', onNavigate);
        }}
        className="w-full min-h-[36px] flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <span className="flex items-center gap-2">
          <HelpCircle size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
          <span>Help</span>
        </span>
        <ChevronRight size={13} className="text-[var(--bt-shell-mute,#8f9994)]" />
      </button>

      <div className="my-1 border-t border-[var(--bt-shell-line,#ffffff14)]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsSection(setActiveView, 'usage', onNavigate);
        }}
        className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <Gauge size={14} className="text-[var(--bt-shell-green,#a6e275)]" />
        <span>Usage &amp; Model status</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          openSettingsSection(setActiveView, 'apps', onNavigate);
        }}
        className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <MonitorSmartphone size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
        <span>Get apps &amp; extensions</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onNavigate?.();
          window.dispatchEvent(new Event('bantai:open-whats-new'));
        }}
        className="w-full min-h-[34px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <Sparkles size={14} className="text-[var(--bt-shell-green,#a6e275)]" />
        <span>What&apos;s new</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onNavigate?.();
          window.dispatchEvent(new Event('bantai:open-feedback'));
        }}
        className="w-full min-h-[34px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <MessageSquare size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
        <span>Send feedback</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onNavigate?.();
          window.dispatchEvent(new Event('bantai:open-privacy-info'));
        }}
        className="w-full min-h-[34px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium transition-colors"
      >
        <Lock size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
        <span>Privacy and data</span>
      </button>

      {user?.isDemo && (
        <button
          type="button"
          role="menuitem"
          onClick={async () => {
            onClose();
            await resetDemoProfile();
            showToast({ title: 'Demo profile data restored to defaults', variant: 'success', durationMs: 2400 });
          }}
          className="w-full min-h-[34px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] font-medium text-[var(--bt-shell-green,#a6e275)] transition-colors"
        >
          <RotateCcw size={14} />
          <span>Reset Demo Data</span>
        </button>
      )}

      <div className="my-1 border-t border-[var(--bt-shell-line,#ffffff14)]" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          logout();
        }}
        className="w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[#ef4444] hover:bg-[#ef4444]/15 font-medium transition-colors"
      >
        <LogOut size={14} />
        <span>Log out</span>
      </button>
    </div>
  );
}

export function SidebarUserFooter({
  showOnboarding = false,
  onboardingPct = 8,
  onNavigate
}: SidebarUserFooterProps) {
  const { user, setActiveView } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div
      ref={wrapRef}
      className="p-2.5 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-2 relative shrink-0"
    >
      {showOnboarding && (
        <div className="relative overflow-hidden rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-gradient-to-br from-[#84a96c]/10 to-transparent p-2.5 pb-3.5 space-y-1 text-[11px]">
          <div className="flex items-center justify-between font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
            <span>Get started</span>
            <span className="font-mono text-[10px] text-[#2f6f1e] dark:text-[#84a96c]">
              {onboardingPct === 100 ? 'Ready' : '1 step'}
            </span>
          </div>
          <p className="text-[var(--bt-shell-mute,#8f9994)]">
            {onboardingPct === 100 ? '☑ First chat active' : '☐ Send your first message'}
          </p>
          <span
            aria-hidden="true"
            className="absolute left-2.5 right-2.5 bottom-1.5 h-1 rounded-full bg-black/10 dark:bg-white/[0.08] overflow-hidden"
          >
            <span
              className="block h-full rounded-full bg-[#4f8f29] dark:bg-[#84a96c] transition-all duration-300"
              style={{ width: `${onboardingPct}%` }}
            />
          </span>
        </div>
      )}

      {menuOpen && (
        <UserAccountMenu
          placement="sidebar"
          onClose={() => setMenuOpen(false)}
          onNavigate={onNavigate}
        />
      )}

      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setMenuOpen(v => !v)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex-1 min-w-0 min-h-[38px] px-2 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-[var(--bt-shell-line,#ffffff14)] flex items-center gap-2 text-xs transition-colors"
        >
          <span className="w-6 h-6 rounded-full bg-[#3b82f6] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
            {(user?.name?.trim()?.[0] || 'B').toUpperCase()}
          </span>
          <span className="truncate font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
            {user?.name?.split(' ')[0] || 'Bantai'}
          </span>
          <span className="text-[var(--bt-shell-mute,#8f9994)] text-[11px] shrink-0">
            · {user?.isDemo ? 'Demo' : user?.mfaEnabled ? '2FA' : 'Free'}
          </span>
          <ChevronDown size={13} className="ml-auto text-[var(--bt-shell-mute,#8f9994)] shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => openSettingsSection(setActiveView, 'apps', onNavigate)}
          aria-label="Mobile app and LAN pairing"
          className="w-9 h-9 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] flex items-center justify-center shrink-0 transition-colors"
        >
          <MonitorSmartphone size={15} />
        </button>
      </div>
    </div>
  );
}

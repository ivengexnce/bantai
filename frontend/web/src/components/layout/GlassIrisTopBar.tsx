'use client';

import React from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import { RotateCcw } from 'lucide-react';

export function GlassIrisTopBar() {
  const {
    user,
    setActiveView,
    setConversations,
    setActiveConversationId,
    personalityMode,
    selectedModel,
    resetDemoProfile
  } = useApp();

  const handleLogoClick = async () => {
    try {
      const newConv = await api.createConversation('New Session', personalityMode, selectedModel);
      setConversations(prev => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
      setActiveView('chat');
    } catch {
      setActiveView('chat');
    }
  };

  return (
    <header className="flex sm:hidden h-[48px] px-3 items-center justify-between gap-2 z-30 select-none shrink-0 bg-[var(--bt-shell-bg,#020203)] text-[var(--bt-shell-text,#f2f4f2)] relative">
      {/* Mobile Header: BANTAI Emblem */}
      <button
        type="button"
        onClick={handleLogoClick}
        aria-label="BANTAI Home Mobile"
        className="flex items-center gap-1.5 pr-1"
      >
        <AutoEmblem size={22} alt="BANTAI brand logo" />
        <span className="font-display font-extrabold tracking-tight text-sm">BANTAI</span>
      </button>

      {user?.isDemo && (
        <button
          type="button"
          onClick={() => {
            resetDemoProfile().catch(() => { });
          }}
          title="Restore pre-seeded demo chats & notes"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bt-shell-green,#a6e275)]/40 bg-[var(--bt-shell-green,#a6e275)]/15 px-3 py-1 font-mono text-[11px] font-bold text-[var(--bt-shell-green,#a6e275)]"
        >
          <RotateCcw size={12} />
          <span>Demo · Reset</span>
        </button>
      )}
    </header>
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp, AppView } from '../../context/AppContext';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import {
  MessageSquare,
  Layers,
  Settings,
  LogOut,
  User,
  LucideIcon
} from 'lucide-react';

interface NavItem {
  id: AppView;
  ariaLabel: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'chat', ariaLabel: 'Chat Runtime', label: 'Chat', icon: MessageSquare },
  { id: 'workspace', ariaLabel: 'Workspace', label: 'Notes & Actions', icon: Layers },
  { id: 'settings', ariaLabel: 'System Settings', label: 'Settings', icon: Settings }
];

export function GlassIrisNavRail() {
  const {
    user,
    activeView,
    setActiveView,
    setConversations,
    setActiveConversationId,
    personalityMode,
    selectedModel,
    logout
  } = useApp();

  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHoveredItem(null);
        if (showProfileMenu) {
          setShowProfileMenu(false);
          profileBtnRef.current?.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showProfileMenu]);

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
    <nav
      aria-label="Sidebar Navigation"
      className="order-last sm:order-first w-full h-16 sm:w-16 sm:h-screen bg-[var(--s1)] border-t-2 sm:border-t-0 sm:border-r-2 border-[var(--line)] flex flex-row sm:flex-col items-center justify-around sm:justify-between px-3 sm:px-0 py-1.5 sm:py-4 select-none z-40 shrink-0"
    >
      <div className="flex flex-row sm:flex-col items-center gap-2 sm:gap-6">
        <button
          type="button"
          onClick={handleLogoClick}
          aria-label="BANTAI Home"
          className="hidden sm:block cx-btn relative group p-1.5 rounded-xl transition-colors"
        >
          <div className="cx-emblem-hover w-10 h-10 rounded-lg bg-[#ffffff] border-2 border-[#ffc619] flex items-center justify-center overflow-hidden">
            <AutoEmblem variant="full" size={36} alt="BANTAI brand logo" className="border-0" />
          </div>
        </button>

        <div className="flex flex-row sm:flex-col items-center gap-2">
          {NAV_ITEMS.map(item => {
            const isActive = activeView === item.id;
            const Icon = item.icon;

            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
              >
                <button
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  onFocus={() => setHoveredItem(item.id)}
                  onBlur={() => setHoveredItem(null)}
                  aria-label={item.ariaLabel}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group cx-btn w-11 h-11 rounded-lg flex items-center justify-center transition-colors relative ${
                    isActive
                      ? 'bg-[#ffc619] text-[#14110f] border-2 border-[#14110f] shadow-[2px_2px_0_#14110f]'
                      : 'text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)]'
                  }`}
                >
                  <Icon size={18} className="transition-transform duration-150 group-hover:scale-110" />
                </button>

                {hoveredItem === item.id && (
                  <div
                    role="tooltip"
                    className="animate-panel-swap hidden sm:block absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-[#14110f] text-[#ffc619] text-xs font-bold border-2 border-[#ffc619] pointer-events-none whitespace-nowrap z-50"
                  >
                    {item.label}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <button
          ref={profileBtnRef}
          type="button"
          onClick={() => setShowProfileMenu(prev => !prev)}
          aria-expanded={showProfileMenu}
          aria-haspopup="menu"
          aria-label="User Profile"
          className="w-11 h-11 rounded-lg bg-[var(--bg)] border-2 border-[var(--line)] flex items-center justify-center text-xs font-mono font-bold text-[var(--t)] hover:border-[var(--y)] transition-colors"
        >
          <User size={18} />
        </button>

        {showProfileMenu && (
          <div className="animate-panel-swap absolute bottom-full mb-2 right-0 sm:right-auto sm:mb-0 sm:left-full sm:ml-3 sm:bottom-0 w-60 p-2 rounded-xl surface-floating z-50 text-xs font-sans space-y-1">
            <div className="px-3 py-2 border-b border-[var(--line)]">
              <div className="font-bold text-[var(--t)] truncate">{user?.name || 'BANTAI User'}</div>
              <div className="text-[11px] font-mono text-[var(--t2)] truncate">{user?.email || 'local@bantai'}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveView('settings');
                setShowProfileMenu(false);
              }}
              className="w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg text-[var(--t)] hover:bg-[var(--s2)] font-semibold transition-colors"
            >
              <Settings size={16} />
              <span>Preferences &amp; Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                setShowProfileMenu(false);
              }}
              className="w-full min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg text-[#ef4444] hover:bg-[#ef4444]/15 font-semibold transition-colors"
            >
              <LogOut size={16} />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}

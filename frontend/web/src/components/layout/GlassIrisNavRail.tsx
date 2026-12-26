'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp, AppView } from '../../context/AppContext';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import { UserAccountMenu } from './SidebarUserFooter';
import {
  Bot,
  MessageSquare,
  LayoutGrid,
  Layers,
  Settings,
  User,
  LucideIcon
} from 'lucide-react';

interface NavItem {
  id: AppView;
  ariaLabel: string;
  label: string;
  icon: LucideIcon;
  animClass: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'personas', ariaLabel: 'My Bantai', label: 'Your Bantai', icon: Bot, animClass: 'rail-wiggle' },
  { id: 'chat', ariaLabel: 'Chat Runtime', label: 'Chat', icon: MessageSquare, animClass: 'rail-hop' },
  { id: 'apps', ariaLabel: 'Apps', label: 'Apps', icon: LayoutGrid, animClass: 'rail-turn' },
  { id: 'workspace', ariaLabel: 'Workspace', label: 'Notes & Actions', icon: Layers, animClass: 'rail-lift' },
  { id: 'settings', ariaLabel: 'System Settings', label: 'Settings', icon: Settings, animClass: 'rail-spin' }
];

export function GlassIrisNavRail() {
  const {
    user,
    activeView,
    setActiveView,
    setConversations,
    setActiveConversationId,
    personalityMode,
    selectedModel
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

  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [popItemId, setPopItemId] = useState<string | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [sidebarVisibleDesktop, setSidebarVisibleDesktop] = useState(false);
  const [isDesktopMd, setIsDesktopMd] = useState(false);
  const profileBtnRef = useRef<HTMLButtonElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const popTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const syncViewport = () => setIsDesktopMd(mq.matches);
    syncViewport();
    setSidebarVisibleDesktop(window.innerWidth >= 1024);

    const onSidebarVisibility = (e: Event) => {
      const open = (e as CustomEvent<{ open?: boolean }>).detail?.open;
      if (typeof open === 'boolean') {
        setSidebarVisibleDesktop(open);
        if (open && mq.matches) {
          setShowProfileMenu(false);
        }
      }
    };

    mq.addEventListener('change', syncViewport);
    window.addEventListener('bantai:sidebar-visibility', onSidebarVisibility);
    return () => {
      mq.removeEventListener('change', syncViewport);
      window.removeEventListener('bantai:sidebar-visibility', onSidebarVisibility);
      if (popTimerRef.current) clearTimeout(popTimerRef.current);
    };
  }, []);

  const triggerPop = (id: string) => {
    setPopItemId(null);
    requestAnimationFrame(() => setPopItemId(id));
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setPopItemId(null), 520);
  };

  const activeNavIdx = NAV_ITEMS.findIndex(item => item.id === activeView);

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
    const onMouseDown = (e: MouseEvent) => {
      if (
        showProfileMenu &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node) &&
        profileBtnRef.current &&
        !profileBtnRef.current.contains(e.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [showProfileMenu]);

  // Hide the rail avatar trigger whenever the desktop sidebar footer is expanded on screen
  // so only a single profile menu trigger is shown at any time.
  const showRailProfileTrigger = !(isDesktopMd && sidebarVisibleDesktop);

  return (
    <nav
      aria-label="Sidebar Navigation"
      className="order-last sm:order-first w-full h-14 sm:w-[50px] sm:h-full bg-[var(--bt-shell-bg,#020203)] border-t sm:border-t-0 border-[var(--bt-shell-line,#ffffff14)] flex flex-row sm:flex-col items-center justify-around sm:justify-between px-3 sm:px-0 py-1.5 sm:py-3 select-none z-40 shrink-0"
    >
      <div className="flex flex-row sm:flex-col items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={handleLogoClick}
          aria-label="BANTAI Home"
          title="Start a new BANTAI session"
          className="hidden sm:flex rail-wiggle relative group w-9 h-9 items-center justify-center overflow-hidden bg-transparent border-0"
        >
          <AutoEmblem variant="full" size={28} alt="BANTAI brand logo" className="border-0" />
        </button>

        <div className="relative flex flex-row sm:flex-col items-center gap-1.5 sm:gap-2">
          {activeNavIdx >= 0 && (
            <span
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute -left-[7px] top-[8px] w-[3px] h-5 rounded-full bg-[var(--bt-shell-green,#a6e275)] shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.6)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translate3d(0, ${activeNavIdx * 44}px, 0)` }}
            />
          )}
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
                  data-pop={popItemId === item.id ? 'true' : undefined}
                  onClick={() => {
                    triggerPop(item.id);
                    setActiveView(item.id);
                  }}
                  onFocus={() => setHoveredItem(item.id)}
                  onBlur={() => setHoveredItem(null)}
                  aria-label={item.ariaLabel}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${item.animClass} group w-9 h-9 rounded-lg flex items-center justify-center transition-all duration-200 active:scale-90 relative ${
                    isActive
                      ? 'bg-black/[0.07] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] border border-[var(--bt-shell-line,#ffffff14)] shadow-[0_0_14px_rgb(var(--bt-shell-accent-rgb)/0.2)]'
                      : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon size={18} />
                </button>

                {hoveredItem === item.id && (
                  <div
                    role="tooltip"
                    className="animate-panel-swap hidden sm:block absolute left-full ml-3 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-[#0c0d10] text-[var(--bt-shell-green,#a6e275)] text-xs font-semibold border border-[#ffffff14] shadow-[0_8px_24px_rgba(0,0,0,0.65)] pointer-events-none whitespace-nowrap z-50"
                  >
                    {item.label}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showRailProfileTrigger ? (
        <div className="relative">
          <button
            ref={profileBtnRef}
            type="button"
            onClick={() => setShowProfileMenu(prev => !prev)}
            aria-expanded={showProfileMenu}
            aria-haspopup="menu"
            aria-label="User Profile"
            className="w-9 h-9 rounded-lg bg-[var(--bt-shell-card,#0d0e11)] border border-[var(--bt-shell-line,#ffffff14)] flex items-center justify-center text-xs font-mono font-bold text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)] transition-colors"
          >
            {user?.name?.trim()?.[0]?.toUpperCase() ? (
              <span className="font-display text-xs font-bold text-[var(--bt-shell-green,#a6e275)]">
                {user.name.trim()[0].toUpperCase()}
              </span>
            ) : (
              <User size={16} />
            )}
          </button>

          {showProfileMenu && (
            <UserAccountMenu
              placement="rail"
              menuRef={profileMenuRef}
              onClose={() => setShowProfileMenu(false)}
            />
          )}
        </div>
      ) : (
        <div className="hidden sm:block w-9 h-9" aria-hidden="true" />
      )}
    </nav>
  );
}

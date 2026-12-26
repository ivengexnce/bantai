'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { useToast } from '../ui/ToastProvider';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SidebarUserFooter } from './SidebarUserFooter';
import { PERSONAS } from '../chat/BantaiExtrasViews';
import { LIBRARY_CREATORS, LibraryTabId, LibraryTypeFilter } from '../chat/LibraryView';
import type { MemoryCategory } from '@bantai/shared';
import {
  Plus,
  Search,
  FolderKanban,
  Library,
  Code2,
  Compass,
  Bot,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Star,
  Trash2,
  Plug,
  Archive,
  SlidersHorizontal,
  Check,
  Sparkles,
  Link2,
  BookOpen,
  ListChecks,
  Upload,
  Zap,
  UserCheck
} from 'lucide-react';

export const PINNED_CHATS_KEY = 'bantai_pinned_chats';

const EXPLORE_SIDEBAR_CATEGORIES = [
  'Code',
  'AI models & agents',
  'Databases',
  'Files & documents',
  'Designs & media',
  'Email & messages',
  'Engineering',
  'Notes & memory'
] as const;

const MEMORY_SIDEBAR_CATEGORIES: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'preference', label: 'Preference' },
  { id: 'fact', label: 'Fact' },
  { id: 'project', label: 'Project' },
  { id: 'goal', label: 'Goal' },
  { id: 'instruction', label: 'Instruction' }
];

const SIDEBAR_PRESET_GOALS: Array<{ label: string; goal: string }> = [
  { label: 'Checklist & reminder', goal: 'Create a checklist task for weekly review and schedule a reminder' },
  { label: 'Team catch-up', goal: 'Schedule a team catch-up meeting on my calendar for tomorrow' },
  { label: 'Status email draft', goal: 'Draft an email status update to team@bantai.local summarizing my progress' },
  { label: 'Uptime calculation', goal: 'Calculate service uptime for 43200 minutes minus 12 minutes downtime' }
];

export function readPinnedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PINNED_CHATS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function WorkspaceSidebar() {
  const {
    activeView,
    setActiveView,
    appsTab,
    setAppsTab,
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    personalityMode,
    setPersonalityMode,
    setPrefillPrompt,
    bantaiPersona,
    setBantaiPersona,
    resolvedSkills,
    savedPlugins,
    togglePinConversation,
    toggleArchiveConversation
  } = useApp();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [chatsOpen, setChatsOpen] = useState(true);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [groupBy, setGroupBy] = useState<'none' | 'mode'>('none');
  const [sortBy, setSortBy] = useState<'activity' | 'title'>('activity');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => readPinnedIds());
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  const [deletingConv, setDeletingConv] = useState(false);

  const [appsState, setAppsState] = useState<{
    directoryFilter: 'all' | 'connectors' | 'skills';
    selectedCategory: string | null;
    onlyActive: boolean;
  }>({ directoryFilter: 'all', selectedCategory: null, onlyActive: false });

  const [workspaceState, setWorkspaceState] = useState<{
    section: 'notes' | 'actions';
    categoryFilter: MemoryCategory | 'all';
    activeCount: number;
    docsCount: number;
    plansCount: number;
  }>({ section: 'notes', categoryFilter: 'all', activeCount: 0, docsCount: 0, plansCount: 0 });

  const [libraryState, setLibraryState] = useState<{
    tab: LibraryTabId;
    typeFilter: LibraryTypeFilter;
    artifactsCount: number;
    chatsCount: number;
  }>({ tab: 'artifacts', typeFilter: 'all', artifactsCount: 0, chatsCount: 0 });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setOpen(true);
    }
    const onToggle = () => setOpen(o => !o);
    const onFocusThreadSearch = () => {
      setOpen(true);
      setTimeout(() => searchInputRef.current?.focus(), 60);
    };
    const onPinnedSync = () => setPinnedIds(readPinnedIds());
    const onAppsState = (e: Event) => {
      const detail = (e as CustomEvent<typeof appsState>).detail;
      if (detail) setAppsState(detail);
    };
    const onWorkspaceState = (e: Event) => {
      const detail = (e as CustomEvent<typeof workspaceState>).detail;
      if (detail) setWorkspaceState(detail);
    };
    const onLibraryState = (e: Event) => {
      const detail = (e as CustomEvent<typeof libraryState>).detail;
      if (detail) setLibraryState(detail);
    };

    window.addEventListener('bantai:toggle-sidebar', onToggle);
    window.addEventListener('bantai:focus-chat-search', onFocusThreadSearch);
    window.addEventListener('bantai:pinned-updated', onPinnedSync);
    window.addEventListener('bantai:apps-state', onAppsState);
    window.addEventListener('bantai:workspace-state', onWorkspaceState);
    window.addEventListener('bantai:library-state', onLibraryState);
    return () => {
      window.removeEventListener('bantai:toggle-sidebar', onToggle);
      window.removeEventListener('bantai:focus-chat-search', onFocusThreadSearch);
      window.removeEventListener('bantai:pinned-updated', onPinnedSync);
      window.removeEventListener('bantai:apps-state', onAppsState);
      window.removeEventListener('bantai:workspace-state', onWorkspaceState);
      window.removeEventListener('bantai:library-state', onLibraryState);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('bantai:sidebar-visibility', { detail: { open } }));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && typeof window !== 'undefined' && window.innerWidth < 768) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open]);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [filterMenuOpen]);

  const closeMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setOpen(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setPrefillPrompt('');
    setActiveView('chat');
    window.dispatchEvent(new Event('bantai:new-chat'));
    closeMobile();
  };

  const handleTogglePin = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const next = pinnedIds.includes(id) ? pinnedIds.filter(p => p !== id) : [id, ...pinnedIds];
    setPinnedIds(next);
    try {
      window.localStorage.setItem(PINNED_CHATS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event('bantai:pinned-updated'));
    } catch {
    }
    await togglePinConversation(id);
  };

  const handleDeleteRequest = (e: React.MouseEvent, id: string, title?: string) => {
    e.stopPropagation();
    setPendingDelete({ id, title: title?.trim() || 'New Chat' });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const { id } = pendingDelete;
    setDeletingConv(true);
    try {
      await api.deleteConversation(id);
      setConversations(prev => prev.filter(c => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
      setPendingDelete(null);
      showToast({ title: 'Conversation deleted', variant: 'info', durationMs: 2400 });
    } catch (err) {
      showToast({ title: (err as Error).message || 'Could not delete conversation', variant: 'error' });
    } finally {
      setDeletingConv(false);
    }
  };

  const selectConversation = (id: string) => {
    setActiveConversationId(id);
    setActiveView('chat');
    closeMobile();
  };

  const dispatchAppsControl = (detail: Record<string, unknown>) => {
    window.dispatchEvent(new CustomEvent('bantai:apps-control', { detail }));
    closeMobile();
  };

  const dispatchWorkspaceControl = (detail: Record<string, unknown>) => {
    window.dispatchEvent(new CustomEvent('bantai:workspace-control', { detail }));
    closeMobile();
  };

  const dispatchLibraryControl = (detail: Record<string, unknown>) => {
    window.dispatchEvent(new CustomEvent('bantai:library-control', { detail }));
    closeMobile();
  };

  const isCodeMode = personalityMode === 'developer';
  const filtered = conversations
    .filter(c => (c.title || 'New Chat').toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'title') {
        return (a.title || 'New Chat').localeCompare(b.title || 'New Chat');
      }
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });
  const pinnedConvs = filtered.filter(c => Boolean(c.isPinned) || pinnedIds.includes(c.id));
  const unpinnedConvs = filtered.filter(c => !(Boolean(c.isPinned) || pinnedIds.includes(c.id)));
  const groupedModes = groupBy === 'mode'
    ? Array.from(new Set(unpinnedConvs.map(c => c.personalityMode || 'balanced')))
    : [];
  const onboardingPct = conversations.some(c => c.title && c.title !== 'New Chat') ? 100 : 8;
  const activeSkillsCount = resolvedSkills.filter(s => s.enabled).length;

  const renderThreadRow = (conv: (typeof conversations)[number]) => {
    const isActive = activeView === 'chat' && conv.id === activeConversationId;
    const isPinned = Boolean(conv.isPinned) || pinnedIds.includes(conv.id);
    return (
      <div
        key={conv.id}
        className={`bittu-side-row group relative flex items-center justify-between gap-1 rounded-[10px] ${
          isActive
            ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-text,#f2f4f2)]'
            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
            isActive ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0 group-hover:h-3/5 group-hover:shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]'
          }`}
        />
        <button
          type="button"
          onClick={() => selectConversation(conv.id)}
          className="flex-1 min-w-0 min-h-[38px] flex items-center gap-2 pl-3 pr-1 py-1.5 text-left rounded-lg"
        >
          <MessageSquare
            size={13}
            className={isActive ? 'text-[var(--bt-shell-green,#a6e275)] shrink-0' : 'text-[var(--bt-shell-mute,#8f9994)] shrink-0'}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{conv.title || 'New Chat'}</p>
            <p className="text-[10px] font-mono truncate text-[var(--bt-shell-mute,#8f9994)]">
              {conv.personalityMode} · {conv.modelId || 'lite'}
            </p>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={e => handleTogglePin(e, conv.id)}
            aria-label={isPinned ? `Unpin ${conv.title || 'chat'}` : `Pin ${conv.title || 'chat'}`}
            aria-pressed={isPinned}
            className={`min-h-[36px] min-w-[30px] inline-flex items-center justify-center rounded-lg transition-all ${
              isPinned
                ? 'opacity-100 text-[#f5c52c]'
                : 'opacity-40 lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[var(--bt-shell-mute,#8f9994)] hover:text-[#f5c52c]'
            }`}
          >
            <Star size={12} fill={isPinned ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              toggleArchiveConversation(conv.id, true);
              showToast({ title: 'Chat archived', description: 'Restore anytime in Settings → Archived', variant: 'info', durationMs: 2400 });
            }}
            aria-label={`Archive ${conv.title || 'chat'}`}
            title="Archive chat"
            className="min-h-[34px] min-w-[26px] inline-flex items-center justify-center rounded-lg opacity-40 lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-green,#a6e275)] transition-all"
          >
            <Archive size={11} />
          </button>

          <button
            type="button"
            onClick={e => handleDeleteRequest(e, conv.id, conv.title)}
            aria-label={`Delete conversation ${conv.title || conv.id}`}
            title="Delete chat"
            className="min-h-[36px] min-w-[30px] inline-flex items-center justify-center rounded-lg transition-all shrink-0 opacity-40 lg:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[var(--bt-shell-mute,#8f9994)] hover:bg-[#ef4444]/15 hover:text-[#ef4444]"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {open && (
        <div
          className="md:hidden fixed inset-0 bg-black/60 z-20 transition-opacity duration-200"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Conversation history"
        aria-hidden={!open}
        className={`bittu-side-tint fixed md:static top-[48px] sm:top-0 bottom-14 sm:bottom-0 md:top-auto md:bottom-auto left-0 sm:left-[50px] md:left-auto border-r border-[var(--bt-shell-line,#ffffff14)] flex flex-col shrink-0 z-30 md:h-full text-[var(--bt-shell-text,#f2f4f2)] shadow-2xl md:shadow-none transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open
            ? 'w-[253px] max-w-[calc(100vw-3.5rem)] translate-x-0 opacity-100 visible'
            : 'w-[253px] md:w-0 -translate-x-full md:translate-x-0 opacity-0 md:overflow-hidden md:border-r-0 pointer-events-none invisible'
        }`}
      >
        {/* Top Anchored Header: Brand + New Chat + Global Search */}
        <div className="p-3 border-b border-[var(--bt-shell-line,#ffffff14)] space-y-2 shrink-0">
          <div className="flex items-center justify-between px-1 pb-0.5">
            <span className="bittu-brand-sheen font-display text-[17px] font-bold tracking-tight">
              ✦ Bantai
            </span>
            <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">Ctrl+K</span>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            className="bittu-new-chat w-full min-h-[38px] py-1.5 px-3 rounded-xl text-[var(--bt-shell-text,#f2f4f2)] text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
          >
            <Plus size={14} className="text-[var(--bt-shell-green,#a6e275)]" />
            <span>New chat</span>
          </button>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('bantai:open-command-palette'))}
            className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] text-[var(--bt-shell-text,#f2f4f2)] text-xs font-medium flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2.5">
              <Search size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
              <span>Search</span>
            </span>
            <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">Ctrl+Shift+K</span>
          </button>
        </div>

        {/* Dedicated Contextual Sidebar Panel Per Main Rail Icon */}
        <div key={activeView} className="bittu-sidebar-swap flex-1 overflow-y-auto overflow-x-hidden flex flex-col">
          {activeView === 'personas' && (
            <div className="p-2.5 space-y-3 bittu-sidebar-stagger">
              <div className="px-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Persona Studio
                </span>
                <span className="text-[10px] font-semibold text-[var(--bt-shell-green,#a6e275)]">
                  {PERSONAS.length} styles
                </span>
              </div>

              <div className="space-y-1">
                {PERSONAS.map(p => {
                  const selected = bantaiPersona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setBantaiPersona(p.id);
                        showToast({ title: `${p.title} persona active`, description: p.subtitle, variant: 'success', durationMs: 1800 });
                        closeMobile();
                      }}
                      className={`bittu-side-row w-full px-3 py-2 rounded-xl border text-left transition-all ${
                        selected
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-text,#f2f4f2)]'
                          : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.04] text-[var(--bt-shell-text,#f2f4f2)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                          selected ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{p.title}</span>
                        {selected && <Check size={12} className="text-[var(--bt-shell-green,#a6e275)] shrink-0" />}
                      </div>
                      <p className="text-[10px] text-[var(--bt-shell-mute,#8f9994)] truncate mt-0.5">{p.badge}</p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new Event('bantai:focus-persona-bio'));
                    closeMobile();
                  }}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2"
                >
                  <UserCheck size={13} className="text-[var(--bt-shell-mute,#8f9994)]" />
                  <span>About you bio</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-green,#a6e275)] font-semibold flex items-center gap-2"
                >
                  <Sparkles size={13} />
                  <span>Test in new chat</span>
                </button>
              </div>
            </div>
          )}

          {activeView === 'apps' && (
            <div className="p-2.5 space-y-3 bittu-sidebar-stagger">
              <div className="px-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Explore &amp; Plugins
                </span>
                <span className="text-[10px] font-semibold text-[var(--bt-shell-green,#a6e275)]">
                  {activeSkillsCount} active
                </span>
              </div>

              <div className="space-y-0.5 text-xs">
                {[
                  { id: 'tools', label: 'Discover', icon: Compass, badge: 'Beta' },
                  { id: 'plugins', label: 'Plugins', icon: Plug, badge: savedPlugins.length > 0 ? `${savedPlugins.length}` : null },
                  { id: 'skills', label: 'Skill Dojo', icon: Zap, badge: `${activeSkillsCount}` }
                ].map(item => {
                  const Icon = item.icon;
                  const active = appsTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => dispatchAppsControl({ action: 'tab', tab: item.id })}
                      className={`bittu-side-row w-full min-h-[36px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                          active ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                        }`}
                      />
                      <span className="flex items-center gap-2.5">
                        <Icon size={14} className={active ? 'text-[var(--bt-shell-green,#a6e275)]' : 'text-[var(--bt-shell-mute,#8f9994)]'} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-black/[0.07] dark:bg-white/[0.08] font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1 text-xs">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Skill Actions
                </p>
                <button
                  type="button"
                  onClick={() => dispatchAppsControl({ action: 'create-skill' })}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2"
                >
                  <Plus size={13} className="text-[var(--bt-shell-green,#a6e275)]" />
                  <span>Create custom skill</span>
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAppsControl({ action: 'import-skill' })}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2"
                >
                  <Link2 size={13} className="text-[#a78bfa]" />
                  <span>Import from URL / GitHub</span>
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1.5">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Directory Filters
                </p>
                <div className="flex flex-wrap gap-1 px-1">
                  {([
                    ['all', 'All'],
                    ['connectors', 'Connectors'],
                    ['skills', 'Skills']
                  ] as const).map(([key, label]) => {
                    const active = appsTab !== 'tools' && appsState.directoryFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => dispatchAppsControl({ action: 'filter', filter: key })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.18)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Categories
                </p>
                <div className="space-y-0.5 text-xs">
                  {EXPLORE_SIDEBAR_CATEGORIES.map(cat => {
                    const active = appsTab !== 'tools' && appsState.selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => dispatchAppsControl({ action: 'category', category: cat })}
                        className={`bittu-side-row w-full px-2.5 py-1.5 rounded-lg text-left truncate transition-colors ${
                          active
                            ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                            : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeView === 'workspace' && (
            <div className="p-2.5 space-y-3 bittu-sidebar-stagger">
              <div className="px-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Vault &amp; Actions
                </span>
                <span className="text-[10px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                  {workspaceState.activeCount} notes
                </span>
              </div>

              <div className="space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => dispatchWorkspaceControl({ action: 'section', section: 'notes' })}
                  className={`bittu-side-row w-full min-h-[36px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                    workspaceState.section === 'notes'
                      ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                      workspaceState.section === 'notes' ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                    }`}
                  />
                  <span className="flex items-center gap-2">
                    <BookOpen size={14} />
                    <span>Notes &amp; Docs</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">
                    {workspaceState.docsCount} docs
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => dispatchWorkspaceControl({ action: 'section', section: 'actions' })}
                  className={`bittu-side-row w-full min-h-[36px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                    workspaceState.section === 'actions'
                      ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                      workspaceState.section === 'actions' ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                    }`}
                  />
                  <span className="flex items-center gap-2">
                    <ListChecks size={14} />
                    <span>Agent Actions</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">
                    {workspaceState.plansCount}
                  </span>
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1 text-xs">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Vault Quick Actions
                </p>
                <button
                  type="button"
                  onClick={() => dispatchWorkspaceControl({ action: 'add-memory' })}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2"
                >
                  <Plus size={13} className="text-[var(--bt-shell-green,#a6e275)]" />
                  <span>Add memory note</span>
                </button>
                <button
                  type="button"
                  onClick={() => dispatchWorkspaceControl({ action: 'upload-doc' })}
                  className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2"
                >
                  <Upload size={13} className="text-[#ffb800]" />
                  <span>Upload PDF / MD</span>
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1.5">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Memory Category
                </p>
                <div className="flex flex-wrap gap-1 px-1">
                  {MEMORY_SIDEBAR_CATEGORIES.map(cat => {
                    const active = workspaceState.categoryFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => dispatchWorkspaceControl({ action: 'filter-category', category: cat.id })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.18)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Preset Agent Goals
                </p>
                <div className="space-y-0.5 text-xs">
                  {SIDEBAR_PRESET_GOALS.map(item => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => dispatchWorkspaceControl({ action: 'preset-goal', goal: item.goal })}
                      className="bittu-side-row w-full px-2.5 py-1.5 rounded-lg text-left truncate text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeView === 'library' && (
            <div className="p-2.5 space-y-3 bittu-sidebar-stagger">
              <div className="px-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Library Vault
                </span>
                <span className="text-[10px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                  {libraryState.artifactsCount} items
                </span>
              </div>

              <div className="space-y-0.5 text-xs">
                {([
                  { id: 'recents', label: 'Recents', badge: null },
                  { id: 'artifacts', label: 'Artifacts', badge: `${libraryState.artifactsCount}` },
                  { id: 'chats', label: 'Chats', badge: `${libraryState.chatsCount}` }
                ] as const).map(item => {
                  const active = libraryState.tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => dispatchLibraryControl({ action: 'tab', tab: item.id })}
                      className={`bittu-side-row w-full min-h-[36px] px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                          active ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                        }`}
                      />
                      <span className="flex items-center gap-2">
                        <Library size={14} />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && (
                        <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1 text-xs">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Make Something New
                </p>
                {LIBRARY_CREATORS.map(c => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => dispatchLibraryControl({ action: 'creator', creatorId: c.id })}
                      className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5"
                    >
                      <Icon size={13} style={{ color: c.iconColor }} />
                      <span>{c.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-1.5">
                <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                  Artifact Type
                </p>
                <div className="flex flex-wrap gap-1 px-1">
                  {(['all', 'code', 'docs', 'sheets', 'design'] as const).map(t => {
                    const active = libraryState.typeFilter === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => dispatchLibraryControl({ action: 'type', type: t })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                          active
                            ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.18)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeView === 'chat' && (
            <>
              <div className="p-3 pb-2 border-b border-[var(--bt-shell-line,#ffffff14)] space-y-2 bittu-sidebar-stagger">
                <nav aria-label="Workspace quick shortcuts" className="space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      closeMobile();
                      window.dispatchEvent(new Event('bantai:open-projects'));
                    }}
                    className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5 transition-colors"
                  >
                    <FolderKanban size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
                    <span>Projects</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('library');
                      closeMobile();
                    }}
                    className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5 transition-colors"
                  >
                    <Library size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
                    <span>Your library</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPersonalityMode('developer');
                      setActiveView('chat');
                      closeMobile();
                    }}
                    className={`bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] font-medium flex items-center gap-2.5 transition-colors ${
                      isCodeMode ? 'text-[var(--bt-shell-green,#a6e275)]' : 'text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    <Code2 size={14} className={isCodeMode ? 'text-[var(--bt-shell-green,#a6e275)]' : 'text-[var(--bt-shell-mute,#8f9994)]'} />
                    <span>Code</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAppsTab('tools');
                      setActiveView('apps');
                      closeMobile();
                    }}
                    className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5 transition-colors"
                  >
                    <Compass size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
                    <span>Explore</span>
                    <span className="px-2 py-0.5 rounded-full bg-black/[0.07] dark:bg-white/[0.08] text-[10px] font-semibold text-[var(--bt-shell-mute,#8f9994)]">
                      Beta
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAppsTab('skills');
                      setActiveView('apps');
                      closeMobile();
                    }}
                    className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5 transition-colors"
                  >
                    <Plug size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
                    <span>Add-ons</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('personas');
                      closeMobile();
                    }}
                    className="bittu-side-row w-full min-h-[34px] px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-[var(--bt-shell-text,#f2f4f2)] font-medium flex items-center gap-2.5 transition-colors"
                  >
                    <Bot size={14} className="text-[var(--bt-shell-mute,#8f9994)]" />
                    <span>Your Bantai</span>
                  </button>
                </nav>

                <div className="relative pt-1">
                  <Search size={13} className="absolute left-2.5 top-[calc(50%+2px)] -translate-y-1/2 text-[var(--bt-shell-mute,#8f9994)]" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter chats..."
                    aria-label="Search conversation history"
                    className="w-full min-h-[34px] bg-black/[0.03] dark:bg-white/[0.04] border border-[var(--bt-shell-line,#ffffff14)] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[var(--bt-shell-text,#f2f4f2)] placeholder-[var(--bt-shell-mute,#8f9994)] focus:outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-3">
                {pinnedConvs.length > 0 && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setPinnedOpen(p => !p)}
                      aria-expanded={pinnedOpen}
                      className="w-full flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
                    >
                      <span>Pinned</span>
                      {pinnedOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    {pinnedOpen && <div className="space-y-0.5">{pinnedConvs.map(renderThreadRow)}</div>}
                  </div>
                )}

                <div className="space-y-1">
                  <div ref={filterMenuRef} className="relative flex items-center justify-between gap-1 px-1">
                    <button
                      type="button"
                      onClick={() => setChatsOpen(c => !c)}
                      aria-expanded={chatsOpen}
                      className="flex items-center gap-1.5 px-1 py-1 text-[11px] font-semibold text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
                    >
                      <span>Chats and tasks</span>
                      {chatsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFilterMenuOpen(v => !v)}
                      aria-haspopup="menu"
                      aria-expanded={filterMenuOpen}
                      aria-label="Filter and sort chats"
                      title="Group and sort chats"
                      className={`p-1.5 rounded-lg transition-colors ${
                        filterMenuOpen || groupBy !== 'none' || sortBy !== 'activity'
                          ? 'bg-black/[0.07] dark:bg-white/[0.1] text-[var(--bt-shell-text,#f2f4f2)]'
                          : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <SlidersHorizontal size={12} />
                    </button>

                    {filterMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Group and sort chats"
                        className="animate-panel-swap absolute right-0 top-full mt-1 w-52 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#0c0e0f)] shadow-[0_18px_45px_rgba(0,0,0,0.6)] p-1.5 z-40 text-xs text-[var(--bt-shell-text,#f2f4f2)] space-y-1"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setGroupBy(g => (g === 'none' ? 'mode' : 'none'))}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
                        >
                          <span className="font-medium">Group by</span>
                          <span className="inline-flex items-center gap-1 text-[var(--bt-shell-mute,#8f9994)]">
                            <span>{groupBy === 'none' ? 'None' : 'Mode'}</span>
                            <ChevronRight size={12} />
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => setSortBy(s => (s === 'activity' ? 'title' : 'activity'))}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
                        >
                          <span className="font-medium">Sort by</span>
                          <span className="inline-flex items-center gap-1 text-[var(--bt-shell-mute,#8f9994)]">
                            <span>{sortBy === 'activity' ? 'Last activity' : 'Title A–Z'}</span>
                            <Check size={12} className="text-[#a6e275]" />
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {chatsOpen && (
                    <div className="space-y-0.5">
                      {unpinnedConvs.length === 0 && pinnedConvs.length === 0 ? (
                        <div className="text-center py-5 px-3 space-y-2">
                          <p className="text-xs text-[var(--bt-shell-mute,#8f9994)]">
                            {searchQuery.trim()
                              ? `No chats match "${searchQuery.trim()}".`
                              : 'No chats yet. Start one!'}
                          </p>
                          {searchQuery.trim() && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.05] text-xs font-semibold"
                            >
                              Clear filter
                            </button>
                          )}
                        </div>
                      ) : groupBy === 'mode' ? (
                        groupedModes.map(modeKey => (
                          <div key={modeKey} className="space-y-0.5 pt-1">
                            <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                              {modeKey}
                            </p>
                            {unpinnedConvs
                              .filter(c => (c.personalityMode || 'balanced') === modeKey)
                              .map(renderThreadRow)}
                          </div>
                        ))
                      ) : (
                        unpinnedConvs.map(renderThreadRow)
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <SidebarUserFooter
          showOnboarding={activeView === 'chat'}
          onboardingPct={onboardingPct}
          onNavigate={closeMobile}
        />
      </aside>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete chat?"
        description={
          pendingDelete ? (
            <>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                &ldquo;{pendingDelete.title}&rdquo;
              </span>
              ? All messages in this conversation will be permanently removed.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Delete chat"
        cancelLabel="Cancel"
        busy={deletingConv}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}

'use client';

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { readPinnedIds } from './WorkspaceSidebar';
import { AgentExecutionPlan, FirestoreKnowledgeDoc, FirestoreMemory } from '@bantai/shared';
import {
  Search,
  X,
  MessageSquare,
  Star,
  FileText,
  Bookmark,
  ListChecks,
  Sparkles,
  Code2,
  Bot,
  Settings,
  Plus,
  LayoutGrid
} from 'lucide-react';

type PaletteFilterTab = 'all' | 'chats' | 'projects' | 'code' | 'notes' | 'docs' | 'tasks' | 'apps';

const FILTER_TABS: Array<{ id: PaletteFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'chats', label: 'Chats' },
  { id: 'projects', label: 'Projects' },
  { id: 'code', label: 'Code' },
  { id: 'notes', label: 'Notes' },
  { id: 'docs', label: 'Docs' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'apps', label: 'Apps' }
];

interface PaletteItem {
  id: string;
  group: 'Pinned' | 'Recents' | 'Notes & Docs' | 'Actions';
  category: Exclude<PaletteFilterTab, 'all'>;
  title: string;
  subtitle?: string;
  composeText: string;
  icon: 'pin' | 'chat' | 'note' | 'doc' | 'task' | 'app' | 'code' | 'bot' | 'settings' | 'new';
  onOpen: () => void;
}

const STATIC_APPS: Array<{ title: string; subtitle: string; prompt: string }> = [
  { title: 'Code fixer', subtitle: 'Find and fix bugs in your code', prompt: 'Debug this code: ' },
  { title: 'Quiz maker', subtitle: 'Generate 5 practice questions', prompt: 'Quiz me with 5 questions on ' },
  { title: 'Study planner', subtitle: 'Build a structured 7-day plan', prompt: 'Make a 7-day study plan for ' },
  { title: 'Translator', subtitle: 'Translate cleanly into Hindi', prompt: 'Translate into Hindi: ' },
  { title: 'Email writer', subtitle: 'Draft concise polite replies', prompt: 'Draft a polite email about ' },
  { title: 'Resume check', subtitle: 'Audit formatting & bullet clarity', prompt: 'Review my resume text and suggest fixes: ' }
];

export function CommandPaletteModal() {
  const {
    conversations,
    projects,
    toggleActiveProject,
    setActiveConversationId,
    setActiveView,
    setPersonalityMode,
    setPrefillPrompt
  } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<PaletteFilterTab>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const [memories, setMemories] = useState<FirestoreMemory[]>([]);
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([]);
  const [plans, setPlans] = useState<AgentExecutionPlan[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const openModal = useCallback(() => {
    setPinnedIds(readPinnedIds());
    setQuery('');
    setActiveTab('all');
    setSelectedIdx(0);
    setIsOpen(true);
    api.getMemories().then(list => setMemories(Array.isArray(list) ? list : [])).catch(() => {});
    api.getKnowledgeDocs().then(list => setDocs(Array.isArray(list) ? list : [])).catch(() => {});
    api.listAgentPlans().then(list => setPlans(Array.isArray(list) ? list : [])).catch(() => {});
  }, []);

  useEffect(() => {
    const onOpenEvent = () => openModal();
    window.addEventListener('bantai:open-command-palette', onOpenEvent);
    return () => window.removeEventListener('bantai:open-command-palette', onOpenEvent);
  }, [openModal]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const jumpWorkspace = useCallback(
    (tab: 'notes' | 'actions', focusDocs = false) => {
      try {
        window.sessionStorage.setItem('bantai_target_workspace_tab', JSON.stringify({ tab, focusDocs }));
      } catch {
      }
      setActiveView('workspace');
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('bantai:open-workspace-tab', { detail: { tab, focusDocs } }));
      }, 40);
      setIsOpen(false);
    },
    [setActiveView]
  );

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    for (const c of conversations) {
      const isPinned = Boolean(c.isPinned) || pinnedIds.includes(c.id);
      const title = c.title || 'New Chat';
      items.push({
        id: `conv-${c.id}`,
        group: isPinned ? 'Pinned' : 'Recents',
        category: c.personalityMode === 'developer' ? 'code' : 'chats',
        title,
        subtitle: `${c.personalityMode} · ${c.modelId || 'lite'}`,
        composeText: title,
        icon: isPinned ? 'pin' : c.personalityMode === 'developer' ? 'code' : 'chat',
        onOpen: () => {
          setActiveConversationId(c.id);
          setActiveView('chat');
          setIsOpen(false);
        }
      });
    }

    for (const proj of projects) {
      items.push({
        id: `proj-${proj}`,
        group: 'Actions',
        category: 'projects',
        title: proj,
        subtitle: 'Project context · click to activate',
        composeText: `Working on project ${proj}: `,
        icon: 'app',
        onOpen: () => {
          toggleActiveProject(proj);
          setActiveView('chat');
          setIsOpen(false);
        }
      });
    }

    for (const plan of plans.slice(0, 6)) {
      items.push({
        id: `plan-${plan.planId}`,
        group: 'Recents',
        category: 'tasks',
        title: plan.goal,
        subtitle: `Task plan · ${plan.status}`,
        composeText: plan.goal,
        icon: 'task',
        onOpen: () => jumpWorkspace('actions', false)
      });
    }

    for (const mem of memories.slice(0, 12)) {
      items.push({
        id: `mem-${mem.id}`,
        group: 'Notes & Docs',
        category: 'notes',
        title: mem.content,
        subtitle: `Saved ${mem.category} note`,
        composeText: mem.content,
        icon: 'note',
        onOpen: () => jumpWorkspace('notes', false)
      });
    }

    for (const doc of docs.slice(0, 12)) {
      items.push({
        id: `doc-${doc.id}`,
        group: 'Notes & Docs',
        category: 'docs',
        title: doc.originalName,
        subtitle: `${doc.chunkCount} searchable sections`,
        composeText: `Summarize my uploaded document "${doc.originalName}": `,
        icon: 'doc',
        onOpen: () => jumpWorkspace('notes', true)
      });
    }

    items.push(
      {
        id: 'act-new',
        group: 'Actions',
        category: 'apps',
        title: 'New chat',
        subtitle: 'Start a fresh local conversation',
        composeText: '',
        icon: 'new',
        onOpen: () => {
          setActiveConversationId(null);
          setPrefillPrompt('');
          setActiveView('chat');
          setIsOpen(false);
        }
      },
      {
        id: 'act-code',
        group: 'Actions',
        category: 'apps',
        title: 'Switch to Code mode',
        subtitle: 'Developer debugging & TypeScript focus',
        composeText: 'Mera code debug karne mein help karo: ',
        icon: 'code',
        onOpen: () => {
          setPersonalityMode('developer');
          setActiveView('chat');
          setIsOpen(false);
        }
      },
      {
        id: 'act-personas',
        group: 'Actions',
        category: 'apps',
        title: 'Your Bantai Personas',
        subtitle: 'Pick Dost, Mentor, or Study buddy',
        composeText: '',
        icon: 'bot',
        onOpen: () => {
          setActiveView('personas');
          setIsOpen(false);
        }
      },
      {
        id: 'act-settings',
        group: 'Actions',
        category: 'apps',
        title: 'Open Settings',
        subtitle: 'General, Usage, Security & 2FA',
        composeText: '',
        icon: 'settings',
        onOpen: () => {
          setActiveView('settings');
          setIsOpen(false);
        }
      }
    );

    for (const app of STATIC_APPS) {
      items.push({
        id: `app-${app.title}`,
        group: 'Actions',
        category: 'apps',
        title: app.title,
        subtitle: app.subtitle,
        composeText: app.prompt,
        icon: 'app',
        onOpen: () => {
          setActiveConversationId(null);
          setPrefillPrompt(app.prompt);
          setActiveView('chat');
          setIsOpen(false);
        }
      });
    }

    return items;
  }, [
    conversations,
    projects,
    toggleActiveProject,
    pinnedIds,
    plans,
    memories,
    docs,
    setActiveConversationId,
    setActiveView,
    setPersonalityMode,
    setPrefillPrompt,
    jumpWorkspace
  ]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter(item => {
      if (activeTab !== 'all' && item.category !== activeTab) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q)
      );
    });
  }, [allItems, activeTab, query]);

  useEffect(() => {
    if (selectedIdx >= visibleItems.length) {
      setSelectedIdx(Math.max(0, visibleItems.length - 1));
    }
  }, [visibleItems.length, selectedIdx]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx(i => (visibleItems.length ? (i + 1) % visibleItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx(i => (visibleItems.length ? (i - 1 + visibleItems.length) % visibleItems.length : 0));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const inputEl = inputRef.current;
        const canCycle =
          !inputEl ||
          document.activeElement !== inputEl ||
          (e.key === 'ArrowRight' && inputEl.selectionStart === query.length) ||
          (e.key === 'ArrowLeft' && inputEl.selectionStart === 0);
        if (canCycle) {
          e.preventDefault();
          const idx = FILTER_TABS.findIndex(t => t.id === activeTab);
          const next =
            e.key === 'ArrowRight'
              ? (idx + 1) % FILTER_TABS.length
              : (idx - 1 + FILTER_TABS.length) % FILTER_TABS.length;
          setActiveTab(FILTER_TABS[next].id);
          setSelectedIdx(0);
        }
      } else if (e.key === 'Enter' && visibleItems[selectedIdx]) {
        e.preventDefault();
        visibleItems[selectedIdx].onOpen();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const item = visibleItems[selectedIdx];
        const draft = item?.composeText || query.trim() || item?.title || '';
        setActiveConversationId(null);
        setPrefillPrompt(draft);
        setActiveView('chat');
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, visibleItems, selectedIdx, activeTab, query, setActiveConversationId, setPrefillPrompt, setActiveView]);

  if (!isOpen) return null;

  const groups: Array<PaletteItem['group']> = ['Pinned', 'Recents', 'Notes & Docs', 'Actions'];

  const renderIcon = (kind: PaletteItem['icon']) => {
    switch (kind) {
      case 'pin':
        return <Star size={14} className="text-[#f5c52c]" fill="currentColor" />;
      case 'chat':
        return <MessageSquare size={14} className="text-[#2f6f1e] dark:text-[#84a96c]" />;
      case 'note':
        return <Bookmark size={14} className="text-[#8b6cf0]" />;
      case 'doc':
        return <FileText size={14} className="text-[#84a96c]" />;
      case 'task':
        return <ListChecks size={14} className="text-[#f5c52c]" />;
      case 'code':
        return <Code2 size={14} className="text-[#84a96c]" />;
      case 'bot':
        return <Bot size={14} className="text-[#a78bfa]" />;
      case 'settings':
        return <Settings size={14} className="text-[var(--bt-shell-mute,#96928a)]" />;
      case 'new':
        return <Plus size={14} className="text-[#84a96c]" />;
      default:
        return <LayoutGrid size={14} className="text-[#84a96c]" />;
    }
  };

  let flatCursor = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Search Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/60 backdrop-blur-sm animate-panel-swap"
      onClick={() => setIsOpen(false)}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[680px] rounded-2xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#191918)] text-[var(--bt-shell-text,#e2dfd7)] shadow-[0_28px_84px_rgba(0,0,0,0.72)] overflow-hidden"
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--bt-shell-line,#ffffff14)]">
          <Search size={17} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder="Search chats, notes, docs, tasks & apps..."
            aria-label="Search command palette"
            className="flex-1 bg-transparent border-0 outline-none text-sm text-[var(--bt-shell-text,#e2dfd7)] placeholder-[var(--bt-shell-mute,#96928a)]"
          />
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close search palette"
            className="w-8 h-8 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] flex items-center justify-center transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter search categories"
          className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[var(--bt-shell-line,#ffffff14)] overflow-x-auto text-xs"
        >
          {FILTER_TABS.map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedIdx(0);
                }}
                className={`px-3 py-1 rounded-lg font-medium shrink-0 transition-colors ${
                  active
                    ? 'bg-[#84a96c] text-[#0c1408] font-semibold'
                    : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Grouped Results */}
        <div ref={listRef} className="max-h-[400px] overflow-y-auto p-3 space-y-4">
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-[var(--bt-shell-mute,#96928a)]">
              <Sparkles size={18} className="mx-auto text-[#84a96c]" />
              <p>No matching results for &ldquo;{query.trim()}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveConversationId(null);
                  setPrefillPrompt(query.trim());
                  setActiveView('chat');
                  setIsOpen(false);
                }}
                className="bittu-send-btn px-4 py-1.5 rounded-full text-xs font-semibold"
              >
                Ask Bantai in a new chat
              </button>
            </div>
          ) : (
            groups.map(groupName => {
              const groupItems = visibleItems.filter(it => it.group === groupName);
              if (groupItems.length === 0) return null;
              return (
                <div key={groupName} className="space-y-1">
                  <div className="px-2.5 text-[11px] font-semibold text-[var(--bt-shell-mute,#96928a)]">
                    {groupName}
                  </div>
                  <div className="space-y-0.5">
                    {groupItems.map(item => {
                      flatCursor += 1;
                      const itemIndex = flatCursor;
                      const active = itemIndex === selectedIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setSelectedIdx(itemIndex)}
                          onClick={item.onOpen}
                          className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                            active
                              ? 'bg-black/[0.06] dark:bg-white/[0.09] text-[var(--bt-shell-text,#e2dfd7)]'
                              : 'text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="shrink-0">{renderIcon(item.icon)}</span>
                            <span className="font-medium truncate">{item.title}</span>
                          </div>
                          {item.subtitle && (
                            <span className="text-[11px] text-[var(--bt-shell-mute,#96928a)] shrink-0 truncate max-w-[190px]">
                              {item.subtitle}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Keyboard Hint Bar */}
        <div className="px-4 py-2.5 border-t border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.03] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bt-shell-mute,#96928a)]">
          <div className="flex flex-wrap items-center gap-3">
            <span><kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.08] dark:bg-white/[0.08] text-[var(--bt-shell-text,#e2dfd7)]">Esc</kbd> Close</span>
            <span><kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.08] dark:bg-white/[0.08] text-[var(--bt-shell-text,#e2dfd7)]">← →</kbd> Change type</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span><kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.08] dark:bg-white/[0.08] text-[var(--bt-shell-text,#e2dfd7)]">↑ ↓</kbd> Navigate</span>
            <span><kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.08] dark:bg-white/[0.08] text-[var(--bt-shell-text,#e2dfd7)]">↵</kbd> Open</span>
            <span><kbd className="font-mono px-1.5 py-0.5 rounded bg-black/[0.08] dark:bg-white/[0.08] text-[var(--bt-shell-text,#e2dfd7)]">Tab</kbd> Compose</span>
          </div>
        </div>
      </div>
    </div>
  );
}


'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';
import { FirestoreKnowledgeDoc } from '@bantai/shared';
import {
  Check,
  ChevronDown,
  Copy,
  FileText,
  LayoutGrid,
  List,
  ListFilter,
  MessageSquare,
  Palette,
  PanelLeft,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Shapes,
  Sparkles,
  Table2,
  LucideIcon
} from 'lucide-react';

export type LibraryTabId = 'recents' | 'artifacts' | 'chats';
export type LibraryTypeFilter = 'all' | 'code' | 'docs' | 'slides' | 'sheets' | 'design' | 'whiteboard';

interface CreatorTile {
  id: Exclude<LibraryTypeFilter, 'all' | 'code'>;
  label: string;
  bg: string;
  border: string;
  iconColor: string;
  icon: LucideIcon;
  codeMode?: boolean;
  prompt: string;
  hintKind: 'wave' | 'slide' | 'grid' | 'frame' | 'diagram';
}

export const LIBRARY_CREATORS: CreatorTile[] = [
  {
    id: 'docs',
    label: 'Docs',
    bg: '#143d73',
    border: 'rgba(125, 211, 252, 0.22)',
    iconColor: '#93c5fd',
    icon: FileText,
    prompt: 'Write a structured, well-formatted document with clear headings and executive summary about: ',
    hintKind: 'wave'
  },
  {
    id: 'slides',
    label: 'Slides',
    bg: '#5c2810',
    border: 'rgba(253, 186, 116, 0.22)',
    iconColor: '#fdba74',
    icon: Presentation,
    prompt: 'Create a 7-slide presentation outline with slide titles, crisp bullet points, and speaker notes for: ',
    hintKind: 'slide'
  },
  {
    id: 'sheets',
    label: 'Sheets',
    bg: '#144720',
    border: 'rgba(134, 239, 172, 0.22)',
    iconColor: '#86efac',
    icon: Table2,
    prompt: 'Generate a structured markdown comparison table and CSV dataset with clear columns for: ',
    hintKind: 'grid'
  },
  {
    id: 'design',
    label: 'Design',
    bg: '#382373',
    border: 'rgba(196, 181, 253, 0.24)',
    iconColor: '#c4b5fd',
    icon: Palette,
    codeMode: true,
    prompt: 'Design an accessible, modern React + Tailwind UI component with clean visual hierarchy for: ',
    hintKind: 'frame'
  },
  {
    id: 'whiteboard',
    label: 'Whiteboard',
    bg: '#5c1938',
    border: 'rgba(249, 168, 212, 0.22)',
    iconColor: '#f9a8d4',
    icon: Shapes,
    prompt: 'Sketch a visual architecture / step-by-step Mermaid flowchart diagram and explanation for: ',
    hintKind: 'diagram'
  }
];

interface ExtractedSnippet {
  id: string;
  convId: string;
  convTitle: string;
  lang: string;
  kind: Exclude<LibraryTypeFilter, 'all'>;
  code: string;
  timestamp: string;
}

function classifySnippet(lang: string, code: string): Exclude<LibraryTypeFilter, 'all'> {
  const l = lang.toLowerCase();
  if (/mermaid|dot|plantuml/.test(l) || /^(flowchart|graph|sequenceDiagram|erDiagram)\b/m.test(code)) {
    return 'whiteboard';
  }
  if (/^(html|css|scss|tsx|jsx|svg)$/.test(l)) return 'design';
  if (/^(csv|tsv)$/.test(l) || (/^\|.+\|\n\|[-:| ]+\|/m.test(code) && !/function\s|const\s/.test(code))) {
    return 'sheets';
  }
  if (/^(md|markdown|txt)$/.test(l)) return 'docs';
  return 'code';
}

function CreatorWatermark({ kind, color }: { kind: CreatorTile['hintKind']; color: string }) {
  return (
    <svg
      viewBox="0 0 180 120"
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-25"
      fill="none"
    >
      {kind === 'wave' && (
        <path d="M-8 92 Q42 54 88 86 T192 64" stroke={color} strokeWidth="2.5" strokeDasharray="3 5" />
      )}
      {kind === 'slide' && (
        <rect x="34" y="18" width="112" height="84" rx="10" transform="rotate(-8 90 60)" stroke={color} strokeWidth="2" />
      )}
      {kind === 'grid' && (
        <path d="M10 38 H170 M10 78 H170 M54 8 V112 M122 8 V112" stroke={color} strokeWidth="1.6" />
      )}
      {kind === 'frame' && (
        <>
          <rect x="24" y="20" width="132" height="80" rx="12" stroke={color} strokeWidth="2" />
          <circle cx="42" cy="36" r="4" fill={color} />
          <circle cx="138" cy="84" r="4" fill={color} />
        </>
      )}
      {kind === 'diagram' && (
        <path d="M22 92 C58 92 64 28 118 28 H154 M142 18 L156 28 L142 38" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export function LibraryView() {
  const {
    user,
    resetDemoProfile,
    conversations,
    setActiveConversationId,
    setActiveView,
    setPersonalityMode,
    setPrefillPrompt
  } = useApp();
  const { showToast } = useToast();

  const [tab, setTab] = useState<LibraryTabId>('artifacts');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<LibraryTypeFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'pinned' | 'snippets'>('all');
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);

  const [snippets, setSnippets] = useState<ExtractedSnippet[]>([]);
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const menusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const recent = conversations.slice(0, 12);

    Promise.all([
      api.getKnowledgeDocs().catch(() => [] as FirestoreKnowledgeDoc[]),
      Promise.all(
        recent.map(async c => {
          try {
            const msgs = await api.getMessages(c.id);
            const out: ExtractedSnippet[] = [];
            for (const m of msgs) {
              if (m.role !== 'assistant') continue;
              const parts = m.content.split('```');
              for (let i = 1; i < parts.length; i += 2) {
                const raw = parts[i];
                const match = raw.match(/^([\w+-]*)\n/);
                const lang = match?.[1] || 'code';
                const clean = raw.replace(/^[\w+-]*\n/, '').trim();
                if (clean) {
                  out.push({
                    id: `${m.id}_${i}`,
                    convId: c.id,
                    convTitle: c.title || 'Chat',
                    lang,
                    kind: classifySnippet(lang, clean),
                    code: clean,
                    timestamp: m.createdAt || c.lastMessageAt
                  });
                }
              }
            }
            return out;
          } catch {
            return [];
          }
        })
      )
    ])
      .then(([loadedDocs, nestedSnippets]) => {
        if (cancelled) return;
        setDocs(Array.isArray(loadedDocs) ? loadedDocs : []);
        setSnippets(nestedSnippets.flat());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversations]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setTypeMenuOpen(false);
        setScopeMenuOpen(false);
        setNewMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (menusRef.current && !menusRef.current.contains(e.target as Node)) {
        setTypeMenuOpen(false);
        setScopeMenuOpen(false);
        setNewMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('bantai:library-state', {
        detail: {
          tab,
          typeFilter,
          artifactsCount: snippets.length + docs.length,
          chatsCount: conversations.length
        }
      })
    );
  }, [tab, typeFilter, snippets.length, docs.length, conversations.length]);

  useEffect(() => {
    const onControl = (e: Event) => {
      const detail = (e as CustomEvent<{
        action: 'tab' | 'type' | 'creator';
        tab?: LibraryTabId;
        type?: LibraryTypeFilter;
        creatorId?: CreatorTile['id'];
      }>).detail;
      if (!detail) return;
      if (detail.action === 'tab' && detail.tab) {
        setTab(detail.tab);
      } else if (detail.action === 'type' && detail.type) {
        setTab('artifacts');
        setTypeFilter(detail.type);
      } else if (detail.action === 'creator' && detail.creatorId) {
        const target = LIBRARY_CREATORS.find(c => c.id === detail.creatorId);
        if (target) {
          if (target.codeMode) setPersonalityMode('developer');
          setActiveConversationId(null);
          setPrefillPrompt(target.prompt);
          setActiveView('chat');
          window.dispatchEvent(new Event('bantai:new-chat'));
        }
      }
    };
    window.addEventListener('bantai:library-control', onControl);
    return () => window.removeEventListener('bantai:library-control', onControl);
  }, [setActiveConversationId, setActiveView, setPersonalityMode, setPrefillPrompt]);

  const launchCreator = (tile: CreatorTile) => {
    setNewMenuOpen(false);
    if (tile.codeMode) setPersonalityMode('developer');
    setActiveConversationId(null);
    setPrefillPrompt(tile.prompt);
    setActiveView('chat');
    window.dispatchEvent(new Event('bantai:new-chat'));
  };

  const q = searchQuery.trim().toLowerCase();
  const pinnedSet = useMemo(() => new Set(conversations.filter(c => c.isPinned).map(c => c.id)), [conversations]);

  const filteredSnippets = useMemo(
    () =>
      snippets.filter(item => {
        if (typeFilter !== 'all' && item.kind !== typeFilter) return false;
        if (scopeFilter === 'pinned' && !pinnedSet.has(item.convId)) return false;
        if (q && !`${item.convTitle} ${item.lang} ${item.code}`.toLowerCase().includes(q)) return false;
        return true;
      }),
    [snippets, typeFilter, scopeFilter, pinnedSet, q]
  );

  const filteredDocs = useMemo(
    () =>
      docs.filter(doc => {
        if (scopeFilter === 'snippets') return false;
        if (typeFilter !== 'all' && typeFilter !== 'docs') return false;
        if (q && !doc.originalName.toLowerCase().includes(q)) return false;
        return true;
      }),
    [docs, scopeFilter, typeFilter, q]
  );

  const filteredChats = useMemo(
    () =>
      conversations.filter(conv => {
        if (scopeFilter === 'pinned' && !conv.isPinned) return false;
        if (q && !(conv.title || 'New Chat').toLowerCase().includes(q)) return false;
        return true;
      }),
    [conversations, scopeFilter, q]
  );

  const copySnippet = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(id);
    showToast({ title: 'Copied artifact to clipboard', variant: 'success', durationMs: 1800 });
    setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="flex flex-1 h-full min-h-0 min-w-0 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden text-[var(--bt-shell-text,#f2f4f2)]">
        {/* Top Utility Header */}
        <div className="min-h-[42px] px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[var(--bt-shell-line,#ffffff14)] bg-transparent shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('bantai:toggle-sidebar'))}
              aria-label="Toggle navigation sidebar"
              title="Toggle sidebar"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <PanelLeft size={15} />
            </button>
            <span className="text-[14px] font-medium text-[var(--bt-shell-text,#e2dfd7)] truncate">Your library</span>
          </div>

          {user?.isDemo && (
            <button
              type="button"
              onClick={() => {
                resetDemoProfile().catch(() => {});
              }}
              title="Restore pre-seeded demo chats & notes"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--bt-shell-accent-rgb)/0.4)] bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--bt-shell-green,#a6e275)] hover:bg-[rgb(var(--bt-shell-accent-rgb)/0.25)] transition-colors shrink-0"
            >
              <RotateCcw size={11} />
              <span>Demo · Reset</span>
            </button>
          )}
        </div>

        {/* Main Library Body */}
        <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-[980px] mx-auto space-y-6 animate-panel-swap">
            {/* Title + Inline Search */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight">Your library</h1>

              <label className="relative flex items-center w-full sm:w-64 min-h-[38px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] px-3 text-xs focus-within:border-[var(--bt-shell-green,#a6e275)] transition-colors">
                <Search size={14} className="text-[var(--bt-shell-mute,#8f9994)] shrink-0 mr-2" aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search library items"
                  className="w-full bg-transparent border-0 outline-none text-[var(--bt-shell-text,#f2f4f2)] placeholder-[var(--bt-shell-mute,#8f9994)]"
                />
                <span className="hidden sm:inline-flex items-center gap-0.5 ml-2 shrink-0">
                  <kbd className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">
                    Ctrl
                  </kbd>
                  <kbd className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] font-mono text-[10px] text-[var(--bt-shell-mute,#8f9994)]">
                    F
                  </kbd>
                </span>
              </label>
            </div>

            {/* Navigation Tabs + Filters Bar */}
            <div
              ref={menusRef}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bt-shell-line,#ffffff14)] pb-2.5"
            >
              <div role="tablist" aria-label="Library sections" className="flex items-center gap-5 text-sm">
                {([
                  ['recents', 'Recents'],
                  ['artifacts', 'Artifacts'],
                  ['chats', 'Chats']
                ] as const).map(([id, label]) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(id)}
                      className={`pb-2 -mb-[11px] border-b-2 font-medium transition-colors ${
                        active
                          ? 'border-[var(--bt-shell-text,#f2f4f2)] text-[var(--bt-shell-text,#f2f4f2)]'
                          : 'border-transparent text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Type Filter Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setTypeMenuOpen(v => !v);
                      setScopeMenuOpen(false);
                      setNewMenuOpen(false);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
                      typeFilter !== 'all'
                        ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                        : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{typeFilter === 'all' ? 'Type' : typeFilter}</span>
                    <ChevronDown size={13} />
                  </button>
                  {typeMenuOpen && (
                    <div className="animate-panel-swap absolute right-0 top-full mt-1.5 w-40 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)] shadow-2xl p-1 z-40">
                      {(['all', 'code', 'docs', 'slides', 'sheets', 'design', 'whiteboard'] as const).map(opt => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setTypeFilter(opt);
                            setTypeMenuOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg capitalize flex items-center justify-between ${
                            typeFilter === opt
                              ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                              : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span>{opt === 'all' ? 'All types' : opt}</span>
                          {typeFilter === opt && <Check size={12} />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Scope Filter Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMenuOpen(v => !v);
                      setTypeMenuOpen(false);
                      setNewMenuOpen(false);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition-colors ${
                      scopeFilter !== 'all'
                        ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                        : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{scopeFilter === 'all' ? 'All items' : scopeFilter === 'pinned' ? 'Pinned' : 'Code only'}</span>
                    <ChevronDown size={13} />
                  </button>
                  {scopeMenuOpen && (
                    <div className="animate-panel-swap absolute right-0 top-full mt-1.5 w-36 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)] shadow-2xl p-1 z-40">
                      {([
                        ['all', 'All items'],
                        ['pinned', 'Pinned only'],
                        ['snippets', 'Code only']
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setScopeFilter(key);
                            setScopeMenuOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between ${
                            scopeFilter === key
                              ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[var(--bt-shell-green,#a6e275)] font-semibold'
                              : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span>{label}</span>
                          {scopeFilter === key && <Check size={12} />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Grid / List Toggle */}
                <div
                  role="group"
                  aria-label="Library layout"
                  className="inline-flex items-center rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] p-0.5"
                >
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={layoutMode === 'grid'}
                    onClick={() => setLayoutMode('grid')}
                    className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                      layoutMode === 'grid'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--bt-shell-text,#f2f4f2)]'
                        : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    <LayoutGrid size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={layoutMode === 'list'}
                    onClick={() => setLayoutMode('list')}
                    className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                      layoutMode === 'list'
                        ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--bt-shell-text,#f2f4f2)]'
                        : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    <List size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  title="Reset filters"
                  aria-label="Reset filters"
                  onClick={() => {
                    setTypeFilter('all');
                    setScopeFilter('all');
                    setSearchQuery('');
                  }}
                  className="w-8 h-8 rounded-lg text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] inline-flex items-center justify-center transition-colors"
                >
                  <ListFilter size={14} />
                </button>

                {/* New Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setNewMenuOpen(v => !v);
                      setTypeMenuOpen(false);
                      setScopeMenuOpen(false);
                    }}
                    className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-[#141414] text-white dark:bg-[#f2f4f2] dark:text-[#0b0c0f] hover:opacity-90 font-semibold inline-flex items-center gap-1.5 transition-opacity"
                  >
                    <span>New</span>
                    <ChevronDown size={13} />
                  </button>
                  {newMenuOpen && (
                    <div className="animate-panel-swap absolute right-0 top-full mt-1.5 w-44 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)] shadow-2xl p-1.5 z-40 space-y-0.5">
                      {LIBRARY_CREATORS.map(c => {
                        const Icon = c.icon;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => launchCreator(c)}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] flex items-center gap-2.5"
                          >
                            <Icon size={14} style={{ color: c.iconColor }} />
                            <span className="font-medium">{c.label}</span>
                          </button>
                        );
                      })}
                      <div className="my-1 border-t border-[var(--bt-shell-line,#ffffff14)]" />
                      <button
                        type="button"
                        onClick={() => {
                          setNewMenuOpen(false);
                          setActiveConversationId(null);
                          setPrefillPrompt('');
                          setActiveView('chat');
                          window.dispatchEvent(new Event('bantai:new-chat'));
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] flex items-center gap-2.5 text-[var(--bt-shell-green,#a6e275)] font-semibold"
                      >
                        <Plus size={14} />
                        <span>New chat</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Make something new — 5 colorful studio tiles matching reference */}
            <section className="space-y-3">
              <h2 className="text-xs font-medium text-[var(--bt-shell-mute,#8f9994)]">Make something new</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {LIBRARY_CREATORS.map(tile => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => launchCreator(tile)}
                      className="group text-left space-y-2 focus:outline-none"
                    >
                      <div
                        className="relative overflow-hidden rounded-2xl aspect-[1.42/1] flex items-center justify-center transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_14px_30px_rgba(0,0,0,0.35)]"
                        style={{
                          backgroundColor: tile.bg,
                          border: `1px solid ${tile.border}`
                        }}
                      >
                        <CreatorWatermark kind={tile.hintKind} color={tile.iconColor} />
                        <Icon
                          size={30}
                          strokeWidth={1.75}
                          style={{ color: tile.iconColor }}
                          className="relative z-10 transition-transform duration-300 group-hover:scale-110"
                        />
                      </div>
                      <p className="text-xs font-semibold text-[var(--bt-shell-text,#f2f4f2)] px-0.5">{tile.label}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Live Items Area */}
            {tab === 'chats' ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--bt-shell-mute,#8f9994)]">
                  <span>Saved Conversations ({filteredChats.length})</span>
                </div>
                {filteredChats.length === 0 ? (
                  <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] py-8 text-center border border-dashed border-[var(--bt-shell-line,#ffffff14)] rounded-2xl">
                    No matching chats found.
                  </p>
                ) : (
                  <div className={layoutMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' : 'space-y-2'}>
                    {filteredChats.map(conv => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => {
                          setActiveConversationId(conv.id);
                          setActiveView('chat');
                        }}
                        className="group rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] hover:border-[var(--bt-shell-green,#a6e275)] p-3.5 text-left transition-all flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[rgb(var(--bt-shell-accent-rgb)/0.14)] text-[var(--bt-shell-green,#a6e275)] flex items-center justify-center shrink-0">
                            <MessageSquare size={15} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{conv.title || 'New Chat'}</p>
                            <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)] truncate">
                              {conv.personalityMode} · {conv.modelId || 'lite'}
                            </p>
                          </div>
                        </div>
                        {conv.isPinned && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[var(--bt-shell-green,#a6e275)] shrink-0">
                            Pinned
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-4">
                <div className="flex items-center justify-between text-xs text-[var(--bt-shell-mute,#8f9994)]">
                  <span>
                    {tab === 'recents'
                      ? `Recent Artifacts & Docs (${filteredSnippets.length + filteredDocs.length})`
                      : `Generated Artifacts & Docs (${filteredSnippets.length + filteredDocs.length})`}
                  </span>
                </div>

                {loading ? (
                  <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] py-8 text-center">Loading your library...</p>
                ) : filteredSnippets.length === 0 && filteredDocs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--bt-shell-line,#ffffff14)] p-8 text-center space-y-2">
                    <Sparkles size={18} className="mx-auto text-[var(--bt-shell-green,#a6e275)]" />
                    <p className="text-xs font-semibold">No saved code artifacts or documents match right now</p>
                    <p className="text-[11px] text-[var(--bt-shell-mute,#8f9994)]">
                      Click any tile above (Docs, Slides, Sheets, Design, Whiteboard) or generate code in Chat to build your library.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {filteredDocs.length > 0 && (
                      <div className={layoutMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3' : 'space-y-2'}>
                        {filteredDocs.map(doc => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => {
                              setActiveView('workspace');
                              setTimeout(() => {
                                window.dispatchEvent(
                                  new CustomEvent('bantai:open-workspace-tab', { detail: { tab: 'notes', focusDocs: true } })
                                );
                              }, 40);
                            }}
                            className="rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] hover:border-[var(--bt-shell-green,#a6e275)] p-3.5 text-left transition-all flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-8 h-8 rounded-lg bg-[#143d73]/60 text-[#93c5fd] flex items-center justify-center shrink-0">
                                <FileText size={15} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{doc.originalName}</p>
                                <p className="text-[10px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                                  Doc · {doc.chunkCount} chunks
                                </p>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {filteredSnippets.length > 0 && (
                      <div className={layoutMode === 'grid' ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'space-y-2.5'}>
                        {filteredSnippets.map(item => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] overflow-hidden flex flex-col justify-between"
                          >
                            <div className="px-3.5 py-2.5 border-b border-[var(--bt-shell-line,#ffffff14)] flex items-center justify-between gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveConversationId(item.convId);
                                  setActiveView('chat');
                                }}
                                className="font-semibold truncate hover:underline text-[var(--bt-shell-green,#a6e275)] text-left"
                              >
                                {item.convTitle}
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]">
                                  {item.lang}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copySnippet(item.id, item.code)}
                                  className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-1 rounded-md border border-[var(--bt-shell-line,#ffffff14)] hover:border-[var(--bt-shell-green,#a6e275)]"
                                >
                                  {copiedId === item.id ? <Check size={11} /> : <Copy size={11} />}
                                  <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                            </div>
                            <pre className="p-3.5 text-[11px] font-mono overflow-x-auto max-h-40 text-[var(--bt-shell-text,#e2dfd7)] leading-relaxed">
                              {item.code}
                            </pre>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

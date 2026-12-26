'use client';

import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';
import {
  AgentExecutionPlan,
  AgentPlanStep,
  ActionAuditEntry,
  FirestoreKnowledgeDoc,
  FirestoreMemory,
  MemoryCategory
} from '@bantai/shared';
import {
  BookOpen,
  ListChecks,
  Search,
  Trash2,
  Plus,
  Clock,
  AlertCircle,
  FileText,
  Upload,
  CheckCircle2,
  RotateCcw,
  Play,
  ShieldAlert,
  XCircle,
  Loader2,
  Sparkles,
  Terminal,
  Download,
  History,
  PanelLeft
} from 'lucide-react';

const PRESET_GOALS = [
  'Create a checklist task for weekly review and schedule a reminder',
  'Schedule a team catch-up meeting on my calendar for tomorrow',
  'Draft an email status update to team@bantai.local summarizing my progress',
  'Calculate service uptime for 43200 minutes minus 12 minutes downtime'
];

const CATEGORY_COLORS: Record<MemoryCategory, { bg: string; text: string; border: string }> = {
  preference: { bg: 'bg-[#ffc619]/15', text: 'text-[#92400e] dark:text-[#f0b232]', border: 'border-[#b45309]/35 dark:border-[#f0b232]/35' },
  fact: { bg: 'bg-[#38bdf8]/15', text: 'text-[#0369a1] dark:text-[#7dd3fc]', border: 'border-[#0284c7]/35 dark:border-[#38bdf8]/35' },
  project: { bg: 'bg-[#10b981]/15', text: 'text-[#047857] dark:text-[#10b981]', border: 'border-[#059669]/35 dark:border-[#10b981]/35' },
  goal: { bg: 'bg-[#fbbf24]/15', text: 'text-[#92400e] dark:text-[#fbbf24]', border: 'border-[#d97706]/35 dark:border-[#fbbf24]/35' },
  instruction: { bg: 'bg-[#ef4444]/15', text: 'text-[#b91c1c] dark:text-[#fca5a5]', border: 'border-[#dc2626]/35 dark:border-[#ef4444]/35' }
};

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function stepStatusBadge(status: AgentPlanStep['status']) {
  switch (status) {
    case 'completed':
      return 'bg-[#10b981]/15 text-[#047857] dark:text-[#10b981] border-[#059669]/35 dark:border-[#10b981]/35';
    case 'in_progress':
    case 'approved':
      return 'bg-[#ffc619]/15 text-[#92400e] dark:text-[#f0b232] border-[#b45309]/40 dark:border-[#f0b232]/40';
    case 'failed':
      return 'bg-[#ef4444]/15 text-[#b91c1c] dark:text-[#fca5a5] border-[#dc2626]/35 dark:border-[#ef4444]/35';
    case 'skipped':
      return 'bg-[var(--s2)] text-[var(--t2)] border-[var(--line)]';
    default:
      return 'bg-[#fbbf24]/15 text-[#92400e] dark:text-[#fbbf24] border-[#d97706]/35 dark:border-[#fbbf24]/35';
  }
}

export function WorkspaceView() {
  const { activeConversationId, user, resetDemoProfile } = useApp();
  const { showToast } = useToast();
  const [section, setSection] = useState<'notes' | 'actions'>('notes');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Notes & Docs state
  const [memories, setMemories] = useState<FirestoreMemory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'history'>('active');
  const [categoryFilter, setCategoryFilter] = useState<MemoryCategory | 'all'>('all');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [isAdding, setIsAdding] = useState(false);
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([]);
  const [docStatus, setDocStatus] = useState<string | null>(null);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<Array<{ text: string; score: number; filename: string }>>([]);
  const [hasSearchedRag, setHasSearchedRag] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [newContentError, setNewContentError] = useState<string | null>(null);
  const [argsJsonError, setArgsJsonError] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Actions / Agent state
  const [goalInput, setGoalInput] = useState('');
  const [plans, setPlans] = useState<AgentExecutionPlan[]>([]);
  const [auditLogs, setAuditLogs] = useState<ActionAuditEntry[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [modifiedArgsText, setModifiedArgsText] = useState('');
  const [showAdvancedArgs, setShowAdvancedArgs] = useState(false);
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
    const applyTarget = (detail: { tab?: 'notes' | 'actions'; focusDocs?: boolean }) => {
      if (detail.tab === 'actions' || detail.tab === 'notes') {
        setSection(detail.tab);
      }
      if (detail.focusDocs) {
        setTimeout(() => {
          document.getElementById('workspace-knowledge-docs')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    };
    try {
      const saved = window.sessionStorage.getItem('bantai_target_workspace_tab');
      if (saved) {
        window.sessionStorage.removeItem('bantai_target_workspace_tab');
        applyTarget(JSON.parse(saved));
      }
    } catch {
    }
    const onOpenWorkspaceTab = (e: Event) => {
      const custom = e as CustomEvent<{ tab?: 'notes' | 'actions'; focusDocs?: boolean }>;
      if (custom.detail) applyTarget(custom.detail);
    };
    window.addEventListener('bantai:open-workspace-tab', onOpenWorkspaceTab);

    api.getMemories().then(setMemories).catch(() => {});
    api.getKnowledgeDocs().then(setDocs).catch(() => {});
    api.listAgentPlans()
      .then(saved => {
        if (Array.isArray(saved) && saved.length > 0) {
          setPlans(saved);
          setActivePlanId(prev => prev || saved[0].planId);
        }
      })
      .catch(() => {});
    api.getAgentAuditLogs().then(setAuditLogs).catch(() => {});

    return () => {
      window.removeEventListener('bantai:open-workspace-tab', onOpenWorkspaceTab);
    };
  }, []);

  useEffect(() => {
    const onControl = (e: Event) => {
      const detail = (e as CustomEvent<{
        action: 'section' | 'add-memory' | 'upload-doc' | 'filter-category' | 'preset-goal';
        section?: 'notes' | 'actions';
        category?: MemoryCategory | 'all';
        goal?: string;
      }>).detail;
      if (!detail) return;
      if (detail.action === 'section' && detail.section) {
        setSection(detail.section);
        setErrorMsg(null);
      } else if (detail.action === 'add-memory') {
        setSection('notes');
        setStatusFilter('active');
        setIsAdding(true);
      } else if (detail.action === 'upload-doc') {
        setSection('notes');
        setTimeout(() => {
          document.getElementById('workspace-knowledge-docs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          docInputRef.current?.click();
        }, 80);
      } else if (detail.action === 'filter-category' && detail.category) {
        setSection('notes');
        setStatusFilter('active');
        setCategoryFilter(detail.category);
      } else if (detail.action === 'preset-goal' && detail.goal) {
        setSection('actions');
        setGoalInput(detail.goal);
      }
    };
    window.addEventListener('bantai:workspace-control', onControl);
    return () => window.removeEventListener('bantai:workspace-control', onControl);
  }, []);

  const activePlan = plans.find(p => p.planId === activePlanId) || plans[0] || null;
  const pendingApprovalStep =
    activePlan?.steps.find(s => s.requiresApproval && s.status === 'pending') || null;

  useEffect(() => {
    if (pendingApprovalStep) {
      setModifiedArgsText(JSON.stringify(pendingApprovalStep.arguments, null, 2));
    } else {
      setModifiedArgsText('');
      setTotpCode('');
    }
  }, [activePlan?.planId, pendingApprovalStep?.stepIndex]);

  const upsertPlan = (updated: AgentExecutionPlan) => {
    setPlans(prev =>
      prev.some(p => p.planId === updated.planId)
        ? prev.map(p => (p.planId === updated.planId ? updated : p))
        : [updated, ...prev]
    );
    setActivePlanId(updated.planId);
  };

  const handleKnowledgeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setDocStatus(null);
    const safeName = file.name.replace(/[^a-zA-Z0-9._ -]/g, '_');
    const isPdf = /\.pdf$/i.test(safeName) || file.type === 'application/pdf';

    if (isPdf && file.size > 1400 * 1024) {
      setErrorMsg('PDF files are capped at 1.4 MB to keep local search fast.');
      e.target.value = '';
      return;
    }
    if (!isPdf && file.size > 500_000) {
      setErrorMsg('Text files are capped at 500 KB.');
      e.target.value = '';
      return;
    }

    setUploadingDoc(true);
    try {
      let created: FirestoreKnowledgeDoc;
      if (isPdf) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const str = String(reader.result || '');
            resolve(str.includes(',') ? str.split(',')[1] : str);
          };
          reader.onerror = () => reject(new Error('Failed to read PDF file.'));
          reader.readAsDataURL(file);
        });
        created = await api.uploadKnowledgePdf(safeName, base64);
      } else {
        const text = await file.text();
        created = await api.uploadKnowledgeDoc(safeName, text, 'text/plain');
      }
      setDocs(prev => [created, ...prev]);
      const statusText = `Saved "${created.originalName}" (${created.chunkCount} searchable sections).`;
      setDocStatus(statusText);
      showToast({ title: 'Knowledge document indexed', description: statusText, variant: 'success' });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to save document.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleRagSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setErrorMsg(null);
    setHasSearchedRag(true);
    try {
      const hits = await api.queryKnowledge(ragQuery.trim(), 4);
      setRagResults(hits);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Document search failed.');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) {
      setNewContentError('Write a short preference, fact, or rule before saving.');
      return;
    }
    setErrorMsg(null);
    setNewContentError(null);
    try {
      const created = await api.createMemory({
        key: `user_mem_${Date.now()}`,
        category: newCategory,
        content: newContent.trim()
      });
      setMemories(prev => [created, ...prev]);
      setNewContent('');
      setIsAdding(false);
      showToast({ title: 'Memory saved to your UID workspace', variant: 'success', durationMs: 3200 });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to save note.');
    }
  };

  const handleSectionTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = section === 'notes' ? 'actions' : 'notes';
    setSection(next);
    setErrorMsg(null);
    const targetBtn = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
      `[data-workspace-tab="${next}"]`
    );
    targetBtn?.focus();
  };

  const handleDeleteMemory = async (id: string) => {
    setErrorMsg(null);
    const removed = memories.find(m => m.id === id);
    try {
      await api.deleteMemory(id);
      setMemories(prev => prev.filter(m => m.id !== id));
      if (removed) {
        showToast({
          title: 'Memory deleted',
          description: 'Undo within a few seconds if you deleted it by mistake.',
          variant: 'info',
          durationMs: 6000,
          actionLabel: 'Undo',
          onAction: async () => {
            const restored = await api.createMemory({
              key: removed.key || `user_mem_${Date.now()}`,
              category: removed.category,
              content: removed.content
            });
            setMemories(prev => [restored, ...prev]);
            showToast({ title: 'Memory restored', variant: 'success', durationMs: 2500 });
          }
        });
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to remove note.');
    }
  };

  const handleRestoreMemory = async (id: string) => {
    setErrorMsg(null);
    try {
      const updated = await api.updateMemory(id, { status: 'active', missedCues: 0, confidence: 0.95 });
      setMemories(prev => prev.map(m => (m.id === id ? updated : m)));
      showToast({ title: 'Memory moved back to Active', variant: 'success', durationMs: 2500 });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to restore note.');
    }
  };

  const handleCreateAndRunPlan = async (e?: React.FormEvent, customGoal?: string) => {
    e?.preventDefault();
    const goal = (customGoal ?? goalInput).trim();
    if (!goal || isPlanning || isExecuting) return;

    setErrorMsg(null);
    setIsPlanning(true);
    try {
      const created = await api.createAgentPlan(goal, activeConversationId || undefined);
      upsertPlan(created);
      if (!customGoal) setGoalInput('');

      setIsPlanning(false);
      setIsExecuting(true);
      const progressed = await api.executeAgentPlan(created.planId);
      upsertPlan(progressed);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not start task plan.');
    } finally {
      setIsPlanning(false);
      setIsExecuting(false);
    }
  };

  const handleApproveStep = async (planId: string, stepIndex: number, approved: boolean) => {
    setErrorMsg(null);
    let parsedParams: Record<string, unknown> | undefined;
    if (approved && modifiedArgsText.trim()) {
      try {
        const candidate = JSON.parse(modifiedArgsText);
        if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
          parsedParams = candidate;
        }
      } catch {
        setErrorMsg('Edited step JSON is invalid.');
        return;
      }
    }

    setIsExecuting(true);
    try {
      const updated = await api.approveAgentStep(
        planId,
        stepIndex,
        approved,
        parsedParams,
        totpCode.trim() || undefined
      );
      upsertPlan(updated);
      setTotpCode('');
      api.getAgentAuditLogs().then(setAuditLogs).catch(() => {});
      showToast({
        title: approved ? 'Step approved & executed' : 'Step skipped',
        variant: approved ? 'success' : 'info',
        durationMs: 3200
      });
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to submit step decision.');
    } finally {
      setIsExecuting(false);
    }
  };

  const activeCount = memories.filter(m => !m.status || m.status === 'active').length;
  const historyCount = memories.length - activeCount;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('bantai:workspace-state', {
        detail: {
          section,
          categoryFilter,
          activeCount,
          historyCount,
          docsCount: docs.length,
          plansCount: plans.length
        }
      })
    );
  }, [section, categoryFilter, activeCount, historyCount, docs.length, plans.length]);

  const filteredMemories = memories.filter(m => {
    const isActive = !m.status || m.status === 'active';
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'history' && isActive) return false;
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    const q = searchQuery.toLowerCase();
    return m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
  });

  return (
    <div className="flex-1 min-w-0 flex flex-col h-full bg-transparent text-[var(--t)] overflow-hidden relative">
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
          <span className="text-[14px] font-medium text-[var(--bt-shell-text,#e2dfd7)] truncate">Notes &amp; Actions</span>
        </div>

        {user?.isDemo && (
          <button
            type="button"
            onClick={() => {
              resetDemoProfile().catch(() => {});
            }}
            title="Restore pre-seeded demo chats & notes"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--bt-shell-accent-rgb)/0.4)] bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--bt-shell-green,#84a96c)] hover:bg-[rgb(var(--bt-shell-accent-rgb)/0.25)] transition-colors shrink-0"
          >
            <RotateCcw size={11} />
            <span>Demo · Reset</span>
          </button>
        )}
      </div>

      <div
        onScroll={e => {
          const el = e.currentTarget;
          const max = el.scrollHeight - el.clientHeight;
          setScrollPct(max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 0);
        }}
        className="flex-1 min-w-0 flex flex-col overflow-y-auto overflow-x-clip relative"
      >
        <div className="sticky top-0 z-20 h-[2px] w-full bg-[var(--s2)] shrink-0" aria-hidden="true">
          <div
            className="h-full bg-[#ffb800] origin-left transition-transform duration-75"
            style={{ transform: `scaleX(${scrollPct / 100})` }}
          />
        </div>
        <div className="p-4 sm:p-7">
      <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
        {/* Top Section Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 dark:border-white/[0.08] pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[var(--t)] tracking-tight">
              {section === 'notes' ? 'Memory & Knowledge Docs' : 'Autonomous Agent Actions'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--t2)]">
              {section === 'notes'
                ? 'Private notes and PDFs tied to your UID for grounded local search.'
                : 'Plan tasks and approve sensitive actions before execution.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Workspace view"
            className="inline-flex rounded-full bg-[var(--s1)] border border-black/10 dark:border-white/[0.1] p-1 text-xs font-semibold self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              data-workspace-tab="notes"
              aria-selected={section === 'notes'}
              tabIndex={section === 'notes' ? 0 : -1}
              onKeyDown={handleSectionTabKey}
              onClick={() => {
                setSection('notes');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-full flex items-center gap-1.5 transition-colors ${
                section === 'notes' ? 'bg-[var(--bt-shell-green,#84a96c)] text-[var(--bt-shell-accent-fg,#0c1408)] font-bold' : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
              }`}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>Notes &amp; Docs</span>
            </button>
            <button
              type="button"
              role="tab"
              data-workspace-tab="actions"
              aria-selected={section === 'actions'}
              tabIndex={section === 'actions' ? 0 : -1}
              onKeyDown={handleSectionTabKey}
              onClick={() => {
                setSection('actions');
                setErrorMsg(null);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-full flex items-center gap-1.5 transition-colors ${
                section === 'actions' ? 'bg-[var(--bt-shell-green,#84a96c)] text-[var(--bt-shell-accent-fg,#0c1408)] font-bold' : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
              }`}
            >
              <ListChecks size={14} aria-hidden="true" />
              <span>Tasks &amp; Actions</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" aria-live="assertive" className="animate-shake flex items-center gap-2 p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-xs font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
            <AlertCircle size={14} className="text-[#ef4444] shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quiet Rounded Telemetry Ledger */}
        <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl overflow-hidden border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] divide-y lg:divide-y-0 lg:divide-x divide-black/10 dark:divide-white/[0.08]">
          <div className="p-3.5 space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--t2)]">Active Notes</p>
            <p className="font-display text-2xl font-black text-[var(--t)] tabular-nums">{activeCount}</p>
          </div>
          <div className="p-3.5 space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--t2)]">Knowledge Docs</p>
            <p className="font-display text-2xl font-black text-[var(--t)] tabular-nums">{docs.length}</p>
          </div>
          <div className="p-3.5 space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--t2)]">Agent Plans</p>
            <p className="font-display text-2xl font-black text-[var(--t)] tabular-nums">{plans.length}</p>
          </div>
          <div className="p-3.5 space-y-1 bg-[#111110] text-[#f7f3e8]">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#ffb800]">Approval Policy</p>
            <p className="font-mono text-xs font-bold text-[#3ce8a6] pt-1">Human-in-the-loop</p>
          </div>
        </div>

        {section === 'notes' ? (
          <div className="space-y-6 animate-panel-swap">
            {/* Memory Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filter notes by status" className="inline-flex rounded-xl bg-[var(--s1)] border border-[var(--line)] p-1 text-xs font-mono">
                <button
                  type="button"
                  aria-pressed={statusFilter === 'active'}
                  onClick={() => setStatusFilter('active')}
                  className={`min-h-[44px] px-3 py-2 rounded-full transition-colors ${
                    statusFilter === 'active' ? 'bg-[#84a96c] text-[#0c1408] font-bold' : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
                  }`}
                >
                  Active ({activeCount})
                </button>
                <button
                  type="button"
                  aria-pressed={statusFilter === 'history'}
                  onClick={() => setStatusFilter('history')}
                  className={`min-h-[44px] px-3 py-2 rounded-full transition-colors ${
                    statusFilter === 'history' ? 'bg-[#84a96c] text-[#0c1408] font-bold' : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
                  }`}
                >
                  Archived ({historyCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)]" aria-hidden="true" />
                  <input
                    id="memory-filter-input"
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter saved notes..."
                    aria-label="Filter saved notes"
                    className="w-full min-h-[44px] bg-[var(--s1)] border border-[var(--line)] rounded-xl pl-8 pr-3 py-2 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[#f0b232]"
                  />
                </div>
                <button
                  type="button"
                  aria-expanded={isAdding}
                  onClick={() => {
                    setIsAdding(v => !v);
                    setNewContentError(null);
                  }}
                  className="bittu-send-btn px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 min-h-[44px] shrink-0"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Add Memory</span>
                </button>
              </div>
            </div>

            {isAdding && (
              <form onSubmit={handleAddMemory} className="animate-panel-swap p-4 rounded-2xl surface-raised border border-[#f0b232]/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="memory-content" className="text-xs font-bold text-[var(--t)]">
                    Save a New Detail
                  </label>
                  <select
                    aria-label="Memory category"
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value as MemoryCategory)}
                    className="min-h-[44px] bg-[var(--s2)] border border-[var(--line)] rounded-lg px-3 py-2 text-xs text-[var(--t)]"
                  >
                    <option value="preference">Preference</option>
                    <option value="fact">Fact</option>
                    <option value="project">Project</option>
                    <option value="goal">Goal</option>
                    <option value="instruction">Instruction</option>
                  </select>
                </div>
                <p id="memory-content-hint" className="text-[11px] text-[var(--t2)]">
                  Keep it brief and specific — up to 5,000 characters ({newContent.length}/5000).
                </p>
                <textarea
                  id="memory-content"
                  value={newContent}
                  onChange={e => {
                    setNewContent(e.target.value);
                    if (newContentError && e.target.value.trim()) setNewContentError(null);
                  }}
                  onBlur={() => {
                    if (!newContent.trim()) {
                      setNewContentError('Write a short preference, fact, or rule before saving.');
                    }
                  }}
                  maxLength={5000}
                  aria-invalid={Boolean(newContentError)}
                  aria-describedby={`memory-content-hint${newContentError ? ' memory-content-err' : ''}`}
                  placeholder="E.g., Keep replies concise in mixed Hinglish and English..."
                  rows={2}
                  className={`w-full bg-[var(--bg)] border rounded-xl p-2.5 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none ${
                    newContentError ? 'border-[#ef4444]' : 'border-[var(--line)] focus:border-[#f0b232]'
                  }`}
                />
                {newContentError && (
                  <p id="memory-content-err" role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                    <AlertCircle size={12} aria-hidden="true" />
                    <span>{newContentError}</span>
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setNewContentError(null);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--s2)] hover:opacity-90 border border-[var(--line)] text-xs font-semibold text-[var(--t)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newContent.trim()}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#ffc619] hover:bg-[#ffd754] text-xs font-bold text-[#14110f] disabled:opacity-40"
                  >
                    Save Note
                  </button>
                </div>
              </form>
            )}

            {filteredMemories.length === 0 ? (
              searchQuery.trim() ? (
                <div className="p-8 rounded-2xl surface-raised border-dashed border-[var(--line)] text-center space-y-3">
                  <p className="text-sm font-semibold text-[var(--t)]">
                    No {statusFilter === 'active' ? 'active' : 'archived'} notes matching &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--t2)]">
                    Try a shorter keyword or clear the filter to view all notes.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-xs font-bold text-[var(--t)] hover:border-[#f0b232]"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <div className="p-8 rounded-2xl surface-raised border-dashed border-[var(--line)] text-center space-y-3">
                  <p className="text-sm font-semibold text-[var(--t)]">
                    {statusFilter === 'active' ? 'No saved notes yet.' : 'No archived notes yet.'}
                  </p>
                  <p className="text-xs text-[var(--t2)]">
                    {statusFilter === 'active'
                      ? 'Save preferences, formatting rules, or project facts so BANTAI remembers them automatically.'
                      : 'Notes that fade or get archived appear here for easy restore.'}
                  </p>
                  {statusFilter === 'active' && !isAdding && (
                    <button
                      type="button"
                      onClick={() => setIsAdding(true)}
                      className="bittu-send-btn min-h-[44px] px-4 py-2 rounded-full text-xs font-bold"
                    >
                      Add your first note
                    </button>
                  )}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredMemories.map((item, idx) => {
                  const catColor = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.preference;
                  return (
                    <div key={item.id || idx} className="bittu-glass-card bittu-spotlight-card p-4 rounded-[18px] hover:border-[#84a96c]/55 flex flex-col justify-between group space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase border ${catColor.bg} ${catColor.text} ${catColor.border}`}>
                            {item.category}
                          </span>
                          <div className="flex items-center gap-1">
                            {item.status && item.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => handleRestoreMemory(item.id)}
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[#10b981]/15 text-[#10b981]"
                                aria-label="Restore memory record"
                              >
                                <RotateCcw size={15} aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteMemory(item.id)}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[#ef4444]/15 text-[#b91c1c] dark:text-[#fca5a5]"
                              aria-label="Delete memory record"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-[var(--t)] leading-relaxed line-clamp-4">{item.content}</p>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--t2)] pt-2 border-t border-[var(--line)] tabular-nums">
                        <span className="flex items-center gap-1">
                          <Clock size={11} aria-hidden="true" />
                          <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                        </span>
                        <span>{Math.round((item.confidence ?? 1) * Math.pow(0.95, item.missedCues || 0) * 100)}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Knowledge Base Docs */}
            <div id="workspace-knowledge-docs" className="pt-4 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-[#f0b232]" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-[var(--t)]">Knowledge Documents ({docs.length})</h2>
                  </div>
                  <p className="text-[11px] text-[var(--t2)]">
                    Accepted formats: PDF up to 1.4 MB, or TXT, MD, CSV, JSON, LOG up to 500 KB.
                  </p>
                </div>
                <div>
                  <input
                    ref={docInputRef}
                    type="file"
                    accept=".txt,.md,.markdown,.csv,.json,.log,.pdf"
                    onChange={handleKnowledgeFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingDoc}
                    onClick={() => docInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#84a96c]/15 hover:bg-[#84a96c]/25 border border-[#84a96c]/40 text-[#84a96c] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Upload size={14} aria-hidden="true" />
                    <span>{uploadingDoc ? 'Reading...' : 'Upload Document / PDF'}</span>
                  </button>
                </div>
              </div>

              {docStatus && (
                <div role="status" aria-live="polite" className="p-3 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-xs font-semibold text-[#065f46] dark:text-[#6ee7b7] flex items-center gap-2">
                  <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" />
                  <span>{docStatus}</span>
                </div>
              )}

              {docs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {docs.map(doc => (
                    <div key={doc.id} className="cx-card-lift p-3.5 rounded-xl surface-raised hover:border-[#ffb800]/55 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--t)] truncate">{doc.originalName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#ffc619]/15 text-[#92400e] dark:text-[#ffd166] shrink-0">
                          {doc.chunkCount} parts
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--t2)] line-clamp-2">{doc.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleRagSearch} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={e => {
                    setRagQuery(e.target.value);
                    if (!e.target.value.trim()) setHasSearchedRag(false);
                  }}
                  placeholder="Search inside your uploaded PDFs and notes..."
                  aria-label="Search uploaded knowledge documents"
                  className="flex-1 min-h-[44px] bg-[var(--s1)] border border-[var(--line)] rounded-xl px-3 py-2 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[#f0b232]"
                />
                <button
                  type="submit"
                  disabled={!ragQuery.trim()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--s2)] hover:opacity-90 border border-[var(--line)] text-xs font-semibold text-[var(--t)] disabled:opacity-40 shrink-0"
                >
                  Search Docs
                </button>
              </form>

              {hasSearchedRag && ragResults.length === 0 && (
                <div className="p-5 rounded-xl surface-raised border-dashed border-[var(--line)] text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--t)]">
                    No matching document passages found for &ldquo;{ragQuery.trim()}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRagQuery('');
                      setRagResults([]);
                      setHasSearchedRag(false);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-[var(--line)] text-xs font-bold text-[var(--t2)] hover:text-[var(--t)]"
                  >
                    Clear search
                  </button>
                </div>
              )}

              {ragResults.length > 0 && (
                <div className="space-y-2">
                  {ragResults.map((hit, i) => (
                    <div key={i} className="p-3 rounded-xl bg-[var(--s1)] border border-[#f0b232]/25 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#f0b232]">
                        <span>{hit.filename}</span>
                        <span>match: {hit.score}</span>
                      </div>
                      <p className="text-[var(--t)] leading-relaxed">{hit.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6 animate-panel-swap">
            <form onSubmit={handleCreateAndRunPlan} className="surface-raised p-4 sm:p-5 space-y-3">
              <div>
                <label htmlFor="agent-goal-input" className="block text-xs font-bold text-[var(--t)] mb-0.5">
                  What do you want to get done?
                </label>
                <p id="agent-goal-hint" className="text-[11px] text-[var(--t2)]">
                  Describe one multi-step goal, or click an example below. Sensitive steps pause for your approval.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="agent-goal-input"
                  type="text"
                  aria-describedby="agent-goal-hint"
                  value={goalInput}
                  onChange={e => setGoalInput(e.target.value)}
                  placeholder="e.g., Create a checklist for my trip and schedule a reminder"
                  className="flex-1 min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[#f0b232]"
                />
                <button
                  type="submit"
                  disabled={!goalInput.trim() || isPlanning || isExecuting}
                  className="bittu-send-btn px-4 py-2.5 rounded-full disabled:opacity-40 text-xs font-bold flex items-center justify-center gap-2 shrink-0 min-h-[44px]"
                >
                  {isPlanning || isExecuting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      <span>{isPlanning ? 'Planning...' : 'Running...'}</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} aria-hidden="true" />
                      <span>Plan &amp; Execute</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {PRESET_GOALS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isPlanning || isExecuting}
                    onClick={() => handleCreateAndRunPlan(undefined, preset)}
                    className="min-h-[44px] text-xs px-3 py-2 rounded-lg bg-[var(--bg)] hover:bg-[#ffc619]/14 border border-[var(--line)] text-[var(--t2)] hover:text-[var(--t)] text-left"
                  >
                    <Sparkles size={11} className="inline mr-1.5 text-[#f0b232]" aria-hidden="true" />
                    {preset}
                  </button>
                ))}
              </div>
            </form>

            {activePlan && (
              <div className="space-y-4">
                <div className="surface-raised p-4 flex items-center justify-between gap-3">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border bg-[#ffc619]/15 text-[#f0b232] border-[#f0b232]/40">
                      {activePlan.status.replace('_', ' ')}
                    </span>
                    <p className="text-sm font-medium text-[var(--t)] mt-1.5">{activePlan.goal}</p>
                  </div>
                </div>

                {pendingApprovalStep && (
                  <div className="animate-panel-swap p-4 sm:p-5 rounded-2xl bg-[#ffc619]/10 border border-[#f0b232]/45 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 text-[#92400e] dark:text-[#f0b232]">
                        <ShieldAlert size={18} aria-hidden="true" />
                        <h2 className="text-sm font-bold">Authorization Gate Required</h2>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#92400e] dark:text-[#ffd166]">
                        Step #{pendingApprovalStep.stepIndex + 1} · {pendingApprovalStep.toolName}
                      </span>
                    </div>

                    {pendingApprovalStep.previewSummary && (
                      <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[#b45309]/30 dark:border-[#f0b232]/30 text-xs font-mono text-[#78350f] dark:text-[#fde68a]">
                        Summary: {pendingApprovalStep.previewSummary}
                      </div>
                    )}

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowAdvancedArgs(v => !v)}
                        aria-expanded={showAdvancedArgs}
                        className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-[var(--t)] underline underline-offset-4 hover:text-[#b45309] dark:hover:text-[#ffb800]"
                      >
                        <span>{showAdvancedArgs ? 'Hide Advanced JSON Parameters' : 'Advanced: Edit JSON Parameters'}</span>
                      </button>

                      {showAdvancedArgs && (
                        <div className="space-y-1.5 animate-panel-swap">
                          <label htmlFor="agent-args-json" className="block text-xs font-bold text-[var(--t)]">
                            Step Parameters (JSON)
                          </label>
                          <textarea
                            id="agent-args-json"
                            value={modifiedArgsText}
                            aria-invalid={Boolean(argsJsonError)}
                            aria-describedby={argsJsonError ? 'agent-args-json-err' : undefined}
                            onChange={e => {
                              setModifiedArgsText(e.target.value);
                              if (argsJsonError) setArgsJsonError(null);
                            }}
                            onBlur={() => {
                              if (!modifiedArgsText.trim()) return;
                              try {
                                const parsed = JSON.parse(modifiedArgsText);
                                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                                  setArgsJsonError('Parameters must be a valid JSON object.');
                                }
                              } catch {
                                setArgsJsonError('Check commas and quotes — this JSON object has a syntax error.');
                              }
                            }}
                            rows={3}
                            className={`w-full p-3 rounded-xl bg-[var(--bg)] border text-[11px] font-mono text-[#92400e] dark:text-[#ffd166] focus:outline-none ${
                              argsJsonError ? 'border-[#ef4444]' : 'border-[var(--line)] focus:border-[#f0b232]'
                            }`}
                          />
                          {argsJsonError && (
                            <p id="agent-args-json-err" role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                              <AlertCircle size={12} aria-hidden="true" />
                              <span>{argsJsonError}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {user?.mfaEnabled && pendingApprovalStep.riskLevel === 'high' && (
                      <div className="space-y-1">
                        <label htmlFor="agent-totp-code" className="block text-xs font-bold text-[var(--t)]">
                          2FA Authenticator Code
                        </label>
                        <input
                          id="agent-totp-code"
                          type="text"
                          inputMode="numeric"
                          value={totpCode}
                          onChange={e => setTotpCode(e.target.value)}
                          placeholder="Enter 6-digit authenticator code"
                          className="w-full sm:w-80 min-h-[44px] bg-[var(--bg)] border border-[#f0b232]/40 rounded-lg px-3 py-2 text-xs text-[var(--t)] font-mono"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, true)}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#059669] text-[#14110f] text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Approve &amp; Execute Step</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, false)}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#ef4444]/15 border border-[#dc2626]/40 dark:border-[#ef4444]/40 text-[#b91c1c] dark:text-[#fca5a5] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <XCircle size={14} aria-hidden="true" />
                        <span>Reject / Skip</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {activePlan.steps.map(step => (
                    <div key={step.stepIndex} className="surface-raised p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--t)]">{step.action}</span>
                          <span className="telemetry-chip">
                            <Terminal size={11} className="text-[#f0b232]" aria-hidden="true" />
                            {step.toolName}
                          </span>
                        </div>
                        <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${stepStatusBadge(step.status)}`}>
                          {step.status}
                        </span>
                      </div>

                      {step.result !== undefined && (
                        <div className="space-y-2">
                          <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-[11px] font-mono text-[#047857] dark:text-[#10b981] overflow-x-auto">
                            {typeof step.result === 'string' ? step.result : JSON.stringify(step.result, null, 2)}
                          </div>
                          {typeof step.result === 'object' && step.result !== null && (
                            <div className="flex flex-wrap gap-2">
                              {'icsContent' in step.result && typeof (step.result as any).icsContent === 'string' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerTextDownload(
                                      (step.result as any).filename || 'bantai_event.ics',
                                      (step.result as any).icsContent,
                                      'text/calendar'
                                    )
                                  }
                                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#ffc619]/15 border border-[#b45309]/40 dark:border-[#f0b232]/40 text-[#92400e] dark:text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <Download size={13} aria-hidden="true" />
                                  <span>Download Calendar (.ics)</span>
                                </button>
                              )}
                              {'emlContent' in step.result && typeof (step.result as any).emlContent === 'string' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerTextDownload(
                                      (step.result as any).filename || 'bantai_message.eml',
                                      (step.result as any).emlContent,
                                      'message/rfc822'
                                    )
                                  }
                                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#ffc619]/15 border border-[#b45309]/40 dark:border-[#f0b232]/40 text-[#92400e] dark:text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <Download size={13} aria-hidden="true" />
                                  <span>Download Email (.eml)</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {auditLogs.length > 0 && (
              <div className="surface-raised p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <History size={15} className="text-[#f0b232]" aria-hidden="true" />
                  <h2 className="text-xs font-mono uppercase tracking-wider text-[var(--t)]">
                    Action History ({auditLogs.length})
                  </h2>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {auditLogs.slice(0, 10).map(entry => (
                    <div key={entry.id} className="p-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#92400e] dark:text-[#f0b232] truncate">{entry.toolName}: {entry.parametersSummary}</span>
                      <span className={entry.outcome === 'success' ? 'text-[#047857] dark:text-[#10b981]' : 'text-[#b91c1c] dark:text-[#fca5a5]'}>{entry.outcome}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
      </div>
    </div>
  );
}

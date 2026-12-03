'use client';

import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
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
  History
} from 'lucide-react';

const PRESET_GOALS = [
  'Create a checklist task for weekly review and schedule a reminder',
  'Schedule a team catch-up meeting on my calendar for tomorrow',
  'Draft an email status update to team@bantai.local summarizing my progress',
  'Calculate service uptime for 43200 minutes minus 12 minutes downtime'
];

const CATEGORY_COLORS: Record<MemoryCategory, { bg: string; text: string; border: string }> = {
  preference: { bg: 'bg-[#f0b232]/12', text: 'text-[#f0b232]', border: 'border-[#f0b232]/35' },
  fact: { bg: 'bg-[#38bdf8]/12', text: 'text-[#7dd3fc]', border: 'border-[#38bdf8]/35' },
  project: { bg: 'bg-[#10b981]/12', text: 'text-[#10b981]', border: 'border-[#10b981]/35' },
  goal: { bg: 'bg-[#fbbf24]/12', text: 'text-[#fbbf24]', border: 'border-[#fbbf24]/35' },
  instruction: { bg: 'bg-[#ef4444]/12', text: 'text-[#fca5a5]', border: 'border-[#ef4444]/35' }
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
      return 'bg-[#10b981]/15 text-[#10b981] border-[#10b981]/35';
    case 'in_progress':
    case 'approved':
      return 'bg-[#f0b232]/15 text-[#f0b232] border-[#f0b232]/40';
    case 'failed':
      return 'bg-[#ef4444]/15 text-[#fca5a5] border-[#ef4444]/35';
    case 'skipped':
      return 'bg-[#f4f1ea]/8 text-[#a3a8b8] border-[#f4f1ea]/15';
    default:
      return 'bg-[#fbbf24]/15 text-[#fbbf24] border-[#fbbf24]/35';
  }
}

export function WorkspaceView() {
  const { activeConversationId, user } = useApp();
  const [section, setSection] = useState<'notes' | 'actions'>('notes');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Notes & Docs state
  const [memories, setMemories] = useState<FirestoreMemory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'history'>('active');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [isAdding, setIsAdding] = useState(false);
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([]);
  const [docStatus, setDocStatus] = useState<string | null>(null);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<Array<{ text: string; score: number; filename: string }>>([]);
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
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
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
      setDocStatus(`Saved "${created.originalName}" (${created.chunkCount} searchable sections).`);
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
    try {
      const hits = await api.queryKnowledge(ragQuery.trim(), 4);
      setRagResults(hits);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Document search failed.');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    setErrorMsg(null);
    try {
      const created = await api.createMemory({
        key: `user_mem_${Date.now()}`,
        category: newCategory,
        content: newContent.trim()
      });
      setMemories(prev => [created, ...prev]);
      setNewContent('');
      setIsAdding(false);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to save note.');
    }
  };

  const handleDeleteMemory = async (id: string) => {
    setErrorMsg(null);
    try {
      await api.deleteMemory(id);
      setMemories(prev => prev.filter(m => m.id !== id));
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to remove note.');
    }
  };

  const handleRestoreMemory = async (id: string) => {
    setErrorMsg(null);
    try {
      const updated = await api.updateMemory(id, { status: 'active', missedCues: 0, confidence: 0.95 });
      setMemories(prev => prev.map(m => (m.id === id ? updated : m)));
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
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to submit step decision.');
    } finally {
      setIsExecuting(false);
    }
  };

  const activeCount = memories.filter(m => !m.status || m.status === 'active').length;
  const historyCount = memories.length - activeCount;
  const filteredMemories = memories.filter(m => {
    const isActive = !m.status || m.status === 'active';
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'history' && isActive) return false;
    const q = searchQuery.toLowerCase();
    return m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] p-4 sm:p-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
        {/* Top Section Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#f4f1ea]/8 pb-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#f4f1ea] tracking-tight">
              {section === 'notes' ? 'Memory & Knowledge Docs' : 'Autonomous Agent Actions'}
            </h2>
            <p className="text-xs text-[#a3a8b8]">
              {section === 'notes'
                ? 'Private notes and PDFs tied to your UID for grounded local search.'
                : 'Plan tasks and approve sensitive actions before execution.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#11121a] border border-[#f4f1ea]/12 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setSection('notes');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                section === 'notes' ? 'bg-[#f0b232] text-[#0a0a0f]' : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
              }`}
            >
              <BookOpen size={14} />
              <span>Notes &amp; Docs</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSection('actions');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${
                section === 'actions' ? 'bg-[#f0b232] text-[#0a0a0f]' : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
              }`}
            >
              <ListChecks size={14} />
              <span>Tasks &amp; Actions</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-xs text-[#fca5a5]">
            <AlertCircle size={14} className="text-[#ef4444] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {section === 'notes' ? (
          <div className="space-y-6">
            {/* Memory Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-[#11121a] border border-[#f4f1ea]/12 p-0.5 text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className={`px-2.5 py-1.5 rounded-lg ${
                    statusFilter === 'active' ? 'bg-[#f0b232] text-[#0a0a0f] font-bold' : 'text-[#a3a8b8]'
                  }`}
                >
                  Active ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('history')}
                  className={`px-2.5 py-1.5 rounded-lg ${
                    statusFilter === 'history' ? 'bg-[#f0b232] text-[#0a0a0f] font-bold' : 'text-[#a3a8b8]'
                  }`}
                >
                  Archived ({historyCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-56">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter saved notes..."
                    aria-label="Filter memories"
                    className="w-full bg-[#11121a] border border-[#f4f1ea]/12 rounded-xl pl-8 pr-3 py-2 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdding(v => !v)}
                  className="px-3.5 py-2 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] text-[#0a0a0f] text-xs font-bold flex items-center gap-1.5 min-h-[38px]"
                >
                  <Plus size={14} />
                  <span>Add Memory</span>
                </button>
              </div>
            </div>

            {isAdding && (
              <form onSubmit={handleAddMemory} className="p-4 rounded-2xl surface-raised border border-[#f0b232]/35 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#f4f1ea]">Save a New Detail</span>
                  <select
                    aria-label="Memory category"
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value as MemoryCategory)}
                    className="bg-[#171925] border border-[#f4f1ea]/12 rounded-lg px-2.5 py-1 text-xs text-[#f4f1ea]"
                  >
                    <option value="preference">Preference</option>
                    <option value="fact">Fact</option>
                    <option value="project">Project</option>
                    <option value="goal">Goal</option>
                    <option value="instruction">Instruction</option>
                  </select>
                </div>
                <textarea
                  value={newContent}
                  onChange={e => setNewContent(e.target.value)}
                  maxLength={5000}
                  placeholder="E.g., Keep replies concise in mixed Hinglish and English..."
                  rows={2}
                  className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl p-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#f4f1ea]/6 text-xs text-[#a3a8b8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newContent.trim()}
                    className="px-4 py-1.5 rounded-lg bg-[#f0b232] hover:bg-[#ffd166] text-xs font-bold text-[#0a0a0f] disabled:opacity-40"
                  >
                    Save Note
                  </button>
                </div>
              </form>
            )}

            {filteredMemories.length === 0 ? (
              <div className="p-8 rounded-2xl surface-raised border-dashed border-[#f4f1ea]/12 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[#f4f1ea]">No saved notes yet.</p>
                <p className="text-xs text-[#a3a8b8]">Add preferences or facts you want BANTAI to remember.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredMemories.map((item, idx) => {
                  const catColor = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.preference;
                  return (
                    <div key={item.id || idx} className="p-4 rounded-2xl surface-raised flex flex-col justify-between group space-y-3">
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
                                className="p-1 rounded hover:bg-[#10b981]/15 text-[#10b981]"
                                aria-label="Restore memory record"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteMemory(item.id)}
                              className="p-1 rounded hover:bg-[#ef4444]/15 text-[#fca5a5]"
                              aria-label="Delete memory record"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-[#ebe7de] leading-relaxed line-clamp-4">{item.content}</p>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#6c7388] pt-2 border-t border-[#f4f1ea]/6">
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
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
            <div className="pt-4 border-t border-[#f4f1ea]/8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileText size={16} className="text-[#f0b232]" />
                  <h3 className="text-sm font-bold text-[#f4f1ea]">Knowledge Documents ({docs.length})</h3>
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
                    className="px-3.5 py-2 rounded-xl bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Upload size={13} />
                    <span>{uploadingDoc ? 'Reading...' : 'Upload Document / PDF'}</span>
                  </button>
                </div>
              </div>

              {docStatus && (
                <div className="p-2.5 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-xs text-[#6ee7b7] flex items-center gap-2">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>{docStatus}</span>
                </div>
              )}

              {docs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {docs.map(doc => (
                    <div key={doc.id} className="p-3 rounded-xl surface-raised space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f4f1ea] truncate">{doc.originalName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f0b232]/15 text-[#ffd166]">
                          {doc.chunkCount} parts
                        </span>
                      </div>
                      <p className="text-[11px] text-[#a3a8b8] line-clamp-2">{doc.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleRagSearch} className="flex gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={e => setRagQuery(e.target.value)}
                  placeholder="Search inside your uploaded PDFs and notes..."
                  aria-label="Search uploaded knowledge documents"
                  className="flex-1 bg-[#11121a] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                />
                <button
                  type="submit"
                  disabled={!ragQuery.trim()}
                  className="px-4 py-2 rounded-xl bg-[#f4f1ea]/8 hover:bg-[#f4f1ea]/14 text-xs font-medium text-[#f4f1ea] disabled:opacity-40"
                >
                  Search Docs
                </button>
              </form>

              {ragResults.length > 0 && (
                <div className="space-y-2">
                  {ragResults.map((hit, i) => (
                    <div key={i} className="p-3 rounded-xl bg-[#11121a] border border-[#f0b232]/25 text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#f0b232]">
                        <span>{hit.filename}</span>
                        <span>match: {hit.score}</span>
                      </div>
                      <p className="text-[#ebe7de] leading-relaxed">{hit.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <form onSubmit={handleCreateAndRunPlan} className="surface-raised p-4 sm:p-5 space-y-3">
              <label htmlFor="agent-goal-input" className="block text-xs font-semibold text-[#a3a8b8]">
                What do you want to get done?
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="agent-goal-input"
                  type="text"
                  value={goalInput}
                  onChange={e => setGoalInput(e.target.value)}
                  placeholder="e.g., Create a checklist for my trip and schedule a reminder"
                  className="flex-1 bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3.5 py-2.5 text-sm text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                />
                <button
                  type="submit"
                  disabled={!goalInput.trim() || isPlanning || isExecuting}
                  className="px-4 py-2.5 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-40 text-[#0a0a0f] text-xs font-bold flex items-center justify-center gap-2 shrink-0 min-h-[42px]"
                >
                  {isPlanning || isExecuting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>{isPlanning ? 'Planning...' : 'Running...'}</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} />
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
                    className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[#f4f1ea]/[0.04] hover:bg-[#f0b232]/14 border border-[#f4f1ea]/8 text-[#a3a8b8] hover:text-[#f4f1ea] text-left"
                  >
                    <Sparkles size={10} className="inline mr-1 text-[#f0b232]" />
                    {preset}
                  </button>
                ))}
              </div>
            </form>

            {activePlan && (
              <div className="space-y-4">
                <div className="surface-raised p-4 flex items-center justify-between gap-3">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border bg-[#f0b232]/15 text-[#f0b232] border-[#f0b232]/40">
                      {activePlan.status.replace('_', ' ')}
                    </span>
                    <p className="text-sm font-medium text-[#f4f1ea] mt-1.5">{activePlan.goal}</p>
                  </div>
                </div>

                {pendingApprovalStep && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#f0b232]/10 border border-[#f0b232]/45 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 text-[#f0b232]">
                        <ShieldAlert size={18} />
                        <h3 className="text-sm font-bold">Authorization Gate Required</h3>
                      </div>
                      <span className="text-[11px] font-mono text-[#ffd166]">
                        Step #{pendingApprovalStep.stepIndex + 1} · {pendingApprovalStep.toolName}
                      </span>
                    </div>

                    {pendingApprovalStep.previewSummary && (
                      <div className="p-2.5 rounded-lg bg-[#0d0e15] border border-[#f0b232]/30 text-xs font-mono text-[#fde68a]">
                        Summary: {pendingApprovalStep.previewSummary}
                      </div>
                    )}

                    <textarea
                      value={modifiedArgsText}
                      onChange={e => setModifiedArgsText(e.target.value)}
                      rows={3}
                      className="w-full p-3 rounded-xl bg-[#0a0a0f] border border-[#f4f1ea]/12 text-[11px] font-mono text-[#ffd166] focus:outline-none focus:border-[#f0b232]"
                    />

                    {user?.mfaEnabled && pendingApprovalStep.riskLevel === 'high' && (
                      <input
                        type="text"
                        value={totpCode}
                        onChange={e => setTotpCode(e.target.value)}
                        placeholder="Enter 6-digit authenticator code"
                        className="w-full sm:w-80 bg-[#0a0a0f] border border-[#f0b232]/40 rounded-lg px-3 py-2 text-xs text-[#f4f1ea] font-mono"
                      />
                    )}

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, true)}
                        className="px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#059669] text-[#0a0a0f] text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={14} />
                        <span>Approve &amp; Execute Step</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExecuting}
                        onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, false)}
                        className="px-4 py-2 rounded-lg bg-[#ef4444]/20 border border-[#ef4444]/40 text-[#fca5a5] text-xs font-semibold flex items-center gap-1.5"
                      >
                        <XCircle size={14} />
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
                          <span className="text-sm font-semibold text-[#f4f1ea]">{step.action}</span>
                          <span className="telemetry-chip">
                            <Terminal size={11} className="text-[#f0b232]" />
                            {step.toolName}
                          </span>
                        </div>
                        <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${stepStatusBadge(step.status)}`}>
                          {step.status}
                        </span>
                      </div>

                      {step.result !== undefined && (
                        <div className="space-y-2">
                          <div className="p-2.5 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8 text-[11px] font-mono text-[#10b981] overflow-x-auto">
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
                                  className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <Download size={12} />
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
                                  className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <Download size={12} />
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
                  <History size={15} className="text-[#f0b232]" />
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#f4f1ea]">
                    Action History ({auditLogs.length})
                  </h3>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {auditLogs.slice(0, 10).map(entry => (
                    <div key={entry.id} className="p-2 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#f0b232] truncate">{entry.toolName}: {entry.parametersSummary}</span>
                      <span className={entry.outcome === 'success' ? 'text-[#10b981]' : 'text-[#fca5a5]'}>{entry.outcome}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../../lib/api';
import { AutoPanoramaStage } from '../auto/AutoPanoramaStage';
import { FirestoreKnowledgeDoc, FirestoreMemory, MemoryCategory } from '@bantai/shared';
import {
  BookOpen,
  Search,
  Trash2,
  Plus,
  Clock,
  AlertCircle,
  FileText,
  Upload,
  CheckCircle2,
  RotateCcw
} from 'lucide-react';

const CATEGORY_COLORS: Record<MemoryCategory, { bg: string; text: string; border: string }> = {
  preference: { bg: 'bg-[#f0b232]/12', text: 'text-[#f0b232]', border: 'border-[#f0b232]/35' },
  fact: { bg: 'bg-[#38bdf8]/12', text: 'text-[#7dd3fc]', border: 'border-[#38bdf8]/35' },
  project: { bg: 'bg-[#10b981]/12', text: 'text-[#10b981]', border: 'border-[#10b981]/35' },
  goal: { bg: 'bg-[#fbbf24]/12', text: 'text-[#fbbf24]', border: 'border-[#fbbf24]/35' },
  instruction: { bg: 'bg-[#ef4444]/12', text: 'text-[#fca5a5]', border: 'border-[#ef4444]/35' }
};

export function MemoryView() {
  const [memories, setMemories] = useState<FirestoreMemory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'history'>('active');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [isAdding, setIsAdding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [docs, setDocs] = useState<FirestoreKnowledgeDoc[]>([]);
  const [docStatus, setDocStatus] = useState<string | null>(null);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<Array<{ text: string; score: number; filename: string }>>([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getMemories()
      .then(setMemories)
      .catch(err => setErrorMsg((err as Error).message || 'Failed to load saved notes.'));
    api.getKnowledgeDocs()
      .then(setDocs)
      .catch(() => {});
  }, []);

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

  const handleAdd = async (e: React.FormEvent) => {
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
      setErrorMsg((err as Error).message || 'Failed to save memory.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await api.deleteMemory(id);
      setMemories(prev => prev.filter(m => m.id !== id));
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to remove note.');
    }
  };

  const handleRestore = async (id: string) => {
    setErrorMsg(null);
    try {
      const updated = await api.updateMemory(id, {
        status: 'active',
        missedCues: 0,
        confidence: 0.95
      });
      setMemories(prev => prev.map(m => (m.id === id ? updated : m)));
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to restore note.');
    }
  };

  const activeCount = memories.filter(m => !m.status || m.status === 'active').length;
  const historyCount = memories.length - activeCount;

  const filtered = memories.filter(m => {
    const isActive = !m.status || m.status === 'active';
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'history' && isActive) return false;
    const q = searchQuery.toLowerCase();
    return (
      m.content.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] p-4 sm:p-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
        {/* Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#f4f1ea]/8 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BookOpen size={18} className="text-[#f0b232]" />
              <h2 className="font-display text-base font-bold text-[#f4f1ea] tracking-tight">
                Sovereign Memory Store
              </h2>
            </div>
            <p className="text-xs text-[#a3a8b8]">
              Personal facts, preferences, and uploaded PDFs that stay on your account so BANTAI remembers them for you.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-[#11121a] border border-[#f4f1ea]/12 p-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                  statusFilter === 'active'
                    ? 'bg-[#f0b232] text-[#0a0a0f] font-bold'
                    : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
                }`}
              >
                Active ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('history')}
                className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                  statusFilter === 'history'
                    ? 'bg-[#f0b232] text-[#0a0a0f] font-bold'
                    : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
                }`}
              >
                Superseded ({historyCount})
              </button>
            </div>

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
              className="px-3.5 py-2 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] text-[#0a0a0f] text-xs font-bold shadow-[0_0_14px_rgba(240,178,50,0.35)] transition-all flex items-center gap-1.5 min-h-[38px]"
            >
              <Plus size={14} />
              <span>Add Memory</span>
            </button>
          </div>
        </div>

        {uploadingDoc && (
          <AutoPanoramaStage
            phase="rag"
            compact
            headline="Reading & indexing your document..."
            subtitle="Splitting pages into searchable local snippets"
          />
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-xs text-[#fca5a5]"
          >
            <AlertCircle size={14} className="text-[#ef4444] shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Add Memory Form */}
        <AnimatePresence>
          {isAdding && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleAdd}
              className="p-4 rounded-2xl surface-raised border border-[#f0b232]/35 space-y-3 overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f4f1ea]">Save a New Detail</span>
                <select
                  aria-label="Memory category"
                  value={newCategory}
                  onChange={e => setNewCategory(e.target.value as MemoryCategory)}
                  className="bg-[#171925] border border-[#f4f1ea]/12 rounded-lg px-2.5 py-1 text-xs text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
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
                placeholder="E.g., Keep replies concise in mixed Hinglish and English, and remind me about vegetarian recipes."
                rows={2}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl p-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#f4f1ea]/6 text-xs text-[#a3a8b8] hover:text-[#f4f1ea]"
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
            </motion.form>
          )}
        </AnimatePresence>

        {/* Saved Memories Grid */}
        {filtered.length === 0 ? (
          <div className="p-8 rounded-2xl surface-raised border-dashed border-[#f4f1ea]/12 text-center space-y-2">
            <p className="text-sm font-semibold text-[#f4f1ea]">No saved notes yet.</p>
            <p className="text-xs text-[#a3a8b8]">
              Use &quot;Add Memory&quot; above to store preferences or facts you want BANTAI to remember.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filtered.map((item, idx) => {
              const catColor = CATEGORY_COLORS[item.category] || CATEGORY_COLORS.preference;
              return (
                <motion.div
                  key={item.id || idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.04, duration: 0.2 }}
                  className="p-4 rounded-2xl surface-raised flex flex-col justify-between group hover:border-[#f0b232]/35 transition-all space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase border ${catColor.bg} ${catColor.text} ${catColor.border}`}
                        >
                          {item.category}
                        </span>
                        {item.status && item.status !== 'active' && (
                          <span className="px-2 py-0.5 rounded-full font-mono text-[10px] uppercase bg-[#f4f1ea]/8 text-[#a3a8b8] border border-[#f4f1ea]/12">
                            {item.status === 'deprecated' ? 'Superseded' : 'Archived'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {item.status && item.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => handleRestore(item.id)}
                            className="p-1 rounded hover:bg-[#10b981]/15 text-[#10b981] transition-all"
                            aria-label="Restore memory record"
                            title="Restore to active memory"
                          >
                            <RotateCcw size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded hover:bg-[#ef4444]/15 text-[#fca5a5] transition-all"
                          aria-label="Delete memory record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-[#ebe7de] leading-relaxed line-clamp-4">
                      {item.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono text-[#6c7388] pt-2 border-t border-[#f4f1ea]/6">
                    <span className="flex items-center gap-1.5">
                      <Clock size={11} />
                      <span>{new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                    <span className="text-[#8e95aa]">
                      {Math.round((item.confidence ?? 1) * Math.pow(0.95, item.missedCues || 0) * 100)}% conf
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Uploaded Documents & Search */}
        <div className="pt-4 border-t border-[#f4f1ea]/8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-[#f0b232]" />
                <h3 className="text-sm font-bold text-[#f4f1ea]">Personal Knowledge Documents ({docs.length})</h3>
              </div>
              <p className="text-xs text-[#a3a8b8]">
                Upload PDFs (up to 1.4 MB) or text notes so BANTAI can find answers directly from your files.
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
                className="px-3.5 py-2 rounded-xl bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 min-h-[38px]"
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
    </div>
  );
}

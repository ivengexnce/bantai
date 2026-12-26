'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';
import { FolderPlus, Lock, MessageSquare, X } from 'lucide-react';

type ActiveModal =
  | null
  | { type: 'projects' }
  | { type: 'whats-new' }
  | { type: 'feedback' }
  | { type: 'privacy-info' };

export function WorkspaceModals() {
  const {
    setActiveView,
    projects,
    activeProject,
    addProject,
    toggleActiveProject
  } = useApp();
  const { showToast } = useToast();

  const [modal, setModal] = useState<ActiveModal>(null);
  const [projectInput, setProjectInput] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState('');

  useEffect(() => {
    const onProjects = () => setModal({ type: 'projects' });
    const onWhatsNew = () => setModal({ type: 'whats-new' });
    const onFeedback = () => {
      setFeedbackDraft('');
      setModal({ type: 'feedback' });
    };
    const onPrivacy = () => setModal({ type: 'privacy-info' });

    window.addEventListener('bantai:open-projects', onProjects);
    window.addEventListener('bantai:open-whats-new', onWhatsNew);
    window.addEventListener('bantai:open-feedback', onFeedback);
    window.addEventListener('bantai:open-privacy-info', onPrivacy);
    return () => {
      window.removeEventListener('bantai:open-projects', onProjects);
      window.removeEventListener('bantai:open-whats-new', onWhatsNew);
      window.removeEventListener('bantai:open-feedback', onFeedback);
      window.removeEventListener('bantai:open-privacy-info', onPrivacy);
    };
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  if (!modal) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={e => {
        if (e.target === e.currentTarget) setModal(null);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          modal.type === 'projects'
            ? 'Projects'
            : modal.type === 'whats-new'
            ? "What's new"
            : modal.type === 'feedback'
            ? 'Send feedback'
            : 'Privacy and data'
        }
        className="w-full max-w-[540px] max-h-[82vh] rounded-[20px] bg-[var(--bt-shell-panel,#191918)] border border-[var(--bt-shell-line,#ffffff1f)] shadow-[0_24px_70px_rgba(0,0,0,0.65)] text-[var(--bt-shell-text,#e2dfd7)] overflow-hidden flex flex-col animate-panel-swap"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--bt-shell-line,#ffffff14)]">
          <h2 className="font-display text-lg font-bold tracking-tight flex items-center gap-2">
            {modal.type === 'projects' && <FolderPlus size={17} className="text-[var(--bt-shell-green,#84a96c)]" />}
            {modal.type === 'privacy-info' && <Lock size={17} className="text-[var(--bt-shell-green,#84a96c)]" />}
            {(modal.type === 'whats-new' || modal.type === 'feedback') && (
              <MessageSquare size={17} className="text-[var(--bt-shell-green,#84a96c)]" />
            )}
            <span>
              {modal.type === 'projects'
                ? 'Projects'
                : modal.type === 'whats-new'
                ? "What's new"
                : modal.type === 'feedback'
                ? 'Send feedback'
                : 'Privacy and data'}
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setModal(null)}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">

          {modal.type === 'projects' && (
            <>
              <p className="text-xs text-[var(--bt-shell-mute,#96928a)]">
                Select an active project so Bantai automatically keeps its context in your replies.
              </p>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!projectInput.trim()) return;
                  addProject(projectInput);
                  showToast({ title: `Project "${projectInput.trim()}" activated`, variant: 'success', durationMs: 2200 });
                  setProjectInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={projectInput}
                  onChange={e => setProjectInput(e.target.value)}
                  placeholder="New project name, then press Enter"
                  className="flex-1 min-h-[40px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#21211f)] px-3 py-2 text-xs text-[var(--bt-shell-text,#e2dfd7)] focus:outline-none focus:border-[var(--bt-shell-green,#84a96c)]"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--bt-shell-green,#84a96c)] text-[#0c1408] text-xs font-bold"
                >
                  Add
                </button>
              </form>

              <div className="space-y-1.5 pt-1">
                {projects.length === 0 ? (
                  <p className="text-xs text-[var(--bt-shell-mute,#96928a)] py-4 text-center border border-dashed border-[var(--bt-shell-line,#ffffff14)] rounded-xl">
                    No projects yet. Create one above.
                  </p>
                ) : (
                  projects.map(p => {
                    const selected = activeProject === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleActiveProject(p)}
                        className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                          selected
                            ? 'border-[var(--bt-shell-green,#84a96c)] bg-[var(--bt-shell-green,#84a96c)]/15 text-[var(--bt-shell-text,#e2dfd7)]'
                            : 'border-[var(--bt-shell-line,#ffffff14)] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <span>{p}</span>
                        <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#96928a)]">
                          {selected ? 'Active context' : 'Click to activate'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}

          {modal.type === 'whats-new' && (
            <div className="space-y-2.5 text-xs leading-relaxed text-[var(--bt-shell-mute,#96928a)]">
              <p className="text-[var(--bt-shell-text,#e2dfd7)] font-semibold">
                Desktop Workspace Upgrade Live
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Contextual sidebars for Chat, My Bantai, Apps, Notes &amp; Actions, and Settings.</li>
                <li>Projects workspace context and Your Library code snippet extractor.</li>
                <li>Skill Dojo (custom + toggleable skills) and Plugin Junction (12 service workflows).</li>
                <li>Pre-populated Demo Profile mode (`Aarav Sharma`) with real backend seeding &amp; Reset.</li>
              </ul>
            </div>
          )}

          {modal.type === 'feedback' && (
            <div className="space-y-3">
              <textarea
                value={feedbackDraft}
                onChange={e => setFeedbackDraft(e.target.value)}
                rows={4}
                placeholder="What should Bantai do better?"
                className="w-full rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#21211f)] p-3 text-xs text-[var(--bt-shell-text,#e2dfd7)] focus:outline-none focus:border-[var(--bt-shell-green,#84a96c)]"
              />
              <button
                type="button"
                disabled={!feedbackDraft.trim()}
                onClick={async () => {
                  await navigator.clipboard.writeText(feedbackDraft.trim()).catch(() => {});
                  showToast({ title: 'Feedback copied for the BANTAI team', variant: 'success', durationMs: 2400 });
                  setModal(null);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--bt-shell-green,#84a96c)] text-[#0c1408] text-xs font-bold disabled:opacity-50"
              >
                Copy feedback
              </button>
            </div>
          )}

          {modal.type === 'privacy-info' && (
            <div className="space-y-3 text-xs leading-relaxed text-[var(--bt-shell-mute,#96928a)]">
              <p>
                Your account profile is isolated under your UID in MongoDB (with encrypted PII), while chats, notes, and uploaded knowledge docs live separately in Cloud Firestore / local encrypted store.
              </p>
              <p>
                Cross-user training stays <strong className="text-[var(--bt-shell-text,#e2dfd7)]">off by default</strong>, and local inference routes prompts through your Ollama workstation without third-party billing egress.
              </p>
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  setActiveView('settings');
                  setTimeout(() => {
                    window.dispatchEvent(new CustomEvent('bantai:open-settings-tab', { detail: 'privacy' }));
                  }, 40);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-text,#e2dfd7)] font-semibold hover:border-[var(--bt-shell-green,#84a96c)]"
              >
                Open Privacy &amp; Legal Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

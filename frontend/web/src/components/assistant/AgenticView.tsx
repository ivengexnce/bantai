'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { AutoPanoramaStage } from '../auto/AutoPanoramaStage';
import { AgentExecutionPlan, AgentPlanStep, ActionAuditEntry } from '@bantai/shared';
import {
  ListChecks,
  Play,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  Clock,
  Wrench,
  Terminal,
  AlertCircle,
  Download,
  History
} from 'lucide-react';

const PRESET_GOALS = [
  'Create a checklist task for weekly review and schedule a reminder',
  'Schedule a team catch-up meeting on my calendar for tomorrow',
  'Draft an email status update to team@bantai.local summarizing my progress',
  'Calculate service uptime for 43200 minutes minus 12 minutes downtime'
];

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

function planStatusBadge(status: AgentExecutionPlan['status']) {
  switch (status) {
    case 'completed':
      return 'bg-[#10b981]/15 text-[#10b981] border-[#10b981]/35';
    case 'waiting_approval':
      return 'bg-[#f0b232]/15 text-[#f0b232] border-[#f0b232]/40';
    case 'executing':
      return 'bg-[#f0b232]/20 text-[#ffd166] border-[#f0b232]/45';
    case 'failed':
      return 'bg-[#ef4444]/15 text-[#fca5a5] border-[#ef4444]/35';
    default:
      return 'bg-[#f4f1ea]/8 text-[#ebe7de] border-[#f4f1ea]/15';
  }
}

export function AgenticView() {
  const { activeConversationId, user } = useApp();
  const [goalInput, setGoalInput] = useState('');
  const [plans, setPlans] = useState<AgentExecutionPlan[]>([]);
  const [auditLogs, setAuditLogs] = useState<ActionAuditEntry[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modifiedArgsText, setModifiedArgsText] = useState('');
  const [totpCode, setTotpCode] = useState('');

  const refreshAudit = () => {
    api.getAgentAuditLogs()
      .then(setAuditLogs)
      .catch(() => {});
  };

  useEffect(() => {
    api.listAgentPlans()
      .then(saved => {
        if (Array.isArray(saved) && saved.length > 0) {
          setPlans(saved);
          setActivePlanId(prev => prev || saved[0].planId);
        }
      })
      .catch(() => {});
    refreshAudit();
  }, []);

  const activePlan = plans.find(p => p.planId === activePlanId) || plans[0] || null;

  const upsertPlan = (updated: AgentExecutionPlan) => {
    setPlans(prev => {
      const exists = prev.some(p => p.planId === updated.planId);
      if (exists) {
        return prev.map(p => (p.planId === updated.planId ? updated : p));
      }
      return [updated, ...prev];
    });
    setActivePlanId(updated.planId);
  };

  const handleCreateAndRun = async (e?: React.FormEvent, customGoal?: string) => {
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

  const handleExecutePending = async (planId: string) => {
    setErrorMsg(null);
    setIsExecuting(true);
    try {
      const updated = await api.executeAgentPlan(planId);
      upsertPlan(updated);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not continue task plan.');
    } finally {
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
        setErrorMsg('Edited step details contain invalid JSON syntax. Fix or reset before approving.');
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
      refreshAudit();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Failed to submit step decision.');
    } finally {
      setIsExecuting(false);
    }
  };

  const pendingApprovalStep =
    activePlan?.steps.find(
      s => s.requiresApproval && s.status === 'pending'
    ) || null;

  useEffect(() => {
    if (pendingApprovalStep) {
      setModifiedArgsText(JSON.stringify(pendingApprovalStep.arguments, null, 2));
    } else {
      setModifiedArgsText('');
      setTotpCode('');
    }
  }, [activePlan?.planId, pendingApprovalStep?.stepIndex]);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] p-4 sm:p-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#f4f1ea]/8 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ListChecks size={18} className="text-[#f0b232]" />
              <h2 className="font-display text-base font-bold text-[#f4f1ea] tracking-tight">
                Autonomous Agent Planner
              </h2>
            </div>
            <p className="text-xs text-[#a3a8b8]">
              Turn any goal into step-by-step actions. Important steps wait for your explicit approval before running.
            </p>
          </div>

          <div className="telemetry-chip shrink-0 border-[#f0b232]/25">
            <Wrench size={12} className="text-[#f0b232]" />
            <span>Human-Approved Steps</span>
          </div>
        </div>

        {(isPlanning || isExecuting) && (
          <AutoPanoramaStage
            phase={isPlanning ? 'rag' : 'stream'}
            compact
            headline={isPlanning ? 'Planning steps cleanly...' : 'Running approved steps...'}
            subtitle="Checking safety rules before executing each action"
          />
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#fca5a5] text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Goal Submission Form */}
        <form onSubmit={handleCreateAndRun} className="surface-raised p-4 sm:p-5 space-y-3">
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
              className="px-4 py-2.5 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-40 text-[#0a0a0f] text-xs font-bold flex items-center justify-center gap-2 transition-colors shrink-0 min-h-[42px]"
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
                onClick={() => handleCreateAndRun(undefined, preset)}
                className="text-[11px] px-2.5 py-1.5 rounded-lg bg-[#f4f1ea]/[0.04] hover:bg-[#f0b232]/14 border border-[#f4f1ea]/8 text-[#a3a8b8] hover:text-[#f4f1ea] transition-colors text-left"
              >
                <Sparkles size={10} className="inline mr-1 text-[#f0b232]" />
                {preset}
              </button>
            ))}
          </div>
        </form>

        {/* Session Plan Tabs */}
        {plans.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-mono text-[#8e95aa] shrink-0">Recent Plans:</span>
            {plans.map(p => (
              <button
                key={p.planId}
                type="button"
                onClick={() => setActivePlanId(p.planId)}
                className={`px-3 py-1.5 rounded-lg text-xs border transition-colors shrink-0 ${
                  p.planId === activePlan?.planId
                    ? 'bg-[#f0b232]/18 border-[#f0b232]/50 text-[#f4f1ea]'
                    : 'bg-[#11121a] border-[#f4f1ea]/10 text-[#a3a8b8] hover:text-[#f4f1ea]'
                }`}
              >
                {p.goal.slice(0, 32)}{p.goal.length > 32 ? '...' : ''}
              </button>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait">
          {activePlan ? (
            <motion.div
              key={activePlan.planId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {/* Plan Summary Bar */}
              <div className="surface-raised p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border ${planStatusBadge(activePlan.status)}`}>
                      {activePlan.status.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] font-mono text-[#6c7388]">
                      #{activePlan.planId.slice(0, 8)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#f4f1ea] break-words">{activePlan.goal}</p>
                </div>

                {(activePlan.status === 'planning' || activePlan.status === 'waiting_approval') && !pendingApprovalStep && (
                  <button
                    type="button"
                    disabled={isExecuting}
                    onClick={() => handleExecutePending(activePlan.planId)}
                    className="px-3.5 py-2 rounded-lg bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#f0b232] text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Play size={13} />
                    <span>Continue Plan</span>
                  </button>
                )}
              </div>

              {/* Human-in-the-Loop Authorization Gate Banner */}
              {pendingApprovalStep && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#f0b232]/10 border border-[#f0b232]/45 space-y-3 shadow-[0_0_24px_-6px_rgba(240,178,50,0.35)]">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 text-[#f0b232]">
                      <ShieldAlert size={18} />
                      <h3 className="text-sm font-bold">Authorization Gate Required</h3>
                      {pendingApprovalStep.riskLevel && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#ef4444]/20 border border-[#ef4444]/40 text-[#fca5a5]">
                          {pendingApprovalStep.riskLevel} risk
                        </span>
                      )}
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

                  <p className="text-xs text-[#ebe7de]">
                    {pendingApprovalStep.rationale}
                  </p>

                  <div className="space-y-1">
                    <label className="block text-[10px] font-mono uppercase text-[#ffd166]">
                      Edit Details Before Running (Optional JSON)
                    </label>
                    <textarea
                      value={modifiedArgsText}
                      onChange={e => setModifiedArgsText(e.target.value)}
                      rows={4}
                      className="w-full p-3 rounded-xl bg-[#0a0a0f] border border-[#f4f1ea]/12 text-[11px] font-mono text-[#ffd166] focus:outline-none focus:border-[#f0b232]"
                    />
                  </div>

                  {user?.mfaEnabled && pendingApprovalStep.riskLevel === 'high' && (
                    <input
                      type="text"
                      value={totpCode}
                      onChange={e => setTotpCode(e.target.value)}
                      placeholder="Enter 6-digit authenticator code for this sensitive step"
                      className="w-full sm:w-80 bg-[#0a0a0f] border border-[#f0b232]/40 rounded-lg px-3 py-2 text-xs text-[#f4f1ea] font-mono focus:outline-none"
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, true)}
                      className="px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#059669] disabled:opacity-50 text-[#0a0a0f] text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={14} />
                      <span>Approve &amp; Execute Step</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => handleApproveStep(activePlan.planId, pendingApprovalStep.stepIndex, false)}
                      className="px-4 py-2 rounded-lg bg-[#ef4444]/20 hover:bg-[#ef4444]/30 border border-[#ef4444]/40 disabled:opacity-50 text-[#fca5a5] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <XCircle size={14} />
                      <span>Reject / Skip</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Execution Step List */}
              <div className="space-y-3">
                {activePlan.steps.map(step => (
                  <div
                    key={step.stepIndex}
                    className="surface-raised p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#171925] border border-[#f4f1ea]/12 text-[11px] font-mono flex items-center justify-center text-[#a3a8b8]">
                          {step.stepIndex + 1}
                        </span>
                        <span className="text-sm font-semibold text-[#f4f1ea]">{step.action}</span>
                        <span className="telemetry-chip">
                          <Terminal size={11} className="text-[#f0b232]" />
                          {step.toolName}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {step.requiresApproval && (
                          <span className="text-[10px] font-mono text-[#f0b232] bg-[#f0b232]/12 border border-[#f0b232]/35 px-2 py-0.5 rounded-full">
                            Approval Needed
                          </span>
                        )}
                        <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${stepStatusBadge(step.status)}`}>
                          {step.status}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#a3a8b8]">{step.rationale}</p>

                    {step.result !== undefined && (
                      <div className="space-y-2">
                        <div className="p-2.5 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8 text-[11px] font-mono text-[#10b981] overflow-x-auto">
                          {typeof step.result === 'string'
                            ? step.result
                            : JSON.stringify(step.result, null, 2)}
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
                                className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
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
                                className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                              >
                                <Download size={12} />
                                <span>Download Email (.eml)</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {step.error && (
                      <div className="p-2.5 rounded-lg bg-[#ef4444]/12 border border-[#ef4444]/35 text-[11px] font-mono text-[#fca5a5]">
                        Error: {step.error}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="surface-raised p-10 text-center space-y-2">
              <Clock size={28} className="mx-auto text-[#8e95aa]" />
              <p className="text-sm font-medium text-[#f4f1ea]">No active task plan yet</p>
              <p className="text-xs text-[#8e95aa] max-w-md mx-auto">
                Enter a goal above or tap a starter prompt to see how BANTAI prepares each step safely.
              </p>
            </div>
          )}
        </AnimatePresence>

        {/* Action History */}
        {auditLogs.length > 0 && (
          <div className="surface-raised p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History size={15} className="text-[#f0b232]" />
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#f4f1ea]">
                  Recent Action History ({auditLogs.length})
                </h3>
              </div>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {auditLogs.slice(0, 10).map(entry => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[#f0b232] font-semibold">{entry.toolName}</span>
                    <span className="text-[#6c7388] uppercase">[{entry.riskLevel}]</span>
                    <span className="text-[#ebe7de] truncate">{entry.parametersSummary}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[#a3a8b8]">{entry.decision}</span>
                    <span className={entry.outcome === 'success' ? 'text-[#10b981]' : 'text-[#fca5a5]'}>
                      {entry.outcome}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { AIModelDescriptor, FirestoreMemory, FirestoreTask, LearningGovernanceSummary } from '@bantai/shared';
import { AutoPanoramaStage } from '../auto/AutoPanoramaStage';
import {
  Gauge,
  Cpu,
  Database,
  Brain,
  MessageSquare,
  CheckSquare,
  ShieldCheck,
  Terminal,
  Check,
  AlertCircle,
  Loader2,
  Download,
  RotateCcw,
  ArrowUpCircle,
  Smartphone
} from 'lucide-react';

interface LearningStatusState {
  crossUserTrainingOptIn: boolean;
  personalMemoryEnabled: boolean;
  consentTimestamp: string | null;
  policyVersion: string;
  inferenceBackend: {
    provider: string;
    isAlive: boolean;
    availableModels: string[];
  };
}

export function FineTuneView() {
  const {
    user,
    setUser,
    conversations,
    selectedModel,
    setSelectedModel
  } = useApp();

  const [status, setStatus] = useState<LearningStatusState | null>(null);
  const [models, setModels] = useState<AIModelDescriptor[]>([]);
  const [memories, setMemories] = useState<FirestoreMemory[]>([]);
  const [tasks, setTasks] = useState<FirestoreTask[]>([]);
  const [governance, setGovernance] = useState<LearningGovernanceSummary | null>(null);
  const [runtimeGuide, setRuntimeGuide] = useState<{
    backend: { provider: string; isAlive: boolean; availableModels: string[] };
    localWorkstationMode: boolean;
    setupCommands: Record<string, string>;
    mobilePairingUrls: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConsent, setSavingConsent] = useState(false);
  const [governanceBusy, setGovernanceBusy] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const consentEnabled = user?.learningConsent?.crossUserTrainingOptIn ?? status?.crossUserTrainingOptIn ?? false;

  const refreshGovernance = () => {
    api.getLearningGovernance().then(setGovernance).catch(() => {});
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([
      api.getLearningStatus(),
      api.getModels(),
      api.getMemories(),
      api.getTasks(),
      api.getLearningGovernance(),
      api.getRuntimeGuide()
    ]).then(([stRes, modRes, memRes, taskRes, govRes, guideRes]) => {
      if (!active) return;
      if (stRes.status === 'fulfilled') setStatus(stRes.value);
      if (modRes.status === 'fulfilled') setModels(modRes.value.supportedModels || []);
      if (memRes.status === 'fulfilled') setMemories(memRes.value || []);
      if (taskRes.status === 'fulfilled') setTasks(taskRes.value || []);
      if (govRes.status === 'fulfilled') setGovernance(govRes.value);
      if (guideRes.status === 'fulfilled') setRuntimeGuide(guideRes.value);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleConsent = async () => {
    setErrorMsg(null);
    setSavingConsent(true);
    const next = !consentEnabled;
    try {
      const updated = await api.updateConsent({ crossUserTrainingOptIn: next });
      setUser(updated);
      setStatus(prev =>
        prev
          ? {
              ...prev,
              crossUserTrainingOptIn: updated.learningConsent.crossUserTrainingOptIn,
              consentTimestamp: updated.learningConsent.consentTimestamp
            }
          : prev
      );
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not update sharing setting.');
    } finally {
      setSavingConsent(false);
    }
  };

  const handleSelectModel = async (modelId: string) => {
    setErrorMsg(null);
    setSelectedModel(modelId);
  };

  const handleAdminExport = async () => {
    setErrorMsg(null);
    setExportMessage(null);
    try {
      const data = await api.exportDataset();
      setExportMessage(data.message || `Prepared ${data.recordCount} anonymized opt-in records.`);
      refreshGovernance();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Export failed.');
    }
  };

  const handlePromoteVersion = async (version: string) => {
    setErrorMsg(null);
    setExportMessage(null);
    setGovernanceBusy(true);
    try {
      await api.promoteModel(version);
      setExportMessage(`Promoted adapter '${version}' cleanly.`);
      refreshGovernance();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Promotion paused — check evaluation requirements.');
    } finally {
      setGovernanceBusy(false);
    }
  };

  const handleRollbackVersion = async () => {
    setErrorMsg(null);
    setExportMessage(null);
    setGovernanceBusy(true);
    try {
      await api.rollbackModel();
      setExportMessage('Switched back to previous adapter version.');
      refreshGovernance();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Rollback failed.');
    } finally {
      setGovernanceBusy(false);
    }
  };

  const backendInfo = status?.inferenceBackend;
  const availableOllamaModels = backendInfo?.availableModels || [];

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] p-4 sm:p-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#f4f1ea]/8 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Gauge size={18} className="text-[#f0b232]" />
              <h2 className="font-display text-base font-bold text-[#f4f1ea] tracking-tight">
                Model Telemetry &amp; Assistant Setup
              </h2>
            </div>
            <p className="text-xs text-[#a3a8b8]">
              Pick between Quick &amp; Light (Chhotu) or Smart &amp; Balanced (Bhai), see your saved counts, and connect your phone.
            </p>
          </div>

          <div className="telemetry-chip shrink-0 border-[#f0b232]/25">
            <Cpu size={12} className="text-[#f0b232]" />
            <span>
              {loading
                ? 'Checking Engine...'
                : `${backendInfo?.isAlive ? 'Local AI Online' : 'Offline Helper'}`}
            </span>
          </div>
        </div>

        <AutoPanoramaStage
          phase={loading ? 'boot' : backendInfo?.isAlive ? 'done' : 'offline'}
          compact
          headline={loading ? 'Checking local assistant engine...' : backendInfo?.isAlive ? 'Local Engine Connected' : 'Running Offline Helper Mode'}
        />

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#fca5a5] text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {exportMessage && (
          <div className="p-3 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-[#6ee7b7] text-xs flex items-center gap-2">
            <ShieldCheck size={15} className="shrink-0" />
            <span>{exportMessage}</span>
          </div>
        )}

        {/* Everyday Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="surface-raised p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[#8e95aa]">
              <span className="text-[11px] font-mono uppercase">Saved Chats</span>
              <MessageSquare size={14} className="text-[#f0b232]" />
            </div>
            <p className="text-2xl font-bold text-[#f4f1ea] tabular-nums">{conversations.length}</p>
            <p className="text-[11px] text-[#a3a8b8]">Private to your account</p>
          </div>

          <div className="surface-raised p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[#8e95aa]">
              <span className="text-[11px] font-mono uppercase">Saved Notes</span>
              <Brain size={14} className="text-[#f0b232]" />
            </div>
            <p className="text-2xl font-bold text-[#f4f1ea] tabular-nums">{loading ? '...' : memories.length}</p>
            <p className="text-[11px] text-[#a3a8b8]">Personal preferences &amp; facts</p>
          </div>

          <div className="surface-raised p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[#8e95aa]">
              <span className="text-[11px] font-mono uppercase">Tasks Tracked</span>
              <CheckSquare size={14} className="text-[#10b981]" />
            </div>
            <p className="text-2xl font-bold text-[#f4f1ea] tabular-nums">{loading ? '...' : tasks.length}</p>
            <p className="text-[11px] text-[#a3a8b8]">
              {tasks.filter(t => t.status === 'completed').length} completed
            </p>
          </div>

          <div className="surface-raised p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[#8e95aa]">
              <span className="text-[11px] font-mono uppercase">Local Models</span>
              <Database size={14} className="text-[#f0b232]" />
            </div>
            <p className="text-2xl font-bold text-[#f4f1ea] tabular-nums">{loading ? '...' : availableOllamaModels.length}</p>
            <p className="text-[11px] text-[#a3a8b8] truncate">
              {availableOllamaModels.length > 0 ? availableOllamaModels.join(', ') : 'Offline helper ready'}
            </p>
          </div>
        </div>

        {/* Supported Local Inference Models (Strictly Chhotu 3B & Bhai 7B) */}
        <div className="space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-wider text-[#8e95aa]">
            Supported Local Inference Models ({models.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {models.map(m => {
              const isSelected = selectedModel === m.id;
              const isLoaded = availableOllamaModels.some(avail =>
                avail.toLowerCase().includes(m.baseModel.toLowerCase()) ||
                avail.toLowerCase().includes(m.id.toLowerCase())
              );

              return (
                <div
                  key={m.id}
                  className={`surface-raised p-4 space-y-3 border ${
                    isSelected ? 'border-[#f0b232]/65' : 'border-[#f4f1ea]/8'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#f4f1ea]">{m.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f0b232]/15 text-[#ffd166]">
                          {m.parameters}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#a3a8b8] mt-0.5">{m.tagline}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectModel(m.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                        isSelected
                          ? 'bg-[#f0b232] text-[#0a0a0f]'
                          : 'bg-[#f4f1ea]/6 hover:bg-[#f4f1ea]/12 text-[#a3a8b8] hover:text-[#f4f1ea]'
                      }`}
                    >
                      {isSelected && <Check size={12} />}
                      <span>{isSelected ? 'Selected' : 'Use This'}</span>
                    </button>
                  </div>

                  <p className="text-xs text-[#a3a8b8]">{m.description}</p>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono">
                    <div className="p-2 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8">
                      <span className="block text-[10px] text-[#6c7388]">Memory</span>
                      <span className="text-[#f4f1ea]">{m.ramRequirement}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8">
                      <span className="block text-[10px] text-[#6c7388]">Typing Speed</span>
                      <span className="text-[#f0b232]">{m.id === 'chhotu' ? '115 ch/s' : '78 ch/s'}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/8">
                      <span className="block text-[10px] text-[#6c7388]">Status</span>
                      <span className={isLoaded ? 'text-[#10b981]' : 'text-[#a3a8b8]'}>
                        {isLoaded ? 'Downloaded' : 'Ready'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Private Sharing Opt-In */}
        <div className="surface-raised p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#10b981]" />
                <h3 className="text-sm font-bold text-[#f4f1ea]">Share Anonymous Feedback to Improve Replies</h3>
              </div>
              <p className="text-xs text-[#a3a8b8] max-w-2xl">
                Off by default. Your chats never leave your device unless you choose to opt in here.
              </p>
            </div>

            <button
              type="button"
              disabled={savingConsent}
              onClick={handleToggleConsent}
              aria-pressed={consentEnabled}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all shrink-0 flex items-center gap-2 min-h-[38px] ${
                consentEnabled
                  ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]'
                  : 'bg-[#0a0a0f] border-[#f4f1ea]/12 text-[#a3a8b8] hover:text-[#f4f1ea]'
              }`}
            >
              {savingConsent && <Loader2 size={13} className="animate-spin" />}
              <span>{consentEnabled ? 'Opt-In Enabled' : 'Private (Off)'}</span>
            </button>
          </div>
        </div>

        {/* Home Workstation -> Phone Pairing */}
        {runtimeGuide && (
          <div className="surface-raised p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone size={16} className="text-[#f0b232]" />
              <h3 className="text-sm font-bold text-[#f4f1ea]">Home Computer &rarr; Phone Connection</h3>
            </div>
            <p className="text-xs text-[#a3a8b8]">
              Open BANTAI on your phone and enter one of these local Wi-Fi addresses to chat using your computer&apos;s assistant:
            </p>
            <div className="flex flex-wrap gap-2">
              {runtimeGuide.mobilePairingUrls.length > 0 ? (
                runtimeGuide.mobilePairingUrls.map(url => (
                  <code key={url} className="px-2.5 py-1 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/12 text-[11px] font-mono text-[#ffd166] select-all">
                    {url}
                  </code>
                ))
              ) : (
                <span className="text-xs font-mono text-[#8e95aa]">Connect phone and laptop to the same Wi-Fi network on port 4000.</span>
              )}
            </div>
          </div>
        )}

        {/* Progressive Disclosure: Advanced Developer / Training Controls tucked cleanly inside collapsible details */}
        <details className="surface-raised p-5 group">
          <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[#a3a8b8] hover:text-[#f4f1ea]">
            <span className="flex items-center gap-2">
              <Terminal size={15} className="text-[#f0b232]" />
              <span>Advanced Local Fine-Tuning &amp; Adapter Controls</span>
            </span>
            <span className="font-mono text-[10px] text-[#6c7388] group-open:hidden">Show</span>
            <span className="font-mono text-[10px] text-[#f0b232] hidden group-open:inline">Hide</span>
          </summary>

          <div className="mt-4 pt-4 border-t border-[#f4f1ea]/8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#a3a8b8]">
                Offline QLoRA pipeline runs on workstation GPUs — never triggered in the browser.
              </p>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={handleAdminExport}
                  className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download size={13} />
                  <span>Export Opt-In Dataset</span>
                </button>
              )}
            </div>

            <pre className="p-3 rounded-xl bg-[#0a0a0f] border border-[#f4f1ea]/10 text-[11px] font-mono text-[#ffd166] overflow-x-auto">
{`python training/scripts/train_lora_real.py --base_model Qwen/Qwen2.5-3B-Instruct --dataset_path training/datasets/bantai_dataset.jsonl --epochs 3 --all_linear
ollama create bantai-bhai -f models/ollama/Modelfile`}
            </pre>

            {governance && (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#a3a8b8]">
                    Active Adapter: <span className="font-mono text-[#10b981]">{governance.registry.active_version}</span>
                  </p>
                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      disabled={governanceBusy}
                      onClick={handleRollbackVersion}
                      className="px-3 py-1.5 rounded-lg bg-[#f0b232]/15 hover:bg-[#f0b232]/25 border border-[#f0b232]/40 text-[#ffd166] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RotateCcw size={13} />
                      <span>Rollback Version</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {Object.entries(governance.registry.models).map(([ver, entry]) => (
                    <div
                      key={ver}
                      className="p-3 rounded-xl bg-[#0a0a0f] border border-[#f4f1ea]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 font-mono">
                        <div className="flex items-center gap-2">
                          <span className="text-[#f4f1ea] font-semibold">{ver}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#f4f1ea]/8 text-[#ffd166]">
                            {entry.status}
                          </span>
                          <span className="text-[11px] text-[#10b981]">Eval: {entry.eval_score}%</span>
                        </div>
                        <p className="text-[11px] text-[#6c7388]">
                          {entry.base_model} · {entry.dataset_version}
                        </p>
                      </div>
                      {user?.role === 'admin' && ver !== governance.registry.active_version && (
                        <button
                          type="button"
                          disabled={governanceBusy}
                          onClick={() => handlePromoteVersion(ver)}
                          className="px-3 py-1 rounded-lg bg-[#f0b232]/20 hover:bg-[#f0b232]/30 border border-[#f0b232]/45 text-[#ffd166] text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                        >
                          <ArrowUpCircle size={12} />
                          <span>Promote</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}

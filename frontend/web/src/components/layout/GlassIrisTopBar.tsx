'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { resolveModel, APP_MODELS } from '../../lib/models';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import { ThemeToggle } from './ThemeToggle';
import { ShieldCheck, ChevronDown, Check } from 'lucide-react';
import { PersonalityMode } from '@bantai/shared';

const PERSONALITIES: Array<{ id: PersonalityMode; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'professional', label: 'Professional' },
  { id: 'developer', label: 'Developer' },
  { id: 'academic', label: 'Academic' }
];

export function GlassIrisTopBar() {
  const {
    user,
    personalityMode,
    setPersonalityMode,
    selectedModel,
    setSelectedModel
  } = useApp();

  const [modelOpen, setModelOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<{
    provider: string;
    isAlive: boolean;
  }>({ provider: 'checking', isAlive: false });

  const modelRef = useRef<HTMLDivElement>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const currentModel = resolveModel(selectedModel);

  useEffect(() => {
    api.getHealth()
      .then(res => {
        if (res?.aiEngine) setBackendHealth(res.aiEngine);
      })
      .catch(() => setBackendHealth({ provider: 'offline', isAlive: false }));
  }, []);

  useEffect(() => {
    if (!modelOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModelOpen(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [modelOpen]);

  return (
    <header className="px-3 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4 z-30 select-none shrink-0 bg-[var(--s1)] border-b-2 border-[var(--line)] relative">
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
        <div className="flex items-center gap-2">
          <AutoEmblem size={24} className="hidden sm:inline-flex" alt="BANTAI brand logo" />
          <span className="font-display font-black tracking-tight text-[var(--t)] text-sm">BANTAI</span>
        </div>
        <span className="text-[var(--t2)] hidden sm:inline">/</span>

        <div ref={modelRef} className="relative">
          <button
            ref={modelTriggerRef}
            type="button"
            onClick={() => setModelOpen(o => !o)}
            aria-haspopup="listbox"
            aria-expanded={modelOpen}
            className="cx-btn flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[var(--bg)] hover:bg-[var(--s2)] border border-[var(--line)] text-xs transition-colors min-h-[44px]"
          >
            <span className="w-2 h-2 rounded-full bg-[#ffc619]" />
            <span className="font-bold text-[var(--t)]">{currentModel.name}</span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#14110f] bg-[#ffc619] px-1.5 py-0.5 rounded font-bold">
              {currentModel.parameters}
            </span>
            <ChevronDown size={14} className={`text-[var(--t2)] transition-transform duration-200 ${modelOpen ? 'rotate-180' : ''}`} />
          </button>

          {modelOpen && (
            <div
              role="listbox"
              className="animate-panel-swap absolute left-0 top-full mt-2 w-72 p-2 rounded-xl surface-floating z-50 space-y-1"
            >
              <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--t2)] border-b border-[var(--line)] mb-1 flex justify-between">
                <span>Model Tier</span>
                <span className={`font-bold ${backendHealth.isAlive ? 'text-[#059669]' : 'text-[#b45309]'}`}>
                  {backendHealth.isAlive ? 'Ollama Live' : 'Offline Helper'}
                </span>
              </div>
              {APP_MODELS.map(m => {
                const active = m.id === selectedModel;
                return (
                  <button
                    type="button"
                    key={m.id}
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedModel(m.id);
                      setModelOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-xs text-left transition-colors ${
                      active
                        ? 'bg-[#ffc619] text-[#14110f] border-2 border-[#14110f]'
                        : 'text-[var(--t)] hover:bg-[var(--s2)] border border-transparent'
                    }`}
                  >
                    <div className="space-y-0.5 pr-2">
                      <div className="font-bold flex items-center gap-1.5">
                        <span>{m.name}</span>
                        <span
                          className={`font-mono text-[10px] px-1 rounded ${
                            active ? 'bg-[#14110f] text-[#ffc619]' : 'text-[var(--t2)]'
                          }`}
                        >
                          ({m.parameters})
                        </span>
                      </div>
                      <div className={`text-[11px] ${active ? 'text-[#2d2508]' : 'text-[var(--t2)]'}`}>{m.tagline}</div>
                      <div className={`text-[10px] font-mono ${active ? 'text-[#14110f]' : 'text-[var(--t2)]'}`}>
                        {m.ramRequirement} RAM
                      </div>
                    </div>
                    {active && <Check size={16} className="text-[#14110f] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Engine Pill + Mode Switcher + Theme + Session Pill */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div
          className={`hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg border-2 ${
            backendHealth.isAlive
              ? 'bg-[#5fe3b4] border-[#14110f] text-[#14110f]'
              : 'bg-[#ffc619] border-[#14110f] text-[#14110f]'
          }`}
        >
          <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
            {backendHealth.isAlive && (
              <span className="cx-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[#047857]" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                backendHealth.isAlive ? 'bg-[#047857]' : 'bg-[#14110f]'
              }`}
            />
          </span>
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase">
            {backendHealth.isAlive ? 'Ollama Live' : 'Offline Helper'}
          </span>
        </div>

        <div className="hidden lg:flex items-center bg-[var(--bg)] p-1 rounded-lg border-2 border-[var(--line)] gap-0.5">
          {PERSONALITIES.map(p => {
            const isActive = personalityMode === p.id;
            return (
              <button
                type="button"
                key={p.id}
                onClick={() => setPersonalityMode(p.id)}
                className={`cx-btn min-h-[44px] px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[#ffc619] text-[#14110f] border border-[#14110f]'
                    : 'text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <ThemeToggle />

        <div className="hidden xl:flex items-center">
          <div className="telemetry-chip font-bold">
            <ShieldCheck size={13} className={user?.mfaEnabled ? 'text-[#10b981]' : 'text-[#ffc619]'} />
            <span>{user?.mfaEnabled ? '2FA Protected' : 'Private UID'}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

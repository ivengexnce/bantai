'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { resolveModel, APP_MODELS } from '../../lib/models';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import { ShieldCheck, ChevronDown, Check, MessageSquare, Gauge } from 'lucide-react';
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
    setSelectedModel,
    conversations
  } = useApp();

  const [modelOpen, setModelOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<{
    provider: string;
    isAlive: boolean;
    availableModels: string[];
  }>({ provider: 'checking', isAlive: false, availableModels: [] });

  const modelRef = useRef<HTMLDivElement>(null);
  const currentModel = resolveModel(selectedModel);

  useEffect(() => {
    api.getHealth()
      .then(res => {
        if (res?.aiEngine) setBackendHealth(res.aiEngine);
      })
      .catch(() => setBackendHealth({ provider: 'offline', isAlive: false, availableModels: [] }));
  }, []);

  useEffect(() => {
    if (!modelOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [modelOpen]);

  return (
    <header className="h-13 px-3 sm:px-5 py-2 flex items-center justify-between gap-2 sm:gap-4 z-30 select-none shrink-0 bg-[#0d0e15] border-b border-[#f4f1ea]/8 relative">
      {/* Left: BANTAI Wordmark + Strictly Chhotu 3B / Bhai 7B Selector */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
        <div className="flex items-center gap-2">
          <AutoEmblem size={20} className="hidden sm:block" />
          <span className="font-display font-bold tracking-tight text-[#f4f1ea] text-sm">BANTAI</span>
        </div>
        <span className="text-[#f4f1ea]/20 hidden sm:inline">/</span>

        <div ref={modelRef} className="relative">
          <button
            type="button"
            onClick={() => setModelOpen(o => !o)}
            aria-haspopup="listbox"
            aria-expanded={modelOpen}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#11121a] hover:bg-[#171925] border border-[#f4f1ea]/12 text-xs transition-colors min-h-[34px]"
          >
            <span className="w-2 h-2 rounded-full bg-[#f0b232] shadow-[0_0_8px_#f0b232]" />
            <span className="font-semibold text-[#f4f1ea]">{currentModel.name}</span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#f0b232] bg-[#f0b232]/12 px-1.5 py-0.5 rounded">
              {currentModel.parameters}
            </span>
            <ChevronDown size={14} className={`text-[#8e95aa] transition-transform ${modelOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {modelOpen && (
              <motion.div
                role="listbox"
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className="absolute left-0 top-full mt-2 w-72 p-2 rounded-xl surface-floating z-50 space-y-1"
              >
                <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-[#8e95aa] border-b border-[#f4f1ea]/8 mb-1 flex justify-between">
                  <span>Assistant Speed</span>
                  <span className={backendHealth.isAlive ? 'text-[#10b981]' : 'text-[#f0b232]'}>
                    {backendHealth.isAlive ? 'Local Live' : 'Offline Helper'}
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
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs text-left transition-colors ${
                        active
                          ? 'bg-[#f0b232]/15 text-[#f4f1ea] border border-[#f0b232]/40'
                          : 'text-[#a3a8b8] hover:bg-[#f4f1ea]/6 hover:text-[#f4f1ea]'
                      }`}
                    >
                      <div className="space-y-0.5 pr-2">
                        <div className="font-semibold text-[#f4f1ea] flex items-center gap-1.5">
                          <span>{m.name}</span>
                          <span className="font-mono text-[10px] text-[#f0b232]">({m.parameters})</span>
                        </div>
                        <div className="text-[11px] text-[#a3a8b8]">{m.tagline}</div>
                        <div className="text-[10px] font-mono text-[#6c7388]">
                          {m.charsPerSec} chars/s · {m.ramRequirement} RAM
                        </div>
                      </div>
                      {active && <Check size={16} className="text-[#f0b232] shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right: Friendly Status + Mode Switcher + Clean Chips */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div
          className={`hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full border ${
            backendHealth.isAlive
              ? 'bg-[#10b981]/10 border-[#10b981]/30'
              : 'bg-[#f0b232]/12 border-[#f0b232]/35'
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                backendHealth.isAlive ? 'bg-[#10b981]' : 'bg-[#f0b232]'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                backendHealth.isAlive
                  ? 'bg-[#10b981] shadow-[0_0_8px_#10b981]'
                  : 'bg-[#f0b232] shadow-[0_0_8px_#f0b232]'
              }`}
            />
          </span>
          <span
            className={`text-[10px] font-mono font-semibold tracking-wider uppercase ${
              backendHealth.isAlive ? 'text-[#10b981]' : 'text-[#f0b232]'
            }`}
          >
            {backendHealth.isAlive ? 'Private Engine Live' : 'Offline Helper'}
          </span>
        </div>

        <div className="hidden lg:flex items-center bg-[#11121a] p-1 rounded-full border border-[#f4f1ea]/8 relative">
          {PERSONALITIES.map(p => {
            const isActive = personalityMode === p.id;
            return (
              <button
                type="button"
                key={p.id}
                onClick={() => setPersonalityMode(p.id)}
                className={`relative px-3 py-1 rounded-full text-xs font-semibold transition-colors z-10 ${
                  isActive ? 'text-[#0a0a0f]' : 'text-[#8e95aa] hover:text-[#f4f1ea]'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activePersonalityPill"
                    className="absolute inset-0 bg-[#f0b232] rounded-full shadow-[0_0_14px_rgba(240,178,50,0.45)] z-[-1]"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                )}
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="hidden xl:flex items-center gap-2">
          <div className="telemetry-chip">
            <MessageSquare size={12} className="text-[#8e95aa]" />
            <span>{conversations.length} Chats</span>
          </div>
          <div className="telemetry-chip border-[#f0b232]/25 text-[#f4f1ea]">
            <ShieldCheck size={12} className={user?.mfaEnabled ? 'text-[#10b981]' : 'text-[#f0b232]'} />
            <span>{user?.mfaEnabled ? '2FA Protected' : 'Private Session'}</span>
          </div>
          <div className="telemetry-chip">
            <Gauge size={12} className="text-[#f0b232]" />
            <span>{currentModel.charsPerSec} ch/s</span>
          </div>
        </div>
      </div>
    </header>
  );
}

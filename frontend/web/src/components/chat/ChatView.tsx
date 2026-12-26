'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { resolveModel, APP_MODELS } from '../../lib/models';
import { FormattedContent } from '../../lib/markdownStream';
import { useInlineAutoCursor } from '../auto/AutoTypingCursor';
import { AutoEmblem } from '../auto/AutoEmblem';
import { BittuMascot, BittuMood } from './BittuMascot';
import { AmbientParticles } from './AmbientParticles';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';
import { FirestoreMessage, ToolCallExecution } from '@bantai/shared';
import {
  ArrowUp,
  Plus,
  Square,
  Mic,
  MicOff,
  Volume2,
  Copy,
  FileText,
  X,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  PanelLeft,
  PanelLeftClose,
  Wrench,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ArrowDown,
  BookOpen,
  Code2,
  Sparkles,
  Pencil,
  ChevronDown,
  ChevronRight,
  Check,
  RotateCcw
} from 'lucide-react';
import { PersonalityMode } from '@bantai/shared';

const MAX_UPLOAD_BYTES = 512 * 1024;
const SETTLE_DELAY_MS = 90;
const SMART_SCROLL_THRESHOLD_PX = 96;

const SLASH_COMMANDS: Record<string, string> = {
  '/explain': 'Explain simply: ',
  '/debug': 'Help me debug this: ',
  '/plan': 'Make a step-by-step plan for '
};

const STARTER_CARDS_CHAT = [
  {
    title: 'Exam prep',
    detail: 'Get a topic explained simply in Hinglish or English.',
    prompt: 'Explain DPDP Act 2023 user consent clearly in Hinglish.',
    mode: 'balanced' as PersonalityMode,
    accent: 'Hinglish'
  },
  {
    title: 'Plan a project',
    detail: 'Share an idea, get clear daily milestones and steps.',
    prompt: 'Help me organize my technical notes and weekly tasks clearly.',
    mode: 'balanced' as PersonalityMode,
    accent: 'Planning'
  },
  {
    title: 'Write a message',
    detail: 'Draft warm, crisp emails and client replies fast.',
    prompt: 'Draft a warm yet firm follow-up message for a client.',
    mode: 'professional' as PersonalityMode,
    accent: 'Writing'
  }
];

const STARTER_CARDS_CODE = [
  {
    title: 'Debug my code',
    detail: 'Paste an error or bug, get a root-cause fix fast.',
    prompt: 'Mera code debug karne mein help karo: why does Express return 401 when CSRF cookie is missing?',
    mode: 'developer' as PersonalityMode,
    accent: 'Debug'
  },
  {
    title: 'Build a feature',
    detail: 'Describe an API or helper, get working TypeScript code.',
    prompt: 'Write an Express middleware with rate limiting and UID ownership check.',
    mode: 'developer' as PersonalityMode,
    accent: 'Build'
  },
  {
    title: 'Review my code',
    detail: 'Audit MongoDB UID queries, edge cases, and security.',
    prompt: 'Audit my API route for cross-user IDOR and input validation bugs.',
    mode: 'developer' as PersonalityMode,
    accent: 'Security'
  }
];

const FOLLOW_UP_ACTIONS = [
  { label: 'Explain simpler', prompt: 'Explain that in simpler words.' },
  { label: 'Give an example', prompt: 'Give me a practical example.' },
  { label: 'Hinglish mein', prompt: 'Yeh Hinglish mein samjhao.' }
];

const COMPOSER_STYLE_OPTIONS: Array<{ id: PersonalityMode; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'developer', label: 'Developer' },
  { id: 'professional', label: 'Pro' },
  { id: 'academic', label: 'Academic' }
];

export function ChatView() {
  const {
    theme,
    user,
    conversations,
    activeConversationId,
    setActiveConversationId,
    personalityMode,
    setPersonalityMode,
    prefillPrompt,
    setPrefillPrompt,
    selectedModel,
    setSelectedModel,
    setActiveView,
    refreshConversations,
    desktopSettings,
    buildExtraInstructions,
    resetDemoProfile
  } = useApp();
  const { showToast } = useToast();

  const [messages, setMessages] = useState<FirestoreMessage[]>([]);
  const [input, setInput] = useState('');
  const [streamStatus, setStreamStatus] = useState<'idle' | 'streaming' | 'settling'>('idle');
  const [displayedStreamText, setDisplayedStreamText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string } | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveToolCalls, setLiveToolCalls] = useState<ToolCallExecution[]>([]);
  const [toolActionBusyId, setToolActionBusyId] = useState<string | null>(null);
  const [toolTotpMap, setToolTotpMap] = useState<Record<string, string>>({});
  const [correctingMsgId, setCorrectingMsgId] = useState<string | null>(null);
  const [correctionDraft, setCorrectionDraft] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [correctionSavedId, setCorrectionSavedId] = useState<string | null>(null);
  const [userScrolledAway, setUserScrolledAway] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [composerPlusMenuOpen, setComposerPlusMenuOpen] = useState(false);
  const [composerModelMenuOpen, setComposerModelMenuOpen] = useState(false);
  const [composerStyleExpanded, setComposerStyleExpanded] = useState(false);
  const [bittuMood, setBittuMood] = useState<BittuMood>('idle');
  const [bittuSpeech, setBittuSpeech] = useState('Namaste! Main Bittu.');

  const idleSleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const happyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetBittuSleepTimer = useCallback((busy: boolean) => {
    if (idleSleepTimerRef.current) clearTimeout(idleSleepTimerRef.current);
    if (!busy) {
      idleSleepTimerRef.current = setTimeout(() => {
        setBittuMood('sleep');
        setBittuSpeech('Zzz… type to wake me');
      }, 30000);
    }
  }, []);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerPlusMenuRef = useRef<HTMLDivElement>(null);
  const composerModelMenuRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const historyToggleRef = useRef<HTMLButtonElement>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const sseTargetTextRef = useRef('');
  const sseCompletedRef = useRef(false);
  const displayedCountRef = useRef(0);
  const settledTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRunIdRef = useRef(0);
  const stoppedEarlyRef = useRef(false);
  const signaledCopiedRef = useRef<Set<string>>(new Set());
  const pendingCommitRef = useRef<{
    convId: string;
    collectedCalls: ToolCallExecution[];
  } | null>(null);

  const currentModel = resolveModel(selectedModel);
  const activeConversation = conversations.find(c => c.id === activeConversationId) || null;
  const isBusyStreaming = streamStatus !== 'idle';

  const streamContentContainerRef = useInlineAutoCursor({
    active: streamStatus === 'streaming',
    settled: streamStatus === 'settling',
    roadSpeed: currentModel.roadSpeed,
    reducedMotion,
    attachDeps: [displayedStreamText, streamStatus]
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (prefillPrompt !== null) {
      setInput(prefillPrompt);
      setPrefillPrompt(null);
      setBittuMood('typing');
      setBittuSpeech('Batao bantai, ready to go!');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [prefillPrompt, setPrefillPrompt]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setHistoryOpen(true);
    }
    const onToggleSidebar = () => setHistoryOpen(prev => !prev);
    const onNewChatEvent = () => {
      setChatError(null);
      setMessages([]);
      setBittuMood('idle');
      setBittuSpeech('Namaste! Main Bittu.');
      resetBittuSleepTimer(false);
      setTimeout(() => inputRef.current?.focus(), 40);
    };
    window.addEventListener('bantai:toggle-sidebar', onToggleSidebar);
    window.addEventListener('bantai:new-chat', onNewChatEvent);
    resetBittuSleepTimer(false);
    api.getHealth()
      .then(res => {
        if (res?.aiEngine && !res.aiEngine.isAlive) {
          setFallbackActive(true);
        }
      })
      .catch(() => { });

    return () => {
      window.removeEventListener('bantai:toggle-sidebar', onToggleSidebar);
      window.removeEventListener('bantai:new-chat', onNewChatEvent);
      abortControllerRef.current?.abort();
      if (settledTimerRef.current) clearTimeout(settledTimerRef.current);
      if (idleSleepTimerRef.current) clearTimeout(idleSleepTimerRef.current);
      if (happyResetTimerRef.current) clearTimeout(happyResetTimerRef.current);
    };
  }, [resetBittuSleepTimer]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
  }, [input, activeConversationId]);

  useEffect(() => {
    if (!composerModelMenuOpen && !composerPlusMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (composerModelMenuRef.current && !composerModelMenuRef.current.contains(e.target as Node)) {
        setComposerModelMenuOpen(false);
        setComposerStyleExpanded(false);
      }
      if (composerPlusMenuRef.current && !composerPlusMenuRef.current.contains(e.target as Node)) {
        setComposerPlusMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setComposerModelMenuOpen(false);
        setComposerStyleExpanded(false);
        setComposerPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [composerModelMenuOpen, composerPlusMenuOpen]);

  useEffect(() => {
    if (!historyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setHistoryOpen(false);
        requestAnimationFrame(() => historyToggleRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyOpen]);

  useEffect(() => {
    if (activeConversationId) {
      api.getMessages(activeConversationId)
        .then(setMessages)
        .catch(() => setMessages([]));
    } else {
      setMessages([]);
    }
  }, [activeConversationId]);

  const checkNearBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return true;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distance <= SMART_SCROLL_THRESHOLD_PX;
    nearBottomRef.current = isNear;
    setUserScrolledAway(!isNear);
    return isNear;
  }, []);

  const scrollToBottom = useCallback((smooth: boolean) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion || !smooth ? 'auto' : 'smooth'
    });
    nearBottomRef.current = true;
    setUserScrolledAway(false);
  }, [reducedMotion]);

  useEffect(() => {
    if (nearBottomRef.current) {
      scrollToBottom(!isBusyStreaming);
    }
  }, [messages, displayedStreamText, liveToolCalls.length, isBusyStreaming, scrollToBottom]);

  const speakText = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' Code example included. ')
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
      .replace(/[*_#`>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const langPref = user?.preferences?.language || 'hinglish';
    utterance.lang = langPref === 'hindi' ? 'hi-IN' : langPref === 'english' ? 'en-US' : 'en-IN';
    utterance.rate = user?.preferences?.voiceSpeed ?? 1.05;
    window.speechSynthesis.speak(utterance);
  }, [user?.preferences?.language, user?.preferences?.voiceSpeed]);

  // Frame-rate independent typewriter reveal synchronized with selected model speed
  useEffect(() => {
    if (streamStatus !== 'streaming') return;

    let rafId = 0;
    let lastTime = performance.now();
    let charCarry = 0;
    const runId = activeRunIdRef.current;

    const finalizeSettledMessage = async () => {
      const pending = pendingCommitRef.current;
      const finalText = sseTargetTextRef.current;
      const wasStoppedEarly = stoppedEarlyRef.current;
      stoppedEarlyRef.current = false;
      pendingCommitRef.current = null;

      if (pending) {
        const synced = await api.getMessages(pending.convId).catch(() => null);
        if (synced && synced.length > 0 && synced.some(m => m.role === 'assistant' && m.content.trim().length > 0)) {
          // If user stopped early, prefer exact truncated visible response if synced backend missed it or kept longer stale turn
          const lastSynced = synced[synced.length - 1];
          if (wasStoppedEarly && lastSynced?.role === 'assistant' && !lastSynced.id.startsWith('assistant-')) {
            api.sendSignal(lastSynced.id, 'stop_early').catch(() => { });
          }
          if (finalText && lastSynced?.role === 'assistant' && finalText.length < lastSynced.content.length) {
            setMessages(prev => [
              ...prev,
              {
                id: `assistant-${Date.now()}`,
                conversationId: pending.convId,
                userId: user?.userId || 'local',
                role: 'assistant',
                content: finalText,
                personalityMode,
                modelUsed: selectedModel,
                ...(pending.collectedCalls.length > 0 ? { toolCalls: pending.collectedCalls } : {}),
                createdAt: new Date().toISOString()
              }
            ]);
          } else {
            setMessages(synced);
          }
        } else if (finalText) {
          setMessages(prev => [
            ...prev,
            {
              id: `assistant-${Date.now()}`,
              conversationId: pending.convId,
              userId: user?.userId || 'local',
              role: 'assistant',
              content: finalText,
              personalityMode,
              modelUsed: selectedModel,
              ...(pending.collectedCalls.length > 0 ? { toolCalls: pending.collectedCalls } : {}),
              createdAt: new Date().toISOString()
            }
          ]);
        }
        refreshConversations();
      }

      if (ttsEnabled && finalText) {
        speakText(finalText);
      }

      setStreamStatus('idle');
      setDisplayedStreamText('');
      setLiveToolCalls([]);
      if (wasStoppedEarly) {
        setBittuMood('idle');
        setBittuSpeech('Ruk gaya. Edit and try again.');
      } else {
        setBittuMood('happy');
        setBittuSpeech('Ho gaya!');
        if (happyResetTimerRef.current) clearTimeout(happyResetTimerRef.current);
        happyResetTimerRef.current = setTimeout(() => setBittuMood('idle'), 1600);
      }
      resetBittuSleepTimer(false);
    };

    const tick = (now: number) => {
      if (activeRunIdRef.current !== runId) return;

      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const target = sseTargetTextRef.current;
      if (reducedMotion || sseCompletedRef.current) {
        displayedCountRef.current = target.length;
        setDisplayedStreamText(target);
      } else if (displayedCountRef.current < target.length) {
        const backlog = target.length - displayedCountRef.current;
        const adaptiveRate = Math.max(currentModel.charsPerSec, backlog * 16);
        charCarry += dt * adaptiveRate;
        const step = Math.max(1, Math.floor(charCarry));
        charCarry = Math.max(0, charCarry - step);
        displayedCountRef.current = Math.min(target.length, displayedCountRef.current + step);
        setDisplayedStreamText(target.slice(0, displayedCountRef.current));
      }

      if (sseCompletedRef.current && displayedCountRef.current >= target.length) {
        setStreamStatus('settling');
        if (settledTimerRef.current) clearTimeout(settledTimerRef.current);
        settledTimerRef.current = setTimeout(() => {
          if (activeRunIdRef.current === runId) {
            finalizeSettledMessage();
          }
        }, reducedMotion ? 120 : SETTLE_DELAY_MS);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    streamStatus,
    currentModel.charsPerSec,
    reducedMotion,
    personalityMode,
    selectedModel,
    user?.userId,
    refreshConversations,
    ttsEnabled,
    speakText
  ]);

  const stopStreamEarly = useCallback(() => {
    if (streamStatus !== 'streaming') return;
    stoppedEarlyRef.current = true;
    abortControllerRef.current?.abort();
    // Preserve exact partial characters already typed on screen
    const visiblePartial = sseTargetTextRef.current.slice(0, displayedCountRef.current);
    sseTargetTextRef.current = visiblePartial;
    sseCompletedRef.current = true;
    setDisplayedStreamText(visiblePartial);
  }, [streamStatus]);

  const handleNewChat = useCallback(async () => {
    setChatError(null);
    setActiveConversationId(null);
    setMessages([]);
    setBittuMood('idle');
    setBittuSpeech('Namaste! Main Bittu.');
    resetBittuSleepTimer(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    inputRef.current?.focus();
  }, [setActiveConversationId, resetBittuSleepTimer]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && streamStatus === 'streaming') {
        stopStreamEarly();
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [streamStatus, stopStreamEarly, handleNewChat]);

  const handleFeedback = async (messageId: string, rating: 'up' | 'down') => {
    try {
      await api.sendFeedback(messageId, rating);
      setFeedbackMap(prev => ({ ...prev, [messageId]: rating }));
      if (rating === 'down') {
        setCorrectingMsgId(messageId);
        setCorrectionDraft('');
        showToast({ title: 'Share a correction below to train your workspace', variant: 'info', durationMs: 2800 });
      } else {
        if (correctingMsgId === messageId) setCorrectingMsgId(null);
        showToast({ title: 'Positive feedback saved', variant: 'success', durationMs: 2200 });
      }
    } catch (err) {
      setChatError((err as Error).message || 'Failed to record feedback.');
    }
  };

  const handleSubmitCorrection = async (messageId: string) => {
    const trimmed = correctionDraft.trim();
    if (trimmed.length < 10 || savingCorrection) return;
    setSavingCorrection(true);
    setChatError(null);
    try {
      await api.sendFeedback(messageId, 'down', trimmed);
      setCorrectingMsgId(null);
      setCorrectionDraft('');
      setCorrectionSavedId(messageId);
      showToast({ title: 'Correction saved to persistent memory', variant: 'success' });
      setTimeout(() => setCorrectionSavedId(null), 3000);
    } catch (err) {
      setChatError((err as Error).message || 'Failed to save suggested improvement.');
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleInlineToolDecision = async (tc: ToolCallExecution, approved: boolean) => {
    if (!tc.planId || tc.stepIndex === undefined) return;
    setToolActionBusyId(tc.id);
    setChatError(null);
    try {
      const totpCode = approved && user?.mfaEnabled ? toolTotpMap[tc.id]?.trim() : undefined;
      const updatedPlan = await api.approveAgentStep(tc.planId, tc.stepIndex, approved, undefined, totpCode);
      const step = updatedPlan.steps[tc.stepIndex];
      const nextStatus: ToolCallExecution['status'] = approved
        ? step?.status === 'completed'
          ? 'completed'
          : 'failed'
        : 'rejected';
      const patchCall = (list?: ToolCallExecution[]) =>
        list?.map(item =>
          item.id === tc.id ? { ...item, status: nextStatus, result: step?.result, error: step?.error } : item
        );
      setLiveToolCalls(prev => patchCall(prev) || prev);
      setMessages(prev => prev.map(m => (m.toolCalls ? { ...m, toolCalls: patchCall(m.toolCalls) } : m)));
      setToolTotpMap(prev => {
        const next = { ...prev };
        delete next[tc.id];
        return next;
      });
      const resultObj =
        step?.result && typeof step.result === 'object' ? (step.result as Record<string, unknown>) : null;
      const createdUrl = typeof resultObj?.url === 'string' ? resultObj.url : undefined;
      showToast({
        title: approved
          ? nextStatus === 'completed'
            ? `Executed ${tc.toolName}`
            : `Execution failed: ${tc.toolName}`
          : `Skipped ${tc.toolName}`,
        description: createdUrl ? `Created: ${createdUrl}` : step?.error || undefined,
        variant: approved ? (nextStatus === 'completed' ? 'success' : 'error') : 'info',
        durationMs: 3600
      });
    } catch (err) {
      setChatError((err as Error).message || 'Could not process approval.');
    } finally {
      setToolActionBusyId(null);
    }
  };

  const handleSend = async (customPrompt?: string, regenerateOfMessageId?: string) => {
    const promptText = customPrompt ?? input.trim();
    if ((!promptText && !attachedFile) || isBusyStreaming) return;

    setChatError(null);
    stoppedEarlyRef.current = false;
    let finalContent = promptText;
    const firstToken = finalContent.split(/\s+/)[0];
    if (Object.hasOwn(SLASH_COMMANDS, firstToken)) {
      finalContent = SLASH_COMMANDS[firstToken] + finalContent.slice(firstToken.length).trim();
    }
    if (attachedFile && !customPrompt) {
      finalContent += `\n\n[Attached File: ${attachedFile.name}]\n\`\`\`\n${attachedFile.content}\n\`\`\``;
    }
    setBittuMood('thinking');
    setBittuSpeech('Soch raha hoon…');
    resetBittuSleepTimer(true);

    if (!customPrompt) {
      setInput('');
      setAttachedFile(null);
    }

    let convId = activeConversationId;
    if (!convId) {
      try {
        const newConv = await api.createConversation(
          finalContent.substring(0, 40) + (finalContent.length > 40 ? '...' : ''),
          personalityMode,
          selectedModel
        );
        convId = newConv.id;
        setActiveConversationId(convId);
      } catch (err) {
        setChatError((err as Error).message || 'Failed to start conversation.');
        return;
      }
    }

    const tempUserMsg: FirestoreMessage = {
      id: `temp-${Date.now()}`,
      conversationId: convId,
      userId: user?.userId || 'local',
      role: 'user',
      content: finalContent,
      personalityMode,
      createdAt: new Date().toISOString()
    };

    if (settledTimerRef.current) clearTimeout(settledTimerRef.current);
    activeRunIdRef.current += 1;
    sseTargetTextRef.current = '';
    sseCompletedRef.current = false;
    displayedCountRef.current = 0;

    const collectedCalls: ToolCallExecution[] = [];
    pendingCommitRef.current = { convId, collectedCalls };

    nearBottomRef.current = true;
    setMessages(prev => [...prev, tempUserMsg]);
    setDisplayedStreamText('');
    setLiveToolCalls([]);
    setStreamStatus('streaming');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await api.streamMessage(
        convId,
        finalContent,
        personalityMode,
        selectedModel,
        chunk => {
          if (typeof chunk.fallbackActive === 'boolean') {
            setFallbackActive(chunk.fallbackActive);
          }
          if ((chunk.type === 'tool_call' || chunk.type === 'tool_result') && chunk.toolCall) {
            const incoming = chunk.toolCall;
            const idx = collectedCalls.findIndex(c => c.id === incoming.id);
            if (idx >= 0) collectedCalls[idx] = incoming;
            else collectedCalls.push(incoming);
            setLiveToolCalls([...collectedCalls]);
          } else if (chunk.type === 'token' && chunk.content) {
            sseTargetTextRef.current += chunk.content;
          } else if (chunk.type === 'error') {
            sseTargetTextRef.current += `\n[Error: ${chunk.error}]`;
          }
        },
        controller.signal,
        regenerateOfMessageId,
        buildExtraInstructions()
      );
      sseCompletedRef.current = true;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        sseCompletedRef.current = true;
      } else {
        setChatError((err as Error).message || 'Reply interrupted. Please try again.');
        sseCompletedRef.current = true;
      }
    }
  };

  const handleRegenerate = async () => {
    if (isBusyStreaming || messages.length === 0) return;
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant' && !m.id.startsWith('assistant-'));
    if (lastUser) {
      await handleSend(lastUser.content, lastAssistant?.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;
    if (desktopSettings.ctrlEnterSend) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        handleSend();
      }
    } else if (!e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const toggleRecording = () => {
    if (typeof window === 'undefined') return;
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setChatError('Voice typing is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    const langPref = user?.preferences?.language || 'hinglish';
    recognition.lang = langPref === 'hindi' ? 'hi-IN' : langPref === 'english' ? 'en-US' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(prev => (prev ? `${prev} ${transcript}` : transcript));
      }
      setIsRecording(false);
    };

    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);

    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_UPLOAD_BYTES) {
      setChatError('Please choose a text file under 512 KB (upload large PDFs in Saved Notes).');
      e.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      setAttachedFile({ name: file.name, content: text });
      setChatError(null);
      showToast({ title: `Attached ${file.name}`, variant: 'info', durationMs: 2400 });
    } catch {
      setChatError('Could not read the selected file.');
    }
    e.target.value = '';
  };

  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  const isCodeMode = personalityMode === 'developer';
  const starterCards = isCodeMode ? STARTER_CARDS_CODE : STARTER_CARDS_CHAT;
  const isEmptyState = messages.length === 0 && !isBusyStreaming;

  const handleEditLastPrompt = () => {
    if (isBusyStreaming || messages.length === 0) return;
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUser) {
      setBittuSpeech('Nothing to edit right now.');
      return;
    }
    setInput(lastUser.content);
    inputRef.current?.focus();
    setBittuSpeech('Edit your last prompt below.');
  };

  const handleCopyWholeChat = async () => {
    if (messages.length === 0) return;
    try {
      const dump = messages
        .map(m => `${m.role === 'user' ? 'You' : 'Bantai'}: ${m.content}`)
        .join('\n\n');
      await navigator.clipboard.writeText(dump);
      showToast({ title: 'Full conversation copied', variant: 'success', durationMs: 2200 });
    } catch {
      setChatError('Could not copy the conversation.');
    }
  };

  const handleCardSpotlightMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`);
  };

  const handleComposerInputChange = (val: string) => {
    setInput(val);
    if (!isBusyStreaming) {
      if (val.trim()) {
        setBittuMood('typing');
        setBittuSpeech('Sun raha hoon…');
      } else {
        setBittuMood('idle');
      }
      resetBittuSleepTimer(false);
    }
  };

  const renderModelMenuPopover = (placement: 'top' | 'bottom') => (
    <div
      role="menu"
      aria-label="Select local model and style"
      className={`animate-panel-swap absolute right-0 ${placement === 'top' ? 'top-full mt-2' : 'bottom-full mb-2'
        } w-[min(320px,calc(100vw-3rem))] rounded-2xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#191918)] shadow-[0_24px_64px_rgba(0,0,0,0.68)] p-2 z-50 text-xs text-[var(--bt-shell-text,#e2dfd7)] space-y-1`}
    >
      {APP_MODELS.map(m => {
        const isSelected = m.id === currentModel.id;
        return (
          <button
            key={m.id}
            type="button"
            role="menuitemradio"
            aria-checked={isSelected}
            onClick={() => {
              setSelectedModel(m.id);
              setComposerModelMenuOpen(false);
            }}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-left transition-colors"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-[var(--bt-shell-text,#e2dfd7)] flex items-center gap-1.5">
                <span>{m.name}</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-mute,#96928a)]">
                  {m.parameters}
                </span>
              </div>
              <p className="text-[11px] text-[var(--bt-shell-mute,#96928a)] truncate">
                {m.tagline}
              </p>
            </div>
            {isSelected && <Check size={15} className="text-[var(--bt-shell-green,#84a96c)] shrink-0" />}
          </button>
        );
      })}

      <div className="my-1 border-t border-[var(--bt-shell-line,#ffffff14)]" />

      <button
        type="button"
        aria-expanded={composerStyleExpanded}
        onClick={() => setComposerStyleExpanded(v => !v)}
        className="w-full min-h-[40px] flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors"
      >
        <span className="font-medium text-[var(--bt-shell-text,#e2dfd7)]">Style</span>
        <span className="inline-flex items-center gap-1 text-[var(--bt-shell-mute,#96928a)]">
          <span>{COMPOSER_STYLE_OPTIONS.find(s => s.id === personalityMode)?.label || 'Balanced'}</span>
          <ChevronRight
            size={13}
            className={`transition-transform duration-150 ${composerStyleExpanded ? 'rotate-90' : ''}`}
          />
        </span>
      </button>

      {composerStyleExpanded && (
        <div className="grid grid-cols-2 gap-1 px-2 pb-1">
          {COMPOSER_STYLE_OPTIONS.map(opt => {
            const activeStyle = personalityMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPersonalityMode(opt.id);
                  setComposerModelMenuOpen(false);
                  setComposerStyleExpanded(false);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-left flex items-center justify-between transition-colors ${activeStyle
                  ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.18)] text-[var(--bt-shell-green,#84a96c)] font-semibold'
                  : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.06] text-[var(--bt-shell-mute,#96928a)]'
                  }`}
              >
                <span>{opt.label}</span>
                {activeStyle && <Check size={12} />}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setComposerModelMenuOpen(false);
          setComposerStyleExpanded(false);
          try {
            window.sessionStorage.setItem('bantai_target_settings_tab', 'models');
          } catch {
          }
          setActiveView('settings');
          setTimeout(
            () => window.dispatchEvent(new CustomEvent('bantai:open-settings-tab', { detail: 'models' })),
            40
          );
        }}
        className="w-full min-h-[40px] flex items-center justify-between px-3 py-1.5 rounded-xl hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors"
      >
        <span className="font-medium text-[var(--bt-shell-text,#e2dfd7)]">More models</span>
        <ChevronRight size={13} className="text-[var(--bt-shell-mute,#96928a)]" />
      </button>

      <div className="mt-1 pt-2 px-3 pb-1 border-t border-[var(--bt-shell-line,#ffffff14)] text-[11px] leading-relaxed text-[var(--bt-shell-mute,#96928a)]">
        100% local via Ollama — zero message caps or external billing.
      </div>
    </div>
  );

  const renderPlusMenuPopover = (placement: 'top' | 'bottom', allowThreadActions: boolean) => (
    <div
      role="menu"
      aria-label="Composer options"
      className={`animate-panel-swap absolute left-0 ${placement === 'top' ? 'top-full mt-2' : 'bottom-full mb-2'
        } w-56 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#191918)] shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-1.5 z-50 text-xs text-[var(--bt-shell-text,#e2dfd7)] space-y-0.5`}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setComposerPlusMenuOpen(false);
          fileInputRef.current?.click();
        }}
        className="w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition-colors"
      >
        <span className="flex items-center gap-2.5">
          <FileText size={14} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" />
          <span>Upload file</span>
        </span>
        <span className="font-mono text-[10px] text-[var(--bt-shell-mute,#96928a)]">Ctrl+U</span>
      </button>

      {allowThreadActions && messages.length > 0 && (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setComposerPlusMenuOpen(false);
              handleEditLastPrompt();
            }}
            className="w-full min-h-[36px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition-colors"
          >
            <Pencil size={14} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" />
            <span>Edit last message</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setComposerPlusMenuOpen(false);
              handleCopyWholeChat();
            }}
            className="w-full min-h-[36px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition-colors"
          >
            <Copy size={14} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" />
            <span>Copy conversation</span>
          </button>
        </>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setComposerPlusMenuOpen(false);
          setActiveView('apps');
        }}
        className="w-full min-h-[36px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition-colors"
      >
        <Sparkles size={14} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" />
        <span>Plugins &amp; Skills</span>
      </button>

      <div className="my-1 border-t border-[var(--bt-shell-line,#ffffff14)]" />
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={ttsEnabled}
        onClick={() => {
          setTtsEnabled(t => !t);
          setComposerPlusMenuOpen(false);
        }}
        className="w-full min-h-[36px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left transition-colors"
      >
        <span className="flex items-center gap-2.5">
          <Volume2 size={14} className="text-[var(--bt-shell-mute,#96928a)] shrink-0" />
          <span>Auto-read replies</span>
        </span>
        {ttsEnabled && <Check size={14} className="text-[var(--bt-shell-green,#84a96c)]" />}
      </button>
    </div>
  );

  const renderComposerBox = (centered: boolean) => {
    const fileInputEl = (
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.markdown,.json,.csv,.log,.pdf"
        onChange={handleFileUpload}
        className="hidden"
      />
    );

    const attachmentChip = attachedFile ? (
      <div className="mb-2 inline-flex items-center gap-2 max-w-full px-2.5 py-1 rounded-lg bg-black/[0.06] dark:bg-white/[0.08] border border-black/10 dark:border-white/[0.12] text-xs text-[var(--bt-shell-text,#e2dfd7)]">
        <FileText size={13} className="text-[var(--bt-shell-green,#84a96c)] shrink-0" />
        <span className="truncate font-mono">{attachedFile.name}</span>
        <button
          type="button"
          onClick={() => setAttachedFile(null)}
          aria-label="Remove attached file"
          className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]"
        >
          <X size={13} />
        </button>
      </div>
    ) : null;

    if (!centered) {
      return (
        <div className="w-full max-w-[718px] mx-auto">
          {fileInputEl}
          {attachmentChip}

          <div className="bittu-composer-pill flex items-end gap-2 px-3 py-2 transition-all">
            <div ref={composerPlusMenuRef} className="relative flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setComposerPlusMenuOpen(v => !v)}
                aria-haspopup="menu"
                aria-expanded={composerPlusMenuOpen}
                aria-label="Add files or actions"
                title="Add files or actions"
                className="w-8 h-8 rounded-full text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors flex items-center justify-center"
              >
                <Plus size={17} strokeWidth={2} />
              </button>
              {composerPlusMenuOpen && renderPlusMenuPopover('bottom', true)}
            </div>

            <textarea
              ref={inputRef}
              value={input}
              onChange={e => handleComposerInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isCodeMode ? 'Describe code or follow up…' : 'Write a message…'}
              aria-label="Chat message input"
              rows={1}
              className="flex-1 min-w-0 bg-transparent border-0 text-[15px] leading-[1.45] text-[var(--bt-shell-text,#e2dfd7)] placeholder-[var(--bt-shell-mute,#96928a)] focus:outline-none focus-visible:outline-none resize-none max-h-[160px] overflow-y-auto py-1"
            />

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                title={isRecording ? 'Stop listening' : 'Voice dictation'}
                className={`w-8 h-8 rounded-full transition-colors flex items-center justify-center ${isRecording
                  ? 'bg-[#ef4444]/15 text-[#ef4444]'
                  : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                  }`}
              >
                {isRecording ? <MicOff size={15} /> : <Mic size={15} />}
              </button>

              {streamStatus === 'streaming' ? (
                <button
                  type="button"
                  onClick={stopStreamEarly}
                  aria-label="Stop response"
                  title="Stop generating"
                  className="w-8 h-8 rounded-full bg-black/[0.08] dark:bg-white/[0.12] hover:bg-[#ef4444]/20 border border-black/10 dark:border-white/[0.14] text-[var(--bt-shell-text,#e2dfd7)] hover:text-[#f87171] flex items-center justify-center transition-colors"
                >
                  <Square size={11} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusyStreaming || (!input.trim() && !attachedFile)}
                  onClick={() => handleSend()}
                  aria-label="Send message"
                  title="Send message"
                  className="bittu-send-btn w-8 h-8 rounded-full disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all"
                >
                  <ArrowUp size={16} strokeWidth={2.25} />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-2 pt-1.5 text-[11px] text-[var(--bt-shell-mute,#96928a)]">
            <span className="truncate">
              Bantai is AI and can make mistakes. Please double-check responses.
            </span>

            <div ref={composerModelMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setComposerModelMenuOpen(v => !v);
                  setComposerStyleExpanded(false);
                }}
                aria-haspopup="menu"
                aria-expanded={composerModelMenuOpen}
                aria-label="Model and style selector"
                className="inline-flex items-center gap-1 rounded-md hover:bg-black/[0.05] dark:hover:bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] transition-colors"
              >
                <span className="font-semibold text-[var(--bt-shell-text,#e2dfd7)]">{currentModel.shortName}</span>
                <span className="opacity-80">
                  {COMPOSER_STYLE_OPTIONS.find(s => s.id === personalityMode)?.label || 'Balanced'}
                </span>
                <ChevronDown
                  size={12}
                  className={`transition-transform duration-150 ${composerModelMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {composerModelMenuOpen && renderModelMenuPopover('bottom')}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full max-w-[718px] mt-1">
        <div className="bittu-composer-box px-4 pt-3 pb-2.5 transition-all">
          {fileInputEl}
          {attachmentChip}

          <textarea
            ref={inputRef}
            value={input}
            onChange={e => handleComposerInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isCodeMode
                ? 'Paste code or describe what to build…'
                : 'How can I help you today?'
            }
            aria-label="Chat message input"
            rows={2}
            className="w-full bg-transparent border-0 text-[15px] leading-[1.45] text-[var(--bt-shell-text,#e2dfd7)] placeholder-[var(--bt-shell-mute,#96928a)] focus:outline-none focus-visible:outline-none resize-none max-h-[176px] overflow-y-auto px-0.5 min-h-[44px]"
          />

          <div className="flex items-center justify-between gap-2 pt-2">
            {/* Left: '+' menu + Claude-style Chat | Code switcher */}
            <div className="flex items-center gap-1.5">
              <div ref={composerPlusMenuRef} className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setComposerPlusMenuOpen(v => !v)}
                  aria-haspopup="menu"
                  aria-expanded={composerPlusMenuOpen}
                  aria-label="Add files or actions"
                  title="Add files or actions"
                  className="w-8 h-8 rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] transition-colors flex items-center justify-center"
                >
                  <Plus size={17} strokeWidth={2} />
                </button>
                {composerPlusMenuOpen && renderPlusMenuPopover('top', false)}
              </div>

              <div
                role="group"
                aria-label="Empty state mode switch"
                className="inline-flex items-center rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.04] p-0.5 text-[12px] font-medium"
              >
                <button
                  type="button"
                  aria-pressed={!isCodeMode}
                  onClick={() => {
                    if (isCodeMode) setPersonalityMode('balanced');
                  }}
                  className={`h-7 px-2.5 rounded-md transition-colors ${!isCodeMode
                    ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--bt-shell-text,#e2dfd7)] font-semibold'
                    : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
                    }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  aria-pressed={isCodeMode}
                  onClick={() => setPersonalityMode('developer')}
                  className={`h-7 px-2.5 rounded-md transition-colors ${isCodeMode
                    ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--bt-shell-text,#e2dfd7)] font-semibold'
                    : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)]'
                    }`}
                >
                  Code
                </button>
              </div>
            </div>

            {/* Right: Model selector + Mic + Claude square-rounded Up-Arrow / Stop */}
            <div className="flex items-center gap-1.5">
              <div ref={composerModelMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setComposerModelMenuOpen(v => !v);
                    setComposerStyleExpanded(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={composerModelMenuOpen}
                  aria-label="Model and style selector"
                  className="h-8 inline-flex items-center gap-1 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] px-2.5 text-[12.5px] font-medium text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] transition-colors"
                >
                  <span className="font-semibold text-[var(--bt-shell-text,#e2dfd7)]">{currentModel.shortName}</span>
                  <span className="hidden sm:inline opacity-80">
                    {COMPOSER_STYLE_OPTIONS.find(s => s.id === personalityMode)?.label || 'Balanced'}
                  </span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-150 ${composerModelMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {composerModelMenuOpen && renderModelMenuPopover('top')}
              </div>

              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                title={isRecording ? 'Stop listening' : 'Voice dictation'}
                className={`w-8 h-8 rounded-lg transition-colors flex items-center justify-center ${isRecording
                  ? 'bg-[#ef4444]/15 text-[#ef4444]'
                  : 'text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                  }`}
              >
                {isRecording ? <MicOff size={15} /> : <Mic size={15} />}
              </button>

              {streamStatus === 'streaming' ? (
                <button
                  type="button"
                  onClick={stopStreamEarly}
                  aria-label="Stop response"
                  title="Stop generating"
                  className="w-8 h-8 rounded-lg bg-black/[0.08] dark:bg-white/[0.12] hover:bg-[#ef4444]/20 border border-black/10 dark:border-white/[0.14] text-[var(--bt-shell-text,#e2dfd7)] hover:text-[#f87171] flex items-center justify-center transition-colors"
                >
                  <Square size={11} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusyStreaming || (!input.trim() && !attachedFile)}
                  onClick={() => handleSend()}
                  aria-label="Send message"
                  title="Send message"
                  className="bittu-send-btn w-8 h-8 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-all"
                >
                  <ArrowUp size={16} strokeWidth={2.25} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex h-full overflow-hidden relative bg-transparent text-[var(--bt-shell-text,#e2dfd7)]">
      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative z-10 bg-transparent overflow-hidden">
        <AmbientParticles theme={theme} />
        {/* Sub-Toolbar */}
        {(messages.length > 0 || isBusyStreaming) && (
          <h1 className="sr-only">BANTAI Chat Workspace</h1>
        )}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {streamStatus === 'streaming'
            ? 'BANTAI is generating a response.'
            : streamStatus === 'settling'
              ? 'BANTAI response complete.'
              : copiedId
                ? 'Message copied to clipboard.'
                : correctionSavedId
                  ? 'Correction saved to persistent memory.'
                  : ''}
        </div>
        <div className="min-h-[42px] px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[var(--bt-shell-line,#ffffff14)] bg-transparent shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              ref={historyToggleRef}
              type="button"
              onClick={() => window.dispatchEvent(new Event('bantai:toggle-sidebar'))}
              aria-expanded={historyOpen}
              aria-label="Toggle chat history"
              title={historyOpen ? 'Hide sidebar' : 'Show sidebar'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              {historyOpen ? <PanelLeftClose size={15} /> : <PanelLeft size={15} />}
            </button>

            <span className="text-[14px] font-medium text-[var(--bt-shell-text,#e2dfd7)] truncate max-w-[260px] sm:max-w-[420px]">
              {activeConversation?.title || 'New chat'}
            </span>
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
              <RotateCcw size={12} />
              <span>Demo · Reset</span>
            </button>
          )}
        </div>

        {/* Scrollable Message Viewport */}
        <div
          ref={scrollContainerRef}
          onScroll={checkNearBottom}
          className="flex-1 overflow-y-auto px-3 sm:px-6 pt-4 pb-6 relative"
        >
          {fallbackActive && (
            <div className="max-w-[718px] mx-auto mb-3 px-4 py-2 rounded-2xl bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] border border-[rgb(var(--bt-shell-accent-rgb)/0.4)] text-[var(--bt-shell-text,#e2dfd7)] text-xs font-medium flex items-center justify-between gap-2">
              <span>
                Offline Helper Active — Ollama is unreachable right now; built-in offline responses are active.
              </span>
              <button
                type="button"
                onClick={() => setFallbackActive(false)}
                className="min-h-[44px] px-2 text-xs font-bold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {chatError && (
            <div
              role="alert"
              className="max-w-[718px] mx-auto mb-4 p-3 rounded-2xl bg-[#fee2e2] border border-[#dc2626]/40 text-[#7f1d1d] text-xs font-semibold"
            >
              {chatError}
            </div>
          )}

          {isEmptyState ? (
            <div className="max-w-[718px] mx-auto min-h-full flex flex-col items-center justify-center py-6 pb-[4vh] px-1 space-y-5">
              <div className="flex flex-col items-center text-center space-y-2.5">
                <p className="inline-flex items-center gap-2 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.04] px-3.5 py-1 font-mono text-[11px] font-semibold tracking-wide text-[var(--bt-shell-green,#84a96c)]">
                  <span>Apna Model. Apna Dimaag. Apna AI.</span>
                </p>

                <BittuMascot
                  mood={bittuMood}
                  speech={bittuSpeech}
                  onQuip={line => {
                    setBittuMood('idle');
                    setBittuSpeech(line);
                    resetBittuSleepTimer(false);
                  }}
                />

                <h1 className="bittu-ask-heading font-display text-2xl sm:text-[34px] font-semibold tracking-[-0.035em] leading-tight">
                  {isCodeMode ? 'Bol bantai, what are we building?' : 'Bol bantai, what can I help with?'}
                </h1>
              </div>

              {renderComposerBox(true)}

              {/* 3 Spotlight Starter Cards matching exact HTML grid & hover aura */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 w-full">
                {starterCards.map((card, cIdx) => (
                  <button
                    key={card.title}
                    type="button"
                    onPointerMove={handleCardSpotlightMove}
                    onClick={() => {
                      setPersonalityMode(card.mode);
                      handleSend(card.prompt);
                    }}
                    className="bittu-glass-card bittu-spotlight-card group min-h-[100px] rounded-[18px] p-4 text-left hover:border-[rgb(var(--bt-shell-accent-rgb)/0.5)] hover:-translate-y-1 transition-all flex flex-col justify-between gap-2.5 hover:shadow-[0_14px_36px_rgba(0,0,0,0.45),0_0_24px_rgb(var(--bt-shell-accent-rgb)/0.14)]"
                  >
                    <div className="space-y-1 relative z-10">
                      <p className="text-[15px] font-bold text-[var(--bt-shell-text,#e2dfd7)] group-hover:text-[var(--bt-shell-green,#84a96c)] transition-colors">
                        {card.title}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--bt-shell-mute,#96928a)]">
                        {card.detail}
                      </p>
                    </div>
                    <div className="relative z-10 flex items-center justify-between font-mono text-[10px] text-[var(--bt-shell-mute,#96928a)] pt-2 border-t border-[var(--bt-shell-line,#ffffff14)]">
                      <span className="inline-flex items-center gap-1">
                        {cIdx === 0 ? <Sparkles size={11} className="text-[var(--bt-shell-green,#84a96c)]" /> : cIdx === 1 ? <Code2 size={11} className="text-[#f5c52c]" /> : <BookOpen size={11} className="text-[#8b6cf0]" />}
                        {card.accent}
                      </span>
                      <span aria-hidden="true" className="group-hover:translate-x-0.5 transition-transform">→</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bantai-chat-list max-w-[718px] mx-auto space-y-6 pt-2">
              <div className="bittu-mascot-wrap flex flex-col items-center pb-1">
                <BittuMascot
                  mood={bittuMood}
                  speech={bittuSpeech}
                  compact
                  onQuip={line => {
                    setBittuMood('idle');
                    setBittuSpeech(line);
                    resetBittuSleepTimer(false);
                  }}
                />
              </div>
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const fb = feedbackMap[msg.id];
                const isLastAssistant = !isUser && idx === lastAssistantIdx;

                return (
                  <div
                    key={msg.id}
                    className={`bantai-chat-msg flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {isUser ? (
                      <div className="bubble-user px-4 py-2.5 max-w-[85%] sm:max-w-[75%] text-[14.5px] font-normal whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-2">
                        <div className="bubble-assistant">
                          <FormattedContent content={msg.content} />
                        </div>

                        {Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0 && (
                          <div className="space-y-2">
                            {msg.toolCalls.map(tc => {
                              const resObj =
                                tc.result && typeof tc.result === 'object'
                                  ? (tc.result as Record<string, unknown>)
                                  : null;
                              const safeResultUrl =
                                typeof resObj?.url === 'string' && /^https?:\/\//i.test(resObj.url)
                                  ? resObj.url
                                  : null;
                              return (
                                <div
                                  key={tc.id}
                                  data-testid={`chat-tool-card-${tc.toolName}`}
                                  className={`p-3.5 rounded-2xl border text-xs space-y-2 ${tc.status === 'requires_approval'
                                    ? 'bg-[#ffb800]/12 border-[#ffb800]/45 text-[var(--t)]'
                                    : tc.status === 'failed'
                                      ? 'bg-[#ef4444]/10 border-[#ef4444]/35 text-[var(--t)]'
                                      : 'bg-[var(--s1)] border-black/10 dark:border-white/[0.08] text-[var(--t)]'
                                    }`}
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--t)]">
                                      {tc.status === 'requires_approval' ? (
                                        <ShieldAlert size={14} className="text-[#b45309] dark:text-[#ffb800]" aria-hidden="true" />
                                      ) : (
                                        <Wrench size={14} className="text-[#ffb800]" aria-hidden="true" />
                                      )}
                                      <span>{tc.toolName}</span>
                                      {tc.riskLevel && (
                                        <span className="px-2 py-0.5 rounded-full bg-[var(--s2)] text-[10px] uppercase text-[var(--t2)]">
                                          {tc.riskLevel}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] font-mono uppercase font-semibold text-[var(--t2)]">{tc.status}</span>
                                  </div>
                                  {tc.previewSummary && (
                                    <p className="text-[11px] text-[var(--t2)] font-mono break-words">{tc.previewSummary}</p>
                                  )}
                                  {tc.status === 'completed' && safeResultUrl && (
                                    <a
                                      href={safeResultUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)] hover:underline"
                                    >
                                      <ExternalLink size={12} />
                                      <span>Open result ({safeResultUrl})</span>
                                    </a>
                                  )}
                                  {tc.status === 'completed' && !safeResultUrl && resObj && (
                                    <pre className="p-2 rounded-lg bg-black/80 text-white/90 text-[11px] font-mono overflow-x-auto max-h-36">
                                      {JSON.stringify(resObj, null, 2)}
                                    </pre>
                                  )}
                                  {tc.status === 'failed' && tc.error && (
                                    <p className="text-[11px] text-red-500 font-medium break-words">{tc.error}</p>
                                  )}
                                  {tc.status === 'requires_approval' && tc.planId && tc.stepIndex !== undefined && (
                                    <div className="space-y-2 pt-1">
                                      {user?.mfaEnabled && (
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          maxLength={6}
                                          value={toolTotpMap[tc.id] || ''}
                                          onChange={e =>
                                            setToolTotpMap(prev => ({
                                              ...prev,
                                              [tc.id]: e.target.value.replace(/\D/g, '').slice(0, 6)
                                            }))
                                          }
                                          placeholder="2FA 6-digit code"
                                          aria-label="2FA 6-digit authenticator code"
                                          className="w-40 h-8 px-2.5 rounded-lg bg-black/[0.06] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs font-mono outline-none"
                                        />
                                      )}
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <button
                                          type="button"
                                          disabled={toolActionBusyId === tc.id}
                                          onClick={() => handleInlineToolDecision(tc, true)}
                                          className="min-h-[44px] px-4 py-1.5 rounded-full bg-[#3ce8a6] hover:bg-[#34d399] disabled:opacity-50 text-[#111110] text-xs font-bold flex items-center gap-1 transition-colors"
                                        >
                                          <CheckCircle2 size={14} />
                                          <span>Approve &amp; Run</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={toolActionBusyId === tc.id}
                                          onClick={() => handleInlineToolDecision(tc, false)}
                                          className="min-h-[44px] px-4 py-1.5 rounded-full bg-[#fee2e2] hover:bg-[#fecaca] border border-[#dc2626]/35 text-[#7f1d1d] text-xs font-semibold flex items-center gap-1 transition-colors"
                                        >
                                          <XCircle size={14} />
                                          <span>Skip</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Finalized Message Footer: Feedback, Copy, Regenerate, Speak */}
                        <div className="flex items-center gap-1.5 pl-0.5 text-[var(--t2)] flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Thumbs up feedback"
                            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--s2)] transition-colors ${fb === 'up' ? 'text-[#059669]' : 'hover:text-[var(--t)]'
                              }`}
                          >
                            <ThumbsUp size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'down')}
                            aria-label="Thumbs down feedback"
                            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--s2)] transition-colors ${fb === 'down' ? 'text-[#dc2626]' : 'hover:text-[var(--t)]'
                              }`}
                          >
                            <ThumbsDown size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg.content).catch(() => { });
                              setCopiedId(msg.id);
                              showToast({ title: 'Response copied to clipboard', variant: 'success', durationMs: 2200 });
                              setTimeout(() => setCopiedId(null), 1500);
                              if (
                                !msg.id.startsWith('temp-') &&
                                !msg.id.startsWith('assistant-') &&
                                !signaledCopiedRef.current.has(msg.id)
                              ) {
                                signaledCopiedRef.current.add(msg.id);
                                api.sendSignal(msg.id, 'copied').catch(() => { });
                              }
                            }}
                            aria-label="Copy response"
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--s2)] hover:text-[var(--t)] text-xs font-mono transition-colors"
                          >
                            {copiedId === msg.id ? <AnimatedCheck size={14} className="text-[#059669]" /> : <Copy size={13} />}
                            <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => speakText(msg.content)}
                            aria-label="Speak response"
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--s2)] hover:text-[var(--t)] text-xs font-mono transition-colors"
                          >
                            <Volume2 size={13} />
                            <span>Speak</span>
                          </button>
                          {isLastAssistant && (
                            <button
                              type="button"
                              disabled={isBusyStreaming}
                              onClick={handleRegenerate}
                              aria-label="Regenerate response"
                              className="group cx-btn min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--s2)] hover:text-[var(--t)] text-xs font-mono transition-colors disabled:opacity-40"
                            >
                              <RefreshCw size={13} className="transition-transform duration-300 group-hover:rotate-180" />
                              <span>Regenerate</span>
                            </button>
                          )}
                          {correctionSavedId === msg.id && (
                            <span className="text-xs font-mono font-bold text-[#059669]">Saved your preferred reply</span>
                          )}
                        </div>

                        {correctingMsgId === msg.id && (
                          <div className="p-3.5 rounded-2xl bg-[var(--s1)] border border-[#ffb800]/50 space-y-2.5">
                            <div className="flex items-center justify-between text-xs text-[var(--t)] font-semibold">
                              <span>Suggest a better phrasing so BANTAI adapts locally:</span>
                              <button
                                type="button"
                                onClick={() => setCorrectingMsgId(null)}
                                className="min-h-[44px] px-2 text-[var(--t2)] hover:text-[var(--t)] underline"
                              >
                                Close
                              </button>
                            </div>
                            <textarea
                              value={correctionDraft}
                              onChange={e => setCorrectionDraft(e.target.value)}
                              placeholder="Write your preferred phrasing (at least 10 characters)..."
                              rows={2}
                              className="w-full bg-[var(--bg)] border border-black/15 dark:border-white/15 rounded-xl px-3 py-2 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[#ffb800]"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={savingCorrection || correctionDraft.trim().length < 10}
                                onClick={() => handleSubmitCorrection(msg.id)}
                                className="min-h-[44px] px-4 py-1.5 rounded-full bg-[#ffb800] hover:bg-[#ffc933] disabled:opacity-40 text-[#14110f] text-xs font-bold"
                              >
                                {savingCorrection ? 'Saving...' : 'Save Suggestion'}
                              </button>
                            </div>
                          </div>
                        )}

                        {isLastAssistant && !isBusyStreaming && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleRegenerate}
                              className="min-h-[36px] rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-white/[0.05] px-3 py-1 text-xs text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:border-[var(--bt-shell-green,#84a96c)] transition-colors"
                            >
                              ↻ Try again
                            </button>
                            {FOLLOW_UP_ACTIONS.map(chip => (
                              <button
                                key={chip.label}
                                type="button"
                                onClick={() => handleSend(chip.prompt)}
                                className="min-h-[36px] rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-white/[0.05] px-3 py-1 text-xs text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:border-[var(--bt-shell-green,#84a96c)] transition-colors"
                              >
                                {chip.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Active Inline Streaming Turn */}
              {isBusyStreaming && (
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-[var(--t2)] font-mono">
                      <AutoEmblem size={20} alt="BANTAI brand logo" />
                      <span className="font-bold text-[var(--t)]">BANTAI</span>
                      <span className="telemetry-chip text-[10px]">{currentModel.shortName}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${streamStatus === 'settling'
                          ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] border-[rgb(var(--bt-shell-accent-rgb)/0.35)] text-[var(--bt-shell-green,#84a96c)]'
                          : 'bg-[#8b6cf0]/15 border-[#8b6cf0]/35 text-[#a78bfa]'
                          }`}
                      >
                        {streamStatus === 'settling' ? 'SORTED' : 'RUNNING'}
                      </span>
                    </div>

                    {streamStatus === 'streaming' && (
                      <button
                        type="button"
                        onClick={stopStreamEarly}
                        aria-label="Stop response generation"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#ef4444] hover:bg-[#dc2626] text-white text-xs font-bold transition-colors"
                      >
                        <Square size={11} fill="currentColor" />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>

                  {liveToolCalls.map(tc => (
                    <div
                      key={tc.id}
                      className="p-3 rounded-2xl bg-[var(--s1)] border border-[#ffb800]/45 text-xs font-mono text-[var(--t)] flex items-center justify-between"
                    >
                      <span>Helper action: {tc.toolName} — {tc.previewSummary || tc.status}</span>
                      <span className="uppercase font-bold text-[#ffb800]">{tc.status}</span>
                    </div>
                  ))}

                  <div ref={streamContentContainerRef} className="bubble-assistant">
                    <FormattedContent content={displayedStreamText} showCursorSlot />
                    {streamStatus === 'streaming' && !reducedMotion && (
                      <div className="bittu-running-strip mt-2" aria-hidden="true" />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {userScrolledAway && !isEmptyState && (
            <div className="sticky bottom-3 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="pointer-events-auto min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--bt-shell-card,#21211f)] border border-[var(--bt-shell-line,#ffffff14)] text-xs font-semibold text-[var(--bt-shell-green,#84a96c)] shadow-lg"
              >
                <ArrowDown size={14} />
                <span>↓ Latest</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Bottom Composer (only when chat thread is active) */}
        {!isEmptyState && (
          <div className="shrink-0 bg-transparent pt-1.5 pb-3.5 px-3 sm:px-6 z-20">
            {renderComposerBox(false)}
          </div>
        )}
      </div>
    </div>
  );
}

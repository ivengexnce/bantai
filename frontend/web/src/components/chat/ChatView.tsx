'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { resolveModel } from '../../lib/models';
import { FormattedContent } from '../../lib/markdownStream';
import { useInlineAutoCursor } from '../auto/AutoTypingCursor';
import { AutoEmblem } from '../auto/AutoEmblem';
import { LineMaskReveal } from '../ui/Cinematic';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';
import { FirestoreMessage, ToolCallExecution } from '@bantai/shared';
import {
  Send,
  Square,
  Mic,
  MicOff,
  Paperclip,
  Volume2,
  VolumeX,
  Copy,
  Check,
  MessageSquare,
  Plus,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  PanelLeft,
  PanelLeftClose,
  Search,
  Wrench,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ArrowDown
} from 'lucide-react';

const MAX_UPLOAD_BYTES = 512 * 1024;
const SETTLE_DELAY_MS = 90;
const SMART_SCROLL_THRESHOLD_PX = 96;

const SUGGESTION_CHIPS = [
  'Help me plan my week with practical daily steps',
  'Explain this concept simply in clear Hinglish and English',
  'Draft a warm yet firm follow-up message for a client',
  'Write an Express middleware with rate limiting'
];

export function ChatView() {
  const {
    user,
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    personalityMode,
    selectedModel,
    refreshConversations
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
  const [correctingMsgId, setCorrectingMsgId] = useState<string | null>(null);
  const [correctionDraft, setCorrectionDraft] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [correctionSavedId, setCorrectionSavedId] = useState<string | null>(null);
  const [userScrolledAway, setUserScrolledAway] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [confirmDeleteConvId, setConfirmDeleteConvId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setHistoryOpen(true);
    }
    api.getHealth()
      .then(res => {
        if (res?.aiEngine && !res.aiEngine.isAlive) {
          setFallbackActive(true);
        }
      })
      .catch(() => {});

    return () => {
      abortControllerRef.current?.abort();
      if (settledTimerRef.current) clearTimeout(settledTimerRef.current);
    };
  }, []);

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
            api.sendSignal(lastSynced.id, 'stop_early').catch(() => {});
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

  const handleNewChat = async () => {
    setChatError(null);
    setActiveConversationId(null);
    setMessages([]);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!confirmDeleteConvId) return;
    const t = setTimeout(() => setConfirmDeleteConvId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmDeleteConvId]);

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (confirmDeleteConvId !== convId) {
      setConfirmDeleteConvId(convId);
      return;
    }
    setConfirmDeleteConvId(null);
    try {
      await api.deleteConversation(convId);
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
      showToast({ title: 'Conversation removed', variant: 'info', durationMs: 2600 });
    } catch (err) {
      setChatError((err as Error).message || 'Could not delete conversation.');
    }
  };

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
      const updatedPlan = await api.approveAgentStep(tc.planId, tc.stepIndex, approved);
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
      showToast({
        title: approved ? `Executed ${tc.toolName}` : `Skipped ${tc.toolName}`,
        variant: approved ? 'success' : 'info',
        durationMs: 3200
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
    if (attachedFile && !customPrompt) {
      finalContent += `\n\n[Attached File: ${attachedFile.name}]\n\`\`\`\n${attachedFile.content}\n\`\`\``;
    }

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
        regenerateOfMessageId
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
    if (e.key === 'Enter' && !e.shiftKey) {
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

  const filteredConversations = conversations.filter(c =>
    (c.title || 'New Chat').toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <div className="flex-1 flex h-full overflow-hidden relative bg-[var(--bg)] text-[var(--t)]">
      {/* Collapsible Conversation History Drawer (Mobile overlay + Desktop sidebar) */}
      {historyOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-black/50 z-20"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Conversation history"
            className="fixed lg:static inset-y-0 left-14 sm:left-16 lg:left-auto w-64 max-w-[calc(100vw-4rem)] bg-[var(--s1)] border-r-2 border-[var(--line)] flex flex-col shrink-0 z-30 h-full"
          >
            <div className="p-3 border-b-2 border-[var(--line)] space-y-2.5">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full min-h-[44px] py-2 px-3 rounded-lg bg-[#ffc619] hover:bg-[#ffd754] text-[#14110f] border-2 border-[#14110f] shadow-[2px_2px_0_#14110f] text-xs font-black flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus size={15} />
                <span>New Chat</span>
              </button>

              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--t2)]" aria-hidden="true" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                  placeholder="Search past chats..."
                  aria-label="Search conversation history"
                  className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-lg pl-8 pr-2.5 py-2 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[var(--y)]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredConversations.length === 0 ? (
                <div className="text-center py-6 px-3 space-y-2.5">
                  <p className="text-xs text-[var(--t2)]">
                    {historySearch.trim()
                      ? `No chats match "${historySearch.trim()}". Try another keyword or start a new chat.`
                      : 'No saved threads yet — type a question below to begin.'}
                  </p>
                  {historySearch.trim() && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch('')}
                      className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs font-bold text-[var(--t)] hover:bg-[var(--s2)]"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              ) : (
                filteredConversations.map(conv => {
                  const isActive = conv.id === activeConversationId;
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center justify-between gap-1 rounded-lg transition-colors ${
                        isActive
                          ? 'bg-[#ffc619] text-[#14110f] border-2 border-[#14110f]'
                          : 'hover:bg-[var(--s2)] text-[var(--t)] border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConversationId(conv.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                            setHistoryOpen(false);
                          }
                        }}
                        className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2 px-2.5 py-2 text-left rounded-lg"
                      >
                        <MessageSquare
                          size={14}
                          className={isActive ? 'text-[#14110f] shrink-0' : 'text-[var(--t2)] shrink-0'}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{conv.title || 'New Chat'}</p>
                          <p
                            className={`text-[10px] font-mono truncate ${
                              isActive ? 'text-[#2d2508]' : 'text-[var(--t2)]'
                            }`}
                          >
                            {conv.personalityMode} · {conv.modelId || 'lite'}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={e => handleDeleteConversation(e, conv.id)}
                        aria-label={
                          confirmDeleteConvId === conv.id
                            ? `Confirm delete conversation ${conv.title || conv.id}`
                            : `Delete conversation ${conv.title || conv.id}`
                        }
                        title={confirmDeleteConvId === conv.id ? 'Click again to confirm delete' : 'Delete chat'}
                        className={`min-h-[44px] inline-flex items-center justify-center rounded-md transition-all shrink-0 ${
                          confirmDeleteConvId === conv.id
                            ? 'bg-[#ef4444] text-white px-2.5 text-[11px] font-bold'
                            : isActive
                              ? 'min-w-[44px] text-[#14110f] hover:bg-[#14110f]/10'
                              : 'min-w-[44px] text-[var(--t2)] hover:bg-[#ef4444]/15 hover:text-[#ef4444]'
                        }`}
                      >
                        {confirmDeleteConvId === conv.id ? 'Confirm?' : <Trash2 size={14} />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </>
      )}

      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative z-10 bg-[var(--bg)]">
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
        <div className="min-h-[48px] px-3 sm:px-5 flex items-center justify-between gap-2 border-b-2 border-[var(--line)] bg-[var(--s1)] shrink-0 text-xs">
          <button
            ref={historyToggleRef}
            type="button"
            onClick={() => setHistoryOpen(o => !o)}
            aria-expanded={historyOpen}
            aria-label="Toggle chat history"
            className="inline-flex items-center gap-1.5 text-[var(--t)] hover:text-[#2b3cff] font-bold transition-colors min-h-[44px] px-2 rounded-lg hover:bg-[var(--s2)]"
          >
            {historyOpen ? <PanelLeftClose size={15} /> : <PanelLeft size={15} />}
            <span>{historyOpen ? 'Hide History' : `Chats (${conversations.length})`}</span>
          </button>

          <div className="flex items-center gap-2 font-mono text-[var(--t2)] truncate">
            <span className="capitalize font-bold text-[var(--t)]">{personalityMode}</span>
            <span>·</span>
            <span className="font-bold text-[#2b3cff] dark:text-[#ffc619]">{currentModel.shortName}</span>
            <span className="hidden sm:inline text-[var(--t2)]">
              ({currentModel.charsPerSec} chars/s)
            </span>
          </div>
        </div>

        {/* Scrollable Message Viewport */}
        <div
          ref={scrollContainerRef}
          onScroll={checkNearBottom}
          className="flex-1 overflow-y-auto px-3 sm:px-6 pt-5 pb-6 relative"
        >
          {fallbackActive && (
            <div className="max-w-3xl mx-auto mb-3 px-3.5 py-2 rounded-xl bg-[#ffc619] border-2 border-[#14110f] text-[#14110f] text-xs font-bold flex items-center justify-between gap-2 shadow-[3px_3px_0_#14110f]">
              <span>
                Offline Helper Active — Ollama is unreachable right now; built-in offline responses are active.
              </span>
              <button
                type="button"
                onClick={() => setFallbackActive(false)}
                className="min-h-[44px] px-2 text-xs font-black underline shrink-0 text-[#14110f]"
              >
                Dismiss
              </button>
            </div>
          )}

          {chatError && (
            <div
              role="alert"
              className="max-w-3xl mx-auto mb-4 p-3 rounded-xl bg-[#fee2e2] border-2 border-[#991b1b] text-[#7f1d1d] text-xs font-bold"
            >
              {chatError}
            </div>
          )}

          {messages.length === 0 && !isBusyStreaming ? (
            <div className="max-w-3xl mx-auto min-h-full flex flex-col justify-center py-6 px-2 space-y-6">
              <div className="border-b-2 border-[var(--line)] pb-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="group flex items-center gap-3">
                    <div className="cx-emblem-hover w-12 h-12 bg-[#ffffff] border-2 border-[#111110] shadow-[3px_3px_0_#ffb800] flex items-center justify-center overflow-hidden">
                      <AutoEmblem variant="full" size={44} alt="BANTAI brand logo" className="border-0" />
                    </div>
                    <span className="font-mono text-[11px] font-black uppercase tracking-widest text-[#ffb800]">
                      LOCAL SILICON // {currentModel.shortName}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 border border-[var(--line)] bg-[var(--s1)] text-[var(--t2)]">
                    UID ISOLATED
                  </span>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-black tracking-[-0.03em] text-[var(--t)] leading-[1.04]">
                  <LineMaskReveal lines={['Apna Model. Apna Dimaag. Apna AI.']} />
                </h1>
                <p className="text-sm text-[var(--t2)] max-w-xl leading-relaxed">
                  Private workspace streaming in Hindi, Hinglish, and English with{' '}
                  <span className="font-bold text-[var(--t)] underline decoration-[#ffb800] decoration-2">
                    {currentModel.name}
                  </span>{' '}
                  — saved cleanly under your MongoDB UID.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 border-2 border-[var(--line)] bg-[var(--s1)] divide-y sm:divide-y-0 divide-[var(--line)]">
                {SUGGESTION_CHIPS.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(chip)}
                    className={`cx-btn w-full p-4 text-left text-xs font-semibold text-[var(--t)] hover:bg-[var(--s2)] transition-colors flex items-start justify-between gap-3 group min-h-[60px] ${
                      idx % 2 === 1 ? 'sm:border-l border-[var(--line)]' : ''
                    } ${idx >= 2 ? 'sm:border-t border-[var(--line)]' : ''}`}
                  >
                    <span className="flex items-start gap-2.5">
                      <span className="font-mono text-[10px] font-black text-[#ffb800] mt-0.5 tabular-nums">
                        0{idx + 1}
                      </span>
                      <span className="leading-snug">{chip}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="font-mono text-xs text-[var(--t2)] group-hover:text-[#ffb800] group-hover:translate-x-1 transition-all shrink-0"
                    >
                      →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const fb = feedbackMap[msg.id];
                const isLastAssistant = !isUser && idx === lastAssistantIdx;

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {isUser ? (
                      <div className="bubble-user px-4 py-3 max-w-[88%] sm:max-w-[75%] text-sm font-semibold whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-2">
                        <div className="flex items-center gap-2 text-xs text-[var(--t2)] font-mono flex-wrap">
                          <AutoEmblem size={20} alt="BANTAI brand logo" />
                          <span className="font-bold text-[var(--t)]">BANTAI</span>
                          {msg.modelUsed && (
                            <span className="telemetry-chip text-[10px]">
                              {resolveModel(msg.modelUsed).shortName}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#5fe3b4] border border-[#14110f] text-[#14110f]">
                            SORTED
                          </span>
                        </div>

                        <div className="bubble-assistant p-4 sm:p-5">
                          <FormattedContent content={msg.content} />
                        </div>

                        {Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0 && (
                          <div className="space-y-2">
                            {msg.toolCalls.map(tc => (
                              <div
                                key={tc.id}
                                className={`p-3 rounded-xl border-2 text-xs space-y-2 ${
                                  tc.status === 'requires_approval'
                                    ? 'bg-[#ffc619]/25 border-[#ffc619] text-[var(--t)]'
                                    : 'bg-[var(--s1)] border-[var(--line)] text-[var(--t)]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[var(--t)]">
                                    {tc.status === 'requires_approval' ? (
                                      <ShieldAlert size={14} className="text-[#b45309]" aria-hidden="true" />
                                    ) : (
                                      <Wrench size={14} className="text-[#2b3cff]" aria-hidden="true" />
                                    )}
                                    <span>{tc.toolName}</span>
                                    {tc.riskLevel && (
                                      <span className="px-1.5 py-0.5 rounded bg-[var(--s2)] text-[10px] uppercase text-[var(--t2)]">
                                        {tc.riskLevel}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] font-mono uppercase font-bold text-[var(--t2)]">{tc.status}</span>
                                </div>
                                {tc.previewSummary && (
                                  <p className="text-[11px] text-[var(--t2)] font-mono break-all">{tc.previewSummary}</p>
                                )}
                                {tc.status === 'requires_approval' && tc.planId && tc.stepIndex !== undefined && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={toolActionBusyId === tc.id}
                                      onClick={() => handleInlineToolDecision(tc, true)}
                                      className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#5fe3b4] hover:bg-[#42c999] border-2 border-[#14110f] disabled:opacity-50 text-[#14110f] text-xs font-black flex items-center gap-1"
                                    >
                                      <CheckCircle2 size={14} />
                                      <span>Approve &amp; Run</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={toolActionBusyId === tc.id}
                                      onClick={() => handleInlineToolDecision(tc, false)}
                                      className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#fee2e2] hover:bg-[#fecaca] border-2 border-[#991b1b] text-[#7f1d1d] text-xs font-bold flex items-center gap-1"
                                    >
                                      <XCircle size={14} />
                                      <span>Skip</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Finalized Message Footer: Feedback, Copy, Regenerate, Speak */}
                        <div className="flex items-center gap-1.5 pl-0.5 text-[var(--t2)] flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Thumbs up feedback"
                            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--s2)] transition-colors ${
                              fb === 'up' ? 'text-[#059669]' : 'hover:text-[var(--t)]'
                            }`}
                          >
                            <ThumbsUp size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'down')}
                            aria-label="Thumbs down feedback"
                            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--s2)] transition-colors ${
                              fb === 'down' ? 'text-[#dc2626]' : 'hover:text-[var(--t)]'
                            }`}
                          >
                            <ThumbsDown size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg.content).catch(() => {});
                              setCopiedId(msg.id);
                              showToast({ title: 'Response copied to clipboard', variant: 'success', durationMs: 2200 });
                              setTimeout(() => setCopiedId(null), 1500);
                              if (
                                !msg.id.startsWith('temp-') &&
                                !msg.id.startsWith('assistant-') &&
                                !signaledCopiedRef.current.has(msg.id)
                              ) {
                                signaledCopiedRef.current.add(msg.id);
                                api.sendSignal(msg.id, 'copied').catch(() => {});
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
                          <div className="p-3 rounded-xl bg-[var(--s1)] border-2 border-[#ffc619] space-y-2.5">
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
                              className="w-full bg-[var(--bg)] border border-[var(--line)] rounded-lg px-3 py-2 text-xs text-[var(--t)] placeholder-[var(--t2)] focus:outline-none focus:border-[var(--y)]"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={savingCorrection || correctionDraft.trim().length < 10}
                                onClick={() => handleSubmitCorrection(msg.id)}
                                className="min-h-[44px] px-4 py-1.5 rounded-lg bg-[#ffc619] hover:bg-[#ffd754] border-2 border-[#14110f] disabled:opacity-40 text-[#14110f] text-xs font-black"
                              >
                                {savingCorrection ? 'Saving...' : 'Save Suggestion'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Active Inline Kaali-Peeli Streaming Turn */}
              {isBusyStreaming && (
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-[var(--t2)] font-mono">
                      <AutoEmblem size={20} alt="BANTAI brand logo" />
                      <span className="font-bold text-[var(--t)]">BANTAI</span>
                      <span className="telemetry-chip text-[10px]">{currentModel.shortName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border border-[#14110f] ${
                          streamStatus === 'settling'
                            ? 'bg-[#5fe3b4] text-[#14110f]'
                            : 'bg-[#ffc619] text-[#14110f]'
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
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] border-2 border-[#14110f] text-white text-xs font-bold transition-colors"
                      >
                        <Square size={11} fill="currentColor" />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>

                  {liveToolCalls.map(tc => (
                    <div
                      key={tc.id}
                      className="p-2.5 rounded-xl bg-[var(--s1)] border-2 border-[#ffc619] text-xs font-mono text-[var(--t)] flex items-center justify-between"
                    >
                      <span>Helper action: {tc.toolName} — {tc.previewSummary || tc.status}</span>
                      <span className="uppercase font-bold text-[#2b3cff]">{tc.status}</span>
                    </div>
                  ))}

                  <div ref={streamContentContainerRef} className="bubble-assistant p-4 sm:p-5">
                    <FormattedContent content={displayedStreamText} showCursorSlot />
                  </div>
                </div>
              )}
            </div>
          )}

          {userScrolledAway && isBusyStreaming && (
            <div className="sticky bottom-3 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14110f] border-2 border-[#ffc619] text-xs font-bold text-[#ffc619] shadow-lg"
              >
                <ArrowDown size={14} />
                <span>Jump to latest</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Bottom Composer */}
        <div className="shrink-0 bg-[var(--bg)] border-t-2 border-[var(--line)] pt-2.5 pb-3 px-3 sm:px-6 z-20">
          <div className="max-w-3xl mx-auto">
            {attachedFile && (
              <div className="mb-2 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--s1)] border-2 border-[#ffc619] text-xs text-[var(--t)]">
                <span className="truncate font-mono font-bold">{attachedFile.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="min-h-[44px] px-2 text-xs font-bold underline text-[var(--t)] ml-2"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="surface-floating rounded-xl p-2 flex items-end gap-1.5 sm:gap-2 border-2 border-[var(--line)] focus-within:border-[var(--y)] transition-colors">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,.json,.csv,.log,.pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach text or PDF file"
                className="p-2.5 rounded-lg text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)] transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Paperclip size={18} />
              </button>

              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask BANTAI anything in Hindi, Hinglish, or English..."
                aria-label="Chat message input"
                rows={1}
                className="flex-1 bg-transparent border-0 text-sm text-[var(--t)] placeholder-[var(--t2)] focus:outline-none resize-none max-h-36 py-2.5 px-1"
              />

              <button
                type="button"
                onClick={() => setTtsEnabled(t => !t)}
                aria-label={ttsEnabled ? 'Mute voice output' : 'Enable voice output'}
                className="p-2.5 rounded-lg text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)] transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                {ttsEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                className={`p-2.5 rounded-lg transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  isRecording
                    ? 'bg-[#ef4444] text-white'
                    : 'text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)]'
                }`}
              >
                {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {streamStatus === 'streaming' ? (
                <button
                  type="button"
                  onClick={stopStreamEarly}
                  aria-label="Stop response"
                  className="px-3.5 py-2.5 rounded-lg bg-[#ef4444] hover:bg-[#dc2626] border-2 border-[#14110f] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 min-h-[44px]"
                >
                  <Square size={14} fill="currentColor" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusyStreaming || (!input.trim() && !attachedFile)}
                  onClick={() => handleSend()}
                  aria-label="Send message"
                  className="group cx-btn p-2.5 rounded-lg bg-[#ffc619] hover:bg-[#ffd754] border-2 border-[#14110f] disabled:opacity-40 text-[#14110f] transition-colors shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
                >
                  <Send size={17} className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

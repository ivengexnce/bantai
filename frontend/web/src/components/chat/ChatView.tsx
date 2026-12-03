'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { resolveModel } from '../../lib/models';
import { FormattedContent } from '../../lib/markdownStream';
import { useInlineAutoCursor } from '../auto/AutoTypingCursor';
import { AutoEmblem } from '../auto/AutoEmblem';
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
  Sparkles,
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
const SETTLE_DELAY_MS = 720;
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

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  // Smooth frame-rate-independent character reveal refs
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

  // Smart sticky scroll: follow only when reader stays within 96px of bottom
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
      if (reducedMotion) {
        displayedCountRef.current = target.length;
        setDisplayedStreamText(target);
      } else if (displayedCountRef.current < target.length) {
        charCarry += dt * currentModel.charsPerSec;
        const step = Math.floor(charCarry);
        if (step > 0) {
          charCarry -= step;
          displayedCountRef.current = Math.min(target.length, displayedCountRef.current + step);
          setDisplayedStreamText(target.slice(0, displayedCountRef.current));
        }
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

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    try {
      await api.deleteConversation(convId);
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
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
      } else if (correctingMsgId === messageId) {
        setCorrectingMsgId(null);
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
    <div className="flex-1 flex h-full overflow-hidden relative bg-[#0a0a0f] asphalt-grain">
      <div className="ambient-radial-bloom" />

      {/* Collapsible Conversation History Drawer */}
      {historyOpen && (
        <aside className="w-64 bg-[#11121a] border-r border-[#f4f1ea]/8 flex flex-col shrink-0 z-20 h-full">
          <div className="p-3 border-b border-[#f4f1ea]/8 space-y-2.5">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full py-2.5 px-3 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] text-[#0a0a0f] text-xs font-bold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(240,178,50,0.3)] transition-colors"
            >
              <Plus size={14} />
              <span>New Chat</span>
            </button>

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6c7388]" />
              <input
                type="text"
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                placeholder="Search past chats..."
                aria-label="Search conversation history"
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/10 rounded-lg pl-7 pr-2.5 py-1.5 text-[11px] text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredConversations.length === 0 ? (
              <p className="text-[11px] text-[#6c7388] text-center py-6">No chats yet — start riding below.</p>
            ) : (
              filteredConversations.map(conv => {
                const isActive = conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      setActiveConversationId(conv.id);
                      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                        setHistoryOpen(false);
                      }
                    }}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#f0b232]/14 border border-[#f0b232]/40 text-[#f4f1ea]'
                        : 'hover:bg-[#f4f1ea]/[0.04] text-[#a3a8b8] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageSquare size={13} className={isActive ? 'text-[#f0b232] shrink-0' : 'text-[#6c7388] shrink-0'} />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{conv.title || 'New Chat'}</p>
                        <p className="text-[10px] font-mono text-[#6c7388] truncate">
                          {conv.personalityMode} · {conv.modelId || 'bhai'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={e => handleDeleteConversation(e, conv.id)}
                      aria-label={`Delete conversation ${conv.title || conv.id}`}
                      title="Delete chat"
                      className="opacity-70 sm:opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#ef4444]/20 text-[#a3a8b8] hover:text-[#fca5a5] transition-all shrink-0"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Main Conversation Column */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative z-10">
        {/* Sub-Toolbar */}
        <div className="h-10 px-3 sm:px-5 flex items-center justify-between border-b border-[#f4f1ea]/8 bg-[#0a0a0f]/85 shrink-0 text-[11px]">
          <button
            type="button"
            onClick={() => setHistoryOpen(o => !o)}
            aria-label="Toggle chat history"
            className="flex items-center gap-1.5 text-[#a3a8b8] hover:text-[#f4f1ea] transition-colors min-h-[32px]"
          >
            {historyOpen ? <PanelLeftClose size={14} /> : <PanelLeft size={14} />}
            <span>{historyOpen ? 'Hide History' : `Chats (${conversations.length})`}</span>
          </button>

          <div className="flex items-center gap-2 font-mono text-[#8e95aa] truncate">
            <span className="capitalize text-[#f4f1ea]/80">{personalityMode}</span>
            <span>·</span>
            <span className="text-[#f0b232]">{currentModel.shortName}</span>
            <span className="hidden sm:inline text-[#6c7388]">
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
            <div className="max-w-3xl mx-auto mb-3 px-3.5 py-2.5 rounded-xl bg-[#f0b232]/12 border border-[#f0b232]/35 text-[#ffd166] text-xs flex items-center justify-between gap-2">
              <span>
                Offline Helper Active — your private built-in assistant is replying offline cleanly.
              </span>
              <button
                type="button"
                onClick={() => setFallbackActive(false)}
                className="text-[11px] underline shrink-0 text-[#f4f1ea]"
              >
                Dismiss
              </button>
            </div>
          )}

          {chatError && (
            <div className="max-w-3xl mx-auto mb-4 p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#fca5a5] text-xs">
              {chatError}
            </div>
          )}

          {messages.length === 0 && !isBusyStreaming ? (
            <div className="max-w-3xl mx-auto min-h-full flex flex-col items-center justify-center text-center py-4 px-2 space-y-5">
              <div className="space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[#11121a] border border-[#f0b232]/35 flex items-center justify-center mx-auto shadow-[0_0_24px_-4px_rgba(240,178,50,0.4)]">
                  <AutoEmblem size={30} />
                </div>
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-gradient-hero">
                  Apna Model. Apna Dimaag. Apna AI.
                </h1>
                <p className="text-sm text-[#a3a8b8] max-w-lg mx-auto leading-relaxed">
                  Private conversations in Hindi, Hinglish, or English with{' '}
                  <span className="font-semibold text-[#f0b232]">{currentModel.name}</span> — running on your own machine.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                {SUGGESTION_CHIPS.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSend(chip)}
                    className="p-3.5 text-left surface-raised hover:border-[#f0b232]/45 transition-all text-xs text-[#a3a8b8] hover:text-[#f4f1ea] flex items-start gap-2.5 group min-h-[44px]"
                  >
                    <Sparkles size={14} className="text-[#f0b232] mt-0.5 shrink-0 group-hover:text-[#ffd166] transition-colors" />
                    <span className="leading-snug">{chip}</span>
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
                      <div className="bubble-user px-4 py-3 max-w-[85%] sm:max-w-[75%] text-sm whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="w-full space-y-2">
                        <div className="flex items-center gap-2 text-xs text-[#8e95aa] font-mono">
                          <AutoEmblem size={16} />
                          <span className="font-semibold text-[#f4f1ea]/90">BANTAI</span>
                          {msg.modelUsed && (
                            <span className="telemetry-chip text-[10px]">
                              {resolveModel(msg.modelUsed).shortName}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#10b981]/15 border border-[#10b981]/35 text-[#10b981]">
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
                                className={`p-3 rounded-xl border text-xs space-y-2 ${
                                  tc.status === 'requires_approval'
                                    ? 'bg-[#f0b232]/12 border-[#f0b232]/45'
                                    : 'bg-[#11121a] border-[#f4f1ea]/10'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#f4f1ea]">
                                    {tc.status === 'requires_approval' ? (
                                      <ShieldAlert size={13} className="text-[#f0b232]" />
                                    ) : (
                                      <Wrench size={13} className="text-[#f0b232]" />
                                    )}
                                    <span>{tc.toolName}</span>
                                    {tc.riskLevel && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#f4f1ea]/8 text-[10px] uppercase text-[#a3a8b8]">
                                        {tc.riskLevel}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[10px] font-mono uppercase text-[#a3a8b8]">{tc.status}</span>
                                </div>
                                {tc.previewSummary && (
                                  <p className="text-[11px] text-[#ebe7de] font-mono break-all">{tc.previewSummary}</p>
                                )}
                                {tc.status === 'requires_approval' && tc.planId && tc.stepIndex !== undefined && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={toolActionBusyId === tc.id}
                                      onClick={() => handleInlineToolDecision(tc, true)}
                                      className="px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-[#059669] disabled:opacity-50 text-[#0a0a0f] text-[11px] font-bold flex items-center gap-1"
                                    >
                                      <CheckCircle2 size={12} />
                                      <span>Approve &amp; Run</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={toolActionBusyId === tc.id}
                                      onClick={() => handleInlineToolDecision(tc, false)}
                                      className="px-3 py-1.5 rounded-lg bg-[#ef4444]/20 hover:bg-[#ef4444]/30 border border-[#ef4444]/40 text-[#fca5a5] text-[11px] font-semibold flex items-center gap-1"
                                    >
                                      <XCircle size={12} />
                                      <span>Skip</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Finalized Message Footer: Feedback, Copy, Regenerate, Speak */}
                        <div className="flex items-center gap-2 pl-1 text-[#8e95aa] flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Thumbs up feedback"
                            className={`p-1.5 rounded-lg hover:bg-[#f4f1ea]/6 transition-colors ${
                              fb === 'up' ? 'text-[#10b981]' : 'hover:text-[#f4f1ea]'
                            }`}
                          >
                            <ThumbsUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg.id, 'down')}
                            aria-label="Thumbs down feedback"
                            className={`p-1.5 rounded-lg hover:bg-[#f4f1ea]/6 transition-colors ${
                              fb === 'down' ? 'text-[#f87171]' : 'hover:text-[#f4f1ea]'
                            }`}
                          >
                            <ThumbsDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg.content).catch(() => {});
                              setCopiedId(msg.id);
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
                            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#f4f1ea]/6 hover:text-[#f4f1ea] text-[11px] font-mono transition-colors"
                          >
                            {copiedId === msg.id ? <Check size={12} className="text-[#10b981]" /> : <Copy size={12} />}
                            <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => speakText(msg.content)}
                            aria-label="Speak response"
                            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#f4f1ea]/6 hover:text-[#f4f1ea] text-[11px] font-mono transition-colors"
                          >
                            <Volume2 size={12} />
                            <span>Speak</span>
                          </button>
                          {isLastAssistant && (
                            <button
                              type="button"
                              disabled={isBusyStreaming}
                              onClick={handleRegenerate}
                              aria-label="Regenerate response"
                              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#f4f1ea]/6 hover:text-[#f4f1ea] text-[11px] font-mono transition-colors disabled:opacity-40"
                            >
                              <RefreshCw size={12} />
                              <span>Regenerate</span>
                            </button>
                          )}
                          {correctionSavedId === msg.id && (
                            <span className="text-[10px] font-mono text-[#10b981]">Saved your preferred reply</span>
                          )}
                        </div>

                        {correctingMsgId === msg.id && (
                          <div className="p-3 rounded-xl bg-[#11121a] border border-[#f0b232]/40 space-y-2">
                            <div className="flex items-center justify-between text-[11px] text-[#ebe7de]">
                              <span>Suggest a better reply so BANTAI learns how you like answers:</span>
                              <button
                                type="button"
                                onClick={() => setCorrectingMsgId(null)}
                                className="text-[#a3a8b8] hover:text-[#f4f1ea]"
                              >
                                Close
                              </button>
                            </div>
                            <textarea
                              value={correctionDraft}
                              onChange={e => setCorrectionDraft(e.target.value)}
                              placeholder="Write your preferred phrasing (at least 10 characters)..."
                              rows={2}
                              className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/10 rounded-lg px-2.5 py-2 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={savingCorrection || correctionDraft.trim().length < 10}
                                onClick={() => handleSubmitCorrection(msg.id)}
                                className="px-3 py-1 rounded-lg bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-40 text-[#0a0a0f] text-[11px] font-bold"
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
                    <div className="flex items-center gap-2 text-xs text-[#a3a8b8] font-mono">
                      <AutoEmblem size={16} />
                      <span className="font-semibold text-[#f4f1ea]">BANTAI</span>
                      <span className="telemetry-chip text-[10px]">{currentModel.shortName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                          streamStatus === 'settling'
                            ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]'
                            : 'bg-[#f0b232]/15 border-[#f0b232]/45 text-[#f0b232]'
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
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ef4444]/15 hover:bg-[#ef4444]/25 border border-[#ef4444]/35 text-[#fca5a5] text-[11px] font-mono font-semibold transition-colors"
                      >
                        <Square size={10} fill="currentColor" />
                        <span>Stop</span>
                      </button>
                    )}
                  </div>

                  {liveToolCalls.map(tc => (
                    <div
                      key={tc.id}
                      className="p-2.5 rounded-xl bg-[#11121a] border border-[#f0b232]/30 text-[11px] font-mono text-[#ebe7de] flex items-center justify-between"
                    >
                      <span>Helper action: {tc.toolName} — {tc.previewSummary || tc.status}</span>
                      <span className="uppercase text-[#f0b232]">{tc.status}</span>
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
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#171925] border border-[#f0b232]/45 text-xs font-medium text-[#f0b232] shadow-lg"
              >
                <ArrowDown size={13} />
                <span>Jump to live auto</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Bottom Composer */}
        <div className="shrink-0 bg-gradient-to-t from-[#0a0a0f] via-[#0a0a0f] to-transparent pt-2 pb-4 px-3 sm:px-6 z-20">
          <div className="max-w-3xl mx-auto">
            {attachedFile && (
              <div className="mb-2 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#11121a] border border-[#f0b232]/40 text-xs text-[#ffd166]">
                <span className="truncate font-mono">{attachedFile.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="text-[#f4f1ea]/70 hover:text-[#f4f1ea] ml-2 text-[11px]"
                >
                  Remove
                </button>
              </div>
            )}

            <div className="surface-floating rounded-2xl p-2 sm:p-2.5 flex items-end gap-1.5 sm:gap-2 border border-[#f4f1ea]/12 focus-within:border-[#f0b232]/55 transition-all">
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
                className="p-2.5 rounded-xl text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/6 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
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
                className="flex-1 bg-transparent border-0 text-sm text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none resize-none max-h-36 py-2 px-1"
              />

              <button
                type="button"
                onClick={() => setTtsEnabled(t => !t)}
                aria-label={ttsEnabled ? 'Mute voice output' : 'Enable voice output'}
                className="p-2.5 rounded-xl text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/6 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                {ttsEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                aria-label={isRecording ? 'Stop voice input' : 'Start voice input'}
                className={`p-2.5 rounded-xl transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center ${
                  isRecording
                    ? 'bg-[#ef4444]/20 text-[#fca5a5]'
                    : 'text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/6'
                }`}
              >
                {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {streamStatus === 'streaming' ? (
                <button
                  type="button"
                  onClick={stopStreamEarly}
                  aria-label="Stop response"
                  className="px-3 py-2.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 min-h-[40px]"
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
                  className="p-2.5 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-40 text-[#0a0a0f] transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Send size={17} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

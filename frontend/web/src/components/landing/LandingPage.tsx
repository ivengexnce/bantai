'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Copy,
  Cpu,
  Database,
  Lock,
  Mail,
  Menu,
  RotateCcw,
  Terminal,
  X
} from 'lucide-react';
import { APP_MODELS } from '../../lib/models';
import { SITE_CONTACT } from '../../lib/site';
import { useApp } from '../../context/AppContext';
import { AutoEmblem } from '../auto/AutoEmblem';

const BantaiProductStage = dynamic(
  () => import('../showcase3d/BantaiProductStage').then(mod => mod.BantaiProductStage),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="h-[460px] border-2 border-[var(--line)] bg-[#0a0a09] flex items-center justify-center font-mono text-xs uppercase tracking-widest text-[#ffb800]">
          Initializing MH·01 3D Studio Stage...
        </div>
      </div>
    )
  }
);
import { ThemeToggle } from '../layout/ThemeToggle';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';
import {
  BackToTopPill,
  FocusFrameItem,
  FocusFrameSlider,
  LineMaskReveal,
  MagneticLink,
  ParallaxLayer,
  Reveal,
  ScrollVault3D,
  ScrollZoom3D,
  SpotlightCard,
  useElementEnterProgress,
  useScrollMetrics,
  useSectionScrollProgress,
  useTypewriter
} from '../ui/Cinematic';

type DispatchKey = 'hinglish' | 'security' | 'agent';

const DISPATCHES: Record<
  DispatchKey,
  {
    num: string;
    label: string;
    tier: 'lite' | 'pro';
    prompt: string;
    reply: string;
    cmd: string;
  }
> = {
  hinglish: {
    num: '01',
    label: 'Hinglish',
    tier: 'lite',
    prompt: 'Explain DPDP Act 2023 user consent clearly in Hinglish.',
    reply:
      'Har user ko clear notice milna chahiye ki kaunsa personal data kyu collect ho raha hai, aur woh Settings se kabhi bhi consent withdraw ya account wipe kar sakta hai.',
    cmd: 'ollama pull qwen2.5:3b && ollama create bantai-lite -f models/ollama/Modelfile.lite'
  },
  security: {
    num: '02',
    label: 'Code',
    tier: 'pro',
    prompt: 'Show a MongoDB filter checking UID ownership before updating a task.',
    reply:
      'Query with { _id: taskId, userId: req.user.userId } using the verified server session UID so cross-user writes fail safely even if a task ID leaks.',
    cmd: 'ollama pull qwen2.5:7b && ollama create bantai-pro -f models/ollama/Modelfile'
  },
  agent: {
    num: '03',
    label: 'Approvals',
    tier: 'pro',
    prompt: 'Draft a follow-up email and wait for approval.',
    reply:
      'Prepared recipient list + body inside Workspace Actions. Holding send step at status: requires_approval until you click Approve & Run.',
    cmd: 'npm run dev:backend   # Ollama on localhost:11434'
  }
};

const STORY_STAGES = [
  {
    step: '01',
    badge: 'MONGODB UID VAULT',
    title: 'Mint one encrypted UID across every login method',
    summary:
      'Sign up with Email, Phone SMS OTP, or Google. Your MongoDB userId binds AES-256-GCM personal fields and HttpOnly session cookies — never exposed in localStorage.',
    previewTitle: 'Identity Session Verified',
    previewCode: `{
  "userId": "uid_8f4c...91a2",
  "provider": "email | google | phone_otp",
  "piiEncryption": "AES-256-GCM",
  "crossUserTrainingOptIn": false
}`,
    previewNote: 'HttpOnly cookie session + CSRF header enforced on every mutation'
  },
  {
    step: '02',
    badge: 'FIRESTORE + LOCAL RAG',
    title: 'Keep memories & uploaded PDFs scoped strictly to /users/{uid}',
    summary:
      'Save concise notes and upload text or PDF files up to 1.4 MB. BANTAI indexes chunks under your UID so retrieval sharpens replies without leaking across accounts.',
    previewTitle: 'UID-Isolated Retrieval',
    previewCode: `match /users/{userId}/{doc=**} {
  allow read, write: if request.auth != null
    && request.auth.uid == userId;
}`,
    previewNote: 'Private personal memory + strict opt-out toggle in Settings'
  },
  {
    step: '03',
    badge: 'OLLAMA LOCALHOST:11434',
    title: 'Stream Hinglish, Hindi & English directly from your GPU',
    summary:
      'Switch anytime between BANTAI Lite (3B fast) and BANTAI Pro (7B reasoning). Prompts run locally on your machine with zero external LLM API egress.',
    previewTitle: 'Local SSE Token Stream',
    previewCode: `POST /api/chat/stream -> localhost:11434
model: qwen2.5:7b (BANTAI Pro)
mode:  developer | academic | balanced
cost:  INR 0.00 external token API billing`,
    previewNote: 'Built-in offline helper keeps replying if Ollama restarts'
  },
  {
    step: '04',
    badge: 'HUMAN APPROVAL GATE',
    title: 'Inspect JSON arguments or veto sensitive steps before run',
    summary:
      'Agentic workflows decompose multi-step jobs into readable stages. Sensitive email, calendar, or external actions halt cleanly at an explicit Authorization Gate.',
    previewTitle: 'Authorization Gate Held',
    previewCode: `step[2]: draft_team_email
risk:    high (requires approval)
mfa:     6-digit TOTP optional enforcement
action:  [Approve & Execute Step] | [Skip]`,
    previewNote: 'Every approved run writes to an auditable UID action ledger'
  }
];

const CAPABILITY_SLIDES: FocusFrameItem[] = [
  {
    id: 'bilingual',
    tag: '01 · Bilingual Engine',
    title: 'Natural Hinglish, Hindi & English',
    summary:
      'Switch effortlessly between conversational Hinglish, Devnagari Hindi, and crisp technical English across Balanced, Developer, Pro, and Academic modes.',
    spec: 'Runs via Ollama localhost:11434 · zero external prompt billing'
  },
  {
    id: 'identity',
    tag: '02 · Zero-Trust Identity',
    title: 'Email, Phone OTP, Google & 2FA',
    summary:
      'Every sign-in method resolves to one encrypted MongoDB userId while phones and addresses stay AES-256-GCM encrypted at rest.',
    spec: 'HMAC-SHA256 lookups · HttpOnly cookies · optional TOTP 2FA'
  },
  {
    id: 'rag',
    tag: '03 · Private Knowledge',
    title: 'PDF & Markdown Grounded Notes',
    summary:
      'Upload PDF documents up to 1.4 MB or TXT/MD/JSON notes into your private /users/{uid} Firestore workspace for instant retrieval.',
    spec: 'Strict UID rules · toggle personal memory anytime'
  },
  {
    id: 'gate',
    tag: '04 · Agentic Safety',
    title: 'Human-in-the-Loop Tool Gate',
    summary:
      'Multi-step email, calendar, or high-risk tasks pause cleanly with editable JSON arguments until you tap Approve & Execute.',
    spec: 'Full execution audit log · zero silent autonomous side effects'
  },
  {
    id: 'android',
    tag: '05 · Mobile Sync',
    title: 'Expo Android Offline Prompt Queue',
    summary:
      'Draft conversations on Android without signal and automatically sync them with your workstation backend on reconnect.',
    spec: 'Monorepo @bantai/shared schemas across Web, API & Android'
  }
];

export function LandingPage() {
  const { startDemoProfile } = useApp();
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [dispatchKey, setDispatchKey] = useState<DispatchKey>('security');
  const [selectedTier, setSelectedTier] = useState<'lite' | 'pro'>('pro');
  const [replayNonce, setReplayNonce] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [meterDown, setMeterDown] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const pipelineSectionRef = useRef<HTMLElement>(null);
  const capabilitiesSectionRef = useRef<HTMLElement>(null);
  const modelsSectionRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const stageCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sectionProgress = useSectionScrollProgress(pipelineSectionRef);
  const footerProgress = useElementEnterProgress(footerRef);
  const scrollActiveIdx = Math.min(STORY_STAGES.length - 1, Math.floor(sectionProgress * 3.95));

  const { scrolledY } = useScrollMetrics();
  const { showToast } = useToast();
  const isCondensed = scrolledY > 40;
  const showBackToTop = scrolledY > 680;
  const [activeNavSection, setActiveNavSection] = useState<'overview' | 'how-it-works' | 'capabilities' | 'models'>('overview');
  const [hoveredNavKey, setHoveredNavKey] = useState<'overview' | 'how-it-works' | 'capabilities' | 'models' | 'security' | ''>('');
  const navTrackRef = useRef<HTMLElement>(null);
  const navItemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [slidingPill, setSlidingPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  useEffect(() => {
    const threshold = 180;
    if (modelsSectionRef.current && modelsSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('models');
    } else if (capabilitiesSectionRef.current && capabilitiesSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('capabilities');
    } else if (pipelineSectionRef.current && pipelineSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('how-it-works');
    } else {
      setActiveNavSection('overview');
    }
  }, [scrolledY]);

  const highlightedNavKey = hoveredNavKey || activeNavSection;

  useEffect(() => {
    const updatePill = () => {
      const targetKey = highlightedNavKey;
      const trackEl = navTrackRef.current;
      const itemEl = targetKey ? navItemRefs.current[targetKey] : null;
      if (!trackEl || !itemEl || itemEl.offsetWidth === 0) return;
      setSlidingPill({
        left: itemEl.offsetLeft,
        width: itemEl.offsetWidth,
        ready: true
      });
    };

    const rafId = requestAnimationFrame(updatePill);
    const ro = typeof ResizeObserver !== 'undefined' && navTrackRef.current ? new ResizeObserver(updatePill) : null;
    if (ro && navTrackRef.current) ro.observe(navTrackRef.current);
    window.addEventListener('resize', updatePill, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updatePill);
    };
  }, [highlightedNavKey]);

  const activeDispatch = DISPATCHES[dispatchKey];
  const typedReply = useTypewriter(activeDispatch.reply, `${dispatchKey}-${replayNonce}`);
  const activeModel = APP_MODELS.find(m => m.id === selectedTier) || APP_MODELS[1];
  const dispatchTabs: DispatchKey[] = ['hinglish', 'security', 'agent'];

  const chooseDispatch = (k: DispatchKey) => {
    setDispatchKey(k);
    setSelectedTier(DISPATCHES[k].tier);
  };

  const handleDispatchTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextKey = dispatchTabs[(idx + delta + dispatchTabs.length) % dispatchTabs.length];
    chooseDispatch(nextKey);
    const targetBtn = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
      `[data-dispatch-tab="${nextKey}"]`
    );
    targetBtn?.focus();
  };

  const copyCommand = () => {
    const cmd = selectedTier === 'lite' ? DISPATCHES.hinglish.cmd : DISPATCHES.security.cmd;
    navigator.clipboard?.writeText(cmd).catch(() => { });
    setCopiedCmd(true);
    showToast({
      title: `Copied ${activeModel.shortName} Ollama setup`,
      description: 'Paste in your terminal to initialize local model weights.',
      variant: 'success',
      durationMs: 2800
    });
    setTimeout(() => setCopiedCmd(false), 1600);
  };

  const activeStage = STORY_STAGES[scrollActiveIdx] || STORY_STAGES[0];

  return (
    /* NOTE: overflow-x-clip keeps position:sticky working reliably while preventing horizontal scroll */
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--t)] overflow-x-clip pb-20 md:pb-0">
      {/* CLEAN FLOATING FROSTED BAR WITH ANCHORED SMOOTH-SLIDING GLASS PILL */}
      <header className="sticky top-0 z-30 pt-3 pb-1.5 px-3 sm:px-6 pointer-events-none">
        <div className="mx-auto max-w-5xl">
          <div
            style={{
              backgroundColor: isCondensed
                ? 'color-mix(in srgb, var(--s1) 82%, transparent)'
                : 'color-mix(in srgb, var(--s1) 66%, transparent)',
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)'
            }}
            className="pointer-events-auto relative rounded-full border border-black/10 dark:border-white/[0.1] shadow-[0_12px_36px_rgba(0,0,0,0.22)] transition-colors duration-300 px-3 sm:px-4 py-1 min-h-[52px] flex items-center justify-between gap-2 sm:gap-4"
          >
            {/* Left: Clean Brand Lockup */}
            <Link
              href="/"
              onClick={e => {
                setMobileMenuOpen(false);
                if (window.location.pathname === '/') {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="group flex min-h-[44px] items-center gap-2.5 pl-1 shrink-0"
            >
              <span className="cx-emblem-hover">
                <AutoEmblem size={24} alt="BANTAI brand logo" />
              </span>
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[var(--t)] group-hover:text-[#ffb800] transition-colors">
                BANTAI
              </span>
            </Link>

            {/* Center: Borderless Track with Smooth Anchored Sliding Pill */}
            <nav
              ref={navTrackRef}
              aria-label="Primary sections"
              onMouseLeave={() => setHoveredNavKey('')}
              className="relative hidden md:flex items-center gap-0.5 p-0.5 text-[13px] font-medium"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full bg-black/[0.08] dark:bg-white/[0.12] border border-black/[0.08] dark:border-white/[0.1] transition-[transform,width,opacity] duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                style={{
                  transform: `translate3d(${slidingPill.left}px, 0, 0)`,
                  width: `${slidingPill.width}px`,
                  opacity: slidingPill.ready ? 1 : 0
                }}
              />
              {[
                { href: '#main-content', id: 'overview' as const, label: 'Overview', topScroll: true },
                { href: '#how-it-works', id: 'how-it-works' as const, label: 'Pipeline', topScroll: false },
                { href: '#capabilities', id: 'capabilities' as const, label: 'Features', topScroll: false },
                { href: '#models', id: 'models' as const, label: 'Weights', topScroll: false }
              ].map(item => {
                const isHighlighted = highlightedNavKey === item.id;
                return (
                  <a
                    key={item.id}
                    ref={el => {
                      navItemRefs.current[item.id] = el;
                    }}
                    href={item.href}
                    onClick={
                      item.topScroll
                        ? e => {
                            e.preventDefault();
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }
                        : undefined
                    }
                    onMouseEnter={() => setHoveredNavKey(item.id)}
                    onFocus={() => setHoveredNavKey(item.id)}
                    onBlur={() => setHoveredNavKey('')}
                    className={`relative z-10 inline-flex min-h-[44px] items-center rounded-full px-3.5 transition-colors duration-200 whitespace-nowrap ${
                      isHighlighted
                        ? 'text-[var(--t)] font-semibold'
                        : 'text-[var(--t2)] hover:text-[var(--t)]'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
              <Link
                ref={el => {
                  navItemRefs.current['security'] = el;
                }}
                href="/security"
                onMouseEnter={() => setHoveredNavKey('security')}
                onFocus={() => setHoveredNavKey('security')}
                onBlur={() => setHoveredNavKey('')}
                className={`relative z-10 inline-flex min-h-[44px] items-center rounded-full px-3.5 transition-colors duration-200 whitespace-nowrap ${
                  highlightedNavKey === 'security'
                    ? 'text-[var(--t)] font-semibold'
                    : 'text-[var(--t2)] hover:text-[var(--t)]'
                }`}
              >
                Security
              </Link>
            </nav>

            {/* Right: Minimal Theme Pill + Clean Sign In + Primary CTA */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <ThemeToggle className="!rounded-full !border !border-black/15 dark:!border-white/15 !bg-transparent hover:!bg-black/5 dark:hover:!bg-white/[0.08] hover:!text-[var(--t)] !px-3" />
              <Link
                href="/login"
                className="hidden sm:inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-[var(--t2)] hover:text-[var(--t)] hover:bg-black/5 dark:hover:bg-white/[0.06] transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="btn-shimmer hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#ffb800] px-4 text-xs font-bold text-[#111110] hover:bg-[#ffc933] transition-colors"
              >
                <span>Create UID</span>
                <ArrowRight size={13} className="hidden lg:inline" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(o => !o)}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-sheet"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-black/15 dark:border-white/15 bg-black/5 dark:bg-white/5 text-[var(--t)] hover:border-[#ffb800] transition-colors"
              >
                {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Smooth Mobile Section Drawer Sheet */}
          {mobileMenuOpen && (
            <nav
              id="mobile-nav-sheet"
              aria-label="Mobile sections"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--s1) 88%, transparent)',
                backdropFilter: 'blur(20px) saturate(160%)',
                WebkitBackdropFilter: 'blur(20px) saturate(160%)'
              }}
              className="pointer-events-auto animate-panel-swap mt-2 rounded-2xl border border-black/10 dark:border-white/15 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.3)] md:hidden space-y-2"
            >
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                {[
                  { href: '#how-it-works', id: 'how-it-works', label: 'Pipeline' },
                  { href: '#capabilities', id: 'capabilities', label: 'Features' },
                  { href: '#models', id: 'models', label: 'Weights' }
                ].map(item => (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3 transition-colors ${
                      activeNavSection === item.id
                        ? 'border-[#ffb800] bg-[#ffb800] text-[#111110] font-bold'
                        : 'border-black/15 dark:border-white/15 bg-[var(--bg)] text-[var(--t)] hover:border-[#ffb800]'
                    }`}
                  >
                    {item.label}
                  </a>
                ))}
                <Link
                  href="/security"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-black/15 dark:border-white/15 bg-[var(--bg)] px-3 text-[var(--t)] hover:border-[#ffb800]"
                >
                  Security
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-black/10 dark:border-white/10 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-black/15 dark:border-white/15 bg-[var(--bg)] px-3 text-xs font-semibold uppercase tracking-wider text-[var(--t)]"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#ffb800] px-3 text-xs font-bold uppercase tracking-wider text-[#111110]"
                >
                  Create UID
                </Link>
              </div>
            </nav>
          )}
        </div>
      </header>

      <main id="main-content">
        {/* ACT I: QUIET-LUXURY HERO + 3-CARD PRODUCT STRIP */}
        <section className="relative overflow-hidden border-b border-black/10 dark:border-white/[0.08] bg-[var(--bg)]">
          {/* Layer 0: Whisper-quiet parallax brand watermark */}
          <ParallaxLayer
            speed={0.18}
            maxOffset={90}
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.02] select-none"
          >
            <span className="font-display text-[10rem] sm:text-[17rem] font-black uppercase tracking-tighter text-[var(--t)]">
              BANTAI
            </span>
          </ParallaxLayer>

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pt-7 pb-10 sm:pt-10 sm:pb-14">
            {/* Editorial Split Hero Header */}
            <ParallaxLayer speed={-0.1} maxOffset={56} scaleEnd={0.98}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
                <div className="lg:col-span-7 space-y-5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--t2)]">
                    Local-First AI Workbench · Ollama 11434
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.6rem] font-extrabold tracking-tight leading-[1.06] text-[var(--t)]">
                    <LineMaskReveal lines={['Apna Model. Apna Dimaag.']} />
                    <span className="text-[#ffb800]">Apna AI.</span>
                  </h1>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <MagneticLink
                      href="/signup"
                      className="btn-shimmer inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#ffb800] px-6 text-xs font-bold uppercase tracking-wider text-[#111110] hover:bg-[#ffc933] transition-colors"
                    >
                      <span>Set up BANTAI</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </MagneticLink>

                    <Link
                      href="/login"
                      className="inline-flex min-h-[48px] items-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--s1)] px-5 text-xs font-semibold uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800] transition-colors"
                    >
                      Sign in
                    </Link>

                    <button
                      type="button"
                      disabled={launchingDemo}
                      onClick={async () => {
                        setLaunchingDemo(true);
                        try {
                          await startDemoProfile();
                        } catch {
                          showToast({ title: 'Could not open demo profile', variant: 'error' });
                        } finally {
                          setLaunchingDemo(false);
                        }
                      }}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[#a6e275]/50 bg-[#a6e275]/15 px-5 text-xs font-bold uppercase tracking-wider text-[#2f6f1e] dark:text-[#a6e275] hover:bg-[#a6e275]/25 transition-colors"
                    >
                      <span>{launchingDemo ? 'Opening Demo...' : 'Try Demo Profile'}</span>
                    </button>

                    <Link
                      href="/login?mode=phone"
                      className="inline-flex min-h-[44px] items-center px-2 font-mono text-[11px] text-[var(--t2)] underline underline-offset-4 hover:text-[var(--t)]"
                    >
                      Use Phone OTP
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-4 lg:pb-1">
                  <p className="text-base sm:text-lg font-normal leading-relaxed text-[var(--t2)]">
                    <strong className="font-semibold text-[var(--t)]">Stop paying rent on every prompt.</strong> Run
                    private Hinglish, Hindi, and English AI directly on your laptop, synced cleanly with an encrypted
                    MongoDB UID across web and Android.
                  </p>
                  <dl className="grid grid-cols-3 border-t border-black/10 dark:border-white/[0.08] pt-4 gap-3 font-mono text-[11px]">
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px] tracking-wider">Weights</dt>
                      <dd className="font-semibold text-[var(--t)] mt-0.5">Lite 3B · Pro 7B</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px] tracking-wider">Identity</dt>
                      <dd className="font-semibold text-[var(--t)] mt-0.5">AES-256 · OTP</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px] tracking-wider">Billing</dt>
                      <dd className="font-semibold text-[#059669] dark:text-[#3ce8a6] mt-0.5">₹0.00 / token</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </ParallaxLayer>

            {/* 3 Serene Product Preview Cards with Subtle BANTAI Mascot Peek */}
            <ParallaxLayer speed={0.04} maxOffset={32}>
              <div className="relative mt-7 sm:mt-9 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                {/* Signature subtle crest peek resting cleanly above Card 3 */}
                <div
                  aria-hidden="true"
                  className="hidden lg:flex pointer-events-none absolute -top-10 right-8 z-20 rounded-2xl border border-black/10 dark:border-white/15 bg-[var(--s1)] p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.35)]"
                >
                  <AutoEmblem size={44} alt="" />
                </div>

                {/* Card 1: BANTAI Chat */}
                <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-[var(--t)]">Chat</h2>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--t2)]">
                      Multilingual Hinglish, Hindi &amp; English workbench streaming straight from your GPU.
                    </p>
                  </div>

                  <div className="rounded-xl border border-black/10 dark:border-white/[0.07] bg-[var(--bg)] p-3 space-y-2 text-xs">
                    <div className="ml-auto max-w-[85%] rounded-xl bg-black/5 dark:bg-white/[0.06] px-3 py-1.5 text-[var(--t)]">
                      Bhai React useEffect cleanup short mein samjha
                    </div>
                    <div className="max-w-[92%] rounded-xl border border-black/10 dark:border-white/[0.06] bg-[var(--s1)] px-3 py-1.5 text-[var(--t2)] leading-relaxed">
                      Return a cleanup function so listeners &amp; timers clear cleanly before unmount — zero leaks.
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-full border border-black/10 dark:border-white/[0.08] bg-[var(--bg)] px-3.5 py-2 font-mono text-[11px] text-[var(--t2)]">
                    <span>+ Message BANTAI</span>
                    <span className="text-[#059669] dark:text-[#3ce8a6] font-semibold">3B / 7B</span>
                  </div>
                </div>

                {/* Card 2: Interactive Prompt Preview */}
                <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#121210] text-[#f7f3e8] p-5 flex flex-col justify-between gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold text-white">Code &amp; Agents</h2>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-[#9b9588]">
                        {meterDown ? 'Local Stream · ₹0.00 / token' : 'Local Weights · Live Preview'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReplayNonce(n => n + 1)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-white/15 px-3 font-mono text-[11px] font-semibold uppercase text-[#ffb800] hover:border-[#ffb800]/50 transition-colors"
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMeterDown(m => {
                            const next = !m;
                            showToast({
                              title: next ? 'Local Stream Pinned' : 'Live Preview Ready',
                              description: 'Routing sample locally through Ollama 11434.',
                              variant: 'info',
                              durationMs: 2400
                            });
                            return next;
                          });
                          setReplayNonce(n => n + 1);
                        }}
                        aria-pressed={meterDown}
                        className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 font-mono text-[11px] font-bold uppercase transition-colors ${
                          meterDown
                            ? 'bg-[#3ce8a6]/15 text-[#3ce8a6] border border-[#3ce8a6]/35'
                            : 'bg-[#ffb800] text-[#111110] hover:bg-[#ffc933]'
                        }`}
                      >
                        {meterDown ? 'Active' : 'Run Sample'}
                      </button>
                    </div>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Sample prompts"
                    className="grid grid-cols-3 gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1"
                  >
                    {dispatchTabs.map((key, idx) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        data-dispatch-tab={key}
                        aria-selected={dispatchKey === key}
                        tabIndex={dispatchKey === key ? 0 : -1}
                        onKeyDown={e => handleDispatchTabKeyDown(e, idx)}
                        onClick={() => chooseDispatch(key)}
                        className={`min-h-[44px] rounded-full px-2 font-mono text-[11px] font-semibold uppercase transition-colors ${
                          dispatchKey === key
                            ? 'bg-white/15 text-white'
                            : 'text-[#9b9588] hover:text-white'
                        }`}
                      >
                        {DISPATCHES[key].label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl border border-white/[0.08] bg-[#0a0a09] p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#9b9588]">
                      <span className="inline-flex items-center gap-1 text-[#3ce8a6]">
                        <Lock size={11} aria-hidden="true" /> MongoDB UID
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#ffb800]">
                        <Cpu size={11} aria-hidden="true" /> {activeDispatch.tier === 'lite' ? 'Lite 3B' : 'Pro 7B'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Database size={11} aria-hidden="true" /> Firestore
                      </span>
                    </div>
                    <p
                      aria-live="polite"
                      className="min-h-[58px] text-xs leading-relaxed text-[#e5e0d5]"
                    >
                      {typedReply}
                      <span className="cx-caret" aria-hidden="true" />
                    </p>
                  </div>

                  <div className="flex items-center justify-between rounded-full border border-white/[0.08] bg-[#0a0a09] px-3.5 py-2 font-mono text-[11px] text-[#9b9588]">
                    <span>Zero third-party API egress</span>
                    <span className="text-[#3ce8a6] font-semibold">Localhost</span>
                  </div>
                </div>

                {/* Card 3: Vault & Agentic Tool Gate */}
                <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1 pr-12">
                    <h2 className="font-display text-lg font-bold text-[var(--t)]">Vault &amp; Docs</h2>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--t2)]">
                      Upload PDF/Markdown docs to <code className="font-mono">/users/&#123;uid&#125;</code> and approve tools before run.
                    </p>
                  </div>

                  <div className="rounded-xl border border-black/10 dark:border-white/[0.07] bg-[var(--bg)] p-3 space-y-2 font-mono text-[11px]">
                    <div className="flex items-center justify-between text-[var(--t2)]">
                      <span>hybrid_rag.pdf</span>
                      <span className="text-[#059669] dark:text-[#3ce8a6]">BM25 + Cosine</span>
                    </div>
                    <div className="rounded-lg border border-[#ffb800]/30 bg-[#ffb800]/10 px-3 py-2 text-[var(--t)]">
                      Step: Write tests · <span className="text-[#b45309] dark:text-[#ffb800] font-semibold">Awaiting approval</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-full border border-black/10 dark:border-white/[0.08] bg-[var(--bg)] px-3.5 py-2 font-mono text-[11px] text-[var(--t2)]">
                    <span>Strict UID + TOTP 2FA</span>
                    <span className="text-[var(--t)] font-semibold">Encrypted</span>
                  </div>
                </div>
              </div>
            </ParallaxLayer>
          </div>
        </section>

        {/* ACT I.V: INTERACTIVE BANTAI 3D MASCOT + CHAT WORKSPACE SHOWCASE */}
        <section
          aria-label="Interactive BANTAI 3D mascot and workspace interface"
          className="border-b border-black/10 dark:border-white/[0.08] bg-[var(--bg)] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffb800]">
                Interactive Workspace
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--t)]">
                BANTAI gets it done. Hinglish, code, and private docs.
              </h2>
            </div>
            <p className="max-w-md text-xs sm:text-sm text-[var(--t2)]">
              Switch between Chat, Code, and Vault or send a sample prompt inside the live workspace preview.
            </p>
          </div>
          <BantaiProductStage />
        </section>

        {/* ACT II: QUIET FEATURE STREAM */}
        <section
          aria-label="Core BANTAI capabilities"
          className="cx-marquee-wrap overflow-hidden border-b border-black/10 dark:border-white/[0.08] bg-[var(--s1)] py-3 text-[var(--t2)]"
        >
          <div className="cx-marquee font-mono text-[11px] font-semibold uppercase tracking-[0.18em]">
            {[0, 1].map(copyIdx => (
              <div key={copyIdx} aria-hidden={copyIdx === 1} className="flex shrink-0 items-center gap-10 pr-10">
                <span>01 · Local Ollama 11434</span>
                <span>02 · Google + Email + Phone OTP</span>
                <span>03 · Isolated Firestore /users/&#123;uid&#125;</span>
                <span>04 · Hybrid BM25 + Cosine RAG</span>
                <span>05 · TOTP Two-Step Auth</span>
                <span>06 · Human Approval Sandbox Gate</span>
                <span>07 · Expo Android Companion</span>
                <span>08 · ₹0.00 External LLM Billing</span>
              </div>
            ))}
          </div>
        </section>

        {/* ACT III: STICKY PINNED STORYTELLING + SCROLL-SCRUBBED ARCHITECTURE STACK */}
        <section
          ref={pipelineSectionRef}
          id="how-it-works"
          className="scroll-mt-20 border-b border-black/10 dark:border-white/[0.08] bg-[var(--bg)] text-[var(--t)] py-8 sm:py-12"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            {/* Truly Sticky Left Rail */}
            <div className="lg:col-span-5 py-6 lg:sticky lg:top-20 lg:self-start space-y-5">
              <div className="space-y-2 border-b border-black/10 dark:border-white/[0.08] pb-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--t2)]">
                    How BANTAI Works
                  </span>
                  <span className="font-display text-5xl font-extrabold leading-none text-[#ffb800] tabular-nums">
                    {activeStage.step}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-[var(--s2)] overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full bg-[#3ce8a6] origin-left transition-transform duration-100"
                    style={{ transform: `scaleX(${Math.max(0.08, sectionProgress)})` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--t)]">
                  The 4-stage pipeline
                </h2>
                <p className="text-xs sm:text-sm text-[var(--t2)] leading-relaxed">
                  Scroll down to inspect how authentication, Firestore UID isolation, local Ollama inference, and tool approvals work together.
                </p>
              </div>

              <ScrollVault3D progress={sectionProgress} activeIdx={scrollActiveIdx} />

              {/* Pill Stage Jump Selector */}
              <div className="grid grid-cols-4 gap-1.5 rounded-full border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-1" role="group" aria-label="Pipeline stage selector">
                {STORY_STAGES.map((st, idx) => (
                  <button
                    key={st.step}
                    type="button"
                    aria-pressed={scrollActiveIdx === idx}
                    onClick={() => stageCardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className={`min-h-[44px] rounded-full font-mono text-xs font-bold transition-colors tabular-nums ${scrollActiveIdx === idx
                      ? 'bg-[#ffb800] text-[#111110]'
                      : 'text-[var(--t2)] hover:text-[var(--t)]'
                      }`}
                  >
                    {st.step}
                  </button>
                ))}
              </div>

              {/* Quiet Terminal Readout Window */}
              <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#121210] text-[#f7f3e8] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-semibold uppercase">
                  <span className="rounded-full bg-[#ffb800]/15 px-2.5 py-0.5 text-[#ffb800]">{activeStage.badge}</span>
                  <span className="text-[#3ce8a6] tabular-nums">{scrollActiveIdx + 1} / 4</span>
                </div>
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-white/[0.08] bg-[#0a0a09] p-3 font-mono text-[11px] leading-relaxed text-[#3ce8a6]">
                  {activeStage.previewCode}
                </pre>
              </div>
            </div>

            {/* Quiet Rounded Narrative Cards Driving Stage Progression */}
            <div className="lg:col-span-7 py-6 space-y-4">
              {STORY_STAGES.map((stage, idx) => {
                const isActive = scrollActiveIdx === idx;
                return (
                  <div
                    key={stage.step}
                    ref={el => {
                      stageCardRefs.current[idx] = el;
                    }}
                    className={`rounded-2xl border min-h-[250px] sm:min-h-[280px] p-6 sm:p-9 flex flex-col justify-center transition-all duration-300 ${isActive
                      ? 'border-[#ffb800]/45 bg-[var(--s1)] opacity-100 shadow-[0_18px_48px_rgba(0,0,0,0.22)]'
                      : 'border-black/10 dark:border-white/[0.08] bg-[var(--bg)] opacity-55 hover:opacity-90'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <span className="font-mono text-xs font-semibold tracking-wider text-[#ffb800] tabular-nums">
                        Stage {stage.step} · {stage.badge}
                      </span>
                      {isActive && (
                        <span className="rounded-full font-mono text-[10px] font-semibold uppercase px-2.5 py-0.5 bg-[#3ce8a6]/15 text-[#059669] dark:text-[#3ce8a6]">
                          Active
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--t)] mb-3">
                      {stage.title}
                    </h3>
                    <p className="text-sm sm:text-base leading-relaxed text-[var(--t2)] max-w-xl">
                      {stage.summary}
                    </p>
                    <p className="mt-4 font-mono text-[11px] text-[var(--t2)] border-t border-black/10 dark:border-white/[0.08] pt-3">
                      {stage.previewNote}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* OPTION B: STICKY SCROLL-SCRUBBED 3D ARC CAPABILITY CAROUSEL (01 -> 05 ON SCROLL) */}
        <section
          id="capabilities"
          ref={capabilitiesSectionRef}
          style={{ backgroundColor: 'color-mix(in srgb, var(--s2) 22%, var(--bg))' }}
          className="scroll-mt-20 relative min-h-[240vh] border-b border-black/10 dark:border-white/[0.08]"
        >
          <div className="sticky top-20 z-10 mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#ffb800]">
                  Everything Included
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--t)]">
                  Built for daily sovereign workflows
                </h2>
              </div>
              <p className="font-mono text-xs text-[var(--t2)]">
                Scroll to rotate cards 01–05 in 3D, or click / arrow-key to jump
              </p>
            </Reveal>

            <FocusFrameSlider items={CAPABILITY_SLIDES} runwayRef={capabilitiesSectionRef} />
          </div>
        </section>

        {/* PATTERN 3: CONTINUOUS SCROLL-SCRUBBED 3D ZOOM ON HARDWARE DIPTYCH */}
        <section id="models" ref={modelsSectionRef} className="scroll-mt-20 py-16 sm:py-24 bg-[var(--bg)] border-b border-black/10 dark:border-white/[0.08]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
            <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#ffb800]">
                  Model Weights
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--t)]">
                  Pick weights your laptop carries
                </h2>
              </div>

              <div
                role="group"
                aria-label="Model tier"
                className="inline-flex rounded-full border border-black/10 dark:border-white/[0.1] bg-[var(--s1)] p-1 self-start"
              >
                {APP_MODELS.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={selectedTier === m.id}
                    onClick={() => setSelectedTier(m.id as 'lite' | 'pro')}
                    className={`min-h-[44px] rounded-full px-4 font-mono text-xs font-bold uppercase transition-colors ${selectedTier === m.id
                      ? 'bg-[#ffb800] text-[#111110]'
                      : 'text-[var(--t2)] hover:text-[var(--t)]'
                      }`}
                  >
                    {m.name} ({m.parameters})
                  </button>
                ))}
              </div>
            </Reveal>

            {/* Quiet Rounded Diptych Grid with Continuous 3D Card Zoom */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <ScrollZoom3D className="lg:col-span-6">
                <SpotlightCard className="h-full rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-8 space-y-6">
                  <div className="flex items-baseline justify-between gap-4 border-b border-black/10 dark:border-white/[0.08] pb-4">
                    <div>
                      <h3 className="font-display text-2xl font-bold text-[var(--t)]">{activeModel.name}</h3>
                      <p className="text-xs sm:text-sm text-[var(--t2)] mt-1">{activeModel.description}</p>
                    </div>
                    <span className="font-display text-4xl font-extrabold text-[#ffb800] tabular-nums">
                      {activeModel.parameters}
                    </span>
                  </div>

                  {[
                    ['Memory footprint', activeModel.ramRequirement, selectedTier === 'lite' ? 38 : 76, '#ffb800'],
                    ['Streaming speed', `${activeModel.charsPerSec} ch/s`, selectedTier === 'lite' ? 92 : 72, '#10b981']
                  ].map(([label, value, width, color]) => (
                    <div key={label as string} className="space-y-1.5">
                      <div className="flex justify-between font-mono text-xs tabular-nums">
                        <span className="text-[var(--t2)] uppercase">{label}</span>
                        <strong className="text-[var(--t)]">{value}</strong>
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-out"
                          style={{ width: `${width}%`, backgroundColor: color as string }}
                        />
                      </div>
                    </div>
                  ))}

                  <dl className="grid grid-cols-2 gap-4 border-t border-black/10 dark:border-white/[0.08] pt-4 font-mono text-xs">
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[10px]">Base Weights</dt>
                      <dd className="mt-1 font-semibold text-[var(--t)]">{activeModel.baseModel}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[10px]">VRAM Budget</dt>
                      <dd className="mt-1 font-semibold text-[var(--t)]">{activeModel.vramRequirement}</dd>
                    </div>
                  </dl>
                </SpotlightCard>
              </ScrollZoom3D>

              <SpotlightCard className="lg:col-span-6 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#121210] text-[#f7f3e8] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold uppercase text-[#ffb800] flex items-center gap-1.5">
                      <Terminal size={13} aria-hidden="true" /> Run via Ollama CLI
                    </span>
                    <button
                      type="button"
                      onClick={copyCommand}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3.5 font-mono text-xs font-semibold uppercase text-white hover:border-[#ffb800] hover:text-[#ffb800] transition-colors"
                    >
                      {copiedCmd ? <AnimatedCheck size={14} className="text-[#3ce8a6]" /> : <Copy size={13} aria-hidden="true" />}
                      <span>{copiedCmd ? 'Copied!' : 'Copy command'}</span>
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap break-words rounded-xl border border-white/[0.08] bg-[#0a0a09] p-4 font-mono text-xs leading-relaxed text-[#ffb800]">
                    {selectedTier === 'lite' ? DISPATCHES.hinglish.cmd : DISPATCHES.security.cmd}
                  </pre>
                </div>

                <p className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 text-xs leading-relaxed text-[#d6d2c9]">
                  Measured QLoRA proof: our offline <code className="font-mono text-white">bantai_v1</code> adapter passed
                  6/6 held-out prompts on an NVIDIA RTX A2000 (4 GB VRAM, 172 training pairs, eval loss 2.5543). Live
                  runtime defaults cleanly to <code className="font-mono text-white">{activeModel.baseModel}</code>.
                </p>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* SECURITY & TRUST ARCHITECTURE POINTER */}
        <section
          id="boundaries"
          style={{ backgroundColor: 'color-mix(in srgb, var(--s2) 22%, var(--bg))' }}
          className="scroll-mt-20 py-16 sm:py-20 border-b border-black/10 dark:border-white/[0.08]"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#b45309] dark:text-[#ffb800]">
                  Security &amp; Storage Boundaries
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--t)]">
                  Dual-Database Isolation &amp; Sandbox Safety
                </h2>
                <p className="text-xs sm:text-sm text-[var(--t2)] leading-relaxed">
                  Inspect how MongoDB UID accounts, Cloud Firestore workspaces, HttpOnly CSRF sessions, TOTP MFA, and
                  Human-in-the-Loop sandboxing stay isolated end to end.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  href="/security"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#ffb800] px-5 text-xs font-bold uppercase tracking-wider text-[#111110] hover:bg-[#ffc933] transition-colors"
                >
                  <span>Read Security Spec</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link
                  href="/privacy"
                  className="inline-flex min-h-[48px] items-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--bg)] px-5 text-xs font-semibold uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800] transition-colors"
                >
                  Privacy &amp; Terms
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ACT V: QUIET OBSIDIAN CLOSING CTA */}
        <section className="bg-[var(--bg)] border-b border-black/10 dark:border-white/[0.08]">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24 text-center space-y-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffb800]">
              Email · Phone OTP · Google · Expo Android
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-2xl mx-auto text-[var(--t)]">
              Private and unlimited. On hardware you own.
            </h2>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/signup"
                className="btn-shimmer inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#ffb800] px-6 text-xs font-bold uppercase tracking-wider text-[#111110] hover:bg-[#ffc933] transition-colors"
              >
                <span>Mint Free UID</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                href="/login?mode=phone"
                className="inline-flex min-h-[48px] items-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--s1)] px-5 text-xs font-semibold uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800] transition-colors"
              >
                Try Phone OTP
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* REFINED EDITORIAL COLOPHON FOOTER WITH SCROLL PARALLAX, SWEEP RULES & MICRO-INTERACTIONS */}
      <footer
        ref={footerRef}
        className="block-ink relative overflow-hidden border-t border-white/[0.08] bg-[#0b0b0a] text-[#f7f3e8] pt-16 pb-24 md:pb-14"
      >
        {/* Scroll-Drawn Top Accent Hairline (0% -> 100% as footer enters viewport) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-white/10" aria-hidden="true">
          <div
            className="h-full w-full bg-[#ffb800] origin-left transition-transform duration-100 ease-out"
            style={{ transform: `scaleX(${footerProgress.toFixed(3)})` }}
          />
        </div>

        {/* Clearly Visible Scroll-Scrubbed Gold-Tint Wordmark Backlay with Smooth Vertical Fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-0 flex items-end justify-center overflow-hidden select-none"
          style={{
            maskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,1) 38%, rgba(0,0,0,0.5) 84%, rgba(0,0,0,0.12) 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, rgba(0,0,0,1) 38%, rgba(0,0,0,0.5) 84%, rgba(0,0,0,0.12) 100%)'
          }}
        >
          <p
            className="font-display text-[clamp(4.5rem,21vw,18rem)] font-black uppercase leading-[0.82] whitespace-nowrap will-change-transform"
            style={{
              color: `rgba(255, 184, 0, ${(0.07 + footerProgress * 0.11).toFixed(4)})`,
              WebkitTextStroke: `1px rgba(255, 184, 0, ${(0.12 + footerProgress * 0.16).toFixed(4)})`,
              letterSpacing: `${(-0.02 - footerProgress * 0.04).toFixed(3)}em`,
              transform: `translate3d(0, ${((1 - footerProgress) * 32).toFixed(1)}px, 0) scale(${(
                0.93 +
                footerProgress * 0.07
              ).toFixed(4)})`
            }}
          >
            BANTAI
          </p>
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
          {/* Staggered Asymmetric Sitemap Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-12 lg:gap-8">
            {/* Col 1: Brand Anchor & Direct Contact */}
            <Reveal index={0} className="col-span-2 lg:col-span-5 space-y-4">
              <Link href="/" className="inline-flex min-h-[44px] items-center gap-3 group">
                <span className="transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                  <AutoEmblem size={34} alt="BANTAI brand logo" />
                </span>
                <div>
                  <p className="font-display text-lg font-black uppercase tracking-tight text-[#ffb800] group-hover:text-white transition-colors">
                    {SITE_CONTACT.brand}
                  </p>
                  <p className="font-mono text-[11px] text-[#c5bfb2]">
                    Apna Model. Apna Dimaag. Apna AI.
                  </p>
                </div>
              </Link>

              <p className="max-w-md text-xs sm:text-[13px] leading-relaxed text-[#c5bfb2]">
                Local-first English, Hindi, and Hinglish AI workbench built on Ollama runtime weights, AES-256-GCM
                MongoDB UID identity, and isolated Cloud Firestore workspaces.
              </p>

              <div className="pt-2 space-y-1">
                <p className="text-xs font-semibold text-white">
                  {SITE_CONTACT.owner}{' '}
                  <span className="font-normal text-[#c5bfb2]">· {SITE_CONTACT.address}</span>
                </p>
                <a
                  href={`mailto:${SITE_CONTACT.email}`}
                  className="cx-footer-link inline-flex min-h-[44px] items-center gap-2 font-mono text-xs font-bold text-[#ffb800] break-all group"
                >
                  <Mail
                    size={14}
                    className="shrink-0 transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110"
                    aria-hidden="true"
                  />
                  <span>{SITE_CONTACT.email}</span>
                </a>
              </div>
            </Reveal>

            {/* Col 2: Platform (4 rows) */}
            <Reveal index={1} as="nav" aria-label="Platform sections" className="col-span-1 lg:col-span-2 space-y-2.5">
              <div className="space-y-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#ffb800]">
                  Platform
                </h2>
                <div className="h-[1px] w-full bg-white/15 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full w-full bg-[#ffb800]/65 origin-left transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.min(1, footerProgress * 1.35).toFixed(3)})` }}
                  />
                </div>
              </div>
              <ul className="space-y-0.5 text-xs font-medium text-[#c5bfb2]">
                <li>
                  <a href="#how-it-works" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Architecture
                  </a>
                </li>
                <li>
                  <a href="#capabilities" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Capabilities
                  </a>
                </li>
                <li>
                  <a href="#models" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Model Weights
                  </a>
                </li>
                <li>
                  <Link href="/security" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Security Spec
                  </Link>
                </li>
              </ul>
            </Reveal>

            {/* Col 3: Resources (4 rows) */}
            <Reveal index={2} as="nav" aria-label="Account and repository" className="col-span-1 lg:col-span-2 space-y-2.5">
              <div className="space-y-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#ffb800]">
                  Resources
                </h2>
                <div className="h-[1px] w-full bg-white/15 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full w-full bg-[#ffb800]/65 origin-left transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.min(1, footerProgress * 1.35).toFixed(3)})` }}
                  />
                </div>
              </div>
              <ul className="space-y-0.5 text-xs font-medium text-[#c5bfb2]">
                <li>
                  <Link href="/signup" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Create UID
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Sign In
                  </Link>
                </li>
                <li>
                  <a
                    href={SITE_CONTACT.github}
                    target="_blank"
                    rel="noreferrer"
                    className="cx-footer-link inline-flex min-h-[44px] items-center gap-1.5"
                  >
                    <span>GitHub</span>
                    <ArrowUpRight size={13} className="cx-nudge-ne" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href={SITE_CONTACT.website}
                    target="_blank"
                    rel="noreferrer"
                    className="cx-footer-link inline-flex min-h-[44px] items-center gap-1.5"
                  >
                    <span>Portfolio</span>
                    <ArrowUpRight size={13} className="cx-nudge-ne" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </Reveal>

            {/* Col 4: Legal (4 rows matching parity on desktop; 2-col compact on mobile) */}
            <Reveal index={3} as="nav" aria-label="Legal and compliance" className="col-span-2 lg:col-span-3 space-y-2.5">
              <div className="space-y-2">
                <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#ffb800]">
                  Legal
                </h2>
                <div className="h-[1px] w-full bg-white/15 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full w-full bg-[#ffb800]/65 origin-left transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.min(1, footerProgress * 1.35).toFixed(3)})` }}
                  />
                </div>
              </div>
              <ul className="grid grid-cols-2 lg:grid-cols-1 gap-x-4 space-y-0.5 text-xs font-medium text-[#c5bfb2]">
                <li>
                  <Link href="/security" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Security
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Terms of Use
                  </Link>
                </li>
                <li>
                  <Link href="/data-deletion" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Data Deletion
                  </Link>
                </li>
                <li>
                  <Link href="/ownership" className="cx-footer-link inline-flex min-h-[44px] items-center">
                    Ownership &amp; AUP
                  </Link>
                </li>
              </ul>
            </Reveal>
          </div>

          {/* Single Quiet Colophon Bottom Bar with Animated Status Beacon */}
          <div className="flex flex-col justify-between gap-4 border-t border-white/15 pt-5 text-xs text-[#989083] sm:flex-row sm:items-center md:pr-24">
            <p className="text-[11px]">
              © {new Date().getFullYear()} {SITE_CONTACT.brand} · Maintained by {SITE_CONTACT.owner}. Source under Apache
              2.0; brand assets and custom adapters reserved.
            </p>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#3ce8a6]">
                <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                  <span className="cx-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[#3ce8a6]" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#3ce8a6]" />
                </span>
                <span>Local Silicon · Ollama 11434</span>
              </span>
              <span className="font-mono text-[11px] text-[#c5bfb2]">
                DPDP Act 2023 · IT Act 2000
              </span>
            </div>
          </div>
        </div>
      </footer>

      <BackToTopPill visible={showBackToTop} />

      {/* Sticky Mobile CTA (Quiet Rounded Frosted Dock) */}
      <div
        style={{
          backgroundColor: 'color-mix(in srgb, var(--s1) 88%, transparent)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)'
        }}
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-black/10 dark:border-white/[0.1] px-4 py-2 md:hidden"
      >
        <Link
          href="/signup"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[#ffb800] text-xs font-bold uppercase tracking-wider text-[#111110]"
        >
          Set up BANTAI
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--bg)] px-4 text-xs font-semibold uppercase tracking-wider text-[var(--t)]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}

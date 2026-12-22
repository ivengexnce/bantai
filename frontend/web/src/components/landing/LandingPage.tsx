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
    label: 'Code guard',
    tier: 'pro',
    prompt: 'Show a MongoDB filter checking UID ownership before updating a task.',
    reply:
      'Query with { _id: taskId, userId: req.user.userId } using the verified server session UID so cross-user writes fail safely even if a task ID leaks.',
    cmd: 'ollama pull qwen2.5:7b && ollama create bantai-pro -f models/ollama/Modelfile'
  },
  agent: {
    num: '03',
    label: 'Tool catch',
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
    tag: '01 // BILINGUAL ENGINE',
    title: 'Natural Hinglish, Hindi & English',
    summary:
      'Switch effortlessly between conversational Mumbai Hinglish, Devnagari Hindi, and crisp technical English across Balanced, Developer, Pro, and Academic personalities.',
    spec: 'Routes to Ollama localhost:11434 · zero external prompt billing'
  },
  {
    id: 'identity',
    tag: '02 // ZERO-TRUST IDENTITY',
    title: 'Email, Phone OTP, Google & 2FA',
    summary:
      'All sign-in providers resolve to one immutable MongoDB userId while phones and addresses stay encrypted at rest with AES-256-GCM.',
    spec: 'HMAC-SHA256 lookups · HttpOnly cookies · optional TOTP 2FA'
  },
  {
    id: 'rag',
    tag: '03 // LOCAL KNOWLEDGE RAG',
    title: 'PDF & Markdown Grounded Notes',
    summary:
      'Upload PDF documents up to 1.4 MB or TXT/MD/JSON notes into your private /users/{uid} Firestore workspace for instant semantic retrieval.',
    spec: 'Strict UID rules · toggle personal memory anytime'
  },
  {
    id: 'gate',
    tag: '04 // AGENTIC SAFETY',
    title: 'Human-in-the-Loop Tool Gate',
    summary:
      'Every multi-step email, calendar, or high-risk task pauses cleanly with editable JSON arguments until you explicitly tap Approve & Execute.',
    spec: 'Full execution audit log · zero silent autonomous side effects'
  },
  {
    id: 'android',
    tag: '05 // MOBILE SYNC',
    title: 'Expo Android Offline Prompt Queue',
    summary:
      'Draft conversations on Android without signal and automatically flush them against your paired BANTAI workstation backend on reconnect.',
    spec: 'Monorepo @bantai/shared schemas across Web, API & Android'
  }
];

function PadminiDriveInHero({ meterDown }: { meterDown: boolean }) {
  return (
    <div className="border-t-2 border-[var(--line)] bg-[#111110] px-4 py-2.5 flex items-center justify-between gap-3" aria-hidden="true">
      <div className="relative flex-1 h-12 overflow-hidden flex items-end">
        <div
          className="absolute inset-x-0 bottom-1 h-[2px] opacity-65"
          style={{ backgroundImage: 'repeating-linear-gradient(90deg, #ffb800 0 12px, transparent 12px 24px)' }}
        />

        <div className="cx-taxi-drive relative z-10 inline-flex items-end gap-2.5 pb-1">
          <div className="cx-taxi-body">
            <svg width="102" height="42" viewBox="0 0 136 56" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="40" y="6" width="38" height="3" fill="#ffb800" />
              <path d="M26 25L36 9H80L94 25H26Z" fill="#1d1916" stroke="#f6f4ef" strokeWidth="1.4" />
              <path d="M39 23L44 12H58V23H39Z" fill="#2b3cff" />
              <path d="M62 12H77L86 23H62V12Z" fill="#3ce8a6" />
              <path
                d="M10 38V27C10 25 12 24 16 24H112C119 24 124 28 125 34V39H10Z"
                fill="#ffb800"
                stroke="#ffffff"
                strokeWidth="1.6"
              />
              <rect x="26" y="28" width="7" height="4" fill="#14110f" />
              <rect x="40" y="28" width="7" height="4" fill="#14110f" />
              <rect x="54" y="28" width="7" height="4" fill="#14110f" />
              <rect x="68" y="28" width="7" height="4" fill="#14110f" />
              <rect x="82" y="28" width="7" height="4" fill="#14110f" />
              <rect x="119" y="29" width="6" height="6" rx="1" fill={meterDown ? '#3ce8a6' : '#ffffff'} stroke="#14110f" strokeWidth="1.2" />
              <rect x="6" y="36" width="122" height="4" rx="1.5" fill="#d6d2c9" stroke="#14110f" strokeWidth="1" />
              <g className="cx-wheel-spin">
                <circle cx="34" cy="43" r="8.5" fill="#14110f" stroke="#ffffff" strokeWidth="1.5" />
                <line x1="34" y1="36" x2="34" y2="50" stroke="#ffb800" strokeWidth="1.4" />
                <line x1="27" y1="43" x2="41" y2="43" stroke="#ffb800" strokeWidth="1.4" />
                <circle cx="34" cy="43" r="2.6" fill="#ffb800" />
              </g>
              <g className="cx-wheel-spin">
                <circle cx="98" cy="43" r="8.5" fill="#14110f" stroke="#ffffff" strokeWidth="1.5" />
                <line x1="98" y1="36" x2="98" y2="50" stroke="#ffb800" strokeWidth="1.4" />
                <line x1="91" y1="43" x2="105" y2="43" stroke="#ffb800" strokeWidth="1.4" />
                <circle cx="98" cy="43" r="2.6" fill="#ffb800" />
              </g>
            </svg>
          </div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#ffb800] hidden sm:inline">
            {meterDown ? 'METER RUNNING · ₹00.00 TOKEN API' : 'MH-01 · LOCAL ENGINE'}
          </span>
        </div>
      </div>

      <span className="font-mono text-[11px] font-black tabular-nums px-2 py-0.5 bg-[#ffb800] text-[#111110]">
        {meterDown ? 'ACTIVE' : 'STAND BY'}
      </span>
    </div>
  );
}

export function LandingPage() {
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

  const { progress: scrollProgress, scrolledY } = useScrollMetrics();
  const { showToast } = useToast();
  const isCondensed = scrolledY > 64;
  const showBackToTop = scrolledY > 680;
  const [activeNavSection, setActiveNavSection] = useState<'how-it-works' | 'capabilities' | 'models' | ''>('');

  useEffect(() => {
    const threshold = 180;
    if (modelsSectionRef.current && modelsSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('models');
    } else if (capabilitiesSectionRef.current && capabilitiesSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('capabilities');
    } else if (pipelineSectionRef.current && pipelineSectionRef.current.getBoundingClientRect().top <= threshold) {
      setActiveNavSection('how-it-works');
    } else {
      setActiveNavSection('');
    }
  }, [scrolledY]);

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
      {/* OPTION 1: FLOATING COMMAND PILL DOCK + CONTINUOUS SCROLL PROGRESS RAIL */}
      <header className="sticky top-0 z-30 pt-2.5 sm:pt-3 pb-1.5 px-3 sm:px-6 pointer-events-none">
        <div
          className={`mx-auto transition-[max-width] duration-300 ${isCondensed ? 'max-w-6xl' : 'max-w-7xl'}`}
        >
          <div
            style={{
              backgroundColor: 'color-mix(in srgb, var(--s1) 72%, transparent)',
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)'
            }}
            className={`pointer-events-auto relative rounded-full border-2 border-[var(--line)] shadow-[5px_5px_0_var(--ink)] overflow-hidden transition-all duration-200 px-3.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 sm:gap-3 ${
              isCondensed ? 'min-h-[60px]' : 'min-h-[68px]'
            }`}
          >
            {/* Left: Brand Lockup + Live Local Beacon */}
            <div className="flex items-center gap-2.5 shrink-0 min-w-0">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="group flex min-h-[44px] items-center gap-2.5 shrink-0"
              >
                <span className="cx-emblem-hover">
                  <AutoEmblem size={28} alt="BANTAI brand logo" />
                </span>
                <span className="font-display text-base sm:text-lg font-black tracking-tight uppercase text-[var(--t)] group-hover:text-[#b45309] dark:group-hover:text-[#ffb800] transition-colors">
                  BANTAI
                </span>
              </Link>

              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[#059669]/40 bg-[#10b981]/12 px-2.5 py-1 font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#065f46] dark:text-[#3ce8a6]">
                <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                  <span className="cx-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[#10b981] dark:bg-[#3ce8a6]" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#10b981] dark:bg-[#3ce8a6]" />
                </span>
                <span>LOCAL</span>
              </span>
            </div>

            {/* Center: Pill Capsule Track with Highlighted Active Pill */}
            <nav
              aria-label="Primary sections"
              className="hidden md:flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] p-1 font-mono text-xs font-bold uppercase tracking-wider"
            >
              {[
                { href: '#how-it-works', id: 'how-it-works', label: '01 Story' },
                { href: '#capabilities', id: 'capabilities', label: '02 Focus' },
                { href: '#models', id: 'models', label: '03 Weights' }
              ].map(item => {
                const isCurrent = activeNavSection === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 transition-all duration-200 whitespace-nowrap ${
                      isCurrent
                        ? 'bg-[#ffb800] text-[#111110] font-black shadow-[2px_2px_0_var(--ink)]'
                        : 'text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)]'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
              <Link
                href="/security"
                className="inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)] transition-all duration-200 whitespace-nowrap"
              >
                04 Security
              </Link>
            </nav>

            {/* Right: Theme Pill + Auth CTAs + Mobile Menu Trigger */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <ThemeToggle className="!rounded-full" />
              <Link
                href="/login"
                className="cx-btn hidden sm:inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-bold uppercase tracking-wider text-[var(--t2)] hover:text-[var(--t)] hover:bg-[var(--s2)]"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="cx-btn btn-shimmer hidden sm:inline-flex min-h-[44px] items-center gap-1 rounded-full border-2 border-[#111110] bg-[#2b3cff] px-4 text-xs font-black uppercase tracking-wider text-white hover:bg-[#1e2cd4]"
              >
                <span>Create UID</span>
                <ArrowRight size={13} className="cx-nudge-right hidden lg:inline" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(o => !o)}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-sheet"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="cx-btn md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--line)] bg-[var(--s2)] text-[var(--t)] hover:border-[#ffb800]"
              >
                {mobileMenuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              </button>
            </div>

            {/* Bottom Scroll-Progress Bar Integrated Cleanly Inside Pill Base */}
            <div className="pointer-events-none absolute inset-x-9 bottom-[2px] h-[2.5px] rounded-full bg-black/15 dark:bg-white/15 overflow-hidden" aria-hidden="true">
              <div
                className="h-full w-full bg-[#ffb800] origin-left transition-transform duration-75"
                style={{ transform: `scaleX(${Math.max(0.03, scrollProgress / 100)})` }}
              />
            </div>
          </div>

          {/* Mobile Section Drawer Sheet */}
          {mobileMenuOpen && (
            <nav
              id="mobile-nav-sheet"
              aria-label="Mobile sections"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--s1) 82%, transparent)',
                backdropFilter: 'blur(20px) saturate(160%)',
                WebkitBackdropFilter: 'blur(20px) saturate(160%)'
              }}
              className="pointer-events-auto animate-panel-swap mt-2 rounded-2xl border-2 border-[var(--line)] p-3 shadow-[5px_5px_0_var(--ink)] md:hidden space-y-2"
            >
              <div className="grid grid-cols-2 gap-2 font-mono text-xs font-bold uppercase tracking-wider">
                {[
                  { href: '#how-it-works', id: 'how-it-works', label: '01 Story' },
                  { href: '#capabilities', id: 'capabilities', label: '02 Focus' },
                  { href: '#models', id: 'models', label: '03 Weights' }
                ].map(item => (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3 transition-colors ${
                      activeNavSection === item.id
                        ? 'border-[#111110] bg-[#ffb800] text-[#111110] font-black'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--t)] hover:border-[#ffb800]'
                    }`}
                  >
                    {item.label}
                  </a>
                ))}
                <Link
                  href="/security"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-[var(--t)] hover:border-[#ffb800]"
                >
                  04 Security
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 text-xs font-bold uppercase tracking-wider text-[var(--t)]"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-[#111110] bg-[#2b3cff] px-3 text-xs font-black uppercase tracking-wider text-white"
                >
                  Create UID
                </Link>
              </div>
            </nav>
          )}
        </div>
      </header>

      <main id="main-content">
        {/* ACT I: 3-LAYER HERO DEPTH PARALLAX (Pattern 1 + 4) */}
        <section className="relative overflow-hidden border-b-2 border-[var(--line)] bg-[var(--bg)]">
          {/* Layer 0: Deep Parallax Background Architectural Watermark & Blueprint */}
          <ParallaxLayer
            speed={0.22}
            maxOffset={120}
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045] select-none"
          >
            <span className="font-display text-[11rem] sm:text-[18rem] font-black uppercase tracking-tighter text-[var(--t)]">
              MH·01
            </span>
          </ParallaxLayer>

          <div className="border-b border-[var(--line)] bg-[var(--s1)] relative z-10">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--t2)]">
              <span>ISSUE 01 // MUMBAI LOCAL AI INSTRUMENT</span>
              <span className="hidden sm:inline">OLLAMA 11434 · MONGODB AES-256 · FIRESTORE /USERS/&#123;UID&#125;</span>
              <span className="text-[#ffb800]">₹0.00 EXTERNAL API BILLING</span>
            </div>
          </div>

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-7 pb-10 sm:pt-10 sm:pb-12">
            {/* Layer 1: Parallax Display Headline commanding full width in one oversized line */}
            <ParallaxLayer speed={-0.14} maxOffset={90} scaleEnd={0.96}>
              <div
                className="border-b-2 border-[var(--line)] pb-5 sm:pb-6"
                style={{ containerType: 'inline-size' }}
              >
                <h1 className="font-display text-3xl sm:text-5xl lg:text-[clamp(2.35rem,4.55cqi,3.55rem)] lg:whitespace-nowrap font-black uppercase tracking-[-0.045em] leading-[1.0] text-[var(--t)]">
                  <LineMaskReveal lines={['Apna Model. Apna Dimaag. Apna AI.']} />
                </h1>
              </div>
            </ParallaxLayer>

            {/* Layer 2: Spacious Split Grid with Single Primary CTA Hierarchy (Hick's Law + Phase 4B) */}
            <ParallaxLayer speed={0.05} maxOffset={48}>
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
                <div className="lg:col-span-5 border-2 border-[var(--line)] bg-[var(--s1)] p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-5">
                    <p className="text-base sm:text-lg font-medium leading-relaxed text-[var(--t2)]">
                      <strong className="font-bold text-[var(--t)]">Stop paying rent on every prompt.</strong> Run private
                      Hinglish &amp; English AI on your own silicon, synced safely across web and Android.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <MagneticLink
                        href="/signup"
                        className="cx-btn btn-shimmer inline-flex min-h-[48px] items-center gap-2 border-2 border-[#111110] bg-[#2b3cff] px-6 text-sm font-black uppercase tracking-wider text-white shadow-[5px_5px_0_#111110] hover:bg-[#1e2cd4]"
                      >
                        <span>Set up BANTAI</span>
                        <ArrowRight size={16} className="cx-nudge-right" aria-hidden="true" />
                      </MagneticLink>

                      <Link
                        href="/login"
                        className="cx-btn inline-flex min-h-[48px] items-center border-2 border-[var(--line)] bg-[var(--bg)] px-5 text-xs font-black uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800]"
                      >
                        Sign in
                      </Link>
                    </div>
                  </div>

                  <dl className="grid grid-cols-3 border-t border-[var(--line)] pt-4 gap-3 font-mono text-[11px]">
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px]">Weights</dt>
                      <dd className="font-bold text-[var(--t)] mt-0.5">Lite 3B · Pro 7B</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px]">Sign-In</dt>
                      <dd className="font-bold text-[var(--t)] mt-0.5">Google · OTP</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[9px]">License</dt>
                      <dd className="font-bold text-[var(--t)] mt-0.5">Apache 2.0</dd>
                    </div>
                  </dl>
                </div>

                {/* Signature Mechanical Kaali-Peeli Dispatch Console */}
                <div className="lg:col-span-7 border-2 border-[var(--line)] flex flex-col justify-between bg-[#111110] text-[#f7f3e8]">
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
                      <div className="flex items-center gap-3.5">
                        <svg width="34" height="34" viewBox="0 0 38 38" fill="none" aria-hidden="true" className="shrink-0">
                          <rect x="3" y="29" width="20" height="3" fill="#ffb800" />
                          <g
                            style={{
                              transform: meterDown ? 'rotate(-36deg)' : 'rotate(0deg)',
                              transformOrigin: '14px 29px',
                              transition: 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)'
                            }}
                          >
                            <line x1="14" y1="29" x2="14" y2="9" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
                            <path d="M14 9H32V20H14V9Z" fill={meterDown ? '#3ce8a6' : '#ff2e7e'} stroke="#ffffff" strokeWidth="1.6" />
                          </g>
                        </svg>
                        <div>
                          <p className="font-mono text-xs font-black uppercase tracking-wider text-[#ffb800] tabular-nums">
                            {meterDown ? 'METER DOWN · ₹ 00.00 / TOKEN' : 'FOR HIRE · LOCAL DISPATCH CONSOLE'}
                          </p>
                          <p className="text-[11px] font-mono text-[#c5bfb2]">
                            Test real prompt routing before minting a UID
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setMeterDown(m => {
                            const next = !m;
                            showToast({
                              title: next ? 'Meter Dropped — Dispatch Active' : 'Meter Reset — Stand By',
                              description: 'Routing sample locally through Ollama.',
                              variant: 'info',
                              durationMs: 2400
                            });
                            return next;
                          });
                          setReplayNonce(n => n + 1);
                        }}
                        aria-pressed={meterDown}
                        className="cx-btn btn-shimmer min-h-[46px] border-2 border-white bg-[#ffb800] px-4 font-mono text-xs font-black uppercase tracking-wider text-[#111110]"
                      >
                        {meterDown ? 'Meter Up' : 'Drop meter'}
                      </button>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Sample prompts"
                      className="grid grid-cols-3 border border-white/25 divide-x divide-white/25"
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
                          className={`min-h-[46px] px-2 font-mono text-xs font-bold uppercase tracking-wider transition-colors ${dispatchKey === key
                            ? 'bg-[#ffb800] text-[#111110] font-black'
                            : 'bg-transparent text-[#c5bfb2] hover:text-white'
                            }`}
                        >
                          <span className="hidden sm:inline opacity-60 mr-1">{DISPATCHES[key].num}</span>
                          {DISPATCHES[key].label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#c5bfb2]">
                        <span className="inline-flex items-center gap-1.5 text-[#3ce8a6] font-bold">
                          <Lock size={12} aria-hidden="true" /> MongoDB UID
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[#ffb800] font-bold">
                          <Cpu size={12} aria-hidden="true" /> {activeDispatch.tier === 'lite' ? 'Lite 3B' : 'Pro 7B'}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-white font-bold">
                          <Database size={12} aria-hidden="true" /> Firestore Sync
                        </span>
                      </div>

                      <p className="border-l-2 border-[#ffb800] bg-[#1a1815] px-3 py-2 font-mono text-xs text-[#3ce8a6]">
                        &gt; {activeDispatch.prompt}
                      </p>

                      <p
                        aria-live="polite"
                        className="min-h-[88px] border border-white/15 bg-[#080807] p-3.5 text-sm leading-relaxed text-[#f7f3e8]"
                      >
                        {typedReply}
                        <span className="cx-caret" aria-hidden="true" />
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#c5bfb2]">
                          Local execution · Zero third-party API egress
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplayNonce(n => n + 1)}
                          className="cx-btn inline-flex min-h-[46px] items-center gap-1.5 border border-white/25 px-3 font-mono text-xs font-bold uppercase text-[#ffb800] hover:border-[#ffb800]"
                        >
                          <RotateCcw size={12} aria-hidden="true" />
                          <span>Replay</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <PadminiDriveInHero meterDown={meterDown} />
                </div>
              </div>
            </ParallaxLayer>
          </div>
        </section>

        {/* ACT I.V: COMMERCIAL 3D STUDIO PRODUCT FILM (Three.js + GSAP + Local HDRI) */}
        <section
          aria-label="Interactive 3D product film of BANTAI MH-01 instrument"
          className="border-b-2 border-[var(--line)] bg-[var(--bg)] py-14 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="font-mono text-xs font-black uppercase tracking-[0.18em] text-[#ffb800]">
                01.5 // STUDIO HARDWARE FILM
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight">
                Inspect the MH·01 Instrument in 3D.
              </h2>
            </div>
            <p className="max-w-md text-xs sm:text-sm font-mono text-[var(--t2)]">
              Drag to orbit · Switch camera chapters · Or toggle Scroll Sync to scrub the GSAP timeline directly.
            </p>
          </div>
          <BantaiProductStage />
        </section>

        {/* ACT II: CONTINUOUS INFINITE FEATURE MARQUEE (Pause on hover/focus + Reduced Motion fallback) */}
        <section
          aria-label="Core BANTAI capabilities"
          className="cx-marquee-wrap overflow-hidden border-b-2 border-[#111110] bg-[#ffb800] py-3 text-[#111110]"
        >
          <div className="cx-marquee font-mono text-xs font-black uppercase tracking-[0.2em]">
            {[0, 1].map(copyIdx => (
              <div key={copyIdx} aria-hidden={copyIdx === 1} className="flex shrink-0 items-center gap-10 pr-10">
                <span>01 // LOCAL OLLAMA 11434</span>
                <span>02 // GOOGLE + EMAIL + PHONE OTP</span>
                <span>03 // ISOLATED FIRESTORE /USERS/&#123;UID&#125;</span>
                <span>04 // HYBRID BM25 + COSINE RAG</span>
                <span>05 // TOTP TWO-STEP AUTH</span>
                <span>06 // HUMAN APPROVAL SANDBOX GATE</span>
                <span>07 // EXPO ANDROID COMPANION</span>
                <span>08 // ₹0.00 EXTERNAL LLM BILLING</span>
              </div>
            ))}
          </div>
        </section>

        {/* ACT III: STICKY PINNED STORYTELLING + SCROLL-SCRUBBED 3D LAYER STACK (Patterns 2, 7 & 9) */}
        <section
          ref={pipelineSectionRef}
          id="how-it-works"
          className="scroll-mt-20 border-b-2 border-[var(--line)] bg-[var(--bg)] text-[var(--t)]"
        >
          <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 lg:divide-x-2 lg:divide-[var(--line)]">
            {/* Truly Sticky Left Rail (enabled by overflow-x-clip on root!) */}
            <div className="lg:col-span-5 p-6 sm:p-10 lg:sticky lg:top-20 lg:self-start space-y-5">
              <div className="space-y-2 border-b-2 border-[var(--line)] pb-4">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-xs font-black uppercase tracking-widest text-[var(--t2)]">
                    Scroll Storyteller
                  </span>
                  <span className="font-display text-6xl font-black leading-none text-[#ffb800] tabular-nums">
                    {activeStage.step}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[var(--s2)] overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full bg-[#3ce8a6] origin-left transition-transform duration-100"
                    style={{ transform: `scaleX(${Math.max(0.08, sectionProgress)})` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-[var(--t)]">
                  The 4-stage pipeline
                </h2>
                <p className="text-xs sm:text-sm text-[var(--t2)] leading-relaxed">
                  Scroll down to scrub through the 3D architecture stack and inspect each isolated backend stage.
                </p>
              </div>

              {/* Scroll-Driven Exploded 3D Layer Sculpture (Pattern 7) */}
              <ScrollVault3D progress={sectionProgress} activeIdx={scrollActiveIdx} />

              {/* Flush Jump Controls */}
              <div className="grid grid-cols-4 border border-[var(--line)] divide-x divide-[var(--line)]" role="group" aria-label="Pipeline stage selector">
                {STORY_STAGES.map((st, idx) => (
                  <button
                    key={st.step}
                    type="button"
                    aria-pressed={scrollActiveIdx === idx}
                    onClick={() => stageCardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className={`min-h-[44px] font-mono text-xs font-black transition-colors tabular-nums ${scrollActiveIdx === idx
                      ? 'bg-[#ffb800] text-[#111110]'
                      : 'bg-[var(--s1)] text-[var(--t2)] hover:text-[var(--t)]'
                      }`}
                  >
                    {st.step}
                  </button>
                ))}
              </div>

              {/* Live Stage Readout */}
              <div className="border-2 border-[var(--line)] bg-[#111110] text-[#f7f3e8] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-black uppercase">
                  <span className="bg-[#ffb800] text-[#111110] px-2 py-0.5">{activeStage.badge}</span>
                  <span className="text-[#3ce8a6] tabular-nums">{scrollActiveIdx + 1} / 4</span>
                </div>
                <pre className="overflow-x-auto border border-white/15 bg-[#080807] p-3 font-mono text-[11px] leading-relaxed text-[#3ce8a6]">
                  {activeStage.previewCode}
                </pre>
              </div>
            </div>

            {/* Tall Scrollable Narrative Chapters Driving Stage Progression */}
            <div className="lg:col-span-7 divide-y-2 divide-[var(--line)]">
              {STORY_STAGES.map((stage, idx) => {
                const isActive = scrollActiveIdx === idx;
                return (
                  <div
                    key={stage.step}
                    ref={el => {
                      stageCardRefs.current[idx] = el;
                    }}
                    className={`min-h-[260px] sm:min-h-[300px] p-6 sm:p-10 flex flex-col justify-center transition-all duration-300 ${isActive
                      ? 'bg-[var(--s1)] opacity-100 border-l-4 border-[#ffb800]'
                      : 'bg-[var(--bg)] opacity-50 hover:opacity-85'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <span className="font-mono text-xs font-black tracking-widest text-[#ffb800] tabular-nums">
                        STAGE {stage.step} // {stage.badge}
                      </span>
                      {isActive && (
                        <span className="font-mono text-[10px] font-black uppercase px-2 py-0.5 bg-[#3ce8a6] text-[#111110]">
                          ACTIVE ON SCROLL
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-[var(--t)] mb-3">
                      {stage.title}
                    </h3>
                    <p className="text-sm sm:text-base leading-relaxed text-[var(--t2)] max-w-xl">
                      {stage.summary}
                    </p>
                    <p className="mt-4 font-mono text-[11px] text-[var(--t2)] border-t border-[var(--line)] pt-3">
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
          style={{ backgroundColor: 'color-mix(in srgb, var(--s2) 32%, var(--bg))' }}
          className="scroll-mt-20 relative min-h-[240vh] border-b-2 border-[var(--line)]"
        >
          <div className="sticky top-20 z-10 mx-auto max-w-7xl px-4 sm:px-6 py-7 sm:py-10 space-y-5">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs font-black uppercase tracking-widest text-[#ffb800]">
                  Focus-Frame Architecture Deck
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight text-[var(--t)]">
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
        <section id="models" ref={modelsSectionRef} className="scroll-mt-20 py-14 sm:py-20 bg-[var(--bg)] border-b-2 border-[var(--line)]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
            <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs font-black uppercase tracking-widest text-[#ffb800]">
                  3D Scroll-Zoom Spotlight · Model Weights
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight text-[var(--t)]">
                  Pick weights your laptop carries
                </h2>
              </div>

              <div
                role="group"
                aria-label="Model tier"
                className="inline-flex border-2 border-[var(--line)] divide-x-2 divide-[var(--line)] bg-[var(--s1)] self-start"
              >
                {APP_MODELS.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={selectedTier === m.id}
                    onClick={() => setSelectedTier(m.id as 'lite' | 'pro')}
                    className={`min-h-[44px] px-4 font-mono text-xs font-black uppercase transition-colors ${selectedTier === m.id
                      ? 'bg-[#ffb800] text-[#111110]'
                      : 'text-[var(--t2)] hover:text-[var(--t)]'
                      }`}
                  >
                    {m.name} ({m.parameters})
                  </button>
                ))}
              </div>
            </Reveal>

            {/* Flush Architectural Diptych Grid with Reversible Continuous 3D Card Zoom on Benchmarks Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 border-2 border-[var(--line)] bg-[var(--s1)] lg:divide-x-2 lg:divide-[var(--line)] shadow-[6px_6px_0_var(--ink)]">
              <ScrollZoom3D className="lg:col-span-6">
                <SpotlightCard className="h-full p-6 sm:p-8 space-y-6">
                  <div className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] pb-4">
                    <div>
                      <h3 className="font-display text-2xl font-black text-[var(--t)]">{activeModel.name}</h3>
                      <p className="text-xs sm:text-sm text-[var(--t2)] mt-1">{activeModel.description}</p>
                    </div>
                    <span className="font-display text-4xl font-black text-[#ffb800] tabular-nums">
                      {activeModel.parameters}
                    </span>
                  </div>

                  {[
                    ['Memory footprint', activeModel.ramRequirement, selectedTier === 'lite' ? 38 : 76, '#2b3cff'],
                    ['Streaming speed', `${activeModel.charsPerSec} ch/s`, selectedTier === 'lite' ? 92 : 72, '#10b981']
                  ].map(([label, value, width, color]) => (
                    <div key={label as string} className="space-y-1.5">
                      <div className="flex justify-between font-mono text-xs tabular-nums">
                        <span className="text-[var(--t2)] uppercase">{label}</span>
                        <strong className="text-[var(--t)]">{value}</strong>
                      </div>
                      <div className="h-3 border border-[var(--line)] bg-[var(--bg)]">
                        <div
                          className="h-full transition-[width] duration-500 ease-out"
                          style={{ width: `${width}%`, backgroundColor: color as string }}
                        />
                      </div>
                    </div>
                  ))}

                  <dl className="grid grid-cols-2 gap-4 border-t border-[var(--line)] pt-4 font-mono text-xs">
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[10px]">Base Weights</dt>
                      <dd className="mt-1 font-bold text-[var(--t)]">{activeModel.baseModel}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--t2)] uppercase text-[10px]">VRAM Budget</dt>
                      <dd className="mt-1 font-bold text-[var(--t)]">{activeModel.vramRequirement}</dd>
                    </div>
                  </dl>
                </SpotlightCard>
              </ScrollZoom3D>

              <SpotlightCard className="lg:col-span-6 bg-[#111110] text-[#f7f3e8] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase text-[#ffb800] flex items-center gap-1.5">
                      <Terminal size={13} aria-hidden="true" /> Run via Ollama CLI
                    </span>
                    <button
                      type="button"
                      onClick={copyCommand}
                      className="cx-btn inline-flex min-h-[48px] items-center gap-1.5 border border-white/25 px-3.5 font-mono text-xs font-bold uppercase text-white hover:border-[#ffb800] hover:text-[#ffb800]"
                    >
                      {copiedCmd ? <AnimatedCheck size={14} className="text-[#3ce8a6]" /> : <Copy size={13} aria-hidden="true" />}
                      <span>{copiedCmd ? 'Copied!' : 'Copy command'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto border border-white/15 bg-[#080807] p-4 font-mono text-xs text-[#ffb800]">
                    {selectedTier === 'lite' ? DISPATCHES.hinglish.cmd : DISPATCHES.security.cmd}
                  </pre>
                </div>

                <p className="border-l-2 border-[#3ce8a6] bg-[#1a1815] p-4 text-xs leading-relaxed text-[#d6d2c9]">
                  Measured QLoRA proof: our offline <code className="font-mono text-white">bantai_v1</code> adapter passed
                  6/6 held-out prompts on an NVIDIA RTX A2000 (4 GB VRAM, 172 training pairs, eval loss 2.5543). Live
                  runtime defaults cleanly to <code className="font-mono text-white">{activeModel.baseModel}</code>.
                </p>
              </SpotlightCard>
            </div>
          </div>
        </section>

        {/* SECURITY & TRUST ARCHITECTURE POINTER (Progressive Disclosure Level 3 -> Dedicated /security route) */}
        <section
          id="boundaries"
          style={{ backgroundColor: 'color-mix(in srgb, var(--s2) 32%, var(--bg))' }}
          className="scroll-mt-20 py-14 sm:py-16 border-b-2 border-[var(--line)]"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="border-2 border-[var(--line)] bg-[var(--s1)] p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="font-mono text-xs font-black uppercase tracking-widest text-[#b45309] dark:text-[#ffb800]">
                  Security &amp; Storage Boundaries
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight text-[var(--t)]">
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
                  className="cx-btn inline-flex min-h-[48px] items-center gap-2 border-2 border-[#111110] bg-[#ffb800] px-5 text-xs font-black uppercase tracking-wider text-[#111110]"
                >
                  <span>Read Security Spec</span>
                  <ArrowRight size={15} className="cx-nudge-right" aria-hidden="true" />
                </Link>
                <Link
                  href="/privacy"
                  className="cx-btn inline-flex min-h-[48px] items-center border-2 border-[var(--line)] bg-[var(--bg)] px-5 text-xs font-black uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800]"
                >
                  Privacy &amp; Terms
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ACT V: FULL-BLEED CALM MARIGOLD CLOSING MANIFESTO (Phase 7B Matrix: Final CTA calm & static) */}
        <section className="bg-[#ffb800] text-[#111110] border-b-2 border-[#111110]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 sm:py-20 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="font-mono text-xs font-black uppercase tracking-[0.2em]">
                Email · Phone OTP · Google · Expo Android
              </p>
              <h2 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none">
                Ready to run your own AI runtime?
              </h2>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/signup"
                className="cx-btn btn-shimmer inline-flex min-h-[48px] items-center gap-2 border-2 border-[#111110] bg-[#111110] px-6 text-xs font-black uppercase tracking-wider text-[#ffb800] shadow-[4px_4px_0_#ffffff]"
              >
                <span>Mint Free UID</span>
                <ArrowRight size={15} className="cx-nudge-right" aria-hidden="true" />
              </Link>
              <Link
                href="/login?mode=phone"
                className="cx-btn inline-flex min-h-[48px] items-center border-2 border-[#111110] bg-white px-5 text-xs font-black uppercase tracking-wider text-[#111110]"
              >
                Try Phone OTP
              </Link>
            </div>
          </div>
        </section>

        <div className="checker-strip" aria-hidden="true" />
      </main>

      {/* REFINED EDITORIAL COLOPHON FOOTER WITH SCROLL PARALLAX, SWEEP RULES & MICRO-INTERACTIONS */}
      <footer
        ref={footerRef}
        className="block-ink relative overflow-hidden border-t-2 border-[#111110] bg-[#111110] text-[#f7f3e8] pt-14 pb-24 md:pb-12"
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
          <div className="flex flex-col justify-between gap-4 border-t border-white/15 pt-5 text-xs text-[#989083] sm:flex-row sm:items-center">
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

      {/* Sticky Mobile CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t-2 border-[#111110] bg-[#ffb800] px-4 py-2 md:hidden">
        <Link
          href="/signup"
          className="inline-flex min-h-[44px] flex-1 items-center justify-center bg-[#111110] text-xs font-black uppercase tracking-wider text-[#ffb800]"
        >
          Set up BANTAI
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center border-2 border-[#111110] bg-white px-4 text-xs font-black uppercase tracking-wider text-[#111110]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}

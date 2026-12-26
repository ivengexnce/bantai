'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Box,
  Bug,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  Gamepad2,
  GitBranch,
  GitCommit,
  Globe,
  HelpCircle,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Palette,
  PanelLeft,
  Pencil,
  PenTool,
  PhoneCall,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Terminal,
  Trash2,
  TrendingUp,
  Volume2,
  X,
  Zap,
  LucideIcon
} from 'lucide-react';
import { api } from '../../lib/api';
import { APP_MODELS } from '../../lib/models';
import { BantaiPersonaId, ResolvedDojoSkill, useApp } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';

type LiveConnectorProvider = 'github' | 'notion' | 'slack';

type LiveConnectorStatus = {
  provider: LiveConnectorProvider;
  connected: boolean;
  accountLabel?: string;
  maskedSecret?: string;
  connectedAt?: string;
};

const LIVE_CONNECTOR_PROVIDERS: Record<string, LiveConnectorProvider> = {
  GitHub: 'github',
  Notion: 'notion',
  Slack: 'slack'
};

const MODEL_BG_IMAGES: Record<string, string> = {
  pro: '/explore/model-pro.jpg',
  lite: '/explore/model-lite.jpg'
};

const TOOL_BG_IMAGES: Record<string, string> = {
  'Code fixer': '/explore/tool-code.jpg',
  'Quiz maker': '/explore/tool-quiz.jpg',
  'Study planner': '/explore/tool-planner.jpg',
  Translator: '/explore/tool-translator.jpg',
  'Email writer': '/explore/tool-email.jpg',
  'Resume check': '/explore/tool-resume.jpg'
};

const PLUGIN_BRAND_LOGOS: Record<
  string,
  { src: string; invertMode?: 'dark-invert' | 'light-invert'; cover?: boolean }
> = {
  'Google Sheets': { src: '/plugins/google-sheets.svg' },
  'Microsoft 365': { src: '/plugins/microsoft-365.svg' },
  Canva: { src: '/plugins/canva.svg', cover: true },
  Slack: { src: '/plugins/slack.svg' },
  Notion: { src: '/plugins/notion.svg', invertMode: 'dark-invert' },
  GitHub: { src: '/plugins/github.svg', invertMode: 'dark-invert' },
  'Google Docs': { src: '/plugins/google-docs.svg' },
  Atlassian: { src: '/plugins/atlassian.svg' },
  Superpowers: { src: '/plugins/superpowers.png', cover: true },
  'Google Slides': { src: '/plugins/google-slides.svg' },
  Supabase: { src: '/plugins/supabase.svg' },
  ElevenLabs: { src: '/plugins/elevenlabs.svg', invertMode: 'dark-invert' },
  'Unreal Engine Skills': { src: '/plugins/unrealengine.svg', invertMode: 'dark-invert' },
  Meshy: { src: '/plugins/meshy.png', cover: true },
  Unity: { src: '/plugins/unity.svg', invertMode: 'light-invert' },
  telegram: { src: '/plugins/telegram.svg', cover: true },
  databricks: { src: '/plugins/databricks.svg' },
  Modal: { src: '/plugins/modal.svg' },
  Rampify: { src: '/plugins/rampify.png', cover: true },
  Diversion: { src: '/plugins/diversion.png', cover: true },
  'Analytics Agent': { src: '/plugins/atlan.png', cover: true }
};

function tiltHandlers(maxDeg = 3.5) {
  return {
    onMouseMove: (e: React.MouseEvent<HTMLElement>) => {
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', `${((0.5 - py) * 2 * maxDeg).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((px - 0.5) * 2 * maxDeg).toFixed(2)}deg`);
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    },
    onMouseLeave: (e: React.MouseEvent<HTMLElement>) => {
      const el = e.currentTarget;
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }
  };
}

function DiscoverBgLayer({ src, wide = false }: { src?: string; wide?: boolean }) {
  if (!src) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden">
      <div
        className={`bittu-art-mask absolute inset-y-0 right-0 ${
          wide ? 'w-[78%] sm:w-[68%]' : 'w-[74%] sm:w-[64%]'
        }`}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover object-right opacity-55 dark:opacity-75 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
      <div className="bittu-3d-sheen absolute inset-0" />
    </div>
  );
}

function PluginLogoBadge({ item }: { item: PluginWorkflowItem }) {
  const brand = PLUGIN_BRAND_LOGOS[item.name];
  if (brand) {
    const invertCls =
      brand.invertMode === 'dark-invert'
        ? 'dark:invert'
        : brand.invertMode === 'light-invert'
        ? 'invert dark:invert-0'
        : '';
    return (
      <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 overflow-hidden border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.03] dark:bg-white/[0.05]">
        <img
          src={brand.src}
          alt={`${item.name} logo`}
          width={22}
          height={22}
          loading="lazy"
          className={`${brand.cover ? 'w-full h-full object-cover' : 'w-5 h-5 object-contain'} ${invertCls}`}
        />
      </span>
    );
  }
  const Icon = item.icon;
  const tint = getVariantTint(item.variant);
  return (
    <span
      className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
      style={{ backgroundColor: tint.bg, color: tint.fg }}
    >
      <Icon size={17} />
    </span>
  );
}

export const PERSONAS: Array<{
  id: BantaiPersonaId;
  title: string;
  subtitle: string;
  badge: string;
  sampleReply: string;
}> = [
  {
    id: 'dost',
    title: 'Dost',
    subtitle: 'Friendly and casual',
    badge: 'Warm Hinglish + English',
    sampleReply: 'Arre, no tension! Let’s sort it out together.'
  },
  {
    id: 'mentor',
    title: 'Mentor',
    subtitle: 'Direct feedback',
    badge: 'Strict & practical',
    sampleReply: 'Good try. Your weak spot is here, so fix that first.'
  },
  {
    id: 'buddy',
    title: 'Study buddy',
    subtitle: 'Step by step',
    badge: 'Patient examples',
    sampleReply: 'Let’s go step by step, starting with an easy example.'
  },
  {
    id: 'exam',
    title: 'Exam coach',
    subtitle: 'Practice and revision',
    badge: 'Quizzes & recall',
    sampleReply: 'Quick check first: what do you already remember?'
  },
  {
    id: 'senior',
    title: 'Code senior',
    subtitle: 'Clean, working code',
    badge: 'Edge cases & reviews',
    sampleReply: 'It runs, but let’s handle the empty-input case too.'
  },
  {
    id: 'concise',
    title: 'To the point',
    subtitle: 'Short answers',
    badge: 'Under 2 lines',
    sampleReply: 'Here’s the fix, in two lines.'
  }
];

interface ToolItem {
  title: string;
  subtitle: string;
  prompt: string;
  codeMode?: boolean;
  variant: 'gold' | 'coral' | 'violet';
  icon: LucideIcon;
}

const TOOLBOX_ITEMS: ToolItem[] = [
  { title: 'Code fixer', subtitle: 'Find and fix bugs', prompt: 'Debug this code: ', codeMode: true, variant: 'gold', icon: Bug },
  { title: 'Quiz maker', subtitle: 'Test yourself', prompt: 'Quiz me with 5 questions on ', variant: 'coral', icon: HelpCircle },
  { title: 'Study planner', subtitle: 'Plan your week', prompt: 'Make a 7-day study plan for ', variant: 'violet', icon: Calendar },
  { title: 'Translator', subtitle: 'English to Hindi', prompt: 'Translate into Hindi: ', variant: 'gold', icon: Globe },
  { title: 'Email writer', subtitle: 'Clear and short', prompt: 'Draft a polite email about ', variant: 'coral', icon: Mail },
  { title: 'Resume check', subtitle: 'Improve your CV', prompt: 'Review my resume text and suggest fixes: ', variant: 'violet', icon: FileCheck2 }
];

type DirectorySectionId = 'popular' | 'workflows' | 'trending' | 'new';

interface PluginWorkflowItem {
  name: string;
  desc: string;
  section: DirectorySectionId;
  kind: 'connector' | 'skill';
  kindLabel: string;
  author: string;
  categories: string[];
  variant: 'gold' | 'coral' | 'violet';
  icon: LucideIcon;
  prompts: Array<[string, string]>;
  skillInstruction?: string;
}

const DIRECTORY_SECTIONS: Array<{ id: DirectorySectionId; title: string }> = [
  { id: 'popular', title: 'Popular plugins' },
  { id: 'workflows', title: 'Popular workflows' },
  { id: 'trending', title: 'Trending' },
  { id: 'new', title: 'New' }
];

const DIRECTORY_CATEGORIES: string[] = [
  'AI models & agents',
  'APIs',
  'Automation & workflows',
  'Chat history',
  'Code',
  'Contacts & leads',
  'Databases',
  'Designs & media',
  'Email & messages',
  'Engineering',
  'Files & documents',
  'Finances',
  'Logs & errors',
  'Marketing',
  'Notes & memory',
  'Reference docs',
  'Sales',
  'Servers & cloud',
  'Tickets & tasks',
  'Websites'
];

const PLUGIN_CATALOG: PluginWorkflowItem[] = [
  // Popular plugins
  {
    name: 'Google Sheets',
    desc: 'Read, analyze, and update your spreadsheets',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Google',
    categories: ['Files & documents', 'Finances', 'Automation & workflows'],
    variant: 'gold',
    icon: Table2,
    prompts: [
      ['Write a formula', 'Write a spreadsheet formula to '],
      ['Analyze table data', 'Analyze this spreadsheet data: '],
      ['Clean CSV rows', 'Explain how to clean this data: ']
    ]
  },
  {
    name: 'Microsoft 365',
    desc: 'Connect your Outlook mail, calendar, and files workflows',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Microsoft',
    categories: ['Email & messages', 'Files & documents', 'Tickets & tasks'],
    variant: 'violet',
    icon: LayoutGrid,
    prompts: [
      ['Outlook reply', 'Draft an Outlook reply to: '],
      ['Word document draft', 'Draft a structured Word document about '],
      ['Excel formula help', 'Help me in Excel to ']
    ]
  },
  {
    name: 'Canva',
    desc: 'Search, create, autofill, and export Canva designs',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Canva',
    categories: ['Designs & media', 'Marketing'],
    variant: 'coral',
    icon: Palette,
    prompts: [
      ['Poster text', 'Write punchy poster copy for '],
      ['Caption ideas', 'Give Instagram caption ideas for '],
      ['Slide plan', 'Plan a 6-slide presentation deck about ']
    ]
  },
  {
    name: 'Slack',
    desc: 'Send messages, create canvases, and summarize Slack threads',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Slack',
    categories: ['Email & messages', 'Automation & workflows'],
    variant: 'coral',
    icon: MessageSquare,
    prompts: [
      ['Write an update', 'Write a crisp Slack status update about '],
      ['Summarize thread', 'Summarize this team Slack thread cleanly: '],
      ['Polite reply', 'Draft a clear team reply to: ']
    ]
  },
  {
    name: 'Notion',
    desc: 'Organize your workspace notes, updates, and project docs',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Notion',
    categories: ['Notes & memory', 'Files & documents', 'Tickets & tasks'],
    variant: 'violet',
    icon: FileText,
    prompts: [
      ['Meeting notes', 'Turn these rough notes into structured Notion minutes: '],
      ['Project page', 'Outline a crisp Notion project spec for '],
      ['Sprint checklist', 'Make an actionable checklist for ']
    ]
  },
  {
    name: 'GitHub',
    desc: 'Review repositories, PR diffs, commits, and architecture',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Built-in integration',
    author: 'By GitHub',
    categories: ['Code', 'Engineering', 'Servers & cloud'],
    variant: 'gold',
    icon: GitBranch,
    prompts: [
      ['Review code', 'Review this repository diff for bugs and edge cases: '],
      ['Commit message', 'Write a clear conventional commit message for: '],
      ['Write README', 'Write a clean README.md for a project that ']
    ]
  },
  {
    name: 'Google Docs',
    desc: 'Edit, comment on, and summarize your documents',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Google',
    categories: ['Files & documents', 'Reference docs'],
    variant: 'coral',
    icon: FileText,
    prompts: [
      ['Summarize doc', 'Summarize this document cleanly: '],
      ['Proofread', 'Proofread and tighten this draft: '],
      ['Document outline', 'Create a document outline about ']
    ]
  },
  {
    name: 'Atlassian',
    desc: 'Search, structure, and draft Jira tickets, Confluence docs, and updates',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Atlassian',
    categories: ['Tickets & tasks', 'Engineering', 'Reference docs'],
    variant: 'violet',
    icon: Layers,
    prompts: [
      ['Write a Jira ticket', 'Write a well-scoped Jira ticket with acceptance criteria for: '],
      ['Sprint plan', 'Plan a 2-week engineering sprint for: '],
      ['Release notes', 'Draft customer-ready release notes for: ']
    ]
  },
  {
    name: 'Superpowers',
    desc: 'Core skills library for code: TDD, debugging, collaboration patterns, and proven techniques',
    section: 'popular',
    kind: 'skill',
    kindLabel: 'Hook & skills',
    author: 'obra/superpowers',
    categories: ['Code', 'Engineering', 'AI models & agents'],
    variant: 'gold',
    icon: Terminal,
    prompts: [
      ['TDD breakdown', 'Break this feature into red-green-refactor TDD steps: '],
      ['Root-cause debug', 'Diagnose the root cause step by step before patching: '],
      ['Architecture review', 'Critique this module design and flag edge cases: ']
    ],
    skillInstruction: 'Apply disciplined engineering habits: trace callers before changing code, write or describe concrete reproduction tests first, avoid duplicating logic, and verify edge cases cleanly.'
  },
  {
    name: 'Google Slides',
    desc: 'Structure, tighten, and rewrite slides for your presentations',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Google',
    categories: ['Designs & media', 'Files & documents', 'Marketing'],
    variant: 'gold',
    icon: LayoutGrid,
    prompts: [
      ['Slide outline', 'Draft a crisp 8-slide deck structure for: '],
      ['Speaker notes', 'Write natural speaker notes for these slides: '],
      ['Tighten copy', 'Make these slide bullets punchier: ']
    ]
  },
  {
    name: 'Supabase',
    desc: 'Design PostgreSQL schemas, RLS policies, auth flows, and edge APIs',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Supabase',
    categories: ['Databases', 'APIs', 'Servers & cloud', 'Code'],
    variant: 'coral',
    icon: Database,
    prompts: [
      ['Design SQL schema', 'Design normalized Postgres tables and indexes for: '],
      ['Write RLS policy', 'Write strict row-level security policies checking auth.uid() for: '],
      ['Optimize query', 'Optimize this Postgres query and explain the index strategy: ']
    ]
  },
  {
    name: 'ElevenLabs',
    desc: 'Script natural conversational voice agents, Hinglish/English dialogue, and audio prompts',
    section: 'popular',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By ElevenLabs',
    categories: ['AI models & agents', 'Designs & media', 'APIs'],
    variant: 'violet',
    icon: Volume2,
    prompts: [
      ['Voice agent prompt', 'Write a concise system prompt and turn-taking script for a voice agent handling: '],
      ['Narration script', 'Write natural conversational narration for: '],
      ['IVR flow', 'Design a clear multilingual voice menu flow for: ']
    ]
  },

  // Popular workflows
  {
    name: 'Unreal Engine Skills',
    desc: 'Unreal Editor workflows: actors, blueprints, materials, Niagara, Sequencer, State Trees, and widgets',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Hook & skills',
    author: 'epicgames/unreal-engine-skills',
    categories: ['Engineering', 'Designs & media', 'Code'],
    variant: 'violet',
    icon: Gamepad2,
    prompts: [
      ['Blueprint pattern', 'Design a clean Unreal Blueprint / C++ actor component for: '],
      ['Shader / material', 'Suggest an optimized UE material graph approach for: '],
      ['Performance check', 'Audit common frame-time bottlenecks in UE5 for: ']
    ],
    skillInstruction: 'When answering Unreal Engine questions, recommend modular Blueprint/C++ separation, clean Gameplay Ability/State Tree patterns, and frame-time profiling practices.'
  },
  {
    name: 'Meshy',
    desc: 'Generate 3D asset specs, topology guidelines, rigging checklists, and printable mesh prep',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Skills',
    author: 'meshy-dev/meshy-3d-agent',
    categories: ['Designs & media', 'AI models & agents'],
    variant: 'gold',
    icon: Box,
    prompts: [
      ['3D prompt spec', 'Write a detailed PBR texture & silhouette prompt for a 3D model of: '],
      ['Clean topology', 'Explain clean quad topology and UV seam layout for: '],
      ['3D print check', 'Give a checklist for watertight STL/GLB prep on: ']
    ],
    skillInstruction: 'Provide clear 3D modeling guidance covering PBR texture channels, clean quad topology, UV unwrapping, bone hierarchy for rigging, and scale units.'
  },
  {
    name: 'frontend-design',
    desc: 'Frontend design skill for cohesive UI/UX architecture, responsive grids, and accessible polish',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Skill',
    author: 'ui-ux-directory',
    categories: ['Code', 'Designs & media', 'Websites'],
    variant: 'coral',
    icon: PenTool,
    prompts: [
      ['UI audit', 'Audit this component for contrast, spacing, mobile breakpoints, and accessibility: '],
      ['Design system tokens', 'Create a dark/light CSS variable token palette for: '],
      ['Interactive layout', 'Build a responsive React + Tailwind component for: ']
    ],
    skillInstruction: 'Design intentional, low-noise interfaces with strong visual hierarchy, consistent spacing tokens, responsive mobile-first layouts, keyboard accessibility, and clean motion restraint.'
  },
  {
    name: 'Unity',
    desc: 'Curated C# workflows for Unity game development, ScriptableObjects, and frame-budget optimization',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Skill',
    author: 'unity-technologies/unity-agent-plugin',
    categories: ['Engineering', 'Code', 'Designs & media'],
    variant: 'violet',
    icon: Box,
    prompts: [
      ['C# MonoBehaviour', 'Write a clean Unity C# controller with zero per-frame allocations for: '],
      ['GC & profiler tips', 'Explain how to eliminate GC spikes in Update() for: '],
      ['ScriptableObject event', 'Design a decoupled ScriptableObject event channel for: ']
    ],
    skillInstruction: 'Favor clean C# patterns in Unity: cache component references in Awake, avoid allocations in Update loops, and decouple systems with ScriptableObjects.'
  },
  {
    name: 'telegram',
    desc: 'Design Telegram bot commands, webhook verification, allowlist guards, and inline keyboards',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Local server & skills',
    author: 'messaging-bridge',
    categories: ['Email & messages', 'Automation & workflows', 'APIs'],
    variant: 'gold',
    icon: MessageSquare,
    prompts: [
      ['Bot webhook handler', 'Write a TypeScript Telegram webhook handler with secret-token check for: '],
      ['Command allowlist', 'Design user ID allowlist & rate-limit middleware for a Telegram bot: '],
      ['Inline keyboard UX', 'Design callback_data handlers for a Telegram menu about: ']
    ],
    skillInstruction: 'When designing Telegram bots, enforce strict chat/user allowlists, validate webhook secret headers, keep callback payloads compact, and sanitize user-supplied text.'
  },
  {
    name: 'databricks',
    desc: 'Databricks CLI, Lakeflow Jobs, Spark Declarative Pipelines, and DABs asset bundle workflows',
    section: 'workflows',
    kind: 'skill',
    kindLabel: 'Hooks, commands & skills',
    author: 'databricks/databricks-agent-skills',
    categories: ['Databases', 'Engineering', 'Servers & cloud'],
    variant: 'coral',
    icon: Database,
    prompts: [
      ['DABs YAML', 'Write a databricks.yml Asset Bundle config for: '],
      ['PySpark pipeline', 'Write an incremental Spark Declarative Pipeline for: '],
      ['Query optimization', 'Diagnose skew and optimize Delta Lake partitioning for: ']
    ],
    skillInstruction: 'Follow Databricks best practices: use Asset Bundles (DABs) for reproducible deployments, prefer incremental streaming/Delta tables, and minimize shuffle/skew in Spark.'
  },

  // Trending
  {
    name: 'Goony',
    desc: 'Plans your whole week (classes, deadlines, gym, shifts, plans with friends) cleanly',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Goony',
    categories: ['Tickets & tasks', 'Automation & workflows'],
    variant: 'gold',
    icon: Calendar,
    prompts: [
      ['Plan my week', 'Build a balanced Mon–Sun schedule for classes, gym, and study: '],
      ['Deadline triage', 'Prioritize these upcoming deadlines into daily blocks: '],
      ['Shift planner', 'Fit study sessions around these work shifts: ']
    ]
  },
  {
    name: 'Taskaid',
    desc: 'Personal workspace for task management and day-planning across conversations',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Satria',
    categories: ['Tickets & tasks', 'Notes & memory', 'Chat history'],
    variant: 'violet',
    icon: FolderKanban,
    prompts: [
      ['Daily action plan', 'Turn these scattered tasks into a prioritized Today list: '],
      ['Project milestones', 'Break this goal into concrete weekly tasks: '],
      ['Follow-up tracker', 'Summarize pending tasks from this conversation: ']
    ]
  },
  {
    name: 'Modal',
    desc: 'Train models, build serverless GPU functions, and serve AI apps on Modal',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Modal Labs',
    categories: ['Servers & cloud', 'AI models & agents', 'Code'],
    variant: 'coral',
    icon: Cpu,
    prompts: [
      ['Modal GPU app', 'Write a Python Modal @app.function with GPU and volume caching for: '],
      ['FastAPI endpoint', 'Expose a Modal web_endpoint streaming inference results for: '],
      ['Container image', 'Build a clean modal.Image.debian_slim() environment for: ']
    ]
  },
  {
    name: 'PlaceCall',
    desc: 'Prepare structured phone call scripts, booking questions, and confirmation summaries',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By VOYGR',
    categories: ['Contacts & leads', 'Automation & workflows'],
    variant: 'gold',
    icon: PhoneCall,
    prompts: [
      ['Appointment script', 'Draft a concise polite booking script to confirm availability for: '],
      ['Restaurant booking', 'Write call talking points + fallback times for: '],
      ['Vendor inquiry', 'List key questions to ask on a vendor quote call about: ']
    ]
  },
  {
    name: 'Akil — New York City',
    desc: 'Structure civic records lookups, source-check checklists, and coverage limit notes',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Akil Ventures, Inc.',
    categories: ['Reference docs', 'Files & documents'],
    variant: 'violet',
    icon: FileText,
    prompts: [
      ['Public record query', 'Help me structure a verification checklist for public records about: '],
      ['Citation format', 'Format source references cleanly with date and coverage limits for: '],
      ['Permit lookup plan', 'List which municipal datasets to check for: ']
    ]
  },
  {
    name: 'Rampify',
    desc: 'SEO and AI search visibility: technical audits, keyword strategy, and fix specs',
    section: 'trending',
    kind: 'connector',
    kindLabel: 'Connector',
    author: 'By Rampify',
    categories: ['Websites', 'Marketing', 'Sales'],
    variant: 'coral',
    icon: TrendingUp,
    prompts: [
      ['Technical SEO audit', 'Audit this page HTML/metadata for indexing and Core Web Vitals fixes: '],
      ['Meta & schema tags', 'Write Next.js metadata, OpenGraph, and JSON-LD schema for: '],
      ['Content gap plan', 'Create a practical keyword cluster plan for: ']
    ]
  },

  // New
  {
    name: 'Diversion',
    desc: 'Commit archaeology and branch history explanations to understand why code changed',
    section: 'new',
    kind: 'skill',
    kindLabel: 'Hooks, agents & commands',
    author: 'By Diversion',
    categories: ['Code', 'Logs & errors', 'Engineering'],
    variant: 'gold',
    icon: GitCommit,
    prompts: [
      ['Explain commit history', 'Analyze these commits and explain why the design changed: '],
      ['Safe branch merge', 'Give a conflict-safe merge plan for these branches: '],
      ['PR summary', 'Summarize the intent and risk areas of this diff: ']
    ],
    skillInstruction: 'When reviewing version history or diffs, focus on explaining the underlying architectural intent, subtle side effects, and regression risks.'
  },
  {
    name: 'Clarity Insights Skills',
    desc: 'Behavioral metric contracts, heatmap diagnosis, funnel evidence, and consent-aware CRO',
    section: 'new',
    kind: 'skill',
    kindLabel: 'Skills',
    author: 'By Automations.app',
    categories: ['Marketing', 'Websites', 'Logs & errors'],
    variant: 'coral',
    icon: Eye,
    prompts: [
      ['CRO diagnosis', 'Diagnose UX friction from these scroll/click funnel metrics: '],
      ['Consent-safe analytics', 'Design privacy-first event telemetry without PII leaks for: '],
      ['Drop-off hypotheses', 'List testable conversion improvements for this page flow: ']
    ],
    skillInstruction: 'Ground CRO and analytics recommendations strictly in sample-size validity, funnel drop-off evidence, and strict user cookie consent compliance.'
  },
  {
    name: 'Store Manager for Horoshop',
    desc: 'Catalog audits, product SEO, order workflow templates, and stock CSV hygiene',
    section: 'new',
    kind: 'connector',
    kindLabel: 'Agent, connector & skills',
    author: 'By MakeBox AI',
    categories: ['Sales', 'Marketing', 'Files & documents'],
    variant: 'violet',
    icon: Globe,
    prompts: [
      ['Catalog audit', 'Audit these product titles, SKUs, and categories for gaps: '],
      ['Product SEO copy', 'Write crisp conversion-focused product descriptions for: '],
      ['Price CSV cleanup', 'Check this inventory import mapping for formatting issues: ']
    ]
  },
  {
    name: 'AI Visibility',
    desc: 'Evidence-based prompt panels, citation audits, recommendation gaps, and reporting',
    section: 'new',
    kind: 'skill',
    kindLabel: 'Skills',
    author: 'By Automations.app',
    categories: ['AI models & agents', 'Marketing', 'Reference docs'],
    variant: 'gold',
    icon: Sparkles,
    prompts: [
      ['Citation audit', 'Design an evaluation panel of 10 neutral prompts to test brand visibility for: '],
      ['Gap matrix', 'Compare positioning strengths and citation gaps across these competitors: '],
      ['Factual accuracy check', 'Audit these product claims for verifiable clarity: ']
    ],
    skillInstruction: 'Evaluate AI answer visibility using neutral multi-prompt panels, clearly separating directly observed facts from inferred positioning hypotheses.'
  },
  {
    name: 'Omitly',
    desc: 'On-device PDF privacy workflows: detect exposed PII, audit redactions, and organize pages',
    section: 'new',
    kind: 'skill',
    kindLabel: 'Command, local server & skills',
    author: 'By Omitly',
    categories: ['Files & documents', 'Notes & memory', 'Logs & errors'],
    variant: 'coral',
    icon: ShieldCheck,
    prompts: [
      ['PII redaction checklist', 'List all sensitive fields (phones, emails, IDs) to redact before sharing: '],
      ['Verify safe PDF text', 'Check this extracted PDF text for accidental metadata or hidden PII leaks: '],
      ['Document split plan', 'Help organize and index these PDF sections locally: ']
    ],
    skillInstruction: 'Prioritize on-device privacy: scan pasted documents for accidental Aadhaar/PAN/phone/email/token exposure and remind users to scrub metadata cleanly.'
  },
  {
    name: 'Analytics Agent',
    desc: 'Plain-English metrics definitions, SELECT-only SQL generation, and KPI formula verification',
    section: 'new',
    kind: 'skill',
    kindLabel: 'Skill',
    author: 'By Atlan',
    categories: ['Databases', 'Finances', 'APIs'],
    variant: 'violet',
    icon: BarChart3,
    prompts: [
      ['Write SELECT query', 'Write a safe read-only SQL SELECT query for Postgres/SQLite calculating: '],
      ['Define KPI rule', 'Define an unambiguous metric formula (numerator, denominator, grain) for: '],
      ['Explain SQL join', 'Review this analytics query for fan-out join double counting: ']
    ],
    skillInstruction: 'Only emit safe read-only SELECT queries for analytics, explicitly state the metric grain/filters/assumptions, and check for join fan-out errors.'
  }
];

function getSourceHostLabel(sourceUrl?: string): string | null {
  if (!sourceUrl) return null;
  try {
    return new URL(sourceUrl).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function PersonasView() {
  const {
    user,
    resetDemoProfile,
    bantaiPersona,
    setBantaiPersona,
    aboutUserBio,
    setAboutUserBio,
    setActiveView,
    setActiveConversationId
  } = useApp();
  const { showToast } = useToast();

  useEffect(() => {
    const onFocusBio = () => {
      const el = document.getElementById('bantai-about-you') as HTMLTextAreaElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    };
    window.addEventListener('bantai:focus-persona-bio', onFocusBio);
    return () => window.removeEventListener('bantai:focus-persona-bio', onFocusBio);
  }, []);

  const selectedPersona = PERSONAS.find(p => p.id === bantaiPersona) || PERSONAS[0];

  return (
    <div className="flex flex-1 h-full min-h-0 min-w-0 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden text-[var(--bt-shell-text,#f2f4f2)]">
        <div className="min-h-[42px] px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[var(--bt-shell-line,#ffffff14)] bg-transparent shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('bantai:toggle-sidebar'))}
              aria-label="Toggle navigation sidebar"
              title="Toggle sidebar"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <PanelLeft size={15} />
            </button>
            <span className="text-[14px] font-medium text-[var(--bt-shell-text,#e2dfd7)] truncate">Your Bantai</span>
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
              <RotateCcw size={11} />
              <span>Demo · Reset</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-7 py-8 sm:py-10">
          <div className="max-w-[958px] mx-auto space-y-6 animate-panel-swap">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight">Your Bantai</h1>
            <p className="text-sm text-[var(--bt-shell-mute,#8f9994)]">
              Choose a style and Bantai will reply that way in every chat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {PERSONAS.map(p => {
              const active = bantaiPersona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setBantaiPersona(p.id);
                    showToast({ title: `${p.title} persona active`, description: p.subtitle, variant: 'success', durationMs: 2000 });
                  }}
                  className={`bittu-glass-card rounded-[18px] p-5 text-left transition-all hover:-translate-y-1 space-y-2 ${
                    active
                      ? 'border-[var(--bt-shell-green,#a6e275)] shadow-[0_0_0_1px_var(--bt-shell-green,#a6e275)]'
                      : 'hover:border-[var(--bt-shell-green,#a6e275)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold">{p.title}</span>
                    {active && (
                      <span className="font-mono text-[11px] font-bold text-[var(--bt-shell-green,#a6e275)]">✓ Active</span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--bt-shell-mute,#8f9994)]">{p.subtitle}</p>
                </button>
              );
            })}
          </div>

          <div className="rounded-[14px] border border-[var(--bt-shell-line,#ffffff14)] bg-[rgb(var(--bt-shell-accent-rgb)/0.08)] p-4 text-xs sm:text-sm">
            <span className="font-semibold text-[var(--bt-shell-green,#a6e275)]">Sample reply: </span>
            <span>{selectedPersona.sampleReply}</span>
          </div>

          <div className="space-y-2">
            <label htmlFor="bantai-about-you" className="block text-xs font-medium text-[var(--bt-shell-mute,#8f9994)]">
              Anything else Bantai should know about you? (optional)
            </label>
            <textarea
              id="bantai-about-you"
              rows={3}
              maxLength={300}
              value={aboutUserBio}
              onChange={e => setAboutUserBio(e.target.value)}
              placeholder="For example: I’m in second year and learning React"
              className="w-full rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] p-3 text-sm text-[var(--bt-shell-text,#f2f4f2)] focus:outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveConversationId(null);
              setActiveView('chat');
            }}
            className="min-h-[42px] px-5 py-2 rounded-full bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold hover:brightness-105 transition-all"
          >
            Start chatting
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SkillEditorDraft {
  id?: string;
  builtinKey?: string;
  isBuiltin?: boolean;
  isOverridden?: boolean;
  name: string;
  desc: string;
  instruction: string;
  enabled: boolean;
  sourceUrl?: string;
}

const SPOTLIGHT_SLIDES: Array<{
  title: string;
  desc: string;
  creator: string;
  bg: string;
  image: string;
  accentLabel: string;
  previewLines: string[];
  prompt: string;
  codeMode?: boolean;
  secondaryLabel: string;
  secondaryAction: 'skill' | 'personas';
}> = [
  {
    title: 'Hinglish Code Debugger',
    desc: 'Paste stack traces, Express routes, or MongoDB queries and get root-cause fixes explained cleanly in English or Hinglish.',
    creator: 'BANTAI Studio',
    bg: '#6d1d1d',
    image: '/explore/spotlight-debug.jpg',
    accentLabel: 'LOCAL CODE WORKFLOW',
    previewLines: ['> Fix cross-user IDOR in PATCH /api/notes/:id', '✓ Scoped filter by verified req.user.userId', '✓ Preserved existing validation & CSRF checks'],
    prompt: 'Mera code debug karne mein help karo: ',
    codeMode: true,
    secondaryLabel: 'Make your own',
    secondaryAction: 'skill'
  },
  {
    title: 'Exam & Notes Sprint',
    desc: 'Turn dense syllabus chapters or uploaded PDF notes into crisp Hinglish revision summaries and practice quizzes.',
    creator: 'BANTAI Study Lab',
    bg: '#183629',
    image: '/explore/spotlight-study.jpg',
    accentLabel: 'PRIVATE RAG VAULT',
    previewLines: ['Module 03 · DPDP Act 2023 Consent', '• Explicit notice & withdrawable consent', '• 5 rapid-fire recall questions ready'],
    prompt: 'Explain this syllabus topic clearly with 5 practice questions: ',
    secondaryLabel: 'Tune persona',
    secondaryAction: 'personas'
  },
  {
    title: 'Skill Dojo & Prompts',
    desc: 'Compose reusable behavior rules or import markdown skills directly from GitHub & external HTTPS links.',
    creator: 'BANTAI Platform',
    bg: '#241e4c',
    image: '/explore/spotlight-skills.jpg',
    accentLabel: 'CUSTOMIZABLE SKILLS',
    previewLines: ['Skill: Code Reviewer [Active]', 'Import: https://github.com/.../SKILL.md', 'Applied automatically to every chat turn'],
    prompt: 'Review my architecture and suggest clean modularity improvements: ',
    codeMode: true,
    secondaryLabel: 'Add a skill',
    secondaryAction: 'skill'
  }
];

function getVariantTint(variant: 'gold' | 'coral' | 'violet'): { bg: string; fg: string } {
  if (variant === 'gold') return { bg: 'rgba(255, 210, 63, 0.14)', fg: '#ffd23f' };
  if (variant === 'coral') return { bg: 'rgba(255, 122, 89, 0.14)', fg: '#ff7a59' };
  return { bg: 'rgba(139, 108, 240, 0.16)', fg: '#a78bfa' };
}

export function AppsView() {
  const {
    user,
    resetDemoProfile,
    appsTab,
    setAppsTab,
    setActiveView,
    setActiveConversationId,
    setPrefillPrompt,
    setPersonalityMode,
    setSelectedModel,
    resolvedSkills,
    toggleResolvedSkill,
    saveResolvedSkill,
    deleteOrResetSkill,
    savedPlugins,
    toggleSavedPlugin
  } = useApp();
  const { showToast } = useToast();

  const [addonQuery, setAddonQuery] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'connectors' | 'skills'>(() =>
    appsTab === 'skills' ? 'skills' : 'all'
  );
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<DirectorySectionId | null>(null);
  const [onlyActive, setOnlyActive] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const selectSpotlight = (nextIdx: number, dir?: 1 | -1) => {
    setSlideDir(dir ?? (nextIdx >= spotlightIdx ? 1 : -1));
    setSpotlightIdx((nextIdx + SPOTLIGHT_SLIDES.length) % SPOTLIGHT_SLIDES.length);
  };
  const [skillModalMode, setSkillModalMode] = useState<null | 'create' | 'edit' | 'import'>(null);
  const [draftSkill, setDraftSkill] = useState<SkillEditorDraft>({
    name: '',
    desc: '',
    instruction: '',
    enabled: true
  });
  const [importUrlInput, setImportUrlInput] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [savingSkill, setSavingSkill] = useState(false);
  const [skillFormError, setSkillFormError] = useState<string | null>(null);
  const [activePluginModal, setActivePluginModal] = useState<PluginWorkflowItem | null>(null);
  const [connectorStatuses, setConnectorStatuses] = useState<
    Partial<Record<LiveConnectorProvider, LiveConnectorStatus>>
  >({});
  const [connectorTokenDraft, setConnectorTokenDraft] = useState('');
  const [connectorBusy, setConnectorBusy] = useState(false);
  const [connectorActionError, setConnectorActionError] = useState<string | null>(null);
  const [connectorActionResult, setConnectorActionResult] = useState<string | null>(null);
  const [ghRepoSlug, setGhRepoSlug] = useState('');
  const [ghIssueTitle, setGhIssueTitle] = useState('');
  const [ghIssueBody, setGhIssueBody] = useState('');
  const [notionQuery, setNotionQuery] = useState('');
  const [notionParentId, setNotionParentId] = useState('');
  const [notionTitle, setNotionTitle] = useState('');
  const [notionContent, setNotionContent] = useState('');
  const [slackChannel, setSlackChannel] = useState('');
  const [slackText, setSlackText] = useState('');
  const addMenuRef = useRef<HTMLDivElement>(null);

  const refreshConnectorStatuses = async () => {
    try {
      const list = await api.listConnectors();
      const map: Partial<Record<LiveConnectorProvider, LiveConnectorStatus>> = {};
      for (const item of list) {
        map[item.provider] = item;
      }
      setConnectorStatuses(map);
    } catch {
      // Unauthenticated or offline sessions fall back gracefully
    }
  };

  useEffect(() => {
    void refreshConnectorStatuses();
  }, []);

  const openPluginDetailsModal = (item: PluginWorkflowItem) => {
    setConnectorTokenDraft('');
    setConnectorActionError(null);
    setConnectorActionResult(null);
    setActivePluginModal(item);
  };

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('bantai:apps-state', {
        detail: { directoryFilter, selectedCategory, onlyActive }
      })
    );
  }, [directoryFilter, selectedCategory, onlyActive]);

  useEffect(() => {
    const onControl = (e: Event) => {
      const detail = (e as CustomEvent<{
        action: 'tab' | 'filter' | 'category' | 'only-active' | 'create-skill' | 'import-skill';
        tab?: 'tools' | 'plugins' | 'skills';
        filter?: 'all' | 'connectors' | 'skills';
        category?: string | null;
      }>).detail;
      if (!detail) return;
      if (detail.action === 'tab' && detail.tab) {
        setAppsTab(detail.tab);
        setAddonQuery('');
        setOnlyActive(false);
        setSelectedCategory(null);
        setExpandedSection(null);
      } else if (detail.action === 'filter' && detail.filter) {
        setAppsTab(detail.filter === 'skills' ? 'skills' : 'plugins');
        setDirectoryFilter(detail.filter);
        if (detail.filter === 'skills') setSelectedCategory(null);
        setExpandedSection(null);
      } else if (detail.action === 'category') {
        setAppsTab('plugins');
        setExpandedSection(null);
        setSelectedCategory(prev => (prev === detail.category ? null : detail.category ?? null));
      } else if (detail.action === 'only-active') {
        setAppsTab('plugins');
        setOnlyActive(v => !v);
      } else if (detail.action === 'create-skill') {
        setAppsTab('skills');
        setDirectoryFilter('skills');
        openCreateSkillModal();
      } else if (detail.action === 'import-skill') {
        setAppsTab('skills');
        setDirectoryFilter('skills');
        openImportSkillModal();
      }
    };
    window.addEventListener('bantai:apps-control', onControl);
    return () => window.removeEventListener('bantai:apps-control', onControl);
  });

  useEffect(() => {
    if (appsTab === 'skills') {
      setDirectoryFilter('skills');
      setSelectedCategory(null);
      setExpandedSection(null);
    } else if (appsTab === 'plugins') {
      setDirectoryFilter(prev => (prev === 'skills' ? 'all' : prev));
    }
  }, [appsTab]);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [addMenuOpen]);

  const launchPrompt = (prompt: string, codeMode = false, modelOverride?: string) => {
    if (codeMode) setPersonalityMode('developer');
    if (modelOverride) setSelectedModel(modelOverride);
    setActiveConversationId(null);
    setPrefillPrompt(prompt);
    setActiveView('chat');
    window.dispatchEvent(new Event('bantai:new-chat'));
  };

  const filteredSkills = resolvedSkills
    .filter(s => `${s.name} ${s.desc} ${s.sourceUrl || ''}`.toLowerCase().includes(addonQuery.toLowerCase()))
    .filter(s => (!onlyActive || s.enabled))
    .filter(() => !selectedCategory || selectedCategory === 'Code' || selectedCategory === 'AI models & agents' || selectedCategory === 'Engineering' || selectedCategory === 'Notes & memory')
    .sort((a, b) => Number(b.enabled) - Number(a.enabled));

  const filteredPlugins = PLUGIN_CATALOG
    .filter(p => `${p.name} ${p.desc} ${p.author} ${p.kindLabel}`.toLowerCase().includes(addonQuery.toLowerCase()))
    .filter(p => (!onlyActive || savedPlugins.includes(p.name)))
    .filter(p => (directoryFilter === 'all' ? true : directoryFilter === 'connectors' ? p.kind === 'connector' : p.kind === 'skill'))
    .filter(p => (!selectedCategory || p.categories.includes(selectedCategory)))
    .sort((a, b) => Number(savedPlugins.includes(b.name)) - Number(savedPlugins.includes(a.name)));

  const handleQuickConnectPlugin = async (item: PluginWorkflowItem) => {
    const isConnected = savedPlugins.includes(item.name);
    toggleSavedPlugin(item.name);
    if (!isConnected && item.skillInstruction) {
      const alreadyInDojo = resolvedSkills.some(
        s => s.name.toLowerCase() === item.name.slice(0, 40).toLowerCase() && s.enabled
      );
      if (!alreadyInDojo) {
        try {
          await saveResolvedSkill({
            name: item.name.slice(0, 40),
            desc: item.desc.slice(0, 120),
            instruction: item.skillInstruction,
            enabled: true
          });
        } catch {
          // non-blocking: plugin connection in savedPlugins still persists
        }
      }
    }
    showToast({
      title: isConnected ? `Disconnected ${item.name}` : `${item.name} connected to BANTAI`,
      description: isConnected ? undefined : 'Active as a workflow helper across your chats.',
      variant: isConnected ? 'info' : 'success',
      durationMs: 2200
    });
  };

  const renderDirectoryItem = (item: PluginWorkflowItem) => {
    const liveProvider = LIVE_CONNECTOR_PROVIDERS[item.name];
    const liveStatus = liveProvider ? connectorStatuses[liveProvider] : undefined;
    const isLiveConnected = Boolean(liveProvider && liveStatus?.connected);
    const connected = liveProvider ? isLiveConnected || savedPlugins.includes(item.name) : savedPlugins.includes(item.name);
    return (
      <div
        key={item.name}
        className={`group flex items-start gap-2.5 p-2.5 rounded-xl transition-colors ${
          connected
            ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.07)] hover:bg-[rgb(var(--bt-shell-accent-rgb)/0.12)]'
            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
        }`}
      >
        <button
          type="button"
          onClick={() => openPluginDetailsModal(item)}
          className="flex flex-1 items-start gap-3.5 min-w-0 text-left"
        >
          <PluginLogoBadge item={item} />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[13.5px] font-semibold text-[var(--bt-shell-text,#f2f4f2)] truncate">
                {item.name}
              </span>
              <BadgeCheck size={13} className="text-[var(--bt-shell-mute,#8f9994)] shrink-0" />
              {liveProvider ? (
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                    isLiveConnected
                      ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-mute,#8f9994)]'
                  }`}
                >
                  {isLiveConnected ? `Live · ${liveStatus?.accountLabel || 'Connected'}` : 'Live API'}
                </span>
              ) : (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]">
                  Prompt &amp; Skill
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] line-clamp-2 leading-relaxed">{item.desc}</p>
            <p className="text-[11px] text-[var(--bt-shell-mute,#8f9994)] opacity-75 truncate">
              {item.kindLabel} · {item.author}
            </p>
          </div>
        </button>

        <button
          type="button"
          aria-pressed={connected}
          aria-label={
            liveProvider
              ? `Configure live ${item.name} connector`
              : connected
                ? `Disconnect ${item.name}`
                : `Connect ${item.name} to BANTAI`
          }
          title={
            liveProvider
              ? isLiveConnected
                ? `Live API connected (${liveStatus?.accountLabel || 'verified'}) — click to manage`
                : `Connect encrypted ${item.name} API key or webhook`
              : connected
                ? `Connected — click to disconnect ${item.name}`
                : `Connect ${item.name} to BANTAI`
          }
          onClick={() => {
            if (liveProvider) {
              openPluginDetailsModal(item);
              return;
            }
            handleQuickConnectPlugin(item).catch(() => {});
          }}
          className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-all ${
            connected
              ? 'opacity-100 border-[rgb(var(--bt-shell-accent-rgb)/0.45)] bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)] hover:bg-[rgb(var(--bt-shell-accent-rgb)/0.25)]'
              : 'opacity-80 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:border-black/25 dark:hover:border-white/30'
          }`}
        >
          {connected ? <Check size={13} /> : <Plus size={14} />}
        </button>
      </div>
    );
  };

  const renderSkillDojoSection = (showQuickActions: boolean) => (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Your Skill Dojo</h2>
        {showQuickActions ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCreateSkillModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] hover:border-black/25 dark:hover:border-white/25 text-xs font-medium text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
            >
              <Plus size={12} />
              <span>New skill</span>
            </button>
            <button
              type="button"
              onClick={openImportSkillModal}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] hover:border-black/25 dark:hover:border-white/25 text-xs font-medium text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
            >
              <Link2 size={12} />
              <span>Import URL</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setDirectoryFilter('skills');
              setAppsTab('skills');
            }}
            className="inline-flex items-center gap-1 text-xs text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
          >
            <span>Manage skills</span>
            <ArrowRight size={12} />
          </button>
        )}
      </div>

      {filteredSkills.length === 0 ? (
        <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] py-4">No matching active skills found.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5">
          {filteredSkills.map(skill => {
            const hostLabel = getSourceHostLabel(skill.sourceUrl);
            return (
              <div
                key={skill.key}
                role="button"
                tabIndex={0}
                aria-pressed={skill.enabled}
                onClick={() => {
                  toggleResolvedSkill(skill).catch(() => {});
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleResolvedSkill(skill).catch(() => {});
                  }
                }}
                className={`group cursor-pointer flex items-start gap-3.5 p-2.5 rounded-xl text-left transition-colors ${
                  skill.enabled
                    ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.08)] hover:bg-[rgb(var(--bt-shell-accent-rgb)/0.12)]'
                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    skill.enabled
                      ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.2)] text-[var(--bt-shell-green,#a6e275)]'
                      : 'bg-black/[0.06] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]'
                  }`}
                >
                  <Terminal size={16} />
                </span>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13.5px] font-semibold text-[var(--bt-shell-text,#f2f4f2)] truncate">
                        {skill.name}
                      </span>
                      {skill.enabled && (
                        <Check size={13} className="text-[var(--bt-shell-green,#a6e275)] shrink-0" />
                      )}
                      {skill.isOverridden && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-mute,#8f9994)]">
                          Edited
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${skill.name}`}
                        title="Edit skill"
                        onClick={e => {
                          e.stopPropagation();
                          openEditSkillModal(skill);
                        }}
                        className="w-7 h-7 rounded-lg opacity-60 group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] inline-flex items-center justify-center transition-all"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] line-clamp-1">{skill.desc}</p>
                  <p className="text-[11px] text-[var(--bt-shell-mute,#8f9994)] opacity-75 truncate">
                    {hostLabel
                      ? `Imported skill · ${hostLabel}`
                      : skill.isBuiltin
                      ? 'Skill · Built-in prompt rule'
                      : 'Skill · Custom instruction'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const openCreateSkillModal = () => {
    setSkillFormError(null);
    setDraftSkill({ name: '', desc: '', instruction: '', enabled: true });
    setSkillModalMode('create');
  };

  const openImportSkillModal = () => {
    setSkillFormError(null);
    setImportUrlInput('');
    setDraftSkill({ name: '', desc: '', instruction: '', enabled: true });
    setSkillModalMode('import');
  };

  const openEditSkillModal = (skill: ResolvedDojoSkill) => {
    setSkillFormError(null);
    setDraftSkill({
      id: skill.id,
      builtinKey: skill.builtinKey,
      isBuiltin: skill.isBuiltin,
      isOverridden: skill.isOverridden,
      name: skill.name,
      desc: skill.desc,
      instruction: skill.instruction,
      enabled: skill.enabled,
      sourceUrl: skill.sourceUrl
    });
    setSkillModalMode('edit');
  };

  const handleFetchImportUrl = async () => {
    const url = importUrlInput.trim();
    if (!url) {
      setSkillFormError('Paste a GitHub or https:// skill URL first.');
      return;
    }
    setSkillFormError(null);
    setImportingUrl(true);
    try {
      const parsed = await api.importSkillFromUrl(url);
      setDraftSkill({
        name: parsed.name,
        desc: parsed.desc,
        instruction: parsed.instruction,
        sourceUrl: parsed.sourceUrl,
        enabled: true
      });
      showToast({ title: `Fetched "${parsed.name}" — review and click Save skill`, variant: 'info', durationMs: 2600 });
    } catch (err) {
      setSkillFormError((err as Error).message || 'Could not import skill from URL.');
    } finally {
      setImportingUrl(false);
    }
  };

  const handleSaveSkillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftSkill.name.trim();
    const cleanDesc = draftSkill.desc.trim() || (draftSkill.sourceUrl ? `Imported from ${getSourceHostLabel(draftSkill.sourceUrl)}` : 'Your custom skill');
    const cleanInst = draftSkill.instruction.trim();
    if (!cleanName || !cleanInst) {
      setSkillFormError('Add a skill name and instructions.');
      return;
    }
    const duplicate = resolvedSkills.some(
      s =>
        s.name.toLowerCase() === cleanName.toLowerCase() &&
        !(draftSkill.id && s.id === draftSkill.id) &&
        !(draftSkill.builtinKey && s.builtinKey === draftSkill.builtinKey)
    );
    if (duplicate) {
      setSkillFormError('That skill name is already used.');
      return;
    }

    setSavingSkill(true);
    setSkillFormError(null);
    try {
      await saveResolvedSkill({
        ...(draftSkill.id ? { id: draftSkill.id } : {}),
        ...(draftSkill.builtinKey ? { builtinKey: draftSkill.builtinKey } : {}),
        name: cleanName,
        desc: cleanDesc.slice(0, 120),
        instruction: cleanInst.slice(0, 1500),
        enabled: draftSkill.enabled,
        ...(draftSkill.sourceUrl ? { sourceUrl: draftSkill.sourceUrl } : {})
      });
      setSkillModalMode(null);
      showToast({
        title: skillModalMode === 'edit' ? `Skill "${cleanName}" updated` : `Skill "${cleanName}" saved & enabled`,
        variant: 'success',
        durationMs: 2400
      });
    } catch (err) {
      setSkillFormError((err as Error).message || 'Could not save skill.');
    } finally {
      setSavingSkill(false);
    }
  };

  const handleDeleteOrResetSkill = async () => {
    if (!draftSkill.id) return;
    setSavingSkill(true);
    try {
      await deleteOrResetSkill(draftSkill.id);
      setSkillModalMode(null);
      showToast({
        title: draftSkill.isBuiltin ? 'Skill restored to default' : 'Skill deleted',
        variant: 'info',
        durationMs: 2200
      });
    } catch (err) {
      setSkillFormError((err as Error).message || 'Could not remove skill.');
    } finally {
      setSavingSkill(false);
    }
  };

  const activeSlide = SPOTLIGHT_SLIDES[spotlightIdx % SPOTLIGHT_SLIDES.length];
  const isDiscoverView = appsTab === 'tools';

  return (
    <div className="flex flex-1 h-full min-h-0 min-w-0 overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden text-[var(--bt-shell-text,#f2f4f2)]">
        <div className="min-h-[42px] px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[var(--bt-shell-line,#ffffff14)] bg-transparent shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('bantai:toggle-sidebar'))}
              aria-label="Toggle navigation sidebar"
              title="Toggle sidebar"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--bt-shell-mute,#96928a)] hover:text-[var(--bt-shell-text,#e2dfd7)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <PanelLeft size={15} />
            </button>
            <span className="text-[14px] font-medium text-[var(--bt-shell-text,#e2dfd7)] truncate">Explore</span>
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
              <RotateCcw size={11} />
              <span>Demo · Reset</span>
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-[980px] mx-auto space-y-8 animate-panel-swap">
            {/* Explore Editorial Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-baseline gap-6">
                <h1 className="font-display text-2xl font-bold tracking-tight">Explore</h1>

                <div role="tablist" aria-label="Explore sections" className="flex items-center gap-5 text-sm">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isDiscoverView}
                    onClick={() => {
                      setAppsTab('tools');
                      setAddonQuery('');
                      setOnlyActive(false);
                    }}
                    className={`pb-1.5 border-b-2 font-medium transition-colors ${
                      isDiscoverView
                        ? 'border-[var(--bt-shell-text,#f2f4f2)] text-[var(--bt-shell-text,#f2f4f2)]'
                        : 'border-transparent text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    Discover
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isDiscoverView}
                    onClick={() => {
                      setAppsTab('plugins');
                      setDirectoryFilter('all');
                      setAddonQuery('');
                    }}
                    className={`pb-1.5 border-b-2 font-medium transition-colors ${
                      !isDiscoverView
                        ? 'border-[var(--bt-shell-text,#f2f4f2)] text-[var(--bt-shell-text,#f2f4f2)]'
                        : 'border-transparent text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    Plugins
                  </button>
                </div>
              </div>

              {isDiscoverView ? (
                <button
                  type="button"
                  onClick={() => setActiveView('personas')}
                  className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#141414] text-white dark:bg-[#f2f4f2] dark:text-[#0b0c0f] hover:opacity-90 text-xs font-semibold transition-opacity"
                >
                  Create profile
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOnlyActive(v => !v)}
                    aria-pressed={onlyActive}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition-colors ${
                      onlyActive
                        ? 'text-[var(--bt-shell-green,#a6e275)]'
                        : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                    }`}
                  >
                    <span>{onlyActive ? 'Showing your add-ons' : 'Your plugins'}</span>
                    <ArrowRight size={13} />
                  </button>

                  <div ref={addMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setAddMenuOpen(v => !v)}
                      aria-haspopup="menu"
                      aria-expanded={addMenuOpen}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#141414] text-white dark:bg-[#f2f4f2] dark:text-[#0b0c0f] hover:opacity-90 text-xs font-semibold inline-flex items-center gap-1.5 transition-opacity"
                    >
                      <span>Add</span>
                      <ChevronDown size={13} />
                    </button>

                    {addMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Add skill options"
                        className="animate-panel-swap absolute right-0 top-full mt-1.5 w-52 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)] shadow-[0_20px_50px_rgba(0,0,0,0.45)] p-1.5 z-40 text-xs text-[var(--bt-shell-text,#f2f4f2)] space-y-0.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAddMenuOpen(false);
                            openCreateSkillModal();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left"
                        >
                          <Plus size={14} className="text-[var(--bt-shell-green,#a6e275)]" />
                          <span>Create custom skill</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAddMenuOpen(false);
                            openImportSkillModal();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left"
                        >
                          <Link2 size={14} className="text-[#a78bfa]" />
                          <span>Import from URL / GitHub</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {isDiscoverView ? (
              <div className="bittu-card-enter-prev space-y-8">
                {/* Lightweight Theme-Matched Spotlight Card with Right-Masked Studio Art */}
                <div
                  {...tiltHandlers(1.3)}
                  className="bittu-3d-card group relative rounded-2xl overflow-hidden border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-text,#f2f4f2)]"
                >
                  <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden">
                    <div className="bittu-art-mask absolute inset-y-0 right-0 w-[82%] sm:w-[68%]">
                      {SPOTLIGHT_SLIDES.map((slide, idx) => {
                        const active = idx === spotlightIdx;
                        return (
                          <img
                            key={slide.image}
                            src={slide.image}
                            alt=""
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            className={`absolute inset-0 w-full h-full object-cover object-right transition-all duration-500 ease-out ${
                              active ? 'opacity-50 dark:opacity-75 scale-100' : 'opacity-0 scale-[1.04]'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <div className="bittu-3d-sheen absolute inset-0" />
                  </div>

                  {/* Directional cross-glide stage transition */}
                  <div
                    key={spotlightIdx}
                    className={`${slideDir >= 0 ? 'bittu-card-enter-next' : 'bittu-card-enter-prev'} relative z-10 grid grid-cols-1 md:grid-cols-12 min-h-[216px]`}
                  >
                    <div className="md:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center rounded-md border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/80 backdrop-blur-sm px-2 py-0.5 font-mono text-[10px] tracking-wider uppercase text-[var(--bt-shell-mute,#8f9994)]">
                            {activeSlide.accentLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center gap-1 mr-1">
                              {SPOTLIGHT_SLIDES.map((s, sIdx) => (
                                <button
                                  key={s.title}
                                  type="button"
                                  aria-label={`Show ${s.title}`}
                                  onClick={() => selectSpotlight(sIdx)}
                                  className={`h-1.5 rounded-full transition-all duration-200 ${
                                    sIdx === spotlightIdx
                                      ? 'w-4 bg-[var(--bt-shell-text,#f2f4f2)]'
                                      : 'w-1.5 bg-[var(--bt-shell-mute,#8f9994)]/35 hover:bg-[var(--bt-shell-mute,#8f9994)]'
                                  }`}
                                />
                              ))}
                            </div>
                            <button
                              type="button"
                              aria-label="Previous featured workflow"
                              onClick={() => selectSpotlight(spotlightIdx - 1, -1)}
                              className="w-7 h-7 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/80 hover:bg-black/10 dark:hover:bg-white/15 inline-flex items-center justify-center transition-colors"
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label="Next featured workflow"
                              onClick={() => selectSpotlight(spotlightIdx + 1, 1)}
                              className="w-7 h-7 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/80 hover:bg-black/10 dark:hover:bg-white/15 inline-flex items-center justify-center transition-colors"
                            >
                              <ChevronRight size={14} />
                            </button>
                          </div>
                        </div>
                        <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                          {activeSlide.title}
                        </h2>
                        <p className="text-xs leading-relaxed text-[var(--bt-shell-mute,#8f9994)] max-w-md">
                          {activeSlide.desc}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => launchPrompt(activeSlide.prompt, activeSlide.codeMode)}
                            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#141414] text-white dark:bg-[#f2f4f2] dark:text-[#0b0c0f] hover:opacity-90 text-xs font-bold transition-opacity"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              activeSlide.secondaryAction === 'skill'
                                ? openCreateSkillModal()
                                : setActiveView('personas')
                            }
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/80 hover:bg-black/5 dark:hover:bg-white/10 text-[var(--bt-shell-text,#f2f4f2)] text-xs font-semibold transition-colors"
                          >
                            {activeSlide.secondaryLabel}
                          </button>
                        </div>
                        <span className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                          {activeSlide.creator}
                        </span>
                      </div>
                    </div>

                    <div className="md:col-span-6 p-5 sm:p-6 flex flex-col justify-center gap-2">
                      {activeSlide.previewLines.map((line, idx) => (
                        <div
                          key={line}
                          style={{ animationDelay: `${idx * 45}ms` }}
                          className={`bittu-trace-cascade rounded-xl border px-3.5 py-2 text-xs font-mono backdrop-blur-md flex items-center gap-2 ${
                            idx === 0
                              ? 'border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/90 text-[var(--bt-shell-text,#f2f4f2)] font-semibold'
                              : 'border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)]/68 text-[var(--bt-shell-mute,#8f9994)]'
                          }`}
                        >
                          {idx === 0 && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-[var(--bt-shell-green,#a6e275)] shrink-0"
                            />
                          )}
                          <span className="truncate">{line}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Meet the models — crisp theme-matched 2-column cards */}
                <section className="space-y-3.5">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">Meet the models</h2>
                    <p className="text-xs text-[var(--bt-shell-mute,#8f9994)]">
                      Run BANTAI weights locally on your hardware with zero cloud dependency.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[...APP_MODELS].reverse().map((model, idx) => (
                      <button
                        key={model.id}
                        type="button"
                        {...tiltHandlers(1.6)}
                        onClick={() =>
                          launchPrompt(
                            model.id === 'pro'
                              ? 'Help me architect and debug cleanly: '
                              : 'Give me a fast concise answer on: ',
                            model.id === 'pro',
                            model.id
                          )
                        }
                        className="bittu-3d-card group relative overflow-hidden rounded-2xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-text,#f2f4f2)] hover:border-black/25 dark:hover:border-white/25 p-5 min-h-[144px] text-left flex flex-col justify-between gap-3.5"
                      >
                        <DiscoverBgLayer src={MODEL_BG_IMAGES[model.id]} wide />
                        <div className="relative z-10 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${
                                idx === 0
                                  ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]'
                                  : 'bg-[#8b6cf0]/15 text-[#6d4cd9] dark:text-[#a78bfa]'
                              }`}
                            >
                              {idx === 0 ? <Cpu size={17} /> : <Zap size={17} />}
                            </span>
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-sm text-[var(--bt-shell-text,#f2f4f2)]">
                                  {model.name} ({model.parameters})
                                </p>
                                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-[var(--bt-shell-soft)] text-[var(--bt-shell-mute,#8f9994)]">
                                  {idx === 0 ? 'Deep Reasoning' : 'Low Latency'}
                                </span>
                              </div>
                              <p className="text-xs leading-relaxed text-[var(--bt-shell-mute,#8f9994)]">
                                {model.description}
                              </p>
                            </div>
                          </div>
                          <ArrowRight
                            size={15}
                            className="text-[var(--bt-shell-mute,#8f9994)] group-hover:translate-x-0.5 group-hover:text-[var(--bt-shell-text,#f2f4f2)] transition-all shrink-0 mt-1"
                          />
                        </div>

                        <div className="relative z-10 flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--bt-shell-line,#ffffff14)] font-mono text-[11px] text-[var(--bt-shell-mute,#8f9994)]">
                          <span className="rounded-md bg-[var(--bt-shell-soft)] px-2 py-0.5 text-[var(--bt-shell-text,#f2f4f2)] font-semibold">
                            {model.ramRequirement} RAM
                          </span>
                          <span>{model.hardware}</span>
                          <span className="ml-auto opacity-80">~{model.charsPerSec} chars/s</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Daily workflows — lightweight theme-matched grid */}
                <section className="space-y-3.5">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">For your daily workflow</h2>
                    <p className="text-xs text-[var(--bt-shell-mute,#8f9994)]">
                      Start a focused task in one tap.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {TOOLBOX_ITEMS.map(tool => {
                      const Icon = tool.icon;
                      const tint = getVariantTint(tool.variant);
                      return (
                        <button
                          key={tool.title}
                          type="button"
                          {...tiltHandlers(1.8)}
                          onClick={() => launchPrompt(tool.prompt, tool.codeMode)}
                          className="bittu-3d-card group relative overflow-hidden rounded-2xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-text,#f2f4f2)] hover:border-black/25 dark:hover:border-white/25 p-4 min-h-[126px] text-left flex flex-col justify-between gap-3"
                        >
                          <DiscoverBgLayer src={TOOL_BG_IMAGES[tool.title]} />
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <span
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: tint.bg, color: tint.fg }}
                            >
                              <Icon size={18} />
                            </span>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--bt-shell-mute,#8f9994)]">
                              {tool.codeMode ? 'Code' : 'Assistant'}
                            </span>
                          </div>

                          <div className="relative z-10 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[var(--bt-shell-text,#f2f4f2)]">{tool.title}</p>
                              <p className="text-xs text-[var(--bt-shell-mute,#8f9994)] mt-0.5 truncate">{tool.subtitle}</p>
                            </div>
                            <ArrowRight
                              size={14}
                              className="text-[var(--bt-shell-mute,#8f9994)] group-hover:translate-x-0.5 group-hover:text-[var(--bt-shell-text,#f2f4f2)] transition-all shrink-0 mb-0.5"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : (
            <div className="bittu-card-enter-next space-y-6">
              {/* Search & Sub-filter bar matching Claude Plugins */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px]">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--bt-shell-mute,#8f9994)]" />
                  <input
                    type="text"
                    value={addonQuery}
                    onChange={e => setAddonQuery(e.target.value)}
                    placeholder={directoryFilter === 'skills' ? 'Find a skill...' : 'Search plugins, workflows & skills'}
                    aria-label={directoryFilter === 'skills' ? 'Find a skill' : 'Search plugins and skills'}
                    className="w-full min-h-[38px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] pl-9 pr-3 py-1.5 text-xs text-[var(--bt-shell-text,#f2f4f2)] placeholder-[var(--bt-shell-mute,#8f9994)] focus:outline-none focus:border-white/25"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Filter directory items"
                  className="inline-flex rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] p-0.5 text-xs"
                >
                  {([
                    ['all', 'All'],
                    ['connectors', 'Connectors'],
                    ['skills', 'Skills']
                  ] as const).map(([key, label]) => {
                    const active = directoryFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setDirectoryFilter(key);
                          setExpandedSection(null);
                          if (key === 'skills') {
                            setSelectedCategory(null);
                            setAppsTab('skills');
                          } else {
                            setAppsTab('plugins');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                          active
                            ? 'bg-black/[0.08] dark:bg-white/[0.12] text-[var(--bt-shell-text,#f2f4f2)] font-semibold'
                            : 'text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedCategory && directoryFilter !== 'skills' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--bt-shell-mute,#8f9994)]">Category:</span>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bt-shell-green,#a6e275)]/50 bg-[var(--bt-shell-green,#a6e275)]/15 px-2.5 py-1 font-medium text-[var(--bt-shell-green,#a6e275)]"
                  >
                    <span>{selectedCategory}</span>
                    <X size={12} />
                  </button>
                </div>
              )}

              {directoryFilter === 'skills' ? (
                <>
                  {renderSkillDojoSection(true)}

                  {filteredPlugins.length > 0 && (
                    <section className="space-y-3 pt-2 border-t border-[var(--bt-shell-line,#ffffff14)]">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Skill Packs</h2>
                        <span className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                          {filteredPlugins.length} pack{filteredPlugins.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                        {filteredPlugins.map(renderDirectoryItem)}
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <>
                  {DIRECTORY_SECTIONS.filter(sec => !expandedSection || expandedSection === sec.id).map(sec => {
                    const items = filteredPlugins.filter(p => p.section === sec.id);
                    if (items.length === 0) return null;
                    const isExpanded = expandedSection === sec.id;
                    return (
                      <section key={sec.id} className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">{sec.title}</h2>
                          <button
                            type="button"
                            onClick={() => setExpandedSection(isExpanded ? null : sec.id)}
                            className="inline-flex items-center gap-1 text-xs text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] transition-colors"
                          >
                            <span>{isExpanded ? 'Show all sections' : 'Show all'}</span>
                            <ArrowRight size={12} />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                          {items.map(renderDirectoryItem)}
                        </div>
                      </section>
                    );
                  })}

                  {directoryFilter === 'all' && !expandedSection && renderSkillDojoSection(false)}

                  {/* Categories Pill Grid matching bottom of Claude Plugins */}
                  <section className="space-y-3 pt-2 border-t border-[var(--bt-shell-line,#ffffff14)]">
                    <h2 className="text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Categories</h2>
                <div className="flex flex-wrap gap-2">
                  {DIRECTORY_CATEGORIES.map(cat => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setExpandedSection(null);
                          setSelectedCategory(active ? null : cat);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--bt-shell-green,#a6e275)] bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[var(--bt-shell-green,#a6e275)]'
                            : 'border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#0c0d10)] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:border-white/25'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Add / Edit / Import Skill Modal */}
      {skillModalMode && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setSkillModalMode(null);
          }}
        >
          <form
            onSubmit={handleSaveSkillSubmit}
            className="w-full max-w-lg rounded-2xl bg-[var(--bt-shell-panel,#0c0e0f)] border border-[var(--bt-shell-line,#ffffff1f)] p-5 space-y-3.5 text-[var(--bt-shell-text,#f2f4f2)] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                {skillModalMode === 'import' ? (
                  <Link2 size={16} className="text-[var(--bt-shell-green,#a6e275)]" />
                ) : (
                  <Sparkles size={16} className="text-[var(--bt-shell-green,#a6e275)]" />
                )}
                <span>
                  {skillModalMode === 'edit'
                    ? 'Edit skill'
                    : skillModalMode === 'import'
                    ? 'Import skill from GitHub or URL'
                    : 'Add a skill'}
                </span>
              </h2>
              <button type="button" onClick={() => setSkillModalMode(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {skillModalMode === 'import' && (
              <div className="space-y-1.5 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.03] p-3">
                <label htmlFor="skill-import-url" className="block text-[11px] font-medium text-[var(--bt-shell-mute,#8f9994)]">
                  Paste GitHub file/repo URL, Gist, or raw HTTPS Markdown/Text/JSON skill link
                </label>
                <div className="flex gap-2">
                  <input
                    id="skill-import-url"
                    type="url"
                    value={importUrlInput}
                    onChange={e => setImportUrlInput(e.target.value)}
                    placeholder="https://github.com/owner/repo/blob/main/SKILL.md"
                    className="flex-1 min-h-[38px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={importingUrl}
                    onClick={handleFetchImportUrl}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                  >
                    {importingUrl && <Loader2 size={13} className="animate-spin" />}
                    <span>{importingUrl ? 'Fetching...' : 'Fetch'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="skill-draft-name" className="block text-[11px] font-medium text-[var(--bt-shell-mute,#8f9994)]">
                  Skill name
                </label>
                <input
                  id="skill-draft-name"
                  type="text"
                  maxLength={40}
                  value={draftSkill.name}
                  onChange={e => setDraftSkill(d => ({ ...d, name: e.target.value }))}
                  placeholder="e.g. Clean Code Audit"
                  className="w-full min-h-[40px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="skill-draft-desc" className="block text-[11px] font-medium text-[var(--bt-shell-mute,#8f9994)]">
                  Short summary
                </label>
                <input
                  id="skill-draft-desc"
                  type="text"
                  maxLength={120}
                  value={draftSkill.desc}
                  onChange={e => setDraftSkill(d => ({ ...d, desc: e.target.value }))}
                  placeholder="Brief 1-line summary"
                  className="w-full min-h-[40px] rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="skill-draft-instruction" className="block text-[11px] font-medium text-[var(--bt-shell-mute,#8f9994)]">
                Instructions (up to 1500 chars)
              </label>
              <textarea
                id="skill-draft-instruction"
                rows={5}
                maxLength={1500}
                value={draftSkill.instruction}
                onChange={e => setDraftSkill(d => ({ ...d, instruction: e.target.value }))}
                placeholder="What should Bantai do whenever this skill is enabled?"
                className="w-full rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] p-3 text-xs font-mono"
              />
            </div>

            {draftSkill.sourceUrl && (
              <p className="text-[11px] font-mono text-[#a78bfa] truncate">
                Source: {draftSkill.sourceUrl}
              </p>
            )}

            {skillFormError && <p className="text-xs text-[#ef4444]">{skillFormError}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                {skillModalMode === 'edit' && draftSkill.id && (draftSkill.isOverridden || !draftSkill.isBuiltin) && (
                  <button
                    type="button"
                    disabled={savingSkill}
                    onClick={handleDeleteOrResetSkill}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[#ef4444]/40 text-[#ef4444] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ef4444]/10"
                  >
                    {draftSkill.isBuiltin ? <RotateCcw size={13} /> : <Trash2 size={13} />}
                    <span>{draftSkill.isBuiltin ? 'Reset to default' : 'Delete skill'}</span>
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSkillModalMode(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSkill}
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold disabled:opacity-60"
                >
                  {savingSkill ? 'Saving...' : 'Save skill'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Plugin Prompt Launcher Modal */}
      {activePluginModal && (() => {
        const liveProvider = LIVE_CONNECTOR_PROVIDERS[activePluginModal.name];
        const liveStatus = liveProvider ? connectorStatuses[liveProvider] : undefined;
        const isLiveConnected = Boolean(liveProvider && liveStatus?.connected);

        const handleLiveConnect = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!liveProvider) return;
          setConnectorBusy(true);
          setConnectorActionError(null);
          setConnectorActionResult(null);
          try {
            const status = await api.connectConnector(liveProvider, connectorTokenDraft.trim());
            setConnectorStatuses(prev => ({ ...prev, [liveProvider]: status }));
            if (!savedPlugins.includes(activePluginModal.name)) {
              toggleSavedPlugin(activePluginModal.name);
            }
            setConnectorTokenDraft('');
            showToast({
              title: `${activePluginModal.name} verified & encrypted`,
              description: status.accountLabel ? `Connected as ${status.accountLabel}` : undefined,
              variant: 'success',
              durationMs: 2400
            });
          } catch (err: any) {
            setConnectorActionError(err?.message || `Failed to verify ${activePluginModal.name} credentials.`);
          } finally {
            setConnectorBusy(false);
          }
        };

        const handleLiveDisconnect = async () => {
          if (!liveProvider) return;
          setConnectorBusy(true);
          setConnectorActionError(null);
          setConnectorActionResult(null);
          try {
            await api.disconnectConnector(liveProvider);
            setConnectorStatuses(prev => ({
              ...prev,
              [liveProvider]: { provider: liveProvider, connected: false }
            }));
            if (savedPlugins.includes(activePluginModal.name)) {
              toggleSavedPlugin(activePluginModal.name);
            }
            showToast({ title: `${activePluginModal.name} disconnected`, variant: 'info', durationMs: 2000 });
          } catch (err: any) {
            setConnectorActionError(err?.message || 'Failed to disconnect.');
          } finally {
            setConnectorBusy(false);
          }
        };

        const runLiveAction = async (
          action: string,
          params: Record<string, unknown>,
          approved: boolean
        ) => {
          if (!liveProvider) return;
          setConnectorBusy(true);
          setConnectorActionError(null);
          setConnectorActionResult(null);
          try {
            const data = await api.runConnectorAction(liveProvider, action, params, approved);
            setConnectorActionResult(JSON.stringify(data, null, 2));
            showToast({ title: `${activePluginModal.name} action completed`, variant: 'success', durationMs: 2200 });
          } catch (err: any) {
            setConnectorActionError(err?.message || `Failed to run ${action}.`);
          } finally {
            setConnectorBusy(false);
          }
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePluginModal.name}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
            onMouseDown={e => {
              if (e.target === e.currentTarget) setActivePluginModal(null);
            }}
          >
            <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl bg-[var(--bt-shell-panel,#050507)] border border-[var(--bt-shell-line,#ffffff1f)] p-5 space-y-3.5 text-[var(--bt-shell-text,#f2f4f2)] shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PluginLogoBadge item={activePluginModal} />
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold truncate">{activePluginModal.name}</h2>
                    <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                      {activePluginModal.kindLabel} · {activePluginModal.author}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setActivePluginModal(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-[var(--bt-shell-mute,#8f9994)]">
                {activePluginModal.desc}.{' '}
                {liveProvider
                  ? 'Supports encrypted live API actions stored per UID with explicit approval before external writes.'
                  : 'Prompt & Skill workflow template (no external OAuth client required).'}
              </p>

              {liveProvider && (
                <div className="rounded-xl border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.03] dark:bg-white/[0.03] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck
                        size={14}
                        className={
                          isLiveConnected
                            ? 'text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)] shrink-0'
                            : 'text-[var(--bt-shell-mute,#8f9994)] shrink-0'
                        }
                      />
                      <span className="text-xs font-semibold truncate">
                        {isLiveConnected
                          ? `Connected: ${liveStatus?.accountLabel || activePluginModal.name}`
                          : `Connect ${activePluginModal.name} API`}
                      </span>
                    </div>
                    {isLiveConnected && liveStatus?.maskedSecret && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[var(--bt-shell-mute,#8f9994)]">
                        {liveStatus.maskedSecret}
                      </span>
                    )}
                  </div>

                  {!isLiveConnected ? (
                    <form onSubmit={handleLiveConnect} className="space-y-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                          {liveProvider === 'github'
                            ? 'GitHub Personal Access Token (ghp_... / github_pat_...)'
                            : liveProvider === 'notion'
                              ? 'Notion Internal Integration Secret (ntn_... / secret_...)'
                              : 'Slack Incoming Webhook URL (https://hooks.slack.com/services/...) or Bot Token (xoxb-...)'}
                        </span>
                        <input
                          type="password"
                          value={connectorTokenDraft}
                          onChange={e => setConnectorTokenDraft(e.target.value)}
                          placeholder={
                            liveProvider === 'github'
                              ? 'ghp_xxxxxxxxxxxxxxxxxxxx'
                              : liveProvider === 'notion'
                                ? 'ntn_xxxxxxxxxxxxxxxxxxxx'
                                : 'https://hooks.slack.com/services/T000/B000/XXXX'
                          }
                          className="w-full h-9 px-3 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs font-mono outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={connectorBusy || !connectorTokenDraft.trim()}
                        className="w-full min-h-[36px] rounded-lg bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
                      >
                        {connectorBusy && <Loader2 size={13} className="animate-spin" />}
                        Verify &amp; Save Encrypted
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      {liveProvider === 'github' && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={connectorBusy}
                              onClick={() => {
                                void runLiveAction('list_repos', {}, false);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[var(--bt-shell-line,#ffffff1f)] hover:border-[var(--bt-shell-green,#a6e275)] text-[11px] font-semibold"
                            >
                              List my repos (Read)
                            </button>
                          </div>
                          <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-2">
                            <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                              Create GitHub Issue (Requires explicit confirmation)
                            </p>
                            <input
                              type="text"
                              value={ghRepoSlug}
                              onChange={e => setGhRepoSlug(e.target.value)}
                              placeholder="owner/repo (e.g. ivengexnce/bantai)"
                              className="w-full h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs font-mono outline-none"
                            />
                            <input
                              type="text"
                              value={ghIssueTitle}
                              onChange={e => setGhIssueTitle(e.target.value)}
                              placeholder="Issue title"
                              className="w-full h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <textarea
                              rows={2}
                              value={ghIssueBody}
                              onChange={e => setGhIssueBody(e.target.value)}
                              placeholder="Optional description"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <button
                              type="button"
                              disabled={connectorBusy || !ghRepoSlug.includes('/') || !ghIssueTitle.trim()}
                              onClick={() => {
                                const [owner, repo] = ghRepoSlug.trim().split('/');
                                void runLiveAction(
                                  'create_issue',
                                  { owner, repo, title: ghIssueTitle.trim(), body: ghIssueBody.trim() },
                                  true
                                );
                              }}
                              className="w-full min-h-[34px] rounded-lg bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold disabled:opacity-45"
                            >
                              Confirm &amp; Create Issue
                            </button>
                          </div>
                        </div>
                      )}

                      {liveProvider === 'notion' && (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={notionQuery}
                              onChange={e => setNotionQuery(e.target.value)}
                              placeholder="Search Notion pages (optional query)"
                              className="flex-1 h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <button
                              type="button"
                              disabled={connectorBusy}
                              onClick={() => {
                                void runLiveAction('search', { query: notionQuery.trim() }, false);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[var(--bt-shell-line,#ffffff1f)] hover:border-[var(--bt-shell-green,#a6e275)] text-[11px] font-semibold"
                            >
                              Search
                            </button>
                          </div>
                          <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-2">
                            <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                              Create Notion Page (Requires explicit confirmation)
                            </p>
                            <input
                              type="text"
                              value={notionParentId}
                              onChange={e => setNotionParentId(e.target.value)}
                              placeholder="Parent Notion Page ID (32-char UUID)"
                              className="w-full h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs font-mono outline-none"
                            />
                            <input
                              type="text"
                              value={notionTitle}
                              onChange={e => setNotionTitle(e.target.value)}
                              placeholder="Page title"
                              className="w-full h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <textarea
                              rows={2}
                              value={notionContent}
                              onChange={e => setNotionContent(e.target.value)}
                              placeholder="Optional paragraph text"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <button
                              type="button"
                              disabled={connectorBusy || !notionParentId.trim() || !notionTitle.trim()}
                              onClick={() => {
                                void runLiveAction(
                                  'create_page',
                                  {
                                    parentId: notionParentId.trim(),
                                    title: notionTitle.trim(),
                                    content: notionContent.trim()
                                  },
                                  true
                                );
                              }}
                              className="w-full min-h-[34px] rounded-lg bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold disabled:opacity-45"
                            >
                              Confirm &amp; Create Notion Page
                            </button>
                          </div>
                        </div>
                      )}

                      {liveProvider === 'slack' && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={connectorBusy}
                              onClick={() => {
                                void runLiveAction('list_channels', {}, false);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[var(--bt-shell-line,#ffffff1f)] hover:border-[var(--bt-shell-green,#a6e275)] text-[11px] font-semibold"
                            >
                              List public channels (Bot token)
                            </button>
                          </div>
                          <div className="pt-2 border-t border-[var(--bt-shell-line,#ffffff14)] space-y-2">
                            <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                              Post Slack Message (Requires explicit confirmation)
                            </p>
                            <input
                              type="text"
                              value={slackChannel}
                              onChange={e => setSlackChannel(e.target.value)}
                              placeholder="Channel ID or #name (optional for Incoming Webhook)"
                              className="w-full h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs font-mono outline-none"
                            />
                            <textarea
                              rows={2}
                              value={slackText}
                              onChange={e => setSlackText(e.target.value)}
                              placeholder="Message to send to Slack..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-black/[0.04] dark:bg-black/40 border border-[var(--bt-shell-line,#ffffff1f)] text-xs outline-none"
                            />
                            <button
                              type="button"
                              disabled={connectorBusy || !slackText.trim()}
                              onClick={() => {
                                void runLiveAction(
                                  'post_message',
                                  {
                                    ...(slackChannel.trim() ? { channel: slackChannel.trim() } : {}),
                                    text: slackText.trim()
                                  },
                                  true
                                );
                              }}
                              className="w-full min-h-[34px] rounded-lg bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold disabled:opacity-45"
                            >
                              Confirm &amp; Send Slack Message
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          disabled={connectorBusy}
                          onClick={() => {
                            void handleLiveDisconnect();
                          }}
                          className="text-[11px] font-mono text-red-500 hover:underline"
                        >
                          Remove encrypted credential
                        </button>
                      </div>
                    </div>
                  )}

                  {connectorActionError && (
                    <p role="alert" className="text-xs text-red-500 font-medium">
                      {connectorActionError}
                    </p>
                  )}

                  {connectorActionResult && (
                    <pre className="p-2.5 rounded-lg bg-black/80 text-white/90 text-[11px] font-mono overflow-x-auto max-h-40">
                      {connectorActionResult}
                    </pre>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                {activePluginModal.prompts.map(([label, prompt]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setActivePluginModal(null);
                      launchPrompt(
                        prompt,
                        activePluginModal.categories.includes('Code') ||
                          activePluginModal.categories.includes('Engineering')
                      );
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] hover:border-[var(--bt-shell-green,#a6e275)] text-xs font-semibold transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--bt-shell-line,#ffffff14)]">
                <div className="flex flex-wrap gap-2">
                  {!liveProvider && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activePluginModal;
                        setActivePluginModal(null);
                        handleQuickConnectPlugin(target).catch(() => {});
                      }}
                      className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                        savedPlugins.includes(activePluginModal.name)
                          ? 'border-[rgb(var(--bt-shell-accent-rgb)/0.5)] bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]'
                          : 'border-[var(--bt-shell-line,#ffffff14)] hover:border-[var(--bt-shell-green,#a6e275)]'
                      }`}
                    >
                      {savedPlugins.includes(activePluginModal.name) ? 'Disconnect' : 'Save workflow'}
                    </button>
                  )}
                  {activePluginModal.skillInstruction && (
                    <button
                      type="button"
                      onClick={async () => {
                        const target = activePluginModal;
                        setActivePluginModal(null);
                        try {
                          await saveResolvedSkill({
                            name: target.name.slice(0, 40),
                            desc: target.desc.slice(0, 120),
                            instruction: target.skillInstruction!,
                            enabled: true
                          });
                          showToast({ title: `${target.name} added to Skill Dojo`, variant: 'success', durationMs: 2200 });
                        } catch {
                          showToast({ title: 'Could not enable skill right now', variant: 'error' });
                        }
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[var(--bt-shell-green,#a6e275)] text-[var(--bt-shell-accent-fg,#0c1408)] text-xs font-bold"
                    >
                      Install to Skill Dojo
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActivePluginModal(null)}
                  className="min-h-[38px] px-4 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  SafeUserProfile,
  FirestoreConversation,
  FirestoreUserSkill,
  PersonalityMode
} from '@bantai/shared';
import { api } from '../lib/api';

export type AppView = 'chat' | 'workspace' | 'personas' | 'apps' | 'library' | 'settings';
export type AppTheme = 'light' | 'dark';
export type BantaiPersonaId = 'dost' | 'mentor' | 'buddy' | 'exam' | 'senior' | 'concise';
export type AppsTabId = 'tools' | 'skills' | 'plugins';
export type AccentColorId = 'green' | 'violet' | 'blue' | 'orange';
export type TextSizeId = 'default' | 'large' | 'small';

export interface CustomSkillItem {
  name: string;
  desc: string;
  instruction: string;
}

export interface ResolvedDojoSkill {
  key: string;
  id?: string;
  builtinKey?: string;
  isBuiltin: boolean;
  isOverridden: boolean;
  name: string;
  desc: string;
  instruction: string;
  enabled: boolean;
  sourceUrl?: string;
}

export interface DesktopSettingsState {
  displayName: string;
  responseStyle: 'Balanced' | 'Fast' | 'Detailed';
  startMode: 'Chat' | 'Code';
  ctrlEnterSend: boolean;
  nReply: boolean;
  nEmail: boolean;
  nTips: boolean;
  accountRole: 'Student' | 'Developer' | 'Professional' | 'Other';
  accent: AccentColorId;
  textSize: TextSizeId;
  reduceMotion: boolean;
  hideMascot: boolean;
  compactMessages: boolean;
  billingEmail: string;
  companyName: string;
  receipts: boolean;
  walletLowAlert: boolean;
  webhookUrl: string;
  apiLogs: boolean;
  projectName: string;
  customRules: string;
  codeLanguage: 'Any' | 'TypeScript' | 'Python' | 'Java' | 'C++';
  skDebug: boolean;
  skStudy: boolean;
  skWrite: boolean;
}

export const DEFAULT_DESKTOP_SETTINGS: DesktopSettingsState = {
  displayName: '',
  responseStyle: 'Balanced',
  startMode: 'Chat',
  ctrlEnterSend: false,
  nReply: false,
  nEmail: false,
  nTips: false,
  accountRole: 'Student',
  accent: 'green',
  textSize: 'default',
  reduceMotion: false,
  hideMascot: false,
  compactMessages: false,
  billingEmail: '',
  companyName: '',
  receipts: false,
  walletLowAlert: false,
  webhookUrl: '',
  apiLogs: false,
  projectName: '',
  customRules: '',
  codeLanguage: 'Any',
  skDebug: false,
  skStudy: false,
  skWrite: false
};

export const BUILTIN_DOJO_SKILLS: CustomSkillItem[] = [
  { name: 'Step by step', desc: 'Explains in numbered steps', instruction: 'Explain in numbered steps.' },
  { name: 'Quiz me', desc: 'Checks your understanding', instruction: 'End with one short question to check understanding.' },
  { name: 'Keep it short', desc: 'Answers under 80 words', instruction: 'Answer in under 80 words.' },
  { name: 'Code reviewer', desc: 'Looks for bugs and edge cases', instruction: 'When code is shared, point out bugs and edge cases.' },
  { name: 'Hinglish tutor', desc: 'Teaches in easy Hinglish', instruction: 'Explain in simple Hinglish.' },
  { name: 'Exam notes', desc: 'Turns topics into revision notes', instruction: 'Format explanations as revision notes.' },
  { name: 'Interview coach', desc: 'Practice questions and feedback', instruction: 'Act as an interview coach when asked about jobs.' },
  { name: 'Writing polish', desc: 'Cleaner grammar and tone', instruction: 'Improve grammar and tone in drafts.' }
];

export const PERSONA_PROMPT_MAP: Record<BantaiPersonaId, string> = {
  dost: 'Act as a friendly, supportive Hinglish-first helper.',
  mentor: 'Act as a strict but kind mentor giving direct practical feedback.',
  buddy: 'Act as a patient study buddy who explains step by step using simple examples.',
  exam: 'Act as an exam coach who quizzes the user and sharpens revision recall.',
  senior: 'Act as a senior developer who reviews code carefully for edge cases and clean architecture.',
  concise: 'Act as a concise assistant who gets straight to the point without fluff.'
};

interface AppContextType {
  theme: AppTheme;
  toggleTheme: () => void;
  user: SafeUserProfile | null;
  setUser: (u: SafeUserProfile | null) => void;
  isLoadingUser: boolean;
  localWorkstationAvailable: boolean;
  googleOAuthEnabled: boolean;
  googleClientId: string | null;
  phoneOtpEnabled: boolean;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  appsTab: AppsTabId;
  setAppsTab: (tab: AppsTabId) => void;
  conversations: FirestoreConversation[];
  setConversations: React.Dispatch<React.SetStateAction<FirestoreConversation[]>>;
  allConversations: FirestoreConversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  personalityMode: PersonalityMode;
  setPersonalityMode: (m: PersonalityMode) => void;
  bantaiPersona: BantaiPersonaId;
  setBantaiPersona: (p: BantaiPersonaId) => void;
  aboutUserBio: string;
  setAboutUserBio: (bio: string) => void;
  projects: string[];
  activeProject: string;
  addProject: (name: string) => void;
  toggleActiveProject: (name: string) => void;
  enabledSkills: string[];
  toggleEnabledSkill: (name: string) => void;
  customSkills: CustomSkillItem[];
  addCustomSkill: (skill: CustomSkillItem) => void;
  resolvedSkills: ResolvedDojoSkill[];
  toggleResolvedSkill: (skill: ResolvedDojoSkill) => Promise<void>;
  saveResolvedSkill: (payload: {
    id?: string;
    builtinKey?: string;
    name: string;
    desc: string;
    instruction: string;
    enabled?: boolean;
    sourceUrl?: string;
  }) => Promise<FirestoreUserSkill>;
  deleteOrResetSkill: (skillId: string) => Promise<void>;
  savedPlugins: string[];
  toggleSavedPlugin: (name: string) => void;
  desktopSettings: DesktopSettingsState;
  updateDesktopSettings: (patch: Partial<DesktopSettingsState>) => void;
  resetDesktopSettings: () => void;
  buildExtraInstructions: () => string;
  togglePinConversation: (convId: string) => Promise<void>;
  toggleArchiveConversation: (convId: string, archive: boolean) => Promise<void>;
  startDemoProfile: () => Promise<SafeUserProfile>;
  resetDemoProfile: () => Promise<void>;
  prefillPrompt: string | null;
  setPrefillPrompt: (text: string | null) => void;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  refreshConversations: () => Promise<void>;
  logout: (allSessions?: boolean) => Promise<void>;
  wipeAccount: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<AppTheme>('dark');
  const [user, setUser] = useState<SafeUserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [localWorkstationAvailable, setLocalWorkstationAvailable] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null
  );
  const [phoneOtpEnabled, setPhoneOtpEnabled] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('chat');
  const [appsTab, setAppsTab] = useState<AppsTabId>('tools');
  const [conversations, setConversations] = useState<FirestoreConversation[]>([]);
  const [allConversations, setAllConversations] = useState<FirestoreConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [personalityMode, setPersonalityMode] = useState<PersonalityMode>('balanced');
  const [bantaiPersona, setBantaiPersonaState] = useState<BantaiPersonaId>('dost');
  const [aboutUserBio, setAboutUserBioState] = useState('');
  const [projects, setProjects] = useState<string[]>([]);
  const [activeProject, setActiveProject] = useState('');
  const [enabledSkills, setEnabledSkills] = useState<string[]>([]);
  const [customSkills, setCustomSkills] = useState<CustomSkillItem[]>([]);
  const [backendSkills, setBackendSkills] = useState<FirestoreUserSkill[]>([]);
  const [savedPlugins, setSavedPlugins] = useState<string[]>([]);
  const [desktopSettings, setDesktopSettings] = useState<DesktopSettingsState>(DEFAULT_DESKTOP_SETTINGS);
  const [prefillPrompt, setPrefillPrompt] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>('pro');

  useEffect(() => {
    try {
      const savedPersona = window.localStorage.getItem('bantai-persona') as BantaiPersonaId | null;
      if (savedPersona && savedPersona in PERSONA_PROMPT_MAP) {
        setBantaiPersonaState(savedPersona);
      }
      setAboutUserBioState(window.localStorage.getItem('bantai-about') || '');
      setProjects(safeReadJson<string[]>('bantai-projects', []));
      setActiveProject(safeReadJson<string>('bantai-project', ''));
      setEnabledSkills(safeReadJson<string[]>('bantai-on', []));
      setCustomSkills(safeReadJson<CustomSkillItem[]>('bantai-mine', []));
      setSavedPlugins(safeReadJson<string[]>('bantai-want', []));
      const merged = { ...DEFAULT_DESKTOP_SETTINGS, ...safeReadJson<Partial<DesktopSettingsState>>('bantai-settings', {}) };
      setDesktopSettings(merged);
      if (merged.startMode === 'Code') {
        setPersonalityMode('developer');
      }
    } catch {
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.accent = desktopSettings.accent || 'green';
    document.documentElement.dataset.textSize = desktopSettings.textSize || 'default';
    document.body.classList.toggle('calm', Boolean(desktopSettings.reduceMotion));
    document.body.classList.toggle('nomascot', Boolean(desktopSettings.hideMascot));
    document.body.classList.toggle('compact', Boolean(desktopSettings.compactMessages));
  }, [desktopSettings]);

  const setBantaiPersona = useCallback((p: BantaiPersonaId) => {
    setBantaiPersonaState(p);
    try {
      window.localStorage.setItem('bantai-persona', p);
    } catch {
    }
  }, []);

  const setAboutUserBio = useCallback((bio: string) => {
    const clamped = bio.slice(0, 300);
    setAboutUserBioState(clamped);
    try {
      window.localStorage.setItem('bantai-about', clamped);
    } catch {
    }
  }, []);

  const addProject = useCallback((name: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setProjects(prev => {
      const next = prev.includes(clean) ? prev : [...prev, clean];
      safeWriteJson('bantai-projects', next);
      return next;
    });
    setActiveProject(clean);
    safeWriteJson('bantai-project', clean);
  }, []);

  const toggleActiveProject = useCallback((name: string) => {
    setActiveProject(prev => {
      const next = prev === name ? '' : name;
      safeWriteJson('bantai-project', next);
      return next;
    });
  }, []);

  const syncSkillCache = useCallback(
    (uid: string | undefined, list: FirestoreUserSkill[]) => {
      if (uid) {
        safeWriteJson(`bantai-user-skills-${uid}`, list);
      }
      const activeNames = list.filter(s => s.enabled).map(s => s.name);
      if (list.length > 0) {
        setEnabledSkills(activeNames);
        safeWriteJson('bantai-on', activeNames);
      }
    },
    []
  );

  const refreshBackendSkills = useCallback(async () => {
    if (!user?.userId) return;
    const cacheKey = `bantai-user-skills-${user.userId}`;
    const cached = safeReadJson<FirestoreUserSkill[]>(cacheKey, []);
    if (cached.length > 0) {
      setBackendSkills(cached);
    }
    try {
      const remote = await api.getUserSkills();
      setBackendSkills(remote);
      syncSkillCache(user.userId, remote);
    } catch (err) {
      console.warn('Failed to load saved user skills:', err);
    }
  }, [user?.userId, syncSkillCache]);

  const resolvedSkills = useMemo<ResolvedDojoSkill[]>(() => {
    const byBuiltin = new Map<string, FirestoreUserSkill>();
    const customList: FirestoreUserSkill[] = [];
    for (const s of backendSkills) {
      if (s.builtinKey) {
        byBuiltin.set(s.builtinKey, s);
      } else {
        customList.push(s);
      }
    }

    const builtins: ResolvedDojoSkill[] = BUILTIN_DOJO_SKILLS.map(b => {
      const saved = byBuiltin.get(b.name);
      if (saved) {
        const isOverridden =
          saved.name !== b.name || saved.desc !== b.desc || saved.instruction !== b.instruction;
        return {
          key: b.name,
          id: saved.id,
          builtinKey: b.name,
          isBuiltin: true,
          isOverridden,
          name: saved.name,
          desc: saved.desc,
          instruction: saved.instruction,
          enabled: saved.enabled,
          sourceUrl: saved.sourceUrl
        };
      }
      return {
        key: b.name,
        builtinKey: b.name,
        isBuiltin: true,
        isOverridden: false,
        name: b.name,
        desc: b.desc,
        instruction: b.instruction,
        enabled: enabledSkills.includes(b.name)
      };
    });

    const customs: ResolvedDojoSkill[] = customList.map(c => ({
      key: c.id,
      id: c.id,
      isBuiltin: false,
      isOverridden: false,
      name: c.name,
      desc: c.desc,
      instruction: c.instruction,
      enabled: c.enabled,
      sourceUrl: c.sourceUrl
    }));

    return [...builtins, ...customs];
  }, [backendSkills, enabledSkills]);

  const saveResolvedSkill = useCallback(
    async (payload: {
      id?: string;
      builtinKey?: string;
      name: string;
      desc: string;
      instruction: string;
      enabled?: boolean;
      sourceUrl?: string;
    }) => {
      const saved = await api.upsertUserSkill(payload);
      setBackendSkills(prev => {
        const next = prev.some(s => s.id === saved.id || (saved.builtinKey && s.builtinKey === saved.builtinKey))
          ? prev.map(s => (s.id === saved.id || (saved.builtinKey && s.builtinKey === saved.builtinKey) ? saved : s))
          : [saved, ...prev];
        syncSkillCache(user?.userId, next);
        return next;
      });
      return saved;
    },
    [syncSkillCache, user?.userId]
  );

  const toggleResolvedSkill = useCallback(
    async (skill: ResolvedDojoSkill) => {
      const nextEnabled = !skill.enabled;
      setEnabledSkills(prev => {
        const next = nextEnabled
          ? Array.from(new Set([...prev, skill.name]))
          : prev.filter(n => n !== skill.name);
        safeWriteJson('bantai-on', next);
        return next;
      });
      setBackendSkills(prev => {
        const idx = prev.findIndex(
          s => (skill.id && s.id === skill.id) || (skill.builtinKey && s.builtinKey === skill.builtinKey)
        );
        if (idx === -1) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], enabled: nextEnabled };
        if (user?.userId) safeWriteJson(`bantai-user-skills-${user.userId}`, next);
        return next;
      });
      try {
        await saveResolvedSkill({
          ...(skill.id ? { id: skill.id } : {}),
          ...(skill.builtinKey ? { builtinKey: skill.builtinKey } : {}),
          name: skill.name,
          desc: skill.desc,
          instruction: skill.instruction,
          enabled: nextEnabled,
          ...(skill.sourceUrl ? { sourceUrl: skill.sourceUrl } : {})
        });
      } catch (err) {
        console.warn('Failed to persist skill toggle:', err);
      }
    },
    [saveResolvedSkill, user?.userId]
  );

  const deleteOrResetSkill = useCallback(
    async (skillId: string) => {
      await api.deleteUserSkill(skillId);
      setBackendSkills(prev => {
        const removed = prev.find(s => s.id === skillId);
        const next = prev.filter(s => s.id !== skillId);
        if (user?.userId) safeWriteJson(`bantai-user-skills-${user.userId}`, next);
        if (removed) {
          setEnabledSkills(curr => {
            const cleaned = curr.filter(n => n !== removed.name);
            safeWriteJson('bantai-on', cleaned);
            return cleaned;
          });
        }
        return next;
      });
    },
    [user?.userId]
  );

  const toggleEnabledSkill = useCallback(
    (name: string) => {
      const target = resolvedSkills.find(s => s.name === name);
      if (target) {
        toggleResolvedSkill(target).catch(() => {});
        return;
      }
      setEnabledSkills(prev => {
        const next = prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name];
        safeWriteJson('bantai-on', next);
        return next;
      });
    },
    [resolvedSkills, toggleResolvedSkill]
  );

  const addCustomSkill = useCallback(
    (skill: CustomSkillItem) => {
      setCustomSkills(prev => {
        const next = [...prev, skill];
        safeWriteJson('bantai-mine', next);
        return next;
      });
      saveResolvedSkill({
        name: skill.name,
        desc: skill.desc,
        instruction: skill.instruction,
        enabled: true
      }).catch(() => {});
    },
    [saveResolvedSkill]
  );

  const toggleSavedPlugin = useCallback((name: string) => {
    setSavedPlugins(prev => {
      const next = prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name];
      safeWriteJson('bantai-want', next);
      return next;
    });
  }, []);

  const updateDesktopSettings = useCallback((patch: Partial<DesktopSettingsState>) => {
    setDesktopSettings(prev => {
      const next = { ...prev, ...patch };
      safeWriteJson('bantai-settings', next);
      return next;
    });
  }, []);

  const resetDesktopSettings = useCallback(() => {
    setDesktopSettings(DEFAULT_DESKTOP_SETTINGS);
    try {
      window.localStorage.removeItem('bantai-settings');
    } catch {
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('bantai_theme');
      const next: AppTheme = saved === 'light' || saved === 'dark' ? saved : 'dark';
      setTheme(next);
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle('dark', next === 'dark');
    } catch {
      document.documentElement.dataset.theme = 'dark';
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next: AppTheme = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('bantai_theme', next);
      } catch {
      }
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  const refreshConversations = useCallback(async () => {
    try {
      const all = await api.getConversations(true);
      setAllConversations(all);
      const list = all.filter(c => !c.isArchived);
      if (list.length === 0) {
        const initial = await api.createConversation('New Chat', personalityMode, selectedModel);
        setConversations([initial]);
        setAllConversations(prev => [initial, ...prev]);
        setActiveConversationId(initial.id);
      } else {
        setConversations(list);
        setActiveConversationId(prev => (prev && list.some(c => c.id === prev) ? prev : list[0].id));
      }
    } catch (err) {
      console.warn('Failed to load conversations:', err);
    }
  }, [personalityMode, selectedModel]);

  const applyDemoLocalDefaults = useCallback((overwrite = false) => {
    setProjects(prev => {
      if (!overwrite && prev.length > 0) return prev;
      const seeded = ['BANTAI Capstone', 'DBMS & OS Revision'];
      safeWriteJson('bantai-projects', seeded);
      return seeded;
    });
    setActiveProject(prev => {
      if (!overwrite && prev) return prev;
      safeWriteJson('bantai-project', 'BANTAI Capstone');
      return 'BANTAI Capstone';
    });
    setEnabledSkills(prev => {
      if (!overwrite && prev.length > 0) return prev;
      const seeded = ['Step by step', 'Hinglish tutor'];
      safeWriteJson('bantai-on', seeded);
      return seeded;
    });
    setAboutUserBioState(prev => {
      if (!overwrite && prev) return prev;
      const bio = 'B.Tech CS student building local-first full-stack TypeScript apps with BANTAI.';
      try {
        window.localStorage.setItem('bantai-about', bio);
      } catch {
      }
      return bio;
    });
  }, []);

  const startDemoProfile = useCallback(async () => {
    const res = await api.startDemoSession();
    applyDemoLocalDefaults(false);
    setUser(res.user);
    setActiveView('chat');
    return res.user;
  }, [applyDemoLocalDefaults]);

  const resetDemoProfile = useCallback(async () => {
    await api.resetDemoSession();
    applyDemoLocalDefaults(true);
    setBackendSkills([]);
    await Promise.all([refreshConversations(), refreshBackendSkills()]);
  }, [applyDemoLocalDefaults, refreshConversations, refreshBackendSkills]);

  const togglePinConversation = useCallback(async (convId: string) => {
    const target = allConversations.find(c => c.id === convId) || conversations.find(c => c.id === convId);
    const nextPinned = !(target?.isPinned);
    setConversations(prev => prev.map(c => (c.id === convId ? { ...c, isPinned: nextPinned } : c)));
    setAllConversations(prev => prev.map(c => (c.id === convId ? { ...c, isPinned: nextPinned } : c)));
    try {
      await api.updateConversation(convId, { isPinned: nextPinned });
    } catch (err) {
      console.warn('Pin persistence error:', err);
    }
  }, [allConversations, conversations]);

  const toggleArchiveConversation = useCallback(async (convId: string, archive: boolean) => {
    try {
      const updated = await api.updateConversation(convId, { isArchived: archive });
      setAllConversations(prev => prev.map(c => (c.id === convId ? updated : c)));
      setConversations(prev => {
        if (archive) {
          const next = prev.filter(c => c.id !== convId);
          setActiveConversationId(curr => (curr === convId ? (next[0]?.id || null) : curr));
          return next;
        }
        return [updated, ...prev.filter(c => c.id !== convId)];
      });
    } catch (err) {
      console.warn('Archive toggle error:', err);
    }
  }, []);

  const buildExtraInstructions = useCallback(() => {
    const skillInstructions = resolvedSkills
      .filter(s => s.enabled)
      .map(s => s.instruction);
    const parts = [
      PERSONA_PROMPT_MAP[bantaiPersona],
      `Response pace/style: ${desktopSettings.responseStyle}.`,
      desktopSettings.displayName.trim() ? `Call the user ${desktopSettings.displayName.trim()}.` : '',
      activeProject ? `Active project context: "${activeProject}".` : '',
      desktopSettings.customRules.trim(),
      desktopSettings.codeLanguage !== 'Any' ? `Prefer ${desktopSettings.codeLanguage} for code.` : '',
      desktopSettings.skDebug ? 'When debugging, explain the root cause before showing the fix.' : '',
      desktopSettings.skStudy ? 'Use simple relatable examples while explaining.' : '',
      desktopSettings.skWrite ? 'Keep written drafts clear, polite, and concise.' : '',
      aboutUserBio.trim() ? `About the user: ${aboutUserBio.trim()}` : '',
      savedPlugins.length > 0 ? `Connected app workflow helpers: ${savedPlugins.slice(0, 8).join(', ')}.` : '',
      ...skillInstructions
    ].filter(Boolean);
    return parts.join(' ').slice(0, 1950);
  }, [aboutUserBio, activeProject, bantaiPersona, desktopSettings, resolvedSkills, savedPlugins]);

  useEffect(() => {
    const initAuth = async () => {
      setIsLoadingUser(true);
      try {
        const session = await api.getSession();
        setLocalWorkstationAvailable(Boolean(session.localWorkstationAvailable));
        setPhoneOtpEnabled(Boolean(session.phoneOtpEnabled));
        if (session.googleClientId) {
          setGoogleClientId(session.googleClientId);
        }
        if (session.authenticated && session.user) {
          setUser(session.user);
          if (session.user.preferences?.defaultPersonalityMode) {
            const prefMode = session.user.preferences.defaultPersonalityMode as string;
            setPersonalityMode(prefMode === 'tapori' ? 'balanced' : (prefMode as PersonalityMode));
          }
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setIsLoadingUser(false);
      }
    };
    initAuth();

    const handleUnauthorized = () => {
      setUser(null);
      setConversations([]);
      setAllConversations([]);
      setBackendSkills([]);
      setActiveConversationId(null);
    };
    window.addEventListener('bantai:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('bantai:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (user) {
      refreshConversations();
      refreshBackendSkills();
    }
  }, [user, refreshConversations, refreshBackendSkills]);

  const logout = async (allSessions: boolean = false) => {
    await api.logout(allSessions);
    setUser(null);
    setConversations([]);
    setAllConversations([]);
    setBackendSkills([]);
    setActiveConversationId(null);
    setActiveView('chat');
  };

  const wipeAccount = async () => {
    await api.wipeUserData();
    setUser(null);
    setConversations([]);
    setAllConversations([]);
    setBackendSkills([]);
    setActiveConversationId(null);
    setActiveView('chat');
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        user,
        setUser,
        isLoadingUser,
        localWorkstationAvailable,
        googleOAuthEnabled: Boolean(googleClientId),
        googleClientId,
        phoneOtpEnabled,
        activeView,
        setActiveView,
        appsTab,
        setAppsTab,
        conversations,
        setConversations,
        allConversations,
        activeConversationId,
        setActiveConversationId,
        personalityMode,
        setPersonalityMode,
        bantaiPersona,
        setBantaiPersona,
        aboutUserBio,
        setAboutUserBio,
        projects,
        activeProject,
        addProject,
        toggleActiveProject,
        enabledSkills,
        toggleEnabledSkill,
        customSkills,
        addCustomSkill,
        resolvedSkills,
        toggleResolvedSkill,
        saveResolvedSkill,
        deleteOrResetSkill,
        savedPlugins,
        toggleSavedPlugin,
        desktopSettings,
        updateDesktopSettings,
        resetDesktopSettings,
        buildExtraInstructions,
        togglePinConversation,
        toggleArchiveConversation,
        startDemoProfile,
        resetDemoProfile,
        prefillPrompt,
        setPrefillPrompt,
        selectedModel,
        setSelectedModel,
        refreshConversations,
        logout,
        wipeAccount
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
}

'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { SafeUserProfile, FirestoreConversation, PersonalityMode } from '@bantai/shared';
import { api } from '../lib/api';

export type AppView = 'chat' | 'workspace' | 'settings';
export type AppTheme = 'light' | 'dark';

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
  conversations: FirestoreConversation[];
  setConversations: React.Dispatch<React.SetStateAction<FirestoreConversation[]>>;
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  personalityMode: PersonalityMode;
  setPersonalityMode: (m: PersonalityMode) => void;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  refreshConversations: () => Promise<void>;
  logout: (allSessions?: boolean) => Promise<void>;
  wipeAccount: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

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
  const [conversations, setConversations] = useState<FirestoreConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [personalityMode, setPersonalityMode] = useState<PersonalityMode>('balanced');
  const [selectedModel, setSelectedModel] = useState<string>('pro');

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
      const list = await api.getConversations();
      if (list.length === 0) {
        const initial = await api.createConversation('New Chat', personalityMode, selectedModel);
        setConversations([initial]);
        setActiveConversationId(initial.id);
      } else {
        setConversations(list);
        setActiveConversationId(prev => (prev && list.some(c => c.id === prev) ? prev : list[0].id));
      }
    } catch (err) {
      console.warn('Failed to load conversations:', err);
    }
  }, [personalityMode, selectedModel]);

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
      setActiveConversationId(null);
    };
    window.addEventListener('bantai:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('bantai:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (user) {
      refreshConversations();
    }
  }, [user, refreshConversations]);

  const logout = async (allSessions: boolean = false) => {
    await api.logout(allSessions);
    setUser(null);
    setConversations([]);
    setActiveConversationId(null);
    setActiveView('chat');
  };

  const wipeAccount = async () => {
    await api.wipeUserData();
    setUser(null);
    setConversations([]);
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
        conversations,
        setConversations,
        activeConversationId,
        setActiveConversationId,
        personalityMode,
        setPersonalityMode,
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

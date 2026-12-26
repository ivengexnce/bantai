'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '../context/AppContext';
import { GlassIrisNavRail } from './layout/GlassIrisNavRail';
import { GlassIrisTopBar } from './layout/GlassIrisTopBar';
import { WorkspaceSidebar } from './layout/WorkspaceSidebar';
import { CommandPaletteModal } from './layout/CommandPaletteModal';
import { WorkspaceModals } from './layout/WorkspaceModals';
import { ChatView } from './chat/ChatView';
import { PersonasView, AppsView } from './chat/BantaiExtrasViews';
import { LibraryView } from './chat/LibraryView';
import { LandingPage } from './landing/LandingPage';
import { AutoPanoramaStage } from './auto/AutoPanoramaStage';
import { AutoEmblem } from './auto/AutoEmblem';

const WorkspaceView = dynamic(
  () => import('./assistant/WorkspaceView').then(m => m.WorkspaceView),
  { ssr: false }
);
const SettingsView = dynamic(
  () => import('./assistant/SettingsView').then(m => m.SettingsView),
  { ssr: false }
);

export function HomeApp() {
  const { user, isLoadingUser, activeView, setActiveView, setActiveConversationId } = useApp();

  useEffect(() => {
    if (!user) return;
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === ',') {
        e.preventDefault();
        setActiveView('settings');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        window.dispatchEvent(new Event('bantai:open-command-palette'));
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveConversationId(null);
        setActiveView('chat');
        window.dispatchEvent(new Event('bantai:new-chat'));
      }
    };
    const onOpenLibrary = () => setActiveView('library');
    window.addEventListener('keydown', onGlobalKey);
    window.addEventListener('bantai:open-library', onOpenLibrary);
    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      window.removeEventListener('bantai:open-library', onOpenLibrary);
    };
  }, [user, setActiveView, setActiveConversationId]);

  if (isLoadingUser) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[var(--bg)] text-[var(--t)] p-4 relative overflow-hidden">
        <div className="w-full max-w-2xl space-y-5 relative z-10">
          <div className="flex items-center justify-center gap-3">
            <AutoEmblem variant="full" size={38} alt="BANTAI brand logo" />
            <div className="text-left">
              <p className="font-display text-lg font-bold tracking-tight text-[var(--t)]">BANTAI</p>
              <p className="text-[11px] font-mono text-[#ffc619]">Apna Model. Apna Dimaag. Apna AI.</p>
            </div>
          </div>

          <AutoPanoramaStage
            phase="boot"
            headline="Starting your private workspace..."
            subtitle="Checking your saved chats, notes, and local assistant"
          />
        </div>
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
  }

  return (
    <div className="bantai-shell flex flex-col h-screen overflow-hidden selection:bg-[#a6e275] selection:text-[#0c1408] font-sans relative w-full">
      <GlassIrisTopBar />

      <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
        <GlassIrisNavRail />

        <main
          id="main-content"
          className="app-workspace-frame flex-1 flex flex-row min-w-0 min-h-0 overflow-hidden relative z-10 sm:mt-1.5 sm:mr-1.5 sm:mb-1.5 mx-1 sm:ml-0 mb-1"
        >
          {activeView !== 'settings' && <WorkspaceSidebar />}

          <div key={activeView} className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            {activeView === 'chat' && <ChatView />}
            {activeView === 'personas' && <PersonasView />}
            {activeView === 'apps' && <AppsView />}
            {activeView === 'library' && <LibraryView />}
            {activeView === 'workspace' && <WorkspaceView />}
            {activeView === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>

      <CommandPaletteModal />
      <WorkspaceModals />
    </div>
  );
}

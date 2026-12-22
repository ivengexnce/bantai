'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '../context/AppContext';
import { GlassIrisNavRail } from './layout/GlassIrisNavRail';
import { GlassIrisTopBar } from './layout/GlassIrisTopBar';
import { ChatView } from './chat/ChatView';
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
  const { user, isLoadingUser, activeView } = useApp();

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
    <div className="flex flex-col sm:flex-row h-screen overflow-hidden bg-[var(--bg)] text-[var(--t)] selection:bg-[#ffc619] selection:text-[#14110f] font-sans relative w-full">
      <GlassIrisNavRail />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative z-10 bg-[var(--bg)]">
        <GlassIrisTopBar />

        <main id="main-content" className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <div key={activeView} className="flex-1 flex flex-col h-full overflow-hidden">
            {activeView === 'chat' && <ChatView />}
            {activeView === 'workspace' && <WorkspaceView />}
            {activeView === 'settings' && <SettingsView />}
          </div>
        </main>
      </div>
    </div>
  );
}

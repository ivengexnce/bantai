'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '../context/AppContext';
import { GlassIrisNavRail } from '../components/layout/GlassIrisNavRail';
import { GlassIrisTopBar } from '../components/layout/GlassIrisTopBar';
import { ChatView } from '../components/chat/ChatView';
import { AuthScreen } from '../components/auth/AuthScreen';
import { AutoPanoramaStage } from '../components/auto/AutoPanoramaStage';
import { AutoEmblem } from '../components/auto/AutoEmblem';

const WorkspaceView = dynamic(
  () => import('../components/assistant/WorkspaceView').then(m => m.WorkspaceView),
  { ssr: false }
);
const SettingsView = dynamic(
  () => import('../components/assistant/SettingsView').then(m => m.SettingsView),
  { ssr: false }
);

export default function HomePage() {
  const { user, isLoadingUser, activeView } = useApp();

  if (isLoadingUser) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#0a0a0f] text-[#f4f1ea] p-4 asphalt-grain relative overflow-hidden">
        <div className="ambient-radial-bloom" />
        <div className="w-full max-w-2xl space-y-5 relative z-10">
          <div className="flex items-center justify-center gap-3">
            <AutoEmblem size={30} />
            <div className="text-left">
              <p className="font-display text-lg font-bold tracking-tight text-[#f4f1ea]">BANTAI</p>
              <p className="text-[11px] font-mono text-[#f0b232]">Apna Model. Apna Dimaag. Apna AI.</p>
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
    return <AuthScreen />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#0a0a0f] text-[#f4f1ea] selection:bg-[#f0b232] selection:text-[#0a0a0f] font-sans relative w-full">
      <GlassIrisNavRail />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10 bg-[#0a0a0f]">
        <GlassIrisTopBar />

        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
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

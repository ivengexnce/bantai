'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { GlassIrisNavRail } from '../components/layout/GlassIrisNavRail';
import { GlassIrisTopBar } from '../components/layout/GlassIrisTopBar';
import { ChatView } from '../components/chat/ChatView';
import { AgenticView } from '../components/assistant/AgenticView';
import { MemoryView } from '../components/assistant/MemoryView';
import { FineTuneView } from '../components/assistant/FineTuneView';
import { SettingsView } from '../components/assistant/SettingsView';
import { AuthScreen } from '../components/auth/AuthScreen';
import { AutoPanoramaStage } from '../components/auto/AutoPanoramaStage';
import { AutoEmblem } from '../components/auto/AutoEmblem';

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
      {/* Left Navigation Rail */}
      <GlassIrisNavRail />

      {/* Main App Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10 bg-[#0a0a0f]">
        {/* Top Navigation Bar */}
        <GlassIrisTopBar />

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="flex-1 flex flex-col h-full overflow-hidden"
            >
              {activeView === 'chat' && <ChatView />}
              {activeView === 'agent' && <AgenticView />}
              {activeView === 'memory' && <MemoryView />}
              {activeView === 'finetune' && <FineTuneView />}
              {activeView === 'settings' && <SettingsView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

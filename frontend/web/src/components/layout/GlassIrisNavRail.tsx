'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp, AppView } from '../../context/AppContext';
import { api } from '../../lib/api';
import { AutoEmblem } from '../auto/AutoEmblem';
import {
  MessageSquare,
  ListChecks,
  BookOpen,
  Gauge,
  Settings,
  LogOut,
  User,
  LucideIcon
} from 'lucide-react';

interface NavItem {
  id: AppView;
  ariaLabel: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'chat', ariaLabel: 'Chat Runtime', label: 'Chat', icon: MessageSquare },
  { id: 'agent', ariaLabel: 'Multi-Agent Runner', label: 'Tasks & Actions', icon: ListChecks },
  { id: 'memory', ariaLabel: 'Memory Store', label: 'Notes & Docs', icon: BookOpen },
  { id: 'finetune', ariaLabel: 'Fine-Tune LoRA', label: 'Engines & Setup', icon: Gauge },
  { id: 'settings', ariaLabel: 'System Settings', label: 'Settings', icon: Settings }
];

export function GlassIrisNavRail() {
  const {
    user,
    activeView,
    setActiveView,
    setConversations,
    setActiveConversationId,
    personalityMode,
    selectedModel,
    logout
  } = useApp();

  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const handleLogoClick = async () => {
    try {
      const newConv = await api.createConversation('New Session', personalityMode, selectedModel);
      setConversations(prev => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
      setActiveView('chat');
    } catch {
      setActiveView('chat');
    }
  };

  return (
    <nav
      aria-label="Sidebar Navigation"
      className="w-14 sm:w-16 h-screen bg-[#0d0e15] border-r border-[#f4f1ea]/8 flex flex-col items-center justify-between py-4 select-none z-40 shrink-0"
    >
      {/* Top: Kaali-Peeli Emblem + Navigation */}
      <div className="flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={handleLogoClick}
          aria-label="BANTAI Home"
          className="relative group p-1.5 rounded-xl transition-all"
        >
          <div className="w-10 h-10 rounded-xl bg-[#11121a] border border-[#f0b232]/40 flex items-center justify-center group-hover:border-[#f0b232] group-hover:shadow-[0_0_18px_rgba(240,178,50,0.42)] transition-all">
            <AutoEmblem size={26} />
          </div>
        </button>

        {/* 5 Primary Navigation Buttons */}
        <div className="flex flex-col items-center gap-2">
          {NAV_ITEMS.map(item => {
            const isActive = activeView === item.id;
            const Icon = item.icon;

            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
              >
                <button
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  aria-label={item.ariaLabel}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all relative ${
                    isActive
                      ? 'bg-[#171925] text-[#f0b232] border border-[#f0b232]/45 shadow-[0_0_16px_-2px_rgba(240,178,50,0.35)]'
                      : 'text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/[0.05]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="navRailActiveStrip"
                      className="absolute -left-2.5 top-2.5 bottom-2.5 w-1 bg-[#f0b232] rounded-r-full shadow-[0_0_10px_#f0b232]"
                    />
                  )}
                  <Icon size={18} />
                </button>

                <AnimatePresence>
                  {hoveredItem === item.id && (
                    <motion.div
                      role="tooltip"
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.14, ease: 'easeOut' }}
                      className="hidden sm:block absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-[#171925] text-[#f4f1ea] text-xs font-medium border border-[#f0b232]/30 pointer-events-none whitespace-nowrap shadow-xl z-50"
                    >
                      {item.label}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom: User Profile Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowProfileMenu(prev => !prev)}
          aria-label="User Profile"
          className="w-10 h-10 rounded-xl bg-[#11121a] border border-[#f4f1ea]/12 flex items-center justify-center text-xs font-mono font-semibold text-[#a3a8b8] hover:text-[#f4f1ea] hover:border-[#f0b232]/50 transition-all"
        >
          <User size={18} />
        </button>

        <AnimatePresence>
          {showProfileMenu && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute left-full ml-3 bottom-0 w-56 p-2 rounded-xl surface-floating z-50 text-xs font-sans space-y-1"
            >
              <div className="px-3 py-2 border-b border-[#f4f1ea]/8">
                <div className="font-semibold text-[#f4f1ea] truncate">{user?.name || 'BANTAI User'}</div>
                <div className="text-[10px] font-mono text-[#6c7388] truncate">{user?.email || 'local@bantai'}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveView('settings');
                  setShowProfileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#a3a8b8] hover:text-[#f4f1ea] hover:bg-[#f4f1ea]/6 transition-colors"
              >
                <Settings size={16} />
                <span>Preferences</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setShowProfileMenu(false);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#fca5a5] hover:bg-[#ef4444]/15 transition-colors"
              >
                <LogOut size={16} />
                <span>Reset Session</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
}

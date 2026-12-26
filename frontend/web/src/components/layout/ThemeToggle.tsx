'use client';

import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../ui/ToastProvider';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useApp();
  const { showToast } = useToast();
  const isLight = theme === 'light';

  const handleToggle = () => {
    const nextLabel = isLight ? 'Dark Obsidian' : 'Light Newsprint';
    toggleTheme();
    showToast({
      title: `${nextLabel} theme active`,
      variant: 'info',
      durationMs: 2000
    });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      className={`group inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-[var(--s1)] px-3.5 py-2 text-xs font-semibold text-[var(--t)] min-h-[44px] hover:border-[#ffb800] hover:text-[#ffb800] transition-colors ${className}`}
    >
      <span className="inline-flex transition-transform duration-300 group-hover:rotate-12" aria-hidden="true">
        {isLight ? <Moon size={15} /> : <Sun size={15} />}
      </span>
      <span>{isLight ? 'Dark' : 'Light'}</span>
    </button>
  );
}

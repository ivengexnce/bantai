'use client';

import React from 'react';
import Link from 'next/link';
import { AutoEmblem } from '../auto/AutoEmblem';
import { ThemeToggle } from './ThemeToggle';
import { SITE_CONTACT } from '../../lib/site';
import { BackToTopPill, ParallaxLayer, useScrollMetrics } from '../ui/Cinematic';

interface LegalPageShellProps {
  badge: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  activePath: '/security' | '/privacy' | '/terms' | '/data-deletion' | '/ownership';
  children: React.ReactNode;
}

const LEGAL_NAV = [
  { href: '/security' as const, label: 'Security' },
  { href: '/privacy' as const, label: 'Privacy Policy' },
  { href: '/terms' as const, label: 'Terms & Conditions' },
  { href: '/data-deletion' as const, label: 'Data Deletion' },
  { href: '/ownership' as const, label: 'Ownership & AUP' },
  { href: '/thank-you' as const, label: 'Onboarding' }
];

export function LegalPageShell({
  badge,
  title,
  subtitle,
  lastUpdated,
  activePath,
  children
}: LegalPageShellProps) {
  const { scrolledY } = useScrollMetrics();

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--t)] overflow-x-clip">
      <header className="sticky top-0 z-20 pt-2.5 pb-1.5 px-3 sm:px-6 pointer-events-none">
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--s1) 74%, transparent)',
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)'
          }}
          className="pointer-events-auto mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 rounded-2xl md:rounded-full border-2 border-[var(--line)] px-4 py-2 shadow-[5px_5px_0_var(--ink)]"
        >
          <Link href="/" className="group flex items-center gap-2.5 min-h-[44px]">
            <span className="cx-emblem-hover">
              <AutoEmblem size={28} alt="BANTAI brand logo" />
            </span>
            <span className="font-display text-base font-black tracking-tight text-[var(--t)]">BANTAI</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Legal navigation">
            {LEGAL_NAV.map(item => {
              const active = item.href === activePath;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-3 py-2 text-xs font-bold min-h-[44px] inline-flex items-center transition-colors ${
                    active
                      ? 'bg-[#ffb800] text-[#111110] border-2 border-[#111110]'
                      : 'text-[var(--t2)] hover:bg-[var(--s2)] hover:text-[var(--t)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <ThemeToggle className="!rounded-full" />
            <Link
              href="/"
              className="cx-btn rounded-full border-2 border-[#111110] bg-[#2b3cff] px-4 py-2 text-xs font-black text-white min-h-[44px] inline-flex items-center hover:bg-[#1f2ed6]"
            >
              Open App
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <ParallaxLayer speed={-0.1} maxOffset={56}>
          <div className="bg-[#ffb800] text-[#111110] mx-auto max-w-3xl mb-8 border-2 border-[#111110] shadow-[6px_6px_0_#111110] p-6 sm:p-8">
            <p className="inline-flex items-center border-2 border-[#111110] bg-[#111110] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#ffb800]">
              {badge}
            </p>
            <h1 className="mt-3 font-display text-3xl font-black uppercase tracking-tight text-[#111110] sm:text-5xl">
              {title}
            </h1>
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#2d2508] font-medium">{subtitle}</p>
            <p className="mt-3 font-mono text-xs text-[#2d2508]">
              Effective {lastUpdated}, governed by Indian law (DPDP Act 2023 and IT Act 2000) and applicable global privacy rules.
            </p>
          </div>
        </ParallaxLayer>

        <article className="mx-auto max-w-3xl space-y-6 text-sm sm:text-base leading-relaxed text-[var(--t2)]">
          {children}
        </article>
      </main>

      <div className="checker-strip" aria-hidden="true" />
      <footer className="border-t-2 border-[#111110] bg-[#111110] text-[#f6f4ef]">
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 text-xs sm:px-6">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
            <div className="space-y-2">
              <Link href="/" className="group inline-flex min-h-[44px] items-center gap-2.5">
                <span className="cx-emblem-hover">
                  <AutoEmblem size={24} alt="BANTAI brand logo" />
                </span>
                <span className="font-display text-sm font-black uppercase tracking-tight text-[#ffb800] group-hover:text-white transition-colors">
                  {SITE_CONTACT.brand}
                </span>
              </Link>
              <p className="text-xs text-[#c8c1b6]">
                {SITE_CONTACT.owner} · {SITE_CONTACT.address} ·{' '}
                <a href={`mailto:${SITE_CONTACT.email}`} className="cx-footer-link inline-flex min-h-[44px] items-center font-mono font-bold text-[#ffb800]">
                  {SITE_CONTACT.email}
                </a>
              </p>
            </div>

            <nav aria-label="Footer legal links" className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium text-[#c8c1b6]">
              {LEGAL_NAV.map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="cx-footer-link inline-flex min-h-[44px] items-center hover:text-[#ffb800]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-white/15 pt-4 text-[11px] text-[#989083] sm:flex-row sm:items-center">
            <p>
              © {new Date().getFullYear()} {SITE_CONTACT.brand} ({SITE_CONTACT.owner}). Open-source modules under Apache
              2.0; brand assets and custom weights reserved.
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#c8c1b6]">
              DPDP Act 2023 · IT Act 2000
            </p>
          </div>
        </div>
      </footer>

      <BackToTopPill visible={scrolledY > 420} />
    </div>
  );
}

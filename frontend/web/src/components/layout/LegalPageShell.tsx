'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  const [hoveredHref, setHoveredHref] = useState<string>('');
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; top: number; height: number; visible: boolean }>({
    left: 0,
    width: 0,
    top: 0,
    height: 44,
    visible: false
  });

  const targetHref = hoveredHref || activePath;

  useEffect(() => {
    const syncPill = () => {
      const el = itemRefs.current[targetHref];
      if (!el || !navRef.current || el.offsetWidth === 0) {
        setPill(prev => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      setPill({
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        visible: true
      });
    };

    syncPill();
    const ro = typeof ResizeObserver !== 'undefined' && navRef.current ? new ResizeObserver(syncPill) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    window.addEventListener('resize', syncPill, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncPill);
    };
  }, [targetHref]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--t)] overflow-x-clip">
      <header className="sticky top-0 z-20 pt-2.5 pb-1.5 px-3 sm:px-6 pointer-events-none">
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--s1) 76%, transparent)',
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)'
          }}
          className="pointer-events-auto mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 rounded-2xl md:rounded-full border border-black/15 dark:border-white/[0.12] px-4 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.22)]"
        >
          <Link href="/" className="group flex items-center gap-2 min-h-[44px]">
            <span className="cx-emblem-hover">
              <AutoEmblem size={24} alt="BANTAI brand logo" />
            </span>
            <span className="font-display text-sm sm:text-base font-black tracking-tight text-[var(--t)] group-hover:text-[#ffb800] transition-colors">
              BANTAI
            </span>
          </Link>

          <nav
            ref={navRef}
            onMouseLeave={() => setHoveredHref('')}
            className="relative flex flex-wrap items-center gap-1"
            aria-label="Legal navigation"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 rounded-full bg-[#ffb800] shadow-[0_2px_10px_rgba(255,184,0,0.28)] transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
                width: `${pill.width}px`,
                height: `${pill.height}px`,
                opacity: pill.visible ? 1 : 0
              }}
            />
            {LEGAL_NAV.map(item => {
              const highlighted = item.href === targetHref;
              return (
                <Link
                  key={item.href}
                  ref={el => {
                    itemRefs.current[item.href] = el;
                  }}
                  href={item.href}
                  aria-current={item.href === activePath ? 'page' : undefined}
                  onMouseEnter={() => setHoveredHref(item.href)}
                  onFocus={() => setHoveredHref(item.href)}
                  onBlur={() => setHoveredHref('')}
                  className={`relative z-10 rounded-full px-3 py-2 text-xs font-semibold min-h-[44px] inline-flex items-center transition-colors duration-200 ${
                    highlighted ? 'text-[#111110] font-bold' : 'text-[var(--t2)] hover:text-[var(--t)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <ThemeToggle className="!rounded-full" />
            <Link
              href="/"
              className="rounded-full bg-[#ffb800] px-4 py-2 text-xs font-bold text-[#111110] min-h-[44px] inline-flex items-center hover:bg-[#ffc933] transition-colors"
            >
              Open App
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <ParallaxLayer speed={-0.08} maxOffset={40}>
          <div className="mx-auto max-w-3xl mb-8 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-9 shadow-[0_20px_56px_rgba(0,0,0,0.18)]">
            <p className="inline-flex items-center rounded-full border border-[#ffb800]/35 bg-[#ffb800]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#b45309] dark:text-[#ffb800]">
              {badge}
            </p>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[var(--t)] sm:text-5xl">
              {title}
            </h1>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--t2)]">{subtitle}</p>
            <p className="mt-4 border-t border-black/10 dark:border-white/[0.08] pt-3 font-mono text-xs text-[var(--t2)]">
              Effective {lastUpdated} · Governed by Indian law (DPDP Act 2023 &amp; IT Act 2000) and applicable global privacy rules.
            </p>
          </div>
        </ParallaxLayer>

        <article className="mx-auto max-w-3xl space-y-5 text-sm sm:text-base leading-relaxed text-[var(--t2)]">
          {children}
        </article>
      </main>

      <footer className="border-t border-white/[0.08] bg-[#0b0b0a] text-[#f6f4ef]">
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 text-xs sm:px-6">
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

          <div className="flex flex-col justify-between gap-2 border-t border-white/[0.08] pt-4 text-[11px] text-[#989083] sm:flex-row sm:items-center md:pr-24">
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

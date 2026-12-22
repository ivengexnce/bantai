'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Cookie } from 'lucide-react';
import { GA_MEASUREMENT_ID } from '../../lib/site';
import { useToast } from '../ui/ToastProvider';

const CONSENT_KEY = 'bantai_cookie_consent';

type ConsentChoice = 'all' | 'essential';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __bantaiAnalytics?: {
      consent: ConsentChoice;
      events: Array<{ name: string; path: string; ts: string }>;
      track: (name: string) => void;
    };
  }
}

function recordAnalyticsEvent(name: string, path: string, consent: ConsentChoice) {
  if (typeof window === 'undefined' || consent !== 'all') return;
  const entry = { name, path, ts: new Date().toISOString() };
  if (!window.__bantaiAnalytics) {
    window.__bantaiAnalytics = {
      consent,
      events: [],
      track: (evt: string) => recordAnalyticsEvent(evt, window.location.pathname, consent)
    };
  }
  window.__bantaiAnalytics.events = [...window.__bantaiAnalytics.events.slice(-49), entry];
  if (typeof window.gtag === 'function') {
    window.gtag('event', name, { page_path: path });
  }
}

export function CookieConsentAnalytics() {
  const pathname = usePathname();
  const { showToast } = useToast();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (saved === 'all' || saved === 'essential') {
        setChoice(saved);
      }
    } catch {
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    const onReopen = () => setChoice(null);
    window.addEventListener('bantai:open-cookie-consent', onReopen);
    return () => window.removeEventListener('bantai:open-cookie-consent', onReopen);
  }, []);

  useEffect(() => {
    if (choice !== 'all') return;

    if (GA_MEASUREMENT_ID && !document.querySelector('script[data-bantai-ga="1"]')) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag('js', new Date());
      window.gtag('config', GA_MEASUREMENT_ID, { anonymize_ip: true });

      const script = document.createElement('script');
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
      script.async = true;
      script.dataset.bantaiGa = '1';
      document.head.appendChild(script);
    }

    recordAnalyticsEvent('page_view', pathname || '/', 'all');
  }, [choice, pathname]);

  const handleSelect = (next: ConsentChoice) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
    } catch {
      // ignore
    }
    setChoice(next);
    if (next === 'all') {
      recordAnalyticsEvent('analytics_consent_granted', pathname || '/', 'all');
    }
    showToast({
      title: next === 'all' ? 'Privacy & analytics preferences saved' : 'Essential security cookies only',
      variant: 'success',
      durationMs: 2800
    });
  };

  if (!ready || choice !== null) return null;

  return (
    <aside
      role="region"
      aria-label="Cookie and analytics preferences"
      className="pointer-events-none fixed bottom-[72px] inset-x-3 sm:inset-x-4 sm:bottom-3 z-40 flex justify-center"
    >
      <div className="pointer-events-auto animate-panel-swap w-full max-w-3xl rounded-xl border-2 border-[#14110f] bg-[var(--s1)] px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[4px_4px_0_#14110f] text-xs text-[var(--t2)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Cookie size={16} className="text-[#b45309] dark:text-[#ffc619] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <p className="leading-snug text-[var(--t2)]">
              <strong className="font-bold text-[var(--t)]">Cookies:</strong> Essential{' '}
              <code className="font-mono text-[11px]">bantai_session</code> &amp;{' '}
              <code className="font-mono text-[11px]">bantai_csrf</code> stay active. Optional analytics?{' '}
              <Link href="/privacy" className="font-bold text-[var(--t)] underline">
                Privacy Policy
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelect('all')}
              className="rounded-lg bg-[#ffc619] border-2 border-[#14110f] px-3 py-2 font-black text-[#14110f] min-h-[46px] hover:bg-[#ffd754] whitespace-nowrap"
            >
              Accept Analytics
            </button>
            <button
              type="button"
              onClick={() => handleSelect('essential')}
              className="rounded-lg border-2 border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-bold text-[var(--t)] min-h-[46px] hover:bg-[var(--s2)] whitespace-nowrap"
            >
              Essential Only
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

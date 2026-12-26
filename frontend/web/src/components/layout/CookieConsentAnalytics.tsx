'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { GA_MEASUREMENT_ID } from '../../lib/site';
import { useToast } from '../ui/ToastProvider';

const CONSENT_KEY = 'bantai_cookie_consent';
const PREFS_KEY = 'bantai_cookie_prefs';

type ConsentChoice = 'all' | 'essential';

interface CookiePreferences {
  essential: true;
  analytics: boolean;
  preferences: boolean;
}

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
  const [customOpen, setCustomOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [prefsEnabled, setPrefsEnabled] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (saved === 'all' || saved === 'essential') {
        setChoice(saved);
        setAnalyticsEnabled(saved === 'all');
      }
      const rawPrefs = window.localStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as Partial<CookiePreferences>;
        if (typeof parsed.analytics === 'boolean') setAnalyticsEnabled(parsed.analytics);
        if (typeof parsed.preferences === 'boolean') setPrefsEnabled(parsed.preferences);
      }
    } catch {
      // ignore storage errors
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    const onReopen = () => {
      setCustomOpen(false);
      setChoice(null);
    };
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

  const persistConsent = (next: ConsentChoice, prefs: CookiePreferences, message: string) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
    setAnalyticsEnabled(prefs.analytics);
    setPrefsEnabled(prefs.preferences);
    setCustomOpen(false);
    setChoice(next);
    if (next === 'all') {
      recordAnalyticsEvent('analytics_consent_granted', pathname || '/', 'all');
    }
    showToast({
      title: message,
      variant: 'success',
      durationMs: 2800
    });
  };

  const handleSelect = (next: ConsentChoice) => {
    const enabled = next === 'all';
    persistConsent(
      next,
      { essential: true, analytics: enabled, preferences: enabled },
      enabled ? 'All cookies & analytics accepted' : 'Essential security cookies only'
    );
  };

  const handleSaveCustom = () => {
    const next: ConsentChoice = analyticsEnabled ? 'all' : 'essential';
    persistConsent(
      next,
      { essential: true, analytics: analyticsEnabled, preferences: prefsEnabled },
      'Cookie preferences saved'
    );
  };

  if (!ready || choice !== null) return null;

  return (
    <aside
      role="region"
      aria-label="Cookie and analytics preferences"
      className="pointer-events-none fixed bottom-[76px] inset-x-3 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[376px] z-40"
    >
      <div
        className="pointer-events-auto animate-panel-swap w-full rounded-2xl border border-black/12 dark:border-white/[0.1] bg-[#f7f4ed]/95 dark:bg-[#232426]/95 backdrop-blur-xl px-5 py-4 shadow-[0_20px_54px_rgba(0,0,0,0.22)] dark:shadow-[0_22px_60px_rgba(0,0,0,0.62)] text-[var(--t)]"
      >
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--t)]">Cookie settings</h2>
        <p className="mt-2 text-[13px] leading-[1.48] text-[var(--t2)]">
          We use cookies to keep your session secure, analyze site usage, and save your local workspace
          preferences. You can read our Cookie Policy{' '}
          <Link href="/privacy" className="underline underline-offset-2 text-[var(--t)] hover:opacity-80">
            here
          </Link>
          .
        </p>

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            aria-expanded={customOpen}
            onClick={() => setCustomOpen(prev => !prev)}
            className="w-full flex items-center justify-center gap-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.12] hover:bg-black/[0.11] dark:hover:bg-white/[0.17] px-4 py-2 text-[13px] font-medium text-[var(--t)] min-h-[46px] transition-colors"
          >
            <span>Customize cookie settings</span>
            {customOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>

          {customOpen && (
            <div className="rounded-xl border border-black/10 dark:border-white/[0.08] bg-black/[0.03] dark:bg-white/[0.04] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 py-1">
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--t)]">Essential security</div>
                  <div className="text-[11px] text-[var(--t2)]">Session &amp; CSRF protection</div>
                </div>
                <span className="shrink-0 rounded-full bg-black/[0.06] dark:bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[var(--t2)]">
                  Always on
                </span>
              </div>

              {[
                {
                  id: 'analytics',
                  label: 'Analytics',
                  desc: 'Privacy-safe page performance',
                  ariaLabel: 'Toggle analytics cookies',
                  checked: analyticsEnabled,
                  onToggle: () => setAnalyticsEnabled(v => !v)
                },
                {
                  id: 'preferences',
                  label: 'Local preferences',
                  desc: 'Theme & workspace layout',
                  ariaLabel: 'Toggle local preference storage',
                  checked: prefsEnabled,
                  onToggle: () => setPrefsEnabled(v => !v)
                }
              ].map(item => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 border-t border-black/8 dark:border-white/[0.07] pt-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--t)]">{item.label}</div>
                    <div className="text-[11px] text-[var(--t2)]">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.checked}
                    aria-label={item.ariaLabel}
                    onClick={item.onToggle}
                    className="shrink-0 inline-flex items-center justify-center min-h-[46px] px-1"
                  >
                    <span
                      className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${
                        item.checked ? 'bg-[#141414] dark:bg-[#f4f4f5]' : 'bg-black/20 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-[#141414] transition-transform ${
                          item.checked ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={handleSaveCustom}
                className="w-full rounded-full border border-black/15 dark:border-white/[0.14] bg-transparent hover:bg-black/[0.06] dark:hover:bg-white/[0.08] px-3 py-2 text-[12px] font-semibold text-[var(--t)] min-h-[46px] transition-colors"
              >
                Save preferences
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSelect('essential')}
              className="rounded-full bg-black/[0.07] dark:bg-white/[0.12] hover:bg-black/[0.11] dark:hover:bg-white/[0.17] px-3 py-2 text-[12px] sm:text-[13px] font-medium text-[var(--t)] min-h-[46px] leading-tight transition-colors"
            >
              Reject all cookies
            </button>
            <button
              type="button"
              onClick={() => handleSelect('all')}
              className="rounded-full bg-[#141414] hover:bg-[#262626] text-white dark:bg-[#f4f4f5] dark:hover:bg-white dark:text-[#141414] px-3 py-2 text-[12px] sm:text-[13px] font-semibold min-h-[46px] leading-tight transition-colors"
            >
              Accept all cookies
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

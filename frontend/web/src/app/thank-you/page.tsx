import type { Metadata } from 'next';
import Link from 'next/link';
import { AutoEmblem } from '../../components/auto/AutoEmblem';
import { SITE_CONTACT } from '../../lib/site';

export const metadata: Metadata = {
  title: 'Thank You & Onboarding',
  description:
    'Your BANTAI account is ready. Review your encrypted MongoDB UID setup, Phone OTP/MFA tips, and launch the workspace.',
  alternates: { canonical: '/thank-you' }
};

export default function ThankYouPage() {
  return (
    <main id="main-content" className="flex min-h-screen flex-col justify-center bg-[var(--bg)] text-[var(--t)] overflow-x-clip px-4 py-12">
      <section className="mx-auto w-full max-w-xl">
        <div className="rounded-2xl border border-black/15 dark:border-white/[0.1] bg-[var(--s1)] p-6 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.3)] space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-black/10 dark:border-white/15 bg-[var(--bg)]">
              <AutoEmblem variant="full" size={44} alt="BANTAI brand logo" className="border-0" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#ffb800]">
                Onboarding Complete
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--t)]">
                Your BANTAI UID is ready
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-black/10 dark:border-white/[0.08] bg-[var(--bg)] p-3 text-[11px] font-semibold">
            <div className="flex items-center gap-1.5 text-[#059669] dark:text-[#3ce8a6]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10b981]/20 text-[#059669] dark:text-[#3ce8a6] font-mono text-[10px]">
                ✓
              </span>
              <span>UID Created</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#059669] dark:text-[#3ce8a6]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10b981]/20 text-[#059669] dark:text-[#3ce8a6] font-mono text-[10px]">
                ✓
              </span>
              <span>Store Linked</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#b45309] dark:text-[#ffb800]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ffb800] text-[#111110] font-mono text-[10px] font-bold">
                3
              </span>
              <span>Start Chatting</span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[var(--t2)]">
            Welcome to BANTAI. Your isolated AI workspace connects your immutable MongoDB{' '}
            <code className="font-mono text-xs font-semibold text-[var(--t)]">userId</code> UID to Cloud Firestore and
            local Ollama inference (<code className="font-mono text-xs font-semibold text-[var(--t)]">BANTAI Lite</code>{' '}
            and <code className="font-mono text-xs font-semibold text-[var(--t)]">BANTAI Pro</code>).
          </p>

          <ul className="space-y-2 rounded-xl border border-black/10 dark:border-white/[0.08] bg-[var(--bg)] p-4 text-xs text-[var(--t2)]">
            <li>Enable TOTP Two-Factor Auth in Settings for extra login and high-risk tool protection.</li>
            <li>Verify your Phone OTP and AES-256 encrypted contact profile anytime from Settings.</li>
            <li>
              Review{' '}
              <Link href="/privacy" className="font-semibold text-[var(--t)] underline">
                Privacy Policy
              </Link>
              ,{' '}
              <Link href="/terms" className="font-semibold text-[var(--t)] underline">
                Terms
              </Link>
              , and{' '}
              <Link href="/data-deletion" className="font-semibold text-[var(--t)] underline">
                Data Deletion
              </Link>
              .
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffb800] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#111110] hover:bg-[#ffc933] transition-colors"
            >
              Open BANTAI Workspace
            </Link>
            <Link
              href="/ownership"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--bg)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800] transition-colors"
            >
              Ownership &amp; Licensing
            </Link>
          </div>

          <p className="border-t border-black/10 dark:border-white/[0.08] pt-4 font-mono text-[11px] text-[var(--t2)]">
            Contact: {SITE_CONTACT.owner}, {SITE_CONTACT.address}, {SITE_CONTACT.email}
          </p>
        </div>
      </section>
    </main>
  );
}

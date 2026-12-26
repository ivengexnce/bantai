import type { Metadata } from 'next';
import Link from 'next/link';
import { AutoEmblem } from '../components/auto/AutoEmblem';

export const metadata: Metadata = {
  title: 'Page Not Found (404)',
  description: 'The requested BANTAI page could not be found. Return to the BANTAI AI workbench.',
  robots: { index: false, follow: true }
};

export default function NotFound() {
  return (
    <main id="main-content" className="flex min-h-screen flex-col justify-center bg-[var(--bg)] text-[var(--t)] overflow-x-clip px-4 py-12">
      <section className="mx-auto w-full max-w-lg">
        <div className="rounded-2xl border border-black/15 dark:border-white/[0.1] bg-[var(--s1)] p-8 text-center shadow-[0_24px_64px_rgba(0,0,0,0.3)]">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-black/10 dark:border-white/15 bg-[var(--bg)]">
            <AutoEmblem variant="full" size={52} alt="BANTAI brand logo" className="border-0" />
          </div>

          <p className="inline-block rounded-full border border-[#ffb800]/40 bg-[#ffb800]/12 px-3.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#b45309] dark:text-[#ffb800]">
            404 · Not Found
          </p>

          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[var(--t)]">
            Page not found
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-[var(--t2)]">
            This route does not exist or may have moved to another section of BANTAI.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffb800] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#111110] hover:bg-[#ffc933] transition-colors"
            >
              Open BANTAI Workspace
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-black/15 dark:border-white/15 bg-[var(--bg)] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--t)] hover:border-[#ffb800] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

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
    <main id="main-content" className="block-yellow flex min-h-screen flex-col justify-between overflow-x-clip">
      <div className="checker-strip" aria-hidden="true" />
      <section className="mx-auto my-auto w-full max-w-lg px-4 py-12">
        <div className="border-2 border-[#111110] bg-[#fbf9f3] p-8 text-center text-[#111110] shadow-[6px_6px_0_#111110]">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-xl border-2 border-[#14110f] bg-[#ffffff]">
            <AutoEmblem variant="full" size={56} alt="BANTAI brand logo" className="border-0" />
          </div>

          <p className="inline-block border-2 border-[#14110f] bg-[#14110f] px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#ffc619]">
            Meter Down 404
          </p>

          <h1 className="mt-4 font-display text-3xl font-black tracking-tight text-[#14110f]">
            Page not found
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-[#484239] font-medium">
            Galat gali aa gaye — yeh page exist nahi karta ya move ho chuka hai.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="cx-btn inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-[#14110f] bg-[#2b3cff] px-5 py-2.5 text-sm font-black text-white shadow-[3px_3px_0_#14110f] hover:bg-[#1f2ed6]"
            >
              Open BANTAI Workspace
            </Link>
            <Link
              href="/login"
              className="cx-btn inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-[#14110f] bg-[#f6f4ef] px-4 py-2.5 text-xs font-bold text-[#14110f] hover:bg-[#ffc619]"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>
      <div className="checker-strip" aria-hidden="true" />
    </main>
  );
}

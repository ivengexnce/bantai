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
    <main id="main-content" className="block-mint flex min-h-screen flex-col justify-between overflow-x-clip">
      <div className="checker-strip" aria-hidden="true" />
      <section className="mx-auto my-auto w-full max-w-xl px-4 py-12">
        <div className="border-2 border-[#111110] bg-[#fbf9f3] p-6 sm:p-8 text-[#111110] shadow-[6px_6px_0_#111110] space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#14110f] bg-[#ffffff]">
              <AutoEmblem variant="full" size={48} alt="BANTAI brand logo" className="border-0" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-[#14110f]">
                Your BANTAI UID is ready
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-lg border-2 border-[#14110f] bg-[#f6f4ef] p-3 text-[11px] font-bold text-[#14110f]">
            <div className="flex items-center gap-1.5 text-[#065f46]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10b981] text-[#14110f] font-mono text-[10px]">
                ✓
              </span>
              <span>UID Created</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#065f46]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10b981] text-[#14110f] font-mono text-[10px]">
                ✓
              </span>
              <span>Store Linked</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#2b3cff]">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ffc619] border border-[#14110f] text-[#14110f] font-mono text-[10px]">
                3
              </span>
              <span>Start Chatting</span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#24201c] font-medium">
            Shukriya. Your isolated AI workspace connects your immutable MongoDB{' '}
            <code className="font-mono text-xs font-bold">userId</code> UID to Cloud Firestore and local Ollama
            inference (<code className="font-mono text-xs font-bold">BANTAI Lite</code> and{' '}
            <code className="font-mono text-xs font-bold">BANTAI Pro</code>).
          </p>

          <ul className="space-y-2 rounded-lg border-2 border-[#14110f] bg-[#f6f4ef] p-4 text-xs text-[#14110f] font-medium">
            <li>Enable TOTP Two-Factor Auth in Settings for extra login and high-risk tool protection.</li>
            <li>Verify your Phone OTP and AES-256 encrypted contact profile anytime from Settings.</li>
            <li>
              Review{' '}
              <Link href="/privacy" className="font-bold underline">
                Privacy Policy
              </Link>
              ,{' '}
              <Link href="/terms" className="font-bold underline">
                Terms
              </Link>
              , and{' '}
              <Link href="/data-deletion" className="font-bold underline">
                Data Deletion
              </Link>
              .
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-[#14110f] bg-[#2b3cff] px-5 py-2.5 text-sm font-black text-white shadow-[3px_3px_0_#14110f] hover:bg-[#1f2ed6]"
            >
              Open BANTAI Workspace
            </Link>
            <Link
              href="/ownership"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-[#14110f] bg-[#f6f4ef] px-4 py-2.5 text-xs font-bold text-[#14110f] hover:bg-[#ffc619]"
            >
              Ownership &amp; Licensing
            </Link>
          </div>

          <p className="border-t-2 border-[#14110f]/20 pt-4 font-mono text-[11px] text-[#484239]">
            Contact: {SITE_CONTACT.owner}, {SITE_CONTACT.address}, {SITE_CONTACT.email}
          </p>
        </div>
      </section>
      <div className="checker-strip" aria-hidden="true" />
    </main>
  );
}

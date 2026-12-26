import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageShell } from '../../components/layout/LegalPageShell';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description:
    'Terms governing access to BANTAI Web & Android apps, user responsibilities, BANTAI intellectual property ownership, and Indian governing law.',
  alternates: { canonical: '/terms' }
};

export default function TermsPage() {
  return (
    <LegalPageShell
      badge="Legal · Service Agreement"
      title="Terms & Conditions"
      subtitle="Rules governing your use of the BANTAI Web Console, Backend API, Android APK, and local AI assistant workflows."
      lastUpdated="December 18, 2026"
      activePath="/terms"
    >
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">1. Acceptance &amp; Eligibility</h2>
        <p>
          By creating an account, signing in with Google or Phone OTP, or accessing BANTAI, you agree to these Terms and
          our{' '}
          <Link href="/privacy" className="font-bold text-[#92400e] dark:text-[#ffb800] underline">
            Privacy Policy
          </Link>
          . You must be at least 18 years old (or possess verifiable parent/guardian consent in compliance with Section 9
          of India&apos;s DPDP Act, 2023) and legally capable of entering into a binding agreement under the Indian
          Contract Act, 1872.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">2. Accounts, Credentials &amp; Security</h2>
        <p>
          You are responsible for safeguarding your login password, TOTP MFA authenticator codes, one-time recovery
          codes, and any self-hosted deployment keys (<code className="font-mono text-xs">JWT_SECRET</code>,{' '}
          <code className="font-mono text-xs">PII_ENCRYPTION_KEY</code>, database credentials). Review our{' '}
          <Link href="/security" className="font-bold text-[#92400e] dark:text-[#ffb800] underline">
            Security Architecture
          </Link>{' '}
          page for technical safeguards and disclose any unauthorized access promptly.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">3. BANTAI Ownership, Open-Source &amp; User Content Rights</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="text-[var(--t)]">BANTAI Platform &amp; Brand Ownership:</strong> Source code licensed
            openly under <strong className="text-[#92400e] dark:text-[#ffb800]">Apache License 2.0</strong> retains
            copyright notice in favor of <strong className="text-[var(--t)]">Meet Maru / BANTAI</strong>. The &ldquo;BANTAI&rdquo; name,
            &ldquo;Apna Model. Apna Dimaag. Apna AI.&rdquo; tagline, Kaali-Peeli UI graphics, custom training datasets,
            and fine-tuned adapter artifacts (<code className="font-mono text-xs">bantai_v1</code>) remain protected
            proprietary/brand assets as detailed on our{' '}
            <Link href="/ownership" className="font-bold text-[#92400e] dark:text-[#ffb800] underline">
              Ownership &amp; Licensing
            </Link>{' '}
            page.
          </li>
          <li>
            <strong className="text-[var(--t)]">Your Content &amp; Outputs:</strong> You retain 100% ownership of all
            prompts, uploaded PDFs/notes, tasks, and AI outputs generated inside your account UID. BANTAI claims no
            ownership over your private workspace content.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">4. AI Limitations &amp; Human-in-the-Loop Execution</h2>
        <p>
          Local AI models (<code className="font-mono text-xs">BANTAI Lite</code>,{' '}
          <code className="font-mono text-xs">BANTAI Pro</code>, and fallback engines) are probabilistic tools that may
          produce errors or incomplete suggestions. Outputs do not constitute certified legal, medical, financial, or
          safety-critical advice. High-risk agent actions (such as sandboxed JavaScript execution or outgoing emails)
          require explicit human approval and, when enabled, TOTP verification; you remain solely responsible for any
          approved execution or external dispatch.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">5. Prohibited Uses &amp; Enforcement</h2>
        <p>
          You agree not to use BANTAI to generate malware, conduct unauthorized network intrusion, violate Indian
          Information Technology Act rules, bypass authentication/CSRF/rate limits, probe cross-user UIDs, or
          redistribute rebranded clones infringing BANTAI trademarks. We reserve the right to suspend accounts violating
          these Terms or abusing hosted endpoints.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">6. Disclaimer, Liability Cap &amp; Governing Law</h2>
        <p>
          THE PLATFORM IS PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE&rdquo; WITHOUT WARRANTIES OF ANY KIND,
          CONSISTENT WITH SECTION 7–8 OF THE APACHE 2.0 LICENSE. To the maximum extent permitted by law, BANTAI and its
          contributors are not liable for indirect, incidental, or consequential damages or data loss resulting from
          misconfigured self-hosted infrastructure. These Terms are governed by the{' '}
          <strong className="text-[var(--t)]">laws of India</strong>, with exclusive jurisdiction vested in the competent
          courts in <strong className="text-[var(--t)]">Mumbai, Maharashtra, India</strong>.
        </p>
      </section>
    </LegalPageShell>
  );
}

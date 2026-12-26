import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageShell } from '../../components/layout/LegalPageShell';
import { SITE_CONTACT } from '../../lib/site';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How BANTAI collects, encrypts, isolates, and deletes personal data under India DPDP Act 2023, IT Act 2000, GDPR, and Google OAuth Limited Use.',
  alternates: { canonical: '/privacy' }
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      badge="Legal · Data Fiduciary Notice"
      title="Privacy Policy"
      subtitle="Transparent explanation of what personal data BANTAI stores in MongoDB, how your workspace data is isolated by UID in Firestore, and how local AI inference protects your prompts."
      lastUpdated="December 18, 2026"
      activePath="/privacy"
    >
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">1. Data Fiduciary &amp; Scope</h2>
        <p>
          BANTAI (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;platform&rdquo;), developed and operated by{' '}
          <strong className="text-[var(--t)]">Meet Maru</strong>, processes personal data in accordance with the{' '}
          <strong className="text-[var(--t)]">Digital Personal Data Protection Act, 2023 (DPDP Act, India)</strong>, the{' '}
          <strong className="text-[var(--t)]">Information Technology Act, 2000</strong> and SPDI Rules, and applicable
          principles of the EU/UK GDPR for international users across our Web console and Android application (
          <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">ai.bantai.app</code>).
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-3">
        <h2 className="text-base font-bold text-[var(--t)]">2. Strict Dual-Database Architecture (What We Collect &amp; Where)</h2>
        <p>
          BANTAI physically separates your account identity from your AI conversations using an immutable{' '}
          <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">userId</code> (UID):
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="text-[var(--t)]">Identity &amp; Encrypted PII Partition (MongoDB):</strong> Stores your
            immutable UID, display name, username, email address, bcrypt-hashed password (optional when signing in via
            Google or Phone OTP, or set anytime from Settings), optional gender/sex selection, preferences, consent
            flags, Google OAuth subject ID and avatar URL (when signing in via Google), plus optional{' '}
            <strong className="text-[var(--t)]">phone number</strong> encrypted at rest with{' '}
            <strong className="text-[#92400e] dark:text-[#ffb800]">AES-256-GCM</strong>. Chat transcripts are technically
            blocked from this database.
          </li>
          <li>
            <strong className="text-[var(--t)]">Conversation &amp; Workspace Partition (Cloud Firestore / Isolated Local Store):</strong>{' '}
            Stores your chat conversations, messages, personal memory summaries (managed by{' '}
            <code className="font-mono text-xs">PersonalMemoryService</code>), tasks, reminders, uploaded RAG knowledge
            documents, and calendar/email drafts—strictly tagged and access-controlled by your UID.
          </li>
          <li>
            <strong className="text-[var(--t)]">Security &amp; Ephemeral State Store (Redis / State Store):</strong>{' '}
            Stores revoked JWT identifiers (<code className="font-mono text-xs">revoked_jti</code>), MFA setup
            challenges, password-reset verification hashes, and tool audit metadata with automatic expiry.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">3. Local AI Inference &amp; Google OAuth Limited Use</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="text-[var(--t)]">Zero Third-Party LLM Training Egress:</strong> Your prompts run locally on
            configured self-hosted Ollama weights (
            <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">BANTAI Lite</code> /{' '}
            <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">BANTAI Pro</code>) or the deterministic
            offline engine. BANTAI does not forward prompts to OpenAI, Anthropic, or Gemini cloud inference APIs.
          </li>
          <li>
            <strong className="text-[var(--t)]">Google API User Data Limited Use:</strong> If you choose &ldquo;Continue
            with Google&rdquo;, BANTAI only verifies your Google ID token (<code className="font-mono text-xs">email</code>,{' '}
            <code className="font-mono text-xs">name</code>, <code className="font-mono text-xs">sub</code>,{' '}
            <code className="font-mono text-xs">picture</code>) to authenticate or link your account UID. We do not sell
            Google user data, use it for advertising, or share it with third-party data brokers.
          </li>
          <li>
            <strong className="text-[var(--t)]">Opt-In Improvement Consent:</strong> Continuous improvement flags (such
            as <code className="font-mono text-xs">crossUserTrainingOptIn</code>) default to{' '}
            <strong className="text-[var(--t)]">false</strong>. If you explicitly opt in from Settings, personal
            identifiers (emails, phones, tokens) are automatically redacted prior to export, and disabling consent
            purges queued learning buffers.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">4. Essential Cookies, Analytics &amp; Mobile Permissions</h2>
        <p>
          Web sessions rely strictly on essential security cookies:{' '}
          <code className="font-mono text-xs">bantai_session</code> (<code className="font-mono text-xs">HttpOnly</code>{' '}
          authentication cookie) and <code className="font-mono text-xs">bantai_csrf</code> (anti-CSRF double-submit
          protection). Optional privacy-safe analytics only activate if you choose &ldquo;Accept all cookies&rdquo; (or
          enable analytics under &ldquo;Customize cookie settings&rdquo;), and can be updated anytime from Settings. The
          Android app requests only{' '}
          <code className="font-mono text-xs">INTERNET</code> permission. Full safeguards are detailed on our{' '}
          <Link href="/security" className="font-bold text-[#92400e] dark:text-[#ffb800] underline">
            Security Architecture
          </Link>{' '}
          page.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">5. Your Rights &amp; Grievance Redressal (DPDP Act &amp; GDPR)</h2>
        <p>
          Under India&apos;s DPDP Act 2023 and GDPR, you have the right to access and update your personal details (
          <strong className="text-[var(--t)]">Settings → Identity &amp; Personal Profile</strong>), withdraw consent at any
          time, and permanently erase your account and all linked UID workspace records via our{' '}
          <Link href="/data-deletion" className="font-bold text-[#92400e] dark:text-[#ffb800] underline">
            Data Deletion Policy
          </Link>
          .
        </p>
        <p className="font-mono text-xs text-[var(--t2)]">
          Grievance Officer / Privacy Contact:{' '}
          <a href={`mailto:${SITE_CONTACT.email}`} className="font-bold underline text-[#92400e] dark:text-[#ffb800]">
            {SITE_CONTACT.email}
          </a>{' '}
          · Maintainer: {SITE_CONTACT.owner} (github.com/ivengexnce/bantai)
        </p>
      </section>
    </LegalPageShell>
  );
}

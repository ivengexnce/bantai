import type { Metadata } from 'next';
import { LegalPageShell } from '../../components/layout/LegalPageShell';
import { SITE_CONTACT } from '../../lib/site';

export const metadata: Metadata = {
  title: 'Data Deletion & Retention Policy',
  description:
    'Step-by-step instructions to erase your BANTAI MongoDB UID, encrypted PII, and Cloud Firestore workspace data under DPDP Act 2023 and GDPR.',
  alternates: { canonical: '/data-deletion' }
};

export default function DataDeletionPage() {
  return (
    <LegalPageShell
      badge="Legal · Erasure & Retention"
      title="Data Deletion & Retention Policy"
      subtitle="How long BANTAI retains account and workspace records, and how to trigger complete UID-wide erasure across MongoDB and Firebase Cloud Firestore."
      lastUpdated="December 18, 2026"
      activePath="/data-deletion"
    >
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-3">
        <h2 className="text-base font-bold text-[var(--t)]">1. Instant Self-Service Account &amp; Data Wipe</h2>
        <p>You can permanently erase your entire account directly inside the BANTAI Web or Android app:</p>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Sign in to BANTAI and open <strong className="text-[var(--t)]">Settings</strong>.</li>
          <li>Open <strong className="text-[var(--t)]">Privacy &amp; Account Deletion</strong>.</li>
          <li>Type <code className="font-mono text-xs font-bold text-[#92400e] dark:text-[#ffb800]">DELETE</code> and click <strong className="text-[var(--t)]">Delete Account Forever</strong> (invokes <code className="font-mono text-xs">DELETE /api/assistant/wipe-data</code>).</li>
        </ol>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-3">
        <h2 className="text-base font-bold text-[var(--t)]">2. What Gets Permanently Destroyed</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="text-[var(--t)]">MongoDB Identity Record:</strong> Your immutable{' '}
            <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">userId</code> (UID), email, username,
            bcrypt credentials, Google OAuth link, <code className="font-mono text-xs">sex</code>, preferences, consent
            flags, and encrypted <code className="font-mono text-xs">phone</code> fields.
          </li>
          <li>
            <strong className="text-[var(--t)]">Cloud Firestore Workspace Collections:</strong> Every document matching your
            UID across <code className="font-mono text-xs">conversations</code>,{' '}
            <code className="font-mono text-xs">messages</code>, <code className="font-mono text-xs">tasks</code>,{' '}
            <code className="font-mono text-xs">reminders</code>, <code className="font-mono text-xs">memories</code>,{' '}
            <code className="font-mono text-xs">calendar</code>, <code className="font-mono text-xs">emails</code>, and{' '}
            <code className="font-mono text-xs">knowledge</code> (uploaded RAG documents).
          </li>
          <li>
            <strong className="text-[var(--t)]">Active Sessions &amp; Learning Buffers:</strong> Pending user learning
            buffers are purged and active JWT sessions / cookies are immediately revoked.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-3">
        <h2 className="text-base font-bold text-[var(--t)]">3. Retention Schedule</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-[var(--line)] text-[#92400e] dark:text-[#ffb800] font-mono">
                <th className="py-2 pr-4">Data Category</th>
                <th className="py-2 pr-4">Storage Partition</th>
                <th className="py-2">Retention Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[var(--t)]">Profile, UID &amp; Encrypted PII</td>
                <td className="py-2.5 pr-4">MongoDB</td>
                <td className="py-2.5">Until account deletion or manual edit</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[var(--t)]">Chats, Notes, Tasks &amp; RAG Docs</td>
                <td className="py-2.5 pr-4">Cloud Firestore (by UID)</td>
                <td className="py-2.5">Until deleted by user or full wipe</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[var(--t)]">Revoked JTIs, MFA &amp; Reset Tokens</td>
                <td className="py-2.5 pr-4">Redis / State Store</td>
                <td className="py-2.5">Short security TTL / token expiry only</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-[var(--t)]">Unreferenced Low-Confidence Notes</td>
                <td className="py-2.5 pr-4">PersonalMemoryService</td>
                <td className="py-2.5">Auto-archived below 0.25 confidence</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">4. Offline / Locked-Out Deletion Requests</h2>
        <p>
          If you signed in with Google OAuth or lost access to your authenticator/password and want your UID erased,
          email{' '}
          <a href={`mailto:${SITE_CONTACT.email}`} className="font-mono text-xs font-bold text-[#92400e] dark:text-[#ffb800] underline">
            {SITE_CONTACT.email}
          </a>{' '}
          from your registered email address with subject <code className="font-mono text-xs">DPDP / Account Deletion Request</code>. Verified
          requests are fulfilled within 7 business days (within statutory timelines under India&apos;s DPDP Act, 2023).
        </p>
      </section>
    </LegalPageShell>
  );
}

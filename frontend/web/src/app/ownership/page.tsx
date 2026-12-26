import type { Metadata } from 'next';
import { LegalPageShell } from '../../components/layout/LegalPageShell';

export const metadata: Metadata = {
  title: 'BANTAI Ownership, Licensing & Acceptable Use',
  description:
    'Intellectual property ownership boundaries for BANTAI open-source code (Apache 2.0), BANTAI brand & custom weights, third-party models, and user outputs.',
  alternates: { canonical: '/ownership' }
};

export default function OwnershipPage() {
  return (
    <LegalPageShell
      badge="Legal · IP & Acceptable Use"
      title="BANTAI Ownership, Licensing & Acceptable Use"
      subtitle="Clear ownership boundaries separating open-source platform code, BANTAI brand & custom model artifacts, upstream base weights, and user-owned data."
      lastUpdated="December 18, 2026"
      activePath="/ownership"
    >
      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">1. Open-Source Platform Code (Apache License 2.0)</h2>
        <p>
          Unless stated otherwise in specific subdirectories, the BANTAI monorepo software packages (
          <code className="font-mono text-xs">@bantai/web</code>, <code className="font-mono text-xs">@bantai/backend</code>,{' '}
          <code className="font-mono text-xs">@bantai/shared</code>, and{' '}
          <code className="font-mono text-xs">@bantai/mobile</code>) are copyright <strong className="text-[var(--t)]">Meet Maru</strong>{' '}
          and distributed under the <strong className="text-[#92400e] dark:text-[#ffb800]">Apache License, Version 2.0</strong>. Forks or
          redistributions must preserve copyright notices, license text, and attribution.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">2. BANTAI Trademarks, Brand Identity &amp; Custom Weights</h2>
        <p>
          Consistent with Section 6 of the Apache 2.0 License, open-source code licensing does{' '}
          <strong className="text-[var(--t)]">not</strong> transfer trademark or brand rights. Ownership of the following
          remains reserved by <strong className="text-[var(--t)]">Meet Maru / BANTAI</strong>:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>The <strong className="text-[var(--t)]">BANTAI</strong> name, tagline (&ldquo;Apna Model. Apna Dimaag. Apna AI.&rdquo;), Kaali-Peeli emblem artwork, and official domain/app package identities (<code className="font-mono text-xs">ai.bantai.app</code>).</li>
          <li>Curated calibration datasets (<code className="font-mono text-xs">training/datasets/bantai_dataset.jsonl</code>) and custom fine-tuned LoRA adapter checkpoints (<code className="font-mono text-xs">models/adapters/bantai_v1</code>).</li>
          <li>Hosted SaaS/deployment configurations must not pass themselves off as official BANTAI endorsements without written permission.</li>
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">3. Upstream Foundation Models &amp; Third-Party Components</h2>
        <p>
          Local runtime models <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">BANTAI Lite</code> (base{' '}
          <code className="font-mono text-xs">qwen2.5:3b</code>) and{' '}
          <code className="font-mono text-xs text-[#92400e] dark:text-[#ffb800]">BANTAI Pro</code> (base{' '}
          <code className="font-mono text-xs">qwen2.5:7b</code>) build upon Apache 2.0 upstream open weights served
          through Ollama. Third-party dependencies (Next.js, React Native, Expo, Express, MongoDB driver, Firebase Admin
          SDK) remain governed by their respective open-source licenses.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">4. Your Inputs, Uploaded Knowledge &amp; Generated Outputs</h2>
        <p>
          You retain full ownership and intellectual property rights over prompts you write, PDFs/notes uploaded to your
          RAG workspace, tasks, and model responses generated for your UID. BANTAI imposes zero commercial restrictions on
          outputs you produce locally.
        </p>
      </section>

      <section className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-7 space-y-2.5">
        <h2 className="text-base font-bold text-[var(--t)]">5. Acceptable Use Policy (AUP)</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>No unlawful surveillance, CSAM, malware synthesis, phishing, fraud, or defamation prohibited under the IT Act, 2000 and Indian Penal Code / Bharatiya Nyaya Sanhita.</li>
          <li>No probing authentication boundaries, CSRF controls, sandboxed JS evaluators, or cross-UID Firestore isolation rules.</li>
          <li>Automated scraping or denial-of-service floods against hosted BANTAI APIs are strictly prohibited.</li>
        </ul>
      </section>
    </LegalPageShell>
  );
}

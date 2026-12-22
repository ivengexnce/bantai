import type { Metadata } from 'next';
import './globals.css';
import './cinematic.css';
import { AppProvider } from '../context/AppContext';
import { ToastProvider } from '../components/ui/ToastProvider';
import { CookieConsentAnalytics } from '../components/layout/CookieConsentAnalytics';
import { SITE_URL } from '../lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'BANTAI — Apna Model. Apna Dimaag. Apna AI.',
    template: '%s · BANTAI'
  },
  description:
    'Local-first, private AI workbench for reasoning, coding, RAG knowledge search, and bilingual productivity on Web and Android.',
  openGraph: {
    type: 'website',
    siteName: 'BANTAI',
    title: 'BANTAI — Private Local-First AI Workbench',
    description:
      'Self-hosted AI workbench with Google & Phone OTP login, AES-256 encrypted MongoDB UID identity, and isolated Firestore conversations.',
    url: SITE_URL
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BANTAI — Private Local-First AI Workbench',
    description: 'Apna Model. Apna Dimaag. Apna AI. Zero third-party LLM egress.'
  }
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" data-theme="dark">
      <body className="bg-[var(--bg)] text-[var(--t)] min-h-screen antialiased selection:bg-[#ffc619] selection:text-[#14110f]">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AppProvider>
          <ToastProvider>
            {children}
            <CookieConsentAnalytics />
          </ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}

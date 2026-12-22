import type { Metadata } from 'next';
import { HomeApp } from '../components/HomeApp';

export const metadata: Metadata = {
  title: 'BANTAI — Private Local-First AI Workbench',
  description:
    'Chat, RAG knowledge search, and human-approved AI workflows powered locally by BANTAI Lite & Pro with Google, Email, and Phone OTP auth.',
  alternates: { canonical: '/' }
};

export default function HomePage() {
  return <HomeApp />;
}

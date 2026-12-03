import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '../context/AppContext';

export const metadata: Metadata = {
  title: 'BANTAI — Apna Model. Apna Dimaag. Apna AI.',
  description: 'Local-first, private AI workbench for reasoning, coding, and bilingual productivity.'
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0a0a0f] text-[#f4f1ea] min-h-screen antialiased selection:bg-[#f0b232] selection:text-[#0a0a0f] font-sans">
        <AppProvider>
          {children}
        </AppProvider>
      </body>
    </html>
  );
}

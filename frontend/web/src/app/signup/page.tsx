import type { Metadata } from 'next';
import { AuthScreen } from '../../components/auth/AuthScreen';

export const metadata: Metadata = {
  title: 'Create Account',
  description:
    'Create an encrypted BANTAI MongoDB UID and isolated Cloud Firestore workspace for local Ollama AI chat.',
  alternates: { canonical: '/signup' }
};

export default function SignupPage() {
  return <AuthScreen defaultMode="signup" />;
}

import type { Metadata } from 'next';
import { AuthScreen } from '../../components/auth/AuthScreen';

export const metadata: Metadata = {
  title: 'Authentication Portal',
  description:
    'Authenticate with BANTAI via Email/Password, Phone OTP, Google OAuth, or TOTP recovery.',
  alternates: { canonical: '/auth' }
};

export default function AuthPage() {
  return <AuthScreen defaultMode="login" />;
}

import type { Metadata } from 'next';
import { AuthScreen } from '../../components/auth/AuthScreen';

export const metadata: Metadata = {
  title: 'Sign In',
  description:
    'Sign in to your BANTAI AI UID using Email/Password, Phone SMS OTP, Google OAuth, or Authenticator 2FA.',
  alternates: { canonical: '/login' }
};

export default function LoginPage() {
  return <AuthScreen defaultMode="login" />;
}

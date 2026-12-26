'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
  AtSign,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  Phone,
  Loader2,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  ChevronDown
} from 'lucide-react';
import { UserSex } from '@bantai/shared';
import { api } from '../../lib/api';
import { SITE_CONTACT } from '../../lib/site';
import { useApp } from '../../context/AppContext';
import { AutoEmblem } from '../auto/AutoEmblem';
import { ThemeToggle } from '../layout/ThemeToggle';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';

export type AuthMode = 'login' | 'signup' | 'phone' | 'forgot';
type AuthField = 'name' | 'username' | 'email' | 'password' | 'phone';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (res: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function evaluatePasswordStrength(pw: string): { label: string; score: number; hint: string } {
  if (!pw) return { label: 'Empty', score: 0, hint: 'Minimum 8 characters (letters + digits)' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: 'Weak', score, hint: 'Add length (8+) and mix letters with numbers' };
  if (score === 2) return { label: 'Fair', score, hint: 'Add uppercase letters or numbers to strengthen' };
  if (score === 3) return { label: 'Strong', score, hint: 'Strong password for your UID' };
  return { label: 'Very Strong', score, hint: 'Excellent passphrase strength' };
}

export function AuthScreen({ defaultMode = 'login' }: { defaultMode?: AuthMode }) {
  const router = useRouter();
  const { user, isLoadingUser, setUser, setActiveView, localWorkstationAvailable, googleClientId, startDemoProfile } = useApp();

  const [mode, setMode] = useState<AuthMode>(defaultMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneChallengeId, setPhoneChallengeId] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneResendSeconds, setPhoneResendSeconds] = useState(0);
  const [sex, setSex] = useState<UserSex>('prefer_not_to_say');
  const [showOptionalSignup, setShowOptionalSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [forgotRequested, setForgotRequested] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthField, string>>>({});

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  const getFieldError = (field: AuthField, value: string): string | undefined => {
    const trimmed = value.trim();
    if (field === 'name') {
      return mode === 'signup' && trimmed.length < 2
        ? 'Full name must be at least 2 characters.'
        : undefined;
    }
    if (field === 'username') {
      return mode === 'signup' && !/^[a-zA-Z0-9_]{3,40}$/.test(trimmed)
        ? 'Use 3–40 letters, numbers, or underscores only.'
        : undefined;
    }
    if (field === 'email') {
      return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
        ? 'Enter a valid email address like you@example.com.'
        : undefined;
    }
    if (field === 'password') {
      if (mode === 'signup') {
        return value.length < 8 || value.length > 72
          ? 'Password must be between 8 and 72 characters.'
          : undefined;
      }
      return value.length === 0 ? 'Enter your password.' : undefined;
    }
    if (field === 'phone') {
      return trimmed.length === 0
        ? 'Include your country code, for example +91 9876543210.'
        : undefined;
    }
    return undefined;
  };

  const handleFieldBlur = (field: AuthField, value: string) => {
    const nextErr = getFieldError(field, value);
    setFieldErrors(prev => ({ ...prev, [field]: nextErr }));
  };

  const updateFieldErrorOnChange = (field: AuthField, value: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors(prev => ({ ...prev, [field]: getFieldError(field, value) }));
  };

  useEffect(() => {
    setMode(defaultMode);
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('mode');
      if (param === 'login' || param === 'signup' || param === 'phone' || param === 'forgot') {
        setMode(param);
      }
    }
  }, [defaultMode]);

  useEffect(() => {
    if (!isLoadingUser && user) {
      router.replace('/');
    }
  }, [isLoadingUser, user, router]);

  useEffect(() => {
    if (phoneResendSeconds <= 0) return;
    const timer = setTimeout(() => setPhoneResendSeconds(s => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [phoneResendSeconds]);

  useEffect(() => {
    if (!googleClientId || mfaChallengeToken || mode === 'forgot') return;
    let cancelled = false;

    const initGsi = () => {
      if (cancelled || !googleBtnRef.current || !window.google?.accounts?.id) return;
      googleBtnRef.current.innerHTML = '';
      const containerWidth = Math.min(360, Math.max(240, googleBtnRef.current.clientWidth || 320));
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          if (!credential) {
            setError('Google sign-in did not return an ID token.');
            return;
          }
          setError(null);
          setSubmitting(true);
          try {
            const res = await api.googleAuth(credential);
            if (res.mfaRequired && res.mfaChallengeToken) {
              setMfaChallengeToken(res.mfaChallengeToken);
              return;
            }
            if (res.user) {
              setUser(res.user);
              if (res.user.hasPassword === false) {
                showToast({
                  title: `Signed in as ${res.user.name}`,
                  description: 'Want to also sign in with Email + Password? Set an account password in Settings.',
                  variant: 'info',
                  durationMs: 6500,
                  actionLabel: 'Set Password',
                  onAction: () => setActiveView('settings')
                });
              } else {
                showToast({
                  title: `Welcome back, ${res.user.name}!`,
                  description: 'Google sign-in verified with your encrypted UID workspace.',
                  variant: 'success'
                });
              }
              router.push('/');
            }
          } catch (err) {
            setError((err as Error).message || 'Google authentication failed.');
          } finally {
            setSubmitting(false);
          }
        }
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        width: containerWidth
      });
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-bantai-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', initGsi);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', initGsi);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.bantaiGsi = '1';
    script.onload = initGsi;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
      script.onload = null;
    };
  }, [googleClientId, mfaChallengeToken, mode, setUser, router]);

  const sendOtpRequest = async () => {
    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      setError('Enter your mobile number with country code (for example +91 9876543210).');
      return;
    }
    setError(null);
    setInfoMessage(null);
    try {
      setSubmitting(true);
      const sent = await api.sendPhoneOtp(trimmedPhone);
      setPhoneChallengeId(sent.challengeId);
      setPhoneOtpCode('');
      setPhoneResendSeconds(60);
      setInfoMessage(
        `6-digit OTP sent to ${sent.maskedPhone} via ${sent.deliveryTransport}. Valid for ${Math.round(sent.expiresInSeconds / 60)} minutes.`
      );
      showToast({
        title: 'Verification code dispatched',
        description: `Sent to ${sent.maskedPhone} via ${sent.deliveryTransport}.`,
        variant: 'info'
      });
    } catch (err) {
      const msg = (err as Error).message || 'Failed to send SMS OTP.';
      setError(msg);
      showToast({ title: 'Could not send OTP', description: msg, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mfaChallengeToken) {
      if (mfaCode.trim().length < 6) {
        setError('Enter your 6-digit authenticator code or recovery code.');
        return;
      }
      try {
        setSubmitting(true);
        const res = await api.verifyMfaChallenge(mfaChallengeToken, mfaCode.trim());
        setUser(res.user);
        showToast({
          title: 'Two-factor check passed',
          description: `Welcome back to BANTAI, ${res.user.name}.`,
          variant: 'success'
        });
        router.push('/');
      } catch (err) {
        const msg = (err as Error).message || 'Two-factor verification failed.';
        setError(msg);
        showToast({ title: 'Verification failed', description: msg, variant: 'error' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'forgot') {
      try {
        setSubmitting(true);
        if (!forgotRequested) {
          await api.forgotPassword(email.trim());
          setForgotRequested(true);
          setInfoMessage('If an account exists for that email, a one-time reset code has been dispatched. Enter it below.');
        } else {
          if (resetNewPassword.length < 8 || resetNewPassword.length > 72) {
            setError('New password must be between 8 and 72 characters.');
            setSubmitting(false);
            return;
          }
          await api.resetPassword(resetToken.trim(), resetNewPassword);
          setMode('login');
          setForgotRequested(false);
          setResetToken('');
          setResetNewPassword('');
          setInfoMessage('Password updated. Sign in below with your new password.');
        }
      } catch (err) {
        setError((err as Error).message || 'Password recovery failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'phone') {
      if (!phoneChallengeId) {
        await sendOtpRequest();
        return;
      }
      if (!/^\d{6}$/.test(phoneOtpCode.trim())) {
        setError('Enter the 6-digit SMS verification code.');
        return;
      }
      try {
        setSubmitting(true);
        const verified = await api.verifyPhoneOtp({
          challengeId: phoneChallengeId,
          phone: phone.trim(),
          code: phoneOtpCode.trim(),
          ...(name.trim().length >= 2 ? { name: name.trim() } : {})
        });
        if (verified.mfaRequired && verified.mfaChallengeToken) {
          setMfaChallengeToken(verified.mfaChallengeToken);
          return;
        }
        if (verified.user) {
          setUser(verified.user);
          showToast({
            title: 'Phone OTP verified!',
            description: `Signed in as ${verified.user.name}. Opening workspace...`,
            variant: 'success'
          });
          router.push('/');
        }
      } catch (err) {
        setError((err as Error).message || 'Phone OTP verification failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 8 || password.length > 72) {
        setError('Password must be between 8 and 72 characters.');
        return;
      }
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (!/^[a-zA-Z0-9_]{3,40}$/.test(username.trim())) {
        setError('Username can only use letters, numbers, and underscores (3 to 40 chars).');
        return;
      }
    }

    try {
      setSubmitting(true);
      if (mode === 'login') {
        const res = await api.login({ email: trimmedEmail, password });
        if (res.mfaRequired && res.mfaChallengeToken) {
          setMfaChallengeToken(res.mfaChallengeToken);
          return;
        }
        if (res.user) {
          setUser(res.user);
          showToast({
            title: `Welcome back, ${res.user.name}!`,
            description: 'HttpOnly session verified and synced with your UID workspace.',
            variant: 'success'
          });
          router.push('/');
        }
      } else {
        const res = await api.signup({
          email: trimmedEmail,
          password,
          name: name.trim(),
          username: username.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(sex ? { sex } : {})
        });
        setUser(res.user);
        showToast({
          title: `Account created — welcome, ${res.user.name}!`,
          description: 'Your encrypted MongoDB UID & private Firestore workspace are ready.',
          variant: 'success',
          durationMs: 5500
        });
        router.push('/');
      }
    } catch (err) {
      const msg = (err as Error).message || 'Authentication failed.';
      setError(msg);
      showToast({
        title: mode === 'signup' ? 'Signup did not complete' : 'Sign-in unsuccessful',
        description: msg,
        variant: 'error'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setPhoneChallengeId(null);
    setPhoneOtpCode('');
    setPhoneResendSeconds(0);
    setForgotRequested(false);
    setFieldErrors({});
    setError(null);
    setInfoMessage(null);
  };

  const authTabs: Array<{ id: 'login' | 'phone' | 'signup'; label: string }> = [
    { id: 'login', label: 'Sign In' },
    { id: 'phone', label: 'Phone OTP' },
    { id: 'signup', label: 'Create Account' },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextTab = authTabs[(currentIdx + delta + authTabs.length) % authTabs.length];
    switchMode(nextTab.id);
    const targetBtn = e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
      `[data-auth-tab="${nextTab.id}"]`
    );
    targetBtn?.focus();
  };

  const pwStrength = evaluatePasswordStrength(password);
  const tabIndex = mode === 'login' ? 0 : mode === 'phone' ? 1 : 2;
  const activeStage = mfaChallengeToken ? 2 : phoneChallengeId || forgotRequested || password.length > 0 ? 1 : 0;

  if (user) {
    return (
      <main id="main-content" className="min-h-screen bg-[var(--bg)] text-[var(--t)] flex flex-col justify-center p-6">
        <div className="animate-panel-swap mx-auto w-full max-w-md rounded-2xl border border-[var(--line)] bg-[var(--s1)] p-8 text-center space-y-5">
          <AutoEmblem variant="full" size={64} alt="BANTAI brand logo" className="mx-auto" />
          <h1 className="font-display text-2xl font-black text-[var(--t)]">Signed in as {user.name}</h1>
          <p className="text-xs font-mono text-[var(--t2)]">Opening your BANTAI Main Chat Interface...</p>
          <Link
            href="/"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#ffc619] px-5 py-2.5 text-sm font-black text-[#14110f] btn-kinetic"
          >
            <span>Open Chat Workspace</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg)] text-[var(--t)] overflow-x-clip">
      {/* LEFT PANEL: QUIET OBSIDIAN AUTH RAIL */}
      <aside className="lg:col-span-5 lg:sticky lg:top-0 lg:h-screen bg-[#0c0c0b] text-[#f7f3e8] border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col justify-between">
        <div className="flex-1 flex flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center justify-between gap-3 animate-rise">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-4 text-xs font-semibold text-[#f6f4ef] hover:border-[#ffb800] hover:text-[#ffb800] transition-colors"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to BANTAI</span>
            </Link>

            <span className="inline-flex items-center gap-2 rounded-full border border-[#3ce8a6]/30 bg-[#3ce8a6]/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#3ce8a6]">
              <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                <span className="cx-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[#3ce8a6]" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#3ce8a6]" />
              </span>
              <span>Local · UID Auth</span>
            </span>
          </div>

        <div key={mfaChallengeToken ? 'mfa' : mode} className="my-8 lg:my-0 space-y-6 animate-panel-swap">
          <div className="group flex items-center gap-4">
            <span className="cx-emblem-hover rounded-2xl border border-white/15 bg-[#141412] p-1.5">
              <AutoEmblem
                variant="full"
                size={56}
                alt="BANTAI brand logo"
                className="border-0"
              />
            </span>
            <div>
              <p className="font-display text-xl font-extrabold text-white">BANTAI Workspace</p>
              <p className="text-xs font-mono text-[#ffb800]">Apna Model. Apna Dimaag.</p>
            </div>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white">
            {mfaChallengeToken
              ? 'Verify second factor'
              : mode === 'signup'
                ? 'Create your encrypted BANTAI account'
                : mode === 'phone'
                  ? 'Verify phone via SMS OTP'
                  : mode === 'forgot'
                    ? 'Recover account access'
                    : 'Welcome back to BANTAI'}
          </h1>

          <p className="text-sm text-[#c8c1b6] leading-relaxed max-w-md">
            Your login authenticates against MongoDB and unlocks your private Cloud Firestore workspace and local Ollama
            streaming session.
          </p>

          {/* Quiet Rounded 3-Stage Authentication Indicator */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#141412]/80 divide-y divide-white/[0.06] overflow-hidden">
            {[
              {
                num: '01',
                title: mode === 'phone' ? 'SMS OTP Challenge' : 'Credential Check',
                detail: mode === 'phone' ? 'E.164 phone hash lookup' : 'HMAC-SHA256 + bcrypt verification'
              },
              {
                num: '02',
                title: 'Zero-Trust PII Layer',
                detail: 'Phone & address encrypted with AES-256-GCM'
              },
              {
                num: '03',
                title: 'Isolated Chat Session',
                detail: 'HttpOnly cookie + /users/{uid} Firestore access'
              }
            ].map((stage, idx) => {
              const lit = idx <= activeStage;
              return (
                <div
                  key={stage.title}
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-all duration-300 ${
                    lit
                      ? 'bg-[#ffb800]/[0.06]'
                      : 'opacity-55'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                        lit ? 'text-[#ffb800]' : 'text-[#989083]'
                      }`}
                    >
                      {stage.num}
                    </span>
                    <div>
                      <p className={`text-xs font-semibold uppercase tracking-wider ${lit ? 'text-[#ffb800]' : 'text-[#c5bfb2]'}`}>
                        {stage.title}
                      </p>
                      <p className="font-mono text-[11px] text-[#989083]">{stage.detail}</p>
                    </div>
                  </div>
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 transition-colors ${
                      lit ? 'bg-[#3ce8a6]' : 'bg-white/20'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="hidden lg:flex items-center justify-between gap-3 text-xs text-[#989083] pt-4">
          <div className="space-y-0.5 min-w-0">
            <p className="truncate">{SITE_CONTACT.address}</p>
            <a href={`mailto:${SITE_CONTACT.email}`} className="text-[#ffc619] hover:underline truncate block">
              {SITE_CONTACT.email}
            </a>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <Link href="/privacy" className="hover:text-[#ffc619] underline min-h-[44px] inline-flex items-center">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#ffc619] underline min-h-[44px] inline-flex items-center">
              Terms
            </Link>
          </div>
        </div>
        </div>
      </aside>

      {/* RIGHT PANEL: QUIET ROUNDED AUTH CARD */}
      <main id="main-content" className="lg:col-span-7 flex flex-col justify-between p-4 pb-24 sm:p-10 sm:pb-24 bg-[var(--bg)] text-[var(--t)]">
        <div className="flex items-center justify-between gap-3 animate-rise">
          <p className="text-xs font-semibold text-[var(--t2)]">
            {mode === 'signup' ? 'Already have a UID?' : 'New to BANTAI?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
              className="min-h-[44px] inline-flex items-center font-bold underline text-[var(--t)] hover:text-[#ffb800] px-1"
            >
              {mode === 'signup' ? 'Sign In instead' : 'Create an account'}
            </button>
          </p>
          <ThemeToggle />
        </div>

        <div className="my-auto py-5 mx-auto w-full max-w-md space-y-5 animate-rise-delay-1">
          <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-6 sm:p-8 space-y-5 shadow-[0_24px_64px_rgba(0,0,0,0.28)]">
            {/* Spring-Sliding Pill 3-Tab Switcher */}
            {!mfaChallengeToken && mode !== 'forgot' && (
              <div
                role="tablist"
                aria-label="Authentication method"
                className="relative grid grid-cols-3 rounded-full border border-black/10 dark:border-white/[0.08] bg-[var(--bg)] p-1 text-xs font-mono font-semibold uppercase tracking-wider"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-[#ffb800] shadow-[0_2px_10px_rgba(255,184,0,0.25)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                  style={{ transform: `translate3d(${tabIndex * 100}%, 0, 0)` }}
                />
                {authTabs.map((tab, idx) => {
                  const selected = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-auth-tab={tab.id}
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => switchMode(tab.id)}
                      onKeyDown={e => handleTabKeyDown(e, idx)}
                      className={`relative z-10 min-h-[44px] rounded-full transition-colors ${
                        selected ? 'text-[#111110] font-bold' : 'text-[var(--t2)] hover:text-[var(--t)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div key={`heading-${mode}-${Boolean(mfaChallengeToken)}`} className="space-y-1 animate-panel-swap">
              <h2 className="font-display text-xl font-black text-[var(--t)]">
                {mfaChallengeToken
                  ? 'Authenticator Verification'
                  : mode === 'signup'
                    ? 'Create Account'
                    : mode === 'phone'
                      ? 'Phone SMS OTP'
                      : mode === 'forgot'
                        ? 'Reset Password'
                        : 'Sign In'}
              </h2>
              <p className="text-xs text-[var(--t2)]">
                {mode === 'phone'
                  ? 'Verify mobile ownership to sign in or register automatically.'
                  : mode === 'signup'
                    ? 'Create your UID in seconds with Email & Username.'
                    : mode === 'forgot'
                      ? 'Request a single-use code to set a new password.'
                      : 'Enter your email and password or use Phone OTP / Google below.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                aria-live="assertive"
                className="animate-shake flex items-start gap-2 rounded-lg border border-[#dc2626] bg-[#fee2e2] px-3.5 py-2.5 text-xs font-bold text-[#7f1d1d]"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                aria-live="polite"
                className="animate-panel-swap flex items-start gap-2 rounded-lg border border-[#059669] bg-[#d1fae5] px-3.5 py-2.5 text-xs font-bold text-[#065f46]"
              >
                <ShieldCheck size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{infoMessage}</span>
              </div>
            )}

            <form
              key={`form-${mode}-${Boolean(mfaChallengeToken)}`}
              onSubmit={handleSubmit}
              className="space-y-3.5 animate-panel-swap"
              noValidate
            >
              {mfaChallengeToken ? (
                <div className="space-y-3">
                  <label htmlFor="auth-mfa-code" className="flex items-center gap-2 text-xs font-bold text-[var(--t)]">
                    <KeyRound size={15} aria-hidden="true" />
                    <span>6-digit Authenticator Code or Recovery Code</span>
                  </label>
                  <input
                    id="auth-mfa-code"
                    type="text"
                    required
                    autoFocus
                    value={mfaCode}
                    onChange={e => setMfaCode(e.target.value)}
                    placeholder="123456 or XXXX-XXXX"
                    className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3.5 py-2 text-sm font-mono text-[var(--t)] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMfaChallengeToken(null);
                      setMfaCode('');
                      setError(null);
                    }}
                    className="min-h-[44px] inline-flex items-center px-1 text-xs font-bold underline text-[var(--t)]"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : mode === 'forgot' ? (
                <>
                  <div>
                    <label htmlFor="auth-forgot-email" className="block text-xs font-bold text-[var(--t)] mb-1">
                      Account Email
                    </label>
                    <div className="relative group">
                      <Mail
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-forgot-email"
                        type="email"
                        required
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] transition-colors"
                      />
                    </div>
                  </div>

                  {forgotRequested && (
                    <div className="space-y-3 animate-panel-swap">
                      <div>
                        <label htmlFor="auth-reset-token" className="block text-xs font-bold text-[var(--t)] mb-1">
                          One-Time Reset Code
                        </label>
                        <input
                          id="auth-reset-token"
                          type="text"
                          required
                          value={resetToken}
                          onChange={e => setResetToken(e.target.value)}
                          placeholder="Paste reset code"
                          className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3 py-2 text-xs font-mono text-[var(--t)] transition-colors"
                        />
                      </div>
                      <div>
                        <label htmlFor="auth-reset-pw" className="block text-xs font-bold text-[var(--t)] mb-1">
                          New Password (8–72 chars)
                        </label>
                        <input
                          id="auth-reset-pw"
                          type="password"
                          required
                          minLength={8}
                          maxLength={72}
                          value={resetNewPassword}
                          onChange={e => setResetNewPassword(e.target.value)}
                          placeholder="Enter new password"
                          className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3 py-2 text-xs text-[var(--t)] transition-colors"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="min-h-[44px] inline-flex items-center px-1 text-xs font-bold underline text-[var(--t)]"
                  >
                    Back to Sign In
                  </button>
                </>
              ) : mode === 'phone' ? (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="auth-phone-otp" className="block text-xs font-bold text-[var(--t)] mb-0.5">
                      Mobile Number
                    </label>
                    <p id="auth-phone-hint" className="text-[11px] text-[var(--t2)] mb-1.5">
                      Include country code, e.g. +91 9876543210
                    </p>
                    <div className="relative group">
                      <Phone
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-phone-otp"
                        type="tel"
                        required
                        disabled={Boolean(phoneChallengeId)}
                        autoComplete="tel"
                        aria-invalid={Boolean(fieldErrors.phone || error)}
                        aria-describedby={`auth-phone-hint${fieldErrors.phone ? ' auth-phone-err' : ''}`}
                        value={phone}
                        onChange={e => {
                          setPhone(e.target.value);
                          updateFieldErrorOnChange('phone', e.target.value);
                        }}
                        onBlur={e => handleFieldBlur('phone', e.target.value)}
                        placeholder="+91 9876543210"
                        className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] disabled:opacity-70 transition-colors ${
                          fieldErrors.phone ? 'border-[#dc2626]' : 'border-[var(--line)] focus:border-[#ffc619]'
                        }`}
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p id="auth-phone-err" role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                        <AlertCircle size={12} aria-hidden="true" />
                        <span>{fieldErrors.phone}</span>
                      </p>
                    )}
                  </div>

                  {!phoneChallengeId && (
                    <div>
                      <label htmlFor="auth-phone-name" className="block text-xs font-bold text-[var(--t)] mb-1">
                        Display Name <span className="font-normal text-[var(--t2)]">(if new user)</span>
                      </label>
                      <input
                        id="auth-phone-name"
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="Aarav Verma"
                        className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3 py-2 text-xs text-[var(--t)] transition-colors"
                      />
                    </div>
                  )}

                  {phoneChallengeId && (
                    <div className="space-y-3 animate-panel-swap">
                      <div>
                        <label htmlFor="auth-phone-code" className="block text-xs font-bold text-[var(--t)] mb-1">
                          6-Digit SMS Code
                        </label>
                        <input
                          id="auth-phone-code"
                          type="text"
                          inputMode="numeric"
                          pattern="\d{6}"
                          maxLength={6}
                          required
                          autoFocus
                          value={phoneOtpCode}
                          onChange={e => setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3.5 py-2 text-base font-mono tracking-[0.3em] text-center text-[var(--t)] transition-colors"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPhoneChallengeId(null);
                            setPhoneOtpCode('');
                            setPhoneResendSeconds(0);
                            setInfoMessage(null);
                          }}
                          className="min-h-[44px] inline-flex items-center px-1 text-xs font-bold underline text-[var(--t)]"
                        >
                          Change number
                        </button>
                        <button
                          type="button"
                          disabled={submitting || phoneResendSeconds > 0}
                          onClick={sendOtpRequest}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-bold text-[var(--t)] disabled:opacity-50 btn-kinetic"
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          <span>{phoneResendSeconds > 0 ? `Resend in ${phoneResendSeconds}s` : 'Resend OTP'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {mode === 'signup' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="auth-name" className="block text-xs font-bold text-[var(--t)] mb-0.5">
                            Full Name
                          </label>
                          <p id="auth-name-hint" className="text-[11px] text-[var(--t2)] mb-1.5">
                            At least 2 characters
                          </p>
                          <div className="relative group">
                            <UserIcon
                              size={14}
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                              aria-hidden="true"
                            />
                            <input
                              id="auth-name"
                              type="text"
                              required
                              autoComplete="name"
                              aria-invalid={Boolean(fieldErrors.name)}
                              aria-describedby={`auth-name-hint${fieldErrors.name ? ' auth-name-err' : ''}`}
                              value={name}
                              onChange={e => {
                                setName(e.target.value);
                                updateFieldErrorOnChange('name', e.target.value);
                              }}
                              onBlur={e => handleFieldBlur('name', e.target.value)}
                              placeholder="Aarav Verma"
                              className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] transition-colors ${
                                fieldErrors.name ? 'border-[#dc2626]' : 'border-[var(--line)] focus:border-[#ffc619]'
                              }`}
                            />
                          </div>
                          {fieldErrors.name && (
                            <p id="auth-name-err" role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                              <AlertCircle size={12} aria-hidden="true" />
                              <span>{fieldErrors.name}</span>
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="auth-username" className="block text-xs font-bold text-[var(--t)] mb-0.5">
                            Username
                          </label>
                          <p id="auth-username-hint" className="text-[11px] text-[var(--t2)] mb-1.5">
                            3–40 letters, numbers, or underscores
                          </p>
                          <div className="relative group">
                            <AtSign
                              size={14}
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                              aria-hidden="true"
                            />
                            <input
                              id="auth-username"
                              type="text"
                              required
                              minLength={3}
                              maxLength={40}
                              autoComplete="username"
                              aria-invalid={Boolean(fieldErrors.username)}
                              aria-describedby={`auth-username-hint${fieldErrors.username ? ' auth-username-err' : ''}`}
                              value={username}
                              onChange={e => {
                                setUsername(e.target.value);
                                updateFieldErrorOnChange('username', e.target.value);
                              }}
                              onBlur={e => handleFieldBlur('username', e.target.value)}
                              placeholder="your_handle"
                              className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] transition-colors ${
                                fieldErrors.username ? 'border-[#dc2626]' : 'border-[var(--line)] focus:border-[#ffc619]'
                              }`}
                            />
                          </div>
                          {fieldErrors.username && (
                            <p id="auth-username-err" role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                              <AlertCircle size={12} aria-hidden="true" />
                              <span>{fieldErrors.username}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Expandable Optional AES-256 Encrypted Contact Details */}
                      <div className="rounded-lg border border-[var(--line)] bg-[var(--bg)]/60">
                        <button
                          type="button"
                          onClick={() => setShowOptionalSignup(s => !s)}
                          aria-expanded={showOptionalSignup}
                          className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between text-xs font-bold text-[var(--t2)] hover:text-[var(--t)] transition-colors"
                        >
                          <span>Optional contact fields (phone, sex)</span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform duration-200 ${showOptionalSignup ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </button>

                        {showOptionalSignup && (
                          <div className="px-3 pb-3 pt-1 space-y-3 border-t border-[var(--line)] animate-panel-swap">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label htmlFor="auth-phone" className="block text-xs font-bold text-[var(--t)] mb-1">
                                  Phone
                                </label>
                                <div className="relative group">
                                  <Phone
                                    size={14}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                                    aria-hidden="true"
                                  />
                                  <input
                                    id="auth-phone"
                                    type="tel"
                                    autoComplete="tel"
                                    value={phone}
                                    onChange={e => setPhone(e.target.value)}
                                    placeholder="+91 9876543210"
                                    className="w-full min-h-[44px] bg-[var(--s1)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] transition-colors"
                                  />
                                </div>
                              </div>

                              <div>
                                <label htmlFor="auth-sex" className="block text-xs font-bold text-[var(--t)] mb-1">
                                  Sex
                                </label>
                                <select
                                  id="auth-sex"
                                  value={sex}
                                  onChange={e => setSex(e.target.value as UserSex)}
                                  className="w-full min-h-[44px] bg-[var(--s1)] border border-[var(--line)] focus:border-[#ffc619] rounded-lg px-3 py-2 text-xs text-[var(--t)] transition-colors"
                                >
                                  <option value="prefer_not_to_say">Prefer not to say</option>
                                  <option value="male">Male</option>
                                  <option value="female">Female</option>
                                  <option value="other">Other</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-bold text-[var(--t)] mb-0.5">
                      Email Address
                    </label>
                    <p id="auth-email-hint" className="text-[11px] text-[var(--t2)] mb-1.5">
                      Format: name@example.com
                    </p>
                    <div className="relative group">
                      <Mail
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        aria-invalid={Boolean(fieldErrors.email || error)}
                        aria-describedby={`auth-email-hint${fieldErrors.email ? ' auth-email-err' : ''}`}
                        value={email}
                        onChange={e => {
                          setEmail(e.target.value);
                          updateFieldErrorOnChange('email', e.target.value);
                        }}
                        onBlur={e => handleFieldBlur('email', e.target.value)}
                        placeholder="you@example.com"
                        className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-lg pl-9 pr-3 py-2 text-xs text-[var(--t)] transition-colors ${
                          fieldErrors.email ? 'border-[#dc2626]' : 'border-[var(--line)] focus:border-[#ffc619]'
                        }`}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p id="auth-email-err" role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                        <AlertCircle size={12} aria-hidden="true" />
                        <span>{fieldErrors.email}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label htmlFor="auth-password" className="block text-xs font-bold text-[var(--t)]">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs font-bold underline text-[var(--t2)] hover:text-[var(--t)] min-h-[44px] -my-2 inline-flex items-center px-1"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <p id="auth-password-hint" className="text-[11px] text-[var(--t2)] mb-1.5">
                      {mode === 'signup' ? 'At least 8 characters' : 'Case-sensitive'}
                    </p>
                    <div className="relative group">
                      <Lock
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--t2)] group-focus-within:text-[#ffc619] transition-colors"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'signup' ? 8 : 1}
                        maxLength={72}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        aria-invalid={Boolean(fieldErrors.password || error)}
                        aria-describedby={`auth-password-hint${fieldErrors.password ? ' auth-password-err' : ''}`}
                        value={password}
                        onChange={e => {
                          setPassword(e.target.value);
                          updateFieldErrorOnChange('password', e.target.value);
                        }}
                        onBlur={e => handleFieldBlur('password', e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter password'}
                        className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-lg pl-9 pr-12 py-2 text-xs text-[var(--t)] transition-colors ${
                          fieldErrors.password ? 'border-[#dc2626]' : 'border-[var(--line)] focus:border-[#ffc619]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(s => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0.5 top-1/2 -translate-y-1/2 text-[var(--t2)] hover:text-[var(--t)] inline-flex items-center justify-center min-h-[44px] min-w-[44px]"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p id="auth-password-err" role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                        <AlertCircle size={12} aria-hidden="true" />
                        <span>{fieldErrors.password}</span>
                      </p>
                    )}

                    {mode === 'signup' && password.length > 0 && (
                      <div className="mt-2 space-y-1 animate-panel-swap">
                        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                          {[1, 2, 3, 4].map(lvl => (
                            <span
                              key={lvl}
                              className={`h-1.5 rounded-full transition-colors ${
                                pwStrength.score >= lvl
                                  ? pwStrength.score >= 3
                                    ? 'bg-[#10b981]'
                                    : pwStrength.score === 2
                                      ? 'bg-[#ffc619]'
                                      : 'bg-[#ef4444]'
                                  : 'bg-[var(--s2)]'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-[11px] text-[var(--t2)]">
                          Strength: <strong className="text-[var(--t)]">{pwStrength.label}</strong> — {pwStrength.hint}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="btn-shimmer w-full min-h-[48px] py-2.5 rounded-full bg-[#ffb800] hover:bg-[#ffc933] text-[#111110] text-xs font-bold uppercase tracking-wider disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
              >
                {submitting && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mfaChallengeToken
                      ? 'Verify & Open Chat'
                      : mode === 'forgot'
                        ? forgotRequested
                          ? 'Complete Password Reset'
                          : 'Send Reset Code'
                        : mode === 'phone'
                          ? phoneChallengeId
                            ? 'Verify OTP & Sign In'
                            : 'Send OTP'
                          : mode === 'login'
                            ? 'Sign In'
                            : 'Create Account'}
                </span>
                {!submitting && <ArrowRight size={16} className="cx-nudge-right" aria-hidden="true" />}
              </button>
            </form>

            {!mfaChallengeToken && mode === 'login' && (
              <p className="text-[11px] leading-relaxed text-[var(--t2)]">
                Signed up with Google first? Sign in with Google below, then add a password in{' '}
                <strong className="text-[var(--t)]">Settings</strong> to enable Email + Password login too.
              </p>
            )}

            {!mfaChallengeToken && mode !== 'forgot' && (
              <div className="space-y-3 pt-1">
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[var(--line)]" />
                  <span className="shrink mx-3 text-[11px] font-mono uppercase text-[var(--t2)]">or continue with</span>
                  <div className="flex-grow border-t border-[var(--line)]" />
                </div>

                {googleClientId ? (
                  <div className="flex justify-center min-h-[44px]">
                    <div ref={googleBtnRef} className="flex justify-center overflow-hidden rounded-lg" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setInfoMessage('Set GOOGLE_CLIENT_ID in backend .env and restart to enable Google Sign-In.')
                    }
                    className="w-full min-h-[44px] rounded-lg bg-[var(--bg)] hover:bg-[var(--s2)] border border-[var(--line)] text-[var(--t)] text-xs font-bold flex items-center justify-center gap-2 btn-kinetic"
                  >
                    <span>Continue with Google (Configure Client ID)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setError(null);
                    setSubmitting(true);
                    try {
                      await startDemoProfile();
                      showToast({
                        title: 'Demo Profile loaded — Aarav Sharma',
                        description: 'Pre-seeded chats, Skills, Projects & Memory ready.',
                        variant: 'success',
                        durationMs: 2800
                      });
                      router.push('/');
                    } catch (err) {
                      setError((err as Error).message || 'Demo profile unavailable.');
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="w-full min-h-[44px] rounded-lg bg-[#a6e275]/15 hover:bg-[#a6e275]/25 border border-[#a6e275]/45 text-[#2f6f1e] dark:text-[#a6e275] text-xs font-bold flex items-center justify-center gap-2 btn-kinetic"
                >
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>Try Demo Profile (Preloaded Chats &amp; Skills)</span>
                </button>

                {localWorkstationAvailable && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setError(null);
                      setSubmitting(true);
                      try {
                        const res = await api.startWorkstationSession();
                        setUser(res.user);
                        router.push('/');
                      } catch (err) {
                        setError((err as Error).message || 'Local guest session unavailable.');
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-lg bg-[var(--s2)] hover:opacity-90 border border-[var(--line)] text-[var(--t)] text-xs font-bold btn-kinetic"
                  >
                    Continue on This Computer (Local Guest)
                  </button>
                )}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-[var(--t2)] pt-2 border-t border-[var(--line)]">
              By signing in, you agree to our{' '}
              <Link href="/terms" className="font-bold underline text-[var(--t)]">
                Terms
              </Link>
              ,{' '}
              <Link href="/privacy" className="font-bold underline text-[var(--t)]">
                Privacy Policy
              </Link>
              ,{' '}
              <Link href="/data-deletion" className="font-bold underline text-[var(--t)]">
                Data Deletion
              </Link>
              , and{' '}
              <Link href="/ownership" className="font-bold underline text-[var(--t)]">
                Ownership Rules
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="lg:hidden flex items-center justify-center gap-5 text-xs text-[var(--t2)] pt-4">
          <Link href="/privacy" className="underline min-h-[44px] inline-flex items-center">
            Privacy
          </Link>
          <Link href="/terms" className="underline min-h-[44px] inline-flex items-center">
            Terms
          </Link>
          <Link href="/ownership" className="underline min-h-[44px] inline-flex items-center">
            Ownership
          </Link>
        </div>
      </main>
    </div>
  );
}

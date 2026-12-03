'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  MapPin
} from 'lucide-react';
import { UserSex } from '@bantai/shared';
import { api } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { AutoEmblem } from '../auto/AutoEmblem';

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

export function AuthScreen() {
  const { setUser, localWorkstationAvailable, googleClientId } = useApp();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [sex, setSex] = useState<UserSex>('prefer_not_to_say');
  const [address, setAddress] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [forgotRequested, setForgotRequested] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!googleClientId || mfaChallengeToken || mode === 'forgot') return;
    let cancelled = false;

    const initGsi = () => {
      if (cancelled || !googleBtnRef.current || !window.google?.accounts?.id) return;
      googleBtnRef.current.innerHTML = '';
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
            if (res.user) setUser(res.user);
          } catch (err) {
            setError((err as Error).message || 'Google authentication failed.');
          } finally {
            setSubmitting(false);
          }
        }
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 360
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
  }, [googleClientId, mfaChallengeToken, mode, setUser]);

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
      } catch (err) {
        setError((err as Error).message || 'Verification failed.');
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
          setInfoMessage('If an account exists for that email, a one-time reset code has been sent. Paste it below.');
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
          setInfoMessage('Password updated. Sign in with your new password.');
        }
      } catch (err) {
        setError((err as Error).message || 'Password recovery failed.');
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
        setError('Username can only use letters, numbers, and underscores (3-40 chars).');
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
        if (res.user) setUser(res.user);
      } else {
        const res = await api.signup({
          email: trimmedEmail,
          password,
          name: name.trim(),
          username: username.trim(),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(sex ? { sex } : {}),
          ...(address.trim() ? { address: address.trim() } : {})
        });
        setUser(res.user);
      }
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] flex items-center justify-center p-4 relative overflow-hidden font-sans">
      <div className="ambient-radial-bloom" />

      <div className="w-full max-w-md rounded-2xl surface-floating p-6 sm:p-8 space-y-5 relative z-10 border border-[#f4f1ea]/12">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#11121a] border border-[#f0b232]/40 flex items-center justify-center shadow-[0_0_24px_-4px_rgba(240,178,50,0.45)]">
            <AutoEmblem size={30} />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-gradient-hero">BANTAI</h1>
          <p className="text-xs font-mono text-[#f0b232]">Apna Model. Apna Dimaag. Apna AI.</p>
          <p className="text-xs text-[#a3a8b8]">
            Private AI workbench with MongoDB UID identity &amp; Firebase isolated chats.
          </p>
        </div>

        {!mfaChallengeToken && mode !== 'forgot' && (
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0a0a0f] border border-[#f4f1ea]/8 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfoMessage(null);
              }}
              className={`py-2 rounded-lg transition-all ${
                mode === 'login' ? 'bg-[#f0b232] text-[#0a0a0f]' : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfoMessage(null);
              }}
              className={`py-2 rounded-lg transition-all ${
                mode === 'signup' ? 'bg-[#f0b232] text-[#0a0a0f]' : 'text-[#a3a8b8] hover:text-[#f4f1ea]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#fca5a5] text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-[#ef4444]" />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="p-3 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-[#6ee7b7] text-xs flex items-center gap-2">
            <ShieldCheck size={15} className="shrink-0 text-[#10b981]" />
            <span>{infoMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mfaChallengeToken ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#f0b232] font-semibold">
                <KeyRound size={15} />
                <span>Two-Factor Verification Required</span>
              </div>
              <input
                type="text"
                required
                autoFocus
                value={mfaCode}
                onChange={e => setMfaCode(e.target.value)}
                placeholder="6-digit authenticator or recovery code"
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3.5 py-2.5 text-sm font-mono text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
              />
              <button
                type="button"
                onClick={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                  setError(null);
                }}
                className="text-xs text-[#a3a8b8] hover:text-[#f4f1ea]"
              >
                Back to Sign In
              </button>
            </div>
          ) : mode === 'forgot' ? (
            <>
              <div>
                <label htmlFor="auth-forgot-email" className="block text-xs font-medium text-[#a3a8b8] mb-1.5">
                  Account Email
                </label>
                <div className="relative">
                  <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                  <input
                    id="auth-forgot-email"
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                  />
                </div>
              </div>

              {forgotRequested && (
                <>
                  <div>
                    <label htmlFor="auth-reset-token" className="block text-xs font-medium text-[#a3a8b8] mb-1.5">
                      Reset Code
                    </label>
                    <input
                      id="auth-reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={e => setResetToken(e.target.value)}
                      placeholder="Paste single-use reset code"
                      className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2.5 text-xs font-mono text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-reset-pw" className="block text-xs font-medium text-[#a3a8b8] mb-1.5">
                      New Password (8-72 chars)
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
                      className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2.5 text-xs text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
                    />
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setForgotRequested(false);
                  setError(null);
                  setInfoMessage(null);
                }}
                className="text-xs text-[#a3a8b8] hover:text-[#f4f1ea]"
              >
                Back to Sign In
              </button>
            </>
          ) : (
            <>
              {mode === 'signup' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-[#a3a8b8] mb-1">
                        Full Name
                      </label>
                      <div className="relative">
                        <UserIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                        <input
                          id="auth-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          autoComplete="name"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          placeholder="Your name"
                          className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-username" className="block text-xs font-medium text-[#a3a8b8] mb-1">
                        Username
                      </label>
                      <div className="relative">
                        <AtSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                        <input
                          id="auth-username"
                          type="text"
                          required
                          minLength={3}
                          maxLength={40}
                          autoComplete="username"
                          value={username}
                          onChange={e => setUsername(e.target.value)}
                          placeholder="handle"
                          className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                        />
                      </div>
                    </div>
                  </div>

                  <details className="rounded-xl bg-[#0a0a0f]/60 border border-[#f4f1ea]/8 p-3 text-xs">
                    <summary className="cursor-pointer text-[#a3a8b8] hover:text-[#f4f1ea] font-medium">
                      Optional Personal Info (Encrypted in MongoDB)
                    </summary>
                    <div className="mt-3 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="relative">
                          <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                          <input
                            type="tel"
                            value={phone}
                            onChange={e => setPhone(e.target.value)}
                            placeholder="Phone (+91...)"
                            className="w-full bg-[#11121a] border border-[#f4f1ea]/10 rounded-lg pl-8 pr-2.5 py-2 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                          />
                        </div>
                        <select
                          aria-label="Sex"
                          value={sex}
                          onChange={e => setSex(e.target.value as UserSex)}
                          className="w-full bg-[#11121a] border border-[#f4f1ea]/10 rounded-lg px-2.5 py-2 text-xs text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
                        >
                          <option value="prefer_not_to_say">Prefer not to say</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div className="relative">
                        <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                        <input
                          type="text"
                          value={address}
                          onChange={e => setAddress(e.target.value)}
                          placeholder="City / Address"
                          className="w-full bg-[#11121a] border border-[#f4f1ea]/10 rounded-lg pl-8 pr-2.5 py-2 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                        />
                      </div>
                    </div>
                  </details>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#a3a8b8] mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl pl-9 pr-3 py-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#a3a8b8]">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setInfoMessage(null);
                      }}
                      className="text-[11px] text-[#f0b232] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6c7388]" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 8 : 1}
                    maxLength={72}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter password'}
                    className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl pl-9 pr-10 py-2.5 text-xs text-[#f4f1ea] placeholder-[#6c7388] focus:outline-none focus:border-[#f0b232]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(s => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6c7388] hover:text-[#f4f1ea] p-1.5"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] text-[#0a0a0f] text-xs font-bold shadow-[0_0_18px_rgba(240,178,50,0.4)] disabled:opacity-50 transition-all min-h-[42px]"
          >
            {submitting
              ? 'Please wait...'
              : mfaChallengeToken
              ? 'Verify & Sign In'
              : mode === 'forgot'
              ? forgotRequested
                ? 'Complete Password Reset'
                : 'Send Reset Code'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>

          {!mfaChallengeToken && mode !== 'forgot' && (
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-[#6c7388]">
                <span className="h-px flex-1 bg-[#f4f1ea]/8" />
                <span>or</span>
                <span className="h-px flex-1 bg-[#f4f1ea]/8" />
              </div>

              {googleClientId ? (
                <div ref={googleBtnRef} className="flex justify-center min-h-[40px]" />
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setInfoMessage('Set GOOGLE_CLIENT_ID in .env and restart backend to activate Google Sign-In.')
                  }
                  className="w-full py-2.5 rounded-xl bg-[#11121a] hover:bg-[#171925] border border-[#f4f1ea]/12 text-[#f4f1ea] text-xs font-medium transition-colors flex items-center justify-center gap-2 min-h-[40px]"
                >
                  <span className="font-bold text-[#f0b232]">G</span>
                  <span>Continue with Google (Configure Client ID)</span>
                </button>
              )}
            </div>
          )}

          {localWorkstationAvailable && !mfaChallengeToken && mode !== 'forgot' && (
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setError(null);
                setSubmitting(true);
                try {
                  const res = await api.startWorkstationSession();
                  setUser(res.user);
                } catch (err) {
                  setError((err as Error).message || 'Quick local guest access unavailable.');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#f4f1ea]/6 hover:bg-[#f4f1ea]/12 border border-[#f4f1ea]/12 text-[#ebe7de] text-xs font-medium transition-colors min-h-[40px]"
            >
              Continue on This Computer (No Password)
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

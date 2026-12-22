'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import qrcode from 'qrcode-generator';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { PersonalityMode, UserSex } from '@bantai/shared';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';
import {
  Sliders,
  User,
  ShieldCheck,
  KeyRound,
  Lock,
  LogOut,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Loader2
} from 'lucide-react';

const PERSONALITIES: PersonalityMode[] = ['balanced', 'professional', 'developer', 'academic'];
const LANGUAGES: Array<'hinglish' | 'hindi' | 'english'> = ['hinglish', 'hindi', 'english'];

function TotpQrSvg({ uri }: { uri: string }) {
  const { modules, size } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(uri);
    qr.make();
    const count = qr.getModuleCount();
    const cells: string[] = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          cells.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return { modules: cells.join(''), size: count };
  }, [uri]);

  return (
    <div className="inline-flex flex-col items-center gap-1.5 rounded-xl bg-white p-3 border-2 border-[#111110] shrink-0">
      <svg
        width={132}
        height={132}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label="Scan QR code with authenticator app"
      >
        <rect width={size} height={size} fill="#ffffff" />
        <path d={modules} fill="#111110" />
      </svg>
      <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#111110]">
        Scan in Authenticator
      </span>
    </div>
  );
}

export function SettingsView() {
  const {
    user,
    setUser,
    personalityMode,
    setPersonalityMode,
    selectedModel,
    setSelectedModel,
    logout,
    wipeAccount
  } = useApp();
  const { showToast } = useToast();

  const [profileName, setProfileName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [sex, setSex] = useState<UserSex>(user?.sex || 'prefer_not_to_say');
  const [phoneVerifyChallengeId, setPhoneVerifyChallengeId] = useState<string | null>(null);
  const [phoneVerifyCode, setPhoneVerifyCode] = useState('');
  const [verifyingPhone, setVerifyingPhone] = useState(false);

  const [language, setLanguage] = useState<'hinglish' | 'hindi' | 'english'>(
    user?.preferences?.language || 'hinglish'
  );
  const [personalMemoryEnabled, setPersonalMemoryEnabled] = useState<boolean>(
    user?.learningConsent?.personalMemoryEnabled ?? true
  );
  const [crossUserOptIn, setCrossUserOptIn] = useState<boolean>(
    user?.learningConsent?.crossUserTrainingOptIn ?? false
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const hasPassword = user?.hasPassword !== false;

  const [mfaSetupData, setMfaSetupData] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [copiedMfaSecret, setCopiedMfaSecret] = useState(false);

  const [disableMfaOpen, setDisableMfaOpen] = useState(false);
  const [disableMfaPassword, setDisableMfaPassword] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showDeletePanel, setShowDeletePanel] = useState(false);
  const [wiping, setWiping] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [mfaCodeError, setMfaCodeError] = useState<string | null>(null);
  const [scrollPct, setScrollPct] = useState(0);

  const pwScore =
    newPassword.length >= 12 && /[A-Z]/.test(newPassword) && /\d/.test(newPassword) && /[^a-zA-Z0-9]/.test(newPassword)
      ? 4
      : newPassword.length >= 10 && (/\d/.test(newPassword) || /[^a-zA-Z0-9]/.test(newPassword))
      ? 3
      : newPassword.length >= 8
      ? 2
      : newPassword.length > 0
      ? 1
      : 0;

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name || '');
    setPhone(user.phone || '');
    setSex(user.sex || 'prefer_not_to_say');
  }, [user]);

  const clearFeedback = () => {
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        name: profileName.trim(),
        phone: phone.trim(),
        sex
      });
      setUser(updated);
      setStatusMessage('Personal profile saved.');
      showToast({ title: 'Personal profile saved', variant: 'success' });
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendPhoneVerificationOtp = async () => {
    clearFeedback();
    if (!phone.trim()) {
      setErrorMessage('Enter a phone number first.');
      return;
    }
    setVerifyingPhone(true);
    try {
      const sent = await api.sendPhoneOtp(phone.trim());
      setPhoneVerifyChallengeId(sent.challengeId);
      setPhoneVerifyCode('');
      setStatusMessage(`6-digit verification OTP sent to ${sent.maskedPhone}.`);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to send verification OTP.');
    } finally {
      setVerifyingPhone(false);
    }
  };

  const handleConfirmPhoneVerificationOtp = async () => {
    if (!phoneVerifyChallengeId || !/^\d{6}$/.test(phoneVerifyCode.trim())) {
      setErrorMessage('Enter the 6-digit OTP code.');
      return;
    }
    clearFeedback();
    setVerifyingPhone(true);
    try {
      const verified = await api.verifyPhoneOtp({
        challengeId: phoneVerifyChallengeId,
        phone: phone.trim(),
        code: phoneVerifyCode.trim()
      });
      if (verified.user) setUser(verified.user);
      setPhoneVerifyChallengeId(null);
      setPhoneVerifyCode('');
      setStatusMessage('Phone number verified and linked to your UID.');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Phone verification failed.');
    } finally {
      setVerifyingPhone(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSaving(true);
    try {
      const updatedPrefsUser = await api.updatePreferences({
        defaultPersonalityMode: personalityMode,
        language
      });
      const updatedConsentUser = await api.updateConsent({
        personalMemoryEnabled,
        crossUserTrainingOptIn: crossUserOptIn
      });
      setUser(updatedConsentUser || updatedPrefsUser);
      setStatusMessage('Preferences and privacy settings persisted.');
      showToast({ title: 'Preferences & privacy settings saved', variant: 'success' });
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (newPassword.length < 8 || newPassword.length > 72) {
      setErrorMessage('New password must be between 8 and 72 characters.');
      return;
    }
    if (!hasPassword && newPassword !== confirmNewPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    const hadPassword = hasPassword;
    const prevUser = user;
    const submittedCurrent = hadPassword ? currentPassword : undefined;
    const submittedNew = newPassword;

    setSaving(true);
    // Optimistically reflect password availability immediately; rollback if server rejects.
    if (prevUser && !hadPassword) {
      setUser({ ...prevUser, hasPassword: true });
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');

    try {
      const res = await api.changePassword(submittedCurrent, submittedNew);
      if (res?.user) {
        setUser(res.user);
      }
      setStatusMessage(
        hadPassword
          ? 'Password updated and previous sessions invalidated.'
          : 'Account password set. You can now sign in with Email + Password too.'
      );
      showToast({
        title: hadPassword ? 'Password updated cleanly' : 'Account password active',
        description: hadPassword
          ? 'Other active sessions have been signed out.'
          : 'You can now sign in with Email + Password as well as Google.',
        variant: 'success'
      });
    } catch (err) {
      if (prevUser && !hadPassword) {
        setUser(prevUser);
      }
      setCurrentPassword(submittedCurrent || '');
      setNewPassword(submittedNew);
      if (!hadPassword) setConfirmNewPassword(submittedNew);
      const msg = (err as Error).message || 'Failed to update password.';
      setErrorMessage(msg);
      showToast({ title: 'Could not update password', description: msg, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleStartMfaSetup = async () => {
    clearFeedback();
    setRecoveryCodes(null);
    setSaving(true);
    try {
      const setup = await api.setupMfa();
      setMfaSetupData(setup);
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to initiate MFA setup.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSaving(true);
    try {
      const res = await api.confirmMfa(mfaVerifyCode.trim());
      setUser(res.user);
      setRecoveryCodes(res.recoveryCodes);
      setMfaSetupData(null);
      setMfaVerifyCode('');
      setStatusMessage('Two-factor authentication enabled! Save your recovery codes below.');
      showToast({ title: 'Two-factor authentication enabled', description: 'Copy your recovery codes below for safekeeping.', variant: 'success', durationMs: 5000 });
    } catch (err) {
      setErrorMessage((err as Error).message || 'Invalid authenticator code.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSaving(true);
    try {
      const res = await api.disableMfa(hasPassword ? disableMfaPassword : undefined, disableMfaCode.trim());
      setUser(res.user);
      setDisableMfaOpen(false);
      setDisableMfaPassword('');
      setDisableMfaCode('');
      setRecoveryCodes(null);
      setStatusMessage('Two-factor authentication disabled.');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to disable MFA.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    await navigator.clipboard.writeText(recoveryCodes.join('\n')).catch(() => {});
    setCopiedRecovery(true);
    showToast({ title: 'Recovery codes copied', description: 'Store them in an offline password manager.', variant: 'success', durationMs: 3000 });
    setTimeout(() => setCopiedRecovery(false), 2000);
  };

  const handleWipeAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    clearFeedback();
    setWiping(true);
    try {
      await wipeAccount();
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to delete account.');
      setWiping(false);
    }
  };

  return (
    <div
      onScroll={e => {
        const el = e.currentTarget;
        const max = el.scrollHeight - el.clientHeight;
        setScrollPct(max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 0);
      }}
      className="flex-1 flex flex-col h-full bg-[var(--bg)] text-[var(--t)] overflow-y-auto overflow-x-clip relative"
    >
      <div className="sticky top-0 z-20 h-[2px] w-full bg-[var(--s2)] shrink-0" aria-hidden="true">
        <div
          className="h-full bg-[#ffb800] origin-left transition-transform duration-75"
          style={{ transform: `scaleX(${scrollPct / 100})` }}
        />
      </div>
      <div className="p-4 sm:p-6">
      <div className="max-w-4xl mx-auto w-full space-y-6 pb-8">
        <div className="border-b border-[var(--line)] pb-4 space-y-1">
          <div className="flex items-center gap-2">
            <Sliders size={20} className="text-[#f0b232]" aria-hidden="true" />
            <h1 className="font-display text-xl sm:text-2xl font-black text-[var(--t)] tracking-tight">
              Preferences &amp; Account Security
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[var(--t2)]">
            Manage your personal details, linked sign-in methods, two-step verification, and privacy controls.
          </p>
        </div>

        {/* Linked Sign-In Providers Summary (Recognition over Recall) */}
        <div className="surface-raised p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Google Sign-In</span>
            <p className="font-bold text-[var(--t)]">
              {user?.oauthProvider === 'google' || user?.oauthId ? 'Connected' : 'Not linked'}
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Email + Password</span>
            <p className="font-bold text-[var(--t)]">
              {hasPassword ? 'Active' : 'Not set yet'}
            </p>
          </div>
          <div className="space-y-0.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Phone SMS OTP</span>
            <p className="font-bold text-[var(--t)]">
              {user?.phoneVerified ? 'Verified' : user?.phone ? 'Unverified' : 'Optional'}
            </p>
          </div>
        </div>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {copiedRecovery ? 'Recovery codes copied to clipboard.' : ''}
        </div>

        {statusMessage && (
          <div role="status" aria-live="polite" className="animate-panel-swap p-3 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-[#065f46] dark:text-[#6ee7b7] text-xs flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div role="alert" aria-live="assertive" className="animate-shake p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#b91c1c] dark:text-[#fca5a5] text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* MongoDB UID Identity + Personal Profile Info */}
        <form onSubmit={handleSaveProfile} className="surface-raised p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <User size={16} className="text-[#b45309] dark:text-[#f0b232]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--t)]">Personal Details</h2>
            </div>
            <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#ffc619]/15 text-[#92400e] dark:text-[#ffd166] border border-[#f0b232]/30">
              UID: {user?.userId}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="space-y-1">
              <label htmlFor="settings-name" className="block font-semibold text-[var(--t)]">Full Name</label>
              <input
                id="settings-name"
                type="text"
                value={profileName}
                onChange={e => setProfileName(e.target.value)}
                className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#f0b232]"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="settings-email" className="block font-semibold text-[var(--t)]">Email (Primary)</label>
              <input
                id="settings-email"
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full min-h-[44px] bg-[var(--bg)]/60 border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t2)]"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="settings-phone" className="font-semibold text-[var(--t)]">
                  Phone
                </label>
                {user?.phone && (
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                      user.phoneVerified && phone.trim() === user.phone
                        ? 'bg-[#10b981]/15 text-[#065f46] dark:text-[#6ee7b7]'
                        : 'bg-[#ffc619]/15 text-[#92400e] dark:text-[#ffd166]'
                    }`}
                  >
                    {user.phoneVerified && phone.trim() === user.phone ? 'Verified' : 'Unverified'}
                  </span>
                )}
              </div>
              <p id="settings-phone-hint" className="text-[11px] text-[var(--t2)]">
                Include country code, e.g. +91 9876543210
              </p>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  id="settings-phone"
                  type="tel"
                  value={phone}
                  aria-invalid={Boolean(phoneError)}
                  aria-describedby={`settings-phone-hint${phoneError ? ' settings-phone-err' : ''}`}
                  onChange={e => {
                    setPhone(e.target.value);
                    if (phoneError && e.target.value.replace(/\D/g, '').length >= 7) setPhoneError(null);
                  }}
                  onBlur={e => {
                    const v = e.target.value.trim();
                    if (v && v.replace(/\D/g, '').length < 7) {
                      setPhoneError('Enter at least 7 digits including country code.');
                    } else {
                      setPhoneError(null);
                    }
                  }}
                  placeholder="+91 9876543210"
                  className={`flex-1 min-h-[44px] bg-[var(--bg)] border rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none ${
                    phoneError ? 'border-[#ef4444]' : 'border-[var(--line)] focus:border-[#f0b232]'
                  }`}
                />
                {phone.trim().length >= 7 && !(user?.phoneVerified && phone.trim() === user.phone) && (
                  <button
                    type="button"
                    disabled={verifyingPhone}
                    onClick={handleSendPhoneVerificationOtp}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#b45309]/40 dark:border-[#f0b232]/40 bg-[#ffc619]/15 text-[#92400e] dark:text-[#ffd166] font-semibold whitespace-nowrap hover:bg-[#ffc619]/25"
                  >
                    {verifyingPhone ? 'Sending...' : 'Verify OTP'}
                  </button>
                )}
              </div>
              {phoneError && (
                <p id="settings-phone-err" role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{phoneError}</span>
                </p>
              )}
              {phoneVerifyChallengeId && (
                <div className="animate-panel-swap flex gap-2 pt-1.5">
                  <input
                    id="settings-phone-otp"
                    type="text"
                    inputMode="numeric"
                    aria-label="6-digit SMS OTP"
                    maxLength={6}
                    value={phoneVerifyCode}
                    onChange={e => setPhoneVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit OTP"
                    className="flex-1 min-h-[44px] bg-[var(--bg)] border border-[#f0b232]/40 rounded-lg px-3 py-2 font-mono text-[var(--t)]"
                  />
                  <button
                    type="button"
                    disabled={verifyingPhone}
                    onClick={handleConfirmPhoneVerificationOtp}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#10b981] text-[#14110f] font-bold"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="settings-sex" className="block font-semibold text-[var(--t)]">Sex</label>
              <select
                id="settings-sex"
                value={sex}
                onChange={e => setSex(e.target.value as UserSex)}
                className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#f0b232]"
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#ffc619] hover:bg-[#ffd754] disabled:opacity-50 text-[#14110f] text-xs font-bold"
          >
            {saving ? 'Saving...' : 'Save Personal Info'}
          </button>
        </form>

        {/* Assistant & Privacy Preferences */}
        <form onSubmit={handleSavePreferences} className="surface-raised p-5 space-y-4">
          <h2 className="text-sm font-bold text-[var(--t)]">Assistant &amp; Privacy Preferences</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="pref-personality" className="block font-semibold text-[var(--t)]">
                Default Mode
              </label>
              <select
                id="pref-personality"
                value={personalityMode}
                onChange={e => setPersonalityMode(e.target.value as PersonalityMode)}
                className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#f0b232]"
              >
                {PERSONALITIES.map(mode => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-model" className="block font-semibold text-[var(--t)]">
                Default Model
              </label>
              <select
                id="pref-model"
                value={selectedModel}
                onChange={e => setSelectedModel(e.target.value)}
                className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#f0b232]"
              >
                <option value="pro">BANTAI Pro (7B Default)</option>
                <option value="lite">BANTAI Lite (3B Fast)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-language" className="block font-semibold text-[var(--t)]">
                Language
              </label>
              <select
                id="pref-language"
                value={language}
                onChange={e => setLanguage(e.target.value as 'hinglish' | 'hindi' | 'english')}
                className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#f0b232]"
              >
                {LANGUAGES.map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-1 text-xs">
            <label className="min-h-[44px] flex items-center gap-2.5 cursor-pointer text-[var(--t)]">
              <input
                type="checkbox"
                checked={personalMemoryEnabled}
                onChange={e => setPersonalMemoryEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#f0b232]"
              />
              <span>Personal memory extraction</span>
            </label>
            <div className="min-h-[44px] flex items-center gap-2.5 text-[var(--t)]">
              <button
                type="button"
                role="switch"
                aria-checked={crossUserOptIn}
                aria-label="Toggle cross-user training opt-in"
                onClick={() => setCrossUserOptIn(v => !v)}
                className="min-h-[44px] inline-flex items-center px-1"
              >
                <span
                  className={`w-10 h-6 rounded-full transition-colors p-0.5 flex items-center border ${
                    crossUserOptIn ? 'bg-[#10b981] border-[#059669] justify-end' : 'bg-[var(--s2)] border-[var(--line)] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white block" />
                </span>
              </button>
              <span>Cross-user LoRA training opt-in</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#ffc619] hover:bg-[#ffd754] disabled:opacity-50 text-[#14110f] text-xs font-bold"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        {/* Two-Factor Authentication */}
        <div className="surface-raised p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <ShieldCheck size={16} className="text-[#10b981]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--t)]">Two-Factor Authentication (TOTP)</h2>
              <span
                className={`font-mono text-[11px] font-black px-2.5 py-0.5 border border-[#111110] ${
                  user?.mfaEnabled
                    ? 'bg-[#10b981] text-[#111110]'
                    : 'bg-[#ffb800] text-[#111110]'
                }`}
              >
                {user?.mfaEnabled ? 'Two-Factor Auth: Enabled (TOTP)' : 'Two-Factor Auth: Not configured'}
              </span>
            </div>

            {!user?.mfaEnabled && !mfaSetupData && (
              <button
                type="button"
                disabled={saving}
                onClick={handleStartMfaSetup}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#ffc619] hover:bg-[#ffd754] text-[#14110f] text-xs font-bold flex items-center gap-1.5"
              >
                <KeyRound size={13} aria-hidden="true" />
                <span>Setup Authenticator MFA</span>
              </button>
            )}

            {user?.mfaEnabled && !disableMfaOpen && (
              <button
                type="button"
                onClick={() => setDisableMfaOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/30 text-[#b91c1c] dark:text-[#fca5a5] text-xs font-semibold"
              >
                Disable MFA
              </button>
            )}
          </div>

          {mfaSetupData && (
            <form onSubmit={handleConfirmMfa} className="animate-panel-swap p-4 rounded-xl bg-[var(--bg)] border border-[#f0b232]/40 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <TotpQrSvg uri={mfaSetupData.otpauthUri} />
                <div className="flex-1 min-w-0 space-y-2 text-xs">
                  <span className="font-mono text-[var(--t2)] uppercase text-[10px]">
                    Manual Base32 Secret
                  </span>
                  <p className="font-mono font-bold text-[#92400e] dark:text-[#ffd166] break-all select-all" data-testid="mfa-setup-secret">
                    {mfaSetupData.secret}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(mfaSetupData.secret).catch(() => {});
                      setCopiedMfaSecret(true);
                      showToast({ title: 'Authenticator secret copied', variant: 'success', durationMs: 2400 });
                      setTimeout(() => setCopiedMfaSecret(false), 2000);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--s1)] px-3 py-2 text-xs font-semibold text-[var(--t)] hover:border-[#ffb800]"
                  >
                    {copiedMfaSecret ? <AnimatedCheck size={14} className="text-[#10b981]" /> : <Copy size={13} aria-hidden="true" />}
                    <span>{copiedMfaSecret ? 'Secret Copied' : 'Copy Secret'}</span>
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="settings-mfa-code" className="block text-xs font-semibold text-[var(--t)]">
                  6-Digit Authenticator Code
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="settings-mfa-code"
                    type="text"
                    inputMode="numeric"
                    value={mfaVerifyCode}
                    aria-invalid={Boolean(mfaCodeError)}
                    aria-describedby={mfaCodeError ? 'settings-mfa-err' : undefined}
                    onChange={e => {
                      setMfaVerifyCode(e.target.value);
                      if (mfaCodeError && e.target.value.trim().length >= 6) setMfaCodeError(null);
                    }}
                    onBlur={e => {
                      if (e.target.value.trim() && e.target.value.trim().length < 6) {
                        setMfaCodeError('Enter the 6-digit code from your authenticator app.');
                      } else {
                        setMfaCodeError(null);
                      }
                    }}
                    placeholder="Enter 6-digit authenticator code"
                    className={`flex-1 min-h-[44px] bg-[var(--s1)] border rounded-lg px-3 py-2 text-xs text-[var(--t)] font-mono ${
                      mfaCodeError ? 'border-[#ef4444]' : 'border-[var(--line)]'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={saving || mfaVerifyCode.trim().length < 6}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#10b981] text-[#14110f] text-xs font-bold disabled:opacity-40"
                  >
                    Confirm &amp; Activate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaSetupData(null);
                      setMfaCodeError(null);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-[var(--t)] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
                {mfaCodeError && (
                  <p id="settings-mfa-err" role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                    <AlertCircle size={12} aria-hidden="true" />
                    <span>{mfaCodeError}</span>
                  </p>
                )}
              </div>
            </form>
          )}

          {recoveryCodes && (
            <div className="animate-panel-swap p-4 rounded-xl bg-[#ffc619]/10 border border-[#f0b232]/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#92400e] dark:text-[#ffd166]">One-Time Recovery Codes</span>
                <button
                  type="button"
                  onClick={handleCopyRecoveryCodes}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[var(--s1)] border border-[var(--line)] text-xs text-[var(--t)] flex items-center gap-1.5"
                >
                  {copiedRecovery ? <AnimatedCheck size={14} className="text-[#10b981]" /> : <Copy size={13} aria-hidden="true" />}
                  <span>{copiedRecovery ? 'Copied' : 'Copy All'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-[var(--t)]">
                {recoveryCodes.map(code => (
                  <div key={code} className="px-2.5 py-1.5 rounded bg-[var(--bg)] border border-[var(--line)] text-center">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          )}

          {disableMfaOpen && (
            <form onSubmit={handleDisableMfa} className="animate-panel-swap p-4 rounded-xl bg-[var(--bg)] border border-[#ef4444]/30 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {hasPassword && (
                  <div className="space-y-1">
                    <label htmlFor="settings-disable-mfa-pw" className="block font-semibold text-[var(--t)]">
                      Current Password
                    </label>
                    <input
                      id="settings-disable-mfa-pw"
                      type="password"
                      value={disableMfaPassword}
                      onChange={e => setDisableMfaPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full min-h-[44px] bg-[var(--s1)] border border-[var(--line)] rounded-lg px-3 py-2 text-xs text-[var(--t)]"
                    />
                  </div>
                )}
                <div className={`space-y-1 ${!hasPassword ? 'sm:col-span-2' : ''}`}>
                  <label htmlFor="settings-disable-mfa-code" className="block font-semibold text-[var(--t)]">
                    Authenticator or Recovery Code
                  </label>
                  <input
                    id="settings-disable-mfa-code"
                    type="text"
                    value={disableMfaCode}
                    onChange={e => setDisableMfaCode(e.target.value)}
                    placeholder="TOTP or Recovery code"
                    className="w-full min-h-[44px] bg-[var(--s1)] border border-[var(--line)] rounded-lg px-3 py-2 text-xs font-mono text-[var(--t)]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving} className="min-h-[44px] px-4 py-2 rounded-lg bg-[#ef4444] text-white text-xs font-semibold">
                  Confirm Disable MFA
                </button>
                <button type="button" onClick={() => setDisableMfaOpen(false)} className="min-h-[44px] px-4 py-2 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-[var(--t)] text-xs font-semibold">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Password & Sessions */}
        <form onSubmit={handleChangePassword} className="surface-raised p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-[#f0b232]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--t)]">
                {hasPassword ? 'Password & Session Management' : 'Set Account Password & Sessions'}
              </h2>
            </div>
            {!hasPassword && (
              <span className="font-mono text-[11px] font-black px-2.5 py-0.5 border border-[#111110] bg-[#ffb800] text-[#111110]">
                No password set yet
              </span>
            )}
          </div>
          {!hasPassword && (
            <p className="text-xs text-[var(--t2)]">
              You signed in with Google or Phone OTP. Add a password below to also sign in with your email address anytime.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            {hasPassword && (
              <div className="space-y-1">
                <label htmlFor="settings-current-pw" className="block font-semibold text-[var(--t)]">
                  Current Password
                </label>
                <input
                  id="settings-current-pw"
                  type="password"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-xs text-[var(--t)]"
                />
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="settings-new-pw" className="block font-semibold text-[var(--t)]">
                New Password
              </label>
              <p id="settings-new-pw-hint" className="text-[11px] text-[var(--t2)]">
                8 to 72 characters; avoid common words
              </p>
              <input
                id="settings-new-pw"
                type="password"
                value={newPassword}
                aria-invalid={Boolean(newPasswordError)}
                aria-describedby={`settings-new-pw-hint${newPasswordError ? ' settings-new-pw-err' : ''}`}
                onChange={e => {
                  setNewPassword(e.target.value);
                  if (newPasswordError && e.target.value.length >= 8 && e.target.value.length <= 72) {
                    setNewPasswordError(null);
                  }
                }}
                onBlur={e => {
                  if (e.target.value && (e.target.value.length < 8 || e.target.value.length > 72)) {
                    setNewPasswordError('New password must be between 8 and 72 characters.');
                  } else {
                    setNewPasswordError(null);
                  }
                }}
                placeholder="New password (8-72 chars)"
                className={`w-full min-h-[44px] bg-[var(--bg)] border rounded-xl px-3 py-2 text-xs text-[var(--t)] ${
                  newPasswordError ? 'border-[#ef4444]' : 'border-[var(--line)]'
                }`}
              />
              {newPasswordError && (
                <p id="settings-new-pw-err" role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                  <AlertCircle size={12} aria-hidden="true" />
                  <span>{newPasswordError}</span>
                </p>
              )}
              {newPassword.length > 0 && (
                <div className="grid grid-cols-4 gap-1 pt-1" aria-hidden="true">
                  {[1, 2, 3, 4].map(lvl => (
                    <span
                      key={lvl}
                      className={`h-1.5 rounded-full transition-colors ${
                        pwScore >= lvl
                          ? pwScore >= 3
                            ? 'bg-[#10b981]'
                            : pwScore === 2
                            ? 'bg-[#ffc619]'
                            : 'bg-[#ef4444]'
                          : 'bg-[var(--s2)]'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
            {!hasPassword && (
              <div className="space-y-1">
                <label htmlFor="settings-confirm-pw" className="block font-semibold text-[var(--t)]">
                  Confirm Password
                </label>
                <p className="text-[11px] text-[var(--t2)]">Re-enter to verify before saving</p>
                <input
                  id="settings-confirm-pw"
                  type="password"
                  value={confirmNewPassword}
                  onChange={e => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-2 text-xs text-[var(--t)]"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={
                saving ||
                !newPassword ||
                (hasPassword ? !currentPassword : newPassword !== confirmNewPassword || newPassword.length < 8)
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#ffc619] hover:bg-[#ffd754] disabled:opacity-40 text-[#14110f] text-xs font-bold"
            >
              {hasPassword ? 'Update Password' : 'Set Account Password'}
            </button>
            <button
              type="button"
              onClick={() => logout(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--s2)] hover:opacity-90 border border-[var(--line)] text-[var(--t)] text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut size={13} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => logout(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#ffc619]/15 border border-[#b45309]/40 dark:border-[#f0b232]/30 text-[#92400e] dark:text-[#ffd166] text-xs font-semibold"
            >
              Sign Out All Sessions
            </button>
          </div>
        </form>

        {/* Legal, Privacy & Ownership */}
        <div className="surface-raised p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--t)]">Legal, Compliance &amp; BANTAI Ownership</h2>
            <span className="text-[10px] font-mono text-[var(--t2)]">DPDP Act 2023 · IT Act · Apache 2.0</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/security"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--t)] hover:border-[#f0b232]"
            >
              Security Architecture
            </Link>
            <Link
              href="/privacy"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--t)] hover:border-[#f0b232]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--t)] hover:border-[#f0b232]"
            >
              Terms &amp; Conditions
            </Link>
            <Link
              href="/data-deletion"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--t)] hover:border-[#f0b232]"
            >
              Data Deletion &amp; Retention
            </Link>
            <Link
              href="/ownership"
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--bg)] border border-[var(--line)] text-xs text-[var(--t)] hover:border-[#f0b232]"
            >
              Ownership &amp; AUP
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('bantai:open-cookie-consent'))}
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[var(--s2)] border border-[var(--line)] text-xs font-semibold text-[var(--t)] hover:border-[#f0b232]"
            >
              Cookie Preferences
            </button>
          </div>
        </div>

        {/* Account Deletion (Progressive Disclosure Level 2) */}
        <div className="p-5 rounded-2xl bg-[#ef4444]/8 border border-[#ef4444]/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#b91c1c] dark:text-[#fca5a5]">
              <Trash2 size={16} aria-hidden="true" />
              <h2 className="text-sm font-bold">Erase Account &amp; Data</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowDeletePanel(v => !v)}
              aria-expanded={showDeletePanel}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#ef4444]/40 bg-[var(--bg)] text-xs font-semibold text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#ef4444]/10"
            >
              {showDeletePanel ? 'Hide Deletion Controls' : 'Account Deletion Options'}
            </button>
          </div>

          {showDeletePanel && (
            <div className="animate-panel-swap space-y-3 pt-1">
              <p id="settings-delete-hint" className="text-xs text-[#991b1b] dark:text-[#fca5a5]/85">
                Permanently erases your profile UID along with all conversations, memories, and documents. Type <strong className="font-mono">DELETE</strong> below to unlock.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <input
                  id="settings-delete-confirm"
                  type="text"
                  aria-label="Confirm permanent account deletion"
                  aria-describedby="settings-delete-hint"
                  value={deleteConfirmText}
                  onChange={e => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE to confirm"
                  className="sm:w-56 min-h-[44px] bg-[var(--bg)] border border-[#ef4444]/30 rounded-xl px-3 py-2 text-xs font-mono text-[var(--t)]"
                />
                <button
                  type="button"
                  disabled={wiping || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={handleWipeAccount}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#ef4444] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  {wiping && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                  <span>Delete Account Forever</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

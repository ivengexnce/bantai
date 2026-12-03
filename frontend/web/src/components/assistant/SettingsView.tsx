'use client';

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { PersonalityMode, UserSex } from '@bantai/shared';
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
  Loader2,
  Smartphone
} from 'lucide-react';

const PERSONALITIES: PersonalityMode[] = ['balanced', 'professional', 'developer', 'academic'];
const LANGUAGES: Array<'hinglish' | 'hindi' | 'english'> = ['hinglish', 'hindi', 'english'];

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

  // Personal PII state (MongoDB encrypted)
  const [profileName, setProfileName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [sex, setSex] = useState<UserSex>(user?.sex || 'prefer_not_to_say');
  const [address, setAddress] = useState(user?.address || '');

  // Preferences state
  const [language, setLanguage] = useState<'hinglish' | 'hindi' | 'english'>(
    user?.preferences?.language || 'hinglish'
  );
  const [personalMemoryEnabled, setPersonalMemoryEnabled] = useState<boolean>(
    user?.learningConsent?.personalMemoryEnabled ?? true
  );
  const [crossUserOptIn, setCrossUserOptIn] = useState<boolean>(
    user?.learningConsent?.crossUserTrainingOptIn ?? false
  );

  // Password update state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // MFA state
  const [mfaSetupData, setMfaSetupData] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [disableMfaOpen, setDisableMfaOpen] = useState(false);
  const [disableMfaPassword, setDisableMfaPassword] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');

  // Account deletion & pairing state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [wiping, setWiping] = useState(false);
  const [pairingUrls, setPairingUrls] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    api.getRuntimeGuide()
      .then(g => setPairingUrls(g.mobilePairingUrls || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name || '');
    setPhone(user.phone || '');
    setSex(user.sex || 'prefer_not_to_say');
    setAddress(user.address || '');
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
        sex,
        address: address.trim()
      });
      setUser(updated);
      setStatusMessage('Personal profile saved & encrypted in MongoDB.');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to update profile.');
    } finally {
      setSaving(false);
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
    setSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setStatusMessage('Password updated and previous sessions invalidated.');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to change password.');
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
      const res = await api.disableMfa(disableMfaPassword, disableMfaCode.trim());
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
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0f] asphalt-grain text-[#f4f1ea] p-4 sm:p-6 overflow-y-auto">
      <div className="max-w-4xl mx-auto w-full space-y-6 pb-8">
        <div className="border-b border-[#f4f1ea]/8 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <Sliders size={18} className="text-[#f0b232]" />
            <h2 className="font-display text-base font-bold text-[#f4f1ea] tracking-tight">
              Preferences &amp; Account Security
            </h2>
          </div>
          <p className="text-xs text-[#a3a8b8]">
            Manage your MongoDB UID profile, personal details, 2FA security, and mobile pairing.
          </p>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-xl bg-[#10b981]/12 border border-[#10b981]/35 text-[#6ee7b7] text-xs flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#fca5a5] text-xs flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* MongoDB UID Identity + Sensitive Profile Info */}
        <form onSubmit={handleSaveProfile} className="surface-raised p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <User size={16} className="text-[#f0b232]" />
              <h3 className="text-sm font-bold text-[#f4f1ea]">Identity &amp; Encrypted Personal Profile</h3>
            </div>
            <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#f0b232]/15 text-[#ffd166] border border-[#f0b232]/30">
              UID: {user?.userId}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="text-[#a3a8b8]">Full Name</label>
              <input
                type="text"
                value={profileName}
                onChange={e => setProfileName(e.target.value)}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#a3a8b8]">Email (Primary)</label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full bg-[#0a0a0f]/60 border border-[#f4f1ea]/8 rounded-xl px-3 py-2 text-[#8e95aa]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#a3a8b8]">Phone (AES-256 Encrypted in MongoDB)</label>
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[#a3a8b8]">Sex</label>
              <select
                value={sex}
                onChange={e => setSex(e.target.value as UserSex)}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              >
                <option value="prefer_not_to_say">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[#a3a8b8]">Address (AES-256 Encrypted in MongoDB)</label>
              <input
                type="text"
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="Street, City, State, PIN"
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-50 text-[#0a0a0f] text-xs font-bold"
          >
            {saving ? 'Saving...' : 'Save Personal Info'}
          </button>
        </form>

        {/* Assistant & Privacy Preferences */}
        <form onSubmit={handleSavePreferences} className="surface-raised p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#f4f1ea]">Assistant &amp; Privacy Preferences</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="pref-personality" className="block text-[#a3a8b8]">
                Default Mode
              </label>
              <select
                id="pref-personality"
                value={personalityMode}
                onChange={e => setPersonalityMode(e.target.value as PersonalityMode)}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              >
                {PERSONALITIES.map(mode => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-model" className="block text-[#a3a8b8]">
                Default Model
              </label>
              <select
                id="pref-model"
                value={selectedModel}
                onChange={e => setSelectedModel(e.target.value)}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              >
                <option value="pro">BANTAI Pro (7B Default)</option>
                <option value="lite">BANTAI Lite (3B Fast)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-language" className="block text-[#a3a8b8]">
                Language
              </label>
              <select
                id="pref-language"
                value={language}
                onChange={e => setLanguage(e.target.value as 'hinglish' | 'hindi' | 'english')}
                className="w-full bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-[#f4f1ea] focus:outline-none focus:border-[#f0b232]"
              >
                {LANGUAGES.map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-[#ebe7de]">
              <input
                type="checkbox"
                checked={personalMemoryEnabled}
                onChange={e => setPersonalMemoryEnabled(e.target.checked)}
                className="accent-[#f0b232]"
              />
              <span>Personal memory extraction</span>
            </label>
            <div className="flex items-center gap-2 text-[#ebe7de]">
              <button
                type="button"
                role="switch"
                aria-checked={crossUserOptIn}
                aria-label="Toggle cross-user training opt-in"
                onClick={() => setCrossUserOptIn(v => !v)}
                className={`w-9 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                  crossUserOptIn ? 'bg-[#10b981] justify-end' : 'bg-[#f4f1ea]/15 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white block" />
              </button>
              <span>Cross-user LoRA training opt-in</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-50 text-[#0a0a0f] text-xs font-bold"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        {/* Mobile App Pairing */}
        {pairingUrls.length > 0 && (
          <div className="surface-raised p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Smartphone size={16} className="text-[#f0b232]" />
              <h3 className="text-sm font-bold text-[#f4f1ea]">Mobile App LAN Pairing URLs</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {pairingUrls.map(url => (
                <code key={url} className="px-2.5 py-1 rounded-lg bg-[#0a0a0f] border border-[#f4f1ea]/12 text-[11px] font-mono text-[#ffd166] select-all">
                  {url}
                </code>
              ))}
            </div>
          </div>
        )}

        {/* Two-Factor Authentication */}
        <div className="surface-raised p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-[#10b981]" />
              <h3 className="text-sm font-bold text-[#f4f1ea]">Two-Factor Authentication (TOTP)</h3>
            </div>

            {!user?.mfaEnabled && !mfaSetupData && (
              <button
                type="button"
                disabled={saving}
                onClick={handleStartMfaSetup}
                className="px-3.5 py-1.5 rounded-lg bg-[#f0b232] hover:bg-[#ffd166] text-[#0a0a0f] text-xs font-bold flex items-center gap-1.5"
              >
                <KeyRound size={13} />
                <span>Setup Authenticator MFA</span>
              </button>
            )}

            {user?.mfaEnabled && !disableMfaOpen && (
              <button
                type="button"
                onClick={() => setDisableMfaOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#ef4444]/15 border border-[#ef4444]/30 text-[#fca5a5] text-xs font-semibold"
              >
                Disable MFA
              </button>
            )}
          </div>

          {mfaSetupData && (
            <form onSubmit={handleConfirmMfa} className="p-4 rounded-xl bg-[#0a0a0f] border border-[#f0b232]/40 space-y-3">
              <div className="space-y-1 text-xs">
                <span className="font-mono text-[#6c7388] uppercase text-[10px]">Manual Base32 Secret</span>
                <p className="font-mono text-[#ffd166] break-all select-all" data-testid="mfa-setup-secret">
                  {mfaSetupData.secret}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={mfaVerifyCode}
                  onChange={e => setMfaVerifyCode(e.target.value)}
                  placeholder="Enter 6-digit authenticator code"
                  className="flex-1 bg-[#11121a] border border-[#f4f1ea]/12 rounded-lg px-3 py-2 text-xs text-[#f4f1ea] font-mono"
                />
                <button
                  type="submit"
                  disabled={saving || mfaVerifyCode.trim().length < 6}
                  className="px-4 py-2 rounded-lg bg-[#10b981] text-[#0a0a0f] text-xs font-bold"
                >
                  Confirm &amp; Activate
                </button>
                <button
                  type="button"
                  onClick={() => setMfaSetupData(null)}
                  className="px-3 py-2 rounded-lg bg-[#f4f1ea]/8 text-[#a3a8b8] text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {recoveryCodes && (
            <div className="p-4 rounded-xl bg-[#f0b232]/10 border border-[#f0b232]/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#ffd166]">One-Time Recovery Codes</span>
                <button
                  type="button"
                  onClick={handleCopyRecoveryCodes}
                  className="px-2.5 py-1 rounded-lg bg-black/40 text-[11px] text-[#f4f1ea] flex items-center gap-1"
                >
                  {copiedRecovery ? <Check size={12} className="text-[#10b981]" /> : <Copy size={12} />}
                  <span>{copiedRecovery ? 'Copied' : 'Copy All'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-[#f4f1ea]">
                {recoveryCodes.map(code => (
                  <div key={code} className="px-2.5 py-1.5 rounded bg-[#0a0a0f] border border-[#f4f1ea]/10 text-center">
                    {code}
                  </div>
                ))}
              </div>
            </div>
          )}

          {disableMfaOpen && (
            <form onSubmit={handleDisableMfa} className="p-4 rounded-xl bg-[#0a0a0f] border border-[#ef4444]/30 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={disableMfaPassword}
                  onChange={e => setDisableMfaPassword(e.target.value)}
                  placeholder="Current password"
                  className="bg-[#11121a] border border-[#f4f1ea]/12 rounded-lg px-3 py-2 text-xs text-[#f4f1ea]"
                />
                <input
                  type="text"
                  value={disableMfaCode}
                  onChange={e => setDisableMfaCode(e.target.value)}
                  placeholder="TOTP or Recovery code"
                  className="bg-[#11121a] border border-[#f4f1ea]/12 rounded-lg px-3 py-2 text-xs font-mono text-[#f4f1ea]"
                />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#ef4444] text-white text-xs font-semibold">
                  Confirm Disable MFA
                </button>
                <button type="button" onClick={() => setDisableMfaOpen(false)} className="px-3 py-2 rounded-lg bg-[#f4f1ea]/8 text-[#a3a8b8] text-xs">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Password & Sessions */}
        <form onSubmit={handleChangePassword} className="surface-raised p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock size={16} className="text-[#f0b232]" />
            <h3 className="text-sm font-bold text-[#f4f1ea]">Password &amp; Session Management</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-xs text-[#f4f1ea]"
            />
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (8-72 chars)"
              className="bg-[#0a0a0f] border border-[#f4f1ea]/12 rounded-xl px-3 py-2 text-xs text-[#f4f1ea]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || !currentPassword || !newPassword}
              className="px-4 py-2 rounded-xl bg-[#f0b232] hover:bg-[#ffd166] disabled:opacity-40 text-[#0a0a0f] text-xs font-bold"
            >
              Update Password
            </button>
            <button
              type="button"
              onClick={() => logout(false)}
              className="px-3.5 py-2 rounded-xl bg-[#f4f1ea]/8 text-[#ebe7de] text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut size={13} />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => logout(true)}
              className="px-3.5 py-2 rounded-xl bg-[#f0b232]/15 border border-[#f0b232]/30 text-[#ffd166] text-xs font-semibold"
            >
              Sign Out All Sessions
            </button>
          </div>
        </form>

        {/* Danger Zone */}
        <div className="p-5 rounded-2xl bg-[#ef4444]/8 border border-[#ef4444]/30 space-y-3">
          <div className="flex items-center gap-2 text-[#fca5a5]">
            <Trash2 size={16} />
            <h3 className="text-sm font-bold">Danger Zone — Erase Account &amp; Data</h3>
          </div>
          <p className="text-xs text-[#fca5a5]/80">
            Permanently erases your MongoDB profile &amp; UID along with all Firebase conversations, memories, and documents.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <input
              type="text"
              value={deleteConfirmText}
              onChange={e => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="sm:w-56 bg-[#0a0a0f] border border-[#ef4444]/30 rounded-xl px-3 py-2 text-xs font-mono text-[#f4f1ea]"
            />
            <button
              type="button"
              disabled={wiping || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
              onClick={handleWipeAccount}
              className="px-4 py-2 rounded-xl bg-[#ef4444] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              {wiping && <Loader2 size={13} className="animate-spin" />}
              <span>Delete Account Forever</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

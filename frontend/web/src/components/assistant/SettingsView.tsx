'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import qrcode from 'qrcode-generator';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { resolveModel } from '../../lib/models';
import { PersonalityMode, UserSex } from '@bantai/shared';
import { AnimatedCheck, useToast } from '../ui/ToastProvider';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SidebarUserFooter } from '../layout/SidebarUserFooter';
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
  Loader2,
  Search,
  Gauge,
  Palette,
  Keyboard,
  Scale,
  Clock,
  Activity,
  BarChart3,
  Sun,
  Moon,
  Key,
  MonitorSmartphone,
  Bell,
  CreditCard,
  Wallet as WalletIcon,
  Code2,
  FolderKanban,
  Sparkles,
  Archive,
  LucideIcon
} from 'lucide-react';

const PERSONALITIES: PersonalityMode[] = ['balanced', 'professional', 'developer', 'academic'];
const LANGUAGES: Array<'hinglish' | 'hindi' | 'english'> = ['hinglish', 'hindi', 'english'];

type SettingsSectionId =
  | 'general'
  | 'notifications'
  | 'account'
  | 'appearance'
  | 'usage'
  | 'billing'
  | 'wallet'
  | 'models'
  | 'developer-api'
  | 'project-settings'
  | 'skills'
  | 'security'
  | 'shortcuts'
  | 'apps'
  | 'archived'
  | 'privacy';

interface SettingsNavItem {
  id: SettingsSectionId;
  label: string;
  keywords: string;
  icon: LucideIcon;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  { id: 'general', label: 'General', keywords: 'preferences mode model language memory lora 2fa mfa totp export delete reset', icon: Sliders },
  { id: 'notifications', label: 'Notifications', keywords: 'alerts reply email tips notifications', icon: Bell },
  { id: 'account', label: 'Account', keywords: 'profile name email phone otp sms google uid linked role', icon: User },
  { id: 'appearance', label: 'Appearance', keywords: 'theme dark light obsidian newsprint color accent violet blue orange mascot compact size motion', icon: Palette },
  { id: 'usage', label: 'Usage', keywords: 'activity stats tokens heatmap conversations engine ollama', icon: Gauge },
  { id: 'billing', label: 'Billing', keywords: 'plan receipts company billing email', icon: CreditCard },
  { id: 'wallet', label: 'Wallet', keywords: 'balance transactions alert', icon: WalletIcon },
  { id: 'models', label: 'Model Providers', keywords: 'ollama local weights pro lite 7b 3b engine', icon: Key },
  { id: 'developer-api', label: 'Developer API', keywords: 'webhook logs api keys', icon: Code2 },
  { id: 'project-settings', label: 'Project settings', keywords: 'project name rules custom instructions code language', icon: FolderKanban },
  { id: 'skills', label: 'Skills', keywords: 'debugging study writing examples skills', icon: Sparkles },
  { id: 'security', label: 'Security & Access', keywords: 'password totp 2fa mfa recovery sign out delete', icon: ShieldCheck },
  { id: 'shortcuts', label: 'Keyboard shortcuts', keywords: 'keys ctrl k enter escape submit search settings', icon: Keyboard },
  { id: 'apps', label: 'Apps & downloads', keywords: 'mobile android expo lan ollama cli install', icon: MonitorSmartphone },
  { id: 'archived', label: 'Archived', keywords: 'archive restore history threads', icon: Archive },
  { id: 'privacy', label: 'Privacy & Legal', keywords: 'terms privacy policy ownership data deletion cookie', icon: Scale }
];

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
    <div className="inline-flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3.5 border border-black/15 shadow-sm shrink-0">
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
    theme,
    toggleTheme,
    conversations,
    allConversations,
    setConversations,
    setActiveConversationId,
    refreshConversations,
    toggleArchiveConversation,
    desktopSettings,
    updateDesktopSettings,
    resetDesktopSettings,
    personalityMode,
    setPersonalityMode,
    selectedModel,
    setSelectedModel,
    logout,
    wipeAccount
  } = useApp();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsSectionId>('general');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'delete-chats' | 'reset-settings' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [ollamaStatus, setOllamaStatus] = useState<{ isAlive: boolean; modelCount: number; models: string[] }>({
    isAlive: false,
    modelCount: 0,
    models: []
  });
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [memoryCount, setMemoryCount] = useState(0);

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

  useEffect(() => {
    try {
      const targetTab = window.sessionStorage.getItem('bantai_target_settings_tab') as SettingsSectionId | null;
      if (targetTab && SETTINGS_NAV.some(item => item.id === targetTab)) {
        window.sessionStorage.removeItem('bantai_target_settings_tab');
        setActiveTab(targetTab);
      }
    } catch {
    }
    const onToggleSidebar = () => setSidebarCollapsed(c => !c);
    const onOpenTab = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail as SettingsSectionId;
      if (detail && SETTINGS_NAV.some(item => item.id === detail)) {
        setActiveTab(detail);
      }
    };
    window.addEventListener('bantai:toggle-sidebar', onToggleSidebar);
    window.addEventListener('bantai:open-settings-tab', onOpenTab);
    api.getHealth()
      .then(res => {
        if (res?.aiEngine) {
          const list = Array.isArray(res.aiEngine.availableModels) ? res.aiEngine.availableModels : [];
          setOllamaStatus({
            isAlive: Boolean(res.aiEngine.isAlive),
            modelCount: list.length,
            models: list
          });
        }
      })
      .catch(() => {});
    api.getMemories()
      .then(list => setMemoryCount(Array.isArray(list) ? list.length : 0))
      .catch(() => {});
    api.getRuntimeGuide()
      .then(guide => {
        if (Array.isArray(guide?.mobilePairingUrls)) {
          setLanUrls(guide.mobilePairingUrls);
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('bantai:toggle-sidebar', onToggleSidebar);
      window.removeEventListener('bantai:open-settings-tab', onOpenTab);
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('bantai:sidebar-visibility', { detail: { open: !sidebarCollapsed } })
    );
  }, [sidebarCollapsed]);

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

  // Compute real activity metrics for the Usage panel from live user conversations
  const activityGridCells = useMemo(() => {
    const countsByDay = new Map<string, number>();
    for (const c of conversations) {
      const iso = (c.updatedAt || c.createdAt || '').slice(0, 10);
      if (iso) countsByDay.set(iso, (countsByDay.get(iso) || 0) + 1);
    }
    const today = new Date();
    const totalCells = 53 * 7;
    const cells: Array<{ hidden: boolean; count: number; dateStr: string }> = [];
    for (let idx = 0; idx < totalCells; idx++) {
      const col = Math.floor(idx / 7);
      const row = idx % 7;
      const hidden = (col === 0 && row < 2) || (col === 52 && row > 2);
      const daysAgo = totalCells - 1 - idx;
      const d = new Date(today.getTime() - daysAgo * 86_400_000);
      const dateStr = d.toISOString().slice(0, 10);
      cells.push({ hidden, count: countsByDay.get(dateStr) || 0, dateStr });
    }
    return cells;
  }, [conversations]);

  const recent7DaysChats = useMemo(() => {
    const cutoff = Date.now() - 7 * 86_400_000;
    return conversations.filter(c => new Date(c.updatedAt || c.createdAt || 0).getTime() >= cutoff).length;
  }, [conversations]);

  const filteredNav = SETTINGS_NAV.filter(item => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.keywords.includes(q);
  });

  const currentModelInfo = resolveModel(selectedModel);

  const renderMfaCard = () => (
    <div className="rounded-[18px] bittu-glass-card p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <ShieldCheck size={16} className="text-[var(--bt-shell-green,#a6e275)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Two-Factor Authentication (TOTP)</h2>
          <span
            className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
              user?.mfaEnabled
                ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] border-[rgb(var(--bt-shell-accent-rgb)/0.35)] text-[var(--bt-shell-green,#a6e275)]'
                : 'bg-black/[0.05] dark:bg-white/[0.06] border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-mute,#8f9994)]'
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
            className="bittu-send-btn min-h-[44px] px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <KeyRound size={13} aria-hidden="true" />
            <span>Setup Authenticator MFA</span>
          </button>
        )}

        {user?.mfaEnabled && !disableMfaOpen && (
          <button
            type="button"
            onClick={() => setDisableMfaOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-[#ef4444]/12 border border-[#ef4444]/30 text-[#b91c1c] dark:text-[#fca5a5] text-xs font-semibold"
          >
            Disable MFA
          </button>
        )}
      </div>

      {mfaSetupData && (
        <form onSubmit={handleConfirmMfa} className="animate-panel-swap p-4 rounded-xl bg-[var(--bg)] border border-[#ffb800]/40 space-y-4">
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
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-black/15 dark:border-white/[0.12] bg-[var(--s1)] px-3.5 py-2 text-xs font-semibold text-[var(--t)] hover:border-[#ffb800]"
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
                className={`flex-1 min-h-[44px] bg-[var(--s1)] border rounded-xl px-3 py-2 text-xs text-[var(--t)] font-mono ${
                  mfaCodeError ? 'border-[#ef4444]' : 'border-black/15 dark:border-white/[0.12]'
                }`}
              />
              <button
                type="submit"
                disabled={saving || mfaVerifyCode.trim().length < 6}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#3ce8a6] text-[#111110] text-xs font-bold disabled:opacity-40"
              >
                Confirm &amp; Activate
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaSetupData(null);
                  setMfaCodeError(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--s2)] border border-black/10 dark:border-white/[0.1] text-[var(--t)] text-xs font-semibold"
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
        <div className="animate-panel-swap p-4 rounded-xl bg-[#ffb800]/10 border border-[#ffb800]/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#92400e] dark:text-[#ffd166]">One-Time Recovery Codes</span>
            <button
              type="button"
              onClick={handleCopyRecoveryCodes}
              className="min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--s1)] border border-black/10 dark:border-white/[0.1] text-xs text-[var(--t)] flex items-center gap-1.5"
            >
              {copiedRecovery ? <AnimatedCheck size={14} className="text-[#10b981]" /> : <Copy size={13} aria-hidden="true" />}
              <span>{copiedRecovery ? 'Copied' : 'Copy All'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-[var(--t)]">
            {recoveryCodes.map(code => (
              <div key={code} className="px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-black/10 dark:border-white/[0.08] text-center">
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
                  className="w-full min-h-[44px] bg-[var(--s1)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-xs text-[var(--t)]"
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
                className="w-full min-h-[44px] bg-[var(--s1)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-xs font-mono text-[var(--t)]"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="min-h-[44px] px-4 py-2 rounded-full bg-[#ef4444] text-white text-xs font-semibold">
              Confirm Disable MFA
            </button>
            <button type="button" onClick={() => setDisableMfaOpen(false)} className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--s2)] border border-black/10 dark:border-white/[0.1] text-[var(--t)] text-xs font-semibold">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full overflow-hidden text-[var(--bt-shell-text,#f2f4f2)]">
      {/* Left Settings Sidebar matching HTML & Screenshot */}
      {!sidebarCollapsed && (
        <aside
          aria-label="Settings categories"
          className="bittu-side-tint w-full md:w-[253px] border-b md:border-b-0 md:border-r border-[var(--bt-shell-line,#ffffff14)] flex flex-col justify-between shrink-0 overflow-hidden"
        >
          <div className="bittu-sidebar-swap p-3.5 md:pt-5 md:px-2.5 flex-1 overflow-y-auto">
            <h2 className="font-display text-lg font-bold text-[var(--bt-shell-text,#f2f4f2)] px-2 mb-5">
              Settings
            </h2>

            <label className="flex items-center gap-2 h-9 px-3 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-card,#121516)] text-[var(--bt-shell-mute,#8f9994)] focus-within:border-[var(--bt-shell-green,#a6e275)] mb-3 transition-colors">
              <Search size={14} className="shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={e => setSidebarSearch(e.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
                className="w-full bg-transparent border-0 outline-none text-xs text-[var(--bt-shell-text,#f2f4f2)] placeholder-[var(--bt-shell-mute,#8f9994)]"
              />
            </label>

            <nav className="bittu-sidebar-stagger flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
              {filteredNav.map(item => {
                const Icon = item.icon;
                const isSelected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`bittu-side-row relative min-h-[38px] px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2.5 shrink-0 md:w-full text-left transition-all ${
                      isSelected
                        ? 'bg-black/[0.06] dark:bg-[#1b1a20]/90 border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-text,#f2f4f2)] font-semibold'
                        : 'border-transparent text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-[var(--bt-shell-green,#a6e275)] transition-all ${
                        isSelected ? 'h-3/5 shadow-[0_0_10px_rgb(var(--bt-shell-accent-rgb)/0.65)]' : 'h-0'
                      }`}
                    />
                    <Icon size={15} className={isSelected ? 'text-[var(--bt-shell-green,#a6e275)]' : ''} />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="hidden md:block">
            <SidebarUserFooter />
          </div>
        </aside>
      )}

      {/* Right Focused Canvas */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-6 sm:py-9">
        <div className="max-w-[900px] mx-auto space-y-6 pb-10">
          <div className="sr-only" aria-live="polite" aria-atomic="true">
            {copiedRecovery ? 'Recovery codes copied to clipboard.' : ''}
          </div>

          {statusMessage && (
            <div role="status" aria-live="polite" className="animate-panel-swap p-3.5 rounded-2xl bg-[#10b981]/12 border border-[#10b981]/35 text-[#065f46] dark:text-[#6ee7b7] text-xs flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div role="alert" aria-live="assertive" className="animate-shake p-3.5 rounded-2xl bg-[#ef4444]/12 border border-[#ef4444]/35 text-[#b91c1c] dark:text-[#fca5a5] text-xs flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* GENERAL TAB */}
          {activeTab === 'general' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">
                  Preferences &amp; Account Security
                </h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">
                  Tune your default assistant mode, local weights, personal memory opt-ins, and two-step protection.
                </p>
              </div>

              <form onSubmit={handleSavePreferences} className="bittu-glass-card rounded-[18px] p-5 space-y-4">
                <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Assistant &amp; Privacy Preferences</h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <label htmlFor="pref-personality" className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      Default Mode
                    </label>
                    <select
                      id="pref-personality"
                      value={personalityMode}
                      onChange={e => setPersonalityMode(e.target.value as PersonalityMode)}
                      className="w-full min-h-[44px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)] focus:outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
                    >
                      {PERSONALITIES.map(mode => (
                        <option key={mode} value={mode}>{mode}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pref-model" className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      Default Model
                    </label>
                    <select
                      id="pref-model"
                      value={selectedModel}
                      onChange={e => setSelectedModel(e.target.value)}
                      className="w-full min-h-[44px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)] focus:outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
                    >
                      <option value="pro">BANTAI Pro (7B Default)</option>
                      <option value="lite">BANTAI Lite (3B Fast)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pref-language" className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      Language
                    </label>
                    <select
                      id="pref-language"
                      value={language}
                      onChange={e => setLanguage(e.target.value as 'hinglish' | 'hindi' | 'english')}
                      className="w-full min-h-[44px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)] focus:outline-none focus:border-[var(--bt-shell-green,#a6e275)]"
                    >
                      {LANGUAGES.map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 pt-1 text-xs">
                  <label className="min-h-[44px] flex items-center gap-2.5 cursor-pointer text-[var(--bt-shell-text,#f2f4f2)]">
                    <input
                      type="checkbox"
                      checked={personalMemoryEnabled}
                      onChange={e => setPersonalMemoryEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                    />
                    <span>Personal memory extraction</span>
                  </label>
                  <div className="min-h-[44px] flex items-center gap-2.5 text-[var(--bt-shell-text,#f2f4f2)]">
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
                          crossUserOptIn ? 'bg-[var(--bt-shell-green,#a6e275)] border-[var(--bt-shell-green,#a6e275)] justify-end' : 'bg-[var(--bt-shell-card,#121516)] border-[var(--bt-shell-line,#ffffff14)] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                      </span>
                    </button>
                    <span>Cross-user LoRA training opt-in</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="bittu-send-btn min-h-[44px] px-5 py-2 rounded-full disabled:opacity-50 text-xs font-bold transition-all"
                >
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </form>

              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Desktop Behavior &amp; Data Controls</h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1.5">
                    <span className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Display name</span>
                    <input
                      type="text"
                      value={desktopSettings.displayName}
                      onChange={e => updateDesktopSettings({ displayName: e.target.value })}
                      placeholder="Bantai will address you as..."
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Response style</span>
                    <select
                      value={desktopSettings.responseStyle}
                      onChange={e => updateDesktopSettings({ responseStyle: e.target.value as 'Balanced' | 'Fast' | 'Detailed' })}
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)]"
                    >
                      <option value="Balanced">Balanced</option>
                      <option value="Fast">Fast</option>
                      <option value="Detailed">Detailed</option>
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">Start in</span>
                    <select
                      value={desktopSettings.startMode}
                      onChange={e => {
                        const val = e.target.value as 'Chat' | 'Code';
                        updateDesktopSettings({ startMode: val });
                        setPersonalityMode(val === 'Code' ? 'developer' : 'balanced');
                      }}
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)]"
                    >
                      <option value="Chat">Chat</option>
                      <option value="Code">Code</option>
                    </select>
                  </label>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer pt-1 text-[var(--bt-shell-text,#f2f4f2)]">
                  <input
                    type="checkbox"
                    checked={desktopSettings.ctrlEnterSend}
                    onChange={e => updateDesktopSettings({ ctrlEnterSend: e.target.checked })}
                    className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                  />
                  <span>Send with Ctrl/⌘ + Enter (Enter inserts newline instead)</span>
                </label>

                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[var(--bt-shell-line,#ffffff14)]">
                  <button
                    type="button"
                    onClick={async () => {
                      const summary = conversations.map(c => `# ${c.title} (${c.personalityMode}, ${c.modelId})`).join('\n');
                      await navigator.clipboard.writeText(summary || 'No chats yet').catch(() => {});
                      showToast({ title: 'Chat titles exported to clipboard', variant: 'success', durationMs: 2200 });
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] hover:border-[var(--bt-shell-green,#a6e275)] font-semibold"
                  >
                    Export chats
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('delete-chats')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#ef4444]/40 text-[#ef4444] font-semibold hover:bg-[#ef4444]/10"
                  >
                    Delete all chats
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('reset-settings')}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#ef4444]/40 text-[#ef4444] font-semibold hover:bg-[#ef4444]/10"
                  >
                    Reset settings
                  </button>
                </div>
              </div>

              {renderMfaCard()}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Notifications</h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Control reply alerts, updates, and tips saved to this workstation.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs">
                {[
                  { key: 'nReply' as const, label: 'Reply ready chime / highlight', hint: 'Notify when long local responses finish' },
                  { key: 'nEmail' as const, label: 'Security email updates', hint: 'Receive digests on sign-in or 2FA changes' },
                  { key: 'nTips' as const, label: 'Product tips', hint: 'Occasional Hinglish shortcuts and workflow hints' }
                ].map(item => (
                  <label key={item.key} className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
                    <span>
                      <span className="font-semibold block text-[var(--bt-shell-text,#f2f4f2)]">{item.label}</span>
                      <span className="text-[var(--bt-shell-mute,#8f9994)]">{item.hint}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={desktopSettings[item.key]}
                      onChange={e => updateDesktopSettings({ [item.key]: e.target.checked })}
                      className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* USAGE TAB (Exact HTML Structure + Real Local Metrics + Exact HTML Palette) */}
          {activeTab === 'usage' && (
            <div className="space-y-6 animate-panel-swap">
              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                Usage
              </h1>

              {/* Local Allowance / Engine Status */}
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                  <Clock size={15} className="text-[var(--bt-shell-green,#a6e275)]" />
                  <span>Local Silicon</span>
                </h2>
                <div className="bittu-glass-card rounded-[18px] p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      {ollamaStatus.isAlive
                        ? `Ollama Live (${ollamaStatus.modelCount} local weight${ollamaStatus.modelCount === 1 ? '' : 's'})`
                        : 'Built-in Offline Helper Active'}
                    </span>
                    <span className="font-mono text-[var(--bt-shell-mute,#8f9994)]">
                      Unlimited · ₹0 API egress
                    </span>
                  </div>
                  <div className="h-[5px] w-full rounded-[3px] bg-black/[0.08] dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-[3px] bg-[var(--bt-shell-green,#a6e275)] transition-all"
                      style={{ width: ollamaStatus.isAlive ? '100%' : '62%' }}
                    />
                  </div>
                </div>
              </section>

              {/* Activity + 53-week grid */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                    <Activity size={15} className="text-[var(--bt-shell-green,#a6e275)]" />
                    <span>Activity</span>
                  </h2>
                  <button
                    type="button"
                    onClick={async () => {
                      const summary = `BANTAI Local Stats — Conversations: ${conversations.length} · Model: ${currentModelInfo.shortName} · Third-party API spend: ₹0.00`;
                      await navigator.clipboard.writeText(summary).catch(() => {});
                      showToast({ title: 'Usage summary copied', variant: 'success', durationMs: 2400 });
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-[7px] bg-[#e8dcc0] hover:brightness-110 text-[#111] text-[13px] font-medium transition-all"
                  >
                    Share
                  </button>
                </div>

                <div className="bittu-glass-card rounded-[18px] p-5 space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Conversations</div>
                      <div className="font-display text-[28px] font-semibold text-[var(--bt-shell-text,#f2f4f2)] mt-0.5 tabular-nums">
                        {conversations.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">External API spend</div>
                      <div className="font-display text-[28px] font-semibold text-[var(--bt-shell-green,#a6e275)] mt-0.5 tabular-nums">
                        ₹0.00
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Active model</div>
                      <div className="font-display text-xl font-semibold text-[var(--bt-shell-text,#f2f4f2)] mt-2">
                        {currentModelInfo.shortName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Saved notes</div>
                      <div className="font-display text-[28px] font-semibold text-[var(--bt-shell-text,#f2f4f2)] mt-0.5 tabular-nums">
                        {memoryCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Security</div>
                      <div className="font-display text-lg font-semibold text-[var(--bt-shell-text,#f2f4f2)] mt-2">
                        {user?.mfaEnabled ? '2FA On' : 'UID Only'}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto pb-1">
                    <div
                      aria-label="Conversation activity across 53 weeks"
                      className="grid grid-flow-col grid-rows-7 gap-[3px] w-fit"
                    >
                      {activityGridCells.map((cell, i) => (
                        <span
                          key={i}
                          title={cell.hidden ? undefined : `${cell.dateStr}: ${cell.count} thread${cell.count === 1 ? '' : 's'}`}
                          style={{ visibility: cell.hidden ? 'hidden' : 'visible' }}
                          className={`w-[11px] h-[11px] rounded-[2px] transition-transform hover:scale-150 hover:bg-[var(--bt-shell-green,#a6e275)] ${
                            cell.count >= 3
                              ? 'bg-[var(--bt-shell-green,#a6e275)]'
                              : cell.count >= 1
                              ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.6)]'
                              : 'bg-black/[0.08] dark:bg-white/[0.05]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Last 7 days Breakdown */}
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                  <BarChart3 size={15} className="text-[var(--bt-shell-green,#a6e275)]" />
                  <span>Last 7 days</span>
                </h2>
                <div className="bittu-glass-card rounded-[18px] p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Recent threads</div>
                      <div className="font-display text-[28px] font-semibold text-[var(--bt-shell-text,#f2f4f2)] mt-0.5 tabular-nums">
                        {recent7DaysChats}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[var(--bt-shell-mute,#8f9994)]">Preferred mode</div>
                      <div className="font-display text-xl font-semibold capitalize text-[var(--bt-shell-text,#f2f4f2)] mt-2">
                        {personalityMode}
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs font-semibold">
                    <div className="flex items-center justify-between py-3">
                      <span className="text-[var(--bt-shell-mute,#8f9994)]">Preferred language</span>
                      <span className="capitalize text-[var(--bt-shell-text,#f2f4f2)]">{language}</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <span className="text-[var(--bt-shell-mute,#8f9994)]">Personal memory extraction</span>
                      <span className="text-[var(--bt-shell-text,#f2f4f2)]">{personalMemoryEnabled ? 'Enabled' : 'Paused'}</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <span className="text-[var(--bt-shell-mute,#8f9994)]">Cross-user training opt-in</span>
                      <span className="text-[var(--bt-shell-green,#a6e275)]">
                        {crossUserOptIn ? 'Opted in' : 'Strict Opt-Out (Default)'}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ACCOUNT TAB */}
          {activeTab === 'account' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">
                  Account
                </h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">
                  Your private UID identity, linked sign-in providers, and phone OTP verification.
                </p>
              </div>

              <div className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Google Sign-In</span>
                  <p className="font-bold text-[var(--t)]">
                    {user?.oauthProvider === 'google' || user?.oauthId ? 'Connected' : 'Not linked'}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Email + Password</span>
                  <p className="font-bold text-[var(--t)]">{hasPassword ? 'Active' : 'Not set yet'}</p>
                </div>
                <div className="space-y-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--t2)]">Phone SMS OTP</span>
                  <p className="font-bold text-[var(--t)]">
                    {user?.phoneVerified ? 'Verified' : user?.phone ? 'Unverified' : 'Optional'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <User size={16} className="text-[#b45309] dark:text-[#ffb800]" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-[var(--t)]">Personal Details</h2>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#ffb800]/15 text-[#92400e] dark:text-[#ffb800] border border-[#ffb800]/30">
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
                      className="w-full min-h-[44px] bg-[var(--bg)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#ffb800]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="settings-email" className="block font-semibold text-[var(--t)]">Email (Primary)</label>
                    <input
                      id="settings-email"
                      type="text"
                      disabled
                      value={user?.email || ''}
                      className="w-full min-h-[44px] bg-[var(--bg)]/60 border border-black/10 dark:border-white/[0.08] rounded-xl px-3 py-2 text-[var(--t2)]"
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
                              ? 'bg-[#10b981]/15 text-[#065f46] dark:text-[#3ce8a6]'
                              : 'bg-[#ffb800]/15 text-[#92400e] dark:text-[#ffb800]'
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
                          phoneError ? 'border-[#ef4444]' : 'border-black/15 dark:border-white/[0.12] focus:border-[#ffb800]'
                        }`}
                      />
                      {phone.trim().length >= 7 && !(user?.phoneVerified && phone.trim() === user.phone) && (
                        <button
                          type="button"
                          disabled={verifyingPhone}
                          onClick={handleSendPhoneVerificationOtp}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#ffb800]/45 bg-[#ffb800]/15 text-[#92400e] dark:text-[#ffb800] font-semibold whitespace-nowrap hover:bg-[#ffb800]/25"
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
                          className="flex-1 min-h-[44px] bg-[var(--bg)] border border-[#ffb800]/40 rounded-xl px-3 py-2 font-mono text-[var(--t)]"
                        />
                        <button
                          type="button"
                          disabled={verifyingPhone}
                          onClick={handleConfirmPhoneVerificationOtp}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3ce8a6] text-[#111110] font-bold"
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
                      className="w-full min-h-[44px] bg-[var(--bg)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-[var(--t)] focus:outline-none focus:border-[#ffb800]"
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
                  className="bittu-send-btn min-h-[44px] px-5 py-2 rounded-full disabled:opacity-50 text-xs font-bold transition-all"
                >
                  {saving ? 'Saving...' : 'Save Personal Info'}
                </button>
              </form>
            </div>
          )}

          {/* APPEARANCE TAB */}
          {activeTab === 'appearance' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">
                  Appearance
                </h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">
                  Switch between Obsidian Dark and Light Newsprint across every route and modal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'dark') toggleTheme();
                  }}
                  className={`rounded-2xl border p-5 text-left transition-all space-y-3 ${
                    theme === 'dark'
                      ? 'border-[#ffb800] bg-[#141311] text-[#f7f3e8] shadow-[0_12px_32px_rgba(255,184,0,0.12)]'
                      : 'border-black/15 bg-[#141311] text-[#f7f3e8] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-bold text-sm">
                      <Moon size={16} className="text-[#ffb800]" />
                      Obsidian Dark
                    </span>
                    {theme === 'dark' && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#ffb800] text-[#111110] font-bold">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#c5bfb2]">
                    Deep carbon canvas (#0a0a09) with Taxi Marigold (#ffb800) &amp; Signal Mint (#3ce8a6) highlights.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'light') toggleTheme();
                  }}
                  className={`rounded-2xl border p-5 text-left transition-all space-y-3 ${
                    theme === 'light'
                      ? 'border-[#111110] bg-[#fbf9f3] text-[#111110] shadow-[0_12px_32px_rgba(0,0,0,0.1)]'
                      : 'border-white/15 bg-[#f4efe4] text-[#111110] opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-bold text-sm">
                      <Sun size={16} className="text-[#b45309]" />
                      Light Newsprint
                    </span>
                    {theme === 'light' && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#111110] text-[#ffb800] font-bold">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#464037]">
                    Warm paper broadsheet (#f4efe4) with sharp ink typography for bright daylight readability.
                  </p>
                </button>
              </div>

              <div className="bittu-glass-card rounded-[18px] p-5 space-y-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Workspace Accent &amp; Comfort Controls</h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateDesktopSettings({
                        accent: 'green',
                        textSize: 'default',
                        reduceMotion: false,
                        hideMascot: false,
                        compactMessages: false
                      })
                    }
                    className="px-2.5 py-1 rounded-lg border border-[var(--bt-shell-line,#ffffff14)] text-[11px] font-medium text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)] transition-colors"
                  >
                    Reset comfort defaults
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="appearance-accent-select" className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      Accent colour
                    </label>
                    <select
                      id="appearance-accent-select"
                      value={desktopSettings.accent}
                      onChange={e => updateDesktopSettings({ accent: e.target.value as 'green' | 'violet' | 'blue' | 'orange' })}
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)]"
                    >
                      <option value="green">Green (BANTAI Default)</option>
                      <option value="violet">Violet</option>
                      <option value="blue">Blue</option>
                      <option value="orange">Orange</option>
                    </select>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {([
                        { id: 'green' as const, label: 'Green', swatch: '#4f8f29', darkSwatch: '#a6e275' },
                        { id: 'violet' as const, label: 'Violet', swatch: '#7c3aed', darkSwatch: '#a78bfa' },
                        { id: 'blue' as const, label: 'Blue', swatch: '#0284c7', darkSwatch: '#6fb7e8' },
                        { id: 'orange' as const, label: 'Orange', swatch: '#d9530f', darkSwatch: '#ffa45c' }
                      ]).map(opt => {
                        const active = desktopSettings.accent === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateDesktopSettings({ accent: opt.id })}
                            className={`min-h-[32px] px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                              active
                                ? 'border-[var(--bt-shell-green)] bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[var(--bt-shell-text,#f2f4f2)]'
                                : 'border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme === 'dark' ? opt.darkSwatch : opt.swatch }}
                            />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="appearance-text-size-select" className="block font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                      Text size
                    </label>
                    <select
                      id="appearance-text-size-select"
                      value={desktopSettings.textSize}
                      onChange={e => updateDesktopSettings({ textSize: e.target.value as 'default' | 'large' | 'small' })}
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2 text-[var(--bt-shell-text,#f2f4f2)]"
                    >
                      <option value="default">Default (16px)</option>
                      <option value="large">Large (18px)</option>
                      <option value="small">Small (14px)</option>
                    </select>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {([
                        { id: 'small' as const, label: 'Small' },
                        { id: 'default' as const, label: 'Default' },
                        { id: 'large' as const, label: 'Large' }
                      ]).map(sz => {
                        const active = desktopSettings.textSize === sz.id;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateDesktopSettings({ textSize: sz.id })}
                            className={`min-h-[32px] px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-all ${
                              active
                                ? 'border-[var(--bt-shell-green)] bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[var(--bt-shell-text,#f2f4f2)]'
                                : 'border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-mute,#8f9994)] hover:text-[var(--bt-shell-text,#f2f4f2)]'
                            }`}
                          >
                            {sz.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {[
                    { key: 'reduceMotion' as const, label: 'Reduce motion' },
                    { key: 'hideMascot' as const, label: 'Hide mascot' },
                    { key: 'compactMessages' as const, label: 'Compact messages' }
                  ].map(item => (
                    <label
                      key={item.key}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border flex items-center gap-2.5 cursor-pointer transition-colors ${
                        desktopSettings[item.key]
                          ? 'border-[var(--bt-shell-green)] bg-[rgb(var(--bt-shell-accent-rgb)/0.12)] text-[var(--bt-shell-text,#f2f4f2)] font-semibold'
                          : 'border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-text,#f2f4f2)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={desktopSettings[item.key]}
                        onChange={e => updateDesktopSettings({ [item.key]: e.target.checked })}
                        className="h-4 w-4 accent-[var(--bt-shell-green)]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {/* Live Interactive Comfort Preview */}
                <div className="rounded-2xl border border-[var(--bt-shell-line,#ffffff14)] bg-[var(--bt-shell-panel,#050507)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[var(--bt-shell-green)]" />
                      Live Workspace Preview
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-[rgb(var(--bt-shell-accent-rgb)/0.16)] text-[var(--bt-shell-green)] font-semibold capitalize">
                        {desktopSettings.accent}
                      </span>
                      <span className="bittu-mascot-wrap px-2 py-0.5 rounded-full border border-[var(--bt-shell-line,#ffffff14)]">
                        Mascot Visible
                      </span>
                      {desktopSettings.reduceMotion && (
                        <span className="px-2 py-0.5 rounded-full border border-[var(--bt-shell-line,#ffffff14)]">
                          Static Motion
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="bantai-chat-list space-y-4">
                    <div className="bantai-chat-msg flex justify-end">
                      <div className="bubble-user px-4 py-2.5 text-[14.5px] leading-relaxed">
                        Bhai BANTAI Pro setup fast check kar do
                      </div>
                    </div>
                    <div className="bantai-chat-msg flex justify-start">
                      <div className="bubble-assistant text-[14.5px] leading-relaxed text-[var(--bt-shell-text,#f2f4f2)] flex items-center gap-2">
                        <span className="bittu-mascot-wrap inline-flex w-6 h-6 rounded-full bg-[rgb(var(--bt-shell-accent-rgb)/0.2)] text-[var(--bt-shell-green)] items-center justify-center font-mono text-[10px] font-bold shrink-0">
                          B
                        </span>
                        <span>
                          Sab sorted hai —{' '}
                          <span className="font-semibold text-[var(--bt-shell-green)]">
                            {desktopSettings.compactMessages ? 'compact spacing active' : 'standard spacing active'}
                          </span>
                          .
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'billing' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Billing</h1>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]">
                    Local browser preferences
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Current plan and local billing preferences saved in this browser. Paid plans aren’t required for local Ollama inference.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-[var(--bt-shell-line,#ffffff14)] pb-3">
                  <span className="font-semibold">Current plan</span>
                  <span className="font-mono text-[var(--bt-shell-green,#a6e275)] font-bold">Free · Local-First (₹0 API spend)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="block font-semibold">Billing email</span>
                    <input
                      type="email"
                      value={desktopSettings.billingEmail}
                      onChange={e => updateDesktopSettings({ billingEmail: e.target.value })}
                      placeholder="you@example.com"
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block font-semibold">Company name</span>
                    <input
                      type="text"
                      value={desktopSettings.companyName}
                      onChange={e => updateDesktopSettings({ companyName: e.target.value })}
                      placeholder="Optional"
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2"
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopSettings.receipts}
                    onChange={e => updateDesktopSettings({ receipts: e.target.checked })}
                    className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                  />
                  <span>Email me receipts</span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'wallet' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Wallet</h1>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]">
                    Local browser preference
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Local runtime incurs zero metered token charges. Wallet alert preference stays in this browser.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs">
                <div className="flex items-center justify-between py-3">
                  <span className="font-semibold">Balance</span>
                  <span className="text-[var(--bt-shell-mute,#8f9994)]">No wallet connected</span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="font-semibold">Transactions</span>
                  <span className="text-[var(--bt-shell-mute,#8f9994)]">None yet</span>
                </div>
                <label className="flex items-center justify-between py-3 cursor-pointer">
                  <span className="font-semibold">Warn me when balance is low</span>
                  <input
                    type="checkbox"
                    checked={desktopSettings.walletLowAlert}
                    onChange={e => updateDesktopSettings({ walletLowAlert: e.target.checked })}
                    className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'developer-api' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Developer API</h1>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-[var(--bt-shell-line,#ffffff14)] bg-black/[0.04] dark:bg-white/[0.06] text-[var(--bt-shell-mute,#8f9994)]">
                    Local preference · Preview
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Save target webhook URL and local log preference in this browser. For external live actions, connect GitHub, Notion, or Slack in Explore → Plugins.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <label className="space-y-1.5 block">
                  <span className="block font-semibold">Webhook URL</span>
                  <input
                    type="url"
                    value={desktopSettings.webhookUrl}
                    onChange={e => updateDesktopSettings({ webhookUrl: e.target.value })}
                    placeholder="https://localhost:4000/webhooks/bantai"
                    className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2"
                  />
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopSettings.apiLogs}
                    onChange={e => updateDesktopSettings({ apiLogs: e.target.checked })}
                    className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                  />
                  <span>Keep local request logs</span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'project-settings' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Project settings</h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Custom instructions and preferred code language applied to every new reply.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="block font-semibold">Project name</span>
                    <input
                      type="text"
                      value={desktopSettings.projectName}
                      onChange={e => updateDesktopSettings({ projectName: e.target.value })}
                      placeholder="e.g. BANTAI Capstone"
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="block font-semibold">Code language</span>
                    <select
                      value={desktopSettings.codeLanguage}
                      onChange={e => updateDesktopSettings({ codeLanguage: e.target.value as 'Any' | 'TypeScript' | 'Python' | 'Java' | 'C++' })}
                      className="w-full min-h-[40px] bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] rounded-xl px-3 py-2"
                    >
                      {['Any', 'TypeScript', 'Python', 'Java', 'C++'].map(l => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="space-y-1.5 block">
                  <span className="block font-semibold">Custom instructions</span>
                  <textarea
                    rows={3}
                    value={desktopSettings.customRules}
                    onChange={e => updateDesktopSettings({ customRules: e.target.value })}
                    placeholder="Used in every reply (e.g. Always include Big-O complexity)"
                    className="w-full rounded-xl bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] p-3"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'skills' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Skills</h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Built-in behavior toggles (plus full Skill Dojo inside the Apps rail tab).</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs">
                {[
                  { key: 'skDebug' as const, label: 'Debugging', hint: 'Explain the root cause before showing the fix' },
                  { key: 'skStudy' as const, label: 'Study help', hint: 'Use simple relatable examples' },
                  { key: 'skWrite' as const, label: 'Writing', hint: 'Keep drafts clear and polite' }
                ].map(item => (
                  <label key={item.key} className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
                    <span>
                      <span className="font-semibold block text-[var(--bt-shell-text,#f2f4f2)]">{item.label}</span>
                      <span className="text-[var(--bt-shell-mute,#8f9994)]">{item.hint}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={desktopSettings[item.key]}
                      onChange={e => updateDesktopSettings({ [item.key]: e.target.checked })}
                      className="h-4 w-4 accent-[var(--bt-shell-green,#a6e275)]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'archived' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">Archived</h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">Archive active chats to declutter your sidebar, or restore any archived chat below.</p>
              </div>
              <div className="bittu-glass-card rounded-[18px] p-5 divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs">
                {allConversations.length === 0 ? (
                  <p className="py-4 text-[var(--bt-shell-mute,#8f9994)]">No chats yet. Chats you start can be archived or restored here.</p>
                ) : (
                  allConversations.map(c => (
                    <div key={c.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{c.title || 'New Chat'}</p>
                        <p className="text-[11px] font-mono text-[var(--bt-shell-mute,#8f9994)]">
                          {c.isArchived ? 'Archived' : 'Active'} · {c.personalityMode} · {c.modelId || 'pro'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleArchiveConversation(c.id, !c.isArchived)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[var(--bt-shell-line,#ffffff14)] hover:border-[var(--bt-shell-green,#a6e275)] font-semibold shrink-0"
                      >
                        {c.isArchived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SECURITY & ACCESS TAB */}
          {activeTab === 'security' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--t)]">
                  Security &amp; Access
                </h1>
                <p className="text-xs sm:text-sm text-[var(--t2)]">
                  Manage two-factor TOTP verification, password credentials, active sessions, and permanent data erasure.
                </p>
              </div>

              {renderMfaCard()}

              <form onSubmit={handleChangePassword} className="rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[var(--s1)] p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Lock size={16} className="text-[#ffb800]" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-[var(--t)]">
                      {hasPassword ? 'Password & Session Management' : 'Set Account Password & Sessions'}
                    </h2>
                  </div>
                  {!hasPassword && (
                    <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[#ffb800]/40 bg-[#ffb800]/15 text-[#92400e] dark:text-[#ffb800]">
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
                        className="w-full min-h-[44px] bg-[var(--bg)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-xs text-[var(--t)]"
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
                        newPasswordError ? 'border-[#ef4444]' : 'border-black/15 dark:border-white/[0.12]'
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
                                  ? 'bg-[#3ce8a6]'
                                  : pwScore === 2
                                  ? 'bg-[#ffb800]'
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
                        className="w-full min-h-[44px] bg-[var(--bg)] border border-black/15 dark:border-white/[0.12] rounded-xl px-3 py-2 text-xs text-[var(--t)]"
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
                    className="bittu-send-btn min-h-[44px] px-5 py-2 rounded-full disabled:opacity-40 text-xs font-bold"
                  >
                    {hasPassword ? 'Update Password' : 'Set Account Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => logout(false)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--bg)] hover:border-[#ffb800] border border-black/15 dark:border-white/[0.12] text-[var(--t)] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <LogOut size={13} aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => logout(true)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#ffb800]/15 border border-[#ffb800]/35 text-[#92400e] dark:text-[#ffb800] text-xs font-semibold"
                  >
                    Sign Out All Sessions
                  </button>
                </div>
              </form>

              {/* Collapsible Account Deletion */}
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
                    className="min-h-[44px] px-4 py-2 rounded-full border border-[#ef4444]/40 bg-[var(--bg)] text-xs font-semibold text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#ef4444]/10"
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
                        className="min-h-[44px] px-5 py-2 rounded-full bg-[#ef4444] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        {wiping && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                        <span>Delete Account Forever</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODEL PROVIDERS TAB */}
          {activeTab === 'models' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                  Model Providers
                </h1>
                <p className="text-xs sm:text-sm text-[var(--bt-shell-mute,#8f9994)]">
                  100% local inference via Ollama on port 11434 — zero external LLM API billing.
                </p>
              </div>

              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[var(--bt-shell-text,#f2f4f2)]">Local Ollama Daemon</span>
                  <span className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold ${ollamaStatus.isAlive ? 'bg-[rgb(var(--bt-shell-accent-rgb)/0.15)] text-[var(--bt-shell-green,#a6e275)]' : 'bg-[#ffcc33]/15 text-[#ffcc33]'}`}>
                    {ollamaStatus.isAlive ? 'Online' : 'Offline Helper Active'}
                  </span>
                </div>

                {ollamaStatus.models.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {ollamaStatus.models.map(m => (
                      <span key={m} className="px-3 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-[var(--bt-shell-line,#ffffff14)] font-mono text-[11px] text-[var(--bt-shell-text,#f2f4f2)]">
                        {m}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[var(--bt-shell-mute,#8f9994)] leading-relaxed">
                  {ollamaStatus.models.length > 0 ? 'Modelfile build command:' : 'Create local BANTAI weights from base Qwen2.5 models:'}{' '}
                  <code className="font-mono text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]">
                    ollama pull qwen2.5:7b && ollama create bantai-pro -f models/ollama/Modelfile
                  </code>{' '}
                  (or <code className="font-mono text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]">qwen2.5:3b</code> with{' '}
                  <code className="font-mono text-[#2f6f1e] dark:text-[var(--bt-shell-green,#a6e275)]">models/ollama/Modelfile.lite</code>).
                </p>
              </div>
            </div>
          )}

          {/* APPS & DOWNLOADS TAB */}
          {activeTab === 'apps' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                  Apps &amp; downloads
                </h1>
                <p className="text-xs sm:text-sm text-[var(--bt-shell-mute,#8f9994)]">
                  Connect the @bantai/mobile Expo app on your local Wi-Fi or run Ollama directly on your machine.
                </p>
              </div>

              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4 text-xs">
                <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Mobile App LAN Pairing</h2>
                {lanUrls.length > 0 ? (
                  <div className="space-y-2">
                    {lanUrls.map(url => (
                      <div key={url} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.04] border border-[var(--bt-shell-line,#ffffff14)] font-mono text-[11px]">
                        <span className="truncate">{url}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(url).catch(() => {});
                            showToast({ title: 'LAN endpoint copied', variant: 'success', durationMs: 2000 });
                          }}
                          className="text-[var(--bt-shell-green,#a6e275)] hover:underline shrink-0 font-bold"
                        >
                          Copy
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[var(--bt-shell-mute,#8f9994)]">
                    Point @bantai/mobile to your local backend API endpoint (`http://&lt;your-lan-ip&gt;:4000/api`) to share your UID workspace across devices.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* KEYBOARD SHORTCUTS TAB */}
          {activeTab === 'shortcuts' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                  Keyboard shortcuts
                </h1>
                <p className="text-xs sm:text-sm text-[var(--bt-shell-mute,#8f9994)]">
                  Navigate BANTAI quickly without leaving the keyboard.
                </p>
              </div>

              <div className="bittu-glass-card rounded-[18px] divide-y divide-[var(--bt-shell-line,#ffffff14)] text-xs">
                {[
                  { action: 'Start a new chat', keys: 'Ctrl / ⌘ + K' },
                  { action: 'Search chat history', keys: 'Ctrl / ⌘ + Shift + K' },
                  { action: 'Open Settings', keys: 'Ctrl / ⌘ + Shift + ,' },
                  { action: 'Send message', keys: 'Enter' },
                  { action: 'Insert new line in prompt', keys: 'Shift + Enter' },
                  { action: 'Stop active response generation', keys: 'Esc' },
                  { action: 'Expand quick prompt command', keys: '/explain · /debug · /plan' }
                ].map(item => (
                  <div key={item.action} className="flex items-center justify-between px-5 py-3.5 gap-4">
                    <span className="font-medium text-[var(--bt-shell-text,#f2f4f2)]">{item.action}</span>
                    <kbd className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-[var(--bt-shell-green,#a6e275)]">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PRIVACY & LEGAL TAB */}
          {activeTab === 'privacy' && (
            <div className="space-y-6 animate-panel-swap">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--bt-shell-text,#f2f4f2)]">
                  Privacy &amp; Legal
                </h1>
                <p className="text-xs sm:text-sm text-[var(--bt-shell-mute,#8f9994)]">
                  DPDP Act 2023, IT Act, BANTAI Ownership rules, and analytics consent controls.
                </p>
              </div>

              <div className="bittu-glass-card rounded-[18px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--bt-shell-text,#f2f4f2)]">Compliance &amp; Documentation</h2>
                  <span className="text-[10px] font-mono text-[var(--bt-shell-mute,#8f9994)]">DPDP Act 2023 · IT Act · Apache 2.0</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link
                    href="/security"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-xs text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)]"
                  >
                    Security Architecture
                  </Link>
                  <Link
                    href="/privacy"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-xs text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)]"
                  >
                    Privacy Policy
                  </Link>
                  <Link
                    href="/terms"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-xs text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)]"
                  >
                    Terms &amp; Conditions
                  </Link>
                  <Link
                    href="/data-deletion"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-xs text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)]"
                  >
                    Data Deletion &amp; Retention
                  </Link>
                  <Link
                    href="/ownership"
                    className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full bg-[var(--bt-shell-card,#121516)] border border-[var(--bt-shell-line,#ffffff14)] text-xs text-[var(--bt-shell-text,#f2f4f2)] hover:border-[var(--bt-shell-green,#a6e275)]"
                  >
                    Ownership &amp; AUP
                  </Link>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event('bantai:open-cookie-consent'))}
                    className="bittu-send-btn min-h-[44px] inline-flex items-center px-4 py-2 rounded-full text-xs font-bold"
                  >
                    Cookie Preferences
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === 'delete-chats' ? 'Delete all conversations?' : 'Reset desktop settings?'}
        description={
          confirmAction === 'delete-chats' ? (
            <>
              This will permanently delete all{' '}
              <span className="font-semibold text-[var(--bt-shell-text,#f2f4f2)]">
                {allConversations.length}
              </span>{' '}
              conversation{allConversations.length === 1 ? '' : 's'} (including archived chats). This action cannot be undone.
            </>
          ) : (
            'This resets your theme, accent color, font preset, and active skill toggles back to their default settings.'
          )
        }
        confirmLabel={confirmAction === 'delete-chats' ? 'Delete all chats' : 'Reset settings'}
        cancelLabel="Cancel"
        tone={confirmAction === 'delete-chats' ? 'danger' : 'warning'}
        busy={actionBusy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (confirmAction === 'delete-chats') {
            setActionBusy(true);
            try {
              for (const c of allConversations) {
                await api.deleteConversation(c.id).catch(() => {});
              }
              setConversations([]);
              setActiveConversationId(null);
              await refreshConversations();
              setConfirmAction(null);
              showToast({ title: 'All chats deleted', variant: 'info', durationMs: 2400 });
            } finally {
              setActionBusy(false);
            }
          } else if (confirmAction === 'reset-settings') {
            resetDesktopSettings();
            setConfirmAction(null);
            showToast({ title: 'Desktop appearance & skill settings reset', variant: 'info', durationMs: 2200 });
          }
        }}
      />
    </div>
  );
}

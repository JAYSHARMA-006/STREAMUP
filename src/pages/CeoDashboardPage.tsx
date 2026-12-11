import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  ExecutiveSplitBarChart,
  RevenueTrendChart,
  ViewerAndStreamingChart,
} from '../components/CeoCharts';
import { StreamUpLogo } from '../components/StreamUpLogo';
import { usePlatform } from '../context/PlatformContext';
import type { AdminPermission, StreamQuality } from '../types/platform';
import {
  computeCeoOverviewMetrics,
  computeFinancialControlMetrics,
  evaluateMonetizationEligibility,
  filterAnalyticsSeries,
  filterAndSortCeoUsers,
  formatInr,
  type AnalyticsDateRange,
  type CeoUserDirectoryRow,
  type CeoUserFilter,
  type CeoUserSort,
} from '../utils/platformLogic';

type CeoSection =
  | 'overview'
  | 'users'
  | 'creators'
  | 'monetization'
  | 'live'
  | 'financial'
  | 'analytics'
  | 'admins'
  | 'settings'
  | 'security';

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  requireReason?: boolean;
  defaultReason?: string;
  allowOverride?: boolean;
  onConfirm: (reason: string, override: boolean) => Promise<void>;
}

const ALL_ADMIN_PERMISSIONS: Array<{ id: AdminPermission; label: string }> = [
  { id: 'moderate_chat', label: 'Moderate Live Chat & Streams' },
  { id: 'review_reports', label: 'Review Safety Reports & Suspensions' },
  { id: 'verify_creators', label: 'Verify Creator Identities' },
  { id: 'process_withdrawals', label: 'Process Creator Withdrawals' },
  { id: 'manage_categories', label: 'Manage Stream Categories' },
];

const USER_FILTER_OPTIONS: Array<{ id: CeoUserFilter; label: string }> = [
  { id: 'all', label: 'All Users' },
  { id: 'creators', label: 'Creators' },
  { id: 'viewers', label: 'Viewers' },
  { id: 'verified', label: 'Verified Accounts' },
  { id: 'monetized', label: 'Monetized Accounts' },
  { id: 'non_monetized', label: 'Non-Monetized Accounts' },
  { id: 'suspended', label: 'Suspended Accounts' },
  { id: 'pending_verification', label: 'Pending Verification' },
];

export function CeoDashboardPage({ navigate }: { navigate: (path: string) => void }) {
  const {
    data,
    requestCeoMfaChallenge,
    verifyCeoMfaChallenge,
    ceoAction,
    downloadCeoFinancialCsv,
    logout,
  } = usePlatform();

  const currentUser = data?.currentUser || null;
  const ceoData = data?.ceo || null;
  const settings = data?.settings || null;

  // MFA Gate State
  const [ceoEmail, setCeoEmail] = useState('jay2182006@gmail.com');
  const [passphrase, setPassphrase] = useState('');
  const [mfaChallenge, setMfaChallenge] = useState<{
    challengeId: string;
    maskedEmail: string;
    expiresInSeconds: number;
    challengeCodePreview?: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Navigation & Modal State
  const [activeSection, setActiveSection] = useState<CeoSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingConfirmAction | null>(null);
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Section-specific Filters & Forms
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<CeoUserFilter>('all');
  const [userSortBy, setUserSortBy] = useState<CeoUserSort>('newest');
  const [userSortDir, setUserSortDir] = useState<'desc' | 'asc'>('desc');

  const [monTab, setMonTab] = useState<'applications' | 'monetized' | 'non_monetized' | 'criteria'>('applications');
  const [criteriaDraft, setCriteriaDraft] = useState(() => ({
    requireVerifiedCreator: settings?.monetizationCriteria.requireVerifiedCreator ?? true,
    minAccountAgeDays: settings?.monetizationCriteria.minAccountAgeDays ?? 2,
    requireKycVerified: settings?.monetizationCriteria.requireKycVerified ?? true,
    requireGuidelinesCompliance: settings?.monetizationCriteria.requireGuidelinesCompliance ?? true,
    maxUnresolvedViolations: settings?.monetizationCriteria.maxUnresolvedViolations ?? 0,
  }));

  const [txStatusFilter, setTxStatusFilter] = useState<'all' | 'verified' | 'failed' | 'refunded'>('all');
  const [commissionDraft, setCommissionDraft] = useState<number>(settings?.creatorSharePct ?? 85);

  const [datePreset, setDatePreset] = useState<AnalyticsDateRange>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPerms, setNewAdminPerms] = useState<AdminPermission[]>(['moderate_chat', 'review_reports']);
  const [editingAdminUid, setEditingAdminUid] = useState<string | null>(null);
  const [editingPerms, setEditingPerms] = useState<AdminPermission[]>([]);

  const [settingsDraft, setSettingsDraft] = useState(() => ({
    platformName: settings?.platformName ?? 'STREAM UP',
    tagline: settings?.tagline ?? 'Your Stream, Your Earnings.',
    logoVariant: settings?.logoVariant ?? ('signal_arrow' as 'signal_arrow' | 'minimal_pulse'),
    creatorSharePct: settings?.creatorSharePct ?? 85,
    minWithdrawalInr: settings?.minWithdrawalInr ?? 500,
    maxQuality: settings?.maxQuality ?? ('1080p' as StreamQuality),
    maxConcurrentStreams: settings?.maxConcurrentStreams ?? 50,
    maxRegisteredCreatorsLimit: settings?.maxRegisteredCreatorsLimit ?? 5000,
    maintenanceMode: settings?.maintenanceMode ?? false,
    requireCreatorVerificationForLive: settings?.requireCreatorVerificationForLive ?? false,
    features: {
      superchatsEnabled: settings?.features.superchatsEnabled ?? true,
      liveBattlesEnabled: settings?.features.liveBattlesEnabled ?? true,
      fanClubsEnabled: settings?.features.fanClubsEnabled ?? true,
      sponsorshipsEnabled: settings?.features.sponsorshipsEnabled ?? true,
    },
  }));

  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    if (!settings) return;
    setCriteriaDraft({ ...settings.monetizationCriteria });
    setCommissionDraft(settings.creatorSharePct);
    setSettingsDraft({
      platformName: settings.platformName,
      tagline: settings.tagline,
      logoVariant: settings.logoVariant,
      creatorSharePct: settings.creatorSharePct,
      minWithdrawalInr: settings.minWithdrawalInr,
      maxQuality: settings.maxQuality,
      maxConcurrentStreams: settings.maxConcurrentStreams,
      maxRegisteredCreatorsLimit: settings.maxRegisteredCreatorsLimit,
      maintenanceMode: settings.maintenanceMode,
      requireCreatorVerificationForLive: settings.requireCreatorVerificationForLive,
      features: { ...settings.features },
    });
  }, [settings]);

  // Dynamic Aggregations (Must execute hooks unconditionally)
  const overview = useMemo(() => {
    if (!ceoData) return null;
    return computeCeoOverviewMetrics({
      profiles: ceoData.profiles,
      channels: ceoData.channels,
      streams: ceoData.streams,
      superchats: ceoData.superchats,
      withdrawals: ceoData.withdrawals,
    });
  }, [ceoData]);

  const financial = useMemo(() => {
    if (!ceoData) return null;
    return computeFinancialControlMetrics({
      superchats: ceoData.superchats,
      withdrawals: ceoData.withdrawals,
      transactions: ceoData.transactions,
    });
  }, [ceoData]);

  const filteredUsers = useMemo(() => {
    if (!ceoData) return [];
    const rows: CeoUserDirectoryRow[] = ceoData.profiles.map((profile) => {
      const ch = ceoData.channels.find((c) => c.ownerId === profile.uid);
      const superchatsCount = ceoData.superchats.filter(
        (s) => s.creatorId === profile.uid && s.status === 'verified',
      ).length;
      return {
        uid: profile.uid,
        username: profile.username,
        displayName: profile.displayName,
        email: profile.email,
        createdAt: profile.createdAt,
        role: profile.role,
        accountStatus: profile.accountStatus === 'suspended' ? 'suspended' : 'active',
        creatorVerified: Boolean(ch?.isVerified),
        kycStatus: profile.kycStatus,
        monetizationStatus: ch?.monetizationStatus ?? 'not_applied',
        followersCount: ch?.followersCount ?? 0,
        streamingHours: ch?.totalStreamingHours ?? 0,
        superchatsReceivedCount: superchatsCount,
        totalEarningsInr: ch?.totalEarningsInr ?? 0,
        channelId: ch?.id,
      };
    });
    const sorted = filterAndSortCeoUsers(rows, userFilter, userSearch, userSortBy);
    return userSortDir === 'asc' ? [...sorted].reverse() : sorted;
  }, [ceoData, userFilter, userSearch, userSortBy, userSortDir]);

  const filteredAnalytics = useMemo(() => {
    if (!ceoData) return [];
    return filterAnalyticsSeries(ceoData.dailyAnalytics, datePreset, customStart, customEnd);
  }, [ceoData, datePreset, customStart, customEnd]);

  const openConfirmModal = (action: PendingConfirmAction) => {
    setConfirmReason(action.defaultReason || '');
    setConfirmOverride(false);
    setPendingAction(action);
  };

  // Gate: Require verified CEO role + MFA session
  if (!currentUser || currentUser.role !== 'ceo' || !ceoData || !overview || !financial || !settings) {
    const isUnauthorizedRole = Boolean(currentUser && currentUser.role !== 'ceo');
    return (
      <div className="min-h-screen bg-[#08080A] text-[#FAFAFA] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111116] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <StreamUpLogo size={34} variant={settings?.logoVariant} />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#FF5A1F]">
                  Executive Command Center
                </p>
                <h1 className="text-xl font-bold text-white">STREAM UP CEO Security Gate</h1>
              </div>
            </div>
            <Lock className="h-5 w-5 text-[#FF5A1F]" />
          </div>

          {isUnauthorizedRole && (
            <div className="rounded-xl border border-red-500/35 bg-red-950/25 p-4 text-xs text-red-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-red-400" />
                Access Restricted: Executive CEO Clearance Required
              </p>
              <p className="text-red-300/90">
                Signed in as {currentUser?.displayName} ({currentUser?.role}). Regular Admin, Creator, and Viewer accounts cannot access CEO controls.
              </p>
            </div>
          )}

          {!mfaChallenge ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0B0B0E] p-3.5 text-xs text-neutral-300 space-y-1">
                <p className="font-semibold text-white">Authorized Identity: Jay Kumar</p>
                <p className="text-neutral-400">
                  Verified email <span className="font-mono-tabular text-neutral-200">jay2182006@gmail.com</span> + Multi-Factor Authentication required.
                </p>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    const res = await requestCeoMfaChallenge({ useGoogle: true });
                    if (res) setMfaChallenge(res);
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full rounded-lg border border-white/15 bg-[#181820] px-4 py-2.5 text-sm font-semibold text-white hover:border-[#FF5A1F]/60 transition-colors"
              >
                Verify with Google (jay2182006@gmail.com)
              </button>

              <div className="relative flex items-center justify-center">
                <span className="border-t border-white/10 w-full" />
                <span className="bg-[#111116] px-3 text-[11px] text-neutral-500 whitespace-nowrap">
                  or executive passphrase + MFA
                </span>
                <span className="border-t border-white/10 w-full" />
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAuthBusy(true);
                  try {
                    const res = await requestCeoMfaChallenge({ email: ceoEmail, passphrase });
                    if (res) setMfaChallenge(res);
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label htmlFor="ceo-email" className="block text-xs font-medium text-neutral-300 mb-1">
                    Executive Email
                  </label>
                  <input
                    id="ceo-email"
                    type="email"
                    required
                    value={ceoEmail}
                    onChange={(e) => setCeoEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ceo-passphrase" className="block text-xs font-medium text-neutral-300 mb-1">
                    {data?.ceoBootstrapRequired
                      ? 'First-Run Setup: Set Executive Passphrase (8+ chars)'
                      : 'Executive Passphrase'}
                  </label>
                  <input
                    id="ceo-passphrase"
                    type="password"
                    required
                    minLength={8}
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A] transition-colors disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{authBusy ? 'Verifying...' : 'Request MFA Challenge'}</span>
                </button>
              </form>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAuthBusy(true);
                try {
                  const ok = await verifyCeoMfaChallenge(mfaChallenge.challengeId, mfaCode);
                  if (ok) {
                    setMfaChallenge(null);
                    setMfaCode('');
                    setPassphrase('');
                  }
                } finally {
                  setAuthBusy(false);
                }
              }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-[#FF5A1F]/40 bg-[#FF5A1F]/10 p-4 space-y-2 text-xs">
                <p className="font-semibold text-white">Step 2: Multi-Factor Verification Required</p>
                <p className="text-neutral-300">
                  A 6-digit one-time verification code was generated for <span className="font-mono-tabular">{mfaChallenge.maskedEmail}</span> (valid for 5 minutes).
                </p>
                {mfaChallenge.challengeCodePreview && (
                  <p className="text-amber-300 font-mono-tabular">
                    Security Channel Code: <strong className="text-white select-all">{mfaChallenge.challengeCodePreview}</strong>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="ceo-mfa-code" className="block text-xs font-medium text-neutral-300 mb-1">
                  6-Digit MFA Code
                </label>
                <input
                  id="ceo-mfa-code"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-base tracking-widest font-mono-tabular text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallenge(null);
                    setMfaCode('');
                  }}
                  className="rounded-lg border border-white/15 px-4 py-2.5 text-xs font-semibold text-neutral-300 hover:text-white"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={authBusy || mfaCode.length !== 6}
                  className="flex-1 rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A] disabled:opacity-50"
                >
                  {authBusy ? 'Authorizing...' : 'Verify MFA & Enter Command Center'}
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
            <button type="button" onClick={() => navigate('/')} className="hover:text-white">
              Return to {settings?.platformName || 'STREAM UP'}
            </button>
            <span>Live-Only Governance · Zero VOD</span>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: CeoSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'creators', label: 'Creators', icon: Video },
    { id: 'monetization', label: 'Monetization', icon: IndianRupee },
    { id: 'live', label: 'LIVE Monitoring', icon: Radio },
    { id: 'financial', label: 'Financial Management', icon: CreditCard },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'admins', label: 'Administrators', icon: UserCog },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
    { id: 'security', label: 'Security & Audit Logs', icon: ShieldCheck },
  ];

  const liveStreams = ceoData.streams.filter((s) => s.status === 'live');
  const monetizedChannels = ceoData.channels.filter((c) => c.monetizationStatus === 'approved');
  const nonMonetizedChannels = ceoData.channels.filter((c) => c.monetizationStatus !== 'approved');
  const filteredSuperchats = ceoData.superchats.filter(
    (s) => txStatusFilter === 'all' || s.status === txStatusFilter,
  );

  const filteredAuditLogs = ceoData.auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      (log.reason || '').toLowerCase().includes(q)
    );
  });

  const handleSelectSection = (id: CeoSection) => {
    setActiveSection(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#08080A] text-[#FAFAFA] flex flex-col lg:flex-row">
      {/* Executive Mobile Top Bar */}
      <div className="lg:hidden flex items-center justify-between border-b border-white/10 bg-[#0D0D12] px-4 py-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <StreamUpLogo size={26} variant={settings.logoVariant} />
          <div>
            <p className="text-xs font-bold text-white">{settings.platformName} · CEO</p>
            <p className="text-[11px] text-neutral-400">{currentUser.displayName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((p) => !p)}
          aria-label="Toggle executive navigation"
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#15151C] text-white"
        >
          {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Executive Fixed Sidebar */}
      <aside
        className={`${
          mobileNavOpen ? 'fixed inset-0 z-40 block bg-[#0B0B0F]' : 'hidden'
        } lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 border-r border-white/10 bg-[#0B0B0F] flex flex-col justify-between overflow-y-auto`}
      >
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="flex items-center gap-2.5"
            >
              <StreamUpLogo size={28} variant={settings.logoVariant} />
              <div>
                <p className="text-sm font-extrabold tracking-tight text-white">{settings.platformName}</p>
                <p className="text-[11px] font-semibold text-[#FF5A1F]">CEO Command Center</p>
              </div>
            </a>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden text-neutral-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="CEO Navigation" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors text-left ${
                    active
                      ? 'bg-[#FF5A1F] text-white font-semibold'
                      : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="rounded-lg border border-white/10 bg-[#111116] p-3 space-y-0.5">
            <p className="font-semibold text-white">{currentUser.displayName}</p>
            <p className="text-[11px] text-neutral-400 truncate">{currentUser.email}</p>
            <p className="text-[11px] text-emerald-400 font-medium pt-1">MFA Verified · CEO Role</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 rounded-lg border border-white/10 px-2.5 py-2 text-[11px] font-medium text-neutral-300 hover:text-white"
            >
              Public Site
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-red-500/35 px-2.5 py-2 text-[11px] font-medium text-red-300 hover:bg-red-950/30"
            >
              Lock & Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Executive Workspace */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Top Executive Context Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-white">
              {navItems.find((n) => n.id === activeSection)?.label}
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {settings.platformName} · {settings.tagline} · Live-Only Platform ({ceoData.infra.permanentVideoStorageGb} GB Permanent VOD)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {settings.maintenanceMode && (
              <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">
                Maintenance Mode Active
              </span>
            )}
            <span className="rounded-md border border-white/10 bg-[#111116] px-3 py-1.5 font-mono-tabular text-neutral-300">
              {liveStreams.length} LIVE · {overview.currentlyLiveViewers.toLocaleString('en-IN')} watching
            </span>
          </div>
        </div>

        {/* 1. CEO OVERVIEW DASHBOARD */}
        {activeSection === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3.5">
              {[
                { label: 'Total Registered Users', value: overview.totalRegisteredUsers.toLocaleString('en-IN') },
                { label: 'Total Active Users', value: overview.totalActiveUsers.toLocaleString('en-IN') },
                { label: 'Total Creators', value: overview.totalCreators.toLocaleString('en-IN') },
                { label: 'Total Viewers', value: overview.totalViewers.toLocaleString('en-IN') },
                { label: 'Verified Creators', value: overview.totalVerifiedCreators.toLocaleString('en-IN') },
                { label: 'Monetized Accounts', value: overview.totalMonetizedAccounts.toLocaleString('en-IN'), accent: true },
                { label: 'Non-Monetized Accounts', value: overview.totalNonMonetizedAccounts.toLocaleString('en-IN') },
                { label: 'Currently LIVE Creators', value: overview.currentlyLiveCreators.toLocaleString('en-IN'), accent: true },
                { label: 'Currently LIVE Viewers', value: overview.currentlyLiveViewers.toLocaleString('en-IN') },
                { label: 'Total LIVE Sessions', value: overview.totalLiveSessions.toLocaleString('en-IN') },
                { label: 'Total Platform Revenue', value: formatInr(overview.totalPlatformRevenueInr), accent: true },
                { label: 'Total Creator Earnings', value: formatInr(overview.totalCreatorEarningsInr) },
                { label: 'Superchat Transactions', value: overview.totalSuperchatTransactions.toLocaleString('en-IN') },
                {
                  label: 'Pending Withdrawals',
                  value: `${overview.pendingWithdrawalsCount} (${formatInr(overview.pendingWithdrawalsInr)})`,
                },
                { label: 'Platform Commission', value: formatInr(overview.totalPlatformCommissionInr), accent: true },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">{kpi.label}</p>
                  <p
                    className={`mt-1.5 text-lg font-bold font-mono-tabular ${
                      kpi.accent ? 'text-[#FF5A1F]' : 'text-white'
                    }`}
                  >
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-6">
                <RevenueTrendChart points={ceoData.dailyAnalytics} />
              </div>
              <div className="xl:col-span-6">
                <ViewerAndStreamingChart points={ceoData.dailyAnalytics} />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6">
                <ExecutiveSplitBarChart
                  title="Creator & Monetization Distribution"
                  items={[
                    {
                      label: 'Verified Creators',
                      value: overview.totalVerifiedCreators,
                      formatted: `${overview.totalVerifiedCreators} / ${overview.totalCreators}`,
                      colorClass: 'bg-emerald-400',
                    },
                    {
                      label: 'Monetized Creator Accounts',
                      value: overview.totalMonetizedAccounts,
                      formatted: `${overview.totalMonetizedAccounts}`,
                      colorClass: 'bg-[#FF5A1F]',
                    },
                    {
                      label: 'Non-Monetized Creator Accounts',
                      value: overview.totalNonMonetizedAccounts,
                      formatted: `${overview.totalNonMonetizedAccounts}`,
                      colorClass: 'bg-neutral-400',
                    },
                  ]}
                />
              </div>
              <div className="lg:col-span-6">
                <ExecutiveSplitBarChart
                  title="Revenue & Payout Allocation"
                  items={[
                    {
                      label: 'Total Creator Earnings',
                      value: overview.totalCreatorEarningsInr,
                      formatted: formatInr(overview.totalCreatorEarningsInr),
                      colorClass: 'bg-[#FF5A1F]',
                    },
                    {
                      label: 'Platform Commission Earned',
                      value: overview.totalPlatformCommissionInr,
                      formatted: formatInr(overview.totalPlatformCommissionInr),
                      colorClass: 'bg-emerald-400',
                    },
                    {
                      label: 'Pending Withdrawal Queue',
                      value: overview.pendingWithdrawalsInr,
                      formatted: formatInr(overview.pendingWithdrawalsInr),
                      colorClass: 'bg-amber-400',
                    },
                  ]}
                />
              </div>
            </div>
          </div>
        )}

        {/* 2. USER MANAGEMENT */}
        {activeSection === 'users' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="h-4 w-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by User ID, username, name, or email..."
                    aria-label="Search registered users"
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] pl-9 pr-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Sort users by"
                  value={userSortBy}
                  onChange={(e) => setUserSortBy(e.target.value as CeoUserSort)}
                  className="rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white"
                >
                  <option value="newest">Sort: Registration Date</option>
                  <option value="earnings">Sort: Total Earnings</option>
                  <option value="followers">Sort: Total Followers</option>
                  <option value="streaming_hours">Sort: Streaming Hours</option>
                </select>
                <button
                  type="button"
                  onClick={() => setUserSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  className="rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs font-medium text-neutral-300 hover:text-white"
                >
                  {userSortDir === 'desc' ? 'Descending' : 'Ascending'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {USER_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUserFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      userFilter === opt.id
                        ? 'bg-[#FF5A1F] text-white'
                        : 'border border-white/10 bg-[#0B0B0E] text-neutral-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#111116] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#0C0C10] text-neutral-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Email & Registered</th>
                    <th className="px-4 py-3 font-medium">Type & Status</th>
                    <th className="px-4 py-3 font-medium">Creator & Monetization</th>
                    <th className="px-4 py-3 font-medium text-right">Followers</th>
                    <th className="px-4 py-3 font-medium text-right">Stream Hrs</th>
                    <th className="px-4 py-3 font-medium text-right">Superchats</th>
                    <th className="px-4 py-3 font-medium text-right">Earnings</th>
                    <th className="px-4 py-3 font-medium text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((row) => (
                    <tr key={row.uid} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{row.displayName}</p>
                        <p className="text-[11px] text-neutral-400 font-mono-tabular">
                          @{row.username} · {row.uid}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-neutral-200">{row.email}</p>
                        <p className="text-[11px] text-neutral-500 font-mono-tabular">
                          {new Date(row.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="capitalize font-medium text-white">{row.role}</p>
                        <p
                          className={`text-[11px] font-medium ${
                            row.accountStatus === 'suspended' ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {row.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-neutral-200">
                          {row.channelId
                            ? row.creatorVerified
                              ? 'Verified Creator'
                              : 'Pending Verification'
                            : 'Viewer Account'}
                        </p>
                        <p className="text-[11px] text-neutral-400 capitalize">
                          {row.channelId ? row.monetizationStatus.replace('_', ' ') : '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-neutral-200">
                        {row.followersCount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-neutral-200">
                        {row.streamingHours}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-neutral-200">
                        {row.superchatsReceivedCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[#FF5A1F]">
                        {formatInr(row.totalEarningsInr)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.role !== 'ceo' ? (
                          <button
                            type="button"
                            onClick={() =>
                              openConfirmModal({
                                title:
                                  row.accountStatus === 'suspended'
                                    ? `Reinstate ${row.displayName}?`
                                    : `Suspend ${row.displayName}?`,
                                description:
                                  row.accountStatus === 'suspended'
                                    ? 'Reinstates platform login and broadcast permissions for this account.'
                                    : 'Immediately blocks account login and terminates any active LIVE broadcast.',
                                confirmLabel:
                                  row.accountStatus === 'suspended' ? 'Reinstate Account' : 'Suspend Account',
                                destructive: row.accountStatus !== 'suspended',
                                requireReason: true,
                                onConfirm: async (reason) => {
                                  await ceoAction(`/api/ceo/users/${row.uid}/status`, {
                                    status: row.accountStatus === 'suspended' ? 'active' : 'suspended',
                                    reason,
                                  });
                                },
                              })
                            }
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border ${
                              row.accountStatus === 'suspended'
                                ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/30'
                                : 'border-red-500/40 text-red-300 hover:bg-red-950/30'
                            }`}
                          >
                            {row.accountStatus === 'suspended' ? 'Reinstate' : 'Suspend'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-neutral-500">Protected</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-neutral-400">
                        No registered accounts match the active search or filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. CREATORS GOVERNANCE */}
        {activeSection === 'creators' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ceoData.channels.map((ch) => {
                const owner = ceoData.profiles.find((p) => p.uid === ch.ownerId);
                const eligibility = owner
                  ? evaluateMonetizationEligibility({
                      channel: ch,
                      profile: owner,
                      criteria: settings.monetizationCriteria,
                    })
                  : { eligible: false, failedReasons: ['Missing owner profile'] };
                return (
                  <div key={ch.id} className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-white truncate">{ch.name}</h3>
                        <p className="text-xs text-neutral-400">
                          @{ch.username} · {ch.primaryCategory} · {ch.isLive ? 'Currently LIVE' : 'Offline'}
                        </p>
                      </div>
                      <span
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                          ch.isVerified
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {ch.isVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-xs border-y border-white/10 py-3">
                      <div>
                        <p className="text-neutral-500">Followers</p>
                        <p className="font-mono-tabular font-semibold text-white">
                          {ch.followersCount.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div>
                        <p className="text-neutral-500">Sessions</p>
                        <p className="font-mono-tabular font-semibold text-white">{ch.totalLiveSessions}</p>
                      </div>
                      <div>
                        <p className="text-neutral-500">Hours</p>
                        <p className="font-mono-tabular font-semibold text-white">{ch.totalStreamingHours}h</p>
                      </div>
                      <div>
                        <p className="text-neutral-500">Earnings</p>
                        <p className="font-mono-tabular font-semibold text-[#FF5A1F]">
                          {formatInr(ch.totalEarningsInr)}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <p className="text-neutral-300">
                        Monetization:{' '}
                        <strong className="text-white capitalize">
                          {(ch.monetizationStatus || 'not_applied').replace('_', ' ')}
                        </strong>{' '}
                        · Policy Violations: <span className="font-mono-tabular">{ch.policyViolationsCount || 0}</span>
                      </p>
                      {!eligibility.eligible && (
                        <p className="text-[11px] text-amber-300">
                          Eligibility gaps: {eligibility.failedReasons.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void ceoAction(`/api/ceo/channels/${ch.id}/verify`, {
                            verified: !ch.isVerified,
                            reason: ch.isVerified ? 'Executive verification revoked' : 'Executive creator verification granted',
                          })
                        }
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF5A1F]"
                      >
                        {ch.isVerified ? 'Revoke Verification' : 'Verify Creator'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection('monetization');
                        }}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:text-white"
                      >
                        Manage Monetization
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. MONETIZATION CONTROL CENTER */}
        {activeSection === 'monetization' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
              {[
                { id: 'applications', label: `Applications & Queue (${ceoData.monetizationApplications.length})` },
                { id: 'monetized', label: `Monetized Accounts (${monetizedChannels.length})` },
                { id: 'non_monetized', label: `Non-Monetized Accounts (${nonMonetizedChannels.length})` },
                { id: 'criteria', label: 'Eligibility Criteria Settings' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMonTab(t.id as typeof monTab)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    monTab === t.id
                      ? 'bg-[#FF5A1F] text-white'
                      : 'border border-white/10 bg-[#111116] text-neutral-300 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {monTab === 'applications' && (
              <div className="space-y-3">
                {ceoData.channels.map((ch) => {
                  const owner = ceoData.profiles.find((p) => p.uid === ch.ownerId);
                  const app = ceoData.monetizationApplications.find((a) => a.channelId === ch.id);
                  const wallet = ceoData.wallets.find((w) => w.creatorId === ch.ownerId);
                  const creatorSuperchats = ceoData.superchats.filter(
                    (s) => s.creatorId === ch.ownerId && s.status === 'verified',
                  );
                  const commissionTotal = creatorSuperchats.reduce((sum, s) => sum + s.platformFeeInr, 0);
                  const eligibility = owner
                    ? evaluateMonetizationEligibility({
                        channel: ch,
                        profile: owner,
                        criteria: settings.monetizationCriteria,
                      })
                    : { eligible: false, failedReasons: ['Owner missing'] };

                  return (
                    <div key={ch.id} className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-white">{ch.name}</h3>
                            <span className="text-xs text-neutral-400 font-mono-tabular">@{ch.username}</span>
                          </div>
                          <p className="text-xs text-neutral-400 mt-0.5">
                            Status:{' '}
                            <strong className="text-white capitalize">
                              {(ch.monetizationStatus || 'not_applied').replace('_', ' ')}
                            </strong>{' '}
                            · Eligibility:{' '}
                            <span className={eligibility.eligible ? 'text-emerald-400' : 'text-amber-300'}>
                              {eligibility.eligible ? 'Meets All Criteria' : eligibility.failedReasons.join(', ')}
                            </span>
                          </p>
                          {app?.reason && (
                            <p className="text-[11px] text-neutral-400 mt-1">
                              Last Decision: {app.reason} ({app.reviewedBy || 'CEO'})
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {ch.monetizationStatus !== 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                openConfirmModal({
                                  title:
                                    ch.monetizationStatus === 'suspended'
                                      ? `Restore Monetization for ${ch.name}?`
                                      : `Approve Monetization for ${ch.name}?`,
                                  description:
                                    'Enables Superchat revenue and Fan Club monetization for this creator channel. Decision is recorded in the CEO audit log.',
                                  confirmLabel:
                                    ch.monetizationStatus === 'suspended' ? 'Restore Monetization' : 'Approve Monetization',
                                  requireReason: true,
                                  defaultReason: 'Meets STREAM UP verification and community compliance criteria.',
                                  allowOverride: !eligibility.eligible,
                                  onConfirm: async (reason, override) => {
                                    await ceoAction(`/api/ceo/monetization/${ch.id}/decision`, {
                                      decision: 'approved',
                                      reason,
                                      overrideCriteria: override,
                                    });
                                  },
                                })
                              }
                              className="rounded-lg bg-[#FF5A1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                            >
                              {ch.monetizationStatus === 'suspended' ? 'Restore' : 'Approve'}
                            </button>
                          )}
                          {ch.monetizationStatus === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                openConfirmModal({
                                  title: `Reject Monetization for ${ch.name}?`,
                                  description: 'Rejects this creator monetization request and notifies the creator.',
                                  confirmLabel: 'Reject Request',
                                  destructive: true,
                                  requireReason: true,
                                  onConfirm: async (reason) => {
                                    await ceoAction(`/api/ceo/monetization/${ch.id}/decision`, {
                                      decision: 'rejected',
                                      reason,
                                    });
                                  },
                                })
                              }
                              className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300"
                            >
                              Reject
                            </button>
                          )}
                          {ch.monetizationStatus === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                openConfirmModal({
                                  title: `Temporarily Suspend Monetization for ${ch.name}?`,
                                  description: 'Immediately blocks incoming Superchats while preserving existing earned wallet balances.',
                                  confirmLabel: 'Suspend Monetization',
                                  destructive: true,
                                  requireReason: true,
                                  onConfirm: async (reason) => {
                                    await ceoAction(`/api/ceo/monetization/${ch.id}/decision`, {
                                      decision: 'suspended',
                                      reason,
                                    });
                                  },
                                })
                              }
                              className="rounded-lg border border-amber-500/40 px-3 py-1.5 text-xs font-semibold text-amber-300"
                            >
                              Suspend Monetization
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10 text-xs">
                        <div>
                          <p className="text-neutral-500">Total Creator Earnings</p>
                          <p className="font-mono-tabular font-semibold text-white">
                            {formatInr(wallet?.totalEarnedInr ?? ch.totalEarningsInr)}
                          </p>
                        </div>
                        <div>
                          <p className="text-neutral-500">Superchat Revenue</p>
                          <p className="font-mono-tabular font-semibold text-white">
                            {formatInr(wallet?.superchatEarningsInr ?? 0)}
                          </p>
                        </div>
                        <div>
                          <p className="text-neutral-500">Platform Commission</p>
                          <p className="font-mono-tabular font-semibold text-emerald-400">
                            {formatInr(commissionTotal)}
                          </p>
                        </div>
                        <div>
                          <p className="text-neutral-500">Available Wallet</p>
                          <p className="font-mono-tabular font-semibold text-[#FF5A1F]">
                            {formatInr(wallet?.availableBalanceInr ?? 0)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {monTab === 'monetized' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {monetizedChannels.map((ch) => (
                  <div key={ch.id} className="rounded-xl border border-white/10 bg-[#111116] p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-white">{ch.name}</p>
                      <p className="text-neutral-400">
                        @{ch.username} · Earned {formatInr(ch.totalEarningsInr)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openConfirmModal({
                          title: `Suspend Monetization for ${ch.name}?`,
                          description: 'Halts live Superchat monetization until restored by the CEO.',
                          confirmLabel: 'Suspend Monetization',
                          destructive: true,
                          requireReason: true,
                          onConfirm: async (reason) => {
                            await ceoAction(`/api/ceo/monetization/${ch.id}/decision`, {
                              decision: 'suspended',
                              reason,
                            });
                          },
                        })
                      }
                      className="rounded-md border border-amber-500/40 px-2.5 py-1.5 font-semibold text-amber-300"
                    >
                      Suspend
                    </button>
                  </div>
                ))}
              </div>
            )}

            {monTab === 'non_monetized' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {nonMonetizedChannels.map((ch) => (
                  <div key={ch.id} className="rounded-xl border border-white/10 bg-[#111116] p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-white">{ch.name}</p>
                      <p className="text-neutral-400 capitalize">
                        @{ch.username} · {(ch.monetizationStatus || 'not_applied').replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openConfirmModal({
                          title: `Enable Monetization for ${ch.name}?`,
                          description: 'Approves creator monetization and logs the executive decision.',
                          confirmLabel: 'Approve',
                          requireReason: true,
                          defaultReason: 'CEO approved monetization activation.',
                          allowOverride: true,
                          onConfirm: async (reason, override) => {
                            await ceoAction(`/api/ceo/monetization/${ch.id}/decision`, {
                              decision: 'approved',
                              reason,
                              overrideCriteria: override,
                            });
                          },
                        })
                      }
                      className="rounded-md bg-[#FF5A1F] px-3 py-1.5 font-semibold text-white"
                    >
                      Approve
                    </button>
                  </div>
                ))}
              </div>
            )}

            {monTab === 'criteria' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void ceoAction('/api/ceo/monetization/criteria', criteriaDraft, 'Monetization eligibility criteria updated.');
                }}
                className="rounded-xl border border-white/10 bg-[#111116] p-6 max-w-2xl space-y-4"
              >
                <h3 className="text-base font-bold text-white">Monetization Eligibility Requirements</h3>
                <div className="space-y-3 text-xs">
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0B0B0E] p-3">
                    <span>Require Verified Creator Account</span>
                    <input
                      type="checkbox"
                      checked={criteriaDraft.requireVerifiedCreator}
                      onChange={(e) =>
                        setCriteriaDraft((d) => ({ ...d, requireVerifiedCreator: e.target.checked }))
                      }
                      className="accent-[#FF5A1F]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0B0B0E] p-3">
                    <span>Require Identity / PAN KYC Verification</span>
                    <input
                      type="checkbox"
                      checked={criteriaDraft.requireKycVerified}
                      onChange={(e) =>
                        setCriteriaDraft((d) => ({ ...d, requireKycVerified: e.target.checked }))
                      }
                      className="accent-[#FF5A1F]"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0B0B0E] p-3">
                    <span>Require Community Guidelines Compliance</span>
                    <input
                      type="checkbox"
                      checked={criteriaDraft.requireGuidelinesCompliance}
                      onChange={(e) =>
                        setCriteriaDraft((d) => ({ ...d, requireGuidelinesCompliance: e.target.checked }))
                      }
                      className="accent-[#FF5A1F]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="crit-age" className="block text-neutral-400 mb-1">
                        Minimum Account Age (Days)
                      </label>
                      <input
                        id="crit-age"
                        type="number"
                        min={0}
                        max={365}
                        value={criteriaDraft.minAccountAgeDays}
                        onChange={(e) =>
                          setCriteriaDraft((d) => ({ ...d, minAccountAgeDays: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="crit-viol" className="block text-neutral-400 mb-1">
                        Max Unresolved Violations
                      </label>
                      <input
                        id="crit-viol"
                        type="number"
                        min={0}
                        max={10}
                        value={criteriaDraft.maxUnresolvedViolations}
                        onChange={(e) =>
                          setCriteriaDraft((d) => ({ ...d, maxUnresolvedViolations: Number(e.target.value) }))
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                >
                  Save Eligibility Criteria
                </button>
              </form>
            )}
          </div>
        )}

        {/* 5. LIVE MONITORING */}
        {activeSection === 'live' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                <p className="text-neutral-400">Active LIVE Broadcasts</p>
                <p className="mt-1 text-xl font-bold font-mono-tabular text-[#FF5A1F]">{liveStreams.length}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                <p className="text-neutral-400">Total Live Viewers</p>
                <p className="mt-1 text-xl font-bold font-mono-tabular text-white">
                  {overview.currentlyLiveViewers.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                <p className="text-neutral-400">Bandwidth Today</p>
                <p className="mt-1 text-xl font-bold font-mono-tabular text-white">
                  {ceoData.infra.estimatedBandwidthGbToday} GB
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                <p className="text-neutral-400">Permanent VOD Storage</p>
                <p className="mt-1 text-xl font-bold font-mono-tabular text-emerald-400">
                  {ceoData.infra.permanentVideoStorageGb} GB (Live-Only)
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {liveStreams.map((stream) => (
                <div
                  key={stream.id}
                  className="rounded-xl border border-white/10 bg-[#111116] p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded bg-[#FF5A1F] px-1.5 py-0.5 text-[10px] font-bold text-white">LIVE</span>
                      <span className="font-semibold text-white truncate">{stream.title}</span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      {stream.creatorName} (@{stream.creatorUsername}) · {stream.category} · {stream.quality} ·{' '}
                      <span className="font-mono-tabular text-neutral-200">
                        {stream.viewerCount.toLocaleString('en-IN')} viewers
                      </span>{' '}
                      · Started {new Date(stream.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${stream.id}`)}
                      className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:text-white"
                    >
                      Inspect Room
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openConfirmModal({
                          title: `Emergency Terminate "${stream.title}"?`,
                          description: 'Immediately ends this WebRTC broadcast room and disconnects all viewers.',
                          confirmLabel: 'Terminate LIVE Stream',
                          destructive: true,
                          requireReason: true,
                          defaultReason: 'Executive policy enforcement.',
                          onConfirm: async (reason) => {
                            await ceoAction(`/api/ceo/streams/${stream.id}/terminate`, { reason });
                          },
                        })
                      }
                      className="rounded-lg bg-red-600/85 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Emergency Terminate
                    </button>
                  </div>
                </div>
              ))}
              {liveStreams.length === 0 && (
                <div className="rounded-xl border border-white/10 bg-[#111116] p-8 text-center text-xs text-neutral-400">
                  No streams are currently broadcasting LIVE.
                </div>
              )}
            </div>
          </div>
        )}

        {/* 6. FINANCIAL CONTROL CENTER */}
        {activeSection === 'financial' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Total Superchat Revenue</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-[#FF5A1F]">
                    {formatInr(financial.totalSuperchatRevenueInr)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Platform Commission</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-emerald-400">
                    {formatInr(financial.platformCommissionInr)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Completed Creator Payouts</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-white">
                    {formatInr(financial.completedWithdrawalsInr)} (
                    {ceoData.withdrawals.filter((w) => w.status === 'paid').length})
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Pending Payouts</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-amber-300">
                    {formatInr(financial.pendingPayoutsInr)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Failed Transactions</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-red-400">
                    {financial.failedTransactionsCount} ({formatInr(financial.failedTransactionsInr)})
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Refunds Issued</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-neutral-200">
                    {financial.refundsCount} ({formatInr(financial.refundsInr)})
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Gateway Fees (~2%)</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-neutral-200">
                    {formatInr(financial.gatewayFeesInr)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111116] p-4">
                  <p className="text-[11px] text-neutral-400">Net Platform Margin</p>
                  <p className="mt-1 text-lg font-bold font-mono-tabular text-emerald-400">
                    {formatInr(financial.platformCommissionInr - financial.gatewayFeesInr)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111116] p-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label htmlFor="ceo-comm-split" className="text-neutral-300 font-medium">
                  Creator Revenue Share (%):
                </label>
                <input
                  id="ceo-comm-split"
                  type="number"
                  min={50}
                  max={95}
                  value={commissionDraft}
                  onChange={(e) => setCommissionDraft(Number(e.target.value))}
                  className="w-20 rounded-lg border border-white/10 bg-[#08080A] px-2.5 py-1.5 font-mono-tabular text-white"
                />
                <span className="text-neutral-400 font-mono-tabular">
                  Platform Commission: {100 - Math.min(95, Math.max(50, commissionDraft))}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void ceoAction(
                      '/api/ceo/settings',
                      {
                        creatorSharePct: commissionDraft,
                        reason: `CEO updated commission split to ${commissionDraft}/${100 - commissionDraft}%`,
                      },
                      'Platform commission split updated.',
                    )
                  }
                  className="rounded-lg bg-[#FF5A1F] px-3 py-1.5 font-semibold text-white hover:bg-[#FF6E3A]"
                >
                  Apply Split
                </button>
              </div>

              <button
                type="button"
                onClick={() => void downloadCeoFinancialCsv()}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#16161D] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#FF5A1F]"
              >
                <Download className="h-3.5 w-3.5 text-[#FF5A1F]" />
                <span>Export Financial CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">Creator Payout & Withdrawal Queue</h3>
                <div className="space-y-2.5">
                  {ceoData.withdrawals.map((wd) => (
                    <div
                      key={wd.id}
                      className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white font-mono-tabular">
                          {wd.creatorName} · {formatInr(wd.amountInr)}
                        </p>
                        <p className="text-neutral-400">
                          {wd.method.toUpperCase()} · {wd.destinationMasked} ·{' '}
                          <span className="capitalize text-neutral-200">{wd.status}</span>
                        </p>
                      </div>
                      {wd.status === 'pending' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              openConfirmModal({
                                title: `Approve Payout of ${formatInr(wd.amountInr)}?`,
                                description: `Releases ${formatInr(wd.amountInr)} payout to ${wd.creatorName} (${wd.destinationMasked}).`,
                                confirmLabel: 'Approve Payout',
                                requireReason: true,
                                defaultReason: 'Verified KYC and Superchat ledger reconciliation.',
                                onConfirm: async (reason) => {
                                  await ceoAction(`/api/ceo/withdrawals/${wd.id}/process`, {
                                    decision: 'paid',
                                    reason,
                                  });
                                },
                              })
                            }
                            className="rounded bg-[#FF5A1F] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openConfirmModal({
                                title: `Reject Payout Request?`,
                                description: `Returns ${formatInr(wd.amountInr)} back to ${wd.creatorName}'s available wallet.`,
                                confirmLabel: 'Reject Payout',
                                destructive: true,
                                requireReason: true,
                                onConfirm: async (reason) => {
                                  await ceoAction(`/api/ceo/withdrawals/${wd.id}/process`, {
                                    decision: 'rejected',
                                    reason,
                                  });
                                },
                              })
                            }
                            className="rounded border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-neutral-300"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">Superchat & Transaction Ledger</h3>
                  <div className="flex gap-1.5 text-[11px]">
                    {(['all', 'verified', 'failed', 'refunded'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTxStatusFilter(st)}
                        className={`rounded px-2.5 py-1 capitalize ${
                          txStatusFilter === st
                            ? 'bg-[#FF5A1F] text-white font-semibold'
                            : 'border border-white/10 text-neutral-400'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-neutral-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Payment Ref</th>
                        <th className="py-2 pr-3 font-medium">Sender → Creator</th>
                        <th className="py-2 pr-3 font-medium text-right">Amount</th>
                        <th className="py-2 pr-3 font-medium text-right">Commission</th>
                        <th className="py-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {filteredSuperchats.map((sc) => (
                        <tr key={sc.id}>
                          <td className="py-2.5 pr-3 font-mono-tabular text-[11px] text-neutral-400">
                            {sc.razorpayPaymentId}
                          </td>
                          <td className="py-2.5 pr-3 text-neutral-200">
                            {sc.senderName} → {sc.creatorName}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-tabular font-semibold text-white">
                            {formatInr(sc.amountInr)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono-tabular text-emerald-400">
                            {formatInr(sc.platformFeeInr)}
                          </td>
                          <td className="py-2.5 text-right capitalize font-medium">
                            <span
                              className={
                                sc.status === 'verified'
                                  ? 'text-emerald-400'
                                  : sc.status === 'failed'
                                    ? 'text-red-400'
                                    : 'text-amber-300'
                              }
                            >
                              {sc.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 7. PLATFORM ANALYTICS */}
        {activeSection === 'analytics' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111116] p-4">
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 days' },
                  { id: '30d', label: 'Last 30 days' },
                  { id: '90d', label: 'Last 90 days' },
                  { id: 'custom', label: 'Custom Range' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDatePreset(p.id as AnalyticsDateRange)}
                    className={`rounded-lg px-3 py-1.5 font-semibold ${
                      datePreset === p.id
                        ? 'bg-[#FF5A1F] text-white'
                        : 'border border-white/10 bg-[#08080A] text-neutral-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {datePreset === 'custom' && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="date"
                    aria-label="Start date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#08080A] px-2.5 py-1.5 text-white"
                  />
                  <span className="text-neutral-500">to</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="rounded-lg border border-white/10 bg-[#08080A] px-2.5 py-1.5 text-white"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              <div className="xl:col-span-6">
                <RevenueTrendChart points={filteredAnalytics} />
              </div>
              <div className="xl:col-span-6">
                <ViewerAndStreamingChart points={filteredAnalytics} />
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#111116] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#0C0C10] text-neutral-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium text-right">Registrations</th>
                    <th className="px-4 py-3 font-medium text-right">New Creators</th>
                    <th className="px-4 py-3 font-medium text-right">Monetized</th>
                    <th className="px-4 py-3 font-medium text-right">Streaming Hrs</th>
                    <th className="px-4 py-3 font-medium text-right">Superchat Rev</th>
                    <th className="px-4 py-3 font-medium text-right">Commission</th>
                    <th className="px-4 py-3 font-medium text-right">Peak Viewers</th>
                    <th className="px-4 py-3 font-medium text-right">Retention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-tabular">
                  {filteredAnalytics
                    .slice()
                    .reverse()
                    .slice(0, 12)
                    .map((pt) => (
                      <tr key={pt.date}>
                        <td className="px-4 py-2.5 text-neutral-300">{pt.date}</td>
                        <td className="px-4 py-2.5 text-right text-white">{pt.registrations}</td>
                        <td className="px-4 py-2.5 text-right text-white">{pt.newCreators}</td>
                        <td className="px-4 py-2.5 text-right text-white">{pt.monetizedAccounts}</td>
                        <td className="px-4 py-2.5 text-right text-neutral-200">{pt.streamingHours}h</td>
                        <td className="px-4 py-2.5 text-right text-[#FF5A1F]">
                          {formatInr(pt.superchatRevenueInr)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-emerald-400">
                          {formatInr(pt.platformCommissionInr)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-white">
                          {pt.activeViewersPeak.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-2.5 text-right text-neutral-200">{pt.creatorRetentionPct}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. ADMIN MANAGEMENT */}
        {activeSection === 'admins' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3">
              <h2 className="text-sm font-bold text-white">Appointed Platform Administrators</h2>
              {ceoData.admins.map((adm) => {
                const isEditing = editingAdminUid === adm.uid;
                return (
                  <div key={adm.uid} className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-white">{adm.displayName}</p>
                        <p className="text-neutral-400">
                          {adm.email} · Appointed by {adm.appointedBy} ·{' '}
                          <span className={adm.status === 'active' ? 'text-emerald-400' : 'text-red-400'}>
                            {adm.status}
                          </span>
                        </p>
                      </div>
                      {adm.status === 'active' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingAdminUid(null);
                              } else {
                                setEditingAdminUid(adm.uid);
                                setEditingPerms(adm.permissions);
                              }
                            }}
                            className="rounded-md border border-white/15 px-2.5 py-1 font-semibold text-neutral-200 hover:border-[#FF5A1F]"
                          >
                            {isEditing ? 'Cancel' : 'Edit Permissions'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openConfirmModal({
                                title: `Revoke Admin Access for ${adm.displayName}?`,
                                description:
                                  'Immediately revokes all administrator privileges and downgrades the account to Viewer.',
                                confirmLabel: 'Revoke Admin Access',
                                destructive: true,
                                requireReason: true,
                                onConfirm: async (reason) => {
                                  await ceoAction(`/api/ceo/admins/${adm.uid}/revoke`, { reason });
                                },
                              })
                            }
                            className="rounded-md border border-red-500/40 px-2.5 py-1 font-semibold text-red-300"
                          >
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>

                    {!isEditing ? (
                      <p className="text-neutral-300">
                        Permissions:{' '}
                        {adm.permissions.length > 0
                          ? adm.permissions.map((p) => p.replace('_', ' ')).join(' · ')
                          : 'None (Revoked)'}
                      </p>
                    ) : (
                      <div className="space-y-2 border-t border-white/10 pt-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ALL_ADMIN_PERMISSIONS.map((perm) => (
                            <label key={perm.id} className="flex items-center gap-2 text-neutral-200">
                              <input
                                type="checkbox"
                                checked={editingPerms.includes(perm.id)}
                                onChange={(e) => {
                                  setEditingPerms((prev) =>
                                    e.target.checked ? [...prev, perm.id] : prev.filter((x) => x !== perm.id),
                                  );
                                }}
                                className="accent-[#FF5A1F]"
                              />
                              <span>{perm.label}</span>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await ceoAction(`/api/ceo/admins/${adm.uid}/permissions`, {
                              permissions: editingPerms,
                              reason: 'Updated granular permissions via CEO dashboard',
                            });
                            if (ok) setEditingAdminUid(null);
                          }}
                          className="rounded-lg bg-[#FF5A1F] px-3 py-1.5 font-semibold text-white"
                        >
                          Save Permissions
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Recent Admin Activity Logs
                </h3>
                {ceoData.auditLogs
                  .filter((l) => l.actorRole === 'admin')
                  .slice(0, 6)
                  .map((log) => (
                    <div key={log.id} className="rounded-lg bg-[#0B0B0F] border border-white/5 px-3 py-2 text-xs">
                      <p className="font-semibold text-white">
                        {log.actorName} · <span className="font-mono-tabular text-[#FF5A1F]">{log.action}</span>
                      </p>
                      <p className="text-neutral-400">{log.details}</p>
                    </div>
                  ))}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await ceoAction(
                  '/api/ceo/admins/appoint',
                  {
                    displayName: newAdminName,
                    email: newAdminEmail,
                    permissions: newAdminPerms,
                    reason: 'Executive admin appointment',
                  },
                  `Appointed ${newAdminName} as Administrator.`,
                );
                if (ok) {
                  setNewAdminName('');
                  setNewAdminEmail('');
                }
              }}
              className="lg:col-span-5 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4 h-fit"
            >
              <h2 className="text-sm font-bold text-white">Appoint New Administrator</h2>
              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="adm-new-name" className="block text-neutral-400 mb-1">
                    Full Name
                  </label>
                  <input
                    id="adm-new-name"
                    type="text"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Priya Nair"
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-new-email" className="block text-neutral-400 mb-1">
                    Work Email
                  </label>
                  <input
                    id="adm-new-email"
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="priya.ops@streamup.in"
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                  />
                </div>
                <div className="space-y-2 pt-1">
                  <p className="text-neutral-400 font-medium">Assign Granular Permissions</p>
                  {ALL_ADMIN_PERMISSIONS.map((perm) => (
                    <label key={perm.id} className="flex items-center gap-2 text-neutral-200">
                      <input
                        type="checkbox"
                        checked={newAdminPerms.includes(perm.id)}
                        onChange={(e) =>
                          setNewAdminPerms((prev) =>
                            e.target.checked ? [...prev, perm.id] : prev.filter((x) => x !== perm.id),
                          )
                        }
                        className="accent-[#FF5A1F]"
                      />
                      <span>{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                Appoint Administrator
              </button>
            </form>
          </div>
        )}

        {/* 9. PLATFORM SETTINGS */}
        {activeSection === 'settings' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ceoAction('/api/ceo/settings', settingsDraft, 'CEO platform configuration saved.');
            }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">Brand Identity & Policy Limits</h2>
              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="set-brand" className="block text-neutral-400 mb-1">
                    Platform Name
                  </label>
                  <input
                    id="set-brand"
                    type="text"
                    value={settingsDraft.platformName}
                    onChange={(e) => setSettingsDraft((d) => ({ ...d, platformName: e.target.value }))}
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label htmlFor="set-tagline" className="block text-neutral-400 mb-1">
                    Tagline
                  </label>
                  <input
                    id="set-tagline"
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft((d) => ({ ...d, tagline: e.target.value }))}
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="set-logo" className="block text-neutral-400 mb-1">
                      Logo Variant
                    </label>
                    <select
                      id="set-logo"
                      value={settingsDraft.logoVariant}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          logoVariant: e.target.value as 'signal_arrow' | 'minimal_pulse',
                        }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                    >
                      <option value="signal_arrow">Signal Arrow (Obsidian)</option>
                      <option value="minimal_pulse">Minimal Pulse (Orange)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="set-qual" className="block text-neutral-400 mb-1">
                      Max Stream Quality
                    </label>
                    <select
                      id="set-qual"
                      value={settingsDraft.maxQuality}
                      onChange={(e) => setSettingsDraft((d) => ({ ...d, maxQuality: e.target.value as StreamQuality }))}
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-white"
                    >
                      <option value="720p">720p HD</option>
                      <option value="1080p">1080p Full HD</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="set-share" className="block text-neutral-400 mb-1">
                      Creator Share (%)
                    </label>
                    <input
                      id="set-share"
                      type="number"
                      min={50}
                      max={95}
                      value={settingsDraft.creatorSharePct}
                      onChange={(e) => setSettingsDraft((d) => ({ ...d, creatorSharePct: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="set-minwd" className="block text-neutral-400 mb-1">
                      Min Withdrawal (INR)
                    </label>
                    <input
                      id="set-minwd"
                      type="number"
                      min={100}
                      value={settingsDraft.minWithdrawalInr}
                      onChange={(e) => setSettingsDraft((d) => ({ ...d, minWithdrawalInr: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="set-conc" className="block text-neutral-400 mb-1">
                      Max Concurrent Streams
                    </label>
                    <input
                      id="set-conc"
                      type="number"
                      min={5}
                      value={settingsDraft.maxConcurrentStreams}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, maxConcurrentStreams: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="set-maxcreators" className="block text-neutral-400 mb-1">
                      Max Registered Creators
                    </label>
                    <input
                      id="set-maxcreators"
                      type="number"
                      min={10}
                      value={settingsDraft.maxRegisteredCreatorsLimit}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({ ...d, maxRegisteredCreatorsLimit: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 font-mono-tabular text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4">
              <h2 className="text-sm font-bold text-white">Governance Switches & Feature Flags</h2>
              <div className="space-y-2.5 text-xs">
                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B0B0F] p-3">
                  <div>
                    <p className="font-semibold text-white">Maintenance Mode</p>
                    <p className="text-neutral-400">Pauses new public live stream starts while showing notice banner.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsDraft.maintenanceMode}
                    onChange={(e) => setSettingsDraft((d) => ({ ...d, maintenanceMode: e.target.checked }))}
                    className="accent-[#FF5A1F]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B0B0F] p-3">
                  <div>
                    <p className="font-semibold text-white">Require Verification to Go LIVE</p>
                    <p className="text-neutral-400">Only verified creator channels can start new broadcasts.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settingsDraft.requireCreatorVerificationForLive}
                    onChange={(e) =>
                      setSettingsDraft((d) => ({ ...d, requireCreatorVerificationForLive: e.target.checked }))
                    }
                    className="accent-[#FF5A1F]"
                  />
                </label>

                {[
                  { key: 'superchatsEnabled', label: 'Enable Live Superchats (Razorpay)' },
                  { key: 'liveBattlesEnabled', label: 'Enable Creator Live Battle Mode' },
                  { key: 'fanClubsEnabled', label: 'Enable Creator Fan Clubs' },
                  { key: 'sponsorshipsEnabled', label: 'Enable Sponsorship Marketplace' },
                ].map((flag) => (
                  <label
                    key={flag.key}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0B0B0F] p-3"
                  >
                    <span className="text-neutral-200">{flag.label}</span>
                    <input
                      type="checkbox"
                      checked={settingsDraft.features[flag.key as keyof typeof settingsDraft.features]}
                      onChange={(e) =>
                        setSettingsDraft((d) => ({
                          ...d,
                          features: { ...d.features, [flag.key]: e.target.checked },
                        }))
                      }
                      className="accent-[#FF5A1F]"
                    />
                  </label>
                ))}
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                Save Executive Platform Configuration
              </button>
            </div>
          </form>
        )}

        {/* 10. SECURITY & AUDIT LOGS */}
        {activeSection === 'security' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-1">
                <p className="text-neutral-400">CEO Verified Identity</p>
                <p className="font-bold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  jay2182006@gmail.com
                </p>
                <p className="text-neutral-500">Server-assigned role: ceo · MFA Enforced</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-1">
                <p className="text-neutral-400">Admin Isolation Policy</p>
                <p className="font-bold text-white">Strict Server RBAC Separation</p>
                <p className="text-neutral-500">Regular admins receive 403 on all /api/ceo/* routes</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#111116] p-4 space-y-1">
                <p className="text-neutral-400">Active Executive Sessions</p>
                <p className="font-bold font-mono-tabular text-[#FF5A1F]">{ceoData.activeSessions.length}</p>
                <p className="text-neutral-500">Signed HMAC-SHA256 + MFA verified</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">Active CEO Sessions</h3>
                  {ceoData.activeSessions.map((sess) => (
                    <div
                      key={sess.sessionId}
                      className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono-tabular text-white truncate">{sess.sessionId}</p>
                        <p className="text-neutral-400 truncate">
                          IP: {sess.ipAddress} · {new Date(sess.createdAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void ceoAction(`/api/ceo/auth/sessions/${sess.sessionId}/revoke`, {}, 'CEO session revoked.')
                        }
                        className="rounded border border-red-500/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 shrink-0"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">CEO Login Activity History</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {ceoData.loginHistory.map((ev) => (
                      <div key={ev.id} className="rounded-lg bg-[#0B0B0F] border border-white/5 p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{ev.email}</span>
                          <span
                            className={`font-semibold capitalize ${
                              ev.status === 'success'
                                ? 'text-emerald-400'
                                : ev.status === 'failed' || ev.status === 'revoked'
                                  ? 'text-red-400'
                                  : 'text-amber-300'
                            }`}
                          >
                            {ev.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 font-mono-tabular">
                          {ev.method} · IP {ev.ipAddress} · {new Date(ev.createdAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#FF5A1F]" />
                    <span>Immutable Governance Audit Logs</span>
                  </h3>
                  <input
                    type="search"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter audit logs..."
                    aria-label="Filter audit logs"
                    className="rounded-lg border border-white/10 bg-[#08080A] px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="space-y-2 max-h-[440px] overflow-y-auto">
                  {filteredAuditLogs.map((log) => (
                    <div key={log.id} className="rounded-lg border border-white/10 bg-[#0B0B0F] p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-semibold text-[#FF5A1F]">{log.action}</span>
                        <span className="text-[11px] text-neutral-500 font-mono-tabular">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-neutral-200">{log.details}</p>
                      <p className="text-[11px] text-neutral-400">
                        Actor: {log.actorName} ({log.actorRole || 'admin'}) · Target: {log.targetId}
                        {log.reason ? ` · Reason: ${log.reason}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Executive Confirmation Modal (No window.confirm) */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ceo-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121218] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`h-5 w-5 shrink-0 mt-0.5 ${
                  pendingAction.destructive ? 'text-red-400' : 'text-[#FF5A1F]'
                }`}
              />
              <div>
                <h2 id="ceo-confirm-title" className="text-base font-bold text-white">
                  {pendingAction.title}
                </h2>
                <p className="mt-1 text-xs text-neutral-300 leading-relaxed">{pendingAction.description}</p>
              </div>
            </div>

            {pendingAction.requireReason && (
              <div>
                <label htmlFor="ceo-confirm-reason" className="block text-xs font-medium text-neutral-300 mb-1">
                  Audit Log Reason (Required)
                </label>
                <textarea
                  id="ceo-confirm-reason"
                  rows={2}
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                  placeholder="Enter reason recorded in immutable CEO audit log..."
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>
            )}

            {pendingAction.allowOverride && (
              <label className="flex items-center gap-2 text-xs text-amber-300">
                <input
                  type="checkbox"
                  checked={confirmOverride}
                  onChange={(e) => setConfirmOverride(e.target.checked)}
                  className="accent-[#FF5A1F]"
                />
                <span>Executive override: bypass automatic eligibility check</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingAction(null)}
                className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy || (pendingAction.requireReason && confirmReason.trim().length < 3)}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await pendingAction.onConfirm(confirmReason.trim(), confirmOverride);
                    setPendingAction(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  pendingAction.destructive ? 'bg-red-600 hover:bg-red-500' : 'bg-[#FF5A1F] hover:bg-[#FF6E3A]'
                }`}
              >
                {confirmBusy ? 'Applying...' : pendingAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

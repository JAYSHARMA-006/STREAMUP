import type {
  CreatorChannel,
  DailyAnalyticsPoint,
  KycStatus,
  LiveStream,
  MonetizationEligibilityCriteria,
  PayoutMethod,
  SuperchatRecord,
  TransactionRecord,
  UserProfile,
  WithdrawalRequest,
} from '../types/platform';

export interface SuperchatSplit {
  amountInr: number;
  creatorShareInr: number;
  platformFeeInr: number;
  creatorSharePct: number;
  platformFeePct: number;
}

export function calculateSuperchatSplit(amountInr: number, creatorSharePct = 85): SuperchatSplit {
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    throw new Error('Superchat amount must be a positive INR figure.');
  }
  const clampedCreatorPct = Math.min(95, Math.max(50, Math.round(creatorSharePct)));
  const platformFeePct = 100 - clampedCreatorPct;
  const roundedTotal = Math.round(amountInr);
  const creatorShareInr = Math.round((roundedTotal * clampedCreatorPct) / 100);
  const platformFeeInr = roundedTotal - creatorShareInr;

  return {
    amountInr: roundedTotal,
    creatorShareInr,
    platformFeeInr,
    creatorSharePct: clampedCreatorPct,
    platformFeePct,
  };
}

export function computeGoalProgress(currentInr: number, targetInr: number): {
  percent: number;
  remainingInr: number;
  isReached: boolean;
} {
  if (!Number.isFinite(targetInr) || targetInr <= 0) {
    return { percent: 0, remainingInr: 0, isReached: false };
  }
  const safeCurrent = Math.max(0, currentInr);
  const percent = Math.min(100, Math.round((safeCurrent / targetInr) * 100));
  const remainingInr = Math.max(0, Math.round(targetInr - safeCurrent));
  return {
    percent,
    remainingInr,
    isReached: safeCurrent >= targetInr,
  };
}

export function scoreCreatorForBoost(
  channel: Pick<CreatorChannel, 'followersCount' | 'isNewCreator' | 'primaryCategory' | 'safetyScore' | 'engagementRate'>,
  stream: Pick<LiveStream, 'startedAt' | 'category' | 'viewerCount'>,
  viewerInterests: string[] = [],
  nowMs = Date.now(),
): number {
  const newCreatorBonus = channel.isNewCreator ? 32 : 0;
  const smallCreatorBonus = channel.followersCount < 5000 ? 24 : channel.followersCount < 25000 ? 12 : 0;
  const startedMs = Date.parse(stream.startedAt);
  const minutesLive = Number.isFinite(startedMs) ? Math.max(0, (nowMs - startedMs) / 60000) : 60;
  const recencyBonus = minutesLive <= 30 ? 22 : minutesLive <= 90 ? 12 : 4;
  const interestMatch = viewerInterests.some(
    (item) => item.toLowerCase() === stream.category.toLowerCase() || item.toLowerCase() === channel.primaryCategory.toLowerCase(),
  )
    ? 20
    : 0;
  const engagementComponent = Math.min(25, Math.round(channel.engagementRate * 2.5));
  const safetyMultiplier = Math.max(0, Math.min(1, channel.safetyScore / 100));

  const rawScore = newCreatorBonus + smallCreatorBonus + recencyBonus + interestMatch + engagementComponent;
  return Math.round(rawScore * safetyMultiplier);
}

export function resolveBattleWinner(
  hostScoreInr: number,
  challengerScoreInr: number,
  hostCreatorId: string,
  challengerCreatorId: string,
): { winnerId: string | null; isTie: boolean; marginInr: number } {
  if (hostScoreInr === challengerScoreInr) {
    return { winnerId: null, isTie: true, marginInr: 0 };
  }
  if (hostScoreInr > challengerScoreInr) {
    return {
      winnerId: hostCreatorId,
      isTie: false,
      marginInr: hostScoreInr - challengerScoreInr,
    };
  }
  return {
    winnerId: challengerCreatorId,
    isTie: false,
    marginInr: challengerScoreInr - hostScoreInr,
  };
}

export function validateChatMessage(params: {
  message: string;
  slowModeSeconds: number;
  lastSentAtMs: number | null;
  nowMs: number;
  timedOutUntilMs: number | null;
  isBlocked: boolean;
}): { ok: true; sanitized: string } | { ok: false; reason: string } {
  if (params.isBlocked) {
    return { ok: false, reason: 'You have been blocked from participating in this chat.' };
  }
  if (params.timedOutUntilMs && params.nowMs < params.timedOutUntilMs) {
    const remainingSec = Math.ceil((params.timedOutUntilMs - params.nowMs) / 1000);
    return { ok: false, reason: `You are timed out for ${remainingSec}s.` };
  }
  const trimmed = params.message.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'Message cannot be empty.' };
  }
  if (trimmed.length > 500) {
    return { ok: false, reason: 'Message must be 500 characters or fewer.' };
  }
  if (params.slowModeSeconds > 0 && params.lastSentAtMs !== null) {
    const elapsedSec = (params.nowMs - params.lastSentAtMs) / 1000;
    if (elapsedSec < params.slowModeSeconds) {
      const waitSec = Math.ceil(params.slowModeSeconds - elapsedSec);
      return { ok: false, reason: `Slow mode is active. Please wait ${waitSec}s.` };
    }
  }
  return { ok: true, sanitized: trimmed };
}

export function validateWithdrawalRequest(params: {
  amountInr: number;
  availableBalanceInr: number;
  minWithdrawalInr: number;
  kycStatus: KycStatus;
  method: PayoutMethod;
  destination: string;
}): { ok: true } | { ok: false; reason: string } {
  if (params.kycStatus !== 'verified') {
    return { ok: false, reason: 'Identity verification (KYC) must be verified before withdrawing earnings.' };
  }
  if (!Number.isFinite(params.amountInr) || params.amountInr < params.minWithdrawalInr) {
    return { ok: false, reason: `Minimum withdrawal amount is ₹${params.minWithdrawalInr}.` };
  }
  if (params.amountInr > params.availableBalanceInr) {
    return { ok: false, reason: 'Requested amount exceeds available wallet balance.' };
  }
  const cleanDest = params.destination.trim();
  if (params.method === 'upi' && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanDest)) {
    return { ok: false, reason: 'Enter a valid UPI ID (e.g. creator@okaxis).' };
  }
  if (params.method === 'bank_transfer' && cleanDest.length < 6) {
    return { ok: false, reason: 'Enter valid masked bank account details.' };
  }
  return { ok: true };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCount(value: number): string {
  if (value >= 100000) {
    return `${(value / 100000).toFixed(1)}L`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K`;
  }
  return String(value);
}

// ============================================================================
// CEO COMMAND CENTER PURE BUSINESS LOGIC
// ============================================================================

export function evaluateMonetizationEligibility(params: {
  profile: Pick<UserProfile, 'kycStatus' | 'accountStatus' | 'createdAt'>;
  channel: Pick<CreatorChannel, 'isVerified' | 'isSuspended' | 'safetyScore' | 'policyViolationsCount'>;
  criteria: MonetizationEligibilityCriteria;
  nowMs?: number;
}): { eligible: boolean; failedReasons: string[]; accountAgeDays: number } {
  const nowMs = params.nowMs ?? Date.now();
  const createdMs = Date.parse(params.profile.createdAt);
  const accountAgeDays = Number.isFinite(createdMs) ? Math.max(0, Math.floor((nowMs - createdMs) / 86_400_000)) : 0;
  const failedReasons: string[] = [];

  if (params.profile.accountStatus === 'suspended' || params.channel.isSuspended) {
    failedReasons.push('Account or channel is currently suspended.');
  }
  if (params.criteria.requireVerifiedCreator && !params.channel.isVerified) {
    failedReasons.push('Creator channel verification is required.');
  }
  if (params.criteria.requireKycVerified && params.profile.kycStatus !== 'verified') {
    failedReasons.push('Identity verification (KYC) must be verified.');
  }
  if (accountAgeDays < params.criteria.minAccountAgeDays) {
    failedReasons.push(
      `Account age (${accountAgeDays}d) is below ${params.criteria.minAccountAgeDays}d minimum.`,
    );
  }
  const violations = params.channel.policyViolationsCount ?? 0;
  if (violations > params.criteria.maxUnresolvedViolations) {
    failedReasons.push(
      `Unresolved policy violations (${violations}) exceed limit (${params.criteria.maxUnresolvedViolations}).`,
    );
  }
  if (params.criteria.requireGuidelinesCompliance && params.channel.safetyScore < 85) {
    failedReasons.push(`Safety compliance score (${params.channel.safetyScore}) must be 85+.`);
  }

  return {
    eligible: failedReasons.length === 0,
    failedReasons,
    accountAgeDays,
  };
}

export interface CeoOverviewMetrics {
  totalRegisteredUsers: number;
  totalActiveUsers: number;
  totalCreators: number;
  totalViewers: number;
  totalVerifiedCreators: number;
  totalMonetizedAccounts: number;
  totalNonMonetizedAccounts: number;
  currentlyLiveCreators: number;
  currentlyLiveViewers: number;
  totalLiveSessions: number;
  totalPlatformRevenueInr: number;
  totalCreatorEarningsInr: number;
  totalSuperchatTransactions: number;
  pendingWithdrawalsInr: number;
  pendingWithdrawalsCount: number;
  totalPlatformCommissionInr: number;
}

export function computeCeoOverviewMetrics(params: {
  profiles: UserProfile[];
  channels: CreatorChannel[];
  streams: LiveStream[];
  superchats: SuperchatRecord[];
  withdrawals: WithdrawalRequest[];
}): CeoOverviewMetrics {
  const totalRegisteredUsers = params.profiles.length;
  const totalActiveUsers = params.profiles.filter((p) => p.accountStatus !== 'suspended').length;
  const totalCreators = params.channels.length;
  const totalViewers = params.profiles.filter((p) => p.role === 'viewer').length;
  const totalVerifiedCreators = params.channels.filter((c) => c.isVerified).length;
  const totalMonetizedAccounts = params.channels.filter((c) => c.monetizationStatus === 'approved').length;
  const totalNonMonetizedAccounts = Math.max(0, totalCreators - totalMonetizedAccounts);

  const liveStreams = params.streams.filter((s) => s.status === 'live');
  const currentlyLiveCreators = liveStreams.length;
  const currentlyLiveViewers = liveStreams.reduce((sum, s) => sum + s.viewerCount, 0);
  const channelSessions = params.channels.reduce((sum, c) => sum + c.totalLiveSessions, 0);
  const totalLiveSessions = Math.max(channelSessions, params.streams.length);

  const verifiedSuperchats = params.superchats.filter((s) => s.status === 'verified');
  const totalSuperchatGrossInr = verifiedSuperchats.reduce((sum, s) => sum + s.amountInr, 0);
  const totalPlatformCommissionInr = verifiedSuperchats.reduce((sum, s) => sum + s.platformFeeInr, 0);
  const totalCreatorSuperchatInr = verifiedSuperchats.reduce((sum, s) => sum + s.creatorShareInr, 0);
  const channelLifetimeEarningsInr = params.channels.reduce((sum, c) => sum + c.totalEarningsInr, 0);

  const pendingWds = params.withdrawals.filter((w) => w.status === 'pending');

  return {
    totalRegisteredUsers,
    totalActiveUsers,
    totalCreators,
    totalViewers,
    totalVerifiedCreators,
    totalMonetizedAccounts,
    totalNonMonetizedAccounts,
    currentlyLiveCreators,
    currentlyLiveViewers,
    totalLiveSessions,
    totalPlatformRevenueInr: totalSuperchatGrossInr,
    totalCreatorEarningsInr: Math.max(channelLifetimeEarningsInr, totalCreatorSuperchatInr),
    totalSuperchatTransactions: params.superchats.length,
    pendingWithdrawalsInr: pendingWds.reduce((sum, w) => sum + w.amountInr, 0),
    pendingWithdrawalsCount: pendingWds.length,
    totalPlatformCommissionInr,
  };
}

export interface CeoFinancialMetrics {
  totalSuperchatRevenueInr: number;
  platformCommissionInr: number;
  creatorPayoutsInr: number;
  pendingPayoutsInr: number;
  completedWithdrawalsInr: number;
  failedTransactionsCount: number;
  failedTransactionsInr: number;
  refundsCount: number;
  refundsInr: number;
  gatewayFeesInr: number;
}

export function computeFinancialControlMetrics(params: {
  superchats: SuperchatRecord[];
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
}): CeoFinancialMetrics {
  const verifiedSuperchats = params.superchats.filter((s) => s.status === 'verified');
  const totalSuperchatRevenueInr = verifiedSuperchats.reduce((sum, s) => sum + s.amountInr, 0);
  const platformCommissionInr = verifiedSuperchats.reduce((sum, s) => sum + s.platformFeeInr, 0);
  const creatorPayoutsInr = verifiedSuperchats.reduce((sum, s) => sum + s.creatorShareInr, 0);

  const pendingPayoutsInr = params.withdrawals
    .filter((w) => w.status === 'pending')
    .reduce((sum, w) => sum + w.amountInr, 0);
  const completedWithdrawalsInr = params.withdrawals
    .filter((w) => w.status === 'paid')
    .reduce((sum, w) => sum + w.amountInr, 0);

  const failedTxs = params.transactions.filter((t) => t.status === 'failed');
  const refundedTxs = params.transactions.filter((t) => t.status === 'refunded' || t.type === 'refund');
  const gatewayFeesInr = Math.round(totalSuperchatRevenueInr * 0.02);

  return {
    totalSuperchatRevenueInr,
    platformCommissionInr,
    creatorPayoutsInr,
    pendingPayoutsInr,
    completedWithdrawalsInr,
    failedTransactionsCount: failedTxs.length,
    failedTransactionsInr: failedTxs.reduce((sum, t) => sum + t.amountInr, 0),
    refundsCount: refundedTxs.length,
    refundsInr: refundedTxs.reduce((sum, t) => sum + t.amountInr, 0),
    gatewayFeesInr,
  };
}

export type CeoUserFilter =
  | 'all'
  | 'creators'
  | 'viewers'
  | 'verified'
  | 'monetized'
  | 'non_monetized'
  | 'suspended'
  | 'pending_verification';

export type CeoUserSort = 'newest' | 'earnings' | 'followers' | 'streaming_hours';

export interface CeoUserDirectoryRow {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  createdAt: string;
  role: UserProfile['role'];
  accountStatus: 'active' | 'suspended';
  creatorVerified: boolean;
  kycStatus: KycStatus;
  monetizationStatus: 'not_applied' | 'pending' | 'approved' | 'rejected' | 'suspended';
  followersCount: number;
  streamingHours: number;
  superchatsReceivedCount: number;
  totalEarningsInr: number;
  channelId?: string;
}

export function filterAndSortCeoUsers(
  rows: CeoUserDirectoryRow[],
  filter: CeoUserFilter,
  search: string,
  sort: CeoUserSort,
): CeoUserDirectoryRow[] {
  const q = search.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (q) {
      const hay = `${row.uid} ${row.username} ${row.displayName} ${row.email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    switch (filter) {
      case 'creators':
        return row.role === 'creator';
      case 'viewers':
        return row.role === 'viewer';
      case 'verified':
        return row.creatorVerified || row.kycStatus === 'verified';
      case 'monetized':
        return row.monetizationStatus === 'approved';
      case 'non_monetized':
        return row.monetizationStatus !== 'approved';
      case 'suspended':
        return row.accountStatus === 'suspended';
      case 'pending_verification':
        return row.kycStatus === 'pending' || (row.role === 'creator' && !row.creatorVerified);
      case 'all':
      default:
        return true;
    }
  });

  return [...filtered].sort((a, b) => {
    if (sort === 'earnings') return b.totalEarningsInr - a.totalEarningsInr;
    if (sort === 'followers') return b.followersCount - a.followersCount;
    if (sort === 'streaming_hours') return b.streamingHours - a.streamingHours;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export type AnalyticsDateRange = 'today' | '7d' | '30d' | '90d' | 'custom';

export function filterAnalyticsSeries(
  series: DailyAnalyticsPoint[],
  range: AnalyticsDateRange,
  customStart?: string,
  customEnd?: string,
): DailyAnalyticsPoint[] {
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  if (range === 'today') return sorted.slice(-1);
  if (range === '7d') return sorted.slice(-7);
  if (range === '30d') return sorted.slice(-30);
  if (range === '90d') return sorted.slice(-90);
  return sorted.filter((pt) => {
    if (customStart && pt.date < customStart) return false;
    if (customEnd && pt.date > customEnd) return false;
    return true;
  });
}

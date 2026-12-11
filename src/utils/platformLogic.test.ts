import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSuperchatSplit,
  computeCeoOverviewMetrics,
  computeFinancialControlMetrics,
  computeGoalProgress,
  evaluateMonetizationEligibility,
  filterAnalyticsSeries,
  filterAndSortCeoUsers,
  resolveBattleWinner,
  scoreCreatorForBoost,
  validateChatMessage,
  validateWithdrawalRequest,
} from './platformLogic';

test('calculateSuperchatSplit defaults to 85/15 and preserves exact sum', () => {
  const split = calculateSuperchatSplit(500, 85);
  assert.equal(split.creatorShareInr, 425);
  assert.equal(split.platformFeeInr, 75);
  assert.equal(split.creatorShareInr + split.platformFeeInr, 500);
});

test('calculateSuperchatSplit clamps commission bounds and handles odd amounts', () => {
  const split = calculateSuperchatSplit(199, 88);
  assert.equal(split.creatorShareInr + split.platformFeeInr, 199);
  assert.equal(calculateSuperchatSplit(100, 20).creatorSharePct, 50);
  assert.throws(() => calculateSuperchatSplit(0, 85));
});

test('computeGoalProgress caps at 100% and computes remaining INR', () => {
  assert.deepEqual(computeGoalProgress(3500, 10000), {
    percent: 35,
    remainingInr: 6500,
    isReached: false,
  });
  assert.deepEqual(computeGoalProgress(12000, 10000), {
    percent: 100,
    remainingInr: 0,
    isReached: true,
  });
});

test('scoreCreatorForBoost boosts small/new creators over massive legacy channels', () => {
  const now = Date.now();
  const newCreatorScore = scoreCreatorForBoost(
    {
      followersCount: 420,
      isNewCreator: true,
      primaryCategory: 'Music',
      safetyScore: 100,
      engagementRate: 8,
    },
    {
      startedAt: new Date(now - 10 * 60_000).toISOString(),
      category: 'Music',
      viewerCount: 48,
    },
    ['Music'],
    now,
  );
  const legacyCreatorScore = scoreCreatorForBoost(
    {
      followersCount: 150000,
      isNewCreator: false,
      primaryCategory: 'Gaming',
      safetyScore: 100,
      engagementRate: 4,
    },
    {
      startedAt: new Date(now - 180 * 60_000).toISOString(),
      category: 'Gaming',
      viewerCount: 2500,
    },
    ['Music'],
    now,
  );

  assert.ok(newCreatorScore > legacyCreatorScore);
});

test('resolveBattleWinner returns tie or higher Superchat creator', () => {
  assert.deepEqual(resolveBattleWinner(1200, 1200, 'c1', 'c2'), {
    winnerId: null,
    isTie: true,
    marginInr: 0,
  });
  assert.deepEqual(resolveBattleWinner(2500, 1800, 'c1', 'c2'), {
    winnerId: 'c1',
    isTie: false,
    marginInr: 700,
  });
});

test('validateChatMessage enforces blocks, timeouts, slow mode, and length', () => {
  const now = 100_000;
  assert.equal(
    validateChatMessage({
      message: 'Hello chat',
      slowModeSeconds: 10,
      lastSentAtMs: 95_000,
      nowMs: now,
      timedOutUntilMs: null,
      isBlocked: false,
    }).ok,
    false,
  );
  assert.equal(
    validateChatMessage({
      message: 'Hello chat',
      slowModeSeconds: 10,
      lastSentAtMs: 85_000,
      nowMs: now,
      timedOutUntilMs: null,
      isBlocked: false,
    }).ok,
    true,
  );
  assert.equal(
    validateChatMessage({
      message: 'Blocked user',
      slowModeSeconds: 0,
      lastSentAtMs: null,
      nowMs: now,
      timedOutUntilMs: null,
      isBlocked: true,
    }).ok,
    false,
  );
});

test('validateWithdrawalRequest enforces KYC, minimum withdrawal, balance, and UPI format', () => {
  assert.equal(
    validateWithdrawalRequest({
      amountInr: 1000,
      availableBalanceInr: 2500,
      minWithdrawalInr: 500,
      kycStatus: 'unverified',
      method: 'upi',
      destination: 'arjun@okaxis',
    }).ok,
    false,
  );
  assert.equal(
    validateWithdrawalRequest({
      amountInr: 1000,
      availableBalanceInr: 2500,
      minWithdrawalInr: 500,
      kycStatus: 'verified',
      method: 'upi',
      destination: 'arjun@okaxis',
    }).ok,
    true,
  );
});

test('evaluateMonetizationEligibility enforces verification, KYC, age, and policy violations', () => {
  const now = Date.parse('2026-12-11T12:00:00Z');
  const criteria = {
    requireVerifiedCreator: true,
    minAccountAgeDays: 7,
    requireKycVerified: true,
    requireGuidelinesCompliance: true,
    maxUnresolvedViolations: 0,
  };

  const pass = evaluateMonetizationEligibility({
    profile: { kycStatus: 'verified', accountStatus: 'active', createdAt: '2026-11-20T12:00:00Z' },
    channel: { isVerified: true, isSuspended: false, safetyScore: 98, policyViolationsCount: 0 },
    criteria,
    nowMs: now,
  });
  assert.equal(pass.eligible, true);
  assert.equal(pass.failedReasons.length, 0);

  const fail = evaluateMonetizationEligibility({
    profile: { kycStatus: 'pending', accountStatus: 'active', createdAt: '2026-12-09T12:00:00Z' },
    channel: { isVerified: false, isSuspended: false, safetyScore: 70, policyViolationsCount: 2 },
    criteria,
    nowMs: now,
  });
  assert.equal(fail.eligible, false);
  assert.equal(fail.failedReasons.length, 5);
});

test('computeCeoOverviewMetrics and computeFinancialControlMetrics aggregate records accurately', () => {
  const overview = computeCeoOverviewMetrics({
    profiles: [
      { uid: 'u1', username: 'v1', displayName: 'V1', email: 'v1@x.in', avatarUrl: '', role: 'viewer', kycStatus: 'verified', rewardPoints: 0, badges: [], dailyStreakDays: 1, createdAt: '2026-12-01T00:00:00Z' },
      { uid: 'c1', username: 'c1', displayName: 'C1', email: 'c1@x.in', avatarUrl: '', role: 'creator', accountStatus: 'active', kycStatus: 'verified', rewardPoints: 0, badges: [], dailyStreakDays: 1, createdAt: '2026-12-01T00:00:00Z' },
      { uid: 'c2', username: 'c2', displayName: 'C2', email: 'c2@x.in', avatarUrl: '', role: 'creator', accountStatus: 'suspended', kycStatus: 'pending', rewardPoints: 0, badges: [], dailyStreakDays: 1, createdAt: '2026-12-01T00:00:00Z' },
    ],
    channels: [
      { id: 'ch1', ownerId: 'c1', name: 'Ch1', username: 'c1', description: '', avatarUrl: '', bannerUrl: '', primaryCategory: 'Gaming', followersCount: 100, totalLiveSessions: 10, totalStreamingHours: 20, totalEarningsInr: 8500, isLive: true, isVerified: true, isNewCreator: false, monetizationStatus: 'approved', safetyScore: 98, engagementRate: 8, createdAt: '2026-12-01T00:00:00Z' },
      { id: 'ch2', ownerId: 'c2', name: 'Ch2', username: 'c2', description: '', avatarUrl: '', bannerUrl: '', primaryCategory: 'Music', followersCount: 50, totalLiveSessions: 4, totalStreamingHours: 6, totalEarningsInr: 0, isLive: false, isVerified: false, isNewCreator: true, monetizationStatus: 'pending', safetyScore: 95, engagementRate: 7, createdAt: '2026-12-05T00:00:00Z' },
    ],
    streams: [
      { id: 's1', channelId: 'ch1', creatorId: 'c1', creatorName: 'C1', creatorUsername: 'c1', creatorAvatar: '', title: 'Live', description: '', category: 'Gaming', status: 'live', viewerCount: 300, peakViewerCount: 350, quality: '1080p', thumbnailUrl: '', roomName: 'r1', pinnedAnnouncement: '', slowModeSeconds: 0, superchatGoalTitle: '', superchatGoalTargetInr: 1000, superchatGoalCurrentInr: 500, superchatGoalSupporters: 1, startedAt: '2026-12-11T00:00:00Z', participantMinutes: 100, estimatedBandwidthGb: 2 },
    ],
    superchats: [
      { id: 'sc1', streamId: 's1', streamTitle: 'Live', creatorId: 'c1', creatorName: 'C1', senderId: 'u1', senderName: 'V1', amountInr: 1000, creatorShareInr: 850, platformFeeInr: 150, message: 'Nice', razorpayOrderId: 'o1', razorpayPaymentId: 'p1', status: 'verified', createdAt: '2026-12-11T00:00:00Z' },
      { id: 'sc2', streamId: 's1', streamTitle: 'Live', creatorId: 'c1', creatorName: 'C1', senderId: 'u1', senderName: 'V1', amountInr: 500, creatorShareInr: 425, platformFeeInr: 75, message: 'Failed', razorpayOrderId: 'o2', razorpayPaymentId: 'p2', status: 'failed', createdAt: '2026-12-11T00:00:00Z' },
    ],
    withdrawals: [
      { id: 'w1', creatorId: 'c1', creatorName: 'C1', amountInr: 2000, method: 'upi', destinationMasked: 'c1@ybl', status: 'pending', createdAt: '2026-12-11T00:00:00Z' },
      { id: 'w2', creatorId: 'c1', creatorName: 'C1', amountInr: 5000, method: 'upi', destinationMasked: 'c1@ybl', status: 'paid', createdAt: '2026-12-10T00:00:00Z' },
    ],
  });

  assert.equal(overview.totalRegisteredUsers, 3);
  assert.equal(overview.totalActiveUsers, 2);
  assert.equal(overview.totalCreators, 2);
  assert.equal(overview.totalViewers, 1);
  assert.equal(overview.totalMonetizedAccounts, 1);
  assert.equal(overview.totalNonMonetizedAccounts, 1);
  assert.equal(overview.currentlyLiveCreators, 1);
  assert.equal(overview.currentlyLiveViewers, 300);
  assert.equal(overview.totalPlatformCommissionInr, 150);
  assert.equal(overview.pendingWithdrawalsInr, 2000);

  const financials = computeFinancialControlMetrics({
    superchats: [
      { id: 'sc1', streamId: 's1', streamTitle: 'Live', creatorId: 'c1', creatorName: 'C1', senderId: 'u1', senderName: 'V1', amountInr: 1000, creatorShareInr: 850, platformFeeInr: 150, message: 'Nice', razorpayOrderId: 'o1', razorpayPaymentId: 'p1', status: 'verified', createdAt: '2026-12-11T00:00:00Z' },
    ],
    transactions: [
      { id: 't1', userId: 'u1', type: 'superchat_debit', description: 'Failed attempt', amountInr: 250, status: 'failed', referenceId: 'o2', createdAt: '2026-12-11T00:00:00Z' },
      { id: 't2', userId: 'u1', type: 'refund', description: 'Refunded order', amountInr: 100, status: 'refunded', referenceId: 'o3', createdAt: '2026-12-11T00:00:00Z' },
    ],
    withdrawals: [
      { id: 'w1', creatorId: 'c1', creatorName: 'C1', amountInr: 2000, method: 'upi', destinationMasked: 'c1@ybl', status: 'pending', createdAt: '2026-12-11T00:00:00Z' },
      { id: 'w2', creatorId: 'c1', creatorName: 'C1', amountInr: 5000, method: 'upi', destinationMasked: 'c1@ybl', status: 'paid', createdAt: '2026-12-10T00:00:00Z' },
    ],
  });
  assert.equal(financials.totalSuperchatRevenueInr, 1000);
  assert.equal(financials.gatewayFeesInr, 20);
  assert.equal(financials.failedTransactionsInr, 250);
  assert.equal(financials.refundsInr, 100);
  assert.equal(financials.completedWithdrawalsInr, 5000);
});

test('filterAndSortCeoUsers and filterAnalyticsSeries filter accurately', () => {
  const rows = [
    { uid: 'u1', username: 'rohan', displayName: 'Rohan', email: 'r@x.in', createdAt: '2026-12-01', role: 'viewer' as const, accountStatus: 'active' as const, creatorVerified: false, kycStatus: 'verified' as const, monetizationStatus: 'not_applied' as const, followersCount: 0, streamingHours: 0, superchatsReceivedCount: 0, totalEarningsInr: 0 },
    { uid: 'c1', username: 'arjun', displayName: 'Arjun', email: 'a@x.in', createdAt: '2026-11-20', role: 'creator' as const, accountStatus: 'active' as const, creatorVerified: true, kycStatus: 'verified' as const, monetizationStatus: 'approved' as const, followersCount: 18400, streamingHours: 418, superchatsReceivedCount: 12, totalEarningsInr: 184500 },
    { uid: 'c2', username: 'ananya', displayName: 'Ananya', email: 'an@x.in', createdAt: '2026-12-09', role: 'creator' as const, accountStatus: 'suspended' as const, creatorVerified: false, kycStatus: 'pending' as const, monetizationStatus: 'suspended' as const, followersCount: 620, streamingHours: 19, superchatsReceivedCount: 1, totalEarningsInr: 8900 },
  ];

  assert.equal(filterAndSortCeoUsers(rows, 'monetized', '', 'earnings').length, 1);
  assert.equal(filterAndSortCeoUsers(rows, 'suspended', '', 'newest')[0]?.uid, 'c2');
  assert.equal(filterAndSortCeoUsers(rows, 'creators', 'arjun', 'followers')[0]?.uid, 'c1');

  const series = Array.from({ length: 15 }, (_, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    registrations: i + 1,
    activeUsers: 50,
    newCreators: 1,
    monetizedAccounts: 2,
    streamingHours: 10,
    superchatRevenueInr: 1000,
    platformCommissionInr: 150,
    activeViewersPeak: 500,
    creatorRetentionPct: 80,
  }));
  assert.equal(filterAnalyticsSeries(series, '7d').length, 7);
  assert.equal(filterAnalyticsSeries(series, 'today').length, 1);
  assert.equal(filterAnalyticsSeries(series, 'custom', '2026-12-05', '2026-12-08').length, 4);
});

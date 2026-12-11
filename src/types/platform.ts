export type UserRole = 'viewer' | 'creator' | 'admin' | 'ceo';

export type AccountStatus = 'active' | 'suspended';

export type MonetizationStatus = 'not_applied' | 'pending' | 'approved' | 'rejected' | 'suspended';

export type StreamQuality = '480p' | '720p' | '1080p';

export type StreamStatus = 'live' | 'ended';

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected' | 'paid';

export type PayoutMethod = 'upi' | 'bank_transfer';

export type KycStatus = 'unverified' | 'pending' | 'verified';

export type AdminPermission =
  | 'moderate_chat'
  | 'review_reports'
  | 'verify_creators'
  | 'process_withdrawals'
  | 'manage_categories';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  role: UserRole;
  accountStatus?: AccountStatus;
  emailVerified?: boolean;
  kycStatus: KycStatus;
  panLast4?: string;
  rewardPoints: number;
  badges: string[];
  dailyStreakDays: number;
  lastActiveAt?: string;
  createdAt: string;
}

export interface CreatorChannel {
  id: string;
  ownerId: string;
  name: string;
  username: string;
  description: string;
  avatarUrl: string;
  bannerUrl: string;
  primaryCategory: string;
  followersCount: number;
  totalLiveSessions: number;
  totalStreamingHours: number;
  totalEarningsInr: number;
  isLive: boolean;
  isVerified: boolean;
  isNewCreator: boolean;
  isSuspended?: boolean;
  monetizationStatus?: MonetizationStatus;
  policyViolationsCount?: number;
  safetyScore: number;
  engagementRate: number;
  createdAt: string;
}

export interface LiveStream {
  id: string;
  channelId: string;
  creatorId: string;
  creatorName: string;
  creatorUsername: string;
  creatorAvatar: string;
  title: string;
  description: string;
  category: string;
  status: StreamStatus;
  viewerCount: number;
  peakViewerCount: number;
  quality: StreamQuality;
  thumbnailUrl: string;
  roomName: string;
  pinnedAnnouncement: string;
  slowModeSeconds: number;
  superchatGoalTitle: string;
  superchatGoalTargetInr: number;
  superchatGoalCurrentInr: number;
  superchatGoalSupporters: number;
  startedAt: string;
  endedAt?: string;
  participantMinutes: number;
  estimatedBandwidthGb: number;
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  isFanClubMember?: boolean;
  fanBadge?: string;
  message: string;
  isSuperchat: boolean;
  superchatAmountInr?: number;
  isAnnouncement?: boolean;
  createdAt: string;
}

export interface SuperchatRecord {
  id: string;
  streamId: string;
  streamTitle: string;
  creatorId: string;
  creatorName: string;
  senderId: string;
  senderName: string;
  amountInr: number;
  creatorShareInr: number;
  platformFeeInr: number;
  message: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  createdAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: 'superchat_credit' | 'superchat_debit' | 'membership_credit' | 'withdrawal' | 'refund';
  description: string;
  amountInr: number;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
  referenceId: string;
  createdAt: string;
}

export interface CreatorWallet {
  creatorId: string;
  availableBalanceInr: number;
  pendingBalanceInr: number;
  totalEarnedInr: number;
  superchatEarningsInr: number;
  membershipEarningsInr: number;
  upiId: string;
  bankAccountMasked: string;
  ifscCode?: string;
  updatedAt: string;
}

export interface WithdrawalRequest {
  id: string;
  creatorId: string;
  creatorName: string;
  amountInr: number;
  method: PayoutMethod;
  destinationMasked: string;
  status: WithdrawalStatus;
  createdAt: string;
  processedAt?: string;
}

export interface FanClub {
  channelId: string;
  creatorId: string;
  clubName: string;
  description: string;
  monthlyPriceInr: number;
  badgeLabel: string;
  specialEmojis: string[];
  memberCount: number;
  leaderboard: Array<{
    uid: string;
    name: string;
    totalSupportInr: number;
    badge: string;
  }>;
}

export interface CreatorBattle {
  id: string;
  streamId: string;
  hostCreatorId: string;
  hostName: string;
  hostUsername: string;
  hostAvatar: string;
  challengerCreatorId: string;
  challengerName: string;
  challengerUsername: string;
  challengerAvatar: string;
  hostScoreInr: number;
  challengerScoreInr: number;
  hostReactions: number;
  challengerReactions: number;
  status: 'active' | 'completed';
  winnerId?: string;
  winnerName?: string;
  durationSeconds: number;
  endsAt: string;
  startedAt: string;
}

export interface CreatorCollaboration {
  id: string;
  streamId: string;
  streamTitle: string;
  hostId: string;
  hostName: string;
  guestId: string;
  guestName: string;
  permissions: {
    canPublishAudio: boolean;
    canPublishVideo: boolean;
    canShareScreen: boolean;
  };
  status: 'invited' | 'accepted' | 'declined' | 'ended';
  createdAt: string;
}

export interface SponsorshipOffer {
  id: string;
  brandName: string;
  brandCategory: string;
  title: string;
  description: string;
  budgetInr: number;
  category: string;
  deliverables: string;
  disclosureRequired: string;
  status: 'open' | 'active' | 'completed';
  applicantCount: number;
  createdAt: string;
}

export interface SponsorshipApplication {
  id: string;
  sponsorshipId: string;
  sponsorshipTitle: string;
  brandName: string;
  creatorId: string;
  creatorName: string;
  pitch: string;
  status: 'applied' | 'accepted' | 'rejected' | 'completed';
  createdAt: string;
}

export interface PlatformNotification {
  id: string;
  userId: string;
  type: 'live_started' | 'new_follower' | 'superchat' | 'collab_invite' | 'sponsorship' | 'withdrawal' | 'fan_club';
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'stream' | 'user' | 'message';
  targetId: string;
  targetLabel: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export interface StreamCategory {
  id: string;
  name: string;
  description: string;
  activeStreams: number;
  totalViewers: number;
}

export interface MonetizationEligibilityCriteria {
  requireVerifiedCreator: boolean;
  minAccountAgeDays: number;
  requireKycVerified: boolean;
  requireGuidelinesCompliance: boolean;
  maxUnresolvedViolations: number;
}

export interface FeatureFlags {
  superchatsEnabled: boolean;
  liveBattlesEnabled: boolean;
  fanClubsEnabled: boolean;
  sponsorshipsEnabled: boolean;
}

export interface PlatformSettings {
  platformName: string;
  tagline: string;
  logoVariant: 'signal_arrow' | 'minimal_pulse';
  creatorSharePct: number;
  platformFeePct: number;
  minWithdrawalInr: number;
  maxQuality: StreamQuality;
  maxConcurrentStreams: number;
  maxRegisteredCreatorsLimit: number;
  maintenanceMode: boolean;
  requireCreatorVerificationForLive: boolean;
  monetizationCriteria: MonetizationEligibilityCriteria;
  features: FeatureFlags;
  livekitConfigured: boolean;
  razorpayConfigured: boolean;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole?: UserRole;
  action: string;
  targetId: string;
  details: string;
  reason?: string;
  createdAt: string;
}

export interface InfrastructureMetrics {
  activeLiveRooms: number;
  totalParticipantMinutesToday: number;
  estimatedBandwidthGbToday: number;
  estimatedLivekitCostInrToday: number;
  permanentVideoStorageGb: number;
}

export interface MonetizationApplication {
  id: string;
  channelId: string;
  creatorId: string;
  creatorName: string;
  creatorUsername: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  reason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AdminAccount {
  uid: string;
  displayName: string;
  email: string;
  permissions: AdminPermission[];
  status: 'active' | 'revoked';
  appointedBy: string;
  lastActiveAt?: string;
  createdAt: string;
}

export interface CeoLoginActivity {
  id: string;
  uid: string;
  email: string;
  method: 'passphrase_mfa' | 'firebase_google_mfa' | 'mfa_challenge';
  status: 'success' | 'failed' | 'challenge_issued' | 'revoked';
  ipAddress: string;
  userAgent: string;
  createdAt: string;
}

export interface CeoSessionRecord {
  sessionId: string;
  uid: string;
  email: string;
  mfaVerified: boolean;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface DailyAnalyticsPoint {
  date: string; // YYYY-MM-DD
  registrations: number;
  activeUsers: number;
  newCreators: number;
  monetizedAccounts: number;
  streamingHours: number;
  superchatRevenueInr: number;
  platformCommissionInr: number;
  activeViewersPeak: number;
  creatorRetentionPct: number;
}

export interface CeoDashboardPayload {
  profiles: UserProfile[];
  channels: CreatorChannel[];
  streams: LiveStream[];
  wallets: CreatorWallet[];
  superchats: SuperchatRecord[];
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  monetizationApplications: MonetizationApplication[];
  admins: AdminAccount[];
  auditLogs: AuditLog[];
  loginHistory: CeoLoginActivity[];
  activeSessions: CeoSessionRecord[];
  dailyAnalytics: DailyAnalyticsPoint[];
  reports: ModerationReport[];
  infra: InfrastructureMetrics;
}

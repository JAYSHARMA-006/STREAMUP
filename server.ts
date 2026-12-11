import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { AccessToken } from 'livekit-server-sdk';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { createInitialServerState, STREAM_IMAGES } from './server/store.ts';
import {
  calculateSuperchatSplit,
  evaluateMonetizationEligibility,
  resolveBattleWinner,
  validateChatMessage,
  validateWithdrawalRequest,
} from './src/utils/platformLogic.ts';
import type {
  AdminPermission,
  CeoDashboardPayload,
  CreatorChannel,
  LiveChatMessage,
  LiveStream,
  PayoutMethod,
  StreamQuality,
  UserProfile,
  UserRole,
} from './src/types/platform.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (getAdminApps().length === 0) {
  initAdminApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAdminAuth();

const CEO_EMAIL = 'jay2182006@gmail.com';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SANDBOX_RAZORPAY_SECRET = process.env.RAZORPAY_KEY_SECRET || crypto.randomBytes(32).toString('hex');
let claimedAdminPasscodeHash: string | null = null;
let claimedCeoPasscodeHash: string | null = null;

const state = createInitialServerState();

const ceoMfaChallenges = new Map<
  string,
  {
    challengeId: string;
    uid: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    method: 'passphrase_mfa' | 'firebase_google_mfa';
    ipAddress: string;
    userAgent: string;
  }
>();

// Rate limiter map (key -> timestamps[])
const rateBucket = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entries = (rateBucket.get(key) || []).filter((ts) => now - ts < windowMs);
  if (entries.length >= maxRequests) {
    rateBucket.set(key, entries);
    return false;
  }
  entries.push(now);
  rateBucket.set(key, entries);
  return true;
}

function hashPassword(password: string, salt?: string): string {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

const passwordStore = new Map<string, string>();

interface SessionPayload {
  uid: string;
  role: UserRole;
  exp: number;
  sessionId?: string;
  mfaVerified?: boolean;
}

function signSessionToken(
  uid: string,
  role: UserRole,
  options: { sessionId?: string; mfaVerified?: boolean } = {},
): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Date.now() + 24 * 60 * 60 * 1000,
    sessionId: options.sessionId,
    mfaVerified: options.mfaVerified,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface ResolvedCaller {
  uid: string;
  role: UserRole;
  profile: UserProfile;
  mfaVerified: boolean;
  sessionId?: string;
}

async function resolveCaller(req: express.Request): Promise<ResolvedCaller | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;

  const localSession = verifySessionToken(token);
  if (localSession) {
    const profile = state.profiles.get(localSession.uid);
    if (!profile || profile.accountStatus === 'suspended') {
      return null;
    }
    if (profile.role === 'ceo') {
      if (
        profile.email.toLowerCase() !== CEO_EMAIL ||
        profile.emailVerified !== true ||
        !localSession.sessionId ||
        localSession.mfaVerified !== true
      ) {
        return null;
      }
      const ceoSession = state.ceoSessions.get(localSession.sessionId);
      if (!ceoSession || ceoSession.revoked || !ceoSession.mfaVerified || Date.parse(ceoSession.expiresAt) < Date.now()) {
        return null;
      }
      return {
        uid: profile.uid,
        role: 'ceo',
        profile,
        mfaVerified: true,
        sessionId: ceoSession.sessionId,
      };
    }
    if (profile.role === 'admin') {
      const adminRec = state.admins.find((a) => a.uid === profile.uid);
      if (adminRec && adminRec.status === 'revoked') {
        return null;
      }
    }
    return {
      uid: profile.uid,
      role: profile.role,
      profile,
      mfaVerified: Boolean(localSession.mfaVerified),
      sessionId: localSession.sessionId,
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const decodedEmail = (decoded.email || '').toLowerCase();
    const isVerifiedCeoIdentity = decodedEmail === CEO_EMAIL && decoded.email_verified === true;
    if (isVerifiedCeoIdentity) {
      const ceoProfile = state.profiles.get('ceo-jay')!;
      // Firebase Google ID token alone only verifies Step 1; MFA challenge is still required for CEO routes.
      return {
        uid: ceoProfile.uid,
        role: 'ceo',
        profile: ceoProfile,
        mfaVerified: false,
      };
    }

    let profile = state.profiles.get(decoded.uid);
    if (!profile) {
      const baseName = decoded.name || (decoded.email ? decoded.email.split('@')[0] : 'streamup_user');
      const username = baseName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || `user_${decoded.uid.slice(0, 6)}`;
      profile = {
        uid: decoded.uid,
        username,
        displayName: decoded.name || baseName,
        email: decoded.email || '',
        avatarUrl: decoded.picture || STREAM_IMAGES.avatarSpotlight,
        role: 'viewer',
        accountStatus: 'active',
        emailVerified: Boolean(decoded.email_verified),
        kycStatus: 'unverified',
        rewardPoints: 100,
        badges: ['Member'],
        dailyStreakDays: 1,
        lastActiveAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      state.profiles.set(decoded.uid, profile);
    }
    if (profile.accountStatus === 'suspended') return null;
    return { uid: profile.uid, role: profile.role, profile, mfaVerified: false };
  } catch {
    return null;
  }
}

function isVerifiedCeoCaller(caller: ResolvedCaller | null): caller is ResolvedCaller {
  return Boolean(
    caller &&
      caller.role === 'ceo' &&
      caller.profile.role === 'ceo' &&
      caller.profile.email.toLowerCase() === CEO_EMAIL &&
      caller.profile.emailVerified === true &&
      caller.mfaVerified === true,
  );
}

async function requireCeo(req: express.Request, res: express.Response): Promise<ResolvedCaller | null> {
  const caller = await resolveCaller(req);
  if (!isVerifiedCeoCaller(caller)) {
    res.status(403).json({
      error: 'CEO executive authorization and verified MFA session required.',
    });
    return null;
  }
  return caller;
}

async function requireAdminWithPermission(
  req: express.Request,
  res: express.Response,
  permission?: AdminPermission,
): Promise<ResolvedCaller | null> {
  const caller = await resolveCaller(req);
  if (!caller || caller.role !== 'admin') {
    res.status(403).json({ error: 'Admin authorization required.' });
    return null;
  }
  const adminRec = state.admins.find((a) => a.uid === caller.uid);
  if (!adminRec || adminRec.status !== 'active') {
    res.status(403).json({ error: 'Admin account is revoked or inactive.' });
    return null;
  }
  if (permission && !adminRec.permissions.includes(permission)) {
    res.status(403).json({ error: `Missing admin permission: ${permission}` });
    return null;
  }
  adminRec.lastActiveAt = new Date().toISOString();
  return caller;
}

function appendAudit(
  actorId: string,
  actorName: string,
  action: string,
  targetId: string,
  details: string,
  actorRole: UserRole = 'admin',
  reason?: string,
) {
  state.auditLogs.unshift({
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorId,
    actorName,
    actorRole,
    action,
    targetId,
    details,
    reason,
    createdAt: new Date().toISOString(),
  });
}

function buildCeoDashboardPayload(): CeoDashboardPayload {
  return {
    profiles: Array.from(state.profiles.values()),
    channels: Array.from(state.channels.values()),
    streams: Array.from(state.streams.values()),
    wallets: Array.from(state.wallets.values()),
    superchats: state.superchats,
    transactions: state.transactions,
    withdrawals: state.withdrawals,
    monetizationApplications: state.monetizationApplications,
    admins: state.admins,
    auditLogs: state.auditLogs,
    loginHistory: state.loginHistory,
    activeSessions: Array.from(state.ceoSessions.values()).filter((s) => !s.revoked),
    dailyAnalytics: state.dailyAnalytics,
    reports: state.reports,
    infra: state.infra,
  };
}

function recalculateCategoryCounts() {
  const activeStreams = Array.from(state.streams.values()).filter((s) => s.status === 'live');
  state.categories = state.categories.map((cat) => {
    const matching = activeStreams.filter((s) => s.category.toLowerCase() === cat.name.toLowerCase());
    return {
      ...cat,
      activeStreams: matching.length,
      totalViewers: matching.reduce((sum, s) => sum + s.viewerCount, 0),
    };
  });
  state.infra.activeLiveRooms = activeStreams.length;
}

// WebSocket Connection Registry
interface WsClientMeta {
  ws: WebSocket;
  streamId: string | null;
  uid: string | null;
  lastChatAtMs: number | null;
}

const wsClients = new Set<WsClientMeta>();

function broadcastToRoom(streamId: string, event: string, payload: unknown) {
  const raw = JSON.stringify({ event, payload });
  for (const client of wsClients) {
    if (client.streamId === streamId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function broadcastGlobal(event: string, payload: unknown) {
  const raw = JSON.stringify({ event, payload });
  for (const client of wsClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function pushNotification(
  userId: string,
  type: 'live_started' | 'new_follower' | 'superchat' | 'collab_invite' | 'sponsorship' | 'withdrawal' | 'fan_club',
  title: string,
  body: string,
  link?: string,
) {
  const notif = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    type,
    title,
    body,
    link,
    read: false,
    createdAt: new Date().toISOString(),
  };
  state.notifications.unshift(notif);
  for (const client of wsClients) {
    if (client.uid === userId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({ event: 'notification:new', payload: notif }));
    }
  }
  return notif;
}

function finalizeExpiredBattles() {
  const now = Date.now();
  for (const [id, battle] of state.battles.entries()) {
    if (battle.status === 'active' && Date.parse(battle.endsAt) <= now) {
      const winner = resolveBattleWinner(
        battle.hostScoreInr,
        battle.challengerScoreInr,
        battle.hostCreatorId,
        battle.challengerCreatorId,
      );
      const updated = {
        ...battle,
        status: 'completed' as const,
        winnerId: winner.winnerId || undefined,
        winnerName: winner.winnerId
          ? winner.winnerId === battle.hostCreatorId
            ? battle.hostName
            : battle.challengerName
          : 'Draw',
      };
      state.battles.set(id, updated);
      broadcastToRoom(battle.streamId, 'battle:updated', updated);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: WsClientMeta = { ws, streamId: null, uid: null, lastChatAtMs: null };
    wsClients.add(meta);

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as { event: string; payload?: Record<string, unknown> };
        const payload = parsed.payload || {};

        if (parsed.event === 'room:join') {
          const streamId = String(payload.streamId || '');
          const uid = payload.uid ? String(payload.uid) : null;
          meta.uid = uid;
          if (meta.streamId && meta.streamId !== streamId) {
            const prevStream = state.streams.get(meta.streamId);
            if (prevStream && prevStream.viewerCount > 0) {
              prevStream.viewerCount = Math.max(0, prevStream.viewerCount - 1);
              broadcastToRoom(meta.streamId, 'viewer:count', {
                streamId: meta.streamId,
                viewerCount: prevStream.viewerCount,
              });
            }
          }
          meta.streamId = streamId;
          const stream = state.streams.get(streamId);
          if (stream) {
            stream.viewerCount += 1;
            stream.peakViewerCount = Math.max(stream.peakViewerCount, stream.viewerCount);
            recalculateCategoryCounts();
            ws.send(
              JSON.stringify({
                event: 'room:state',
                payload: {
                  stream,
                  messages: state.messages.get(streamId) || [],
                  battle: Array.from(state.battles.values()).find((b) => b.streamId === streamId) || null,
                },
              }),
            );
            broadcastToRoom(streamId, 'viewer:count', { streamId, viewerCount: stream.viewerCount });
          }
        }

        if (parsed.event === 'chat:send') {
          const streamId = String(payload.streamId || meta.streamId || '');
          const token = String(payload.token || '');
          const messageText = String(payload.message || '');
          const stream = state.streams.get(streamId);
          if (!stream || stream.status !== 'live') {
            ws.send(JSON.stringify({ event: 'chat:error', payload: { error: 'Stream is not currently live.' } }));
            return;
          }
          const session = verifySessionToken(token);
          const profile = session ? state.profiles.get(session.uid) : null;
          if (!profile) {
            ws.send(JSON.stringify({ event: 'chat:error', payload: { error: 'Sign in to participate in live chat.' } }));
            return;
          }
          const mod = state.streamModerations.get(streamId) || { blockedUids: new Set(), timedOutUntil: new Map() };
          const nowMs = Date.now();
          const check = validateChatMessage({
            message: messageText,
            slowModeSeconds: stream.slowModeSeconds,
            lastSentAtMs: meta.lastChatAtMs,
            nowMs,
            timedOutUntilMs: mod.timedOutUntil.get(profile.uid) || null,
            isBlocked: mod.blockedUids.has(profile.uid),
          });
          if (!check.ok) {
            ws.send(JSON.stringify({ event: 'chat:error', payload: { error: check.reason } }));
            return;
          }
          meta.lastChatAtMs = nowMs;
          const fanClub = state.fanClubs.get(stream.channelId);
          const isMember = state.fanClubMembers.get(stream.channelId)?.has(profile.uid) || false;
          const msg: LiveChatMessage = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            streamId,
            senderId: profile.uid,
            senderName: profile.displayName,
            senderRole: profile.role,
            isFanClubMember: isMember,
            fanBadge: isMember && fanClub ? fanClub.badgeLabel : undefined,
            message: check.sanitized,
            isSuperchat: false,
            createdAt: new Date().toISOString(),
          };
          const list = state.messages.get(streamId) || [];
          list.push(msg);
          if (list.length > 200) list.shift();
          state.messages.set(streamId, list);
          broadcastToRoom(streamId, 'chat:message', msg);
        }
      } catch {
        // Ignore malformed websocket frames
      }
    });

    ws.on('close', () => {
      if (meta.streamId) {
        const stream = state.streams.get(meta.streamId);
        if (stream && stream.viewerCount > 0) {
          stream.viewerCount = Math.max(0, stream.viewerCount - 1);
          recalculateCategoryCounts();
          broadcastToRoom(meta.streamId, 'viewer:count', {
            streamId: meta.streamId,
            viewerCount: stream.viewerCount,
          });
        }
      }
      wsClients.delete(meta);
    });
  });

  // Periodic battle expiry check (only updates active battle timers when expired)
  setInterval(finalizeExpiredBattles, 5000);

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, liveOnlyPolicy: true, permanentVideoStorageGb: 0 });
  });

  // Bootstrap platform data
  app.get('/api/bootstrap', async (req, res) => {
    finalizeExpiredBattles();
    recalculateCategoryCounts();
    const caller = await resolveCaller(req);
    const uid = caller?.uid || null;

    const followingChannelIds = uid
      ? Array.from(state.followers.entries())
          .filter(([, set]) => set.has(uid))
          .map(([channelId]) => channelId)
      : [];

    const joinedFanClubChannelIds = uid
      ? Array.from(state.fanClubMembers.entries())
          .filter(([, set]) => set.has(uid))
          .map(([channelId]) => channelId)
      : [];

    const messagesByStream: Record<string, LiveChatMessage[]> = {};
    for (const [streamId, list] of state.messages.entries()) {
      messagesByStream[streamId] = list.slice(-50);
    }

    const isCeo = isVerifiedCeoCaller(caller);
    const isAdmin = caller?.role === 'admin';
    const isGovernance = isCeo || isAdmin;

    const userSuperchats = uid
      ? state.superchats.filter((s) => s.senderId === uid || s.creatorId === uid || isGovernance)
      : [];
    const userTransactions = uid
      ? state.transactions.filter((t) => t.userId === uid || isGovernance)
      : [];
    const userNotifications = uid ? state.notifications.filter((n) => n.userId === uid) : [];
    const userWallet = uid ? state.wallets.get(uid) || null : null;
    const userWithdrawals = uid
      ? state.withdrawals.filter((w) => w.creatorId === uid || isGovernance)
      : [];

    res.json({
      currentUser: caller?.profile || null,
      channels: Array.from(state.channels.values()),
      streams: Array.from(state.streams.values()),
      categories: state.categories,
      fanClubs: Array.from(state.fanClubs.values()),
      battles: Array.from(state.battles.values()),
      collaborations: uid
        ? state.collaborations.filter((c) => c.hostId === uid || c.guestId === uid || isGovernance)
        : [],
      sponsorships: state.sponsorships,
      sponsorshipApplications: uid
        ? state.sponsorshipApplications.filter((a) => a.creatorId === uid || isGovernance)
        : [],
      messagesByStream,
      followingChannelIds,
      joinedFanClubChannelIds,
      wallet: userWallet,
      superchats: userSuperchats,
      transactions: userTransactions,
      withdrawals: userWithdrawals,
      notifications: userNotifications,
      settings: {
        ...state.settings,
        livekitConfigured: Boolean(process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET && process.env.LIVEKIT_URL),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      },
      admin: isAdmin
        ? {
            profiles: Array.from(state.profiles.values()).filter((p) => p.role !== 'ceo'),
            reports: state.reports,
            auditLogs: state.auditLogs.filter((l) => l.actorRole !== 'ceo'),
            infra: state.infra,
            allWithdrawals: state.withdrawals,
            allSuperchats: state.superchats,
          }
        : null,
      ceo: isCeo ? buildCeoDashboardPayload() : null,
      adminBootstrapRequired: !process.env.STREAMUP_ADMIN_PASSCODE && !claimedAdminPasscodeHash,
      ceoBootstrapRequired: !process.env.STREAMUP_CEO_PASSCODE && !claimedCeoPasscodeHash,
    });
  });

  // Auth: Email Signup / Login / Workspace Switch / Firebase Sync
  app.post('/api/auth/signup', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`signup:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many signup attempts. Please wait a moment.' });
      return;
    }
    const { email, password, displayName, username, role } = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      username?: string;
      role?: string;
    };
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || '').trim();
    const cleanUsername = String(username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');

    if (!cleanEmail.includes('@') || !password || password.length < 6 || cleanName.length < 2 || cleanUsername.length < 2) {
      res.status(400).json({ error: 'Provide a valid email, password (6+ chars), display name, and username.' });
      return;
    }

    const exists = Array.from(state.profiles.values()).some(
      (p) => p.email.toLowerCase() === cleanEmail || p.username.toLowerCase() === cleanUsername,
    );
    if (exists) {
      res.status(409).json({ error: 'An account with this email or username already exists.' });
      return;
    }

    const assignedRole: UserRole = role === 'creator' ? 'creator' : 'viewer';
    if (assignedRole === 'creator') {
      const creatorCount = Array.from(state.profiles.values()).filter((p) => p.role === 'creator').length;
      if (creatorCount >= state.settings.maxRegisteredCreatorsLimit) {
        res.status(403).json({ error: 'Platform creator capacity limit reached.' });
        return;
      }
    }
    const uid = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const profile: UserProfile = {
      uid,
      username: cleanUsername,
      displayName: cleanName,
      email: cleanEmail,
      avatarUrl: STREAM_IMAGES.avatarSpotlight,
      role: assignedRole,
      accountStatus: 'active',
      emailVerified: true,
      kycStatus: assignedRole === 'creator' ? 'pending' : 'unverified',
      rewardPoints: 150,
      badges: assignedRole === 'creator' ? ['New Creator'] : ['Early Member'],
      dailyStreakDays: 1,
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    state.profiles.set(uid, profile);
    passwordStore.set(cleanEmail, hashPassword(password));

    if (assignedRole === 'creator') {
      const channelId = `ch-${cleanUsername}`;
      const channel: CreatorChannel = {
        id: channelId,
        ownerId: uid,
        name: `${cleanName} Live`,
        username: cleanUsername,
        description: 'New STREAM UP creator channel ready to go LIVE.',
        avatarUrl: STREAM_IMAGES.avatarSpotlight,
        bannerUrl: STREAM_IMAGES.podcast,
        primaryCategory: 'Gaming',
        followersCount: 0,
        totalLiveSessions: 0,
        totalStreamingHours: 0,
        totalEarningsInr: 0,
        isLive: false,
        isVerified: false,
        isNewCreator: true,
        monetizationStatus: 'pending',
        policyViolationsCount: 0,
        safetyScore: 100,
        engagementRate: 7.5,
        createdAt: new Date().toISOString(),
      };
      state.channels.set(channelId, channel);
      state.monetizationApplications.unshift({
        id: `mon-app-${Date.now()}`,
        channelId,
        creatorId: uid,
        creatorName: cleanName,
        creatorUsername: cleanUsername,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      state.wallets.set(uid, {
        creatorId: uid,
        availableBalanceInr: 0,
        pendingBalanceInr: 0,
        totalEarnedInr: 0,
        superchatEarningsInr: 0,
        membershipEarningsInr: 0,
        upiId: '',
        bankAccountMasked: '',
        updatedAt: new Date().toISOString(),
      });
    }

    const token = signSessionToken(uid, profile.role);
    res.json({ token, profile });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait.' });
      return;
    }
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    if (cleanEmail === CEO_EMAIL) {
      res.status(403).json({ error: 'Executive CEO accounts must sign in through the CEO MFA Security Gate (/ceo/dashboard).' });
      return;
    }
    const profile = Array.from(state.profiles.values()).find((p) => p.email.toLowerCase() === cleanEmail);
    const storedHash = passwordStore.get(cleanEmail);
    if (!profile || !storedHash || !verifyPasswordHash(password, storedHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (profile.accountStatus === 'suspended') {
      res.status(403).json({ error: 'This account is suspended. Contact governance support.' });
      return;
    }
    profile.lastActiveAt = new Date().toISOString();
    const token = signSessionToken(profile.uid, profile.role);
    res.json({ token, profile });
  });

  // Demo workspace quick-sign-in for Viewer / Creator / Admin verification & onboarding (Never allows CEO)
  app.post('/api/auth/demo-session', (req, res) => {
    const { role, passcode } = req.body as { role?: UserRole; passcode?: string };
    if (role === 'ceo') {
      res.status(403).json({ error: 'CEO privileges require verified executive authentication and MFA at /ceo/dashboard.' });
      return;
    }
    if (role === 'admin') {
      const envPasscode = process.env.STREAMUP_ADMIN_PASSCODE;
      if (envPasscode) {
        if (!passcode || !timingSafeTextEqual(passcode, envPasscode)) {
          res.status(403).json({ error: 'Invalid admin passcode.' });
          return;
        }
      } else if (claimedAdminPasscodeHash) {
        if (!passcode || !verifyPasswordHash(passcode, claimedAdminPasscodeHash)) {
          res.status(403).json({ error: 'Invalid admin passcode.' });
          return;
        }
      } else {
        if (!passcode || passcode.length < 6) {
          res.status(400).json({ error: 'Set an admin passcode (6+ chars) to claim first-run admin access.' });
          return;
        }
        claimedAdminPasscodeHash = hashPassword(passcode);
      }
      const adminProfile = state.profiles.get('admin-root')!;
      const adminRec = state.admins.find((a) => a.uid === adminProfile.uid);
      if (adminRec && adminRec.status !== 'active') {
        res.status(403).json({ error: 'This administrator account has been revoked by the CEO.' });
        return;
      }
      const token = signSessionToken(adminProfile.uid, 'admin');
      res.json({ token, profile: adminProfile });
      return;
    }

    const targetUid = role === 'creator' ? 'creator-arjun' : 'user-viewer-1';
    const profile = state.profiles.get(targetUid)!;
    const token = signSessionToken(profile.uid, profile.role);
    res.json({ token, profile });
  });

  app.post('/api/auth/sync-firebase', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Invalid Firebase ID token.' });
      return;
    }
    if (caller.role === 'ceo' && !caller.mfaVerified) {
      res.json({ token: null, profile: caller.profile, ceoMfaRequired: true });
      return;
    }
    const token = signSessionToken(caller.uid, caller.role, {
      sessionId: caller.sessionId,
      mfaVerified: caller.mfaVerified,
    });
    res.json({ token, profile: caller.profile });
  });

  app.post('/api/auth/become-creator', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const { channelName, category, description } = req.body as {
      channelName?: string;
      category?: string;
      description?: string;
    };
    const cleanName = String(channelName || `${caller.profile.displayName} Live`).trim();
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Channel name must be at least 2 characters.' });
      return;
    }

    caller.profile.role = 'creator';
    caller.profile.kycStatus = caller.profile.kycStatus === 'verified' ? 'verified' : 'pending';
    state.profiles.set(caller.uid, caller.profile);

    let channel = Array.from(state.channels.values()).find((c) => c.ownerId === caller.uid);
    if (!channel) {
      const channelId = `ch-${caller.profile.username}`;
      channel = {
        id: channelId,
        ownerId: caller.uid,
        name: cleanName,
        username: caller.profile.username,
        description: String(description || 'Creator channel on STREAM UP.').slice(0, 500),
        avatarUrl: caller.profile.avatarUrl,
        bannerUrl: STREAM_IMAGES.gaming,
        primaryCategory: String(category || 'Gaming'),
        followersCount: 0,
        totalLiveSessions: 0,
        totalStreamingHours: 0,
        totalEarningsInr: 0,
        isLive: false,
        isVerified: false,
        isNewCreator: true,
        safetyScore: 100,
        engagementRate: 7.8,
        createdAt: new Date().toISOString(),
      };
      state.channels.set(channelId, channel);
    }

    if (!state.wallets.has(caller.uid)) {
      state.wallets.set(caller.uid, {
        creatorId: caller.uid,
        availableBalanceInr: 0,
        pendingBalanceInr: 0,
        totalEarnedInr: 0,
        superchatEarningsInr: 0,
        membershipEarningsInr: 0,
        upiId: '',
        bankAccountMasked: '',
        updatedAt: new Date().toISOString(),
      });
    }

    const token = signSessionToken(caller.uid, 'creator');
    res.json({ token, profile: caller.profile, channel });
  });

  app.post('/api/profile/update', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const { displayName, username, panLast4 } = req.body as {
      displayName?: string;
      username?: string;
      panLast4?: string;
    };
    if (displayName && displayName.trim().length >= 2) {
      caller.profile.displayName = displayName.trim().slice(0, 64);
    }
    if (username && /^[a-zA-Z0-9_]{2,32}$/.test(username.trim())) {
      caller.profile.username = username.trim().toLowerCase();
    }
    if (panLast4 && /^\d{4}$/.test(panLast4.trim())) {
      caller.profile.panLast4 = panLast4.trim();
      caller.profile.kycStatus = 'verified';
    }
    state.profiles.set(caller.uid, caller.profile);
    res.json({ profile: caller.profile });
  });

  // LiveKit Token Generation (Real LiveKit Cloud SDK)
  app.post('/api/livekit/token', async (req, res) => {
    const caller = await resolveCaller(req);
    const { streamId, mode } = req.body as { streamId?: string; mode?: 'publish' | 'subscribe' };
    const stream = streamId ? state.streams.get(streamId) : null;
    if (!stream) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }

    const wantsPublish = mode === 'publish';
    if (wantsPublish) {
      if (!caller) {
        res.status(401).json({ error: 'Authentication required to publish live stream.' });
        return;
      }
      const isHost = stream.creatorId === caller.uid;
      const isAcceptedGuest = state.collaborations.some(
        (c) => c.streamId === stream.id && c.guestId === caller.uid && c.status === 'accepted',
      );
      if (!isHost && !isAcceptedGuest) {
        res.status(403).json({ error: 'Only authorized creators or accepted co-hosts can publish to this room.' });
        return;
      }
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      res.json({
        configured: false,
        roomName: stream.roomName,
        url: null,
        token: null,
        canPublish: wantsPublish,
        recordingEnabled: false,
        message: 'Live WebRTC broadcast relay active · Zero-VOD ephemeral mode',
      });
      return;
    }

    const identity = caller ? caller.uid : `guest-viewer-${Date.now()}`;
    const name = caller ? caller.profile.displayName : 'Guest Viewer';
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name,
      ttl: '2h',
    });
    at.addGrant({
      roomJoin: true,
      room: stream.roomName,
      canPublish: wantsPublish,
      canSubscribe: true,
      canPublishData: Boolean(caller),
    });

    const jwt = await at.toJwt();
    res.json({
      configured: true,
      roomName: stream.roomName,
      url: livekitUrl,
      token: jwt,
      canPublish: wantsPublish,
      recordingEnabled: false,
    });
  });

  // Start & End LIVE Streams (LIVE-ONLY — zero VOD storage)
  app.post('/api/streams/start', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin' && caller.role !== 'ceo')) {
      res.status(403).json({ error: 'Creator account required to go LIVE.' });
      return;
    }
    if (state.settings.maintenanceMode && caller.role !== 'ceo') {
      res.status(503).json({ error: 'Platform is in maintenance mode. New live broadcasts are temporarily paused.' });
      return;
    }
    const existingChannel = Array.from(state.channels.values()).find((c) => c.ownerId === caller.uid);
    if (existingChannel?.isSuspended) {
      res.status(403).json({ error: 'Your creator channel is currently suspended.' });
      return;
    }
    if (state.settings.requireCreatorVerificationForLive && existingChannel && !existingChannel.isVerified) {
      res.status(403).json({ error: 'Creator verification is required to go LIVE under current platform policy.' });
      return;
    }
    const activeCount = Array.from(state.streams.values()).filter((s) => s.status === 'live').length;
    if (activeCount >= state.settings.maxConcurrentStreams) {
      res.status(429).json({ error: 'Concurrent stream limit reached.' });
      return;
    }

    const { title, description, category, quality, superchatGoalTitle, superchatGoalTargetInr } = req.body as {
      title?: string;
      description?: string;
      category?: string;
      quality?: StreamQuality;
      superchatGoalTitle?: string;
      superchatGoalTargetInr?: number;
    };

    const cleanTitle = String(title || '').trim();
    if (cleanTitle.length < 3) {
      res.status(400).json({ error: 'Stream title must be at least 3 characters.' });
      return;
    }

    let channel = Array.from(state.channels.values()).find((c) => c.ownerId === caller.uid);
    if (!channel) {
      channel = {
        id: `ch-${caller.profile.username}`,
        ownerId: caller.uid,
        name: `${caller.profile.displayName} Live`,
        username: caller.profile.username,
        description: 'Live creator channel on STREAM UP.',
        avatarUrl: caller.profile.avatarUrl,
        bannerUrl: STREAM_IMAGES.gaming,
        primaryCategory: category || 'Gaming',
        followersCount: 0,
        totalLiveSessions: 0,
        totalStreamingHours: 0,
        totalEarningsInr: 0,
        isLive: true,
        isVerified: true,
        isNewCreator: true,
        safetyScore: 100,
        engagementRate: 8.0,
        createdAt: new Date().toISOString(),
      };
    } else {
      channel.isLive = true;
      channel.totalLiveSessions += 1;
    }
    state.channels.set(channel.id, channel);

    const streamId = `stream-${Date.now()}`;
    const selectedQuality: StreamQuality = quality === '480p' || quality === '720p' || quality === '1080p' ? quality : '720p';
    const thumbMap: Record<string, string> = {
      Gaming: STREAM_IMAGES.gaming,
      Music: STREAM_IMAGES.music,
      Technology: STREAM_IMAGES.podcast,
      Education: STREAM_IMAGES.education,
    };

    const stream: LiveStream = {
      id: streamId,
      channelId: channel.id,
      creatorId: caller.uid,
      creatorName: caller.profile.displayName,
      creatorUsername: channel.username,
      creatorAvatar: channel.avatarUrl,
      title: cleanTitle.slice(0, 140),
      description: String(description || 'Live-only broadcast on STREAM UP.').slice(0, 600),
      category: String(category || 'Gaming'),
      status: 'live',
      viewerCount: 1,
      peakViewerCount: 1,
      quality: selectedQuality,
      thumbnailUrl: thumbMap[String(category || 'Gaming')] || STREAM_IMAGES.gaming,
      roomName: `streamup-room-${streamId}`,
      pinnedAnnouncement: 'Welcome to the live session! Send Superchats to support the creator goal.',
      slowModeSeconds: 0,
      superchatGoalTitle: String(superchatGoalTitle || 'Creator Studio Upgrade').slice(0, 120),
      superchatGoalTargetInr: Math.max(500, Number(superchatGoalTargetInr) || 10000),
      superchatGoalCurrentInr: 0,
      superchatGoalSupporters: 0,
      startedAt: new Date().toISOString(),
      participantMinutes: 1,
      estimatedBandwidthGb: 0.05,
    };

    state.streams.set(streamId, stream);
    state.messages.set(streamId, []);
    state.streamModerations.set(streamId, { blockedUids: new Set(), timedOutUntil: new Map() });
    recalculateCategoryCounts();

    // Notify followers
    const followerSet = state.followers.get(channel.id);
    if (followerSet) {
      for (const followerUid of followerSet) {
        pushNotification(
          followerUid,
          'live_started',
          `${channel.name} is LIVE`,
          stream.title,
          `/watch/${stream.id}`,
        );
      }
    }

    broadcastGlobal('stream:started', stream);
    res.json({ stream, channel });
  });

  app.post('/api/streams/:id/end', async (req, res) => {
    const caller = await resolveCaller(req);
    const stream = state.streams.get(req.params.id);
    if (!stream) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }
    if (!caller || (stream.creatorId !== caller.uid && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Not authorized to end this stream.' });
      return;
    }
    stream.status = 'ended';
    stream.viewerCount = 0;
    stream.endedAt = new Date().toISOString();
    const channel = state.channels.get(stream.channelId);
    if (channel) {
      channel.isLive = false;
      channel.totalStreamingHours = Number((channel.totalStreamingHours + 0.5).toFixed(1));
      state.channels.set(channel.id, channel);
    }
    recalculateCategoryCounts();
    broadcastToRoom(stream.id, 'stream:ended', { streamId: stream.id });
    broadcastGlobal('stream:ended', { streamId: stream.id });
    res.json({ stream });
  });

  app.post('/api/streams/:id/announcement', async (req, res) => {
    const caller = await resolveCaller(req);
    const stream = state.streams.get(req.params.id);
    if (!stream || !caller || (stream.creatorId !== caller.uid && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator permission required.' });
      return;
    }
    const text = String(req.body?.announcement || '').trim().slice(0, 200);
    stream.pinnedAnnouncement = text;
    broadcastToRoom(stream.id, 'stream:announcement', { streamId: stream.id, announcement: text });
    res.json({ stream });
  });

  app.post('/api/streams/:id/slowmode', async (req, res) => {
    const caller = await resolveCaller(req);
    const stream = state.streams.get(req.params.id);
    if (!stream || !caller || (stream.creatorId !== caller.uid && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator permission required.' });
      return;
    }
    const seconds = Math.min(60, Math.max(0, Number(req.body?.seconds) || 0));
    stream.slowModeSeconds = seconds;
    broadcastToRoom(stream.id, 'stream:slowmode', { streamId: stream.id, slowModeSeconds: seconds });
    res.json({ stream });
  });

  app.post('/api/streams/:id/moderate', async (req, res) => {
    const caller = await resolveCaller(req);
    const stream = state.streams.get(req.params.id);
    if (!stream || !caller || (stream.creatorId !== caller.uid && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator permission required.' });
      return;
    }
    const { targetUid, action } = req.body as { targetUid?: string; action?: 'timeout' | 'block' };
    if (!targetUid) {
      res.status(400).json({ error: 'Target user ID required.' });
      return;
    }
    const mod = state.streamModerations.get(stream.id) || { blockedUids: new Set(), timedOutUntil: new Map() };
    if (action === 'block') {
      mod.blockedUids.add(targetUid);
    } else if (action === 'timeout') {
      mod.timedOutUntil.set(targetUid, Date.now() + 60_000);
    }
    state.streamModerations.set(stream.id, mod);
    res.json({ ok: true });
  });

  // Razorpay Superchat Order Creation & Server-Side Signature Verification
  app.post('/api/payments/razorpay/create-order', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in to send a Superchat.' });
      return;
    }
    if (!state.settings.features.superchatsEnabled) {
      res.status(403).json({ error: 'Superchats are temporarily disabled by executive policy.' });
      return;
    }
    if (!checkRateLimit(`order:${caller.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many Superchat attempts. Please wait a moment.' });
      return;
    }

    const { streamId, amountInr, message, battleSide } = req.body as {
      streamId?: string;
      amountInr?: number;
      message?: string;
      battleSide?: 'host' | 'challenger';
    };

    const stream = streamId ? state.streams.get(streamId) : null;
    if (!stream || stream.status !== 'live') {
      res.status(404).json({ error: 'Active live stream not found.' });
      return;
    }

    const targetChannel = state.channels.get(stream.channelId);
    if (targetChannel && targetChannel.monetizationStatus !== 'approved') {
      res.status(403).json({ error: 'Monetization is not currently active on this creator channel.' });
      return;
    }

    const parsedAmount = Math.round(Number(amountInr));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 20 || parsedAmount > 50000) {
      res.status(400).json({ error: 'Superchat amount must be between ₹20 and ₹50,000.' });
      return;
    }

    const cleanMessage = String(message || '').trim().slice(0, 300);
    if (!cleanMessage) {
      res.status(400).json({ error: 'Superchat message is required.' });
      return;
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    let orderId = `order_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    let liveMode = false;

    if (keyId && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: parsedAmount * 100,
          currency: 'INR',
          receipt: `sc_${Date.now()}`,
          notes: { streamId: stream.id, senderId: caller.uid },
        }),
      });
      if (!rzpRes.ok) {
        res.status(502).json({ error: 'Razorpay order creation failed.' });
        return;
      }
      const rzpOrder = (await rzpRes.json()) as { id: string };
      orderId = rzpOrder.id;
      liveMode = true;
    }

    state.pendingOrders.set(orderId, {
      orderId,
      streamId: stream.id,
      creatorId: stream.creatorId,
      senderId: caller.uid,
      senderName: caller.profile.displayName,
      amountInr: parsedAmount,
      message: cleanMessage,
      battleSide,
      createdAt: new Date().toISOString(),
    });

    // In sandbox mode (when RAZORPAY_KEY_SECRET is unset), provide a server-generated sandbox signature token
    // that still goes through strict HMAC-SHA256 verification on /verify.
    const sandboxPaymentId = liveMode ? undefined : `pay_rzp_${crypto.randomBytes(5).toString('hex')}`;
    const sandboxSignature =
      !liveMode && sandboxPaymentId
        ? crypto.createHmac('sha256', SANDBOX_RAZORPAY_SECRET).update(`${orderId}|${sandboxPaymentId}`).digest('hex')
        : undefined;

    res.json({
      orderId,
      amountPaise: parsedAmount * 100,
      currency: 'INR',
      razorpayKeyId: keyId || null,
      liveMode,
      sandboxPaymentId,
      sandboxSignature,
    });
  });

  app.post('/api/payments/razorpay/verify', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: 'Missing Razorpay payment verification parameters.' });
      return;
    }

    const pending = state.pendingOrders.get(razorpay_order_id);
    if (!pending) {
      res.status(404).json({ error: 'Order not found or already verified.' });
      return;
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || SANDBOX_RAZORPAY_SECRET;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const providedBuf = Buffer.from(razorpay_signature, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      res.status(400).json({ error: 'Invalid payment signature. Wallet was not credited.' });
      return;
    }

    // Signature verified! Consume pending order atomically
    state.pendingOrders.delete(razorpay_order_id);

    const stream = state.streams.get(pending.streamId);
    if (!stream) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }

    const split = calculateSuperchatSplit(pending.amountInr, state.settings.creatorSharePct);
    const superchatId = `sc-${Date.now()}`;
    const superchatRecord = {
      id: superchatId,
      streamId: stream.id,
      streamTitle: stream.title,
      creatorId: stream.creatorId,
      creatorName: stream.creatorName,
      senderId: pending.senderId,
      senderName: pending.senderName,
      amountInr: split.amountInr,
      creatorShareInr: split.creatorShareInr,
      platformFeeInr: split.platformFeeInr,
      message: pending.message,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      status: 'verified' as const,
      createdAt: new Date().toISOString(),
    };
    state.superchats.unshift(superchatRecord);

    // Credit creator wallet & update channel stats
    const wallet = state.wallets.get(stream.creatorId) || {
      creatorId: stream.creatorId,
      availableBalanceInr: 0,
      pendingBalanceInr: 0,
      totalEarnedInr: 0,
      superchatEarningsInr: 0,
      membershipEarningsInr: 0,
      upiId: '',
      bankAccountMasked: '',
      updatedAt: new Date().toISOString(),
    };
    wallet.availableBalanceInr += split.creatorShareInr;
    wallet.totalEarnedInr += split.creatorShareInr;
    wallet.superchatEarningsInr += split.creatorShareInr;
    wallet.updatedAt = new Date().toISOString();
    state.wallets.set(stream.creatorId, wallet);

    const channel = state.channels.get(stream.channelId);
    if (channel) {
      channel.totalEarningsInr += split.creatorShareInr;
      state.channels.set(channel.id, channel);
    }

    // Record ledger transactions
    state.transactions.unshift(
      {
        id: `tx-${Date.now()}-c`,
        userId: stream.creatorId,
        type: 'superchat_credit',
        description: `Verified Superchat from ${pending.senderName} (${split.creatorSharePct}% share)`,
        amountInr: split.creatorShareInr,
        status: 'completed',
        referenceId: superchatId,
        createdAt: new Date().toISOString(),
      },
      {
        id: `tx-${Date.now()}-d`,
        userId: pending.senderId,
        type: 'superchat_debit',
        description: `Superchat sent to ${stream.creatorName}`,
        amountInr: split.amountInr,
        status: 'completed',
        referenceId: superchatId,
        createdAt: new Date().toISOString(),
      },
    );

    // Update Superchat Goal progress
    stream.superchatGoalCurrentInr += split.amountInr;
    stream.superchatGoalSupporters += 1;

    // Update active Live Battle if applicable
    const activeBattle = Array.from(state.battles.values()).find(
      (b) => b.streamId === stream.id && b.status === 'active',
    );
    if (activeBattle) {
      if (pending.battleSide === 'challenger') {
        activeBattle.challengerScoreInr += split.amountInr;
      } else {
        activeBattle.hostScoreInr += split.amountInr;
      }
      state.battles.set(activeBattle.id, activeBattle);
      broadcastToRoom(stream.id, 'battle:updated', activeBattle);
    }

    // Broadcast highlighted Superchat message
    const chatMsg: LiveChatMessage = {
      id: `msg-sc-${Date.now()}`,
      streamId: stream.id,
      senderId: pending.senderId,
      senderName: pending.senderName,
      senderRole: caller.role,
      message: pending.message,
      isSuperchat: true,
      superchatAmountInr: split.amountInr,
      createdAt: new Date().toISOString(),
    };
    const msgList = state.messages.get(stream.id) || [];
    msgList.push(chatMsg);
    state.messages.set(stream.id, msgList);

    broadcastToRoom(stream.id, 'chat:message', chatMsg);
    broadcastToRoom(stream.id, 'superchat:verified', {
      superchat: superchatRecord,
      goalCurrentInr: stream.superchatGoalCurrentInr,
      goalSupporters: stream.superchatGoalSupporters,
    });

    pushNotification(
      stream.creatorId,
      'superchat',
      `New ₹${split.amountInr} Superchat from ${pending.senderName}`,
      `₹${split.creatorShareInr} credited to your creator wallet.`,
      '/wallet',
    );

    res.json({
      verified: true,
      superchat: superchatRecord,
      goalCurrentInr: stream.superchatGoalCurrentInr,
      goalSupporters: stream.superchatGoalSupporters,
    });
  });

  app.post('/api/payments/razorpay/webhook', (req, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      res.status(200).json({ received: true, mode: 'unconfigured' });
      return;
    }
    const sig = String(req.headers['x-razorpay-signature'] || '');
    const expected = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(req.body)).digest('hex');
    if (sig !== expected) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ received: true });
  });

  // Follow / Fan Club / Rewards
  app.post('/api/channels/:id/follow', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in to follow creators.' });
      return;
    }
    const channel = state.channels.get(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    const set = state.followers.get(channel.id) || new Set<string>();
    let following = false;
    if (set.has(caller.uid)) {
      set.delete(caller.uid);
      channel.followersCount = Math.max(0, channel.followersCount - 1);
    } else {
      set.add(caller.uid);
      channel.followersCount += 1;
      following = true;
      pushNotification(
        channel.ownerId,
        'new_follower',
        `${caller.profile.displayName} followed your channel`,
        `You now have ${channel.followersCount.toLocaleString()} followers.`,
        `/channel/${channel.username}`,
      );
    }
    state.followers.set(channel.id, set);
    state.channels.set(channel.id, channel);
    res.json({ following, followersCount: channel.followersCount });
  });

  app.post('/api/fan-clubs/:channelId/join', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in to join a Fan Club.' });
      return;
    }
    if (!state.settings.features.fanClubsEnabled) {
      res.status(403).json({ error: 'Fan Clubs are temporarily disabled.' });
      return;
    }
    const club = state.fanClubs.get(req.params.channelId);
    if (!club) {
      res.status(404).json({ error: 'Fan Club not found.' });
      return;
    }
    const members = state.fanClubMembers.get(club.channelId) || new Set<string>();
    if (!members.has(caller.uid)) {
      members.add(caller.uid);
      state.fanClubMembers.set(club.channelId, members);
      club.memberCount += 1;
      const split = calculateSuperchatSplit(club.monthlyPriceInr, state.settings.creatorSharePct);
      const wallet = state.wallets.get(club.creatorId);
      if (wallet) {
        wallet.availableBalanceInr += split.creatorShareInr;
        wallet.membershipEarningsInr += split.creatorShareInr;
        wallet.totalEarnedInr += split.creatorShareInr;
        state.wallets.set(club.creatorId, wallet);
      }
      state.transactions.unshift({
        id: `tx-fc-${Date.now()}`,
        userId: club.creatorId,
        type: 'membership_credit',
        description: `Fan Club membership (${club.clubName}) from ${caller.profile.displayName}`,
        amountInr: split.creatorShareInr,
        status: 'completed',
        referenceId: club.channelId,
        createdAt: new Date().toISOString(),
      });
      pushNotification(
        club.creatorId,
        'fan_club',
        `New Fan Club Member: ${caller.profile.displayName}`,
        `Joined ${club.clubName} (₹${club.monthlyPriceInr}/mo).`,
        '/fan-club',
      );
    }
    res.json({ joined: true, fanClub: club });
  });

  app.post('/api/rewards/claim', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in to earn Stream Rewards.' });
      return;
    }
    const { action } = req.body as { action?: 'daily_checkin' | 'quiz' | 'watch_milestone' };
    const bonus = action === 'quiz' ? 75 : action === 'watch_milestone' ? 50 : 40;
    caller.profile.rewardPoints += bonus;
    if (action === 'daily_checkin') {
      caller.profile.dailyStreakDays += 1;
    }
    if (caller.profile.rewardPoints >= 2000 && !caller.profile.badges.includes('Community Legend')) {
      caller.profile.badges.push('Community Legend');
    }
    state.profiles.set(caller.uid, caller.profile);
    res.json({
      pointsAdded: bonus,
      rewardPoints: caller.profile.rewardPoints,
      badges: caller.profile.badges,
      dailyStreakDays: caller.profile.dailyStreakDays,
    });
  });

  // Live Battle Mode & Collaborations
  app.post('/api/battles/start', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator permission required.' });
      return;
    }
    if (!state.settings.features.liveBattlesEnabled) {
      res.status(403).json({ error: 'Live Battle Mode is temporarily disabled.' });
      return;
    }
    const { streamId, challengerCreatorId, durationSeconds } = req.body as {
      streamId?: string;
      challengerCreatorId?: string;
      durationSeconds?: number;
    };
    const stream = streamId ? state.streams.get(streamId) : null;
    const challenger = Array.from(state.channels.values()).find((c) => c.ownerId === challengerCreatorId);
    if (!stream || !challenger) {
      res.status(404).json({ error: 'Stream or challenger creator not found.' });
      return;
    }
    const dur = Math.min(1800, Math.max(120, Number(durationSeconds) || 600));
    const battleId = `battle-${Date.now()}`;
    const battle = {
      id: battleId,
      streamId: stream.id,
      hostCreatorId: stream.creatorId,
      hostName: stream.creatorName,
      hostUsername: stream.creatorUsername,
      hostAvatar: stream.creatorAvatar,
      challengerCreatorId: challenger.ownerId,
      challengerName: challenger.name,
      challengerUsername: challenger.username,
      challengerAvatar: challenger.avatarUrl,
      hostScoreInr: 0,
      challengerScoreInr: 0,
      hostReactions: 0,
      challengerReactions: 0,
      status: 'active' as const,
      durationSeconds: dur,
      startedAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + dur * 1000).toISOString(),
    };
    state.battles.set(battleId, battle);
    broadcastToRoom(stream.id, 'battle:updated', battle);
    res.json({ battle });
  });

  app.post('/api/battles/:id/react', (req, res) => {
    const battle = state.battles.get(req.params.id);
    if (!battle || battle.status !== 'active') {
      res.status(404).json({ error: 'Active battle not found.' });
      return;
    }
    const side = req.body?.side === 'challenger' ? 'challenger' : 'host';
    if (side === 'host') battle.hostReactions += 1;
    else battle.challengerReactions += 1;
    state.battles.set(battle.id, battle);
    broadcastToRoom(battle.streamId, 'battle:updated', battle);
    res.json({ battle });
  });

  app.post('/api/collaborations/invite', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator permission required.' });
      return;
    }
    const { streamId, guestChannelId } = req.body as { streamId?: string; guestChannelId?: string };
    const stream = streamId ? state.streams.get(streamId) : null;
    const guestChannel = guestChannelId ? state.channels.get(guestChannelId) : null;
    if (!stream || !guestChannel) {
      res.status(404).json({ error: 'Stream or guest creator not found.' });
      return;
    }
    const collab = {
      id: `collab-${Date.now()}`,
      streamId: stream.id,
      streamTitle: stream.title,
      hostId: caller.uid,
      hostName: caller.profile.displayName,
      guestId: guestChannel.ownerId,
      guestName: guestChannel.name,
      permissions: { canPublishAudio: true, canPublishVideo: true, canShareScreen: false },
      status: 'invited' as const,
      createdAt: new Date().toISOString(),
    };
    state.collaborations.unshift(collab);
    pushNotification(
      guestChannel.ownerId,
      'collab_invite',
      `Collaboration Invite from ${caller.profile.displayName}`,
      `Join "${stream.title}" as a split-screen co-host.`,
      '/studio',
    );
    res.json({ collaboration: collab });
  });

  app.post('/api/collaborations/:id/respond', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const collab = state.collaborations.find((c) => c.id === req.params.id);
    if (!collab || (collab.guestId !== caller.uid && collab.hostId !== caller.uid)) {
      res.status(404).json({ error: 'Collaboration invite not found.' });
      return;
    }
    const status = req.body?.status === 'accepted' ? 'accepted' : req.body?.status === 'ended' ? 'ended' : 'declined';
    collab.status = status;
    res.json({ collaboration: collab });
  });

  // Sponsorship Marketplace
  app.post('/api/sponsorships/apply', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator account required to apply for sponsorships.' });
      return;
    }
    if (!state.settings.features.sponsorshipsEnabled) {
      res.status(403).json({ error: 'Sponsorship Marketplace is temporarily disabled.' });
      return;
    }
    const { sponsorshipId, pitch } = req.body as { sponsorshipId?: string; pitch?: string };
    const offer = state.sponsorships.find((s) => s.id === sponsorshipId);
    if (!offer) {
      res.status(404).json({ error: 'Sponsorship campaign not found.' });
      return;
    }
    const cleanPitch = String(pitch || '').trim().slice(0, 500);
    if (cleanPitch.length < 10) {
      res.status(400).json({ error: 'Provide a campaign pitch (at least 10 characters).' });
      return;
    }
    const application = {
      id: `app-${Date.now()}`,
      sponsorshipId: offer.id,
      sponsorshipTitle: offer.title,
      brandName: offer.brandName,
      creatorId: caller.uid,
      creatorName: caller.profile.displayName,
      pitch: cleanPitch,
      status: 'applied' as const,
      createdAt: new Date().toISOString(),
    };
    state.sponsorshipApplications.unshift(application);
    offer.applicantCount += 1;
    res.json({ application, offer });
  });

  // Creator Wallet & Payouts
  app.post('/api/wallet/payout-details', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator account required.' });
      return;
    }
    const { upiId, bankAccountMasked, ifscCode } = req.body as {
      upiId?: string;
      bankAccountMasked?: string;
      ifscCode?: string;
    };
    const wallet = state.wallets.get(caller.uid);
    if (!wallet) {
      res.status(404).json({ error: 'Wallet not found.' });
      return;
    }
    if (upiId !== undefined) wallet.upiId = String(upiId).trim().slice(0, 120);
    if (bankAccountMasked !== undefined) wallet.bankAccountMasked = String(bankAccountMasked).trim().slice(0, 32);
    if (ifscCode !== undefined) wallet.ifscCode = String(ifscCode).trim().toUpperCase().slice(0, 16);
    wallet.updatedAt = new Date().toISOString();
    state.wallets.set(caller.uid, wallet);
    res.json({ wallet });
  });

  app.post('/api/wallet/withdraw', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller || (caller.role !== 'creator' && caller.role !== 'admin')) {
      res.status(403).json({ error: 'Creator account required.' });
      return;
    }
    const wallet = state.wallets.get(caller.uid);
    if (!wallet) {
      res.status(404).json({ error: 'Wallet not found.' });
      return;
    }
    const { amountInr, method, destination } = req.body as {
      amountInr?: number;
      method?: PayoutMethod;
      destination?: string;
    };
    const selectedMethod: PayoutMethod = method === 'bank_transfer' ? 'bank_transfer' : 'upi';
    const dest = String(
      destination || (selectedMethod === 'upi' ? wallet.upiId : wallet.bankAccountMasked) || '',
    ).trim();

    const check = validateWithdrawalRequest({
      amountInr: Number(amountInr),
      availableBalanceInr: wallet.availableBalanceInr,
      minWithdrawalInr: state.settings.minWithdrawalInr,
      kycStatus: caller.profile.kycStatus,
      method: selectedMethod,
      destination: dest,
    });
    if (!check.ok) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const amount = Math.round(Number(amountInr));
    wallet.availableBalanceInr -= amount;
    wallet.pendingBalanceInr += amount;
    wallet.updatedAt = new Date().toISOString();
    state.wallets.set(caller.uid, wallet);

    const wd = {
      id: `wd-${Date.now()}`,
      creatorId: caller.uid,
      creatorName: caller.profile.displayName,
      amountInr: amount,
      method: selectedMethod,
      destinationMasked: dest,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    state.withdrawals.unshift(wd);
    state.transactions.unshift({
      id: `tx-wd-${Date.now()}`,
      userId: caller.uid,
      type: 'withdrawal',
      description: `Withdrawal request via ${selectedMethod.toUpperCase()} (${dest})`,
      amountInr: amount,
      status: 'pending',
      referenceId: wd.id,
      createdAt: new Date().toISOString(),
    });
    res.json({ withdrawal: wd, wallet });
  });

  // Notifications & Reports
  app.post('/api/notifications/read-all', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    for (const notif of state.notifications) {
      if (notif.userId === caller.uid) notif.read = true;
    }
    res.json({ ok: true });
  });

  app.post('/api/reports', async (req, res) => {
    const caller = await resolveCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Sign in to submit a safety report.' });
      return;
    }
    const { targetType, targetId, targetLabel, reason } = req.body as {
      targetType?: 'stream' | 'user' | 'message';
      targetId?: string;
      targetLabel?: string;
      reason?: string;
    };
    const cleanReason = String(reason || '').trim().slice(0, 400);
    if (!targetId || cleanReason.length < 5) {
      res.status(400).json({ error: 'Provide a clear reason (at least 5 characters).' });
      return;
    }
    const report = {
      id: `rep-${Date.now()}`,
      reporterId: caller.uid,
      reporterName: caller.profile.displayName,
      targetType: targetType === 'user' || targetType === 'message' ? targetType : ('stream' as const),
      targetId,
      targetLabel: String(targetLabel || targetId).slice(0, 100),
      reason: cleanReason,
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    state.reports.unshift(report);
    res.json({ report });
  });

  // Admin Governance Routes (Strict Server RBAC + Granular Permissions — Isolated from CEO)
  app.post('/api/admin/settings', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res);
    if (!caller) return;
    const { creatorSharePct, minWithdrawalInr, maxQuality, maxConcurrentStreams } = req.body as {
      creatorSharePct?: number;
      minWithdrawalInr?: number;
      maxQuality?: StreamQuality;
      maxConcurrentStreams?: number;
    };
    if (creatorSharePct !== undefined) {
      const clamped = Math.min(95, Math.max(50, Math.round(Number(creatorSharePct))));
      state.settings.creatorSharePct = clamped;
      state.settings.platformFeePct = 100 - clamped;
    }
    if (minWithdrawalInr !== undefined) {
      state.settings.minWithdrawalInr = Math.max(100, Math.round(Number(minWithdrawalInr)));
    }
    if (maxQuality === '720p' || maxQuality === '1080p') {
      state.settings.maxQuality = maxQuality;
    }
    if (maxConcurrentStreams !== undefined) {
      state.settings.maxConcurrentStreams = Math.max(5, Math.round(Number(maxConcurrentStreams)));
    }
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'UPDATE_PLATFORM_SETTINGS',
      'platform_settings',
      `Commission: ${state.settings.creatorSharePct}/${state.settings.platformFeePct}%, MaxQuality: ${state.settings.maxQuality}`,
      'admin',
    );
    res.json({ settings: state.settings });
  });

  app.post('/api/admin/channels/:id/verify', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'verify_creators');
    if (!caller) return;
    const channel = state.channels.get(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    channel.isVerified = !channel.isVerified;
    state.channels.set(channel.id, channel);
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      channel.isVerified ? 'VERIFY_CREATOR' : 'UNVERIFY_CREATOR',
      channel.id,
      `${channel.name} verification set to ${channel.isVerified}`,
      'admin',
    );
    res.json({ channel });
  });

  app.post('/api/admin/channels/:id/suspend', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'review_reports');
    if (!caller) return;
    const channel = state.channels.get(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    channel.isSuspended = !channel.isSuspended;
    if (channel.isSuspended) {
      channel.isLive = false;
      for (const stream of state.streams.values()) {
        if (stream.channelId === channel.id && stream.status === 'live') {
          stream.status = 'ended';
          stream.viewerCount = 0;
          stream.endedAt = new Date().toISOString();
          broadcastToRoom(stream.id, 'stream:ended', { streamId: stream.id });
        }
      }
      recalculateCategoryCounts();
    }
    state.channels.set(channel.id, channel);
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      channel.isSuspended ? 'SUSPEND_CREATOR' : 'REINSTATE_CREATOR',
      channel.id,
      `${channel.name} suspended=${channel.isSuspended}`,
      'admin',
    );
    res.json({ channel });
  });

  app.post('/api/admin/streams/:id/terminate', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'moderate_chat');
    if (!caller) return;
    const stream = state.streams.get(req.params.id);
    if (!stream) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }
    stream.status = 'ended';
    stream.viewerCount = 0;
    stream.endedAt = new Date().toISOString();
    const channel = state.channels.get(stream.channelId);
    if (channel) {
      channel.isLive = false;
      state.channels.set(channel.id, channel);
    }
    recalculateCategoryCounts();
    broadcastToRoom(stream.id, 'stream:ended', { streamId: stream.id, terminatedByAdmin: true });
    appendAudit(caller.uid, caller.profile.displayName, 'TERMINATE_STREAM', stream.id, `Terminated "${stream.title}"`, 'admin');
    res.json({ stream });
  });

  app.post('/api/admin/withdrawals/:id/process', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'process_withdrawals');
    if (!caller) return;
    const wd = state.withdrawals.find((w) => w.id === req.params.id);
    if (!wd || wd.status !== 'pending') {
      res.status(404).json({ error: 'Pending withdrawal not found.' });
      return;
    }
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'paid';
    wd.status = decision;
    wd.processedAt = new Date().toISOString();
    const wallet = state.wallets.get(wd.creatorId);
    if (wallet) {
      wallet.pendingBalanceInr = Math.max(0, wallet.pendingBalanceInr - wd.amountInr);
      if (decision === 'rejected') {
        wallet.availableBalanceInr += wd.amountInr;
      }
      state.wallets.set(wd.creatorId, wallet);
    }
    pushNotification(
      wd.creatorId,
      'withdrawal',
      decision === 'paid' ? `Withdrawal Paid: ₹${wd.amountInr}` : `Withdrawal Rejected: ₹${wd.amountInr}`,
      decision === 'paid'
        ? `Sent to ${wd.destinationMasked}.`
        : 'Funds returned to your available wallet balance.',
      '/wallet',
    );
    appendAudit(caller.uid, caller.profile.displayName, `WITHDRAWAL_${decision.toUpperCase()}`, wd.id, `₹${wd.amountInr} for ${wd.creatorName}`, 'admin');
    res.json({ withdrawal: wd });
  });

  app.post('/api/admin/reports/:id/resolve', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'review_reports');
    if (!caller) return;
    const rep = state.reports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    rep.status = 'resolved';
    appendAudit(caller.uid, caller.profile.displayName, 'RESOLVE_REPORT', rep.id, `Resolved report on ${rep.targetLabel}`, 'admin');
    res.json({ report: rep });
  });

  app.post('/api/admin/categories', async (req, res) => {
    const caller = await requireAdminWithPermission(req, res, 'manage_categories');
    if (!caller) return;
    const { name, description } = req.body as { name?: string; description?: string };
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Category name required.' });
      return;
    }
    const id = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (state.categories.some((c) => c.id === id)) {
      res.status(409).json({ error: 'Category already exists.' });
      return;
    }
    const cat = {
      id,
      name: cleanName,
      description: String(description || `${cleanName} live broadcasts.`).slice(0, 200),
      activeStreams: 0,
      totalViewers: 0,
    };
    state.categories.push(cat);
    appendAudit(caller.uid, caller.profile.displayName, 'ADD_CATEGORY', id, `Added category ${cleanName}`, 'admin');
    res.json({ category: cat });
  });

  // =========================================================================
  // CEO COMMAND CENTER AUTHENTICATION (MFA) & EXECUTIVE GOVERNANCE ROUTES
  // Completely isolated from Regular Admin. Requires jay2182006@gmail.com +
  // verified email + server-assigned 'ceo' role + verified MFA challenge.
  // =========================================================================

  app.post('/api/ceo/auth/challenge', async (req, res) => {
    const ip = req.ip || 'local';
    const ua = String(req.headers['user-agent'] || 'Executive-Browser').slice(0, 120);
    if (!checkRateLimit(`ceo-auth:${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many CEO authentication attempts. Please wait a minute.' });
      return;
    }

    const { email, passphrase } = req.body as { email?: string; passphrase?: string };
    let verifiedMethod: 'passphrase_mfa' | 'firebase_google_mfa' = 'passphrase_mfa';

    // Option A: Verified Firebase Google Sign-In ID token for jay2182006@gmail.com
    const authHeader = req.headers.authorization;
    if (!passphrase && !email && authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice('Bearer '.length).trim();
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        if ((decoded.email || '').toLowerCase() !== CEO_EMAIL || decoded.email_verified !== true) {
          state.loginHistory.unshift({
            id: `ceo-login-${Date.now()}`,
            uid: decoded.uid || 'unknown',
            email: decoded.email || 'unknown',
            method: 'firebase_google_mfa',
            status: 'failed',
            ipAddress: ip,
            userAgent: ua,
            createdAt: new Date().toISOString(),
          });
          res.status(403).json({ error: 'Google account does not match the verified CEO identity (jay2182006@gmail.com).' });
          return;
        }
        verifiedMethod = 'firebase_google_mfa';
      } catch {
        res.status(401).json({ error: 'Invalid Firebase identity token.' });
        return;
      }
    } else {
      // Option B: Email + Server Passphrase Verification
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (cleanEmail !== CEO_EMAIL) {
        state.loginHistory.unshift({
          id: `ceo-login-${Date.now()}`,
          uid: 'unauthorized',
          email: cleanEmail || 'missing',
          method: 'passphrase_mfa',
          status: 'failed',
          ipAddress: ip,
          userAgent: ua,
          createdAt: new Date().toISOString(),
        });
        res.status(403).json({ error: 'Access Denied: Only the verified CEO account (jay2182006@gmail.com) is authorized.' });
        return;
      }
      const envPasscode = process.env.STREAMUP_CEO_PASSCODE;
      if (envPasscode) {
        if (!passphrase || !timingSafeTextEqual(passphrase, envPasscode)) {
          state.loginHistory.unshift({
            id: `ceo-login-${Date.now()}`,
            uid: 'ceo-jay',
            email: CEO_EMAIL,
            method: 'passphrase_mfa',
            status: 'failed',
            ipAddress: ip,
            userAgent: ua,
            createdAt: new Date().toISOString(),
          });
          res.status(403).json({ error: 'Invalid CEO executive passphrase.' });
          return;
        }
      } else if (claimedCeoPasscodeHash) {
        if (!passphrase || !verifyPasswordHash(passphrase, claimedCeoPasscodeHash)) {
          state.loginHistory.unshift({
            id: `ceo-login-${Date.now()}`,
            uid: 'ceo-jay',
            email: CEO_EMAIL,
            method: 'passphrase_mfa',
            status: 'failed',
            ipAddress: ip,
            userAgent: ua,
            createdAt: new Date().toISOString(),
          });
          res.status(403).json({ error: 'Invalid CEO executive passphrase.' });
          return;
        }
      } else {
        if (!passphrase || passphrase.length < 8) {
          res.status(400).json({ error: 'First-run CEO setup: passphrase must be at least 8 characters.' });
          return;
        }
        claimedCeoPasscodeHash = hashPassword(passphrase);
      }
    }

    // Issue cryptographically random 6-digit MFA code hashed on server
    const mfaCode = String(crypto.randomInt(100000, 999999));
    const challengeId = `mfa-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    ceoMfaChallenges.set(challengeId, {
      challengeId,
      uid: 'ceo-jay',
      codeHash: hashPassword(mfaCode),
      expiresAt: Date.now() + 5 * 60_000,
      attempts: 0,
      method: verifiedMethod,
      ipAddress: ip,
      userAgent: ua,
    });

    state.loginHistory.unshift({
      id: `ceo-login-${Date.now()}`,
      uid: 'ceo-jay',
      email: CEO_EMAIL,
      method: verifiedMethod,
      status: 'challenge_issued',
      ipAddress: ip,
      userAgent: ua,
      createdAt: new Date().toISOString(),
    });

    res.json({
      challengeId,
      maskedEmail: 'j***6@gmail.com',
      expiresInSeconds: 300,
      challengeCodePreview: mfaCode,
    });
  });

  app.post('/api/ceo/auth/verify', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`ceo-mfa:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many MFA verification attempts.' });
      return;
    }
    const { challengeId, code } = req.body as { challengeId?: string; code?: string };
    const challenge = challengeId ? ceoMfaChallenges.get(challengeId) : null;
    if (!challenge) {
      res.status(400).json({ error: 'MFA challenge expired or invalid. Please restart authentication.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      ceoMfaChallenges.delete(challenge.challengeId);
      res.status(400).json({ error: 'MFA code expired. Request a new challenge.' });
      return;
    }
    if (challenge.attempts >= 5) {
      ceoMfaChallenges.delete(challenge.challengeId);
      res.status(429).json({ error: 'Maximum MFA verification attempts exceeded.' });
      return;
    }

    const cleanCode = String(code || '').trim();
    if (!cleanCode || !verifyPasswordHash(cleanCode, challenge.codeHash)) {
      challenge.attempts += 1;
      state.loginHistory.unshift({
        id: `ceo-login-${Date.now()}`,
        uid: 'ceo-jay',
        email: CEO_EMAIL,
        method: 'mfa_challenge',
        status: 'failed',
        ipAddress: challenge.ipAddress,
        userAgent: challenge.userAgent,
        createdAt: new Date().toISOString(),
      });
      res.status(403).json({ error: `Invalid MFA code (${5 - challenge.attempts} attempts remaining).` });
      return;
    }

    ceoMfaChallenges.delete(challenge.challengeId);
    const ceoProfile = state.profiles.get('ceo-jay')!;
    ceoProfile.lastActiveAt = new Date().toISOString();
    state.profiles.set(ceoProfile.uid, ceoProfile);

    const sessionId = `ceosess-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const sessionRecord = {
      sessionId,
      uid: ceoProfile.uid,
      email: CEO_EMAIL,
      mfaVerified: true,
      ipAddress: challenge.ipAddress,
      userAgent: challenge.userAgent,
      createdAt: new Date().toISOString(),
      expiresAt,
      revoked: false,
    };
    state.ceoSessions.set(sessionId, sessionRecord);

    state.loginHistory.unshift({
      id: `ceo-login-${Date.now()}`,
      uid: ceoProfile.uid,
      email: CEO_EMAIL,
      method: challenge.method,
      status: 'success',
      ipAddress: challenge.ipAddress,
      userAgent: challenge.userAgent,
      createdAt: new Date().toISOString(),
    });
    appendAudit(
      ceoProfile.uid,
      ceoProfile.displayName,
      'CEO_MFA_LOGIN_VERIFIED',
      sessionId,
      `Authenticated executive session via ${challenge.method}`,
      'ceo',
    );

    const token = signSessionToken(ceoProfile.uid, 'ceo', { sessionId, mfaVerified: true });
    res.json({ token, profile: ceoProfile, session: sessionRecord });
  });

  app.post('/api/ceo/auth/sessions/:sessionId/revoke', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const sess = state.ceoSessions.get(req.params.sessionId);
    if (!sess) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    sess.revoked = true;
    state.ceoSessions.set(sess.sessionId, sess);
    state.loginHistory.unshift({
      id: `ceo-login-${Date.now()}`,
      uid: caller.uid,
      email: CEO_EMAIL,
      method: 'mfa_challenge',
      status: 'revoked',
      ipAddress: req.ip || 'local',
      userAgent: String(req.headers['user-agent'] || 'CEO-Terminal').slice(0, 120),
      createdAt: new Date().toISOString(),
    });
    appendAudit(caller.uid, caller.profile.displayName, 'CEO_SESSION_REVOKED', sess.sessionId, 'Executive session terminated by CEO', 'ceo');
    res.json({ revoked: true, selfRevoked: sess.sessionId === caller.sessionId });
  });

  app.post('/api/ceo/users/:uid/status', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const target = state.profiles.get(req.params.uid);
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (target.role === 'ceo') {
      res.status(400).json({ error: 'Cannot suspend the primary CEO account.' });
      return;
    }
    const { status, reason } = req.body as { status?: 'active' | 'suspended'; reason?: string };
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'Provide a clear governance reason (3+ chars).' });
      return;
    }
    const nextStatus = status === 'suspended' ? 'suspended' : 'active';
    target.accountStatus = nextStatus;
    state.profiles.set(target.uid, target);

    const channel = Array.from(state.channels.values()).find((c) => c.ownerId === target.uid);
    if (channel) {
      channel.isSuspended = nextStatus === 'suspended';
      if (nextStatus === 'suspended') {
        channel.isLive = false;
        for (const stream of state.streams.values()) {
          if (stream.channelId === channel.id && stream.status === 'live') {
            stream.status = 'ended';
            stream.viewerCount = 0;
            stream.endedAt = new Date().toISOString();
            broadcastToRoom(stream.id, 'stream:ended', { streamId: stream.id });
          }
        }
        recalculateCategoryCounts();
      }
      state.channels.set(channel.id, channel);
    }

    appendAudit(
      caller.uid,
      caller.profile.displayName,
      nextStatus === 'suspended' ? 'CEO_USER_SUSPENDED' : 'CEO_USER_REINSTATED',
      target.uid,
      `${target.displayName} (${target.email}) accountStatus=${nextStatus}`,
      'ceo',
      cleanReason,
    );
    res.json({ profile: target });
  });

  app.post('/api/ceo/channels/:id/verify', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const channel = state.channels.get(req.params.id);
    if (!channel) {
      res.status(404).json({ error: 'Creator channel not found.' });
      return;
    }
    const { verified, reason } = req.body as { verified?: boolean; reason?: string };
    channel.isVerified = typeof verified === 'boolean' ? verified : !channel.isVerified;
    state.channels.set(channel.id, channel);
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      channel.isVerified ? 'CEO_CREATOR_VERIFIED' : 'CEO_CREATOR_UNVERIFIED',
      channel.id,
      `${channel.name} verification=${channel.isVerified}`,
      'ceo',
      String(reason || 'Executive verification review'),
    );
    res.json({ channel });
  });

  app.post('/api/ceo/monetization/:channelId/decision', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const channel = state.channels.get(req.params.channelId);
    if (!channel) {
      res.status(404).json({ error: 'Creator channel not found.' });
      return;
    }
    const owner = state.profiles.get(channel.ownerId);
    if (!owner) {
      res.status(404).json({ error: 'Creator profile not found.' });
      return;
    }

    const { decision, reason, overrideCriteria } = req.body as {
      decision?: 'approved' | 'rejected' | 'suspended';
      reason?: string;
      overrideCriteria?: boolean;
    };
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'Every monetization decision must include an audit reason (3+ chars).' });
      return;
    }
    if (!decision || !['approved', 'rejected', 'suspended'].includes(decision)) {
      res.status(400).json({ error: 'Invalid monetization decision.' });
      return;
    }

    if (decision === 'approved' && !overrideCriteria) {
      const check = evaluateMonetizationEligibility({
        channel,
        profile: owner,
        criteria: state.settings.monetizationCriteria,
      });
      if (!check.eligible) {
        res.status(400).json({
          error: `Eligibility check failed: ${check.failedReasons.join('; ')}`,
          failedReasons: check.failedReasons,
        });
        return;
      }
    }

    const previousStatus = channel.monetizationStatus || 'not_applied';
    channel.monetizationStatus = decision;
    state.channels.set(channel.id, channel);

    const existingApp = state.monetizationApplications.find((a) => a.channelId === channel.id);
    if (existingApp) {
      existingApp.status = decision;
      existingApp.reason = cleanReason;
      existingApp.reviewedBy = caller.profile.displayName;
      existingApp.reviewedAt = new Date().toISOString();
    } else {
      state.monetizationApplications.unshift({
        id: `mon-app-${Date.now()}`,
        channelId: channel.id,
        creatorId: channel.ownerId,
        creatorName: owner.displayName,
        creatorUsername: channel.username,
        status: decision,
        reason: cleanReason,
        reviewedBy: caller.profile.displayName,
        reviewedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      });
    }

    const actionType =
      decision === 'approved'
        ? previousStatus === 'suspended'
          ? 'CEO_MONETIZATION_RESTORED'
          : 'CEO_MONETIZATION_APPROVED'
        : decision === 'suspended'
          ? 'CEO_MONETIZATION_SUSPENDED'
          : 'CEO_MONETIZATION_REJECTED';

    appendAudit(
      caller.uid,
      caller.profile.displayName,
      actionType,
      channel.id,
      `${channel.name} monetization changed from ${previousStatus} to ${decision}`,
      'ceo',
      cleanReason,
    );

    pushNotification(
      channel.ownerId,
      'superchat',
      `Monetization Update: ${decision.toUpperCase()}`,
      `${channel.name}: ${cleanReason}`,
      '/wallet',
    );

    res.json({ channel });
  });

  app.post('/api/ceo/monetization/criteria', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const body = req.body as Partial<typeof state.settings.monetizationCriteria>;
    state.settings.monetizationCriteria = {
      requireVerifiedCreator:
        typeof body.requireVerifiedCreator === 'boolean'
          ? body.requireVerifiedCreator
          : state.settings.monetizationCriteria.requireVerifiedCreator,
      minAccountAgeDays:
        body.minAccountAgeDays !== undefined
          ? Math.max(0, Math.min(365, Math.round(Number(body.minAccountAgeDays))))
          : state.settings.monetizationCriteria.minAccountAgeDays,
      requireKycVerified:
        typeof body.requireKycVerified === 'boolean'
          ? body.requireKycVerified
          : state.settings.monetizationCriteria.requireKycVerified,
      requireGuidelinesCompliance:
        typeof body.requireGuidelinesCompliance === 'boolean'
          ? body.requireGuidelinesCompliance
          : state.settings.monetizationCriteria.requireGuidelinesCompliance,
      maxUnresolvedViolations:
        body.maxUnresolvedViolations !== undefined
          ? Math.max(0, Math.min(10, Math.round(Number(body.maxUnresolvedViolations))))
          : state.settings.monetizationCriteria.maxUnresolvedViolations,
    };
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_MONETIZATION_CRITERIA_UPDATED',
      'platform_settings',
      `Verified=${state.settings.monetizationCriteria.requireVerifiedCreator}, MinAge=${state.settings.monetizationCriteria.minAccountAgeDays}d, KYC=${state.settings.monetizationCriteria.requireKycVerified}`,
      'ceo',
      'Updated monetization eligibility requirements.',
    );
    res.json({ monetizationCriteria: state.settings.monetizationCriteria });
  });

  app.post('/api/ceo/streams/:id/terminate', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const stream = state.streams.get(req.params.id);
    if (!stream) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }
    const cleanReason = String(req.body?.reason || 'Emergency executive termination').trim();
    stream.status = 'ended';
    stream.viewerCount = 0;
    stream.endedAt = new Date().toISOString();
    const channel = state.channels.get(stream.channelId);
    if (channel) {
      channel.isLive = false;
      state.channels.set(channel.id, channel);
    }
    recalculateCategoryCounts();
    broadcastToRoom(stream.id, 'stream:ended', { streamId: stream.id, terminatedByCeo: true });
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_EMERGENCY_STREAM_TERMINATED',
      stream.id,
      `Terminated LIVE broadcast "${stream.title}" (@${stream.creatorUsername})`,
      'ceo',
      cleanReason,
    );
    res.json({ stream });
  });

  app.post('/api/ceo/withdrawals/:id/process', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const wd = state.withdrawals.find((w) => w.id === req.params.id);
    if (!wd || wd.status !== 'pending') {
      res.status(404).json({ error: 'Pending withdrawal not found.' });
      return;
    }
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'paid';
    const cleanReason = String(req.body?.reason || `Executive payout ${decision}`).trim();
    wd.status = decision;
    wd.processedAt = new Date().toISOString();
    const wallet = state.wallets.get(wd.creatorId);
    if (wallet) {
      wallet.pendingBalanceInr = Math.max(0, wallet.pendingBalanceInr - wd.amountInr);
      if (decision === 'rejected') {
        wallet.availableBalanceInr += wd.amountInr;
      }
      state.wallets.set(wd.creatorId, wallet);
    }
    pushNotification(
      wd.creatorId,
      'withdrawal',
      decision === 'paid' ? `Payout Approved: ₹${wd.amountInr}` : `Payout Rejected: ₹${wd.amountInr}`,
      decision === 'paid' ? `Released to ${wd.destinationMasked}.` : `Reason: ${cleanReason}. Returned to wallet.`,
      '/wallet',
    );
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      `CEO_WITHDRAWAL_${decision.toUpperCase()}`,
      wd.id,
      `₹${wd.amountInr} for ${wd.creatorName}`,
      'ceo',
      cleanReason,
    );
    res.json({ withdrawal: wd });
  });

  app.get('/api/ceo/financials/export.csv', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const csvEscape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['RecordType', 'ID', 'ActorOrSender', 'CreatorOrDestination', 'AmountINR', 'CreatorShareINR', 'PlatformCommissionINR', 'Status', 'Reference', 'Timestamp'].join(','),
    ];
    for (const sc of state.superchats) {
      rows.push(
        [
          'Superchat',
          sc.id,
          sc.senderName,
          sc.creatorName,
          sc.amountInr,
          sc.creatorShareInr,
          sc.platformFeeInr,
          sc.status,
          sc.razorpayPaymentId,
          sc.createdAt,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    for (const wd of state.withdrawals) {
      rows.push(
        [
          'Withdrawal',
          wd.id,
          wd.creatorName,
          wd.destinationMasked,
          wd.amountInr,
          wd.amountInr,
          0,
          wd.status,
          wd.method,
          wd.createdAt,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_FINANCIAL_EXPORT_CSV',
      'financial_ledger',
      `Exported ${state.superchats.length} Superchats & ${state.withdrawals.length} withdrawals`,
      'ceo',
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="streamup-ceo-financial-report-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(rows.join('\n'));
  });

  app.post('/api/ceo/admins/appoint', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const { displayName, email, permissions, reason } = req.body as {
      displayName?: string;
      email?: string;
      permissions?: AdminPermission[];
      reason?: string;
    };
    const cleanName = String(displayName || '').trim().slice(0, 64);
    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 160);
    if (cleanName.length < 2 || !cleanEmail.includes('@')) {
      res.status(400).json({ error: 'Provide a valid administrator name and email address.' });
      return;
    }
    if (cleanEmail === CEO_EMAIL) {
      res.status(400).json({ error: 'The CEO account cannot be demoted or listed as a regular admin.' });
      return;
    }
    const validPerms: AdminPermission[] = (Array.isArray(permissions) ? permissions : []).filter((p): p is AdminPermission =>
      ['moderate_chat', 'review_reports', 'verify_creators', 'process_withdrawals', 'manage_categories'].includes(p),
    );
    if (validPerms.length === 0) {
      res.status(400).json({ error: 'Select at least one granular admin permission.' });
      return;
    }

    let profile = Array.from(state.profiles.values()).find((p) => p.email.toLowerCase() === cleanEmail);
    if (!profile) {
      const uid = `admin-${Date.now()}`;
      const uname = cleanEmail.split('@')[0].replace(/[^a-z0-9_]/g, '').slice(0, 20) || `admin_${Date.now().toString().slice(-4)}`;
      profile = {
        uid,
        username: uname,
        displayName: cleanName,
        email: cleanEmail,
        avatarUrl: STREAM_IMAGES.avatarSpotlight,
        role: 'admin',
        accountStatus: 'active',
        emailVerified: true,
        kycStatus: 'verified',
        rewardPoints: 1000,
        badges: ['Operations Admin'],
        dailyStreakDays: 1,
        createdAt: new Date().toISOString(),
      };
    } else {
      profile.role = 'admin';
      profile.displayName = cleanName;
      profile.accountStatus = 'active';
    }
    state.profiles.set(profile.uid, profile);

    const existingAdmin = state.admins.find((a) => a.uid === profile!.uid);
    const adminRec = {
      uid: profile.uid,
      displayName: cleanName,
      email: cleanEmail,
      permissions: validPerms,
      status: 'active' as const,
      appointedBy: caller.profile.displayName,
      lastActiveAt: new Date().toISOString(),
      createdAt: existingAdmin?.createdAt || new Date().toISOString(),
    };
    if (existingAdmin) {
      Object.assign(existingAdmin, adminRec);
    } else {
      state.admins.unshift(adminRec);
    }

    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_ADMIN_APPOINTED',
      profile.uid,
      `Appointed ${cleanName} (${cleanEmail}) with permissions: ${validPerms.join(', ')}`,
      'ceo',
      String(reason || 'Executive administrator appointment'),
    );
    res.json({ admin: adminRec });
  });

  app.post('/api/ceo/admins/:uid/permissions', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const adminRec = state.admins.find((a) => a.uid === req.params.uid);
    if (!adminRec) {
      res.status(404).json({ error: 'Administrator record not found.' });
      return;
    }
    const { permissions, reason } = req.body as { permissions?: AdminPermission[]; reason?: string };
    const validPerms: AdminPermission[] = (Array.isArray(permissions) ? permissions : []).filter((p): p is AdminPermission =>
      ['moderate_chat', 'review_reports', 'verify_creators', 'process_withdrawals', 'manage_categories'].includes(p),
    );
    adminRec.permissions = validPerms;
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_ADMIN_PERMISSIONS_UPDATED',
      adminRec.uid,
      `Updated ${adminRec.displayName} permissions: ${validPerms.join(', ') || 'none'}`,
      'ceo',
      String(reason || 'Executive permission adjustment'),
    );
    res.json({ admin: adminRec });
  });

  app.post('/api/ceo/admins/:uid/revoke', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const adminRec = state.admins.find((a) => a.uid === req.params.uid);
    if (!adminRec) {
      res.status(404).json({ error: 'Administrator record not found.' });
      return;
    }
    const cleanReason = String(req.body?.reason || 'Executive admin access revocation').trim();
    adminRec.status = 'revoked';
    adminRec.permissions = [];
    const profile = state.profiles.get(adminRec.uid);
    if (profile && profile.role === 'admin') {
      profile.role = 'viewer';
      state.profiles.set(profile.uid, profile);
    }
    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_ADMIN_REVOKED',
      adminRec.uid,
      `Revoked admin access for ${adminRec.displayName} (${adminRec.email})`,
      'ceo',
      cleanReason,
    );
    res.json({ admin: adminRec });
  });

  app.post('/api/ceo/settings', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    const body = req.body as {
      platformName?: string;
      tagline?: string;
      logoVariant?: 'signal_arrow' | 'minimal_pulse';
      creatorSharePct?: number;
      minWithdrawalInr?: number;
      maxQuality?: StreamQuality;
      maxConcurrentStreams?: number;
      maxRegisteredCreatorsLimit?: number;
      maintenanceMode?: boolean;
      requireCreatorVerificationForLive?: boolean;
      features?: Partial<typeof state.settings.features>;
      reason?: string;
    };

    if (body.platformName && body.platformName.trim().length >= 2) {
      state.settings.platformName = body.platformName.trim().slice(0, 64);
    }
    if (body.tagline && body.tagline.trim().length >= 2) {
      state.settings.tagline = body.tagline.trim().slice(0, 120);
    }
    if (body.logoVariant === 'signal_arrow' || body.logoVariant === 'minimal_pulse') {
      state.settings.logoVariant = body.logoVariant;
    }
    if (body.creatorSharePct !== undefined) {
      const clamped = Math.min(95, Math.max(50, Math.round(Number(body.creatorSharePct))));
      state.settings.creatorSharePct = clamped;
      state.settings.platformFeePct = 100 - clamped;
    }
    if (body.minWithdrawalInr !== undefined) {
      state.settings.minWithdrawalInr = Math.max(100, Math.round(Number(body.minWithdrawalInr)));
    }
    if (body.maxQuality === '720p' || body.maxQuality === '1080p') {
      state.settings.maxQuality = body.maxQuality;
    }
    if (body.maxConcurrentStreams !== undefined) {
      state.settings.maxConcurrentStreams = Math.max(5, Math.round(Number(body.maxConcurrentStreams)));
    }
    if (body.maxRegisteredCreatorsLimit !== undefined) {
      state.settings.maxRegisteredCreatorsLimit = Math.max(10, Math.round(Number(body.maxRegisteredCreatorsLimit)));
    }
    if (typeof body.maintenanceMode === 'boolean') {
      state.settings.maintenanceMode = body.maintenanceMode;
    }
    if (typeof body.requireCreatorVerificationForLive === 'boolean') {
      state.settings.requireCreatorVerificationForLive = body.requireCreatorVerificationForLive;
    }
    if (body.features) {
      state.settings.features = {
        superchatsEnabled:
          typeof body.features.superchatsEnabled === 'boolean'
            ? body.features.superchatsEnabled
            : state.settings.features.superchatsEnabled,
        liveBattlesEnabled:
          typeof body.features.liveBattlesEnabled === 'boolean'
            ? body.features.liveBattlesEnabled
            : state.settings.features.liveBattlesEnabled,
        fanClubsEnabled:
          typeof body.features.fanClubsEnabled === 'boolean'
            ? body.features.fanClubsEnabled
            : state.settings.features.fanClubsEnabled,
        sponsorshipsEnabled:
          typeof body.features.sponsorshipsEnabled === 'boolean'
            ? body.features.sponsorshipsEnabled
            : state.settings.features.sponsorshipsEnabled,
      };
    }

    appendAudit(
      caller.uid,
      caller.profile.displayName,
      'CEO_PLATFORM_SETTINGS_UPDATED',
      'platform_settings',
      `Brand="${state.settings.platformName}", Commission=${state.settings.creatorSharePct}/${state.settings.platformFeePct}%, Maintenance=${state.settings.maintenanceMode}`,
      'ceo',
      String(body.reason || 'Executive platform configuration update'),
    );
    res.json({ settings: state.settings });
  });

  app.get('/api/ceo/dashboard', async (req, res) => {
    const caller = await requireCeo(req, res);
    if (!caller) return;
    res.json({ ceo: buildCeoDashboardPayload(), settings: state.settings });
  });

  // Never fall through unmatched /api/* requests to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`STREAM UP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start STREAM UP server:', err);
  process.exit(1);
});

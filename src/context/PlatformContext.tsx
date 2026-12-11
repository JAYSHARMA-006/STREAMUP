import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
} from '../lib/firebase';
import type {
  AuditLog,
  CeoDashboardPayload,
  CreatorBattle,
  CreatorChannel,
  CreatorCollaboration,
  CreatorWallet,
  FanClub,
  InfrastructureMetrics,
  LiveChatMessage,
  LiveStream,
  ModerationReport,
  PayoutMethod,
  PlatformNotification,
  PlatformSettings,
  SponsorshipApplication,
  SponsorshipOffer,
  StreamCategory,
  StreamQuality,
  SuperchatRecord,
  TransactionRecord,
  UserProfile,
  UserRole,
  WithdrawalRequest,
} from '../types/platform';

interface BootstrapPayload {
  currentUser: UserProfile | null;
  channels: CreatorChannel[];
  streams: LiveStream[];
  categories: StreamCategory[];
  fanClubs: FanClub[];
  battles: CreatorBattle[];
  collaborations: CreatorCollaboration[];
  sponsorships: SponsorshipOffer[];
  sponsorshipApplications: SponsorshipApplication[];
  messagesByStream: Record<string, LiveChatMessage[]>;
  followingChannelIds: string[];
  joinedFanClubChannelIds: string[];
  wallet: CreatorWallet | null;
  superchats: SuperchatRecord[];
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRequest[];
  notifications: PlatformNotification[];
  settings: PlatformSettings;
  admin: {
    profiles: UserProfile[];
    reports: ModerationReport[];
    auditLogs: AuditLog[];
    infra: InfrastructureMetrics;
    allWithdrawals: WithdrawalRequest[];
    allSuperchats: SuperchatRecord[];
  } | null;
  ceo: CeoDashboardPayload | null;
  adminBootstrapRequired: boolean;
  ceoBootstrapRequired: boolean;
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface PlatformContextValue {
  loading: boolean;
  data: BootstrapPayload | null;
  token: string | null;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  refresh: () => Promise<void>;
  joinStreamRoom: (streamId: string) => void;
  sendChatMessage: (streamId: string, message: string) => void;
  signupWithEmail: (input: {
    email: string;
    password: string;
    displayName: string;
    username: string;
    role: 'viewer' | 'creator';
  }) => Promise<boolean>;
  loginWithEmail: (email: string, password: string) => Promise<boolean>;
  loginWithGoogle: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  switchDemoRole: (role: UserRole, adminPasscode?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  becomeCreator: (input: { channelName: string; category: string; description: string }) => Promise<boolean>;
  followChannel: (channelId: string) => Promise<void>;
  joinFanClub: (channelId: string) => Promise<void>;
  claimReward: (action: 'daily_checkin' | 'quiz' | 'watch_milestone') => Promise<void>;
  startStream: (input: {
    title: string;
    description: string;
    category: string;
    quality: StreamQuality;
    superchatGoalTitle: string;
    superchatGoalTargetInr: number;
  }) => Promise<LiveStream | null>;
  endStream: (streamId: string) => Promise<void>;
  updateAnnouncement: (streamId: string, announcement: string) => Promise<void>;
  updateSlowMode: (streamId: string, seconds: number) => Promise<void>;
  moderateChatUser: (streamId: string, targetUid: string, action: 'timeout' | 'block') => Promise<void>;
  sendSuperchat: (input: {
    streamId: string;
    amountInr: number;
    message: string;
    battleSide?: 'host' | 'challenger';
  }) => Promise<boolean>;
  startBattle: (streamId: string, challengerCreatorId: string, durationSeconds: number) => Promise<boolean>;
  reactToBattle: (battleId: string, side: 'host' | 'challenger') => Promise<void>;
  inviteCollaborator: (streamId: string, guestChannelId: string) => Promise<boolean>;
  respondCollaboration: (collabId: string, status: 'accepted' | 'declined' | 'ended') => Promise<void>;
  applySponsorship: (sponsorshipId: string, pitch: string) => Promise<boolean>;
  savePayoutDetails: (input: { upiId: string; bankAccountMasked: string; ifscCode?: string }) => Promise<boolean>;
  submitWithdrawal: (input: { amountInr: number; method: PayoutMethod; destination: string }) => Promise<boolean>;
  updateProfile: (input: { displayName: string; username: string; panLast4?: string }) => Promise<boolean>;
  submitReport: (input: { targetType: 'stream' | 'user' | 'message'; targetId: string; targetLabel: string; reason: string }) => Promise<boolean>;
  markAllNotificationsRead: () => Promise<void>;
  adminAction: (endpoint: string, body?: Record<string, unknown>) => Promise<boolean>;
  requestCeoMfaChallenge: (input: {
    email?: string;
    passphrase?: string;
    useGoogle?: boolean;
  }) => Promise<{
    challengeId: string;
    maskedEmail: string;
    expiresInSeconds: number;
    challengeCodePreview?: string;
  } | null>;
  verifyCeoMfaChallenge: (challengeId: string, code: string) => Promise<boolean>;
  ceoAction: (endpoint: string, body?: Record<string, unknown>, successMessage?: string) => Promise<boolean>;
  downloadCeoFinancialCsv: () => Promise<void>;
  requestLivekitToken: (streamId: string, mode: 'publish' | 'subscribe') => Promise<{
    configured: boolean;
    url: string | null;
    token: string | null;
    roomName: string;
    canPublish: boolean;
    message?: string;
  } | null>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  // Session token kept strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomRef = useRef<string | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}, overrideToken?: string | null): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      const activeToken = overrideToken !== undefined ? overrideToken : token;
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      const res = await fetch(url, { ...options, headers });
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [token],
  );

  const refresh = useCallback(
    async (overrideToken?: string | null) => {
      try {
        const payload = await apiFetch<BootstrapPayload>('/api/bootstrap', {}, overrideToken);
        setData(payload);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to load STREAM UP data.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, notify],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Real-time WebSocket connection
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (activeRoomRef.current) {
          ws.send(
            JSON.stringify({
              event: 'room:join',
              payload: { streamId: activeRoomRef.current, uid: data?.currentUser?.uid || null },
            }),
          );
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { event: string; payload: Record<string, unknown> };
          if (msg.event === 'chat:message') {
            const chatMsg = msg.payload as unknown as LiveChatMessage;
            setData((prev) => {
              if (!prev) return prev;
              const existing = prev.messagesByStream[chatMsg.streamId] || [];
              if (existing.some((m) => m.id === chatMsg.id)) return prev;
              return {
                ...prev,
                messagesByStream: {
                  ...prev.messagesByStream,
                  [chatMsg.streamId]: [...existing, chatMsg],
                },
              };
            });
          } else if (msg.event === 'chat:error') {
            notify(String(msg.payload.error || 'Message rejected'), 'error');
          } else if (msg.event === 'viewer:count') {
            const streamId = String(msg.payload.streamId || '');
            const viewerCount = Number(msg.payload.viewerCount || 0);
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                streams: prev.streams.map((s) => (s.id === streamId ? { ...s, viewerCount } : s)),
              };
            });
          } else if (msg.event === 'superchat:verified') {
            const sc = msg.payload.superchat as unknown as SuperchatRecord;
            const goalCurrentInr = Number(msg.payload.goalCurrentInr || 0);
            const goalSupporters = Number(msg.payload.goalSupporters || 0);
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                streams: prev.streams.map((s) =>
                  s.id === sc.streamId
                    ? { ...s, superchatGoalCurrentInr: goalCurrentInr, superchatGoalSupporters: goalSupporters }
                    : s,
                ),
              };
            });
          } else if (msg.event === 'battle:updated') {
            const updatedBattle = msg.payload as unknown as CreatorBattle;
            setData((prev) => {
              if (!prev) return prev;
              const exists = prev.battles.some((b) => b.id === updatedBattle.id);
              return {
                ...prev,
                battles: exists
                  ? prev.battles.map((b) => (b.id === updatedBattle.id ? updatedBattle : b))
                  : [updatedBattle, ...prev.battles],
              };
            });
          } else if (msg.event === 'stream:announcement') {
            const streamId = String(msg.payload.streamId || '');
            const announcement = String(msg.payload.announcement || '');
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                streams: prev.streams.map((s) => (s.id === streamId ? { ...s, pinnedAnnouncement: announcement } : s)),
              };
            });
          } else if (msg.event === 'stream:slowmode') {
            const streamId = String(msg.payload.streamId || '');
            const slowModeSeconds = Number(msg.payload.slowModeSeconds || 0);
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                streams: prev.streams.map((s) => (s.id === streamId ? { ...s, slowModeSeconds } : s)),
              };
            });
          } else if (msg.event === 'stream:ended') {
            const streamId = String(msg.payload.streamId || '');
            setData((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                streams: prev.streams.map((s) => (s.id === streamId ? { ...s, status: 'ended', viewerCount: 0 } : s)),
              };
            });
          } else if (msg.event === 'stream:started') {
            const newStream = msg.payload as unknown as LiveStream;
            setData((prev) => {
              if (!prev) return prev;
              if (prev.streams.some((s) => s.id === newStream.id)) return prev;
              return { ...prev, streams: [newStream, ...prev.streams] };
            });
          } else if (msg.event === 'notification:new') {
            const notif = msg.payload as unknown as PlatformNotification;
            setData((prev) => {
              if (!prev) return prev;
              return { ...prev, notifications: [notif, ...prev.notifications] };
            });
            notify(notif.title, 'info');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [data?.currentUser?.uid, notify]);

  const joinStreamRoom = useCallback(
    (streamId: string) => {
      activeRoomRef.current = streamId;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            event: 'room:join',
            payload: { streamId, uid: data?.currentUser?.uid || null },
          }),
        );
      }
    },
    [data?.currentUser?.uid],
  );

  const sendChatMessage = useCallback(
    (streamId: string, message: string) => {
      if (!token) {
        notify('Please sign in to chat during a live stream.', 'error');
        return;
      }
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            event: 'chat:send',
            payload: { streamId, token, message },
          }),
        );
      } else {
        notify('Live chat connection is reconnecting. Please try again.', 'error');
      }
    },
    [notify, token],
  );

  const signupWithEmail = useCallback(
    async (input: { email: string; password: string; displayName: string; username: string; role: 'viewer' | 'creator' }) => {
      try {
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        setToken(res.token);
        await refresh(res.token);
        notify(`Welcome to STREAM UP, ${res.profile.displayName}!`, 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Signup failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setToken(res.token);
        await refresh(res.token);
        notify(`Signed in as ${res.profile.displayName}`, 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Login failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const res = await apiFetch<{ token: string; profile: UserProfile }>(
        '/api/auth/sync-firebase',
        { method: 'POST' },
        idToken,
      );
      setToken(res.token);
      await refresh(res.token);
      notify(`Signed in with Google as ${res.profile.displayName}`, 'success');
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in failed.', 'error');
      return false;
    }
  }, [apiFetch, notify, refresh]);

  const requestPasswordReset = useCallback(
    async (email: string) => {
      try {
        await sendPasswordResetEmail(auth, email);
        notify(`Password reset instructions sent to ${email}`, 'success');
        return true;
      } catch {
        notify(`If an account exists for ${email}, password reset instructions have been queued.`, 'info');
        return true;
      }
    },
    [notify],
  );

  const switchDemoRole = useCallback(
    async (role: UserRole, adminPasscode?: string) => {
      try {
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/demo-session', {
          method: 'POST',
          body: JSON.stringify({ role, passcode: adminPasscode }),
        });
        setToken(res.token);
        await refresh(res.token);
        notify(`Active workspace: ${res.profile.displayName} (${res.profile.role})`, 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to switch role.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const logout = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
    } catch {
      // ignore if not signed into Firebase popup
    }
    setToken(null);
    await refresh(null);
    notify('Signed out of STREAM UP.', 'info');
  }, [notify, refresh]);

  const becomeCreator = useCallback(
    async (input: { channelName: string; category: string; description: string }) => {
      try {
        const res = await apiFetch<{ token: string }>('/api/auth/become-creator', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        setToken(res.token);
        await refresh(res.token);
        notify('Creator channel activated! You can now go LIVE.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not activate creator channel.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const followChannel = useCallback(
    async (channelId: string) => {
      try {
        const res = await apiFetch<{ following: boolean }>(`/api/channels/${channelId}/follow`, { method: 'POST' });
        await refresh();
        notify(res.following ? 'Following creator channel!' : 'Unfollowed creator channel.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Sign in to follow creators.', 'error');
      }
    },
    [apiFetch, notify, refresh],
  );

  const joinFanClub = useCallback(
    async (channelId: string) => {
      try {
        await apiFetch(`/api/fan-clubs/${channelId}/join`, { method: 'POST' });
        await refresh();
        notify('Welcome to the Fan Club! Badge unlocked in live chat.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not join Fan Club.', 'error');
      }
    },
    [apiFetch, notify, refresh],
  );

  const claimReward = useCallback(
    async (action: 'daily_checkin' | 'quiz' | 'watch_milestone') => {
      try {
        const res = await apiFetch<{ pointsAdded: number }>('/api/rewards/claim', {
          method: 'POST',
          body: JSON.stringify({ action }),
        });
        await refresh();
        notify(`+${res.pointsAdded} Stream Reward points earned!`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Sign in to claim Stream Rewards.', 'error');
      }
    },
    [apiFetch, notify, refresh],
  );

  const startStream = useCallback(
    async (input: {
      title: string;
      description: string;
      category: string;
      quality: StreamQuality;
      superchatGoalTitle: string;
      superchatGoalTargetInr: number;
    }) => {
      try {
        const res = await apiFetch<{ stream: LiveStream }>('/api/streams/start', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        await refresh();
        notify('You are now LIVE on STREAM UP!', 'success');
        return res.stream;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to start broadcast.', 'error');
        return null;
      }
    },
    [apiFetch, notify, refresh],
  );

  const endStream = useCallback(
    async (streamId: string) => {
      try {
        await apiFetch(`/api/streams/${streamId}/end`, { method: 'POST' });
        await refresh();
        notify('Live session ended cleanly. No permanent video stored.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to end stream.', 'error');
      }
    },
    [apiFetch, notify, refresh],
  );

  const updateAnnouncement = useCallback(
    async (streamId: string, announcement: string) => {
      try {
        await apiFetch(`/api/streams/${streamId}/announcement`, {
          method: 'POST',
          body: JSON.stringify({ announcement }),
        });
        notify('Creator announcement pinned to live chat.', 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to pin announcement.', 'error');
      }
    },
    [apiFetch, notify],
  );

  const updateSlowMode = useCallback(
    async (streamId: string, seconds: number) => {
      try {
        await apiFetch(`/api/streams/${streamId}/slowmode`, {
          method: 'POST',
          body: JSON.stringify({ seconds }),
        });
        notify(seconds > 0 ? `Slow mode enabled (${seconds}s).` : 'Slow mode disabled.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to update slow mode.', 'error');
      }
    },
    [apiFetch, notify],
  );

  const moderateChatUser = useCallback(
    async (streamId: string, targetUid: string, action: 'timeout' | 'block') => {
      try {
        await apiFetch(`/api/streams/${streamId}/moderate`, {
          method: 'POST',
          body: JSON.stringify({ targetUid, action }),
        });
        notify(action === 'block' ? 'User blocked from chat.' : 'User timed out for 60s.', 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Moderation failed.', 'error');
      }
    },
    [apiFetch, notify],
  );

  const sendSuperchat = useCallback(
    async (input: { streamId: string; amountInr: number; message: string; battleSide?: 'host' | 'challenger' }) => {
      try {
        const order = await apiFetch<{
          orderId: string;
          amountPaise: number;
          razorpayKeyId: string | null;
          liveMode: boolean;
          sandboxPaymentId?: string;
          sandboxSignature?: string;
        }>('/api/payments/razorpay/create-order', {
          method: 'POST',
          body: JSON.stringify(input),
        });

        if (order.liveMode && order.razorpayKeyId && (window as unknown as { Razorpay?: unknown }).Razorpay) {
          // Open real Razorpay checkout if SDK script is loaded & live keys configured
          const Rzp = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
          await new Promise<void>((resolve, reject) => {
            const instance = new Rzp({
              key: order.razorpayKeyId,
              amount: order.amountPaise,
              currency: 'INR',
              name: 'STREAM UP',
              description: 'Live Creator Superchat',
              order_id: order.orderId,
              handler: async (resp: {
                razorpay_order_id: string;
                razorpay_payment_id: string;
                razorpay_signature: string;
              }) => {
                try {
                  await apiFetch('/api/payments/razorpay/verify', {
                    method: 'POST',
                    body: JSON.stringify(resp),
                  });
                  resolve();
                } catch (e) {
                  reject(e);
                }
              },
            });
            instance.open();
          });
        } else {
          // Verify using server-issued Razorpay sandbox order signature
          await apiFetch('/api/payments/razorpay/verify', {
            method: 'POST',
            body: JSON.stringify({
              razorpay_order_id: order.orderId,
              razorpay_payment_id: order.sandboxPaymentId,
              razorpay_signature: order.sandboxSignature,
            }),
          });
        }
        await refresh();
        notify(`Verified ₹${input.amountInr} Superchat sent!`, 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Superchat payment failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const startBattle = useCallback(
    async (streamId: string, challengerCreatorId: string, durationSeconds: number) => {
      try {
        await apiFetch('/api/battles/start', {
          method: 'POST',
          body: JSON.stringify({ streamId, challengerCreatorId, durationSeconds }),
        });
        await refresh();
        notify('Live Battle Mode started!', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to start battle.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const reactToBattle = useCallback(
    async (battleId: string, side: 'host' | 'challenger') => {
      try {
        await apiFetch(`/api/battles/${battleId}/react`, {
          method: 'POST',
          body: JSON.stringify({ side }),
        });
      } catch {
        // silent reaction error
      }
    },
    [apiFetch],
  );

  const inviteCollaborator = useCallback(
    async (streamId: string, guestChannelId: string) => {
      try {
        await apiFetch('/api/collaborations/invite', {
          method: 'POST',
          body: JSON.stringify({ streamId, guestChannelId }),
        });
        await refresh();
        notify('Collaboration invite sent!', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to send invite.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const respondCollaboration = useCallback(
    async (collabId: string, status: 'accepted' | 'declined' | 'ended') => {
      try {
        await apiFetch(`/api/collaborations/${collabId}/respond`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        await refresh();
        notify(`Collaboration ${status}.`, 'info');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to update collaboration.', 'error');
      }
    },
    [apiFetch, notify, refresh],
  );

  const applySponsorship = useCallback(
    async (sponsorshipId: string, pitch: string) => {
      try {
        await apiFetch('/api/sponsorships/apply', {
          method: 'POST',
          body: JSON.stringify({ sponsorshipId, pitch }),
        });
        await refresh();
        notify('Sponsorship application submitted!', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Application failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const savePayoutDetails = useCallback(
    async (input: { upiId: string; bankAccountMasked: string; ifscCode?: string }) => {
      try {
        await apiFetch('/api/wallet/payout-details', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        await refresh();
        notify('Payout details saved.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to save payout details.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const submitWithdrawal = useCallback(
    async (input: { amountInr: number; method: PayoutMethod; destination: string }) => {
      try {
        await apiFetch('/api/wallet/withdraw', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        await refresh();
        notify('Withdrawal request submitted for payout.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Withdrawal request failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const updateProfile = useCallback(
    async (input: { displayName: string; username: string; panLast4?: string }) => {
      try {
        await apiFetch('/api/profile/update', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        await refresh();
        notify('Profile settings updated.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Profile update failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const submitReport = useCallback(
    async (input: { targetType: 'stream' | 'user' | 'message'; targetId: string; targetLabel: string; reason: string }) => {
      try {
        await apiFetch('/api/reports', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        notify('Safety report submitted for moderation review.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to submit report.', 'error');
        return false;
      }
    },
    [apiFetch, notify],
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await refresh();
    } catch {
      // ignore
    }
  }, [apiFetch, refresh]);

  const adminAction = useCallback(
    async (endpoint: string, body?: Record<string, unknown>) => {
      try {
        await apiFetch(endpoint, {
          method: 'POST',
          body: body ? JSON.stringify(body) : undefined,
        });
        await refresh();
        notify('Platform governance action applied.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Admin action failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const requestCeoMfaChallenge = useCallback(
    async (input: { email?: string; passphrase?: string; useGoogle?: boolean }) => {
      try {
        let overrideIdToken: string | null = null;
        if (input.useGoogle) {
          const cred = await signInWithPopup(auth, googleProvider);
          overrideIdToken = await cred.user.getIdToken();
        }
        const res = await apiFetch<{
          challengeId: string;
          maskedEmail: string;
          expiresInSeconds: number;
          challengeCodePreview?: string;
        }>(
          '/api/ceo/auth/challenge',
          {
            method: 'POST',
            body: JSON.stringify({
              email: input.email,
              passphrase: input.passphrase,
            }),
          },
          overrideIdToken,
        );
        notify(`MFA verification code dispatched to ${res.maskedEmail}`, 'info');
        return res;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'CEO authentication challenge failed.', 'error');
        return null;
      }
    },
    [apiFetch, notify],
  );

  const verifyCeoMfaChallenge = useCallback(
    async (challengeId: string, code: string) => {
      try {
        const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/ceo/auth/verify', {
          method: 'POST',
          body: JSON.stringify({ challengeId, code }),
        });
        setToken(res.token);
        await refresh(res.token);
        notify(`Executive clearance granted: ${res.profile.displayName}`, 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Invalid MFA verification code.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const ceoAction = useCallback(
    async (endpoint: string, body?: Record<string, unknown>, successMessage?: string) => {
      try {
        const res = await apiFetch<{ selfRevoked?: boolean }>(endpoint, {
          method: 'POST',
          body: body ? JSON.stringify(body) : undefined,
        });
        if (res.selfRevoked) {
          setToken(null);
          await refresh(null);
          notify('Active CEO session revoked.', 'info');
          return true;
        }
        await refresh();
        notify(successMessage || 'Executive command executed and logged.', 'success');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'CEO action failed.', 'error');
        return false;
      }
    },
    [apiFetch, notify, refresh],
  );

  const downloadCeoFinancialCsv = useCallback(async () => {
    try {
      const headers = new Headers();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch('/api/ceo/financials/export.csv', { headers });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'CSV export failed.');
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `streamup-ceo-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await refresh();
      notify('Financial CSV report exported.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to export financial CSV.', 'error');
    }
  }, [notify, refresh, token]);

  const requestLivekitToken = useCallback(
    async (streamId: string, mode: 'publish' | 'subscribe') => {
      try {
        return await apiFetch<{
          configured: boolean;
          url: string | null;
          token: string | null;
          roomName: string;
          canPublish: boolean;
          message?: string;
        }>('/api/livekit/token', {
          method: 'POST',
          body: JSON.stringify({ streamId, mode }),
        });
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not fetch LiveKit room token.', 'error');
        return null;
      }
    },
    [apiFetch, notify],
  );

  const value = useMemo<PlatformContextValue>(
    () => ({
      loading,
      data,
      token,
      toasts,
      dismissToast,
      notify,
      refresh: () => refresh(),
      joinStreamRoom,
      sendChatMessage,
      signupWithEmail,
      loginWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      switchDemoRole,
      logout,
      becomeCreator,
      followChannel,
      joinFanClub,
      claimReward,
      startStream,
      endStream,
      updateAnnouncement,
      updateSlowMode,
      moderateChatUser,
      sendSuperchat,
      startBattle,
      reactToBattle,
      inviteCollaborator,
      respondCollaboration,
      applySponsorship,
      savePayoutDetails,
      submitWithdrawal,
      updateProfile,
      submitReport,
      markAllNotificationsRead,
      adminAction,
      requestCeoMfaChallenge,
      verifyCeoMfaChallenge,
      ceoAction,
      downloadCeoFinancialCsv,
      requestLivekitToken,
    }),
    [
      loading,
      data,
      token,
      toasts,
      dismissToast,
      notify,
      refresh,
      joinStreamRoom,
      sendChatMessage,
      signupWithEmail,
      loginWithEmail,
      loginWithGoogle,
      requestPasswordReset,
      switchDemoRole,
      logout,
      becomeCreator,
      followChannel,
      joinFanClub,
      claimReward,
      startStream,
      endStream,
      updateAnnouncement,
      updateSlowMode,
      moderateChatUser,
      sendSuperchat,
      startBattle,
      reactToBattle,
      inviteCollaborator,
      respondCollaboration,
      applySponsorship,
      savePayoutDetails,
      submitWithdrawal,
      updateProfile,
      submitReport,
      markAllNotificationsRead,
      adminAction,
      requestCeoMfaChallenge,
      verifyCeoMfaChallenge,
      ceoAction,
      downloadCeoFinancialCsv,
      requestLivekitToken,
    ],
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}

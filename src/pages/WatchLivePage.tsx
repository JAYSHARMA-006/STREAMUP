import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Clock,
  Flag,
  Heart,
  IndianRupee,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LiveVideoStage } from '../components/LiveVideoStage';
import { computeGoalProgress, formatCompactCount, formatInr } from '../utils/platformLogic';

interface WatchLivePageProps {
  streamId: string;
  navigate: (path: string) => void;
}

const SUPERCHAT_PRESETS = [50, 100, 250, 500, 1000];
const CHAT_EMOJIS = ['🔥', '🎯', '⚡', '👏', '❤️', '🎵'];

export function WatchLivePage({ streamId, navigate }: WatchLivePageProps) {
  const {
    data,
    joinStreamRoom,
    sendChatMessage,
    sendSuperchat,
    followChannel,
    joinFanClub,
    reactToBattle,
    moderateChatUser,
    submitReport,
    notify,
  } = usePlatform();

  const [chatInput, setChatInput] = useState('');
  const [superchatOpen, setSuperchatOpen] = useState(false);
  const [scAmount, setScAmount] = useState(100);
  const [scMessage, setScMessage] = useState('');
  const [battleSide, setBattleSide] = useState<'host' | 'challenger'>('host');
  const [sendingSc, setSendingSc] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  const stream = useMemo(() => data?.streams.find((s) => s.id === streamId) || null, [data?.streams, streamId]);
  const channel = useMemo(
    () => (stream ? data?.channels.find((c) => c.id === stream.channelId) || null : null),
    [data?.channels, stream],
  );
  const messages = data?.messagesByStream[streamId] || [];
  const activeBattle = useMemo(
    () => data?.battles.find((b) => b.streamId === streamId) || null,
    [data?.battles, streamId],
  );
  const fanClub = useMemo(
    () => (stream ? data?.fanClubs.find((f) => f.channelId === stream.channelId) || null : null),
    [data?.fanClubs, stream],
  );
  const acceptedCollab = useMemo(
    () => data?.collaborations.find((c) => c.streamId === streamId && c.status === 'accepted') || null,
    [data?.collaborations, streamId],
  );

  const isFollowing = channel ? (data?.followingChannelIds || []).includes(channel.id) : false;
  const isFanMember = channel ? (data?.joinedFanClubChannelIds || []).includes(channel.id) : false;
  const isOwnerOrAdmin =
    Boolean(data?.currentUser) &&
    (data?.currentUser?.uid === stream?.creatorId || data?.currentUser?.role === 'admin');

  useEffect(() => {
    if (streamId) {
      joinStreamRoom(streamId);
    }
  }, [joinStreamRoom, streamId]);

  useEffect(() => {
    if (!activeBattle || activeBattle.status !== 'active') return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeBattle]);

  if (!stream) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Live broadcast not found or ended</h1>
        <p className="text-sm text-neutral-400">
          STREAM UP is a live-only platform — ended streams are never archived as permanent VODs.
        </p>
        <button
          type="button"
          onClick={() => navigate('/explore')}
          className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Explore Active LIVE Streams
        </button>
      </div>
    );
  }

  const goal = computeGoalProgress(stream.superchatGoalCurrentInr, stream.superchatGoalTargetInr);

  const battleRemainingSec = activeBattle
    ? Math.max(0, Math.floor((Date.parse(activeBattle.endsAt) - nowMs) / 1000))
    : 0;
  const battleMins = Math.floor(battleRemainingSec / 60);
  const battleSecs = battleRemainingSec % 60;

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(stream.id, chatInput);
    setChatInput('');
  };

  const handleSuperchatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingSc(true);
    try {
      const ok = await sendSuperchat({
        streamId: stream.id,
        amountInr: scAmount,
        message: scMessage,
        battleSide: activeBattle?.status === 'active' ? battleSide : undefined,
      });
      if (ok) {
        setScMessage('');
        setSuperchatOpen(false);
      }
    } finally {
      setSendingSc(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/watch/${stream.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('Live stream link copied to clipboard!', 'success');
    } catch {
      notify(`Share URL: ${shareUrl}`, 'info');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await submitReport({
      targetType: 'stream',
      targetId: stream.id,
      targetLabel: stream.title,
      reason: reportReason,
    });
    if (ok) {
      setReportReason('');
      setReportOpen(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Video Player + Battle Scoreboard + Goal + Creator Info */}
        <div className="lg:col-span-8 space-y-5">
          <LiveVideoStage
            stream={stream}
            mode="subscribe"
            battle={activeBattle}
            coHostName={acceptedCollab?.guestName || null}
            onReactBattle={activeBattle ? (side) => void reactToBattle(activeBattle.id, side) : undefined}
          />

          {/* Live Battle Scoreboard Banner */}
          {activeBattle && (
            <div className="rounded-xl border border-[#FF5A1F]/40 bg-[#121218] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Swords className="h-4 w-4 text-[#FF5A1F]" />
                  <span>
                    {activeBattle.status === 'active'
                      ? 'LIVE BATTLE MODE — Superchat Scoreboard'
                      : `Battle Complete · Winner: ${activeBattle.winnerName || 'Draw'}`}
                  </span>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#FF5A1F] flex items-center gap-1">
                  {activeBattle.status === 'active' ? (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      {String(battleMins).padStart(2, '0')}:{String(battleSecs).padStart(2, '0')} remaining
                    </>
                  ) : (
                    <>
                      <Trophy className="h-3.5 w-3.5" />
                      Final Result
                    </>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-[#0A0A0E] p-3 border border-white/10">
                  <p className="text-neutral-400">{activeBattle.hostName}</p>
                  <p className="text-lg font-bold text-white font-mono-tabular mt-0.5">
                    {formatInr(activeBattle.hostScoreInr)}
                  </p>
                </div>
                <div className="rounded-lg bg-[#0A0A0E] p-3 border border-white/10 text-right">
                  <p className="text-neutral-400">{activeBattle.challengerName}</p>
                  <p className="text-lg font-bold text-amber-400 font-mono-tabular mt-0.5">
                    {formatInr(activeBattle.challengerScoreInr)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Stream Header & Actions */}
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-bold text-white">{stream.title}</h1>
                <p className="text-xs text-neutral-400">
                  {stream.category} · {stream.quality} · Live-Only Broadcast (Not Recorded)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#181820] px-3 py-2 text-xs font-semibold text-neutral-200 hover:border-white/25"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#181820] px-3 py-2 text-xs font-semibold text-neutral-300 hover:border-white/25"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>Report</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10">
              <div className="flex items-center gap-3">
                <img
                  src={stream.creatorAvatar}
                  alt={stream.creatorName}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 rounded-full object-cover border border-white/10"
                />
                <div>
                  <button
                    type="button"
                    onClick={() => navigate(`/channel/${stream.creatorUsername}`)}
                    className="text-sm font-bold text-white hover:text-[#FF5A1F]"
                  >
                    {channel?.name || stream.creatorName}
                  </button>
                  <p className="text-xs text-neutral-400 tabular-nums">
                    @{stream.creatorUsername} · {formatCompactCount(channel?.followersCount || 0)} followers
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {channel && (
                  <button
                    type="button"
                    onClick={() => void followChannel(channel.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                      isFollowing
                        ? 'border border-white/15 bg-white/5 text-white'
                        : 'bg-white text-black hover:bg-neutral-200'
                    }`}
                  >
                    <Heart className="h-3.5 w-3.5" />
                    <span>{isFollowing ? 'Following' : 'Follow'}</span>
                  </button>
                )}

                {fanClub && (
                  <button
                    type="button"
                    onClick={() => void joinFanClub(fanClub.channelId)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                      isFanMember
                        ? 'border border-[#FF5A1F]/40 bg-[#FF5A1F]/15 text-[#FF5A1F]'
                        : 'border border-white/15 bg-[#181820] text-white hover:border-[#FF5A1F]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{isFanMember ? `${fanClub.badgeLabel} Member` : `Join Fan Club (₹${fanClub.monthlyPriceInr}/mo)`}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSuperchatOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                >
                  <IndianRupee className="h-3.5 w-3.5" />
                  <span>Send Superchat</span>
                </button>
              </div>
            </div>

            <p className="text-sm text-neutral-300 leading-relaxed">{stream.description}</p>
          </div>

          {/* Superchat Goal Widget */}
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#FF5A1F]">Superchat Goal</p>
                <h2 className="text-base font-bold text-white">{stream.superchatGoalTitle}</h2>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-white font-mono-tabular">
                  {formatInr(stream.superchatGoalCurrentInr)} / {formatInr(stream.superchatGoalTargetInr)}
                </p>
                <p className="text-xs text-neutral-400 tabular-nums">
                  {goal.percent}% funded · {stream.superchatGoalSupporters} supporters
                </p>
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#FF5A1F] rounded-full transition-all duration-300"
                style={{ width: `${goal.percent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: Real-time Live Chat + Superchat Trigger */}
        <aside className="lg:col-span-4 rounded-xl border border-white/10 bg-[#101014] flex flex-col h-[640px] lg:sticky lg:top-20">
          <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Live Chat</h2>
              <p className="text-[11px] text-neutral-400">
                {stream.slowModeSeconds > 0 ? `Slow mode: ${stream.slowModeSeconds}s` : 'Real-time WebSocket stream chat'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSuperchatOpen(true)}
              className="rounded-lg bg-[#FF5A1F]/15 border border-[#FF5A1F]/40 px-3 py-1.5 text-xs font-semibold text-[#FF5A1F] hover:bg-[#FF5A1F] hover:text-white transition-colors"
            >
              Superchat
            </button>
          </div>

          {stream.pinnedAnnouncement && (
            <div className="border-b border-white/10 bg-[#16161C] px-4 py-2.5 text-xs text-neutral-200">
              <span className="font-semibold text-[#FF5A1F]">Pinned: </span>
              {stream.pinnedAnnouncement}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3" data-testid="live-chat-feed">
            {messages.length === 0 ? (
              <p className="text-xs text-neutral-500 text-center py-8">
                No messages yet. Say hello to {stream.creatorName}!
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg p-2.5 text-xs ${
                    msg.isSuperchat
                      ? 'border border-[#FF5A1F]/60 bg-[#FF5A1F]/15 text-white'
                      : 'bg-[#15151B] text-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-white truncate">{msg.senderName}</span>
                      {msg.fanBadge && (
                        <span className="text-[10px] font-semibold text-[#FF5A1F]">· {msg.fanBadge}</span>
                      )}
                      {msg.isSuperchat && msg.superchatAmountInr && (
                        <span className="ml-1 font-mono-tabular font-bold text-[#FF5A1F]">
                          {formatInr(msg.superchatAmountInr)}
                        </span>
                      )}
                    </div>
                    {isOwnerOrAdmin && msg.senderId !== data?.currentUser?.uid && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void moderateChatUser(stream.id, msg.senderId, 'timeout')}
                          aria-label={`Timeout ${msg.senderName}`}
                          title="Timeout 60s"
                          className="p-1 text-neutral-400 hover:text-amber-400"
                        >
                          <Clock className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void moderateChatUser(stream.id, msg.senderId, 'block')}
                          aria-label={`Block ${msg.senderName}`}
                          title="Block user"
                          className="p-1 text-neutral-400 hover:text-red-400"
                        >
                          <Ban className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="mt-1 text-neutral-200 break-words">{msg.message}</p>
                </div>
              ))
            )}
          </div>

          {/* Emoji strip & Chat Input */}
          <form onSubmit={handleSendChat} className="border-t border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setChatInput((prev) => `${prev}${emoji}`)}
                  className="rounded px-2 py-1 text-xs bg-[#181820] hover:bg-white/10 transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={data?.currentUser ? 'Send a live message...' : 'Sign in to chat...'}
                aria-label="Live chat message"
                maxLength={500}
                className="flex-1 rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-[#FF5A1F] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send chat message"
                className="inline-flex items-center justify-center rounded-lg bg-[#FF5A1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </aside>
      </div>

      {/* Superchat Payment Modal */}
      {superchatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="superchat-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#101014] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 id="superchat-modal-title" className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FF5A1F]" />
                <span>Send Verified Superchat</span>
              </h2>
              <button
                type="button"
                onClick={() => setSuperchatOpen(false)}
                className="text-xs text-neutral-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSuperchatSubmit} className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-neutral-300 mb-2">Select INR Amount</span>
                <div className="grid grid-cols-5 gap-2">
                  {SUPERCHAT_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setScAmount(amt)}
                      className={`rounded-lg py-2 text-xs font-bold font-mono-tabular transition-colors ${
                        scAmount === amt
                          ? 'bg-[#FF5A1F] text-white'
                          : 'border border-white/10 bg-[#181820] text-neutral-300 hover:border-white/25'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
                <div className="mt-2">
                  <label htmlFor="sc-custom-amt" className="sr-only">
                    Custom Superchat amount
                  </label>
                  <input
                    id="sc-custom-amt"
                    type="number"
                    min={20}
                    max={50000}
                    value={scAmount}
                    onChange={(e) => setScAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs font-mono-tabular text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                </div>
              </div>

              {activeBattle?.status === 'active' && (
                <div>
                  <span className="block text-xs font-medium text-neutral-300 mb-1.5">Boost Live Battle Side</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBattleSide('host')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        battleSide === 'host'
                          ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-white'
                          : 'border-white/10 text-neutral-400'
                      }`}
                    >
                      {activeBattle.hostName}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBattleSide('challenger')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        battleSide === 'challenger'
                          ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-white'
                          : 'border-white/10 text-neutral-400'
                      }`}
                    >
                      {activeBattle.challengerName}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="sc-message" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Highlighted Message
                </label>
                <textarea
                  id="sc-message"
                  required
                  rows={3}
                  maxLength={300}
                  value={scMessage}
                  onChange={(e) => setScMessage(e.target.value)}
                  placeholder="Write a message to pin in live chat..."
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>

              <div className="rounded-lg bg-[#08080A] border border-white/10 p-3 text-xs text-neutral-400 flex items-center justify-between">
                <span>
                  Creator receives {data?.settings.creatorSharePct ?? 85}% (
                  {formatInr(Math.round((scAmount * (data?.settings.creatorSharePct ?? 85)) / 100))})
                </span>
                <span className="text-neutral-300 font-medium">Razorpay Verified</span>
              </div>

              <button
                type="submit"
                disabled={sendingSc}
                className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A] disabled:opacity-50"
              >
                {sendingSc ? 'Verifying Payment...' : `Pay & Send ₹${scAmount} Superchat`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Safety Report Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#101014] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="report-modal-title" className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#FF5A1F]" />
                <span>Report Stream or Safety Issue</span>
              </h2>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-xs text-neutral-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleReportSubmit} className="space-y-4">
              <textarea
                required
                minLength={5}
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Describe the guideline or copyright issue..."
                aria-label="Report reason"
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A]"
              >
                Submit Report
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

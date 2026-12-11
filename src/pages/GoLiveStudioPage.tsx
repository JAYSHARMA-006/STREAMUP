import React, { useMemo, useState } from 'react';
import { Megaphone, Radio, ShieldCheck, Square, Swords, Users } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LiveVideoStage } from '../components/LiveVideoStage';
import type { StreamQuality } from '../types/platform';
import { formatInr } from '../utils/platformLogic';

interface GoLiveStudioPageProps {
  navigate: (path: string) => void;
}

export function GoLiveStudioPage({ navigate }: GoLiveStudioPageProps) {
  const {
    data,
    startStream,
    endStream,
    updateAnnouncement,
    updateSlowMode,
    startBattle,
    inviteCollaborator,
    respondCollaboration,
  } = usePlatform();

  const user = data?.currentUser || null;
  const activeStream = useMemo(
    () => (user ? data?.streams.find((s) => s.creatorId === user.uid && s.status === 'live') || null : null),
    [data?.streams, user],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Gaming');
  const [quality, setQuality] = useState<StreamQuality>('720p');
  const [goalTitle, setGoalTitle] = useState('Studio Microphone Upgrade');
  const [goalTarget, setGoalTarget] = useState(15000);
  const [starting, setStarting] = useState(false);

  const [announcementInput, setAnnouncementInput] = useState('');
  const [battleOpponentId, setBattleOpponentId] = useState('creator-kavya');
  const [collabChannelId, setCollabChannelId] = useState('ch-vikram');

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Go LIVE Studio</h1>
        <p className="text-sm text-neutral-400">Sign in as a creator to launch your live broadcast via LiveKit WebRTC.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In to Broadcast
        </button>
      </div>
    );
  }

  if (user.role === 'viewer') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Activate Creator Channel First</h1>
        <p className="text-sm text-neutral-400">
          Complete quick creator onboarding on your dashboard to unlock Go LIVE Studio.
        </p>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Creator Onboarding
        </button>
      </div>
    );
  }

  const otherChannels = (data?.channels || []).filter((c) => c.ownerId !== user.uid);
  const myBattle = activeStream ? data?.battles.find((b) => b.streamId === activeStream.id) || null : null;
  const incomingCollabs = (data?.collaborations || []).filter((c) => c.guestId === user.uid && c.status === 'invited');

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setStarting(true);
    try {
      await startStream({
        title,
        description,
        category,
        quality,
        superchatGoalTitle: goalTitle,
        superchatGoalTargetInr: goalTarget,
      });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Go LIVE Studio</h1>
          <p className="text-sm text-neutral-400 mt-1">
            LiveKit Cloud WebRTC transmission · Zero permanent video recording · Instant Superchat integration
          </p>
        </div>
        {activeStream && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/watch/${activeStream.id}`)}
              className="rounded-lg border border-white/15 bg-[#101014] px-4 py-2 text-xs font-semibold text-white hover:border-white/30"
            >
              Open Public Watch Room
            </button>
            <button
              type="button"
              onClick={() => void endStream(activeStream.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
            >
              <Square className="h-3.5 w-3.5" />
              <span>End Stream</span>
            </button>
          </div>
        )}
      </div>

      {/* Incoming Collaboration Invites */}
      {incomingCollabs.length > 0 && (
        <div className="rounded-xl border border-[#FF5A1F]/40 bg-[#121218] p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#FF5A1F]">Creator Collaboration Invite</p>
            <p className="text-sm font-medium text-white">
              {incomingCollabs[0].hostName} invited you to co-host "{incomingCollabs[0].streamTitle}"
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void respondCollaboration(incomingCollabs[0].id, 'accepted')}
              className="rounded-lg bg-[#FF5A1F] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Accept Co-Host
            </button>
            <button
              type="button"
              onClick={() => void respondCollaboration(incomingCollabs[0].id, 'declined')}
              className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-neutral-300"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {!activeStream ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleGoLive}
            className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-5"
          >
            <h2 className="text-lg font-bold text-white">Configure Live Broadcast</h2>

            <div>
              <label htmlFor="studio-title" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Stream Title
              </label>
              <input
                id="studio-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Evening Coding & Live Architecture Q&A"
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="studio-desc" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Description
              </label>
              <textarea
                id="studio-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what viewers can expect in this live session..."
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="studio-cat" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Category
                </label>
                <select
                  id="studio-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                >
                  {(data?.categories || []).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="studio-quality" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Broadcast Quality
                </label>
                <select
                  id="studio-quality"
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as StreamQuality)}
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                >
                  <option value="480p">480p (Low Bandwidth)</option>
                  <option value="720p">720p HD (Recommended)</option>
                  <option value="1080p">1080p Full HD</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div>
                <label htmlFor="studio-goal-title" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Superchat Goal Label
                </label>
                <input
                  id="studio-goal-title"
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="studio-goal-target" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Goal Target (INR)
                </label>
                <input
                  id="studio-goal-target"
                  type="number"
                  min={500}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm font-mono-tabular text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={starting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5A1F] px-5 py-3 text-sm font-semibold text-white hover:bg-[#FF6E3A] disabled:opacity-50"
            >
              <Radio className="h-4 w-4" />
              <span>{starting ? 'Starting Broadcast...' : 'Go LIVE Now'}</span>
            </button>
          </form>

          <aside className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-3">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#FF5A1F]" />
                <span>Live-Only Architecture</span>
              </h2>
              <p className="text-xs text-neutral-400 leading-relaxed">
                STREAM UP transmits real-time audio/video via LiveKit Cloud and WebRTC without permanent VOD recording.
                When you click End Stream, the room closes immediately and only analytics, chat logs, and verified
                Superchat earnings are saved.
              </p>
              <div className="rounded-lg bg-[#08080A] border border-white/10 p-3 text-xs text-neutral-300">
                LiveKit Cloud Status:{' '}
                <span className="font-semibold text-[#FF5A1F]">
                  {data?.settings.livekitConfigured ? 'Connected via LiveKit Cloud' : 'Local WebRTC Ready (Configure LIVEKIT_URL for SFU)'}
                </span>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <LiveVideoStage stream={activeStream} mode="publish" battle={myBattle} />

            {/* Live Stream Stats */}
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-neutral-400">Live Viewers</p>
                <p className="text-xl font-bold text-white font-mono-tabular">{activeStream.viewerCount}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-400">Goal Raised</p>
                <p className="text-xl font-bold text-[#FF5A1F] font-mono-tabular">
                  {formatInr(activeStream.superchatGoalCurrentInr)}
                </p>
              </div>
              <div>
                <p className="text-xs text-neutral-400">Quality</p>
                <p className="text-xl font-bold text-white font-mono-tabular">{activeStream.quality}</p>
              </div>
            </div>
          </div>

          {/* Studio Producer Controls */}
          <aside className="lg:col-span-4 space-y-4">
            {/* Pin Announcement & Slow Mode */}
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-4">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#FF5A1F]" />
                <span>Chat Producer Controls</span>
              </h2>
              <div className="space-y-2">
                <label htmlFor="pin-ann" className="block text-xs text-neutral-400">
                  Pinned Announcement
                </label>
                <div className="flex gap-2">
                  <input
                    id="pin-ann"
                    type="text"
                    value={announcementInput}
                    onChange={(e) => setAnnouncementInput(e.target.value)}
                    placeholder="Pin a message for viewers..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void updateAnnouncement(activeStream.id, announcementInput)}
                    className="rounded-lg bg-[#FF5A1F] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Pin
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="slow-mode" className="block text-xs text-neutral-400 mb-1.5">
                  Chat Slow Mode
                </label>
                <select
                  id="slow-mode"
                  value={activeStream.slowModeSeconds}
                  onChange={(e) => void updateSlowMode(activeStream.id, Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                >
                  <option value={0}>Off (Instant Chat)</option>
                  <option value={3}>3 seconds</option>
                  <option value={5}>5 seconds</option>
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                </select>
              </div>
            </div>

            {/* Live Battle Mode Launcher */}
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Swords className="h-4 w-4 text-[#FF5A1F]" />
                <span>Live Battle Mode</span>
              </h2>
              <p className="text-xs text-neutral-400">
                Invite another creator for a 10-minute split-screen Superchat battle (no real-money wagering).
              </p>
              <select
                aria-label="Select battle challenger"
                value={battleOpponentId}
                onChange={(e) => setBattleOpponentId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white"
              >
                {otherChannels.map((c) => (
                  <option key={c.id} value={c.ownerId}>
                    {c.name} (@{c.username})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void startBattle(activeStream.id, battleOpponentId, 600)}
                className="w-full rounded-lg bg-[#FF5A1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                Start Split-Screen Battle
              </button>
            </div>

            {/* Creator Collaboration Invite */}
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-[#FF5A1F]" />
                <span>Invite Co-Host Creator</span>
              </h2>
              <select
                aria-label="Select collaborator channel"
                value={collabChannelId}
                onChange={(e) => setCollabChannelId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white"
              >
                {otherChannels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (@{c.username})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void inviteCollaborator(activeStream.id, collabChannelId)}
                className="w-full rounded-lg border border-white/15 bg-[#181820] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#FF5A1F]"
              >
                Send Collaboration Invite
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

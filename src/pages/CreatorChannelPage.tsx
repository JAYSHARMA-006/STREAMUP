import React from 'react';
import { CheckCircle2, Heart, Radio, Share2, Users } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { StreamCard } from '../components/StreamCard';
import { formatCompactCount, formatInr } from '../utils/platformLogic';

interface CreatorChannelPageProps {
  username: string;
  navigate: (path: string) => void;
}

export function CreatorChannelPage({ username, navigate }: CreatorChannelPageProps) {
  const { data, followChannel, joinFanClub, notify } = usePlatform();
  const channel = data?.channels.find((c) => c.username.toLowerCase() === username.toLowerCase()) || null;

  if (!channel) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Channel @{username} not found</h1>
        <button
          type="button"
          onClick={() => navigate('/explore')}
          className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Explore
        </button>
      </div>
    );
  }

  const activeStream = data?.streams.find((s) => s.channelId === channel.id && s.status === 'live') || null;
  const fanClub = data?.fanClubs.find((f) => f.channelId === channel.id) || null;
  const isFollowing = (data?.followingChannelIds || []).includes(channel.id);
  const isMember = (data?.joinedFanClubChannelIds || []).includes(channel.id);

  const handleShare = async () => {
    const url = `${window.location.origin}/channel/${channel.username}`;
    try {
      await navigator.clipboard.writeText(url);
      notify('Channel link copied to clipboard!', 'success');
    } catch {
      notify(url, 'info');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Banner & Channel Header */}
      <div className="rounded-2xl border border-white/10 bg-[#101014] overflow-hidden">
        <div className="relative h-48 sm:h-64 w-full bg-[#15151B]">
          <img
            src={channel.bannerUrl}
            alt={`${channel.name} banner`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101014] via-black/40 to-transparent" />
        </div>

        <div className="px-6 pb-6 -mt-12 relative flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <img
              src={channel.avatarUrl}
              alt={channel.name}
              referrerPolicy="no-referrer"
              className="h-24 w-24 rounded-2xl object-cover border-2 border-[#08080A] bg-[#181820]"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold text-white">{channel.name}</h1>
                {channel.isVerified && <CheckCircle2 className="h-5 w-5 text-[#FF5A1F]" aria-label="Verified creator" />}
              </div>
              <p className="text-sm text-neutral-400">
                @{channel.username} · {channel.primaryCategory} ·{' '}
                <span className={channel.isLive ? 'text-[#FF5A1F] font-semibold' : 'text-neutral-400'}>
                  {channel.isLive ? 'LIVE Now' : 'Offline'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void followChannel(channel.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                isFollowing ? 'border border-white/15 bg-white/5 text-white' : 'bg-[#FF5A1F] text-white hover:bg-[#FF6E3A]'
              }`}
            >
              <Heart className="h-3.5 w-3.5" />
              <span>{isFollowing ? 'Following' : 'Follow Channel'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#181820] px-4 py-2 text-xs font-semibold text-white hover:border-white/30"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share Channel</span>
            </button>
          </div>
        </div>

        <div className="px-6 pb-6 space-y-4">
          <p className="text-sm text-neutral-300 max-w-3xl">{channel.description}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-xs text-neutral-400">Followers</p>
              <p className="text-xl font-bold text-white font-mono-tabular">
                {formatCompactCount(channel.followersCount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Total LIVE Sessions</p>
              <p className="text-xl font-bold text-white font-mono-tabular">{channel.totalLiveSessions}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Streaming Hours</p>
              <p className="text-xl font-bold text-white font-mono-tabular">{channel.totalStreamingHours} hrs</p>
            </div>
            <div>
              <p className="text-xs text-neutral-400">Total Earnings</p>
              <p className="text-xl font-bold text-[#FF5A1F] font-mono-tabular">
                {formatInr(channel.totalEarningsInr)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Active Live Broadcast or Live-Only Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-xl font-bold text-white">Current Broadcast</h2>
          {activeStream ? (
            <StreamCard
              stream={activeStream}
              isNewCreator={channel.isNewCreator}
              onWatch={(id) => navigate(`/watch/${id}`)}
            />
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#101014] p-8 text-center space-y-2">
              <Radio className="h-7 w-7 text-neutral-500 mx-auto" />
              <p className="text-sm font-semibold text-white">{channel.name} is not currently live</p>
              <p className="text-xs text-neutral-400">
                STREAM UP is live-only — no past stream recordings are stored. Follow this channel for live alerts.
              </p>
            </div>
          )}
        </div>

        {/* Fan Club Card */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="text-xl font-bold text-white">Fan Club</h2>
          {fanClub ? (
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">{fanClub.clubName}</h3>
                <p className="text-xs text-neutral-400 mt-1">{fanClub.description}</p>
              </div>
              <p className="text-sm font-mono-tabular font-bold text-[#FF5A1F]">
                ₹{fanClub.monthlyPriceInr}/month · {fanClub.memberCount} members
              </p>
              <button
                type="button"
                onClick={() => void joinFanClub(fanClub.channelId)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                <Users className="h-3.5 w-3.5" />
                <span>{isMember ? 'Active Fan Club Member' : 'Join Fan Club'}</span>
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#101014] p-5 text-xs text-neutral-400">
              This creator has not launched a Fan Club tier yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

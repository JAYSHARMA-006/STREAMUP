import React, { useMemo, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { StreamCard } from '../components/StreamCard';
import { formatCompactCount, scoreCreatorForBoost } from '../utils/platformLogic';

interface ExplorePageProps {
  initialCategory?: string;
  navigate: (path: string) => void;
}

export function ExplorePage({ initialCategory = 'All', navigate }: ExplorePageProps) {
  const { data, followChannel } = usePlatform();
  const [queryText, setQueryText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [sortMode, setSortMode] = useState<'trending' | 'boost' | 'recent'>('trending');

  const channels = data?.channels || [];
  const categories = data?.categories || [];
  const followingIds = new Set(data?.followingChannelIds || []);

  const filteredStreams = useMemo(() => {
    const live = (data?.streams || []).filter((s) => s.status === 'live');
    const q = queryText.trim().toLowerCase();
    const matched = live.filter((s) => {
      const catMatch = selectedCategory === 'All' || s.category.toLowerCase() === selectedCategory.toLowerCase();
      const qMatch =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.creatorName.toLowerCase().includes(q) ||
        s.creatorUsername.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q);
      return catMatch && qMatch;
    });

    if (sortMode === 'boost') {
      return [...matched].sort((a, b) => {
        const chA = channels.find((c) => c.id === a.channelId);
        const chB = channels.find((c) => c.id === b.channelId);
        if (!chA || !chB) return 0;
        return scoreCreatorForBoost(chB, b, [selectedCategory]) - scoreCreatorForBoost(chA, a, [selectedCategory]);
      });
    }
    if (sortMode === 'recent') {
      return [...matched].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
    }
    return [...matched].sort((a, b) => b.viewerCount - a.viewerCount);
  }, [channels, data?.streams, queryText, selectedCategory, sortMode]);

  const matchedChannels = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return channels.filter(
      (c) =>
        (!q || c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q)) &&
        (selectedCategory === 'All' || c.primaryCategory.toLowerCase() === selectedCategory.toLowerCase()),
    );
  }, [channels, queryText, selectedCategory]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Explore LIVE</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Discover active live broadcasts, small creators via New Creator Boost, and community categories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search creators or live titles..."
              aria-label="Search creators or live streams"
              className="w-full rounded-lg border border-white/10 bg-[#101014] pl-9 pr-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5A1F] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#101014] p-1">
            {(
              [
                ['trending', 'Trending'],
                ['boost', 'New Creator Boost'],
                ['recent', 'Recently Started'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortMode(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sortMode === key ? 'bg-[#FF5A1F] text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Stream categories">
        <button
          type="button"
          onClick={() => setSelectedCategory('All')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
            selectedCategory === 'All'
              ? 'bg-white text-black'
              : 'border border-white/10 bg-[#101014] text-neutral-300 hover:border-white/25'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.name)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === cat.name
                ? 'bg-white text-black'
                : 'border border-white/10 bg-[#101014] text-neutral-300 hover:border-white/25'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Live Streams Grid */}
      {filteredStreams.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredStreams.map((stream) => {
            const ch = channels.find((c) => c.id === stream.channelId);
            return (
              <StreamCard
                key={stream.id}
                stream={stream}
                isNewCreator={ch?.isNewCreator}
                onWatch={(id) => navigate(`/watch/${id}`)}
                onChannel={(u) => navigate(`/channel/${u}`)}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-[#101014] p-12 text-center space-y-3">
          <Sparkles className="h-8 w-8 text-[#FF5A1F] mx-auto" />
          <h2 className="text-lg font-semibold text-white">No live streams in {selectedCategory} right now</h2>
          <p className="text-sm text-neutral-400">
            STREAM UP is live-only — start the first live broadcast in this category from Go LIVE Studio.
          </p>
          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
          >
            Go LIVE in {selectedCategory}
          </button>
        </div>
      )}

      {/* Creator Channels Directory */}
      <section className="space-y-4 pt-4 border-t border-white/10">
        <h2 className="text-xl font-bold text-white">Creator Channels</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {matchedChannels.map((ch) => {
            const isFollowing = followingIds.has(ch.id);
            return (
              <div key={ch.id} className="rounded-xl border border-white/10 bg-[#101014] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <img
                    src={ch.avatarUrl}
                    alt={ch.name}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-full object-cover border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/channel/${ch.username}`)}
                      className="block truncate text-sm font-semibold text-white hover:text-[#FF5A1F]"
                    >
                      {ch.name}
                    </button>
                    <p className="text-xs text-neutral-400 truncate">
                      @{ch.username} · {formatCompactCount(ch.followersCount)} followers
                    </p>
                  </div>
                </div>
                <p className="text-xs text-neutral-400 line-clamp-2">{ch.description}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(`/channel/${ch.username}`)}
                    className="text-xs font-medium text-neutral-300 hover:text-white"
                  >
                    View Channel
                  </button>
                  <button
                    type="button"
                    onClick={() => void followChannel(ch.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isFollowing
                        ? 'border border-white/15 bg-white/5 text-neutral-200'
                        : 'bg-[#FF5A1F] text-white hover:bg-[#FF6E3A]'
                    }`}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

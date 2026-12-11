import React from 'react';
import { ArrowRight, IndianRupee, Radio, ShieldCheck, Sparkles, Swords, Users } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { StreamCard } from '../components/StreamCard';
import { formatCompactCount, scoreCreatorForBoost } from '../utils/platformLogic';

interface LandingPageProps {
  navigate: (path: string) => void;
}

export function LandingPage({ navigate }: LandingPageProps) {
  const { data } = usePlatform();
  const liveStreams = (data?.streams || []).filter((s) => s.status === 'live');
  const channels = data?.channels || [];
  const categories = data?.categories || [];

  const boostedStreams = [...liveStreams].sort((a, b) => {
    const chA = channels.find((c) => c.id === a.channelId);
    const chB = channels.find((c) => c.id === b.channelId);
    if (!chA || !chB) return 0;
    return scoreCreatorForBoost(chB, b, ['Music', 'Education']) - scoreCreatorForBoost(chA, a, ['Music', 'Education']);
  });

  const featuredStream = liveStreams[0] || null;

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-10 space-y-20">
      {/* 1. HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-xs font-semibold tracking-wider text-[#FF5A1F] uppercase">
            Your Stream, Your Earnings · Live-Only Platform
          </p>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white text-balance leading-[1.05]">
            YOUR STREAM. YOUR EARNINGS.
          </h1>
          <p className="text-base sm:text-lg text-neutral-300 max-w-xl leading-relaxed">
            Go LIVE, build your audience, connect with your community and earn through your passion. Real-time
            Superchats, Live Battle Mode, Fan Clubs, and 85% creator payouts — with zero permanent VOD clutter.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => navigate(data?.currentUser ? '/studio' : '/signup')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#FF5A1F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#FF6E3A] transition-colors whitespace-nowrap"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/explore')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#101014] px-6 py-3 text-sm font-semibold text-white hover:border-white/30 transition-colors whitespace-nowrap"
            >
              <Radio className="h-4 w-4 text-[#FF5A1F]" />
              <span>Explore LIVE</span>
            </button>
          </div>
        </div>

        {/* Featured LIVE Spotlight */}
        <div className="lg:col-span-6">
          {featuredStream ? (
            <div className="h-full rounded-2xl border border-white/10 bg-[#101014] overflow-hidden flex flex-col">
              <button
                type="button"
                onClick={() => navigate(`/watch/${featuredStream.id}`)}
                className="relative flex-1 min-h-[260px] w-full overflow-hidden text-left group"
              >
                <img
                  src={featuredStream.thumbnailUrl}
                  alt={featuredStream.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                <div className="absolute top-4 left-4 flex items-center gap-2">
                  <span className="rounded-md bg-[#FF5A1F] px-2.5 py-1 text-xs font-bold text-white">LIVE</span>
                  <span className="rounded-md bg-black/75 px-2.5 py-1 text-xs font-medium text-neutral-200 tabular-nums">
                    {formatCompactCount(featuredStream.viewerCount)} watching
                  </span>
                </div>
                <div className="absolute bottom-4 left-4 right-4 space-y-1">
                  <p className="text-xs text-neutral-300">
                    {featuredStream.creatorName} · {featuredStream.category} · {featuredStream.quality}
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold text-white line-clamp-2">{featuredStream.title}</h2>
                </div>
              </button>
            </div>
          ) : (
            <div className="h-full min-h-[300px] rounded-2xl border border-white/10 bg-[#101014] flex flex-col items-center justify-center p-8 text-center">
              <Radio className="h-10 w-10 text-[#FF5A1F] mb-3" />
              <p className="text-base font-semibold text-white">Start the next LIVE broadcast</p>
              <p className="text-sm text-neutral-400 mt-1">Open Go LIVE Studio to broadcast instantly.</p>
            </div>
          )}
        </div>
      </section>

      {/* Full-width KPI strip below hero split */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-white/10 py-6">
        <div>
          <p className="text-xs text-neutral-400">Creator Superchat Share</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            {data?.settings.creatorSharePct ?? 85}%
          </p>
        </div>
        <div>
          <p className="text-xs text-neutral-400">Active LIVE Broadcasts</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">{liveStreams.length}</p>
        </div>
        <div>
          <p className="text-xs text-neutral-400">Permanent VOD Storage</p>
          <p className="mt-1 text-2xl font-bold text-[#FF5A1F] font-mono-tabular">0 GB (Live-Only)</p>
        </div>
        <div>
          <p className="text-xs text-neutral-400">Minimum Payout Threshold</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            ₹{data?.settings.minWithdrawalInr ?? 500}
          </p>
        </div>
      </section>

      {/* 2. TRENDING LIVE STREAMS */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white">Trending LIVE Streams</h2>
            <p className="text-sm text-neutral-400 mt-1">Real-time broadcasts happening right now — catch them live.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore')}
            className="text-sm font-semibold text-[#FF5A1F] hover:text-[#FF6E3A] whitespace-nowrap"
          >
            View all LIVE
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {liveStreams.map((stream) => {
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
      </section>

      {/* 3. NEW CREATOR BOOST & FEATURED CREATORS */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white">New Creator Boost</h2>
            <p className="text-sm text-neutral-400 mt-1">
              Fair discovery ranked by engagement, recency, and safety signals — never just follower count.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/explore?tab=new')}
            className="text-sm font-semibold text-[#FF5A1F] hover:text-[#FF6E3A] whitespace-nowrap"
          >
            Discover rising creators
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {boostedStreams.slice(0, 2).map((stream) => {
            const ch = channels.find((c) => c.id === stream.channelId);
            return (
              <div
                key={stream.id}
                className="rounded-xl border border-white/10 bg-[#101014] p-5 flex flex-col sm:flex-row gap-5 items-start"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/watch/${stream.id}`)}
                  className="w-full sm:w-52 aspect-video rounded-lg overflow-hidden shrink-0 bg-[#15151B]"
                >
                  <img
                    src={stream.thumbnailUrl}
                    alt={stream.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-xs font-semibold text-[#FF5A1F]">
                    Boosted Spotlight · {stream.category}
                  </p>
                  <h3 className="text-base font-bold text-white line-clamp-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${stream.id}`)}
                      className="text-left hover:text-[#FF5A1F]"
                    >
                      {stream.title}
                    </button>
                  </h3>
                  <p className="text-xs text-neutral-400">
                    {ch?.name || stream.creatorName} · {formatCompactCount(ch?.followersCount || 0)} followers ·{' '}
                    {formatCompactCount(stream.viewerCount)} watching
                  </p>
                  <div className="pt-1 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${stream.id}`)}
                      className="rounded-lg bg-[#FF5A1F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                    >
                      Watch LIVE
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/channel/${stream.creatorUsername}`)}
                      className="text-xs font-medium text-neutral-300 hover:text-white"
                    >
                      Visit Channel
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. POPULAR CATEGORIES */}
      <section className="space-y-6">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Popular Categories</h2>
            <p className="text-sm text-neutral-400 mt-1">Browse live communities across 9 curated verticals.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="text-sm font-semibold text-[#FF5A1F] hover:text-[#FF6E3A]"
          >
            All categories
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.slice(0, 5).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/explore?category=${encodeURIComponent(cat.name)}`)}
              className="rounded-xl border border-white/10 bg-[#101014] p-4 text-left hover:border-[#FF5A1F]/60 transition-colors"
            >
              <p className="text-sm font-semibold text-white">{cat.name}</p>
              <p className="mt-1 text-xs text-neutral-400 tabular-nums">
                {cat.activeStreams} live · {formatCompactCount(cat.totalViewers)} viewers
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 5. HOW STREAM UP WORKS & CREATOR EARNINGS */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-white/10 pt-14">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-white text-balance">
            Built for transparent creator earnings, not platform middlemen.
          </h2>
          <p className="text-sm text-neutral-400 leading-relaxed">
            Because STREAM UP is a live-only ecosystem with zero permanent VOD archiving costs, we pass 85% of every
            verified Superchat and Fan Club membership straight to creators.
          </p>
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-neutral-300">Creator Superchat Share</span>
              <span className="font-mono-tabular font-bold text-[#FF5A1F]">85%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div className="h-full w-[85%] bg-[#FF5A1F] rounded-full" />
            </div>
            <p className="text-xs text-neutral-400">
              Every Razorpay transaction is verified server-side before crediting your UPI or bank payout wallet.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-2">
            <IndianRupee className="h-5 w-5 text-[#FF5A1F]" />
            <h3 className="text-base font-semibold text-white">01. Verified Superchats & Goals</h3>
            <p className="text-sm text-neutral-400">
              Viewers send INR Superchats via Razorpay to highlight messages and fund your live gear goals automatically.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-2">
            <Swords className="h-5 w-5 text-[#FF5A1F]" />
            <h3 className="text-base font-semibold text-white">02. Live Battle Mode</h3>
            <p className="text-sm text-neutral-400">
              Challenge another creator to a split-screen timed battle with real-time Superchat scoreboards and reactions.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-2">
            <Users className="h-5 w-5 text-[#FF5A1F]" />
            <h3 className="text-base font-semibold text-white">03. Fan Clubs & Collaborations</h3>
            <p className="text-sm text-neutral-400">
              Offer recurring Fan Club badges and invite guest co-hosts into multi-person split-screen broadcasts.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101014] p-5 space-y-2">
            <ShieldCheck className="h-5 w-5 text-[#FF5A1F]" />
            <h3 className="text-base font-semibold text-white">04. Sponsorship Marketplace</h3>
            <p className="text-sm text-neutral-400">
              Apply directly to transparent brand campaigns with clear deliverables and creator-first disclosures.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

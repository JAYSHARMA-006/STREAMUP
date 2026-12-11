import React, { useState } from 'react';
import { Award, Briefcase, CheckCircle2, Gift, Trophy, Users } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { formatInr } from '../utils/platformLogic';

export function FanClubPage({ navigate }: { navigate: (path: string) => void }) {
  const { data, joinFanClub, claimReward } = usePlatform();
  const fanClubs = data?.fanClubs || [];
  const joinedIds = new Set(data?.joinedFanClubChannelIds || []);
  const user = data?.currentUser || null;
  const [quizAnswer, setQuizAnswer] = useState<'85%' | '50%' | null>(null);

  const handleQuizSubmit = async () => {
    if (quizAnswer === '85%') {
      await claimReward('quiz');
      setQuizAnswer(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Creator Fan Clubs & Stream Rewards</h1>
        <p className="text-sm text-neutral-400">
          Unlock creator fan badges, custom emojis, supporter leaderboards, and earn non-cash Stream Rewards points.
        </p>
      </div>

      {/* Fan Clubs Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {fanClubs.map((club) => {
          const isMember = joinedIds.has(club.channelId);
          return (
            <div key={club.channelId} className="rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#FF5A1F]">Badge: {club.badgeLabel}</p>
                  <h2 className="text-xl font-bold text-white mt-0.5">{club.clubName}</h2>
                  <p className="text-xs text-neutral-400 mt-1">{club.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-bold text-white font-mono-tabular">₹{club.monthlyPriceInr}/mo</p>
                  <p className="text-xs text-neutral-400">{club.memberCount} members</p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-neutral-300">
                <span>Special Emojis:</span>
                {club.specialEmojis.map((em) => (
                  <span key={em} className="rounded bg-[#181820] px-2 py-1">
                    {em}
                  </span>
                ))}
              </div>

              {/* Supporter Leaderboard */}
              <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-[#FF5A1F]" />
                  <span>Supporter Leaderboard</span>
                </h3>
                {club.leaderboard.map((entry, idx) => (
                  <div key={entry.uid} className="flex items-center justify-between text-xs">
                    <span className="text-neutral-200">
                      0{idx + 1}. {entry.name}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#FF5A1F]">
                      {formatInr(entry.totalSupportInr)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => (user ? void joinFanClub(club.channelId) : navigate('/login'))}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${
                  isMember
                    ? 'border border-[#FF5A1F]/40 bg-[#FF5A1F]/15 text-[#FF5A1F]'
                    : 'bg-[#FF5A1F] text-white hover:bg-[#FF6E3A]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>{isMember ? 'Active Fan Club Member' : 'Join Fan Club'}</span>
              </button>
            </div>
          );
        })}
      </section>

      {/* Stream Rewards (Non-cash engagement points) */}
      <section className="rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Gift className="h-5 w-5 text-[#FF5A1F]" />
              <span>Stream Rewards (Non-Cash Engagement Points)</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              Earn points through daily participation, live stream watch milestones, and community quizzes to unlock badges.
            </p>
          </div>
          {user && (
            <div className="text-right">
              <p className="text-2xl font-bold text-[#FF5A1F] font-mono-tabular">{user.rewardPoints} pts</p>
              <p className="text-xs text-neutral-400">{user.dailyStreakDays}-day streak</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#15151B] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Daily Participation Check-In</h3>
            <p className="text-xs text-neutral-400">Earn +40 points for checking in and supporting live creators today.</p>
            <button
              type="button"
              onClick={() => void claimReward('daily_checkin')}
              className="w-full rounded-lg bg-[#FF5A1F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
            >
              Claim +40 Points
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#15151B] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Community Trivia Quiz</h3>
            <p className="text-xs text-neutral-400">What default Superchat share goes directly to STREAM UP creators?</p>
            <div className="flex gap-2">
              {(['85%', '50%'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setQuizAnswer(opt)}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold ${
                    quizAnswer === opt ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-white' : 'border-white/10 text-neutral-300'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={quizAnswer !== '85%'}
              onClick={() => void handleQuizSubmit()}
              className="w-full rounded-lg border border-white/15 bg-[#181820] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              Submit Quiz (+75 pts)
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#15151B] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
              <Award className="h-4 w-4 text-[#FF5A1F]" />
              <span>Unlocked Profile Badges</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {(user?.badges || ['Sign in to view badges']).map((b) => (
                <span key={b} className="text-xs text-neutral-200 border border-white/10 rounded px-2 py-1">
                  {b}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function SponsorshipsPage({ navigate }: { navigate: (path: string) => void }) {
  const { data, applySponsorship } = usePlatform();
  const sponsorships = data?.sponsorships || [];
  const applications = data?.sponsorshipApplications || [];
  const user = data?.currentUser || null;

  const [activeOfferId, setActiveOfferId] = useState<string | null>(null);
  const [pitch, setPitch] = useState('');

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOfferId) return;
    const ok = await applySponsorship(activeOfferId, pitch);
    if (ok) {
      setPitch('');
      setActiveOfferId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div>
        <h1 className="text-3xl font-bold text-white">Creator Sponsorship Marketplace</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Transparent brand campaigns with clear deliverables and mandatory #PaidPartnership disclosures.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {sponsorships.map((offer) => (
          <article key={offer.id} className="rounded-xl border border-white/10 bg-[#101014] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#FF5A1F]">{offer.brandName}</span>
                <span className="text-neutral-400">{offer.category}</span>
              </div>
              <h2 className="text-lg font-bold text-white">{offer.title}</h2>
              <p className="text-xs text-neutral-300 leading-relaxed">{offer.description}</p>
              <div className="border-t border-white/10 pt-3 space-y-1 text-xs">
                <p className="text-neutral-400">
                  <strong className="text-neutral-200">Deliverables:</strong> {offer.deliverables}
                </p>
                <p className="text-neutral-400">
                  <strong className="text-neutral-200">Disclosure:</strong> {offer.disclosureRequired}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-neutral-400">Campaign Budget</p>
                <p className="text-base font-bold text-white font-mono-tabular">{formatInr(offer.budgetInr)}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!user) navigate('/login');
                  else setActiveOfferId(offer.id);
                }}
                className="rounded-lg bg-[#FF5A1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
              >
                Apply Now
              </button>
            </div>
          </article>
        ))}
      </div>

      {activeOfferId && (
        <form onSubmit={handleApply} className="rounded-xl border border-[#FF5A1F]/40 bg-[#121218] p-6 space-y-4 max-w-2xl">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Briefcase className="h-4 w-4 text-[#FF5A1F]" />
            <span>Submit Creator Campaign Pitch</span>
          </h2>
          <textarea
            required
            minLength={10}
            rows={3}
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            placeholder="Share your live audience metrics, schedule, and how you will deliver transparent sponsorship integration..."
            className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
          />
          <div className="flex gap-3">
            <button type="submit" className="rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white">
              Submit Application
            </button>
            <button
              type="button"
              onClick={() => setActiveOfferId(null)}
              className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-neutral-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Creator Application History */}
      <section className="space-y-4 border-t border-white/10 pt-8">
        <h2 className="text-xl font-bold text-white">Campaign Applications & Collaborations</h2>
        {applications.length === 0 ? (
          <p className="text-xs text-neutral-400">No campaign applications submitted yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {applications.map((app) => (
              <div key={app.id} className="rounded-xl border border-white/10 bg-[#101014] p-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{app.sponsorshipTitle}</span>
                  <span className="inline-flex items-center gap-1 capitalize font-semibold text-[#FF5A1F]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {app.status}
                  </span>
                </div>
                <p className="text-xs text-neutral-400">
                  {app.brandName} · Applicant: {app.creatorName}
                </p>
                <p className="text-xs text-neutral-300">{app.pitch}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

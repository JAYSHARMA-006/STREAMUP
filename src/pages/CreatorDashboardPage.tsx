import React, { useState } from 'react';
import { BarChart3, IndianRupee, Radio, Users, Wallet } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { formatCompactCount, formatInr } from '../utils/platformLogic';

interface CreatorDashboardPageProps {
  navigate: (path: string) => void;
}

const AUDIENCE_SERIES = [
  { day: 'Mon', viewers: 420, earnings: 2450 },
  { day: 'Tue', viewers: 610, earnings: 3900 },
  { day: 'Wed', viewers: 540, earnings: 3120 },
  { day: 'Thu', viewers: 890, earnings: 5400 },
  { day: 'Fri', viewers: 1120, earnings: 7200 },
  { day: 'Sat', viewers: 1480, earnings: 9850 },
  { day: 'Sun', viewers: 1420, earnings: 8900 },
];

export function CreatorDashboardPage({ navigate }: CreatorDashboardPageProps) {
  const { data, becomeCreator } = usePlatform();
  const user = data?.currentUser || null;
  const [channelName, setChannelName] = useState('');
  const [category, setCategory] = useState('Gaming');
  const [description, setDescription] = useState('');

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Creator Dashboard</h1>
        <p className="text-sm text-neutral-400">Sign in to view your creator analytics, stream performance, and earnings.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (user.role === 'viewer') {
    const handleOnboard = async (e: React.FormEvent) => {
      e.preventDefault();
      await becomeCreator({
        channelName: channelName || `${user.displayName} Live`,
        category,
        description,
      });
    };

    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-white/10 bg-[#101014] p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Become a STREAM UP Creator</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Launch your personal live channel, receive 85% of verified Superchats, and unlock Go LIVE Studio.
            </p>
          </div>
          <form onSubmit={handleOnboard} className="space-y-4">
            <div>
              <label htmlFor="onboard-channel" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Channel Name
              </label>
              <input
                id="onboard-channel"
                type="text"
                required
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder={`${user.displayName} Live`}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="onboard-cat" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Primary Category
              </label>
              <select
                id="onboard-cat"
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
              <label htmlFor="onboard-desc" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Channel Description
              </label>
              <textarea
                id="onboard-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell viewers what you stream live..."
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A]"
            >
              Activate Creator Channel
            </button>
          </form>
        </div>
      </div>
    );
  }

  const channel = data?.channels.find((c) => c.ownerId === user.uid) || data?.channels[0];
  const wallet = data?.wallet;
  const recentTx = (data?.transactions || []).slice(0, 6);
  const withdrawals = data?.withdrawals || [];
  const creatorStreams = (data?.streams || []).filter((s) => s.creatorId === user.uid);
  const maxViewers = Math.max(...AUDIENCE_SERIES.map((d) => d.viewers));

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Creator Dashboard</h1>
          <p className="text-sm text-neutral-400 mt-1">
            {channel?.name || user.displayName} · Transparent earnings, live audience analytics, and payout status.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/wallet')}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#101014] px-4 py-2 text-xs font-semibold text-white hover:border-white/30"
          >
            <Wallet className="h-3.5 w-3.5 text-[#FF5A1F]" />
            <span>Creator Wallet</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Open Go LIVE Studio</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Total Earnings</p>
          <p className="mt-1 text-2xl font-bold text-[#FF5A1F] font-mono-tabular">
            {formatInr(wallet?.totalEarnedInr ?? channel?.totalEarningsInr ?? 0)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Superchats {formatInr(wallet?.superchatEarningsInr ?? 0)} · Memberships{' '}
            {formatInr(wallet?.membershipEarningsInr ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Available / Pending Balance</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            {formatInr(wallet?.availableBalanceInr ?? 0)}
          </p>
          <p className="mt-1 text-xs text-neutral-500 font-mono-tabular">
            Pending payout: {formatInr(wallet?.pendingBalanceInr ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Followers & Peak Reach</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            {formatCompactCount(channel?.followersCount ?? 0)}
          </p>
          <p className="mt-1 text-xs text-neutral-500">Engagement rate {channel?.engagementRate ?? 0}%</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">LIVE Sessions & Hours</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">
            {channel?.totalLiveSessions ?? 0} sessions
          </p>
          <p className="mt-1 text-xs text-neutral-500 font-mono-tabular">
            {channel?.totalStreamingHours ?? 0} streaming hrs
          </p>
        </div>
      </div>

      {/* Audience Analytics Chart & Best Performing Streams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#FF5A1F]" />
                <span>7-Day Audience & Earnings Analytics</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">Peak concurrent viewers and verified INR Superchat flow</p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-48 pt-4">
            {AUDIENCE_SERIES.map((pt) => {
              const heightPct = Math.round((pt.viewers / maxViewers) * 100);
              return (
                <div key={pt.day} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] font-mono-tabular text-neutral-400">{pt.viewers}</span>
                  <div className="w-full max-w-[36px] rounded-t-md bg-[#FF5A1F]/85" style={{ height: `${heightPct}%` }} />
                  <span className="text-xs text-neutral-400">{pt.day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-[#FF5A1F]" />
            <span>Best-Performing Sessions</span>
          </h2>
          {creatorStreams.length > 0 ? (
            <div className="space-y-3">
              {creatorStreams.map((s) => (
                <div key={s.id} className="rounded-lg border border-white/10 bg-[#15151B] p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white line-clamp-1">{s.title}</p>
                    <span className="text-xs font-mono-tabular text-[#FF5A1F]">
                      {s.status === 'live' ? 'LIVE' : 'Ended'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 font-mono-tabular">
                    Peak {s.peakViewerCount} viewers · Goal raised {formatInr(s.superchatGoalCurrentInr)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-neutral-400">Start your first live session in Go LIVE Studio to track analytics.</p>
          )}
        </div>
      </div>

      {/* Recent Transactions & Withdrawal History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-[#FF5A1F]" />
              <span>Recent Transactions</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="text-xs font-semibold text-[#FF5A1F]"
            >
              Full history
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-2 pr-3 font-medium">Description</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {recentTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-3 text-neutral-200">{tx.description}</td>
                    <td className="py-2.5 pr-3 text-neutral-400 capitalize">{tx.status}</td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold text-white">
                      {formatInr(tx.amountInr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Withdrawal History</h2>
          {withdrawals.length > 0 ? (
            <div className="space-y-2.5">
              {withdrawals.map((wd) => (
                <div key={wd.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-[#15151B] p-3 text-xs">
                  <div>
                    <p className="font-semibold text-white font-mono-tabular">{formatInr(wd.amountInr)}</p>
                    <p className="text-neutral-400">
                      {wd.method.toUpperCase()} · {wd.destinationMasked}
                    </p>
                  </div>
                  <span className="capitalize font-semibold text-[#FF5A1F]">{wd.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-neutral-400">No withdrawals requested yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}

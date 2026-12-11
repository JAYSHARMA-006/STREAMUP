import React, { useState } from 'react';
import { Activity, KeyRound, ShieldAlert, Sliders, Users } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import type { StreamQuality } from '../types/platform';
import { formatInr } from '../utils/platformLogic';

export function AdminDashboardPage() {
  const { data, switchDemoRole, adminAction } = usePlatform();
  const user = data?.currentUser || null;
  const adminData = data?.admin || null;

  const [passcode, setPasscode] = useState('');
  const [creatorSharePct, setCreatorSharePct] = useState(data?.settings.creatorSharePct ?? 85);
  const [minWithdrawalInr, setMinWithdrawalInr] = useState(data?.settings.minWithdrawalInr ?? 500);
  const [maxQuality, setMaxQuality] = useState<StreamQuality>(data?.settings.maxQuality ?? '1080p');
  const [maxConcurrent, setMaxConcurrent] = useState(data?.settings.maxConcurrentStreams ?? 50);
  const [newCatName, setNewCatName] = useState('');

  if (!user || user.role !== 'admin' || !adminData) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-white/10 bg-[#101014] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-[#FF5A1F]">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="text-xl font-bold text-white">Admin Governance Verification</h1>
          </div>
          <p className="text-xs text-neutral-400 leading-relaxed">
            {data?.adminBootstrapRequired
              ? 'First-run setup: enter a new admin passcode (minimum 6 characters) to lock and claim the STREAM UP Admin Dashboard.'
              : 'Only authorized administrators can access platform moderation, commission settings, and withdrawal approvals.'}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void switchDemoRole('admin', passcode);
            }}
            className="space-y-3"
          >
            <input
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={data?.adminBootstrapRequired ? 'Choose admin passcode (6+ chars)' : 'Enter admin passcode'}
              aria-label="Admin passcode"
              className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A]"
            >
              <KeyRound className="h-4 w-4" />
              <span>{data?.adminBootstrapRequired ? 'Claim & Unlock Admin' : 'Verify Admin Access'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const channels = data?.channels || [];
  const liveStreams = (data?.streams || []).filter((s) => s.status === 'live');
  const totalViewers = liveStreams.reduce((sum, s) => sum + s.viewerCount, 0);
  const totalSuperchatVolume = adminData.allSuperchats.reduce((sum, s) => sum + s.amountInr, 0);
  const platformRevenue = adminData.allSuperchats.reduce((sum, s) => sum + s.platformFeeInr, 0);
  const creatorEarnings = adminData.allSuperchats.reduce((sum, s) => sum + s.creatorShareInr, 0);
  const pendingPayouts = adminData.allWithdrawals
    .filter((w) => w.status === 'pending')
    .reduce((sum, w) => sum + w.amountInr, 0);

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">STREAM UP Admin Dashboard</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Platform governance, commission configuration, safety moderation, withdrawal approvals, and LiveKit cost optimization.
        </p>
      </div>

      {/* Platform Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#101014] p-4">
          <p className="text-xs text-neutral-400">Users / Creators</p>
          <p className="mt-1 text-xl font-bold text-white font-mono-tabular">
            {adminData.profiles.length} / {channels.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-4">
          <p className="text-xs text-neutral-400">Active LIVE / Viewers</p>
          <p className="mt-1 text-xl font-bold text-white font-mono-tabular">
            {liveStreams.length} / {totalViewers.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-4">
          <p className="text-xs text-neutral-400">Superchats / Platform Share</p>
          <p className="mt-1 text-xl font-bold text-[#FF5A1F] font-mono-tabular">
            {formatInr(totalSuperchatVolume)} / {formatInr(platformRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-4">
          <p className="text-xs text-neutral-400">Creator Payouts / Pending</p>
          <p className="mt-1 text-xl font-bold text-white font-mono-tabular">
            {formatInr(creatorEarnings)} / {formatInr(pendingPayouts)}
          </p>
        </div>
      </div>

      {/* Streaming Cost Optimization & Commission Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#FF5A1F]" />
            <span>LiveKit Infrastructure & Cost Optimization</span>
          </h2>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg bg-[#08080A] border border-white/10 p-3">
              <p className="text-neutral-400">Participant Minutes Today</p>
              <p className="mt-1 text-lg font-bold text-white font-mono-tabular">
                {adminData.infra.totalParticipantMinutesToday.toLocaleString('en-IN')} mins
              </p>
            </div>
            <div className="rounded-lg bg-[#08080A] border border-white/10 p-3">
              <p className="text-neutral-400">Bandwidth Consumed</p>
              <p className="mt-1 text-lg font-bold text-white font-mono-tabular">
                {adminData.infra.estimatedBandwidthGbToday} GB
              </p>
            </div>
            <div className="rounded-lg bg-[#08080A] border border-white/10 p-3">
              <p className="text-neutral-400">Estimated Infra Cost</p>
              <p className="mt-1 text-lg font-bold text-[#FF5A1F] font-mono-tabular">
                {formatInr(adminData.infra.estimatedLivekitCostInrToday)}
              </p>
            </div>
            <div className="rounded-lg bg-[#08080A] border border-white/10 p-3">
              <p className="text-neutral-400">Permanent Video Storage</p>
              <p className="mt-1 text-lg font-bold text-emerald-400 font-mono-tabular">
                {adminData.infra.permanentVideoStorageGb} GB (Disabled)
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void adminAction('/api/admin/settings', {
              creatorSharePct,
              minWithdrawalInr,
              maxQuality,
              maxConcurrentStreams: maxConcurrent,
            });
          }}
          className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#FF5A1F]" />
            <span>Commission & Streaming Limits</span>
          </h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="adm-share" className="block text-xs text-neutral-400 mb-1">
                Creator Superchat Share (%)
              </label>
              <input
                id="adm-share"
                type="number"
                min={50}
                max={95}
                value={creatorSharePct}
                onChange={(e) => setCreatorSharePct(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label htmlFor="adm-min-wd" className="block text-xs text-neutral-400 mb-1">
                Min Withdrawal (INR)
              </label>
              <input
                id="adm-min-wd"
                type="number"
                min={100}
                value={minWithdrawalInr}
                onChange={(e) => setMinWithdrawalInr(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label htmlFor="adm-qual" className="block text-xs text-neutral-400 mb-1">
                Max Quality Cap
              </label>
              <select
                id="adm-qual"
                value={maxQuality}
                onChange={(e) => setMaxQuality(e.target.value as StreamQuality)}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>
            </div>
            <div>
              <label htmlFor="adm-conc" className="block text-xs text-neutral-400 mb-1">
                Concurrent Stream Limit
              </label>
              <input
                id="adm-conc"
                type="number"
                min={5}
                value={maxConcurrent}
                onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs font-mono-tabular text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#FF5A1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
          >
            Save Platform Settings
          </button>
        </form>
      </div>

      {/* Creators, Active Streams & Withdrawals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-[#FF5A1F]" />
            <span>Creator Verification & Accounts</span>
          </h2>
          <div className="space-y-2.5">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{ch.name}</p>
                  <p className="text-neutral-400">
                    @{ch.username} · {ch.isVerified ? 'Verified' : 'Unverified'} ·{' '}
                    {ch.isSuspended ? 'Suspended' : 'Active'}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void adminAction(`/api/admin/channels/${ch.id}/verify`)}
                    className="rounded border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:border-[#FF5A1F]"
                  >
                    {ch.isVerified ? 'Unverify' : 'Verify'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void adminAction(`/api/admin/channels/${ch.id}/suspend`)}
                    className="rounded border border-red-500/40 px-2.5 py-1 text-[11px] font-semibold text-red-400"
                  >
                    {ch.isSuspended ? 'Reinstate' : 'Suspend'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Withdrawal Approvals & Stream Control</h2>
          <div className="space-y-2.5">
            {adminData.allWithdrawals.map((wd) => (
              <div
                key={wd.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#15151B] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white font-mono-tabular">
                    {wd.creatorName} · {formatInr(wd.amountInr)}
                  </p>
                  <p className="text-neutral-400">
                    {wd.destinationMasked} · <span className="capitalize">{wd.status}</span>
                  </p>
                </div>
                {wd.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void adminAction(`/api/admin/withdrawals/${wd.id}/process`, { decision: 'paid' })}
                      className="rounded bg-[#FF5A1F] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void adminAction(`/api/admin/withdrawals/${wd.id}/process`, { decision: 'rejected' })}
                      className="rounded border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-neutral-300"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <h3 className="text-xs font-semibold text-neutral-300">Active Live Streams</h3>
            {liveStreams.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-xs bg-[#15151B] rounded-lg px-3 py-2">
                <span className="text-neutral-200 truncate">{s.title}</span>
                <button
                  type="button"
                  onClick={() => void adminAction(`/api/admin/streams/${s.id}/terminate`)}
                  className="rounded bg-red-600/80 px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
                >
                  Terminate
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reports, Category Creation & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Moderation Reports & Categories</h2>
          <div className="space-y-2.5">
            {adminData.reports.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#15151B] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{r.targetLabel}</p>
                  <p className="text-neutral-400">{r.reason}</p>
                </div>
                {r.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => void adminAction(`/api/admin/reports/${r.id}/resolve`)}
                    className="rounded bg-[#FF5A1F] px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
                  >
                    Resolve
                  </button>
                ) : (
                  <span className="text-emerald-400 font-semibold">Resolved</span>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void adminAction('/api/admin/categories', { name: newCatName }).then((ok) => {
                if (ok) setNewCatName('');
              });
            }}
            className="flex gap-2 pt-2 border-t border-white/10"
          >
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Add new category..."
              aria-label="New category name"
              className="flex-1 rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white"
            />
            <button type="submit" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white">
              Add Category
            </button>
          </form>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
          <h2 className="text-base font-bold text-white">Audit Logs</h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {adminData.auditLogs.map((log) => (
              <div key={log.id} className="rounded-lg border border-white/10 bg-[#15151B] px-3 py-2 text-xs">
                <p className="font-mono-tabular text-[#FF5A1F] font-semibold">{log.action}</p>
                <p className="text-neutral-200">{log.details}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

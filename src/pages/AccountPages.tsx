import React, { useState } from 'react';
import { Bell, Check, KeyRound, LogOut, ShieldCheck, User } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';

export function NotificationsPage({ navigate }: { navigate: (path: string) => void }) {
  const { data, markAllNotificationsRead } = usePlatform();
  const notifications = data?.notifications || [];

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Notifications</h1>
          <p className="text-sm text-neutral-400 mt-1">
            Real-time alerts for live broadcasts, Superchats, followers, collaborations, and payouts.
          </p>
        </div>
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#101014] px-3.5 py-2 text-xs font-semibold text-white hover:border-white/30"
          >
            <Check className="h-3.5 w-3.5 text-[#FF5A1F]" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#101014] p-10 text-center space-y-2">
          <Bell className="h-7 w-7 text-neutral-500 mx-auto" />
          <p className="text-sm font-semibold text-white">You are all caught up</p>
          <p className="text-xs text-neutral-400">Follow creators or go LIVE to receive real-time alerts here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 flex items-start justify-between gap-4 ${
                n.read ? 'border-white/10 bg-[#101014]' : 'border-[#FF5A1F]/40 bg-[#15151B]'
              }`}
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">{n.title}</p>
                <p className="text-xs text-neutral-300">{n.body}</p>
              </div>
              {n.link && (
                <button
                  type="button"
                  onClick={() => navigate(n.link!)}
                  className="shrink-0 rounded-lg bg-[#FF5A1F] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Open
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfilePage({ navigate }: { navigate: (path: string) => void }) {
  const { data, logout } = usePlatform();
  const user = data?.currentUser || null;

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">User Profile</h1>
        <p className="text-sm text-neutral-400">Sign in to view your profile, badges, and Stream Rewards.</p>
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

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-2xl border border-white/10 bg-[#101014] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={user.avatarUrl}
            alt={user.displayName}
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-2xl object-cover border border-white/15"
          />
          <div>
            <h1 className="text-2xl font-bold text-white">{user.displayName}</h1>
            <p className="text-sm text-neutral-400">
              @{user.username} · <span className="capitalize text-[#FF5A1F] font-semibold">{user.role}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="rounded-lg border border-white/15 bg-[#181820] px-4 py-2 text-xs font-semibold text-white"
          >
            Edit Settings
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-neutral-300 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Stream Rewards Points</p>
          <p className="mt-1 text-2xl font-bold text-[#FF5A1F] font-mono-tabular">{user.rewardPoints}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Daily Streak</p>
          <p className="mt-1 text-2xl font-bold text-white font-mono-tabular">{user.dailyStreakDays} days</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">KYC Status</p>
          <p className="mt-1 text-lg font-bold text-white capitalize">{user.kycStatus}</p>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#101014] p-6 space-y-3">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <User className="h-4 w-4 text-[#FF5A1F]" />
          <span>Earned Community Badges</span>
        </h2>
        <div className="flex flex-wrap gap-2">
          {user.badges.map((b) => (
            <span key={b} className="rounded-lg border border-white/10 bg-[#15151B] px-3 py-1.5 text-xs text-neutral-200">
              {b}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage({ navigate }: { navigate: (path: string) => void }) {
  const { data, updateProfile, requestPasswordReset } = usePlatform();
  const user = data?.currentUser || null;
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [panLast4, setPanLast4] = useState(user?.panLast4 || '');

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Account Settings</h1>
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ displayName, username, panLast4: panLast4 || undefined });
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-white">Account & KYC Settings</h1>
        <p className="text-sm text-neutral-400 mt-1">Manage your public creator identity, privacy, and payout KYC.</p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-4">
        <div>
          <label htmlFor="set-name" className="block text-xs font-medium text-neutral-300 mb-1.5">
            Display Name
          </label>
          <input
            id="set-name"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="set-username" className="block text-xs font-medium text-neutral-300 mb-1.5">
            Username
          </label>
          <input
            id="set-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
          />
        </div>
        <div className="pt-2 border-t border-white/10">
          <label htmlFor="set-pan" className="block text-xs font-medium text-neutral-300 mb-1.5">
            KYC Verification (Last 4 digits of PAN for Creator Payouts)
          </label>
          <input
            id="set-pan"
            type="text"
            maxLength={4}
            pattern="\d{4}"
            value={panLast4}
            onChange={(e) => setPanLast4(e.target.value)}
            placeholder="4821"
            className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm font-mono-tabular text-white focus:border-[#FF5A1F] focus:outline-none"
          />
          <p className="text-[11px] text-neutral-500 mt-1 flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A1F]" />
            <span>Sensitive credentials are never stored in full on STREAM UP.</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => void requestPasswordReset(user.email)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Send Password Reset Email</span>
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#FF5A1F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A]"
          >
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
}

import React, { useState } from 'react';
import { KeyRound, Mail, ShieldAlert, Sparkles, UserCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { StreamUpLogo } from '../components/StreamUpLogo';

interface AuthPageProps {
  mode: 'login' | 'signup';
  navigate: (path: string) => void;
}

export function AuthPage({ mode, navigate }: AuthPageProps) {
  const { data, loginWithEmail, signupWithEmail, loginWithGoogle, requestPasswordReset, switchDemoRole } =
    usePlatform();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'viewer' | 'creator'>('viewer');
  const [resetMode, setResetMode] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (resetMode) {
        await requestPasswordReset(email);
        setResetMode(false);
      } else if (mode === 'signup') {
        const ok = await signupWithEmail({ email, password, displayName, username, role });
        if (ok) navigate(role === 'creator' ? '/dashboard' : '/explore');
      } else {
        const ok = await loginWithEmail(email, password);
        if (ok) navigate('/explore');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    try {
      const ok = await loginWithGoogle();
      if (ok) navigate('/explore');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSwitch = async (targetRole: 'viewer' | 'creator' | 'admin') => {
    if (targetRole === 'admin' && !showAdminPrompt) {
      setShowAdminPrompt(true);
      return;
    }
    setSubmitting(true);
    try {
      const ok = await switchDemoRole(targetRole, targetRole === 'admin' ? adminPasscode : undefined);
      if (ok) {
        navigate(targetRole === 'admin' ? '/admin' : targetRole === 'creator' ? '/dashboard' : '/explore');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Main Auth Form */}
      <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#101014] p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <StreamUpLogo size={32} />
          <div>
            <h1 className="text-2xl font-bold text-white">
              {resetMode ? 'Reset Password' : mode === 'signup' ? 'Create your STREAM UP account' : 'Sign in to STREAM UP'}
            </h1>
            <p className="text-xs text-neutral-400">Your Stream, Your Earnings.</p>
          </div>
        </div>

        {!resetMode && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="w-full rounded-lg border border-white/15 bg-[#16161C] px-4 py-2.5 text-sm font-semibold text-white hover:border-white/30 transition-colors"
          >
            Continue with Google
          </button>
        )}

        <div className="relative flex items-center justify-center">
          <span className="border-t border-white/10 w-full" />
          <span className="bg-[#101014] px-3 text-xs text-neutral-500 whitespace-nowrap">or with email</span>
          <span className="border-t border-white/10 w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && !resetMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="auth-display-name" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Display Name
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Rohan Sharma"
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="auth-username" className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Username
                </label>
                <input
                  id="auth-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="rohan_live"
                  className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-neutral-300 mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
            />
          </div>

          {!resetMode && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>
          )}

          {mode === 'signup' && !resetMode && (
            <div>
              <span className="block text-xs font-medium text-neutral-300 mb-1.5">Account Type</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('viewer')}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    role === 'viewer'
                      ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-white'
                      : 'border-white/10 bg-[#08080A] text-neutral-400'
                  }`}
                >
                  <p className="font-semibold">Viewer</p>
                  <p className="text-[11px] opacity-80">Watch LIVE, chat & send Superchats</p>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('creator')}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                    role === 'creator'
                      ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-white'
                      : 'border-white/10 bg-[#08080A] text-neutral-400'
                  }`}
                >
                  <p className="font-semibold">Creator</p>
                  <p className="text-[11px] opacity-80">Launch channel & earn 85% Superchats</p>
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A] transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : resetMode
                ? 'Send Password Reset Link'
                : mode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => setResetMode((prev) => !prev)}
            className="hover:text-white inline-flex items-center gap-1"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>{resetMode ? 'Back to Sign In' : 'Forgot password?'}</span>
          </button>

          {mode === 'login' ? (
            <button type="button" onClick={() => navigate('/signup')} className="text-[#FF5A1F] font-semibold">
              Need an account? Sign up
            </button>
          ) : (
            <button type="button" onClick={() => navigate('/login')} className="text-[#FF5A1F] font-semibold">
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>

      {/* Role Workspace Switcher */}
      <aside className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#101014] p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#FF5A1F]" />
            <span>Instant Role Workspaces</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Explore STREAM UP with verified server-issued session tokens across Viewer, Creator, and Admin roles.
          </p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleDemoSwitch('viewer')}
            className="w-full rounded-xl border border-white/10 bg-[#15151B] p-4 text-left hover:border-[#FF5A1F]/60 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Rohan Sharma · Viewer</span>
              <span className="text-xs font-medium text-[#FF5A1F]">Enter</span>
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Watch live rooms, join Fan Clubs, earn Stream Rewards, and send Superchats.
            </p>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleDemoSwitch('creator')}
            className="w-full rounded-xl border border-white/10 bg-[#15151B] p-4 text-left hover:border-[#FF5A1F]/60 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Arjun Mehta · Creator</span>
              <span className="text-xs font-medium text-[#FF5A1F]">Enter</span>
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Broadcast in Go LIVE Studio, run Live Battle Mode, manage wallet & sponsorships.
            </p>
          </button>

          <div className="rounded-xl border border-white/10 bg-[#15151B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-[#FF5A1F]" />
                Platform Admin
              </span>
              {!showAdminPrompt && (
                <button
                  type="button"
                  onClick={() => setShowAdminPrompt(true)}
                  className="text-xs font-semibold text-[#FF5A1F]"
                >
                  Unlock
                </button>
              )}
            </div>
            <p className="text-xs text-neutral-400">
              {data?.adminBootstrapRequired
                ? 'First-run setup: choose an admin passcode (6+ chars) to claim admin governance.'
                : 'Enter the configured admin passcode to access moderation and payout approvals.'}
            </p>
            {showAdminPrompt && (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Admin passcode"
                  aria-label="Admin passcode"
                  className="flex-1 rounded-lg border border-white/10 bg-[#08080A] px-3 py-2 text-xs text-white focus:border-[#FF5A1F] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoSwitch('admin')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FF5A1F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#FF6E3A]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Verify</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

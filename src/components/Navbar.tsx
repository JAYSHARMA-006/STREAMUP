import React, { useState } from 'react';
import { Bell, Lock, Menu, Radio, ShieldCheck, User, Wallet, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { StreamUpLogo } from './StreamUpLogo';

interface NavbarProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export function Navbar({ currentPath, navigate }: NavbarProps) {
  const { data } = usePlatform();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentUser = data?.currentUser || null;
  const unreadCount = data?.notifications.filter((n) => !n.read).length || 0;
  const brandName = data?.settings.platformName || 'STREAM UP';
  const logoVariant = data?.settings.logoVariant || 'signal_arrow';

  const navItems = [
    { label: 'Explore', path: '/explore' },
    { label: 'Categories', path: '/categories' },
    { label: 'Fan Club', path: '/fan-club' },
    { label: 'Sponsorships', path: '/sponsorships' },
    currentUser?.role === 'ceo'
      ? { label: 'CEO Center', path: '/ceo/dashboard' }
      : currentUser?.role === 'admin'
        ? { label: 'Admin', path: '/admin' }
        : { label: 'Creator Studio', path: currentUser?.role === 'creator' ? '/dashboard' : '/studio' },
  ];

  const handleNav = (path: string) => {
    navigate(path);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08080A]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-lg font-extrabold tracking-tight text-[#FAFAFA] hover:opacity-90 transition-opacity"
        >
          <StreamUpLogo size={28} variant={logoVariant} />
          <span>{brandName}</span>
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-neutral-300" aria-label="Primary">
          {navItems.map((item) => {
            const active = currentPath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active
                    ? 'border-[#FF5A1F] text-white'
                    : 'border-transparent text-neutral-400 hover:text-white hover:border-white/30'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action + compact signed-in utility */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('/notifications')}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
                className="relative hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#101014] text-neutral-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF5A1F] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  handleNav(
                    currentUser.role === 'ceo'
                      ? '/ceo/dashboard'
                      : currentUser.role === 'creator'
                        ? '/wallet'
                        : '/profile',
                  )
                }
                aria-label="Account and Wallet"
                className="hidden sm:inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#101014] px-3 text-xs font-medium text-neutral-200 hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
              >
                {currentUser.role === 'ceo' ? (
                  <Lock className="h-3.5 w-3.5 text-[#FF5A1F]" />
                ) : currentUser.role === 'creator' ? (
                  <Wallet className="h-3.5 w-3.5 text-[#FF5A1F]" />
                ) : currentUser.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A1F]" />
                ) : (
                  <User className="h-3.5 w-3.5 text-[#FF5A1F]" />
                )}
                <span className="max-w-[110px] truncate">{currentUser.displayName}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('/studio')}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FF5A1F] px-4 text-xs font-semibold text-white hover:bg-[#FF6E3A] transition-colors whitespace-nowrap shrink-0"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>Go LIVE</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/login')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#FF5A1F] px-4 text-xs font-semibold text-white hover:bg-[#FF6E3A] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Get Started</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#101014] text-neutral-200"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#0D0D11] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => handleNav(item.path)}
              className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium ${
                currentPath === item.path ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]' : 'text-neutral-300 hover:bg-white/5'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleNav('/profile')}
              className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-200"
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => handleNav('/notifications')}
              className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-200"
            >
              Notifications ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => handleNav('/wallet')}
              className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-200"
            >
              Creator Wallet
            </button>
            <button
              type="button"
              onClick={() => handleNav('/settings')}
              className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-200"
            >
              Settings
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

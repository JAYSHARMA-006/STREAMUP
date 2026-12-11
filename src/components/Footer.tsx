import React from 'react';
import { usePlatform } from '../context/PlatformContext';
import { StreamUpLogo } from './StreamUpLogo';

interface FooterProps {
  navigate: (path: string) => void;
}

export function Footer({ navigate }: FooterProps) {
  const { data } = usePlatform();
  const brandName = data?.settings.platformName || 'STREAM UP';
  const tagline = data?.settings.tagline || 'Your Stream, Your Earnings.';
  const logoVariant = data?.settings.logoVariant || 'signal_arrow';
  const creatorShare = data?.settings.creatorSharePct ?? 85;

  const link = (label: string, path: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        navigate(path);
      }}
      className="text-sm text-neutral-400 hover:text-white transition-colors"
    >
      {label}
    </a>
  );

  return (
    <footer className="border-t border-white/10 bg-[#08080A] mt-16">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-base font-bold text-white">
              <StreamUpLogo size={24} variant={logoVariant} />
              <span>{brandName}</span>
            </div>
            <p className="text-sm text-neutral-400 max-w-xs">
              {tagline} Live-only broadcasting built for Indian creators with transparent {creatorShare}% Superchat revenue.
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Discover</h3>
            <div className="flex flex-col gap-2">
              {link('Explore LIVE', '/explore')}
              {link('LIVE Categories', '/categories')}
              {link('Fan Clubs', '/fan-club')}
              {link('Sponsorship Marketplace', '/sponsorships')}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Creators</h3>
            <div className="flex flex-col gap-2">
              {link('Go LIVE Studio', '/studio')}
              {link('Creator Dashboard', '/dashboard')}
              {link('Creator Wallet', '/wallet')}
              {link('Transaction History', '/transactions')}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Trust & Governance</h3>
            <div className="flex flex-col gap-2">
              {link('Privacy Policy', '/privacy')}
              {link('Terms and Conditions', '/terms')}
              {link('Community Guidelines', '/guidelines')}
              {link('Admin Governance', '/admin')}
              {link('CEO Command Center', '/ceo/dashboard')}
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} {brandName}. Live-Only Broadcasting — Zero Permanent VOD Storage.</p>
          <p>Support: support@streamup.in</p>
        </div>
      </div>
    </footer>
  );
}

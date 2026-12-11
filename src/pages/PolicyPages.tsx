import React from 'react';

export function PolicyPage({ type }: { type: 'privacy' | 'terms' | 'guidelines' }) {
  if (type === 'privacy') {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
        <p className="text-sm text-neutral-300 leading-relaxed">
          STREAM UP is a live-only streaming platform. We do not permanently store recorded video streams or operate a
          VOD archive. We retain only account profiles, creator channel metadata, live stream session analytics, chat
          messages, verified Superchat payment records, and payout compliance logs.
        </p>
        <section className="space-y-2 text-sm text-neutral-400">
          <h2 className="text-lg font-semibold text-white">Data Minimization & Financial Credentials</h2>
          <p>
            Superchat and Fan Club payments are processed securely through Razorpay. Full card, UPI PIN, or banking
            secrets are never stored on STREAM UP servers; only masked payout identifiers and last-4 PAN verification
            status are retained for Indian tax and payout compliance.
          </p>
        </section>
      </div>
    );
  }

  if (type === 'terms') {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
        <h1 className="text-3xl font-bold text-white">Terms and Conditions</h1>
        <p className="text-sm text-neutral-300 leading-relaxed">
          By broadcasting or viewing on STREAM UP, you agree to abide by Indian law, copyright protections, and
          transparent creator monetization terms. Creators receive the active platform commission split (default 85%) on
          server-verified Razorpay Superchat and Fan Club transactions.
        </p>
        <section className="space-y-2 text-sm text-neutral-400">
          <h2 className="text-lg font-semibold text-white">No Wagering & Non-Cash Rewards</h2>
          <p>
            Live Battle Mode and Stream Rewards points are strictly non-wagering community engagement features. Points
            cannot be exchanged for cash or wagered.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-bold text-white">Community Guidelines</h1>
      <p className="text-sm text-neutral-300 leading-relaxed">
        STREAM UP prioritizes creator safety, respectful live interaction, and age-appropriate broadcasts. Harassment,
        hate speech, spam phishing links, unauthorized copyrighted broadcasts, and deceptive sponsorships are strictly
        prohibited.
      </p>
      <section className="space-y-2 text-sm text-neutral-400">
        <h2 className="text-lg font-semibold text-white">Moderation & Copyright Complaints</h2>
        <p>
          Creators have instant slow-mode, timeout, and block controls in every live room. Viewers can submit safety or
          copyright reports directly from any live watch page; administrators can immediately terminate violating
          live broadcasts.
        </p>
      </section>
    </div>
  );
}

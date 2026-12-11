import React, { useState } from 'react';
import { ArrowDownToLine, CheckCircle2, Landmark, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import type { PayoutMethod } from '../types/platform';
import { formatInr } from '../utils/platformLogic';

interface WalletPageProps {
  mode: 'wallet' | 'transactions';
  navigate: (path: string) => void;
}

export function WalletAndTransactionsPage({ mode, navigate }: WalletPageProps) {
  const { data, savePayoutDetails, submitWithdrawal } = usePlatform();
  const user = data?.currentUser || null;
  const wallet = data?.wallet || null;

  const [upiId, setUpiId] = useState(wallet?.upiId || '');
  const [bankMasked, setBankMasked] = useState(wallet?.bankAccountMasked || '');
  const [ifscCode, setIfscCode] = useState(wallet?.ifscCode || '');
  const [withdrawAmount, setWithdrawAmount] = useState(1000);
  const [withdrawMethod, setWithdrawMethod] = useState<PayoutMethod>('upi');
  const [txFilter, setTxFilter] = useState<'all' | 'superchat_credit' | 'membership_credit' | 'withdrawal'>('all');

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Creator Wallet & Transactions</h1>
        <p className="text-sm text-neutral-400">Sign in to inspect your verified Superchat balance and payouts.</p>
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

  const transactions = (data?.transactions || []).filter((t) => txFilter === 'all' || t.type === txFilter);
  const withdrawals = data?.withdrawals || [];
  const superchats = data?.superchats || [];

  const handleSavePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    await savePayoutDetails({ upiId, bankAccountMasked: bankMasked, ifscCode });
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const dest = withdrawMethod === 'upi' ? upiId || wallet?.upiId || '' : bankMasked || wallet?.bankAccountMasked || '';
    await submitWithdrawal({
      amountInr: withdrawAmount,
      method: withdrawMethod,
      destination: dest,
    });
  };

  if (mode === 'transactions') {
    return (
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Transaction History</h1>
            <p className="text-sm text-neutral-400 mt-1">
              Server-verified Superchats, Fan Club payouts, and withdrawal settlements.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#101014] p-1">
            {(
              [
                ['all', 'All'],
                ['superchat_credit', 'Superchats'],
                ['membership_credit', 'Memberships'],
                ['withdrawal', 'Withdrawals'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTxFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  txFilter === key ? 'bg-[#FF5A1F] text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#101014] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-[#15151B] text-neutral-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Description</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-neutral-500">
                      No transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4 font-mono-tabular text-neutral-400">{tx.referenceId}</td>
                      <td className="py-3 px-4 text-neutral-200">{tx.description}</td>
                      <td className="py-3 px-4 capitalize text-neutral-300">{tx.status}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-white">
                        {formatInr(tx.amountInr)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Superchat Log */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white">Verified Superchat Log</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {superchats.map((sc) => (
              <div key={sc.id} className="rounded-xl border border-white/10 bg-[#101014] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    {sc.senderName} → {sc.creatorName}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#FF5A1F]">{formatInr(sc.amountInr)}</span>
                </div>
                <p className="text-xs text-neutral-300">"{sc.message}"</p>
                <p className="text-[11px] font-mono-tabular text-neutral-500">
                  Creator Share: {formatInr(sc.creatorShareInr)} · Order: {sc.razorpayOrderId}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Creator Wallet & Payouts</h1>
          <p className="text-sm text-neutral-400 mt-1">
            KYC-verified UPI & Indian bank payouts. Minimum withdrawal: ₹{data?.settings.minWithdrawalInr ?? 500}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/transactions')}
          className="rounded-lg border border-white/15 bg-[#101014] px-4 py-2 text-xs font-semibold text-white hover:border-white/30"
        >
          View Full Transaction Ledger
        </button>
      </div>

      {/* Wallet Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Available for Withdrawal</p>
          <p className="mt-1 text-3xl font-bold text-[#FF5A1F] font-mono-tabular">
            {formatInr(wallet?.availableBalanceInr ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">Pending Payouts</p>
          <p className="mt-1 text-3xl font-bold text-white font-mono-tabular">
            {formatInr(wallet?.pendingBalanceInr ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#101014] p-5">
          <p className="text-xs text-neutral-400">KYC Verification</p>
          <p className="mt-1 text-lg font-bold text-white flex items-center gap-2 capitalize">
            {user.kycStatus === 'verified' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-amber-400" />
            )}
            <span>{user.kycStatus}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Request Withdrawal */}
        <form
          onSubmit={handleWithdraw}
          className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <ArrowDownToLine className="h-4 w-4 text-[#FF5A1F]" />
            <span>Request Payout Withdrawal</span>
          </h2>
          <div>
            <label htmlFor="wd-amount" className="block text-xs font-medium text-neutral-300 mb-1.5">
              Amount (INR)
            </label>
            <input
              id="wd-amount"
              type="number"
              min={data?.settings.minWithdrawalInr ?? 500}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm font-mono-tabular text-white focus:border-[#FF5A1F] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="wd-method" className="block text-xs font-medium text-neutral-300 mb-1.5">
              Payout Method
            </label>
            <select
              id="wd-method"
              value={withdrawMethod}
              onChange={(e) => setWithdrawMethod(e.target.value as PayoutMethod)}
              className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
            >
              <option value="upi">Instant UPI ({upiId || wallet?.upiId || 'Configure below'})</option>
              <option value="bank_transfer">Bank Account ({bankMasked || wallet?.bankAccountMasked || 'Configure below'})</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#FF5A1F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#FF6E3A]"
          >
            Submit Withdrawal Request
          </button>
        </form>

        {/* Configure Masked Payout Details */}
        <form
          onSubmit={handleSavePayout}
          className="lg:col-span-6 rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[#FF5A1F]" />
            <span>UPI & Masked Bank Details</span>
          </h2>
          <div>
            <label htmlFor="payout-upi" className="block text-xs font-medium text-neutral-300 mb-1.5">
              UPI ID
            </label>
            <input
              id="payout-upi"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="creator@okhdfcbank"
              className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="payout-bank" className="block text-xs font-medium text-neutral-300 mb-1.5">
                Masked Bank Account
              </label>
              <input
                id="payout-bank"
                type="text"
                value={bankMasked}
                onChange={(e) => setBankMasked(e.target.value)}
                placeholder="HDFC •••• 7412"
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="payout-ifsc" className="block text-xs font-medium text-neutral-300 mb-1.5">
                IFSC Code
              </label>
              <input
                id="payout-ifsc"
                type="text"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value)}
                placeholder="HDFC0001204"
                className="w-full rounded-lg border border-white/10 bg-[#08080A] px-3.5 py-2.5 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg border border-white/15 bg-[#181820] px-4 py-2.5 text-sm font-semibold text-white hover:border-white/30"
          >
            Save Payout Preferences
          </button>
        </form>
      </div>

      {/* Withdrawal Requests List */}
      <div className="rounded-xl border border-white/10 bg-[#101014] p-6 space-y-4">
        <h2 className="text-base font-bold text-white">Withdrawal Requests</h2>
        {withdrawals.length === 0 ? (
          <p className="text-xs text-neutral-400">No withdrawal requests submitted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {withdrawals.map((wd) => (
              <div
                key={wd.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#15151B] px-4 py-3 text-xs"
              >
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
        )}
      </div>
    </div>
  );
}

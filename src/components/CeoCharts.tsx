import React from 'react';
import type { DailyAnalyticsPoint } from '../types/platform';
import { formatInr } from '../utils/platformLogic';

export function RevenueTrendChart({ points }: { points: DailyAnalyticsPoint[] }) {
  const slice = points.slice(-14);
  const maxVal = Math.max(100, ...slice.map((p) => p.superchatRevenueInr));
  const totalSuperchat = slice.reduce((s, p) => s + p.superchatRevenueInr, 0);
  const totalCommission = slice.reduce((s, p) => s + p.platformCommissionInr, 0);

  return (
    <div className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">Superchat Revenue vs Platform Commission</h3>
          <p className="text-xs text-neutral-400">
            Last {slice.length} days · {formatInr(totalSuperchat)} gross · {formatInr(totalCommission)} commission
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-neutral-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#FF5A1F]" />
            Superchat Volume
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Platform Commission
          </span>
        </div>
      </div>

      <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-white/10 pb-2">
        {slice.map((pt) => {
          const revH = Math.max(6, Math.round((pt.superchatRevenueInr / maxVal) * 100));
          const comH = Math.max(4, Math.round((pt.platformCommissionInr / maxVal) * 100));
          return (
            <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group">
              <div className="w-full flex items-end justify-center gap-0.5 h-full">
                <div
                  title={`${pt.date}: Superchats ${formatInr(pt.superchatRevenueInr)}`}
                  style={{ height: `${revH}%` }}
                  className="w-2.5 sm:w-3 rounded-t bg-[#FF5A1F]/85 group-hover:bg-[#FF5A1F] transition-colors"
                />
                <div
                  title={`${pt.date}: Commission ${formatInr(pt.platformCommissionInr)}`}
                  style={{ height: `${comH}%` }}
                  className="w-1.5 sm:w-2 rounded-t bg-emerald-400/80 group-hover:bg-emerald-400 transition-colors"
                />
              </div>
              <span className="text-[9px] text-neutral-500 font-mono-tabular hidden sm:block">
                {pt.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ViewerAndStreamingChart({ points }: { points: DailyAnalyticsPoint[] }) {
  const slice = points.slice(-14);
  const w = 560;
  const h = 150;
  const maxViewers = Math.max(100, ...slice.map((p) => p.activeViewersPeak));
  const maxHours = Math.max(10, ...slice.map((p) => p.streamingHours));

  const viewerPath = slice
    .map((pt, i) => {
      const x = slice.length === 1 ? w / 2 : (i / (slice.length - 1)) * (w - 20) + 10;
      const y = h - 14 - (pt.activeViewersPeak / maxViewers) * (h - 32);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const hoursPath = slice
    .map((pt, i) => {
      const x = slice.length === 1 ? w / 2 : (i / (slice.length - 1)) * (w - 20) + 10;
      const y = h - 14 - (pt.streamingHours / maxHours) * (h - 32);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const peakMax = Math.max(0, ...slice.map((p) => p.activeViewersPeak));
  const avgRetention =
    slice.length > 0
      ? Math.round(slice.reduce((s, p) => s + p.creatorRetentionPct, 0) / slice.length)
      : 0;

  return (
    <div className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">Peak Concurrent Viewers & Daily Streaming Hours</h3>
          <p className="text-xs text-neutral-400">
            Peak {peakMax.toLocaleString('en-IN')} viewers · Avg creator retention {avgRetention}%
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-neutral-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-[#FF5A1F]" />
            Peak Viewers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full bg-amber-300" />
            Streaming Hours
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
        <line x1="10" y1={h - 14} x2={w - 10} y2={h - 14} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="10" y1={h / 2} x2={w - 10} y2={h / 2} stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
        <path d={hoursPath} fill="none" stroke="#FCD34D" strokeWidth="2.2" strokeLinecap="round" />
        <path d={viewerPath} fill="none" stroke="#FF5A1F" strokeWidth="2.8" strokeLinecap="round" />
        {slice.map((pt, i) => {
          const x = slice.length === 1 ? w / 2 : (i / (slice.length - 1)) * (w - 20) + 10;
          const y = h - 14 - (pt.activeViewersPeak / maxViewers) * (h - 32);
          return <circle key={pt.date} cx={x} cy={y} r="3" fill="#FF5A1F" />;
        })}
      </svg>
    </div>
  );
}

export function ExecutiveSplitBarChart({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; value: number; formatted: string; colorClass: string }>;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="rounded-xl border border-white/10 bg-[#111116] p-5 space-y-3.5">
      <h3 className="text-sm font-bold text-white">{title}</h3>
      <div className="space-y-3">
        {items.map((item) => {
          const pct = Math.max(4, Math.round((item.value / max) * 100));
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-300">{item.label}</span>
                <span className="font-mono-tabular font-semibold text-white">{item.formatted}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                <div className={`h-full rounded-full ${item.colorClass}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

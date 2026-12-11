import React, { useState } from 'react';
import { Radio } from 'lucide-react';
import type { LiveStream } from '../types/platform';
import { formatCompactCount } from '../utils/platformLogic';

interface StreamCardProps {
  stream: LiveStream;
  isNewCreator?: boolean;
  onWatch: (streamId: string) => void;
  onChannel?: (username: string) => void;
}

export function StreamCard({ stream, isNewCreator, onWatch, onChannel }: StreamCardProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="group rounded-xl border border-white/10 bg-[#101014] overflow-hidden transition-colors hover:border-white/20">
      <button
        type="button"
        onClick={() => onWatch(stream.id)}
        aria-label={`Watch ${stream.title} live by ${stream.creatorName}`}
        className="relative block w-full aspect-video overflow-hidden bg-[#15151B] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F]"
      >
        {!imgError ? (
          <img
            src={stream.thumbnailUrl}
            alt={stream.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#181820] to-[#0E0E12] p-4 text-center">
            <Radio className="h-8 w-8 text-[#FF5A1F] mb-2" />
            <span className="text-sm font-medium text-neutral-300 line-clamp-1">{stream.title}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute top-3 left-3 flex items-center gap-2">
          {stream.status === 'live' && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FF5A1F] px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
              LIVE
            </span>
          )}
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-medium text-neutral-200">
          <span className="tabular-nums">{formatCompactCount(stream.viewerCount)} watching</span>
          <span className="font-mono-tabular text-[11px] text-neutral-300">{stream.quality}</span>
        </div>
      </button>

      <div className="p-4 space-y-2.5">
        <div className="flex items-start gap-3">
          <img
            src={stream.creatorAvatar}
            alt={stream.creatorName}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-full object-cover border border-white/10 shrink-0 bg-[#181820]"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-white leading-snug line-clamp-2">
              <button
                type="button"
                onClick={() => onWatch(stream.id)}
                className="text-left hover:text-[#FF5A1F] transition-colors"
              >
                {stream.title}
              </button>
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-neutral-400">
              {onChannel ? (
                <button
                  type="button"
                  onClick={() => onChannel(stream.creatorUsername)}
                  className="font-medium text-neutral-300 hover:text-white transition-colors"
                >
                  {stream.creatorName}
                </button>
              ) : (
                <span className="font-medium text-neutral-300">{stream.creatorName}</span>
              )}
              <span aria-hidden="true">·</span>
              <span>{stream.category}</span>
              {isNewCreator && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FF5A1F] font-medium">New Creator Boost</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

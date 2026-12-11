import React from 'react';
import { ArrowRight } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { formatCompactCount } from '../utils/platformLogic';

interface CategoriesPageProps {
  navigate: (path: string) => void;
}

export function CategoriesPage({ navigate }: CategoriesPageProps) {
  const { data } = usePlatform();
  const categories = data?.categories || [];

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">LIVE Categories</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Explore live creator communities across Gaming, Education, Music, Technology, Podcasts, and more.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => navigate(`/explore?category=${encodeURIComponent(cat.name)}`)}
            className="group rounded-xl border border-white/10 bg-[#101014] p-6 text-left hover:border-[#FF5A1F]/60 transition-colors flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white group-hover:text-[#FF5A1F] transition-colors">
                  {cat.name}
                </h2>
                <ArrowRight className="h-4 w-4 text-neutral-500 group-hover:text-[#FF5A1F]" />
              </div>
              <p className="text-sm text-neutral-400">{cat.description}</p>
            </div>
            <p className="text-xs font-mono-tabular text-neutral-300 border-t border-white/10 pt-3">
              {cat.activeStreams} active live streams · {formatCompactCount(cat.totalViewers)} watching now
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

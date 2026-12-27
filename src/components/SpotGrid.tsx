import { Compass, PlusCircle, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SpotWithDistance } from '../utils/filterAndSort';
import { buildSuggestSpotIssueUrl } from '../utils/links';
import { SpotCard } from './SpotCard';

interface SpotGridProps {
  spots: SpotWithDistance[];
  bookmarkedIds: Set<string>;
  loadingSpotId: string | null;
  onRefreshGoogle: (spot: SpotWithDistance) => void;
  onToggleBookmark: (spotId: string) => void;
  onSelectSpot: (spot: SpotWithDistance) => void;
  onResetFilters: () => void;
}

const PAGE_SIZE = 18;

export function SpotGrid({
  spots,
  bookmarkedIds,
  loadingSpotId,
  onRefreshGoogle,
  onToggleBookmark,
  onSelectSpot,
  onResetFilters,
}: SpotGridProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Reset pagination whenever filtered list length changes significantly
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [spots.length]);

  if (spots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#DFD5C0] bg-white/80 px-6 py-16 text-center dark:border-stone-700 dark:bg-[#1E1C19]">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EDE2] text-[#E86A33] dark:bg-stone-800">
          <Compass className="h-7 w-7" />
        </div>
        <h3 className="font-editorial mt-4 text-lg font-bold text-stone-900 dark:text-stone-100">
          找不到符合條件的親子景點
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-stone-500 dark:text-stone-400">
          試著放寬幾個篩選條件（例如取消「僅顯示有媒體報導背書」或改選其他縣市），或是直接推薦私房景點給我們收錄！
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 dark:bg-[#E86A33] dark:hover:bg-[#D45822]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>重設全部條件</span>
          </button>
          <a
            href={buildSuggestSpotIssueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C0] bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 transition hover:border-[#2C6E58] hover:text-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
          >
            <PlusCircle className="h-4 w-4" />
            <span>推薦新親子景點</span>
          </a>
        </div>
      </div>
    );
  }

  const visibleSpots = spots.slice(0, visibleCount);
  const remaining = spots.length - visibleSpots.length;

  return (
    <div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleSpots.map((spot) => (
          <SpotCard
            key={spot.id}
            spot={spot}
            isBookmarked={bookmarkedIds.has(spot.id)}
            isRefreshingGoogle={loadingSpotId === spot.id}
            onRefreshGoogle={onRefreshGoogle}
            onToggleBookmark={onToggleBookmark}
            onSelect={onSelectSpot}
          />
        ))}
      </div>

      {remaining > 0 && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="rounded-full border border-[#DFD5C0] bg-white px-7 py-3 text-sm font-semibold text-stone-800 shadow-xs transition hover:border-[#E86A33] hover:text-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            載入更多景點（還有 {remaining} 個）
          </button>
        </div>
      )}
    </div>
  );
}

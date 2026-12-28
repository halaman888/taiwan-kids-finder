import {
  Bookmark,
  CalendarDays,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Newspaper,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useState } from 'react';
import { CATEGORY_STYLE } from '../types';
import type { SpotWithDistance } from '../utils/filterAndSort';
import { formatDistanceKm } from '../utils/geo';
import { buildGoogleMapsUrl } from '../utils/links';
import { CategoryPlaceholder } from './CategoryPlaceholder';

interface SpotCardProps {
  spot: SpotWithDistance;
  isBookmarked: boolean;
  isRefreshingGoogle: boolean;
  onRefreshGoogle: (spot: SpotWithDistance) => void;
  onToggleBookmark: (spotId: string) => void;
  onSelect: (spot: SpotWithDistance) => void;
}

export function SpotCard({
  spot,
  isBookmarked,
  isRefreshingGoogle,
  onRefreshGoogle,
  onToggleBookmark,
  onSelect,
}: SpotCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const categoryStyle = CATEGORY_STYLE[spot.category];
  const primaryEndorsement = spot.endorsements[0];
  const extraEndorsements = Math.max(0, spot.endorsements.length - 1);
  const upcomingCount = spot.upcomingEvents?.length ?? 0;
  const displayTags = spot.tags
    .filter((tag) => !tag.startsWith('適合'))
    .slice(0, 4);

  const live = spot.liveGoogle;
  const effectiveRating = live?.rating ?? spot.rating;
  const effectiveReviewCount = live?.userRatingCount ?? spot.reviewCount;
  const effectiveMapsUrl = live?.googleMapsUri || buildGoogleMapsUrl(spot);

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-[#E7DEC9] bg-white shadow-sm shadow-stone-900/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-stone-900/10 dark:border-stone-800 dark:bg-[#1E1C19]">
      {/* Visual Cover */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(spot)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(spot);
          }
        }}
        className="relative aspect-[16/10] w-full cursor-pointer overflow-hidden bg-[#F3EDE2] dark:bg-stone-900"
      >
        {spot.imageUrl && !imgFailed ? (
          <img
            src={spot.imageUrl}
            alt={`${spot.name} — ${spot.city}${spot.category}`}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-103"
          />
        ) : (
          <CategoryPlaceholder
            category={spot.category}
            name={spot.name}
            city={spot.city}
          />
        )}

        {/* Top-left Location Pill */}
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-stone-950/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            <MapPin className="h-3 w-3 text-[#F9B98A]" />
            {spot.city}
            {spot.district ? ` ${spot.district}` : ''}
          </span>
          {spot.distanceKm !== null && (
            <span className="inline-flex items-center rounded-full bg-[#2C6E58]/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
              {formatDistanceKm(spot.distanceKm)}
            </span>
          )}
        </div>

        {/* Top-right Bookmark Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(spot.id);
          }}
          aria-label={isBookmarked ? `從口袋名單移除 ${spot.name}` : `收藏 ${spot.name} 至口袋名單`}
          aria-pressed={isBookmarked}
          className={`absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-sm transition ${
            isBookmarked
              ? 'bg-[#E86A33] text-white shadow-sm'
              : 'bg-white/88 text-stone-700 hover:bg-white hover:text-[#E86A33] dark:bg-stone-900/80 dark:text-stone-200'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Category + Credibility + Upcoming Events Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${categoryStyle.softBg} ${categoryStyle.darkSoftBg} ${categoryStyle.text} ${categoryStyle.darkText}`}
          >
            {spot.category}
          </span>

          {primaryEndorsement && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#215443] dark:bg-emerald-950/60 dark:text-emerald-300">
              <Newspaper className="h-3 w-3 shrink-0" />
              <span>{primaryEndorsement.media}推薦</span>
              {extraEndorsements > 0 && <span>+{extraEndorsements}</span>}
            </span>
          )}

          {upcomingCount > 0 && (
            <button
              type="button"
              onClick={() => onSelect(spot)}
              className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-[#C24F1D] transition hover:bg-orange-100 dark:bg-orange-950/60 dark:text-orange-300"
            >
              <CalendarDays className="h-3 w-3 shrink-0" />
              <span>近期 {upcomingCount} 檔活動</span>
            </button>
          )}
        </div>

        {/* Title */}
        <button
          type="button"
          onClick={() => onSelect(spot)}
          className="mt-2.5 text-left"
        >
          <h2 className="font-editorial line-clamp-1 text-lg font-bold tracking-tight text-stone-900 transition group-hover:text-[#E86A33] dark:text-stone-100 dark:group-hover:text-[#F58B5B]">
            {spot.name}
          </h2>
        </button>

        {/* Google Rating Strip + One-Click Refresh */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          {effectiveRating !== null ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50/90 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950/45 dark:text-amber-200">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              <span>{effectiveRating.toFixed(1)}</span>
              {effectiveReviewCount !== null && (
                <span className="font-medium text-amber-800/80 dark:text-amber-300/80">
                  ({effectiveReviewCount.toLocaleString('zh-TW')} 則)
                </span>
              )}
              {live ? (
                <span className="rounded bg-emerald-600/15 px-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  即時
                </span>
              ) : (
                spot.ratingUpdatedAt && (
                  <span className="ml-0.5 text-[10px] font-normal text-amber-700/75 dark:text-amber-400/75">
                    · {spot.ratingUpdatedAt}
                  </span>
                )
              )}
            </div>
          ) : (
            <span className="inline-flex items-center rounded-xl bg-[#F3EDE2] px-2.5 py-1 text-[11px] font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-400">
              政府資料收錄
            </span>
          )}

          <button
            type="button"
            disabled={isRefreshingGoogle}
            onClick={() => onRefreshGoogle(spot)}
            title="一鍵更新此景點最新 Google 星等與評論"
            className="inline-flex items-center gap-1 rounded-lg border border-[#DFD5C0] bg-[#FAF7F2] px-2 py-1 text-[11px] font-semibold text-stone-600 transition hover:border-[#2C6E58] hover:text-[#2C6E58] disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
          >
            {isRefreshingGoogle ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            <span>{isRefreshingGoogle ? '更新中' : live ? '看評論' : '更新評分'}</span>
          </button>
        </div>

        {/* Description */}
        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          {spot.description}
        </p>

        {/* Practical Parent Tags */}
        {displayTags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {displayTags.map((tag) => (
              <span
                key={tag}
                className="rounded-lg bg-[#FAF7F2] px-2 py-0.5 text-[11px] font-medium text-stone-600 ring-1 ring-[#E7DEC9]/90 dark:bg-stone-900 dark:text-stone-300 dark:ring-stone-700"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Bottom Actions */}
        <div className="mt-auto flex items-center gap-2 pt-4">
          <button
            type="button"
            onClick={() => onSelect(spot)}
            className="flex-1 rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-stone-800 transition hover:border-stone-400 hover:bg-[#F3EDE2] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
          >
            查看詳情
          </button>
          <a
            href={effectiveMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-[1.45] items-center justify-center gap-1.5 rounded-xl bg-[#E86A33] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#D45822]"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Google 地圖評價與導航</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
          </a>
        </div>
      </div>
    </article>
  );
}

import {
  ArrowDownWideNarrow,
  Award,
  Baby,
  Car,
  CloudRain,
  Footprints,
  LocateFixed,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Ticket,
} from 'lucide-react';
import { useState } from 'react';
import {
  AGE_GROUP_META,
  QUICK_TAG_META,
  SPOT_CATEGORIES,
  TAIWAN_CITIES,
  type AgeFilterKey,
  type FilterState,
  type QuickTagKey,
  type SortOption,
  type SpotCategory,
} from '../types';
import type { GeoStatus } from '../hooks/useGeolocation';

interface FilterBarProps {
  filters: FilterState;
  onChange: (updater: (prev: FilterState) => FilterState) => void;
  onReset: () => void;
  cityCounts: Map<string, number>;
  resultCount: number;
  totalCount: number;
  geoStatus: GeoStatus;
  geoMessage: string | null;
  onRequestLocation: () => void;
}

function QuickTagIcon({ tagKey }: { tagKey: QuickTagKey }) {
  switch (tagKey) {
    case 'rainy':
      return <CloudRain className="h-3.5 w-3.5" />;
    case 'free':
      return <Ticket className="h-3.5 w-3.5" />;
    case 'stroller':
      return <Footprints className="h-3.5 w-3.5" />;
    case 'nursing':
      return <Baby className="h-3.5 w-3.5" />;
    case 'parking':
      return <Car className="h-3.5 w-3.5" />;
  }
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  cityCounts,
  resultCount,
  totalCount,
  geoStatus,
  geoMessage,
  onRequestLocation,
}: FilterBarProps) {
  const [mobileAdvancedOpen, setMobileAdvancedOpen] = useState(false);

  const activeAdvancedCount =
    (filters.onlyRating4Plus ? 1 : 0) +
    (filters.onlyEndorsed ? 1 : 0) +
    filters.quickTags.length +
    filters.ageGroups.length;

  const hasAnyFilter =
    filters.query.trim() !== '' ||
    filters.city !== '全部' ||
    filters.category !== '全部' ||
    filters.onlyBookmarked ||
    activeAdvancedCount > 0;

  const toggleQuickTag = (key: QuickTagKey) => {
    onChange((prev) => ({
      ...prev,
      quickTags: prev.quickTags.includes(key)
        ? prev.quickTags.filter((k) => k !== key)
        : [...prev.quickTags, key],
    }));
  };

  const toggleAgeGroup = (key: AgeFilterKey) => {
    onChange((prev) => ({
      ...prev,
      ageGroups: prev.ageGroups.includes(key)
        ? prev.ageGroups.filter((k) => k !== key)
        : [...prev.ageGroups, key],
    }));
  };

  const handleSortChange = (nextSort: SortOption) => {
    if (nextSort === 'distance' && geoStatus !== 'granted') {
      onRequestLocation();
    }
    onChange((prev) => ({ ...prev, sortBy: nextSort }));
  };

  return (
    <section
      aria-label="景點智慧篩選工具列"
      className="rounded-3xl border border-[#E7DEC9] bg-white/95 p-4 shadow-sm shadow-stone-900/5 sm:p-5 dark:border-stone-800 dark:bg-[#1E1C19]"
    >
      {/* Row 1: City + Geolocation + Sort + Mobile Expand */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* City Selector */}
        <div className="relative flex items-center">
          <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-[#E86A33]" />
          <select
            id="city-filter-select"
            aria-label="選擇縣市"
            value={filters.city}
            onChange={(e) => onChange((prev) => ({ ...prev, city: e.target.value }))}
            className="appearance-none rounded-full border border-[#DFD5C0] bg-[#FAF7F2] py-2 pl-9 pr-8 text-sm font-semibold text-stone-800 transition hover:border-[#E86A33] focus:border-[#E86A33] focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            {TAIWAN_CITIES.map((city) => {
              const count = city === '全部' ? totalCount : (cityCounts.get(city) ?? 0);
              return (
                <option key={city} value={city}>
                  {city === '全部' ? `全台縣市 (${count})` : `${city} (${count})`}
                </option>
              );
            })}
          </select>
        </div>

        {/* Geolocation Button */}
        <button
          id="nearby-locate-btn"
          type="button"
          onClick={onRequestLocation}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
            geoStatus === 'granted'
              ? 'border-[#2C6E58] bg-[#2C6E58]/10 text-[#2C6E58] dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-[#DFD5C0] bg-[#FAF7F2] text-stone-700 hover:border-[#2C6E58] hover:text-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200'
          }`}
        >
          <LocateFixed className={`h-3.5 w-3.5 ${geoStatus === 'locating' ? 'animate-spin' : ''}`} />
          <span>
            {geoStatus === 'locating'
              ? '定位中...'
              : geoStatus === 'granted'
                ? '已定位・看附近'
                : '依距離由近到遠'}
          </span>
        </button>

        {/* Sort Selector */}
        <div className="relative ml-auto flex items-center">
          <ArrowDownWideNarrow className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-stone-500" />
          <select
            id="sort-select"
            aria-label="排序方式"
            value={filters.sortBy}
            onChange={(e) => handleSortChange(e.target.value as SortOption)}
            className="appearance-none rounded-full border border-[#DFD5C0] bg-white py-2 pl-8 pr-7 text-xs font-semibold text-stone-700 transition focus:border-[#E86A33] focus:outline-none sm:text-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
          >
            <option value="recommended">綜合推薦（背書＋評分）</option>
            <option value="rating">Google 星等最高</option>
            <option value="reviews">評論數最多</option>
            <option value="distance">距離最近</option>
          </select>
        </div>

        {/* Mobile Toggle for Credibility & Quick Tags */}
        <button
          type="button"
          onClick={() => setMobileAdvancedOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C0] bg-white px-3 py-2 text-xs font-semibold text-stone-700 sm:hidden dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>進階快篩</span>
          {activeAdvancedCount > 0 && (
            <span className="rounded-full bg-[#E86A33] px-1.5 text-[10px] font-bold text-white">
              {activeAdvancedCount}
            </span>
          )}
        </button>
      </div>

      {/* Geolocation graceful hint */}
      {geoMessage && (
        <p className="mt-2.5 rounded-2xl bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {geoMessage}
        </p>
      )}

      {/* Row 2: Category Pills */}
      <div className="no-scrollbar mt-3.5 flex items-center gap-2 overflow-x-auto pb-1">
        {SPOT_CATEGORIES.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() =>
                onChange((prev) => ({ ...prev, category: cat as '全部' | SpotCategory }))
              }
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-stone-900 text-[#FAF7F2] shadow-xs dark:bg-[#E86A33] dark:text-white'
                  : 'bg-[#F3EDE2] text-stone-700 hover:bg-[#E7DEC9] dark:bg-stone-800/80 dark:text-stone-300 dark:hover:bg-stone-700'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Row 3 & 4: Credibility Switches + Parent Pain-Point & Age Quick Tags */}
      <div className={`${mobileAdvancedOpen ? 'block' : 'hidden'} mt-3.5 space-y-3 border-t border-[#EFE8DA] pt-3.5 sm:block dark:border-stone-800`}>
        {/* Credibility Toggles */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold tracking-wide text-stone-500 dark:text-stone-400">
            口碑把關
          </span>

          <button
            id="toggle-rating-4plus"
            type="button"
            role="switch"
            aria-checked={filters.onlyRating4Plus}
            onClick={() =>
              onChange((prev) => ({ ...prev, onlyRating4Plus: !prev.onlyRating4Plus }))
            }
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              filters.onlyRating4Plus
                ? 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-500/70 dark:bg-amber-950/60 dark:text-amber-200'
                : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-amber-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                filters.onlyRating4Plus
                  ? 'fill-amber-500 text-amber-500'
                  : 'text-amber-500'
              }`}
            />
            <span>僅顯示 Google 4.0★ 以上</span>
            <span
              className={`ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition ${
                filters.onlyRating4Plus ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-700'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  filters.onlyRating4Plus ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <button
            id="toggle-endorsed-only"
            type="button"
            role="switch"
            aria-checked={filters.onlyEndorsed}
            onClick={() =>
              onChange((prev) => ({ ...prev, onlyEndorsed: !prev.onlyEndorsed }))
            }
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              filters.onlyEndorsed
                ? 'border-[#2C6E58] bg-emerald-50 text-[#215443] dark:border-emerald-500/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <Award className="h-3.5 w-3.5 text-[#2C6E58] dark:text-emerald-400" />
            <span>僅顯示有媒體報導背書</span>
            <span
              className={`ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition ${
                filters.onlyEndorsed ? 'bg-[#2C6E58]' : 'bg-stone-300 dark:bg-stone-700'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  filters.onlyEndorsed ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        {/* Parent Pain-Point Quick Filters + Age Groups */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold tracking-wide text-stone-500 dark:text-stone-400">
            爸媽快篩
          </span>

          {QUICK_TAG_META.map((tag) => {
            const active = filters.quickTags.includes(tag.key);
            return (
              <button
                key={tag.key}
                type="button"
                onClick={() => toggleQuickTag(tag.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-[#E86A33] bg-[#E86A33] text-white shadow-xs'
                    : 'border-[#E7DEC9] bg-[#FAF7F2] text-stone-700 hover:border-[#E86A33]/70 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                }`}
              >
                <QuickTagIcon tagKey={tag.key} />
                <span>{tag.label}</span>
              </button>
            );
          })}

          <span className="mx-1 hidden h-4 w-px bg-[#DFD5C0] sm:inline-block dark:bg-stone-700" />

          {AGE_GROUP_META.map((age) => {
            const active = filters.ageGroups.includes(age.key);
            return (
              <button
                key={age.key}
                type="button"
                onClick={() => toggleAgeGroup(age.key)}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-[#2C6E58] bg-[#2C6E58] text-white shadow-xs'
                    : 'border-[#E7DEC9] bg-white text-stone-700 hover:border-[#2C6E58]/70 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                }`}
              >
                {age.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer status bar */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DA] pt-3 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400">
        <p>
          目前符合{' '}
          <strong className="font-bold text-stone-900 dark:text-stone-100">{resultCount}</strong>{' '}
          個親子景點
          {filters.onlyBookmarked && (
            <span className="ml-2 inline-flex items-center rounded-full bg-[#E86A33]/12 px-2 py-0.5 font-semibold text-[#D45822] dark:text-orange-300">
              僅看口袋名單
            </span>
          )}
        </p>

        {hasAnyFilter && (
          <button
            id="reset-filters-btn"
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 font-semibold text-[#E86A33] transition hover:text-[#D45822]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>重設全部條件</span>
          </button>
        )}
      </div>
    </section>
  );
}

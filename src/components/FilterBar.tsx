import {
  ArrowDownWideNarrow,
  Award,
  Baby,
  CalendarDays,
  Car,
  ChevronDown,
  CloudRain,
  Footprints,
  LocateFixed,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Ticket,
} from 'lucide-react';
import { useState } from 'react';
import {
  AGE_GROUP_META,
  QUICK_TAG_META,
  SPOT_CATEGORIES,
  TAIWAN_REGIONS,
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
  districtCounts: Array<[string, number]>;
  resultCount: number;
  totalCount: number;
  geoStatus: GeoStatus;
  geoMessage: string | null;
  onRequestLocation: () => void;
  onOpenRoulette: () => void;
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

const REGION_GROUPS = TAIWAN_REGIONS.filter((r) => r.key !== '全部');

export function FilterBar({
  filters,
  onChange,
  onReset,
  cityCounts,
  districtCounts,
  resultCount,
  totalCount,
  geoStatus,
  geoMessage,
  onRequestLocation,
  onOpenRoulette,
}: FilterBarProps) {
  const [mobileAdvancedOpen, setMobileAdvancedOpen] = useState(false);

  const activeAdvancedCount =
    (filters.onlyRating4Plus ? 1 : 0) +
    (filters.onlyEndorsed ? 1 : 0) +
    (filters.onlyWithEvents ? 1 : 0) +
    filters.quickTags.length +
    filters.ageGroups.length;

  const hasAnyFilter =
    filters.query.trim() !== '' ||
    filters.city !== '全部' ||
    filters.district !== '全部' ||
    filters.category !== '全部' ||
    filters.onlyBookmarked ||
    activeAdvancedCount > 0;

  const handleCityChange = (nextCity: string) => {
    onChange((prev) => ({
      ...prev,
      region: '全部',
      city: nextCity,
      district: '全部',
    }));
  };

  const handleDistrictChange = (nextDistrict: string) => {
    onChange((prev) => ({
      ...prev,
      district: nextDistrict,
    }));
  };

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
      className="rounded-2xl border border-[#E7DEC9] bg-white/95 p-3 shadow-xs shadow-stone-900/5 sm:rounded-3xl sm:p-4 dark:border-stone-800 dark:bg-[#1E1C19]"
    >
      {/* Row 1: Clean City + District Dropdowns (+ Nearby & Sort on desktop) */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {/* City Select (grouped by 北/中/南/東/離島) */}
        <div className="relative flex items-center sm:min-w-[168px]">
          <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-[#E86A33]" />
          <select
            id="city-filter-select"
            aria-label="選擇縣市"
            value={filters.city}
            onChange={(e) => handleCityChange(e.target.value)}
            className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] py-2 pl-8.5 pr-8 text-xs font-semibold text-stone-800 transition hover:border-[#E86A33] focus:border-[#E86A33] focus:outline-none sm:rounded-full sm:text-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            <option value="全部">全部縣市 ({totalCount})</option>
            {REGION_GROUPS.map((group) => (
              <optgroup key={group.key} label={`── ${group.label} ──`}>
                {group.cities.map((city) => (
                  <option key={city} value={city}>
                    {city} ({cityCounts.get(city) ?? 0})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-stone-400" />
        </div>

        {/* District Select (populated once a city is chosen) */}
        <div className="relative flex items-center sm:min-w-[152px]">
          <select
            id="district-filter-select"
            aria-label="選擇行政區"
            value={filters.district}
            disabled={filters.city === '全部' || districtCounts.length === 0}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] py-2 pl-3.5 pr-8 text-xs font-semibold text-stone-800 transition hover:border-[#2C6E58] focus:border-[#2C6E58] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 sm:rounded-full sm:text-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          >
            <option value="全部">
              {filters.city === '全部' ? '全部行政區' : `全${filters.city}`}
            </option>
            {districtCounts.map(([district, count]) => (
              <option key={district} value={district}>
                {district} ({count})
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-stone-400" />
        </div>

        {/* Nearby + Sort + Mobile Quick Filter Button */}
        <div className="col-span-2 flex items-center gap-2 sm:ml-auto sm:col-span-1">
          <button
            id="nearby-locate-btn"
            type="button"
            onClick={onRequestLocation}
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition sm:rounded-full sm:px-3.5 ${
              geoStatus === 'granted'
                ? 'border-[#2C6E58] bg-[#2C6E58]/10 text-[#2C6E58] dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-[#DFD5C0] bg-[#FAF7F2] text-stone-700 hover:border-[#2C6E58] hover:text-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200'
            }`}
          >
            <LocateFixed className={`h-3.5 w-3.5 ${geoStatus === 'locating' ? 'animate-spin' : ''}`} />
            <span>
              {geoStatus === 'locating'
                ? '定位中'
                : geoStatus === 'granted'
                  ? '已定位'
                  : '找附近'}
            </span>
          </button>

          <div className="relative flex flex-1 items-center sm:flex-initial">
            <ArrowDownWideNarrow className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-stone-500" />
            <select
              id="sort-select"
              aria-label="排序方式"
              value={filters.sortBy}
              onChange={(e) => handleSortChange(e.target.value as SortOption)}
              className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-white py-2 pl-7.5 pr-7 text-xs font-semibold text-stone-700 transition focus:border-[#E86A33] focus:outline-none sm:rounded-full dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
            >
              <option value="recommended">綜合推薦</option>
              <option value="rating">Google 星等最高</option>
              <option value="reviews">評論數最多</option>
              <option value="distance">距離最近</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-stone-400" />
          </div>

          <button
            id="mobile-advanced-filter-btn"
            type="button"
            onClick={() => setMobileAdvancedOpen((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:hidden ${
              mobileAdvancedOpen || activeAdvancedCount > 0
                ? 'border-[#E86A33] bg-[#E86A33]/10 text-[#D45822] dark:text-orange-300'
                : 'border-[#DFD5C0] bg-white text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>快篩</span>
            {activeAdvancedCount > 0 && (
              <span className="rounded-full bg-[#E86A33] px-1.5 text-[10px] font-bold text-white">
                {activeAdvancedCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Geolocation graceful hint */}
      {geoMessage && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {geoMessage}
        </p>
      )}

      {/* Row 2: Single-line Horizontal Category Pills */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {SPOT_CATEGORIES.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() =>
                onChange((prev) => ({ ...prev, category: cat as '全部' | SpotCategory }))
              }
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-stone-900 text-[#FAF7F2] shadow-2xs dark:bg-[#E86A33] dark:text-white'
                  : 'bg-[#F3EDE2] text-stone-700 hover:bg-[#E7DEC9] dark:bg-stone-800/80 dark:text-stone-300 dark:hover:bg-stone-700'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Row 3: Credibility Switches + Parent Quick Tags (Collapsible on mobile, open on desktop) */}
      <div
        className={`${mobileAdvancedOpen ? 'block' : 'hidden'} mt-3 space-y-2.5 border-t border-[#EFE8DA] pt-3 sm:block dark:border-stone-800`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold tracking-wide text-stone-500 dark:text-stone-400">
            口碑
          </span>

          <button
            id="toggle-rating-4plus"
            type="button"
            role="switch"
            aria-checked={filters.onlyRating4Plus}
            onClick={() =>
              onChange((prev) => ({ ...prev, onlyRating4Plus: !prev.onlyRating4Plus }))
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyRating4Plus
                ? 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-500/70 dark:bg-amber-950/60 dark:text-amber-200'
                : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-amber-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                filters.onlyRating4Plus ? 'fill-amber-500 text-amber-500' : 'text-amber-500'
              }`}
            />
            <span>Google 4.0★+</span>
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
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyEndorsed
                ? 'border-[#2C6E58] bg-emerald-50 text-[#215443] dark:border-emerald-500/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <Award className="h-3.5 w-3.5 text-[#2C6E58] dark:text-emerald-400" />
            <span>媒體報導背書</span>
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

          <button
            id="toggle-with-events-only"
            type="button"
            role="switch"
            aria-checked={filters.onlyWithEvents}
            onClick={() =>
              onChange((prev) => ({ ...prev, onlyWithEvents: !prev.onlyWithEvents }))
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyWithEvents
                ? 'border-[#E86A33] bg-orange-50 text-[#C24F1D] dark:border-orange-500/70 dark:bg-orange-950/60 dark:text-orange-200'
                : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#E86A33]" />
            <span>近期有活動</span>
            <span
              className={`ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition ${
                filters.onlyWithEvents ? 'bg-[#E86A33]' : 'bg-stone-300 dark:bg-stone-700'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  filters.onlyWithEvents ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] font-bold tracking-wide text-stone-500 dark:text-stone-400">
            快篩
          </span>

          {QUICK_TAG_META.map((tag) => {
            const active = filters.quickTags.includes(tag.key);
            return (
              <button
                key={tag.key}
                type="button"
                onClick={() => toggleQuickTag(tag.key)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#E86A33] bg-[#E86A33] text-white shadow-2xs'
                    : 'border-[#E7DEC9] bg-[#FAF7F2] text-stone-700 hover:border-[#E86A33]/70 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                }`}
              >
                <QuickTagIcon tagKey={tag.key} />
                <span>{tag.shortLabel}</span>
              </button>
            );
          })}

          <span className="mx-0.5 hidden h-3.5 w-px bg-[#DFD5C0] sm:inline-block dark:bg-stone-700" />

          {AGE_GROUP_META.map((age) => {
            const active = filters.ageGroups.includes(age.key);
            return (
              <button
                key={age.key}
                type="button"
                onClick={() => toggleAgeGroup(age.key)}
                className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#2C6E58] bg-[#2C6E58] text-white shadow-2xs'
                    : 'border-[#E7DEC9] bg-white text-stone-700 hover:border-[#2C6E58]/70 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
                }`}
              >
                {age.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Slim Result Count + Roulette Trigger Bar */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#EFE8DA] pt-2 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400">
        <p className="truncate">
          {filters.city !== '全部' && (
            <strong className="mr-1 font-bold text-[#E86A33]">
              {filters.city}
              {filters.district !== '全部' ? ` ${filters.district}` : ''}
            </strong>
          )}
          共 <strong className="font-bold text-stone-900 dark:text-stone-100">{resultCount}</strong> 個景點
          {filters.onlyBookmarked && (
            <span className="ml-1.5 rounded-full bg-[#E86A33]/12 px-2 py-0.5 text-[11px] font-semibold text-[#D45822] dark:text-orange-300">
              口袋名單
            </span>
          )}
        </p>

        <div className="flex shrink-0 items-center gap-2">
          {hasAnyFilter && (
            <button
              id="reset-filters-btn"
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 font-semibold text-stone-500 transition hover:text-[#E86A33] dark:text-stone-400"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重設</span>
            </button>
          )}
          <button
            id="open-roulette-btn"
            type="button"
            onClick={onOpenRoulette}
            className="inline-flex items-center gap-1 rounded-full bg-[#E86A33] px-3 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#D45822]"
          >
            <Sparkles className="h-3 w-3" />
            <span>來趣轉盤</span>
          </button>
        </div>
      </div>
    </section>
  );
}

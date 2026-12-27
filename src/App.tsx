import { Award, Database, PlusCircle, ShieldCheck, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { PocketListDrawer } from './components/PocketListDrawer';
import { SpotDetailModal } from './components/SpotDetailModal';
import { SpotGrid } from './components/SpotGrid';
import { SpotMap } from './components/SpotMap';
import { useBookmarks } from './hooks/useBookmarks';
import { useGeolocation } from './hooks/useGeolocation';
import { useSpotsCatalog } from './hooks/useSpotsCatalog';
import { useTheme } from './hooks/useTheme';
import type { FilterState, Spot, ViewMode } from './types';
import { filterAndSortSpots, type SpotWithDistance } from './utils/filterAndSort';
import { buildSuggestSpotIssueUrl } from './utils/links';

const INITIAL_FILTERS: FilterState = {
  query: '',
  region: '全部',
  city: '全部',
  district: '全部',
  category: '全部',
  onlyRating4Plus: false,
  onlyEndorsed: false,
  onlyBookmarked: false,
  quickTags: [],
  ageGroups: [],
  sortBy: 'recommended',
};

export function App() {
  const { catalog, loading, error } = useSpotsCatalog();
  const { bookmarkedIds, count: bookmarkCount, toggleBookmark, clearBookmarks } = useBookmarks();
  const { coords, status: geoStatus, message: geoMessage, requestLocation } = useGeolocation();
  const { theme, toggleTheme } = useTheme();

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedSpot, setSelectedSpot] = useState<SpotWithDistance | null>(null);
  const [pocketDrawerOpen, setPocketDrawerOpen] = useState(false);

  const allSpots = catalog?.spots ?? [];

  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const spot of allSpots) {
      counts.set(spot.city, (counts.get(spot.city) ?? 0) + 1);
    }
    return counts;
  }, [allSpots]);

  const districtCounts = useMemo(() => {
    if (filters.city === '全部') return [];
    const counts = new Map<string, number>();
    for (const spot of allSpots) {
      if (spot.city === filters.city && spot.district) {
        counts.set(spot.district, (counts.get(spot.district) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [allSpots, filters.city]);

  const filteredSpots = useMemo(
    () => filterAndSortSpots(allSpots, filters, bookmarkedIds, coords),
    [allSpots, filters, bookmarkedIds, coords],
  );

  const bookmarkedSpots = useMemo(() => {
    const map = new Map(allSpots.map((s) => [s.id, s]));
    const list: Spot[] = [];
    for (const id of bookmarkedIds) {
      const spot = map.get(id);
      if (spot) list.push(spot);
    }
    return list;
  }, [allSpots, bookmarkedIds]);

  const handleRequestLocation = () => {
    requestLocation(() => {
      setFilters((prev) => ({ ...prev, sortBy: 'distance' }));
    });
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
  };

  const handleSelectSpotFromDrawer = (spot: Spot) => {
    const found = filteredSpots.find((s) => s.id === spot.id);
    setSelectedSpot(found ?? { ...spot, distanceKm: null });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        query={filters.query}
        onQueryChange={(query) => setFilters((prev) => ({ ...prev, query }))}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        bookmarkCount={bookmarkCount}
        onOpenPocketList={() => setPocketDrawerOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        {/* Editorial Intro Banner */}
        <section className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-widest text-[#2C6E58] uppercase dark:text-emerald-400">
              TAIWAN FAMILY GUIDE · 政府開放資料 × 精選媒體口碑
            </p>
            <h2 className="font-editorial mt-1.5 text-2xl font-bold leading-snug tracking-tight text-stone-900 sm:text-3xl dark:text-stone-100">
              這個週末，帶孩子去哪裡安心放電？
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
              整合全台免費政府 Open Data 與媒體編輯精選高星等親子去處——雨天室內備案、共融公園、動物園與博物館一鍵快篩，點開即導航查看最新 Google 評價。
            </p>
          </div>

          {catalog && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E7DEC9] bg-white px-3.5 py-2 text-stone-700 dark:border-stone-800 dark:bg-[#1E1C19] dark:text-stone-300">
                <Database className="h-3.5 w-3.5 text-[#2C6E58]" />
                共收錄 <strong className="text-stone-950 dark:text-white">{catalog.stats.total}</strong> 景點
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E7DEC9] bg-white px-3.5 py-2 text-stone-700 dark:border-stone-800 dark:bg-[#1E1C19] dark:text-stone-300">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                4.0★+ 精選 <strong className="text-stone-950 dark:text-white">{catalog.stats.highRatedCount}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-2xl border border-[#E7DEC9] bg-white px-3.5 py-2 text-stone-700 dark:border-stone-800 dark:bg-[#1E1C19] dark:text-stone-300">
                <Award className="h-3.5 w-3.5 text-[#E86A33]" />
                媒體背書 <strong className="text-stone-950 dark:text-white">{catalog.stats.endorsedCount}</strong>
              </span>
            </div>
          )}
        </section>

        {/* Smart Filter Bar */}
        <FilterBar
          filters={filters}
          onChange={setFilters}
          onReset={handleResetFilters}
          cityCounts={cityCounts}
          districtCounts={districtCounts}
          resultCount={filteredSpots.length}
          totalCount={allSpots.length}
          geoStatus={geoStatus}
          geoMessage={geoMessage}
          onRequestLocation={handleRequestLocation}
        />

        {/* Main Content: List or Interactive Map */}
        <section className="mt-6" aria-live="polite">
          {loading && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-3xl border border-[#E7DEC9] bg-white/70 dark:border-stone-800 dark:bg-stone-900/70"
                />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && viewMode === 'list' && (
            <SpotGrid
              spots={filteredSpots}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
              onSelectSpot={setSelectedSpot}
              onResetFilters={handleResetFilters}
            />
          )}

          {!loading && !error && viewMode === 'map' && (
            <SpotMap
              spots={filteredSpots}
              userLocation={coords}
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
              onSelectSpot={setSelectedSpot}
            />
          )}
        </section>
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-[#E7DEC9] bg-[#F3EDE2]/70 py-8 text-xs text-stone-600 dark:border-stone-800 dark:bg-[#1B1A17] dark:text-stone-400">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-stone-800 dark:text-stone-200">
              <ShieldCheck className="h-4 w-4 text-[#2C6E58]" />
              <span>童遊台灣 Taiwan Kids Finder・雙層靜態資料架構</span>
            </p>
            <p>
              資料整合自交通部觀光署 Open Data、臺北旅遊網、TDX 與人工精選口碑層，地圖圖資由 OpenStreetMap 免費提供。
            </p>
            {catalog && (
              <p className="text-[11px] text-stone-500 dark:text-stone-500">
                精選層更新：{catalog.curatedUpdatedAt || '近期'} ｜ 政府資料同步：{catalog.govUpdatedAt ? catalog.govUpdatedAt.slice(0, 10) : '待排程同步'}
              </p>
            )}
          </div>

          <a
            href={buildSuggestSpotIssueUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C0] bg-white px-4 py-2 font-semibold text-stone-800 transition hover:border-[#E86A33] hover:text-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#E86A33]" />
            <span>回報評分更新 / 推薦好去處</span>
          </a>
        </div>
      </footer>

      {/* Detail Modal / Mobile Bottom Sheet */}
      <SpotDetailModal
        spot={selectedSpot}
        isBookmarked={selectedSpot ? bookmarkedIds.has(selectedSpot.id) : false}
        onToggleBookmark={toggleBookmark}
        onClose={() => setSelectedSpot(null)}
      />

      {/* Pocket List Drawer */}
      <PocketListDrawer
        open={pocketDrawerOpen}
        spots={bookmarkedSpots}
        onlyBookmarked={filters.onlyBookmarked}
        onToggleOnlyBookmarked={() =>
          setFilters((prev) => ({ ...prev, onlyBookmarked: !prev.onlyBookmarked }))
        }
        onRemove={toggleBookmark}
        onClearAll={clearBookmarks}
        onSelectSpot={handleSelectSpotFromDrawer}
        onClose={() => setPocketDrawerOpen(false)}
      />
    </div>
  );
}

export default App;

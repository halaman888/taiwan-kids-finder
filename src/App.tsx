import { PlusCircle, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EventsExplorer } from './components/EventsExplorer';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { KidsRouletteModal } from './components/KidsRouletteModal';
import { PocketListDrawer } from './components/PocketListDrawer';
import { SpotDetailModal } from './components/SpotDetailModal';
import { SpotGrid } from './components/SpotGrid';
import { SpotMap } from './components/SpotMap';
import { useBookmarks } from './hooks/useBookmarks';
import { useEventsCatalog } from './hooks/useEventsCatalog';
import { useGeolocation } from './hooks/useGeolocation';
import { useLiveGooglePlaces } from './hooks/useLiveGooglePlaces';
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
  onlyWithEvents: false,
  onlyBookmarked: false,
  quickTags: [],
  ageGroups: [],
  sortBy: 'recommended',
};

export function App() {
  const { catalog, loading, error } = useSpotsCatalog();
  const { bookmarkedIds, count: bookmarkCount, toggleBookmark, clearBookmarks } = useBookmarks();
  const { coords, status: geoStatus, message: geoMessage, requestLocation } = useGeolocation();
  const { liveBySpotId, loadingSpotId, errorBySpotId, refreshSpot, clearSpotError } =
    useLiveGooglePlaces();
  const { theme, toggleTheme } = useTheme();

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [pocketDrawerOpen, setPocketDrawerOpen] = useState(false);
  const [rouletteOpen, setRouletteOpen] = useState(false);

  const {
    catalog: eventsCatalog,
    loading: eventsLoading,
    error: eventsError,
  } = useEventsCatalog(viewMode === 'events');

  const allSpots = useMemo(() => {
    const base = catalog?.spots ?? [];
    if (Object.keys(liveBySpotId).length === 0) return base;
    return base.map((spot) => {
      const live = liveBySpotId[spot.id];
      if (!live) return spot;
      return {
        ...spot,
        rating: live.rating ?? spot.rating,
        reviewCount: live.userRatingCount ?? spot.reviewCount,
        liveGoogle: live,
      };
    });
  }, [catalog?.spots, liveBySpotId]);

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

  const selectedSpot: SpotWithDistance | null = useMemo(() => {
    if (!selectedSpotId) return null;
    const inFiltered = filteredSpots.find((s) => s.id === selectedSpotId);
    if (inFiltered) return inFiltered;
    const raw = allSpots.find((s) => s.id === selectedSpotId);
    return raw ? { ...raw, distanceKm: null } : null;
  }, [selectedSpotId, filteredSpots, allSpots]);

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

  const handleGoHome = () => {
    setFilters(INITIAL_FILTERS);
    setViewMode('list');
    setSelectedSpotId(null);
    setPocketDrawerOpen(false);
    setRouletteOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCardRefreshGoogle = (spot: SpotWithDistance) => {
    if (spot.liveGoogle) {
      setSelectedSpotId(spot.id);
      return;
    }
    void refreshSpot(spot, false).then((res) => {
      if (!res) {
        setSelectedSpotId(spot.id);
      }
    });
  };

  const handleDetailRefreshGoogle = (spot: SpotWithDistance, forceRefresh = false) => {
    void refreshSpot(spot, forceRefresh);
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
        onOpenRoulette={() => setRouletteOpen(true)}
        onGoHome={handleGoHome}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-3.5 pb-14 pt-3 sm:px-6 sm:pt-5">
        {viewMode === 'events' ? (
          <EventsExplorer
            catalog={eventsCatalog}
            loading={eventsLoading}
            error={eventsError}
            query={filters.query}
            city={filters.city}
            onCityChange={(city) =>
              setFilters((prev) => ({ ...prev, city, district: '全部' }))
            }
            onSelectSpot={(spotId) => setSelectedSpotId(spotId)}
          />
        ) : (
          <>
            {/* Compact Smart Filter Bar */}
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
              onOpenRoulette={() => setRouletteOpen(true)}
            />

            {/* Main Content: List or Interactive Map */}
            <section className="mt-4 sm:mt-5" aria-live="polite">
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
                  loadingSpotId={loadingSpotId}
                  onRefreshGoogle={handleCardRefreshGoogle}
                  onToggleBookmark={toggleBookmark}
                  onSelectSpot={(s) => setSelectedSpotId(s.id)}
                  onResetFilters={handleResetFilters}
                />
              )}

              {!loading && !error && viewMode === 'map' && (
                <SpotMap
                  spots={filteredSpots}
                  userLocation={coords}
                  bookmarkedIds={bookmarkedIds}
                  onToggleBookmark={toggleBookmark}
                  onSelectSpot={(s) => setSelectedSpotId(s.id)}
                />
              )}
            </section>
          </>
        )}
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

      {/* 來趣轉盤 Modal */}
      <KidsRouletteModal
        isOpen={rouletteOpen}
        allSpots={allSpots}
        activeCity={filters.city}
        activeDistrict={filters.district}
        onClose={() => setRouletteOpen(false)}
        onSelectSpot={(s) => setSelectedSpotId(s.id)}
      />

      {/* Detail Modal / Mobile Bottom Sheet */}
      <SpotDetailModal
        spot={selectedSpot}
        isBookmarked={selectedSpot ? bookmarkedIds.has(selectedSpot.id) : false}
        isRefreshingGoogle={selectedSpot ? loadingSpotId === selectedSpot.id : false}
        googleError={selectedSpot ? (errorBySpotId[selectedSpot.id] ?? null) : null}
        onRefreshGoogle={handleDetailRefreshGoogle}
        onDismissGoogleError={clearSpotError}
        onToggleBookmark={toggleBookmark}
        onBrowseCityEvents={(targetCity) => {
          setSelectedSpotId(null);
          setFilters((prev) => ({ ...prev, city: targetCity, district: '全部' }));
          setViewMode('events');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onClose={() => setSelectedSpotId(null)}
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
        onSelectSpot={(s) => setSelectedSpotId(s.id)}
        onClose={() => setPocketDrawerOpen(false)}
      />
    </div>
  );
}

export default App;

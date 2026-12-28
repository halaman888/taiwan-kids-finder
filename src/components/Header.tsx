import {
  Bookmark,
  CalendarDays,
  Compass,
  LayoutGrid,
  Map as MapIcon,
  Moon,
  PlusCircle,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { ViewMode } from '../types';
import { buildSuggestSpotIssueUrl } from '../utils/links';

interface HeaderProps {
  query: string;
  onQueryChange: (value: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  bookmarkCount: number;
  onOpenPocketList: () => void;
  onOpenRoulette: () => void;
  onGoHome: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Header({
  query,
  onQueryChange,
  viewMode,
  onViewModeChange,
  bookmarkCount,
  onOpenPocketList,
  onOpenRoulette,
  onGoHome,
  theme,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7DEC9]/80 bg-[#FAF7F2]/94 backdrop-blur-md transition-colors dark:border-stone-800 dark:bg-[#161513]/94">
      <div className="mx-auto max-w-7xl px-3.5 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Clickable Brand Identity -> Home */}
          <a
            id="brand-home-link"
            href="/"
            aria-label="回到童遊台灣首頁"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onGoHome();
            }}
            className="group flex items-center gap-2 rounded-2xl pr-1 transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E86A33]/40"
          >
            <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-[#E86A33] text-white shadow-xs shadow-[#E86A33]/25 transition group-hover:scale-104 sm:h-9.5 sm:w-9.5 sm:rounded-2xl">
              <Compass className="h-4.5 w-4.5 sm:h-5 sm:w-5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-editorial text-base font-bold leading-tight tracking-tight text-stone-900 transition group-hover:text-[#E86A33] sm:text-lg dark:text-stone-100 dark:group-hover:text-[#F58B5B]">
                童遊台灣
              </h1>
              <p className="hidden text-[11px] font-medium tracking-wide text-stone-500 sm:block dark:text-stone-400">
                Taiwan Kids Finder・親子景點探索
              </p>
            </div>
          </a>

          {/* Search Bar (2nd row on mobile, centered on desktop) */}
          <div className="order-3 w-full md:order-2 md:max-w-md md:flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="spot-search-input"
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={
                  viewMode === 'events'
                    ? '搜尋親子活動、展覽、場館或關鍵字...'
                    : '搜尋景點、縣市、行政區或關鍵字...'
                }
                aria-label="搜尋台灣親子景點與活動"
                className="w-full rounded-full border border-[#DFD5C0] bg-white py-2 pl-9.5 pr-9 text-sm text-stone-800 placeholder:text-stone-400 shadow-2xs transition focus:border-[#E86A33] focus:outline-none focus:ring-2 focus:ring-[#E86A33]/20 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange('')}
                  aria-label="清除搜尋字詞"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Right Action Controls (always on same row as Brand!) */}
          <div className="order-2 flex items-center gap-1.5 sm:gap-2 md:order-3">
            {/* 3-Way Mode Switcher: 景點 | 地圖 | 活動 */}
            <div
              role="group"
              aria-label="切換視圖模式"
              className="flex items-center rounded-full border border-[#DFD5C0] bg-[#F3EDE2] p-0.5 dark:border-stone-700 dark:bg-stone-900"
            >
              <button
                id="view-mode-list"
                type="button"
                onClick={() => onViewModeChange('list')}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold transition sm:px-3 sm:py-1.5 ${
                  viewMode === 'list'
                    ? 'bg-white text-stone-900 shadow-2xs dark:bg-stone-800 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>景點</span>
              </button>
              <button
                id="view-mode-map"
                type="button"
                onClick={() => onViewModeChange('map')}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold transition sm:px-3 sm:py-1.5 ${
                  viewMode === 'map'
                    ? 'bg-[#2C6E58] text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>地圖</span>
              </button>
              <button
                id="view-mode-events"
                type="button"
                onClick={() => onViewModeChange('events')}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold transition sm:px-3 sm:py-1.5 ${
                  viewMode === 'events'
                    ? 'bg-[#E86A33] text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>活動</span>
              </button>
            </div>

            {/* Desktop Roulette Trigger */}
            <button
              id="header-open-roulette"
              type="button"
              onClick={onOpenRoulette}
              className="hidden items-center gap-1.5 rounded-full bg-[#E86A33] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#D45822] md:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>來趣轉盤</span>
            </button>

            {/* Pocket List */}
            <button
              id="open-pocket-list"
              type="button"
              onClick={onOpenPocketList}
              aria-label="開啟我的口袋名單"
              className="relative inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-[#DFD5C0] bg-white px-2.5 text-xs font-semibold text-stone-800 transition hover:border-[#E86A33] hover:text-[#E86A33] sm:h-8.5 sm:px-3 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:border-[#E86A33]"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#E86A33]" />
              <span className="hidden sm:inline">口袋名單</span>
              {bookmarkCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E86A33] px-1 text-[10px] font-bold text-white">
                  {bookmarkCount}
                </span>
              )}
            </button>

            {/* Recommend New Spot */}
            <a
              href={buildSuggestSpotIssueUrl()}
              target="_blank"
              rel="noopener noreferrer"
              title="推薦優質親子景點或回報資訊更新"
              className="hidden items-center gap-1.5 rounded-full bg-[#2C6E58] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#215443] xl:inline-flex"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>推薦好去處</span>
            </a>

            {/* Theme Toggle */}
            <button
              id="toggle-theme-btn"
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? '切換為淺色模式' : '切換為深色模式'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DFD5C0] bg-white text-stone-700 transition hover:bg-[#F3EDE2] sm:h-8.5 sm:w-8.5 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

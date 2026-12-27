import {
  Bookmark,
  Compass,
  LayoutGrid,
  Map as MapIcon,
  Moon,
  PlusCircle,
  Search,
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
  theme,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E7DEC9]/80 bg-[#FAF7F2]/92 backdrop-blur-md transition-colors dark:border-stone-800 dark:bg-[#161513]/92">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E86A33] text-white shadow-sm shadow-[#E86A33]/25">
              <Compass className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="font-editorial text-lg font-bold leading-tight tracking-tight text-stone-900 sm:text-xl dark:text-stone-100">
                童遊台灣
              </h1>
              <p className="text-[11px] font-medium tracking-wide text-stone-500 dark:text-stone-400">
                Taiwan Kids Finder・親子探索誌
              </p>
            </div>
          </div>

          {/* Desktop Search Bar */}
          <div className="order-3 w-full md:order-2 md:max-w-md md:flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="spot-search-input"
                type="search"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="搜尋縣市、行政區、景點或關鍵字（如：台中、士林、球池）..."
                aria-label="搜尋台灣親子景點"
                className="w-full rounded-full border border-[#DFD5C0] bg-white py-2.5 pl-10 pr-9 text-sm text-stone-800 placeholder:text-stone-400 shadow-xs transition focus:border-[#E86A33] focus:outline-none focus:ring-2 focus:ring-[#E86A33]/20 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500"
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

          {/* Right Action Controls */}
          <div className="order-2 flex items-center gap-1.5 sm:gap-2 md:order-3">
            {/* Dual View Switcher */}
            <div
              role="group"
              aria-label="切換視圖模式"
              className="flex items-center rounded-full border border-[#DFD5C0] bg-[#F3EDE2] p-0.5 dark:border-stone-700 dark:bg-stone-900"
            >
              <button
                id="view-mode-list"
                type="button"
                onClick={() => onViewModeChange('list')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>列表</span>
              </button>
              <button
                id="view-mode-map"
                type="button"
                onClick={() => onViewModeChange('map')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'map'
                    ? 'bg-[#2C6E58] text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>地圖</span>
              </button>
            </div>

            {/* Pocket List */}
            <button
              id="open-pocket-list"
              type="button"
              onClick={onOpenPocketList}
              aria-label="開啟我的口袋名單"
              className="relative inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C0] bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:border-[#E86A33] hover:text-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:border-[#E86A33]"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#E86A33]" />
              <span className="hidden sm:inline">口袋名單</span>
              {bookmarkCount > 0 && (
                <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#E86A33] px-1 text-[10px] font-bold text-white">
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
              className="hidden items-center gap-1.5 rounded-full bg-[#2C6E58] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#215443] lg:inline-flex"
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
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#DFD5C0] bg-white text-stone-700 transition hover:bg-[#F3EDE2] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

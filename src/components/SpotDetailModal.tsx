import {
  AlertCircle,
  ArrowRight,
  Baby,
  Bookmark,
  CalendarDays,
  Car,
  Check,
  ChevronDown,
  Clock,
  CloudRain,
  Copy,
  ExternalLink,
  Flag,
  Footprints,
  Globe,
  Loader2,
  MapPin,
  MessageSquareQuote,
  Navigation,
  Newspaper,
  Phone,
  RefreshCw,
  Sparkles,
  Star,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_STYLE } from '../types';
import type { SpotWithDistance } from '../utils/filterAndSort';
import { formatDistanceKm } from '../utils/geo';
import { buildGoogleMapsUrl, buildReportUpdateIssueUrl } from '../utils/links';
import { CategoryPlaceholder } from './CategoryPlaceholder';

interface SpotDetailModalProps {
  spot: SpotWithDistance | null;
  isBookmarked: boolean;
  isRefreshingGoogle: boolean;
  googleError: string | null;
  onRefreshGoogle: (spot: SpotWithDistance, forceRefresh?: boolean) => void;
  onDismissGoogleError: (spotId: string) => void;
  onToggleBookmark: (spotId: string) => void;
  onBrowseCityEvents: (city: string) => void;
  onClose: () => void;
}

function getFacilityIcon(tag: string) {
  if (tag.includes('雨天') || tag.includes('室內')) return <CloudRain className="h-3.5 w-3.5" />;
  if (tag.includes('免費')) return <Ticket className="h-3.5 w-3.5" />;
  if (tag.includes('推車')) return <Footprints className="h-3.5 w-3.5" />;
  if (tag.includes('哺乳')) return <Baby className="h-3.5 w-3.5" />;
  if (tag.includes('停車')) return <Car className="h-3.5 w-3.5" />;
  if (tag.includes('適合')) return <Users className="h-3.5 w-3.5" />;
  return <Sparkles className="h-3.5 w-3.5" />;
}

function formatSourceLabel(source: string): string {
  if (source.startsWith('curated+')) return '精選背書 × 政府 Open Data 雙層驗證';
  if (source === 'curated') return '童遊台灣精選口碑資料庫';
  if (source === 'taipei-open-api') return '臺北旅遊網 Open API';
  if (source === 'tdx-v2') return 'TDX 運輸資料流通服務平臺 V2';
  return '交通部觀光署 Open Data（Dataset 7777）';
}

function formatShortIso(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [, m, d] = iso.split('-');
  return `${Number(m)}/${Number(d)}`;
}

export function SpotDetailModal({
  spot,
  isBookmarked,
  isRefreshingGoogle,
  googleError,
  onRefreshGoogle,
  onDismissGoogleError,
  onToggleBookmark,
  onBrowseCityEvents,
  onClose,
}: SpotDetailModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showWeeklyHours, setShowWeeklyHours] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setCopied(false);
    setShowWeeklyHours(false);
  }, [spot?.id]);

  useEffect(() => {
    if (!spot) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [spot, onClose]);

  if (!spot) return null;

  const live = spot.liveGoogle;
  const effectiveRating = live?.rating ?? spot.rating;
  const effectiveReviewCount = live?.userRatingCount ?? spot.reviewCount;
  const effectiveMapsUrl = live?.googleMapsUri || buildGoogleMapsUrl(spot);

  const categoryStyle = CATEGORY_STYLE[spot.category];
  const ageTags = spot.tags.filter((t) => t.startsWith('適合'));
  const facilityTags = spot.tags.filter((t) => !t.startsWith('適合'));

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(live?.formattedAddress || spot.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spot-detail-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF7F2] shadow-2xl sm:rounded-3xl dark:bg-[#1A1916]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Hero Image */}
        <div className="relative h-52 shrink-0 overflow-hidden bg-[#F3EDE2] sm:h-60 dark:bg-stone-900">
          {spot.imageUrl && !imgFailed ? (
            <img
              src={spot.imageUrl}
              alt={spot.name}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <CategoryPlaceholder
              category={spot.category}
              name={spot.name}
              city={spot.city}
              compact
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

          {/* Close & Bookmark Overlay */}
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleBookmark(spot.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold shadow-sm backdrop-blur-sm transition ${
                isBookmarked
                  ? 'bg-[#E86A33] text-white'
                  : 'bg-white/90 text-stone-800 hover:bg-white dark:bg-stone-900/85 dark:text-stone-100'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              <span>{isBookmarked ? '已收藏' : '加入口袋'}</span>
            </button>
            <button
              id="close-detail-modal"
              type="button"
              onClick={onClose}
              aria-label="關閉詳情視窗"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-stone-950/65 text-white backdrop-blur-sm transition hover:bg-stone-950"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Bottom Title Overlay */}
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-sm">
                {spot.city}
                {spot.district ? `・${spot.district}` : ''}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${categoryStyle.softBg} ${categoryStyle.text}`}
              >
                {spot.category}
              </span>
              {typeof live?.openNow === 'boolean' && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    live.openNow
                      ? 'bg-emerald-600/95 text-white'
                      : 'bg-stone-800/90 text-stone-200'
                  }`}
                >
                  {live.openNow ? '目前營業中' : '目前休息'}
                </span>
              )}
              {spot.distanceKm !== null && (
                <span className="rounded-full bg-[#2C6E58] px-2.5 py-0.5 text-xs font-semibold text-white">
                  距離 {formatDistanceKm(spot.distanceKm)}
                </span>
              )}
            </div>
            <h2
              id="spot-detail-title"
              className="font-editorial mt-2 text-2xl font-bold leading-snug tracking-tight drop-shadow-sm"
            >
              {spot.name}
            </h2>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Visible Alert Banner for Google Places API errors or business status warnings */}
          {googleError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="flex-1">
                <p>{googleError}</p>
                <button
                  type="button"
                  onClick={() => onRefreshGoogle(spot, true)}
                  className="mt-1.5 inline-flex items-center gap-1 font-bold underline underline-offset-2"
                >
                  <RefreshCw className="h-3 w-3" /> 重新嘗試
                </button>
              </div>
              <button
                type="button"
                onClick={() => onDismissGoogleError(spot.id)}
                aria-label="關閉錯誤提示"
                className="rounded-full p-1 hover:bg-amber-200/50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {live?.businessStatus === 'CLOSED_PERMANENTLY' && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Google 地圖目前顯示此景點為「永久歇業」，出發前請務必確認。</span>
            </div>
          )}

          {live?.businessStatus === 'CLOSED_TEMPORARILY' && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Google 地圖目前顯示此景點為「暫停營業」，建議先查看官方最新公告。</span>
            </div>
          )}

          {/* Rating + One-Click Live Refresh + Google Maps Bar */}
          <div className="space-y-3 rounded-2xl border border-[#E7DEC9] bg-white p-4 dark:border-stone-800 dark:bg-[#23211D]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {effectiveRating !== null ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-lg font-extrabold text-amber-600 dark:text-amber-400">
                        <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
                        {effectiveRating.toFixed(1)}
                      </span>
                      {effectiveReviewCount !== null && (
                        <span className="text-sm font-medium text-stone-600 dark:text-stone-300">
                          {effectiveReviewCount.toLocaleString('zh-TW')} 則 Google 評論
                        </span>
                      )}
                      {live && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          已即時更新
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                      {live
                        ? '已同步 Google 地圖最新評分、營業狀態與遊客評論'
                        : `靜態口碑紀錄更新於 ${spot.ratingUpdatedAt || '近期'}（點右側一鍵更新即時評論）`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
                      政府 Open Data 基礎景點
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                      點下方按鈕即可一鍵查詢最新 Google 星等、營業狀態與遊客評論
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                id="detail-refresh-google-btn"
                type="button"
                disabled={isRefreshingGoogle}
                onClick={() => onRefreshGoogle(spot, Boolean(live))}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2C6E58] bg-[#2C6E58]/10 px-3.5 py-2.5 text-xs font-bold text-[#215443] transition hover:bg-[#2C6E58] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-700"
              >
                {isRefreshingGoogle ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>更新 Google 評分與評論中...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{live ? '重新抓取 Google 評分與評論' : '一鍵更新 Google 評分與評論'}</span>
                  </>
                )}
              </button>

              <a
                href={effectiveMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E86A33] px-3.5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#D45822]"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Google 地圖導航</span>
                <ExternalLink className="h-3 w-3 opacity-85" />
              </a>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-bold tracking-wider text-stone-500 dark:text-stone-400">
              景點特色介紹
            </h3>
            <p className="mt-1.5 text-sm leading-7 text-stone-700 dark:text-stone-200">
              {spot.description}
            </p>
          </div>

          {/* Venue Upcoming Family Events & Exhibitions */}
          {spot.upcomingEvents && spot.upcomingEvents.length > 0 ? (
            <div className="rounded-2xl border border-orange-200/80 bg-orange-50/55 p-4 dark:border-orange-900/50 dark:bg-orange-950/25">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#C24F1D] dark:text-orange-300">
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>本場館近期親子活動與展覽（{spot.upcomingEvents.length} 檔）</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onBrowseCityEvents(spot.city)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#E86A33] hover:underline"
                >
                  <span>看{spot.city}全部活動</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <ul className="mt-2.5 space-y-2">
                {spot.upcomingEvents.map((evt) => {
                  const dateSpan =
                    evt.startDate === evt.endDate
                      ? formatShortIso(evt.startDate)
                      : `${formatShortIso(evt.startDate)}–${formatShortIso(evt.endDate)}`;
                  return (
                    <li
                      key={evt.id}
                      className="rounded-xl border border-[#E7DEC9] bg-white p-3 dark:border-stone-800 dark:bg-[#23211D]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded-full bg-[#F3EDE2] px-2 py-0.5 font-bold text-[#E86A33] dark:bg-stone-800">
                          {dateSpan}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                          {evt.category}
                        </span>
                        {evt.isFree && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-[#215443] dark:bg-emerald-950/60 dark:text-emerald-300">
                            免費參加
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-stone-900 dark:text-stone-100">
                        {evt.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                        <span className="truncate">{evt.priceInfo}</span>
                        {evt.eventUrl && (
                          <a
                            href={evt.eventUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#2C6E58] hover:underline dark:text-emerald-300"
                          >
                            <span>活動官網</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onBrowseCityEvents(spot.city)}
              className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#E7DEC9] bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 transition hover:border-[#E86A33] hover:text-[#E86A33] dark:border-stone-800 dark:bg-[#23211D] dark:text-stone-300"
            >
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-[#E86A33]" />
                <span>想順遊？看看 {spot.city} 近期有哪些親子活動與展覽</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}

          {/* Practical Info Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 dark:border-stone-800 dark:bg-[#23211D]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2C6E58] dark:text-emerald-400">
                  <Clock className="h-3.5 w-3.5" />
                  <span>開放時間</span>
                </div>
                {live?.weekdayDescriptions && live.weekdayDescriptions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowWeeklyHours((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2C6E58] dark:text-emerald-300"
                  >
                    <span>{showWeeklyHours ? '收合' : 'Google 一週時間'}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${showWeeklyHours ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm text-stone-700 dark:text-stone-200">{spot.openTime}</p>
              {showWeeklyHours && live?.weekdayDescriptions && (
                <ul className="mt-2 space-y-0.5 border-t border-[#EFE8DA] pt-2 text-xs text-stone-600 dark:border-stone-700 dark:text-stone-300">
                  {live.weekdayDescriptions.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 dark:border-stone-800 dark:bg-[#23211D]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#E86A33]">
                <Ticket className="h-3.5 w-3.5" />
                <span>票價參考</span>
              </div>
              <p className="mt-1 text-sm text-stone-700 dark:text-stone-200">{spot.ticketInfo}</p>
            </div>

            {(live?.nationalPhoneNumber || live?.websiteUri) && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E7DEC9] bg-white p-3.5 text-xs sm:col-span-2 dark:border-stone-800 dark:bg-[#23211D]">
                {live.nationalPhoneNumber && (
                  <a
                    href={`tel:${live.nationalPhoneNumber.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-stone-700 hover:text-[#E86A33] dark:text-stone-200"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#2C6E58]" />
                    <span>{live.nationalPhoneNumber}</span>
                  </a>
                )}
                {live.websiteUri && (
                  <a
                    href={live.websiteUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#2C6E58] hover:underline dark:text-emerald-300"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>官方網站</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 sm:col-span-2 dark:border-stone-800 dark:bg-[#23211D]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600 dark:text-stone-300">
                  <MapPin className="h-3.5 w-3.5 text-[#E86A33]" />
                  <span>景點地址</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F3EDE2] px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-[#E7DEC9] dark:bg-stone-800 dark:text-stone-200"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#2C6E58]" />
                      <span>已複製</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>複製地址</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1 text-sm text-stone-800 dark:text-stone-100">
                {live?.formattedAddress || spot.address}
              </p>
            </div>
          </div>

          {/* Live Google Reviews Section */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-700 dark:text-amber-400">
                <MessageSquareQuote className="h-3.5 w-3.5" />
                <span>Google 地圖最新遊客評論</span>
              </h3>
              {!live && (
                <button
                  type="button"
                  disabled={isRefreshingGoogle}
                  onClick={() => onRefreshGoogle(spot, false)}
                  className="text-xs font-semibold text-[#2C6E58] hover:underline dark:text-emerald-300"
                >
                  點擊載入即時評論
                </button>
              )}
            </div>

            {isRefreshingGoogle && !live ? (
              <div className="mt-2 rounded-2xl border border-[#E7DEC9] bg-white p-4 text-center text-xs text-stone-500 dark:border-stone-800 dark:bg-[#23211D] dark:text-stone-400">
                正在載入 Google 地圖最新星等與爸媽／遊客評論...
              </div>
            ) : live?.reviews && live.reviews.length > 0 ? (
              <div className="mt-2 space-y-2.5">
                {live.reviews.map((rev, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 dark:border-stone-800 dark:bg-[#23211D]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        {rev.authorUri ? (
                          <a
                            href={rev.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-stone-800 hover:underline dark:text-stone-100"
                          >
                            {rev.authorName}
                          </a>
                        ) : (
                          <span className="font-bold text-stone-800 dark:text-stone-100">
                            {rev.authorName}
                          </span>
                        )}
                        <span className="text-[11px] text-stone-400">
                          {rev.relativePublishTimeDescription}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      {rev.text || '（此用戶僅留下星等評分）'}
                    </p>
                  </div>
                ))}
                <p className="text-[11px] text-stone-400">
                  評分與評論資料即時來源自 Google 地圖（Google Places）。
                </p>
              </div>
            ) : (
              <p className="mt-1.5 rounded-2xl border border-dashed border-[#DFD5C0] bg-white/60 p-3.5 text-xs text-stone-500 dark:border-stone-800 dark:bg-stone-900/50 dark:text-stone-400">
                {live
                  ? 'Google 地圖目前未回傳精選評論摘要，可直接點上方「Google 地圖導航」查看完整留言。'
                  : '為節省 API 額度，評論預設不自動載入；點擊上方「一鍵更新 Google 評分與評論」即可即時讀取最新 5 則評論！'}
              </p>
            )}
          </div>

          {/* Age & Facilities Tags */}
          {(ageTags.length > 0 || facilityTags.length > 0) && (
            <div className="space-y-3">
              {ageTags.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold tracking-wider text-stone-500 dark:text-stone-400">
                    建議適齡
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ageTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#2C6E58]/10 px-3 py-1 text-xs font-semibold text-[#215443] dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        {getFacilityIcon(tag)}
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {facilityTags.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold tracking-wider text-stone-500 dark:text-stone-400">
                    親子設施與環境亮點
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {facilityTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E7DEC9] bg-white px-3 py-1 text-xs font-medium text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                      >
                        {getFacilityIcon(tag)}
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Media Endorsements */}
          {spot.endorsements.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#2C6E58] dark:text-emerald-400">
                <Newspaper className="h-3.5 w-3.5" />
                <span>媒體與親子編輯推薦報導</span>
              </h3>
              <ul className="mt-2 space-y-2">
                {spot.endorsements.map((item, idx) => (
                  <li key={`${item.media}-${idx}`}>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7DEC9] bg-white px-4 py-3 text-sm transition hover:border-[#2C6E58] hover:bg-emerald-50/40 dark:border-stone-800 dark:bg-[#23211D] dark:hover:border-emerald-700"
                    >
                      <div className="min-w-0">
                        <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#215443] dark:bg-emerald-950/70 dark:text-emerald-300">
                          {item.media}
                        </span>
                        <p className="mt-1 font-medium text-stone-800 dark:text-stone-100">
                          {item.title}
                        </p>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-stone-400" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Data Source + Community Update Link */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7DEC9] pt-4 text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
            <span>資料來源：{formatSourceLabel(spot.source)}</span>
            <a
              href={buildReportUpdateIssueUrl(spot)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-stone-700 underline decoration-[#E86A33]/60 underline-offset-4 transition hover:text-[#E86A33] dark:text-stone-300"
            >
              <Flag className="h-3.5 w-3.5 text-[#E86A33]" />
              <span>回報評分更新 / 資訊勘誤</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

import {
  Baby,
  Bookmark,
  Car,
  Check,
  Clock,
  CloudRain,
  Copy,
  ExternalLink,
  Flag,
  Footprints,
  MapPin,
  Navigation,
  Newspaper,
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
  onToggleBookmark: (spotId: string) => void;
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

export function SpotDetailModal({
  spot,
  isBookmarked,
  onToggleBookmark,
  onClose,
}: SpotDetailModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setCopied(false);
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

  const categoryStyle = CATEGORY_STYLE[spot.category];
  const ageTags = spot.tags.filter((t) => t.startsWith('適合'));
  const facilityTags = spot.tags.filter((t) => !t.startsWith('適合'));

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(spot.address);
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
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* Rating + Direct Google Maps Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DEC9] bg-white p-4 dark:border-stone-800 dark:bg-[#23211D]">
            <div>
              {spot.rating !== null ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-lg font-extrabold text-amber-600 dark:text-amber-400">
                      <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
                      {spot.rating.toFixed(1)}
                    </span>
                    {spot.reviewCount !== null && (
                      <span className="text-sm font-medium text-stone-600 dark:text-stone-300">
                        {spot.reviewCount.toLocaleString('zh-TW')} 則 Google 評論
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                    靜態口碑紀錄更新於 {spot.ratingUpdatedAt || '近期'}（點右側看即時最新評論）
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
                    政府 Open Data 基礎景點
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                    尚未收錄靜態星等，歡迎點右側至 Google 地圖查看最新評價
                  </p>
                </>
              )}
            </div>

            <a
              href={buildGoogleMapsUrl(spot)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E86A33] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#D45822] sm:text-sm"
            >
              <Navigation className="h-4 w-4" />
              <span>Google 地圖最新評價與導航</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-85" />
            </a>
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

          {/* Practical Info Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 dark:border-stone-800 dark:bg-[#23211D]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#2C6E58] dark:text-emerald-400">
                <Clock className="h-3.5 w-3.5" />
                <span>開放時間</span>
              </div>
              <p className="mt-1 text-sm text-stone-700 dark:text-stone-200">{spot.openTime}</p>
            </div>

            <div className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 dark:border-stone-800 dark:bg-[#23211D]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#E86A33]">
                <Ticket className="h-3.5 w-3.5" />
                <span>票價參考</span>
              </div>
              <p className="mt-1 text-sm text-stone-700 dark:text-stone-200">{spot.ticketInfo}</p>
            </div>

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
              <p className="mt-1 text-sm text-stone-800 dark:text-stone-100">{spot.address}</p>
            </div>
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

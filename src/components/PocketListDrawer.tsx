import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Filter,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Spot } from '../types';
import { buildGoogleMapsUrl } from '../utils/links';

interface PocketListDrawerProps {
  open: boolean;
  spots: Spot[];
  onlyBookmarked: boolean;
  onToggleOnlyBookmarked: () => void;
  onRemove: (spotId: string) => void;
  onClearAll: () => void;
  onSelectSpot: (spot: Spot) => void;
  onClose: () => void;
}

export function PocketListDrawer({
  open,
  spots,
  onlyBookmarked,
  onToggleOnlyBookmarked,
  onRemove,
  onClearAll,
  onSelectSpot,
  onClose,
}: PocketListDrawerProps) {
  const [copiedList, setCopiedList] = useState(false);

  if (!open) return null;

  const handleCopyItinerary = async () => {
    if (spots.length === 0) return;
    const lines = [
      '【童遊台灣｜週末親子出遊口袋名單】',
      ...spots.map(
        (s, i) =>
          `${i + 1}. ${s.name}（${s.city}${s.district ? s.district : ''}｜${s.category}）\n   地址：${s.address}\n   地圖：${buildGoogleMapsUrl(s)}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedList(true);
      setTimeout(() => setCopiedList(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="我的口袋名單"
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-[#FAF7F2] shadow-2xl dark:bg-[#1A1916]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7DEC9] px-5 py-4 dark:border-stone-800">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 fill-[#E86A33] text-[#E86A33]" />
            <div>
              <h2 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                我的口袋名單
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                已儲存 {spots.length} 個週末出遊靈感（存於本機瀏覽器）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="關閉口袋名單"
            className="rounded-full p-2 text-stone-500 hover:bg-[#F3EDE2] hover:text-stone-800 dark:hover:bg-stone-800 dark:hover:text-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Bar */}
        {spots.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#EFE8DA] px-5 py-3 dark:border-stone-800">
            <button
              type="button"
              onClick={handleCopyItinerary}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2C6E58] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#215443]"
            >
              {copiedList ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedList ? '已複製清單（可貼到 LINE）' : '複製清單分享家人'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleOnlyBookmarked();
                onClose();
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyBookmarked
                  ? 'border-[#E86A33] bg-[#E86A33] text-white'
                  : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>{onlyBookmarked ? '顯示全部景點' : '在地圖/列表只看收藏'}</span>
            </button>
          </div>
        )}

        {/* Saved List */}
        <div className="flex-1 overflow-y-auto p-5">
          {spots.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EDE2] text-[#E86A33] dark:bg-stone-800">
                <Bookmark className="h-6 w-6" />
              </div>
              <p className="font-editorial mt-4 text-base font-bold text-stone-800 dark:text-stone-100">
                口袋名單還是空的
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                瀏覽景點卡片時，點右上角的書籤圖示即可收藏，輕鬆規劃這個週末要帶孩子去哪裡放電！
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {spots.map((spot) => (
                <li
                  key={spot.id}
                  className="rounded-2xl border border-[#E7DEC9] bg-white p-3.5 shadow-2xs dark:border-stone-800 dark:bg-[#23211D]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSpot(spot);
                        onClose();
                      }}
                      className="min-w-0 text-left"
                    >
                      <p className="font-editorial truncate text-sm font-bold text-stone-900 hover:text-[#E86A33] dark:text-stone-100">
                        {spot.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
                        <MapPin className="h-3 w-3 shrink-0 text-[#E86A33]" />
                        <span>
                          {spot.city}
                          {spot.district ? ` ${spot.district}` : ''} · {spot.category}
                        </span>
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemove(spot.id)}
                      aria-label={`移除 ${spot.name}`}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">
                      {spot.rating !== null ? `★ ${spot.rating.toFixed(1)}` : '政府開放資料'}
                    </span>
                    <a
                      href={buildGoogleMapsUrl(spot)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#E86A33] hover:underline"
                    >
                      <span>Google 導航</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {spots.length > 0 && (
          <div className="border-t border-[#E7DEC9] px-5 py-3 dark:border-stone-800">
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-stone-500 transition hover:text-rose-600 dark:text-stone-400"
            >
              清空全部收藏
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

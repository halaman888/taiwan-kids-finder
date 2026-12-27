import {
  ArrowRight,
  Calendar,
  ChevronDown,
  CloudRain,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Newspaper,
  RefreshCw,
  Sparkles,
  Star,
  Sun,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TAIWAN_REGIONS, type Spot } from '../types';
import { buildGoogleMapsUrl } from '../utils/links';
import {
  getFallbackTimeContext,
  isFreeSpot,
  isIndoorSpot,
  spinKidsRoulette,
  type MoodContext,
  type RoulettePickResult,
  type RoulettePlayMode,
} from '../utils/kidsRoulette';

interface KidsRouletteModalProps {
  isOpen: boolean;
  allSpots: Spot[];
  activeCity: string;
  activeDistrict: string;
  onClose: () => void;
  onSelectSpot: (spot: Spot) => void;
}

const SLICE_COUNT = 8;
const SLICE_ANGLE = 360 / SLICE_COUNT;
const REGION_GROUPS = TAIWAN_REGIONS.filter((r) => r.key !== '全部');

function truncateWheelLabel(name: string): string {
  const clean = name.replace(/[（(【\[].*?[）)】\]]/g, '').trim() || name;
  return clean.length > 7 ? `${clean.slice(0, 6)}…` : clean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeWedge(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function KidsRouletteModal({
  isOpen,
  allSpots,
  activeCity,
  activeDistrict,
  onClose,
  onSelectSpot,
}: KidsRouletteModalProps) {
  const [modalCity, setModalCity] = useState(activeCity);
  const [modalDistrict, setModalDistrict] = useState(activeDistrict);
  const [playMode, setPlayMode] = useState<RoulettePlayMode>('auto');
  const [moodContext, setMoodContext] = useState<MoodContext | null>(null);
  const [loadingMood, setLoadingMood] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [currentPick, setCurrentPick] = useState<RoulettePickResult | null>(null);
  const [revealed, setRevealed] = useState(false);

  const recentIdsRef = useRef<Set<string>>(new Set());
  const spinTimerRef = useRef<number | null>(null);

  // Sync with main filters whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setModalCity(activeCity);
      setModalDistrict(activeDistrict);
      setPlayMode('auto');
      setRevealed(false);
      setCurrentPick(null);
    }
  }, [isOpen, activeCity, activeDistrict]);

  // Lock body scroll & close on ESC
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const weatherCity = modalCity !== '全部' ? modalCity : '臺北市';

  // Fetch live free context (weather + TWSE + Taiwan news + UTC+8 date)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadingMood(true);

    fetch(`/api/mood-context?city=${encodeURIComponent(weatherCity)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MoodContext | null) => {
        if (cancelled) return;
        if (data && data.ok) {
          setMoodContext(data);
        } else {
          setMoodContext({
            city: weatherCity,
            weather: null,
            market: null,
            news: null,
            time: getFallbackTimeContext(),
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setMoodContext({
          city: weatherCity,
          weather: null,
          market: null,
          news: null,
          time: getFallbackTimeContext(),
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingMood(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, weatherCity]);

  // Clear spin timer on unmount/close
  useEffect(() => {
    if (!isOpen && spinTimerRef.current) {
      window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = null;
      setSpinning(false);
    }
    return () => {
      if (spinTimerRef.current) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const cityCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of allSpots) m.set(s.city, (m.get(s.city) ?? 0) + 1);
    return m;
  }, [allSpots]);

  const districtOptions = useMemo(() => {
    if (modalCity === '全部') return [];
    const m = new Map<string, number>();
    for (const s of allSpots) {
      if (s.city === modalCity && s.district) {
        m.set(s.district, (m.get(s.district) ?? 0) + 1);
      }
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [allSpots, modalCity]);

  const candidates = useMemo(() => {
    return allSpots.filter((spot) => {
      if (modalCity !== '全部' && spot.city !== modalCity) return false;
      if (modalCity !== '全部' && modalDistrict !== '全部' && spot.district !== modalDistrict) {
        return false;
      }
      if (playMode === 'free' && !isFreeSpot(spot)) return false;
      if (playMode === 'indoor' && !isIndoorSpot(spot)) return false;
      if (playMode === 'topRated' && (spot.rating === null || spot.rating < 4.0)) return false;
      return true;
    });
  }, [allSpots, modalCity, modalDistrict, playMode]);

  const effectiveCtx: MoodContext = moodContext ?? {
    city: weatherCity,
    weather: null,
    market: null,
    news: null,
    time: getFallbackTimeContext(),
  };

  // Preview slices before first spin
  const previewSlices = useMemo(() => {
    if (candidates.length === 0) return [];
    const list: Spot[] = [];
    for (let i = 0; i < SLICE_COUNT; i++) {
      list.push(candidates[i % candidates.length]);
    }
    return list;
  }, [candidates]);

  const displaySlices = currentPick?.slices ?? previewSlices;

  const handleSpin = () => {
    if (spinning || candidates.length === 0) return;
    const pick = spinKidsRoulette(candidates, effectiveCtx, recentIdsRef.current, SLICE_COUNT);
    if (!pick) return;

    recentIdsRef.current.add(pick.winner.id);
    if (recentIdsRef.current.size > 10) {
      const oldest = recentIdsRef.current.values().next().value;
      if (oldest) recentIdsRef.current.delete(oldest);
    }

    setCurrentPick(pick);
    setRevealed(false);
    setSpinning(true);

    // Align winner wedge midpoint directly under top 12-o'clock pointer
    const targetMidAngle = pick.winnerIndex * SLICE_ANGLE + SLICE_ANGLE / 2;
    const desiredMod = (360 - targetMidAngle + 360) % 360;
    const currentMod = ((rotationDeg % 360) + 360) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const extraSpins = 5 * 360; // 5 full rotations for satisfying momentum
    setRotationDeg((prev) => prev + extraSpins + delta);

    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false);
      setRevealed(true);
    }, 3450);
  };

  if (!isOpen) return null;

  const market = effectiveCtx.market;
  const weather = effectiveCtx.weather;
  const news = effectiveCtx.news;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kids-roulette-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[93vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF7F2] shadow-2xl sm:rounded-3xl dark:bg-[#191815]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7DEC9] px-5 py-3.5 dark:border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#E86A33] text-white shadow-xs">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="kids-roulette-title"
                className="font-editorial text-base font-bold text-stone-900 sm:text-lg dark:text-stone-100"
              >
                童遊靈感轉盤
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                結合即時天氣 × 台股氣氛 × 台灣時事 × 日期，幫全家決定下一站
              </p>
            </div>
          </div>

          <button
            id="close-roulette-modal"
            type="button"
            onClick={onClose}
            aria-label="關閉靈感轉盤"
            className="rounded-full p-2 text-stone-500 transition hover:bg-[#F3EDE2] hover:text-stone-800 dark:hover:bg-stone-800 dark:hover:text-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Scope Selector: City + District + Play Mode */}
          <div className="space-y-2.5 rounded-2xl border border-[#E7DEC9] bg-white p-3 dark:border-stone-800 dark:bg-[#22201C]">
            <div className="grid grid-cols-2 gap-2">
              <div className="relative flex items-center">
                <MapPin className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#E86A33]" />
                <select
                  aria-label="轉盤縣市範圍"
                  value={modalCity}
                  onChange={(e) => {
                    setModalCity(e.target.value);
                    setModalDistrict('全部');
                    setRevealed(false);
                    setCurrentPick(null);
                  }}
                  className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] py-1.5 pl-8 pr-7 text-xs font-semibold text-stone-800 focus:border-[#E86A33] focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                >
                  <option value="全部">全台灣 ({allSpots.length})</option>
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
                <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-stone-400" />
              </div>

              <div className="relative flex items-center">
                <select
                  aria-label="轉盤行政區範圍"
                  value={modalDistrict}
                  disabled={modalCity === '全部' || districtOptions.length === 0}
                  onChange={(e) => {
                    setModalDistrict(e.target.value);
                    setRevealed(false);
                    setCurrentPick(null);
                  }}
                  className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] py-1.5 pl-3 pr-7 text-xs font-semibold text-stone-800 focus:border-[#2C6E58] focus:outline-none disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                >
                  <option value="全部">
                    {modalCity === '全部' ? '全部行政區' : `全${modalCity}`}
                  </option>
                  {districtOptions.map(([dist, count]) => (
                    <option key={dist} value={dist}>
                      {dist} ({count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-stone-400" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['auto', '智慧情境（不限）'],
                  ['indoor', '雨天室內優先'],
                  ['free', '免費省荷包'],
                  ['topRated', 'Google 4.0★+'],
                ] as Array<[RoulettePlayMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPlayMode(mode);
                    setRevealed(false);
                    setCurrentPick(null);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    playMode === mode
                      ? 'bg-[#2C6E58] text-white'
                      : 'bg-[#F3EDE2] text-stone-600 hover:bg-[#E7DEC9] dark:bg-stone-800 dark:text-stone-300'
                  }`}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-stone-400">
                候選 {candidates.length} 處
              </span>
            </div>
          </div>

          {/* Live Signals Strip: Weather + Stock + Date + Current Affairs */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {loadingMood ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EDE2] px-3 py-1 text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                正在同步即時天氣、台股與台灣時事...
              </span>
            ) : (
              <>
                {weather && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200">
                    {weather.condition === 'rainy' ? (
                      <CloudRain className="h-3 w-3" />
                    ) : (
                      <Sun className="h-3 w-3" />
                    )}
                    {weather.city}
                    {weather.tempC !== null ? ` ${weather.tempC}°C` : ''}・{weather.label}
                  </span>
                )}

                {market && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                      market.change >= 0
                        ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                    }`}
                  >
                    {market.change >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {market.name} {market.index.toLocaleString('zh-TW')} ({market.change >= 0 ? '+' : ''}
                    {market.changePct}%)
                  </span>
                )}

                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                  <Calendar className="h-3 w-3" />
                  {effectiveCtx.time.month}/{effectiveCtx.time.day} {effectiveCtx.time.weekdayLabel}
                  ・{effectiveCtx.time.holiday || effectiveCtx.time.outingSlot}
                </span>

                {news && (
                  <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#E7DEC9] bg-white px-2.5 py-1 font-medium text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300">
                    <Newspaper className="h-3 w-3 shrink-0 text-[#E86A33]" />
                    <span className="truncate">時事：{news.headline}</span>
                  </span>
                )}
              </>
            )}
          </div>

          {/* Wheel & Result Stage */}
          {candidates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFD5C0] bg-white/80 p-8 text-center text-sm text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300">
              目前範圍內沒有符合條件的景點，試著切換「智慧情境（不限）」或改選全縣市再轉一次！
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              {/* Wheel Container */}
              <div className="relative flex flex-col items-center">
                {/* Pointer */}
                <div className="z-10 -mb-3.5 drop-shadow-md" aria-hidden="true">
                  <svg width="26" height="30" viewBox="0 0 26 30" fill="none">
                    <path
                      d="M13 28 L2.5 8 C1.4 4.4 4.1 1 7.8 1 H18.2 C21.9 1 24.6 4.4 23.5 8 Z"
                      fill="#E86A33"
                      stroke="#FAF7F2"
                      strokeWidth="2"
                    />
                    <circle cx="13" cy="9" r="3" fill="#FAF7F2" />
                  </svg>
                </div>

                {/* Spinning SVG Wheel */}
                <div
                  className="h-64 w-64 sm:h-72 sm:w-72"
                  style={{
                    transform: `rotate(${rotationDeg}deg)`,
                    transition: spinning
                      ? 'transform 3.4s cubic-bezier(0.16, 0.88, 0.22, 1)'
                      : 'none',
                  }}
                >
                  <svg
                    viewBox="0 0 300 300"
                    className="h-full w-full drop-shadow-lg"
                    role="img"
                    aria-label="童遊台灣親子靈感轉盤"
                  >
                    <circle
                      cx="150"
                      cy="150"
                      r="147"
                      fill="#2C6E58"
                      stroke="#E8C284"
                      strokeWidth="3"
                    />
                    <circle
                      cx="150"
                      cy="150"
                      r="139"
                      fill="none"
                      stroke="#FAF7F2"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />

                    {displaySlices.map((item, idx) => {
                      const startAngle = idx * SLICE_ANGLE;
                      const endAngle = startAngle + SLICE_ANGLE;
                      const midAngle = startAngle + SLICE_ANGLE / 2;
                      const isWinner = revealed && currentPick?.winnerIndex === idx;
                      const fill = isWinner
                        ? '#E86A33'
                        : idx % 2 === 0
                          ? '#FAF7F2'
                          : '#EFE7D8';
                      const textFill = isWinner ? '#FFFFFF' : '#1F2421';

                      return (
                        <g key={`${item.id}-${idx}`}>
                          <path
                            d={describeWedge(150, 150, 136, startAngle, endAngle)}
                            fill={fill}
                            stroke="#D7C7A8"
                            strokeWidth="1.2"
                          />
                          <g transform={`rotate(${midAngle}, 150, 150)`}>
                            <text
                              x="150"
                              y="50"
                              textAnchor="middle"
                              fill={textFill}
                              fontSize="11.5"
                              fontWeight={isWinner ? '800' : '600'}
                              style={{ letterSpacing: '0.02em' }}
                            >
                              {truncateWheelLabel(item.name)}
                            </text>
                          </g>
                        </g>
                      );
                    })}

                    <circle
                      cx="150"
                      cy="150"
                      r="29"
                      fill="#2C6E58"
                      stroke="#FAF7F2"
                      strokeWidth="2.5"
                    />
                    <text
                      x="150"
                      y="155"
                      textAnchor="middle"
                      fill="#FAF7F2"
                      fontSize="13.5"
                      fontWeight="800"
                    >
                      童遊
                    </text>
                  </svg>
                </div>

                {/* Spin Button */}
                <button
                  id="roulette-spin-btn"
                  type="button"
                  disabled={spinning}
                  onClick={handleSpin}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#E86A33] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-[#E86A33]/25 transition hover:bg-[#D45822] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {spinning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>轉動靈感中...</span>
                    </>
                  ) : currentPick ? (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      <span>再轉一次</span>
                    </>
                  ) : (
                    <>
                      <Compass className="h-4 w-4" />
                      <span>開始轉盤・決定下一站</span>
                    </>
                  )}
                </button>
              </div>

              {/* Winner Recommendation Card */}
              {revealed && currentPick && (
                <div
                  aria-live="polite"
                  className="w-full rounded-2xl border border-[#E7DEC9] bg-white p-4 shadow-sm dark:border-stone-700 dark:bg-[#23211D]"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#E86A33] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {currentPick.moodTag}
                    </span>
                    <span className="rounded-full bg-[#F3EDE2] px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                      {currentPick.winner.city}
                      {currentPick.winner.district ? `・${currentPick.winner.district}` : ''}
                    </span>
                    <span className="rounded-full bg-[#2C6E58]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#2C6E58] dark:bg-emerald-950/60 dark:text-emerald-300">
                      {currentPick.winner.category}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-stone-100">
                      {currentPick.winner.name}
                    </h3>
                    {currentPick.winner.rating !== null && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {currentPick.winner.rating.toFixed(1)}
                        {currentPick.winner.reviewCount !== null && (
                          <span className="font-normal text-stone-500">
                            ({currentPick.winner.reviewCount.toLocaleString('zh-TW')})
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <blockquote className="mt-2.5 rounded-xl border-l-3 border-[#E86A33] bg-[#FAF7F2] p-3 text-xs leading-relaxed text-stone-700 dark:bg-stone-900 dark:text-stone-300">
                    <p className="font-bold text-stone-900 dark:text-stone-100">
                      「{currentPick.headline}」
                    </p>
                    <p className="mt-1">{currentPick.reason}</p>
                  </blockquote>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = currentPick.winner;
                        onClose();
                        onSelectSpot(chosen);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2C6E58] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#215443]"
                    >
                      <span>查看景點詳情</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={buildGoogleMapsUrl(currentPick.winner)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E86A33] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#D45822]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Google 導航</span>
                      <ExternalLink className="h-3 w-3 opacity-80" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

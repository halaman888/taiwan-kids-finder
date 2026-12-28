import {
  Building2,
  Calendar,
  CalendarDays,
  ChevronDown,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  RotateCcw,
  Ticket,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  TAIWAN_REGIONS,
  type EventCategory,
  type EventsCatalogPayload,
  type FamilyEvent,
} from '../types';
import { buildGoogleMapsUrl } from '../utils/links';

interface EventsExplorerProps {
  catalog: EventsCatalogPayload | null;
  loading: boolean;
  error: string | null;
  query: string;
  city: string;
  onCityChange: (city: string) => void;
}

type DatePreset =
  | 'today'
  | 'tomorrow'
  | 'saturday'
  | 'sunday'
  | 'next7'
  | 'next30'
  | 'next90'
  | 'next180'
  | 'custom';

const REGION_GROUPS = TAIWAN_REGIONS.filter((r) => r.key !== '全部');
const WEEKDAY_NAMES = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const PAGE_SIZE = 18;

function getTaipeiTodayIso(): string {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(iso: string, offset: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function getWeekdayOfIso(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function getUpcomingWeekdayIso(todayIso: string, targetWeekday: number): string {
  const todayWd = getWeekdayOfIso(todayIso);
  const diff = (targetWeekday - todayWd + 7) % 7;
  return addDaysIso(todayIso, diff);
}

function formatShortDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [, m, d] = iso.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function formatFriendlyDateWithWeekday(iso: string): string {
  if (!iso || iso.length < 10) return '';
  const [y, m, d] = iso.split('-');
  const wd = WEEKDAY_NAMES[getWeekdayOfIso(iso)];
  return `${y}/${Number(m)}/${Number(d)}（${wd}）`;
}

function eventOccursOnDate(event: FamilyEvent, isoDate: string): boolean {
  if (event.sessions && event.sessions.length > 0) {
    return event.sessions.includes(isoDate);
  }
  return event.startDate <= isoDate && isoDate <= event.endDate;
}

function eventOccursInRange(event: FamilyEvent, startIso: string, endIso: string): boolean {
  if (event.sessions && event.sessions.length > 0) {
    return event.sessions.some((d) => d >= startIso && d <= endIso);
  }
  return event.startDate <= endIso && event.endDate >= startIso;
}

function getCategoryBadgeClass(category: EventCategory): string {
  switch (category) {
    case '親子活動':
      return 'bg-orange-50 text-orange-800 border-orange-200/80 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60';
    case '節慶市集':
      return 'bg-amber-50 text-amber-900 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
    case '展覽':
    default:
      return 'bg-sky-50 text-sky-900 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60';
  }
}

function EventCard({ event, selectedDate }: { event: FamilyEvent; selectedDate: string | null }) {
  const [imgHidden, setImgHidden] = useState(false);

  const mapsUrl = buildGoogleMapsUrl({
    name: event.venue || event.title,
    city: event.city,
    address: event.address,
  });

  const isSingleDay = event.startDate === event.endDate;
  const dateLabel = isSingleDay
    ? formatShortDate(event.startDate)
    : `${formatShortDate(event.startDate)} – ${formatShortDate(event.endDate)}`;

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-[#E7DEC9] bg-white shadow-xs shadow-stone-900/5 transition hover:-translate-y-0.5 hover:shadow-md dark:border-stone-800 dark:bg-[#1E1C19]">
      {event.imageUrl && !imgHidden && (
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F3EDE2] dark:bg-stone-900">
          <img
            src={event.imageUrl}
            alt={event.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgHidden(true)}
            className="h-full w-full object-cover"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-stone-950/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            <Calendar className="h-3 w-3 text-[#F9B98A]" />
            {dateLabel}
          </span>
        </div>
      )}

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Badges row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCategoryBadgeClass(event.category)}`}
          >
            {event.category}
          </span>

          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EDE2] px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
            <MapPin className="h-3 w-3 text-[#E86A33]" />
            {event.city}
            {event.district ? ` ${event.district}` : ''}
          </span>

          {event.isFree && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#215443] dark:bg-emerald-950/60 dark:text-emerald-300">
              免費參加
            </span>
          )}

          {(!event.imageUrl || imgHidden) && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[#E86A33]">
              <Calendar className="h-3 w-3" />
              {selectedDate && isSingleDay ? `${formatShortDate(selectedDate)} 場次` : dateLabel}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-editorial mt-2.5 line-clamp-2 text-base font-bold leading-snug text-stone-900 sm:text-lg dark:text-stone-100">
          {event.title}
        </h3>

        {/* Venue + Time + Price */}
        <div className="mt-2.5 space-y-1 text-xs text-stone-600 dark:text-stone-300">
          <p className="flex items-start gap-1.5">
            <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2C6E58] dark:text-emerald-400" />
            <span className="line-clamp-1">{event.venue || event.address}</span>
          </p>
          <p className="flex items-start gap-1.5">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
            <span className="line-clamp-1">
              {dateLabel}
              {event.timeText && !event.timeText.includes('依') ? ` · ${event.timeText}` : ''}
            </span>
          </p>
          <p className="flex items-start gap-1.5">
            <Ticket className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E86A33]" />
            <span className="line-clamp-1">{event.priceInfo}</span>
          </p>
        </div>

        {/* Description */}
        {event.description && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
            {event.description}
          </p>
        )}

        {/* Actions */}
        <div className="mt-auto flex items-center gap-2 pt-4">
          {event.eventUrl ? (
            <a
              href={event.eventUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-stone-800 transition hover:border-[#2C6E58] hover:text-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              <span>活動官網 / 報名</span>
              <ExternalLink className="h-3 w-3 opacity-75" />
            </a>
          ) : (
            <span className="flex-1 truncate text-[11px] text-stone-400">
              主辦：{event.organizer}
            </span>
          )}
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E86A33] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#D45822]"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" />
            <span>Google 導航</span>
          </a>
        </div>
      </div>
    </article>
  );
}

export function EventsExplorer({
  catalog,
  loading,
  error,
  query,
  city,
  onCityChange,
}: EventsExplorerProps) {
  const todayIso = useMemo(() => getTaipeiTodayIso(), []);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);
  const saturdayIso = useMemo(() => getUpcomingWeekdayIso(todayIso, 6), [todayIso]);
  const sundayIso = useMemo(() => getUpcomingWeekdayIso(todayIso, 0), [todayIso]);
  const next7EndIso = useMemo(() => addDaysIso(todayIso, 6), [todayIso]);
  const next30EndIso = useMemo(() => addDaysIso(todayIso, 29), [todayIso]);
  const next90EndIso = useMemo(() => addDaysIso(todayIso, 89), [todayIso]);
  const next180EndIso = useMemo(() => addDaysIso(todayIso, 179), [todayIso]);

  const [preset, setPreset] = useState<DatePreset>('today');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [category, setCategory] = useState<'全部' | EventCategory>('全部');
  const [onlyFree, setOnlyFree] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const allEvents = catalog?.events ?? [];

  const isRangePreset =
    preset === 'next7' || preset === 'next30' || preset === 'next90' || preset === 'next180';
  const activeDateForMatch = isRangePreset ? null : selectedDate;

  // Compute city counts for the selected date / range so dropdown shows live numbers!
  const dateFilteredEvents = useMemo(() => {
    return allEvents.filter((evt) => {
      if (preset === 'next7') {
        return eventOccursInRange(evt, todayIso, next7EndIso);
      }
      if (preset === 'next30') {
        return eventOccursInRange(evt, todayIso, next30EndIso);
      }
      if (preset === 'next90') {
        return eventOccursInRange(evt, todayIso, next90EndIso);
      }
      if (preset === 'next180') {
        return eventOccursInRange(evt, todayIso, next180EndIso);
      }
      return eventOccursOnDate(evt, selectedDate);
    });
  }, [
    allEvents,
    preset,
    selectedDate,
    todayIso,
    next7EndIso,
    next30EndIso,
    next90EndIso,
    next180EndIso,
  ]);

  const cityCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const evt of dateFilteredEvents) {
      map.set(evt.city, (map.get(evt.city) ?? 0) + 1);
    }
    return map;
  }, [dateFilteredEvents]);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/台/g, '臺');
    return dateFilteredEvents.filter((evt) => {
      if (city !== '全部' && evt.city !== city) return false;
      if (category !== '全部' && evt.category !== category) return false;
      if (onlyFree && !evt.isFree) return false;
      if (q) {
        const hay = [
          evt.title,
          evt.city,
          evt.district,
          evt.venue,
          evt.address,
          evt.organizer,
          evt.category,
          evt.description,
        ]
          .join(' ')
          .toLowerCase()
          .replace(/台/g, '臺');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dateFilteredEvents, city, category, onlyFree, query]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [preset, selectedDate, city, category, onlyFree, query]);

  const applyPreset = (nextPreset: DatePreset) => {
    setPreset(nextPreset);
    if (nextPreset === 'today') setSelectedDate(todayIso);
    else if (nextPreset === 'tomorrow') setSelectedDate(tomorrowIso);
    else if (nextPreset === 'saturday') setSelectedDate(saturdayIso);
    else if (nextPreset === 'sunday') setSelectedDate(sundayIso);
  };

  const handleDateInputChange = (val: string) => {
    if (!val) return;
    setSelectedDate(val);
    if (val === todayIso) setPreset('today');
    else if (val === tomorrowIso) setPreset('tomorrow');
    else if (val === saturdayIso) setPreset('saturday');
    else if (val === sundayIso) setPreset('sunday');
    else setPreset('custom');
  };

  const rangeTitleLabel =
    preset === 'next7'
      ? `未來 7 天（${formatShortDate(todayIso)}–${formatShortDate(next7EndIso)}）`
      : preset === 'next30'
        ? `近 1 個月（${formatShortDate(todayIso)}–${formatShortDate(next30EndIso)}）`
        : preset === 'next90'
          ? `近 1 季（${formatShortDate(todayIso)}–${formatShortDate(next90EndIso)}）`
          : preset === 'next180'
            ? `近半年（${formatShortDate(todayIso)}–${formatShortDate(next180EndIso)}）`
            : formatFriendlyDateWithWeekday(selectedDate);

  const visibleEvents = filteredEvents.slice(0, visibleCount);
  const remaining = filteredEvents.length - visibleEvents.length;

  return (
    <div className="space-y-4">
      {/* Compact Date + City + Category Filter Card */}
      <section
        aria-label="當日親子活動日期與縣市篩選"
        className="rounded-2xl border border-[#E7DEC9] bg-white/95 p-3 shadow-xs shadow-stone-900/5 sm:rounded-3xl sm:p-4 dark:border-stone-800 dark:bg-[#1E1C19]"
      >
        {/* Row 1: Quick Date Presets + Native Date Picker */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['today', `今天 ${formatShortDate(todayIso)}`],
                ['tomorrow', `明天 ${formatShortDate(tomorrowIso)}`],
                ['saturday', `週六 ${formatShortDate(saturdayIso)}`],
                ['sunday', `週日 ${formatShortDate(sundayIso)}`],
                ['next7', '近 7 天'],
                ['next30', '近 1 個月'],
                ['next90', '近 1 季'],
                ['next180', '近半年'],
              ] as Array<[DatePreset, string]>
            ).map(([key, label]) => {
              const active = preset === key;
              return (
                <button
                  key={key}
                  id={`event-date-preset-${key}`}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#E86A33] text-white shadow-2xs'
                      : 'bg-[#F3EDE2] text-stone-700 hover:bg-[#E7DEC9] dark:bg-stone-800 dark:text-stone-300'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Native Calendar Date Picker */}
          <label className="relative inline-flex shrink-0 items-center">
            <CalendarDays className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#2C6E58] dark:text-emerald-400" />
            <input
              id="event-date-input"
              type="date"
              aria-label="自選活動日期"
              value={selectedDate}
              min={todayIso}
              onChange={(e) => handleDateInputChange(e.target.value)}
              className={`rounded-xl border py-1.5 pl-8 pr-2.5 text-xs font-semibold transition focus:border-[#E86A33] focus:outline-none sm:rounded-full ${
                preset === 'custom'
                  ? 'border-[#E86A33] bg-orange-50 text-orange-900 dark:bg-orange-950/50 dark:text-orange-200'
                  : 'border-[#DFD5C0] bg-[#FAF7F2] text-stone-800 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100'
              }`}
            />
          </label>
        </div>

        {/* Row 2: City Dropdown + Event Category + Free Toggle */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div className="relative flex min-w-[148px] flex-1 items-center sm:flex-initial sm:min-w-[170px]">
            <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-[#E86A33]" />
            <select
              id="event-city-select"
              aria-label="活動縣市篩選"
              value={city}
              onChange={(e) => onCityChange(e.target.value)}
              className="w-full appearance-none rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] py-2 pl-8.5 pr-8 text-xs font-semibold text-stone-800 transition focus:border-[#E86A33] focus:outline-none sm:rounded-full sm:text-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              <option value="全部">全部縣市 ({dateFilteredEvents.length})</option>
              {REGION_GROUPS.map((group) => (
                <optgroup key={group.key} label={`── ${group.label} ──`}>
                  {group.cities.map((c) => (
                    <option key={c} value={c}>
                      {c} ({cityCounts.get(c) ?? 0})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-stone-400" />
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['全部', '親子活動', '節慶市集', '展覽'] as Array<'全部' | EventCategory>).map(
              (cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-stone-900 text-[#FAF7F2] dark:bg-[#2C6E58] dark:text-white'
                        : 'bg-[#F3EDE2] text-stone-700 hover:bg-[#E7DEC9] dark:bg-stone-800 dark:text-stone-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              },
            )}

            <button
              type="button"
              onClick={() => setOnlyFree((v) => !v)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                onlyFree
                  ? 'border-[#2C6E58] bg-[#2C6E58] text-white'
                  : 'border-[#DFD5C0] bg-white text-stone-700 hover:border-[#2C6E58] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300'
              }`}
            >
              只看免費
            </button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#EFE8DA] pt-2 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400">
          <p className="truncate">
            <strong className="font-bold text-[#E86A33]">{rangeTitleLabel}</strong>
            {city !== '全部' ? ` · ${city}` : ''} 共{' '}
            <strong className="font-bold text-stone-900 dark:text-stone-100">
              {filteredEvents.length}
            </strong>{' '}
            檔活動
          </p>

          {(city !== '全部' || category !== '全部' || onlyFree || preset !== 'today') && (
            <button
              type="button"
              onClick={() => {
                applyPreset('today');
                onCityChange('全部');
                setCategory('全部');
                setOnlyFree(false);
              }}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#E86A33]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重設</span>
            </button>
          )}
        </div>
      </section>

      {/* Content Area */}
      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-3xl border border-[#E7DEC9] bg-white/70 dark:border-stone-800 dark:bg-stone-900/70"
            />
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </div>
      )}

      {!loading && !error && filteredEvents.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#DFD5C0] bg-white/80 px-6 py-14 text-center dark:border-stone-700 dark:bg-[#1E1C19]">
          <CalendarDays className="h-9 w-9 text-[#E86A33]" />
          <h3 className="font-editorial mt-3 text-base font-bold text-stone-900 dark:text-stone-100">
            這一天在{city === '全部' ? '全台灣' : city}找不到符合條件的活動
          </h3>
          <p className="mt-1 max-w-sm text-xs text-stone-500 dark:text-stone-400">
            資料來源為文化部全國藝文活動與觀光署開放資料（每日清晨自動更新）。試著改看「近 7 天」或放寬縣市與分類看看！
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => applyPreset('next7')}
              className="rounded-full bg-[#E86A33] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#D45822]"
            >
              改看近 7 天活動
            </button>
            {city !== '全部' && (
              <button
                type="button"
                onClick={() => onCityChange('全部')}
                className="rounded-full border border-[#DFD5C0] bg-white px-4 py-2 text-xs font-semibold text-stone-800 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
              >
                改看全部縣市
              </button>
            )}
          </div>
        </div>
      )}

      {!loading && !error && visibleEvents.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                selectedDate={activeDateForMatch}
              />
            ))}
          </div>

          {remaining > 0 && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="rounded-full border border-[#DFD5C0] bg-white px-7 py-3 text-sm font-semibold text-stone-800 shadow-xs transition hover:border-[#E86A33] hover:text-[#E86A33] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              >
                載入更多活動（還有 {remaining} 檔）
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

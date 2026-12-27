import type { Spot } from '../types';

export interface WeatherContext {
  city: string;
  tempC: number | null;
  condition: 'rainy' | 'hot' | 'sunny' | 'cool' | 'cloudy';
  label: string;
  symbolCode?: string;
  source?: string;
}

export interface MarketContext {
  name: string;
  index: number;
  change: number;
  changePct: number;
  tradeDate?: string;
  mood: 'surge' | 'up' | 'flat' | 'down' | 'drop';
  source?: string;
}

export interface NewsContext {
  headline: string;
  source: string;
  topic:
    | 'weather_rain'
    | 'weather_cold'
    | 'weather_hot'
    | 'travel_family'
    | 'budget_saving'
    | 'economy_tech'
    | 'general';
}

export interface TimeContext {
  month: number;
  day: number;
  hour: number;
  weekday: number;
  weekdayLabel: string;
  isWeekend: boolean;
  isSchoolBreak: boolean;
  season: string;
  outingSlot: string;
  holiday: string;
}

export interface MoodContext {
  ok?: boolean;
  city: string;
  weather: WeatherContext | null;
  market: MarketContext | null;
  news: NewsContext | null;
  time: TimeContext;
}

export type RoulettePlayMode = 'auto' | 'free' | 'indoor' | 'topRated';

export interface RoulettePickResult {
  slices: Spot[];
  winnerIndex: number;
  winner: Spot;
  moodTag: string;
  headline: string;
  reason: string;
}

export function getFallbackTimeContext(): TimeContext {
  const taipeiNow = new Date(Date.now() + 8 * 3600 * 1000);
  const month = taipeiNow.getUTCMonth() + 1;
  const day = taipeiNow.getUTCDate();
  const hour = taipeiNow.getUTCHours();
  const weekday = taipeiNow.getUTCDay();
  const weekdayLabels = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  let outingSlot = '明日行程預備';
  if (hour >= 6 && hour < 12) outingSlot = '上午放電';
  else if (hour >= 12 && hour < 16) outingSlot = '午後出遊';
  else if (hour >= 16 && hour < 19) outingSlot = '傍晚散步';

  let season = '冬季';
  if (month >= 3 && month <= 5) season = '春季';
  else if (month >= 6 && month <= 8) season = '夏季';
  else if (month >= 9 && month <= 11) season = '秋季';

  return {
    month,
    day,
    hour,
    weekday,
    weekdayLabel: weekdayLabels[weekday],
    isWeekend: weekday === 0 || weekday === 6,
    isSchoolBreak:
      month === 7 || month === 8 || (month === 1 && day >= 20) || (month === 2 && day <= 12),
    season,
    outingSlot,
    holiday: '',
  };
}

export function isIndoorSpot(spot: Spot): boolean {
  return (
    spot.tags.includes('雨天備案') ||
    spot.tags.includes('室內冷氣') ||
    spot.category === '室內球池/親子館' ||
    spot.category === '博物館/科教館'
  );
}

export function isFreeSpot(spot: Spot): boolean {
  return (
    spot.tags.includes('免費入園') ||
    /免費|免門票/.test(spot.ticketInfo) ||
    spot.category === '共融公園'
  );
}

export function isTreatSpot(spot: Spot): boolean {
  return (
    spot.category === '遊樂園' ||
    spot.category === '動物園/農場' ||
    spot.category === '室內球池/親子館'
  );
}

function scoreSpotForContext(
  spot: Spot,
  ctx: MoodContext,
  recentIds: Set<string>,
): number {
  let weight = 10;

  // Base quality preference: curated / high-rated / endorsed spots feel great on the wheel
  if (spot.isCurated) weight += 16;
  if (spot.endorsements.length > 0) weight += 12;
  if (spot.rating !== null && spot.rating >= 4.4) weight += 10;
  else if (spot.rating !== null && spot.rating >= 4.0) weight += 6;

  // 1. Weather weighting
  const weatherCond = ctx.weather?.condition;
  if (weatherCond === 'rainy' || weatherCond === 'hot') {
    if (isIndoorSpot(spot)) weight += 24;
    else weight = Math.max(2, weight - 6);
  } else if (weatherCond === 'sunny' || weatherCond === 'cool') {
    if (spot.category === '共融公園' || spot.category === '動物園/農場' || spot.category === '遊樂園') {
      weight += 14;
    }
  }

  // 2. Stock market mood weighting
  const marketMood = ctx.market?.mood;
  if (marketMood === 'surge' || marketMood === 'up') {
    if (isTreatSpot(spot)) weight += 12;
  } else if (marketMood === 'drop' || marketMood === 'down') {
    if (isFreeSpot(spot)) weight += 18;
  }

  // 3. Current affairs / news topic weighting
  const newsTopic = ctx.news?.topic;
  if (newsTopic === 'weather_rain' || newsTopic === 'weather_cold' || newsTopic === 'weather_hot') {
    if (isIndoorSpot(spot)) weight += 10;
  } else if (newsTopic === 'budget_saving') {
    if (isFreeSpot(spot)) weight += 12;
  } else if (newsTopic === 'travel_family' || newsTopic === 'economy_tech') {
    if (spot.isCurated) weight += 8;
  }

  // 4. Date / weekend / holiday weighting
  if (ctx.time.isWeekend || ctx.time.holiday || ctx.time.isSchoolBreak) {
    if (spot.category === '遊樂園' || spot.category === '動物園/農場' || spot.category === '博物館/科教館') {
      weight += 8;
    }
  } else if (ctx.time.outingSlot === '傍晚散步') {
    if (spot.category === '共融公園') weight += 10;
  }

  // De-prioritize recently spun picks so every spin feels fresh
  if (recentIds.has(spot.id)) {
    weight *= 0.25;
  }

  return Math.max(1, weight);
}

function weightedPick<T>(items: Array<{ item: T; weight: number }>): T {
  const total = items.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * total;
  for (const entry of items) {
    r -= entry.weight;
    if (r <= 0) return entry.item;
  }
  return items[items.length - 1].item;
}

function buildPersonalizedCopy(
  winner: Spot,
  ctx: MoodContext,
): { moodTag: string; headline: string; reason: string } {
  const parts: string[] = [];
  let moodTag = '今日情境嚴選';
  let headline = `${ctx.time.month}/${ctx.time.day} ${ctx.time.weekdayLabel}，帶孩子出發「${winner.name}」！`;

  const w = ctx.weather;
  const m = ctx.market;
  const n = ctx.news;

  // Weather angle
  if (w) {
    const tempStr = w.tempC !== null ? `${w.tempC}°C` : '';
    if (w.condition === 'rainy') {
      moodTag = isIndoorSpot(winner) ? '雨天室內神隊友' : '微雨輕旅行';
      headline = isIndoorSpot(winner)
        ? `${w.city}飄雨不怕無聊，室內放電首選！`
        : `${w.city}細雨微涼，彈性安排親子散心`;
      parts.push(
        `今天${w.city}${w.label}${tempStr ? `（${tempStr}）` : ''}，${
          isIndoorSpot(winner)
            ? '優先幫你挑了不怕風吹雨淋的室內場域，吹冷氣／躲雨一樣讓電力歸零'
            : '建議隨身帶把小傘與替換衣物，避開人潮反而更悠閒'
        }。`,
      );
    } else if (w.condition === 'hot') {
      moodTag = isIndoorSpot(winner) ? '避暑吹冷氣首選' : '防曬戶外放電';
      headline = isIndoorSpot(winner)
        ? `${w.city}高溫${tempStr}，進室內吹冷氣最舒服！`
        : `陽光熱情滿滿，記得補水防曬出發！`;
      parts.push(
        `目前${w.city}${w.label}${tempStr ? `（${tempStr}）` : ''}，${
          isIndoorSpot(winner)
            ? '把孩子交給涼爽的室內空間，爸媽也能優雅喘口氣'
            : '挑個樹蔭多或傍晚時段去玩更剛好'
        }。`,
      );
    } else {
      moodTag = winner.category === '共融公園' ? '好天氣戶外放電' : '舒適出遊好日子';
      headline = `${w.city}${w.label}${tempStr ? ` ${tempStr}` : ''}，剛剛好適合出發！`;
      parts.push(
        `今天${w.city}${w.label}${tempStr ? `、氣溫約 ${tempStr}` : ''}，體感非常適合帶孩子出門走走。`,
      );
    }
  } else {
    parts.push(
      `今天是 ${ctx.time.month}/${ctx.time.day}（${ctx.time.weekdayLabel}）${ctx.time.holiday ? `「${ctx.time.holiday}」` : ''}，正適合規劃一趟${ctx.time.outingSlot}親子小旅行。`,
    );
  }

  // Stock market angle
  if (m) {
    const sign = m.change >= 0 ? '+' : '';
    if (m.mood === 'surge' || m.mood === 'up') {
      if (isTreatSpot(winner)) moodTag = '台股收紅犒賞全家';
      parts.push(
        `台股加權表現亮眼（${m.index.toLocaleString('zh-TW')}，${sign}${m.changePct}%），心情跟著紅通通，帶寶貝去${winner.category}好好慶祝一下！`,
      );
    } else if (m.mood === 'drop' || m.mood === 'down') {
      if (isFreeSpot(winner)) moodTag = '盤勢震盪省荷包放電';
      parts.push(
        `最近台股小幅回檔（${sign}${m.changePct}%），${
          isFreeSpot(winner)
            ? '特別替荷包精打細算，選出免門票／超佛心的高口碑去處，不用花大錢孩子一樣笑嗨嗨！'
            : '別盯盤了，帶孩子出去玩把好心情賺回來最實際！'
        }`,
      );
    } else {
      parts.push(`台股走勢平穩（${m.index.toLocaleString('zh-TW')}），爸媽放輕鬆安心帶娃出門去。`);
    }
  }

  // Current affairs / Holiday angle
  if (ctx.time.holiday) {
    parts.push(`適逢「${ctx.time.holiday}」，建議提早出門避開尖峰停車潮。`);
  } else if (n) {
    if (n.topic === 'travel_family') {
      parts.push(`呼應近期焦點「${n.headline}」，這波全家出遊熱潮正適合安排這裡！`);
    } else if (n.topic === 'budget_saving') {
      parts.push(`近期大家都在聊「${n.headline}」，聰明挑選高 CP 值親子景點最划算。`);
    } else {
      parts.push(`暫時放下新聞焦點「${n.headline}」，把時間留給孩子最珍貴的笑聲。`);
    }
  }

  // Highlight endorsement or rating if available
  if (winner.rating !== null) {
    parts.push(
      `此處 Google 累積 ★${winner.rating.toFixed(1)}${
        winner.endorsements[0] ? `，且獲「${winner.endorsements[0].media}」推薦` : ''
      }，踩雷率極低！`,
    );
  }

  return {
    moodTag,
    headline,
    reason: parts.join(' '),
  };
}

export function spinKidsRoulette(
  candidates: Spot[],
  ctx: MoodContext,
  recentIds: Set<string>,
  sliceCount = 8,
): RoulettePickResult | null {
  if (candidates.length === 0) return null;

  const scored = candidates.map((spot) => ({
    item: spot,
    weight: scoreSpotForContext(spot, ctx, recentIds),
  }));

  // Pick up to `sliceCount` distinct spots for the wheel (weighted so wheel shows relevant picks)
  const pool = [...scored];
  const slices: Spot[] = [];
  const targetUnique = Math.min(sliceCount, pool.length);

  for (let i = 0; i < targetUnique; i++) {
    const chosen = weightedPick(pool);
    slices.push(chosen);
    const idx = pool.findIndex((p) => p.item.id === chosen.id);
    if (idx >= 0) pool.splice(idx, 1);
  }

  // Pad to 8 slices if fewer than 8 candidates exist in a small district
  let padIdx = 0;
  while (slices.length < sliceCount) {
    slices.push(slices[padIdx % targetUnique]);
    padIdx++;
  }

  // Weighted winner selection among the wheel slices
  const sliceScored = slices.map((spot, idx) => ({
    item: idx,
    weight: scoreSpotForContext(spot, ctx, recentIds),
  }));
  const winnerIndex = weightedPick(sliceScored);
  const winner = slices[winnerIndex];

  const { moodTag, headline, reason } = buildPersonalizedCopy(winner, ctx);

  return {
    slices,
    winnerIndex,
    winner,
    moodTag,
    headline,
    reason,
  };
}

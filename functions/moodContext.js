/**
 * functions/moodContext.js
 *
 * 零付費 API 的即時情境彙整引擎（供 Cloudflare Worker `/api/mood-context` 與本機開發共用）：
 *   1. 即時天氣：MET Norway Locationforecast 2.0（免費免金鑰，依 22 縣市座標）
 *   2. 即時股市：臺灣證券交易所 TWSE MIS 即時加權指數 + TWSE OpenAPI 備援（免費免金鑰）
 *   3. 即時時事：Google News 台灣繁中焦點新聞 RSS（免費免金鑰，過濾並萃取生活化焦點）
 *   4. 台灣日期與時段：UTC+8 星期、時段、連假／節日／寒暑假
 */

const CITY_COORDS = {
  臺北市: { lat: 25.033, lon: 121.565 },
  新北市: { lat: 25.012, lon: 121.465 },
  基隆市: { lat: 25.128, lon: 121.742 },
  桃園市: { lat: 24.993, lon: 121.301 },
  新竹市: { lat: 24.804, lon: 120.971 },
  新竹縣: { lat: 24.839, lon: 121.018 },
  苗栗縣: { lat: 24.56, lon: 120.821 },
  臺中市: { lat: 24.147, lon: 120.674 },
  彰化縣: { lat: 24.081, lon: 120.538 },
  南投縣: { lat: 23.916, lon: 120.687 },
  雲林縣: { lat: 23.709, lon: 120.543 },
  嘉義市: { lat: 23.48, lon: 120.449 },
  嘉義縣: { lat: 23.459, lon: 120.293 },
  臺南市: { lat: 22.999, lon: 120.227 },
  高雄市: { lat: 22.627, lon: 120.301 },
  屏東縣: { lat: 22.676, lon: 120.493 },
  宜蘭縣: { lat: 24.757, lon: 121.753 },
  花蓮縣: { lat: 23.977, lon: 121.604 },
  臺東縣: { lat: 22.758, lon: 121.144 },
  澎湖縣: { lat: 23.571, lon: 119.579 },
  金門縣: { lat: 24.437, lon: 118.318 },
  連江縣: { lat: 26.151, lon: 119.951 },
};

const weatherCache = new Map(); // city -> { expiresAt, data }
let marketCache = null; // { expiresAt, data }
let newsCache = null; // { expiresAt, data }

const WEATHER_TTL_MS = 15 * 60 * 1000;
const MARKET_TTL_MS = 10 * 60 * 1000;
const NEWS_TTL_MS = 30 * 60 * 1000;

function normalizeCity(raw) {
  const c = String(raw || '').replace(/台/g, '臺').trim();
  return CITY_COORDS[c] ? c : '臺北市';
}

function classifyMetSymbol(symbolCode, tempC) {
  const s = String(symbolCode || '').toLowerCase();
  if (/rain|sleet|thunder|drizzle|shower/.test(s)) {
    return { condition: 'rainy', label: s.includes('light') ? '微雨' : '下雨天' };
  }
  if (/clearsky|fair/.test(s)) {
    if (tempC !== null && tempC >= 30) return { condition: 'hot', label: '晴朗偏熱' };
    if (tempC !== null && tempC <= 17) return { condition: 'cool', label: '晴朗微涼' };
    return { condition: 'sunny', label: '晴朗好天氣' };
  }
  if (/partlycloudy/.test(s)) {
    if (tempC !== null && tempC >= 30) return { condition: 'hot', label: '多雲偏熱' };
    if (tempC !== null && tempC <= 17) return { condition: 'cool', label: '多雲微涼' };
    return { condition: 'sunny', label: '微晴舒適' };
  }
  if (tempC !== null && tempC <= 16) return { condition: 'cool', label: '陰涼舒適' };
  return { condition: 'cloudy', label: '柔和陰天' };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCityWeather(city) {
  const hit = weatherCache.get(city);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  const coord = CITY_COORDS[city] || CITY_COORDS['臺北市'];
  try {
    const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${coord.lat}&lon=${coord.lon}`;
    const resp = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'TaiwanKidsFinder/1.0 (https://taiwan-kids-finder.wesley-wisc.workers.dev)',
          Accept: 'application/json',
        },
      },
      4500,
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    const first = json?.properties?.timeseries?.[0];
    const details = first?.data?.instant?.details || {};
    const symbolCode =
      first?.data?.next_1_hours?.summary?.symbol_code ||
      first?.data?.next_6_hours?.summary?.symbol_code ||
      '';
    const tempC =
      typeof details.air_temperature === 'number' ? Math.round(details.air_temperature) : null;
    const { condition, label } = classifyMetSymbol(symbolCode, tempC);
    const data = { city, tempC, condition, label, symbolCode, source: 'MET Norway' };
    weatherCache.set(city, { expiresAt: Date.now() + WEATHER_TTL_MS, data });
    return data;
  } catch {
    return null;
  }
}

function classifyMarketMood(changePct) {
  if (changePct >= 1.0) return 'surge';
  if (changePct >= 0.15) return 'up';
  if (changePct <= -1.0) return 'drop';
  if (changePct <= -0.15) return 'down';
  return 'flat';
}

async function fetchTwseMarket() {
  if (marketCache && Date.now() < marketCache.expiresAt) return marketCache.data;

  // Primary: TWSE MIS real-time TAIEX
  try {
    const resp = await fetchWithTimeout(
      'https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_t00.tw&json=1',
      { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } },
      4000,
    );
    if (resp.ok) {
      const json = await resp.json();
      const row = json?.msgArray?.[0];
      const price = Number(row?.z);
      const prevClose = Number(row?.y);
      if (Number.isFinite(price) && price > 0 && Number.isFinite(prevClose) && prevClose > 0) {
        const change = Number((price - prevClose).toFixed(2));
        const changePct = Number(((change / prevClose) * 100).toFixed(2));
        const data = {
          name: '台股加權',
          index: Number(price.toFixed(2)),
          change,
          changePct,
          tradeDate: String(row?.d || ''),
          mood: classifyMarketMood(changePct),
          source: 'TWSE',
        };
        marketCache = { expiresAt: Date.now() + MARKET_TTL_MS, data };
        return data;
      }
    }
  } catch {
    // Fall through to TWSE OpenAPI
  }

  // Fallback: TWSE OpenAPI daily market summary (FMTQIK)
  try {
    const resp = await fetchWithTimeout(
      'https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK',
      { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } },
      4500,
    );
    if (resp.ok) {
      const rows = await resp.json();
      const last = Array.isArray(rows) && rows.length > 0 ? rows[rows.length - 1] : null;
      const price = Number(String(last?.TAIEX || '').replace(/,/g, ''));
      const change = Number(String(last?.Change || '').replace(/,/g, ''));
      if (Number.isFinite(price) && price > 0 && Number.isFinite(change)) {
        const prevClose = price - change;
        const changePct = prevClose > 0 ? Number(((change / prevClose) * 100).toFixed(2)) : 0;
        const data = {
          name: '台股加權',
          index: Number(price.toFixed(2)),
          change: Number(change.toFixed(2)),
          changePct,
          tradeDate: String(last?.Date || ''),
          mood: classifyMarketMood(changePct),
          source: 'TWSE OpenAPI',
        };
        marketCache = { expiresAt: Date.now() + MARKET_TTL_MS, data };
        return data;
      }
    }
  } catch {
    // Graceful null
  }

  return null;
}

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function classifyNewsTopic(title) {
  if (/颱風|豪雨|大雨|鋒面|梅雨|雷雨|降雨/.test(title)) return 'weather_rain';
  if (/寒流|冷氣團|低溫|降溫|保暖/.test(title)) return 'weather_cold';
  if (/高溫|酷熱|熱浪|紫外線|防曬/.test(title)) return 'weather_hot';
  if (/連假|國旅|旅遊|展覽|動物園|遊樂園|親子|公園|花季|櫻花|燈會|跨年/.test(title)) {
    return 'travel_family';
  }
  if (/物價|通膨|漲價|電價|省錢|補助/.test(title)) return 'budget_saving';
  if (/台股|台積電|AI|半導體|股市|加薪|年終/.test(title)) return 'economy_tech';
  return 'general';
}

/**
 * 抓取免費台灣時事頭條（Google News 台灣 RSS），過濾沉重刑案並回傳適合親子出遊聯想的焦點時事
 */
async function fetchTaiwanNewsContext() {
  if (newsCache && Date.now() < newsCache.expiresAt) return newsCache.data;

  const SENSITIVE_FILTER = /命案|兇殺|殺人|槍擊|車禍亡|輕生|性侵|詐團|通緝|墜樓|死亡|酒駕撞/;

  try {
    const resp = await fetchWithTimeout(
      'https://news.google.com/rss?hl=zh-TW&gl=TW&ceid=TW:zh-Hant',
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
      },
      4500,
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const xml = await resp.text();

    const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    const parsed = [];

    for (const match of itemMatches.slice(0, 20)) {
      const block = match[1];
      const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
      const cleanFull = decodeXmlEntities(rawTitle);
      // Google News format: "標題內容 - 媒體名稱"
      const parts = cleanFull.split(' - ');
      const source = parts.length > 1 ? parts.pop().trim() : '台灣焦點';
      const title = parts.join(' - ').trim();

      if (!title || title.length < 6 || SENSITIVE_FILTER.test(title)) continue;

      const topic = classifyNewsTopic(title);
      parsed.push({ title, source, topic });
    }

    // 優先挑選與天氣、親子旅遊、生活經濟有關的頭條
    const priorityOrder = [
      'travel_family',
      'weather_rain',
      'weather_cold',
      'weather_hot',
      'budget_saving',
      'economy_tech',
      'general',
    ];
    parsed.sort((a, b) => priorityOrder.indexOf(a.topic) - priorityOrder.indexOf(b.topic));

    const picked = parsed[0] || null;
    if (picked) {
      const data = {
        headline: picked.title.length > 34 ? `${picked.title.slice(0, 33)}…` : picked.title,
        source: picked.source,
        topic: picked.topic,
      };
      newsCache = { expiresAt: Date.now() + NEWS_TTL_MS, data };
      return data;
    }
  } catch {
    // Graceful fallback to null
  }

  return null;
}

function getTaiwanTimeContext() {
  const taipeiNow = new Date(Date.now() + 8 * 3600 * 1000);
  const month = taipeiNow.getUTCMonth() + 1;
  const day = taipeiNow.getUTCDate();
  const hour = taipeiNow.getUTCHours();
  const weekday = taipeiNow.getUTCDay(); // 0=Sun..6=Sat
  const weekdayLabels = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  let outingSlot = '明日行程預備';
  if (hour >= 6 && hour < 12) outingSlot = '上午放電';
  else if (hour >= 12 && hour < 16) outingSlot = '午後出遊';
  else if (hour >= 16 && hour < 19) outingSlot = '傍晚散步';

  const md = `${month}-${day}`;
  const holidays = {
    '1-1': '元旦新年',
    '2-28': '二二八連假',
    '4-4': '兒童節',
    '4-5': '清明連假',
    '5-1': '勞動節',
    '8-8': '父親節',
    '10-10': '雙十連假',
    '10-31': '萬聖節',
    '12-24': '平安夜',
    '12-25': '聖誕節',
    '12-31': '跨年夜',
  };

  let season = '冬季';
  if (month >= 3 && month <= 5) season = '春季';
  else if (month >= 6 && month <= 8) season = '夏季';
  else if (month >= 9 && month <= 11) season = '秋季';

  const isSchoolBreak = month === 7 || month === 8 || (month === 1 && day >= 20) || (month === 2 && day <= 12);

  return {
    month,
    day,
    hour,
    weekday,
    weekdayLabel: weekdayLabels[weekday],
    isWeekend: weekday === 0 || weekday === 6,
    isSchoolBreak,
    season,
    outingSlot,
    holiday: holidays[md] || '',
  };
}

export async function buildMoodContext(rawCity) {
  const city = normalizeCity(rawCity);
  const [weather, market, news] = await Promise.all([
    fetchCityWeather(city),
    fetchTwseMarket(),
    fetchTaiwanNewsContext(),
  ]);
  return {
    ok: true,
    city,
    weather,
    market,
    news,
    time: getTaiwanTimeContext(),
  };
}

#!/usr/bin/env node
/**
 * scripts/sync-events-data.mjs
 *
 * 每日自動同步免費政府活動 Open Data，篩選未過期的台灣親子活動與展覽，標準化後輸出 data/events-gov.json：
 *   1. 文化部全國藝文活動 Open Data — 親子活動（category=4，全數保留）
 *   2. 文化部全國藝文活動 Open Data — 展覽資訊（category=6，Dataset 6012）
 *   3. 交通部觀光署「活動 - 觀光資訊資料庫」（Dataset 7778，V2.0 ZIP + V1.0 JSON 備援）
 *   4. TDX 運輸資料流通服務平臺觀光活動 API V2（未設定金鑰時優雅降級略過）
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_PATH = path.resolve(process.cwd(), 'data/events-gov.json');

const CULTURE_FAMILY_URL =
  'https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=4';
const CULTURE_EXHIBITION_URL =
  'https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=6';

const TOURISM_7778_V2_ZIPS = [
  {
    url: 'https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Activity-json.zip',
    jsonFiles: ['ActivityList.json', 'EventList.json'],
    rootKeys: ['Activities', 'Events'],
  },
  {
    url: 'https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Event-json.zip',
    jsonFiles: ['EventList.json', 'ActivityList.json'],
    rootKeys: ['Events', 'Activities'],
  },
];

const TOURISM_7778_V1_URLS = [
  'https://media.taiwan.net.tw/XMLReleaseAll_public/activity_C_f.json',
  'https://media.taiwan.net.tw/XMLReleaseALL_public/activity_C_f.json',
];

const TDX_TOKEN_URL =
  'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const TDX_ACTIVITY_URL =
  'https://tdx.transportdata.tw/api/basic/v2/Tourism/Activity?$format=JSON';

const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
};

const CITY_ALIASES = [
  ['台北市', '臺北市'],
  ['新北市', '新北市'],
  ['基隆市', '基隆市'],
  ['桃園市', '桃園市'],
  ['桃園縣', '桃園市'],
  ['新竹市', '新竹市'],
  ['新竹縣', '新竹縣'],
  ['苗栗縣', '苗栗縣'],
  ['台中市', '臺中市'],
  ['臺中縣', '臺中市'],
  ['台中縣', '臺中市'],
  ['彰化縣', '彰化縣'],
  ['南投縣', '南投縣'],
  ['雲林縣', '雲林縣'],
  ['嘉義市', '嘉義市'],
  ['嘉義縣', '嘉義縣'],
  ['台南市', '臺南市'],
  ['臺南縣', '臺南市'],
  ['台南縣', '臺南市'],
  ['高雄市', '高雄市'],
  ['高雄縣', '高雄市'],
  ['屏東縣', '屏東縣'],
  ['宜蘭縣', '宜蘭縣'],
  ['花蓮縣', '花蓮縣'],
  ['台東縣', '臺東縣'],
  ['澎湖縣', '澎湖縣'],
  ['金門縣', '金門縣'],
  ['連江縣', '連江縣'],
  ['馬祖', '連江縣'],
];

const VALID_CITIES = new Set([
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
]);

// 計算台灣今日日期（YYYY-MM-DD）與未來保留視窗（180 天）
function getTaipeiTodayIso() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function normalizeText(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\uFEFF/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseIsoDate(raw) {
  const s = normalizeText(raw);
  if (!s) return '';
  // Match YYYY/MM/DD or YYYY-MM-DD
  const match = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2020 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeCity(...inputs) {
  const combined = inputs.map(normalizeText).join(' ');
  for (const [alias, canonical] of CITY_ALIASES) {
    if (combined.includes(alias)) return canonical;
  }
  for (const city of VALID_CITIES) {
    if (combined.includes(city)) return city;
  }
  return '';
}

function extractDistrict(address, city = '') {
  const addr = normalizeText(address).replace(/^[\d\s-]+/, '');
  const withoutCity = city
    ? addr.replace(city, '').replace(city.replace('臺', '台'), '')
    : addr;
  const match = withoutCity.match(/^([\u4e00-\u9fa5]{1,4}[區鄉鎮市])/);
  return match ? match[1] : '';
}

function sanitizeUrl(url) {
  const cleaned = normalizeText(url);
  if (!cleaned) return '';
  if (cleaned.startsWith('https://')) return cleaned;
  if (cleaned.startsWith('http://')) return cleaned;
  return '';
}

function makeStableEventId(source, title, startDate, city) {
  const key = `${source}:${city}:${startDate}:${normalizeText(title).toLowerCase()}`;
  const hash = crypto.createHash('sha1').update(key).digest('hex').slice(0, 10);
  return `evt-${source}-${hash}`;
}

function isValidTaiwanCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 21.5 &&
    lat <= 26.5 &&
    lng >= 118.0 &&
    lng <= 122.5
  );
}

function detectIsFree(priceInfo, title, description) {
  const combined = `${priceInfo} ${title} ${description.slice(0, 120)}`;
  if (/免費|免門票|自由入場|免票|無需購票|0元/.test(combined)) return true;
  if (priceInfo === 'N' || priceInfo === '否') return true;
  return false;
}

function extractFileFromZipBuffer(zipBuffer, candidateFilenames) {
  const maxCommentLength = Math.min(zipBuffer.length, 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= zipBuffer.length - maxCommentLength; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP: EOCD not found');

  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirOffset;
  const end = centralDirOffset + centralDirSize;

  while (cursor < end) {
    if (zipBuffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const fileNameLength = zipBuffer.readUInt16LE(cursor + 28);
    const extraLength = zipBuffer.readUInt16LE(cursor + 30);
    const commentLength = zipBuffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const fileName = zipBuffer
      .subarray(cursor + 46, cursor + 46 + fileNameLength)
      .toString('utf8');

    const matched = candidateFilenames.some(
      (target) => fileName === target || fileName.endsWith(`/${target}`),
    );

    if (matched) {
      if (zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Invalid local header for ${fileName}`);
      }
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) return compressedData;
      if (compressionMethod === 8) return zlib.inflateRawSync(compressedData);
      throw new Error(`Unsupported ZIP method: ${compressionMethod}`);
    }

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  throw new Error(`None of [${candidateFilenames.join(', ')}] found in ZIP`);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...DEFAULT_HEADERS,
        ...(options.headers || {}),
      },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 35000) {
  const resp = await fetchWithTimeout(url, options, timeoutMs);
  const text = await resp.text();
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

/**
 * 來源 1 & 2：文化部全國藝文活動 Open Data（category=4 親子活動、category=6 展覽資訊）
 */
async function fetchCultureEvents(url, categoryLabel, sourceKey, todayIso, maxStartIso) {
  try {
    console.log(`[sync-events] Fetching Culture Ministry (${categoryLabel}) from ${url}...`);
    const list = await fetchJsonWithTimeout(url, {}, 40000);
    if (!Array.isArray(list)) {
      throw new Error('Unexpected Culture API JSON structure (not an array)');
    }

    const events = [];
    for (const item of list) {
      const title = normalizeText(item.title);
      if (!title) continue;

      const shows = Array.isArray(item.showInfo) ? item.showInfo : [];
      const firstShow = shows[0] || {};
      const address = normalizeText(firstShow.location);
      const venue = normalizeText(firstShow.locationName) || address;
      const organizer = normalizeText(
        Array.isArray(item.masterUnit) && item.masterUnit.length > 0
          ? item.masterUnit.join('、')
          : item.showUnit || item.sourceWebName || '',
      );
      const city = normalizeCity(address, venue, organizer, title);
      if (!city) continue;

      // 萃取所有場次日期（若是單日/多場次表演，精準記錄場次日期）
      const sessionDateSet = new Set();
      let minDate = parseIsoDate(item.startDate);
      let maxDate = parseIsoDate(item.endDate);

      for (const s of shows) {
        const sd = parseIsoDate(s.time);
        const ed = parseIsoDate(s.endTime) || sd;
        if (sd) {
          sessionDateSet.add(sd);
          if (!minDate || sd < minDate) minDate = sd;
        }
        if (ed) {
          if (!maxDate || ed > maxDate) maxDate = ed;
        }
      }

      const startDate = minDate || maxDate;
      const endDate = maxDate || minDate;
      if (!startDate || !endDate) continue;
      if (endDate < todayIso) continue; // 已過期
      if (startDate > maxStartIso) continue; // 太遠的未來活動先略過

      // 若是展覽(category=6)，過濾掉明顯純學術研討會或非開放參觀，保留親子/大眾友善展覽
      const desc = normalizeText(item.descriptionFilterHtml);
      if (categoryLabel === '展覽') {
        if (/徵件|招標|論文發表|學會年會/.test(title)) continue;
      }

      // 整理票價與免費判斷
      const rawPrice = normalizeText(firstShow.price || item.discountInfo);
      const onSales = normalizeText(firstShow.onSales).toUpperCase();
      const isFree =
        onSales === 'N' || detectIsFree(rawPrice, title, desc);
      const priceInfo = rawPrice
        ? rawPrice.slice(0, 90)
        : isFree
          ? '免費入場'
          : '售票／依主辦單位公告';

      // 若場次少於等於 14 場且跨距大於場次數（例如每週六演出），保存精準場次日供日期篩選用
      const sortedSessions = Array.from(sessionDateSet)
        .filter((d) => d >= todayIso)
        .sort();
      const sessions =
        categoryLabel === '親子活動' && sortedSessions.length > 0 && sortedSessions.length <= 20
          ? sortedSessions
          : [];

      const lat = Number(firstShow.latitude);
      const lng = Number(firstShow.longitude);

      const firstTimeText = normalizeText(firstShow.time);
      const timeClock = firstTimeText.match(/(\d{2}:\d{2})/)?.[1] || '';

      events.push({
        id: makeStableEventId(sourceKey, title, startDate, city),
        title,
        category: categoryLabel,
        city,
        district: extractDistrict(address, city),
        venue: venue || city,
        address: address || `${city}${venue}`,
        lat: isValidTaiwanCoord(lat, lng) ? Number(lat.toFixed(6)) : null,
        lng: isValidTaiwanCoord(lat, lng) ? Number(lng.toFixed(6)) : null,
        startDate,
        endDate,
        sessions,
        timeText: timeClock ? `${timeClock} 起` : '依場館／主辦公告時段',
        priceInfo,
        isFree,
        organizer: organizer.slice(0, 60) || '文化部藝文平臺',
        description: desc.slice(0, 240) || `${city}${categoryLabel}，歡迎親子一同參與。`,
        imageUrl: sanitizeUrl(item.imageUrl),
        eventUrl: sanitizeUrl(item.sourceWebPromote || item.webSales),
        source: sourceKey,
      });
    }

    console.log(
      `[sync-events] Culture (${categoryLabel}) matched ${events.length} active events (out of ${list.length}).`,
    );
    return events;
  } catch (err) {
    console.warn(`[sync-events] Culture (${categoryLabel}) failed: ${err.message}`);
    return [];
  }
}

/**
 * 來源 3：交通部觀光署「活動 - 觀光資訊資料庫」（Dataset 7778）
 */
async function fetchTourism7778Events(todayIso, maxStartIso) {
  // 優先嘗試 V2.0 ZIP
  for (const candidate of TOURISM_7778_V2_ZIPS) {
    try {
      console.log(`[sync-events] Trying Tourism 7778 V2.0 ZIP ${candidate.url}...`);
      const res = await fetchWithTimeout(candidate.url, {}, 50000);
      const buf = Buffer.from(await res.arrayBuffer());
      const jsonBuf = extractFileFromZipBuffer(buf, candidate.jsonFiles);
      const parsed = JSON.parse(jsonBuf.toString('utf8').replace(/^\uFEFF/, ''));

      let list = [];
      for (const rootKey of candidate.rootKeys) {
        if (Array.isArray(parsed?.[rootKey])) {
          list = parsed[rootKey];
          break;
        }
      }
      if (list.length === 0) throw new Error('Empty Tourism 7778 V2.0 list');

      const events = [];
      for (const item of list) {
        const title = normalizeText(item.ActivityName || item.EventName || item.Name);
        if (!title) continue;

        const startDate = parseIsoDate(item.StartDateTime || item.StartTime || item.StartDate);
        const endDate =
          parseIsoDate(item.EndDateTime || item.EndTime || item.EndDate) || startDate;
        if (!startDate || !endDate || endDate < todayIso || startDate > maxStartIso) continue;

        const postal = item.PostalAddress || {};
        const street = normalizeText(
          typeof postal === 'string' ? postal : postal.StreetAddress || item.Address || '',
        );
        const city = normalizeCity(
          typeof postal === 'object' ? postal.City : '',
          street,
          item.Location || '',
          title,
        );
        if (!city) continue;

        const desc = normalizeText(item.Description);
        const rawFee = normalizeText(item.FeeInfo || item.Charge);
        const isFree =
          item.IsAccessibleForFree === true || detectIsFree(rawFee, title, desc);
        const lat = Number(item.PositionLat);
        const lng = Number(item.PositionLon);

        const firstImg =
          Array.isArray(item.Images) && item.Images[0]
            ? sanitizeUrl(item.Images[0].URL || item.Images[0].Url)
            : '';

        events.push({
          id: makeStableEventId('t7778', title, startDate, city),
          title,
          category: /展|博物|美術/.test(title)
            ? '展覽'
            : /親子|兒童|DIY|體驗|故事/.test(`${title} ${desc.slice(0, 80)}`)
              ? '親子活動'
              : '節慶市集',
          city,
          district: extractDistrict(street, city),
          venue: normalizeText(item.Location) || street || city,
          address: street || normalizeText(item.Location) || city,
          lat: isValidTaiwanCoord(lat, lng) ? Number(lat.toFixed(6)) : null,
          lng: isValidTaiwanCoord(lat, lng) ? Number(lng.toFixed(6)) : null,
          startDate,
          endDate,
          sessions: [],
          timeText: '依活動官網公告',
          priceInfo: rawFee || (isFree ? '免費參加' : '依現場公告為主'),
          isFree,
          organizer: normalizeText(item.Organizer || '交通部觀光署'),
          description: desc.slice(0, 240) || `${city}推薦觀光節慶與親子活動。`,
          imageUrl: firstImg,
          eventUrl: sanitizeUrl(item.WebsiteURL || item.WebsiteUrl),
          source: 'tourism-7778',
        });
      }

      console.log(
        `[sync-events] Tourism 7778 V2.0 matched ${events.length} active events (out of ${list.length}).`,
      );
      return events;
    } catch (err) {
      console.warn(`[sync-events] Tourism 7778 V2.0 failed (${candidate.url}): ${err.message}`);
    }
  }

  // V1.0 JSON 備援
  for (const url of TOURISM_7778_V1_URLS) {
    try {
      console.log(`[sync-events] Trying Tourism 7778 V1.0 fallback ${url}...`);
      const data = await fetchJsonWithTimeout(url, {}, 30000);
      const infos = data?.XML_Head?.Infos?.Info;
      if (!Array.isArray(infos)) throw new Error('Unexpected Tourism 7778 V1.0 structure');

      const events = [];
      for (const item of infos) {
        const title = normalizeText(item.Name);
        const startDate = parseIsoDate(item.Start);
        const endDate = parseIsoDate(item.End) || startDate;
        if (!title || !startDate || !endDate || endDate < todayIso || startDate > maxStartIso) {
          continue;
        }
        const address = normalizeText(item.Add);
        const city = normalizeCity(item.Region, address, item.Location);
        if (!city) continue;

        const desc = normalizeText(item.Description);
        const rawCharge = normalizeText(item.Charge);
        const isFree = detectIsFree(rawCharge, title, desc);
        const lat = Number(item.Py);
        const lng = Number(item.Px);

        events.push({
          id: makeStableEventId('t7778', title, startDate, city),
          title,
          category: /展|博物|美術/.test(title)
            ? '展覽'
            : /親子|兒童|DIY|體驗/.test(`${title} ${desc.slice(0, 80)}`)
              ? '親子活動'
              : '節慶市集',
          city,
          district: extractDistrict(address, city),
          venue: normalizeText(item.Location) || address || city,
          address: address || city,
          lat: isValidTaiwanCoord(lat, lng) ? Number(lat.toFixed(6)) : null,
          lng: isValidTaiwanCoord(lat, lng) ? Number(lng.toFixed(6)) : null,
          startDate,
          endDate,
          sessions: [],
          timeText: '依活動官網公告',
          priceInfo: rawCharge || (isFree ? '免費參加' : '依現場公告為主'),
          isFree,
          organizer: normalizeText(item.Org || '交通部觀光署'),
          description: desc.slice(0, 240) || `${city}推薦觀光節慶活動。`,
          imageUrl: sanitizeUrl(item.Picture1),
          eventUrl: sanitizeUrl(item.Website),
          source: 'tourism-7778',
        });
      }

      console.log(`[sync-events] Tourism 7778 V1.0 matched ${events.length} active events.`);
      return events;
    } catch (err) {
      console.warn(`[sync-events] Tourism 7778 V1.0 failed (${url}): ${err.message}`);
    }
  }

  return [];
}

/**
 * 來源 4：TDX 觀光活動 V2（未設定金鑰時優雅降級略過）
 */
async function fetchTdxActivityEvents(todayIso, maxStartIso) {
  const clientId = process.env.TDX_CLIENT_ID?.trim();
  const clientSecret = process.env.TDX_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    console.log('[sync-events] TDX 金鑰未設定，已優雅降級略過 TDX Activity V2。');
    return [];
  }

  try {
    const tokenRes = await fetch(TDX_TOKEN_URL, {
      method: 'POST',
      headers: {
        ...DEFAULT_HEADERS,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    if (!tokenRes.ok) throw new Error(`TDX token HTTP ${tokenRes.status}`);
    const { access_token: token } = await tokenRes.json();
    if (!token) throw new Error('Missing TDX access_token');

    const list = await fetchJsonWithTimeout(
      TDX_ACTIVITY_URL,
      { headers: { Authorization: `Bearer ${token}` } },
      30000,
    );
    if (!Array.isArray(list)) return [];

    const events = [];
    for (const item of list) {
      const title = normalizeText(item.ActivityName);
      const startDate = parseIsoDate(item.StartTime);
      const endDate = parseIsoDate(item.EndTime) || startDate;
      if (!title || !startDate || !endDate || endDate < todayIso || startDate > maxStartIso) {
        continue;
      }
      const address = normalizeText(item.Address);
      const city = normalizeCity(item.City, address, item.Location);
      if (!city) continue;
      const desc = normalizeText(item.Description);
      const rawCharge = normalizeText(item.Charge);
      const isFree = detectIsFree(rawCharge, title, desc);
      const lat = Number(item.Position?.PositionLat);
      const lng = Number(item.Position?.PositionLon);

      events.push({
        id: makeStableEventId('tdx', title, startDate, city),
        title,
        category: /展|博物|美術/.test(title)
          ? '展覽'
          : /親子|兒童/.test(`${title} ${desc.slice(0, 80)}`)
            ? '親子活動'
            : '節慶市集',
        city,
        district: extractDistrict(address, city),
        venue: normalizeText(item.Location) || address || city,
        address: address || city,
        lat: isValidTaiwanCoord(lat, lng) ? Number(lat.toFixed(6)) : null,
        lng: isValidTaiwanCoord(lat, lng) ? Number(lng.toFixed(6)) : null,
        startDate,
        endDate,
        sessions: [],
        timeText: '依主辦單位公告',
        priceInfo: rawCharge || (isFree ? '免費參加' : '依現場公告為主'),
        isFree,
        organizer: normalizeText(item.Organizer || 'TDX 觀光活動'),
        description: desc.slice(0, 240) || `${city}推薦觀光與親子活動。`,
        imageUrl: sanitizeUrl(item.Picture?.PictureUrl1),
        eventUrl: sanitizeUrl(item.WebsiteUrl),
        source: 'tdx-activity',
      });
    }
    console.log(`[sync-events] TDX Activity matched ${events.length} active events.`);
    return events;
  } catch (err) {
    console.warn(`[sync-events] TDX Activity failed (gracefully ignored): ${err.message}`);
    return [];
  }
}

function deduplicateEvents(allEvents) {
  const seen = new Map();
  for (const evt of allEvents) {
    const key = `${evt.city}:${normalizeText(evt.title).toLowerCase().replace(/[\s\-_・·]/g, '')}:${evt.startDate}`;
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, evt);
    } else {
      // 保留資訊較完整者（優先有圖片、有活動網址、有較長描述）
      const score = (e) =>
        (e.imageUrl ? 3 : 0) +
        (e.eventUrl ? 2 : 0) +
        (e.category === '親子活動' ? 2 : 0) +
        Math.min(2, Math.floor(e.description.length / 80));
      if (score(evt) > score(existing)) {
        seen.set(key, evt);
      }
    }
  }

  // 排序：親子活動優先，接著依開始日期由近到遠
  const catPriority = { 親子活動: 0, 節慶市集: 1, 展覽: 2 };
  return Array.from(seen.values()).sort((a, b) => {
    const pa = catPriority[a.category] ?? 9;
    const pb = catPriority[b.category] ?? 9;
    if (pa !== pb) return pa - pb;
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    return a.city.localeCompare(b.city, 'zh-Hant');
  });
}

async function main() {
  const todayIso = getTaipeiTodayIso();
  const maxStartIso = addDaysIso(todayIso, 180);
  console.log(`[sync-events] Sync window: active on/after ${todayIso}, starting <= ${maxStartIso}`);

  const [cultureFamily, cultureExhibition, tourism7778, tdxActivity] = await Promise.all([
    fetchCultureEvents(CULTURE_FAMILY_URL, '親子活動', 'culture-family', todayIso, maxStartIso),
    fetchCultureEvents(
      CULTURE_EXHIBITION_URL,
      '展覽',
      'culture-exhibition',
      todayIso,
      maxStartIso,
    ),
    fetchTourism7778Events(todayIso, maxStartIso),
    fetchTdxActivityEvents(todayIso, maxStartIso),
  ]);

  const combined = [...cultureFamily, ...cultureExhibition, ...tourism7778, ...tdxActivity];
  if (combined.length === 0) {
    console.warn(
      '[sync-events] No active events fetched from any API. Preserving existing data/events-gov.json.',
    );
    process.exit(0);
  }

  const deduped = deduplicateEvents(combined);
  const payload = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    sources: {
      cultureFamily: cultureFamily.length,
      cultureExhibition: cultureExhibition.length,
      tourism7778: tourism7778.length,
      tdxActivity: tdxActivity.length,
    },
    totalCount: deduped.length,
    events: deduped,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`[sync-events] Wrote ${deduped.length} deduplicated active events to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error('[sync-events] Unexpected fatal error:', err);
  process.exit(1);
});

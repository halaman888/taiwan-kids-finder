#!/usr/bin/env node
/**
 * scripts/sync-gov-data.mjs
 *
 * 自動同步三個免費政府 Open Data 觀光景點來源，篩選台灣親子景點並去重標準化後輸出 data/spots-gov.json：
 *   1. 交通部觀光署景點資料（政府資料開放平臺 dataset 7777，V2.0 Attraction-json.zip + V1.0 備援）
 *   2. 臺北旅遊網 Open API（https://www.travel.taipei/open-api）
 *   3. TDX 運輸資料流通服務平臺觀光 API V2（ScenicSpot；未設定 TDX_CLIENT_ID / TDX_CLIENT_SECRET 時優雅降級跳過）
 *
 * 使用方式：
 *   node scripts/sync-gov-data.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_PATH = path.resolve(process.cwd(), 'data/spots-gov.json');

const TOURISM_7777_V2_ZIP_URL =
  'https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Attraction-json.zip';

const TOURISM_7777_V1_FALLBACK_URLS = [
  'https://media.taiwan.net.tw/XMLReleaseAll_public/scenic_spot_C_f.json',
  'https://media.taiwan.net.tw/XMLReleaseALL_public/scenic_spot_C_f.json',
];

const TAIPEI_OPEN_API_BASE = 'https://www.travel.taipei/open-api/zh-tw/Attractions/All';
const TDX_TOKEN_URL =
  'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const TDX_SCENIC_SPOT_URL =
  'https://tdx.transportdata.tw/api/basic/v2/Tourism/ScenicSpot?$format=JSON';

// 標準瀏覽器請求標頭（避免臺北旅遊網等政府平臺 WAF 阻擋非標準 User-Agent）
const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
};

// 僅保留親子相關關鍵字或分類
const FAMILY_KEYWORDS = [
  '公園',
  '共融',
  '遊戲場',
  '遊樂園',
  '樂園',
  '動物園',
  '博物館',
  '美術館',
  '科教館',
  '科學館',
  '天文館',
  '球池',
  '親子館',
  '親子',
  '觀光工廠',
  '休閒農場',
  '農場',
  '牧場',
  '水族館',
  '海生館',
  '生態園區',
  '探索館',
  '兒童',
];

// 排除明顯非親子探索景點的雜訊詞
const EXCLUDE_KEYWORDS = [
  '公墓',
  '墓園',
  '納骨塔',
  '工業區',
  '科學園區管理局',
  '轉運站',
  '收費停車場',
  '派出所',
  '戶政事務所',
  '紀念碑',
  '忠烈祠',
];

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

function normalizeText(value) {
  return String(value ?? '')
    .replace(/\uFEFF/g, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCity(rawCity, address = '') {
  const combined = `${normalizeText(rawCity)} ${normalizeText(address)}`;
  for (const [alias, canonical] of CITY_ALIASES) {
    if (combined.includes(alias)) return canonical;
  }
  for (const city of VALID_CITIES) {
    if (combined.includes(city)) return city;
  }
  return '';
}

function extractDistrict(rawDistrict, address = '', city = '') {
  const cleaned = normalizeText(rawDistrict);
  if (cleaned && cleaned.length <= 6 && /[區鄉鎮市]$/.test(cleaned)) {
    return cleaned;
  }
  const addr = normalizeText(address).replace(/^[\d\s-]+/, '');
  const withoutCity = city ? addr.replace(city, '').replace(city.replace('臺', '台'), '') : addr;
  const match = withoutCity.match(/^([\u4e00-\u9fa5]{1,4}[區鄉鎮市])/);
  return match ? match[1] : '';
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

function isFamilyRelevant(name, description = '', categoryHints = '') {
  const text = `${name} ${categoryHints} ${description.slice(0, 180)}`;
  if (EXCLUDE_KEYWORDS.some((kw) => name.includes(kw))) {
    return false;
  }
  if (FAMILY_KEYWORDS.some((kw) => name.includes(kw))) {
    return true;
  }
  const strongSignals = [
    '親子',
    '共融式遊戲場',
    '兒童遊戲場',
    '遊樂園',
    '球池',
    '動物園',
    '水族館',
    '觀光工廠',
    '休閒農場',
    '科教館',
    '博物館',
    '美術館',
  ];
  return strongSignals.some((kw) => text.includes(kw));
}

function classifyCategory(name, description = '', hints = '') {
  const title = name;
  const combined = `${name} ${hints} ${description.slice(0, 120)}`;

  if (/球池|親子館|探索樂園|兒童館|遊戲愛樂園|騎士堡|夢想樂園|奇幻島/.test(combined)) {
    return '室內球池/親子館';
  }
  if (/遊樂園|主題樂園|育樂世界|六福村|麗寶|劍湖山|九族|小叮噹|遠雄海洋|兒童新樂園/.test(title)) {
    return '遊樂園';
  }
  if (/動物園|水族館|海生館|海洋世界|農場|牧場|生態園區|羊駝|梅花鹿|水豚/.test(combined)) {
    return '動物園/農場';
  }
  if (/博物館|美術館|科教館|科學館|天文館|工藝|史前|化石|觀光工廠|傳藝|故事館|文化館/.test(combined)) {
    return '博物館/科教館';
  }
  if (/共融|遊戲場|公園|溜滑梯|河濱|沙坑/.test(combined)) {
    return '共融公園';
  }
  return '博物館/科教館';
}

function normalizeNameForCompare(name) {
  return normalizeText(name)
    .toLowerCase()
    .replace(/臺/g, '台')
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[\s\-_・·．.、，,！!？?]/g, '');
}

function diceSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    if (ratio >= 0.65) return 0.9;
  }
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      bigramsA.set(bg, count - 1);
      intersection++;
    }
  }
  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a =
    sinLat * sinLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sanitizeImageUrl(url) {
  const cleaned = normalizeText(url);
  if (!cleaned) return '';
  if (cleaned.startsWith('https://')) return cleaned;
  if (cleaned.startsWith('http://')) {
    return cleaned.replace(/^http:\/\//, 'https://');
  }
  return '';
}

function makeStableId(source, name, city) {
  const hash = crypto
    .createHash('sha1')
    .update(`${city}:${normalizeNameForCompare(name)}`)
    .digest('hex')
    .slice(0, 10);
  return `gov-${source}-${hash}`;
}

/**
 * 零依賴純 Node.js ZIP 檔案讀取器（支援 Store=0 與 Deflate=8 壓縮格式），
 * 用於直接解析觀光署 V2.0 Attraction-json.zip 內的 AttractionList.json。
 */
function extractFileFromZipBuffer(zipBuffer, targetFilename) {
  // 尋找 End of Central Directory (EOCD) signature: 0x06054b50
  const maxCommentLength = Math.min(zipBuffer.length, 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= zipBuffer.length - maxCommentLength; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP archive: EOCD signature not found');
  }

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

    if (fileName === targetFilename || fileName.endsWith(`/${targetFilename}`)) {
      if (zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Invalid local file header for ${fileName}`);
      }
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return compressedData;
      }
      if (compressionMethod === 8) {
        return zlib.inflateRawSync(compressedData);
      }
      throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
    }

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  throw new Error(`File ${targetFilename} not found in ZIP archive`);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...DEFAULT_HEADERS,
        ...(options.headers || {}),
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 30000) {
  const response = await fetchWithTimeout(url, options, timeoutMs);
  const text = await response.text();
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

function formatV2PostalAddress(postal) {
  if (!postal) return { city: '', town: '', full: '' };
  if (typeof postal === 'string') {
    const city = normalizeCity(postal, postal);
    return { city, town: extractDistrict('', postal, city), full: normalizeText(postal) };
  }
  const city = normalizeCity(postal.City || postal.CityName, postal.StreetAddress || '');
  const town = extractDistrict(postal.Town || postal.TownName, postal.StreetAddress || '', city);
  const street = normalizeText(postal.StreetAddress || postal.Address || '');
  const full = street.includes(city.replace('臺', '台')) || street.includes(city)
    ? street
    : normalizeText(`${city}${town}${street}`);
  return { city, town, full };
}

function extractV2ImageUrl(images) {
  if (!Array.isArray(images)) return '';
  for (const img of images) {
    const url = sanitizeImageUrl(img?.URL || img?.Url || img?.url || img?.src);
    if (url) return url;
  }
  return '';
}

function formatV2TicketInfo(item) {
  const fee = normalizeText(item.FeeInfo);
  if (item.IsAccessibleForFree === true) {
    return fee ? `免費入園（${fee}）` : '免費入園';
  }
  if (fee) return fee.slice(0, 120);
  return '請依現場公告為主';
}

function buildV2Hints(item) {
  const parts = [];
  if (Array.isArray(item.Tags)) {
    parts.push(...item.Tags.map((t) => (typeof t === 'string' ? t : t?.Name || '')));
  }
  if (Array.isArray(item.Facilities)) {
    parts.push(...item.Facilities.map((f) => (typeof f === 'string' ? f : f?.Name || '')));
  }
  if (Array.isArray(item.AttractionClasses)) {
    parts.push(...item.AttractionClasses.map((c) => (typeof c === 'string' ? c : c?.Name || '')));
  }
  return normalizeText(parts.join(' '));
}

/**
 * 來源 1：交通部觀光署景點資料（政府資料開放平臺 dataset 7777）
 * 優先下載最新 V2.0 ZIP（AttractionList.json），失敗時自動降級至 V1.0 JSON。
 */
async function fetchTourism7777() {
  // 嘗試 V2.0 官方 ZIP
  try {
    console.log(`[sync-gov] Fetching Tourism 7777 V2.0 ZIP from ${TOURISM_7777_V2_ZIP_URL}...`);
    const res = await fetchWithTimeout(TOURISM_7777_V2_ZIP_URL, {}, 60000);
    const arrayBuf = await res.arrayBuffer();
    const jsonBuf = extractFileFromZipBuffer(Buffer.from(arrayBuf), 'AttractionList.json');
    const parsed = JSON.parse(jsonBuf.toString('utf8').replace(/^\uFEFF/, ''));
    const list = Array.isArray(parsed?.Attractions) ? parsed.Attractions : [];

    const spots = [];
    for (const item of list) {
      // 跳過明確標記已歇業/暫停營運（ServiceStatus === 2 或 "歇業"）
      if (item.ServiceStatus === 2 || String(item.ServiceStatus).includes('歇業')) {
        continue;
      }

      const name = normalizeText(item.AttractionName);
      const description = normalizeText(item.Description);
      const lat = Number(item.PositionLat);
      const lng = Number(item.PositionLon);
      const addr = formatV2PostalAddress(item.PostalAddress);
      const locatedCity = Array.isArray(item.LocatedCities) && item.LocatedCities[0]
        ? normalizeCity(
            typeof item.LocatedCities[0] === 'string'
              ? item.LocatedCities[0]
              : item.LocatedCities[0]?.Name,
            addr.full,
          )
        : '';
      const city = addr.city || locatedCity;
      const hints = buildV2Hints(item);

      if (!name || !city || !isValidTaiwanCoord(lat, lng)) continue;
      if (!isFamilyRelevant(name, description, hints)) continue;

      const facilitiesHint = Array.isArray(item.Facilities)
        ? item.Facilities.map((f) => (typeof f === 'string' ? f : f?.Name || '')).filter(Boolean).join('、')
        : '';
      const descWithFacilities =
        facilitiesHint && !description.includes(facilitiesHint.slice(0, 4))
          ? `${description.slice(0, 220)}（設施：${facilitiesHint.slice(0, 40)}）`
          : description.slice(0, 260);

      spots.push({
        id: makeStableId('t7777', name, city),
        name,
        city,
        district: addr.town,
        category: classifyCategory(name, description, hints),
        address: addr.full || `${city}${addr.town}`,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        openTime: normalizeText(item.ServiceTimeInfo) || '請依現場或官網公告為主',
        ticketInfo: formatV2TicketInfo(item),
        description: descWithFacilities || `${city}推薦親子探索景點。`,
        imageUrl: extractV2ImageUrl(item.Images),
        source: 'tourism-7777',
      });
    }

    console.log(
      `[sync-gov] Tourism 7777 V2.0 matched ${spots.length} family spots (out of ${list.length} total).`,
    );
    return spots;
  } catch (err) {
    console.warn(`[sync-gov] Tourism 7777 V2.0 ZIP failed: ${err.message}`);
  }

  // V1.0 備援
  for (const url of TOURISM_7777_V1_FALLBACK_URLS) {
    try {
      console.log(`[sync-gov] Trying Tourism 7777 V1.0 fallback ${url}...`);
      const data = await fetchJsonWithTimeout(url, {}, 30000);
      const infos = data?.XML_Head?.Infos?.Info;
      if (!Array.isArray(infos)) {
        throw new Error('Unexpected Tourism 7777 V1.0 JSON structure');
      }

      const spots = [];
      for (const item of infos) {
        const name = normalizeText(item.Name);
        const description = normalizeText(item.Toldescribe || item.Description);
        const address = normalizeText(item.Add);
        const lat = Number(item.Py);
        const lng = Number(item.Px);
        const city = normalizeCity(item.Region, address);

        if (!name || !city || !isValidTaiwanCoord(lat, lng)) continue;
        if (!isFamilyRelevant(name, description, `${item.Keyword || ''} ${item.Class1 || ''}`)) {
          continue;
        }

        spots.push({
          id: makeStableId('t7777', name, city),
          name,
          city,
          district: extractDistrict(item.Town, address, city),
          category: classifyCategory(name, description, item.Keyword || ''),
          address: address || `${city}${extractDistrict(item.Town, address, city)}`,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          openTime: normalizeText(item.Opentime) || '請依現場或官網公告為主',
          ticketInfo: normalizeText(item.Ticketinfo) || '請依現場公告為主',
          description: description.slice(0, 260) || `${city}推薦親子探索景點。`,
          imageUrl: sanitizeImageUrl(item.Picture1 || item.Picture2 || item.Picture3),
          source: 'tourism-7777',
        });
      }
      console.log(`[sync-gov] Tourism 7777 V1.0 matched ${spots.length} family spots.`);
      return spots;
    } catch (err) {
      console.warn(`[sync-gov] Tourism 7777 V1.0 failed (${url}): ${err.message}`);
    }
  }

  return [];
}

/**
 * 來源 2：臺北旅遊網 Open API
 */
async function fetchTaipeiOpenApi() {
  const spots = [];
  const maxPages = 15; // 每頁 30 筆，涵蓋主要臺北景點
  console.log('[sync-gov] Fetching Taipei Travel Open API...');

  try {
    for (let page = 1; page <= maxPages; page++) {
      const url = `${TAIPEI_OPEN_API_BASE}?page=${page}`;
      const json = await fetchJsonWithTimeout(
        url,
        {
          headers: {
            Accept: 'application/json',
            Referer: 'https://www.travel.taipei/open-api',
          },
        },
        20000,
      );
      const list = Array.isArray(json?.data) ? json.data : [];
      if (list.length === 0) break;

      for (const item of list) {
        const name = normalizeText(item.name);
        const description = normalizeText(item.introduction);
        const address = normalizeText(item.address);
        const lat = Number(item.nlat);
        const lng = Number(item.elong);
        const categoryText = Array.isArray(item.category)
          ? item.category.map((c) => c.name).join(' ')
          : '';
        const targetText = Array.isArray(item.target)
          ? item.target.map((t) => t.name).join(' ')
          : '';
        const serviceText = Array.isArray(item.service)
          ? item.service.map((s) => s.name).join('、')
          : '';

        if (!name || !isValidTaiwanCoord(lat, lng)) continue;
        if (!isFamilyRelevant(name, description, `${categoryText} ${targetText}`)) continue;

        const firstImage =
          Array.isArray(item.images) && item.images.length > 0 ? item.images[0].src : '';
        const desc =
          serviceText && !description.includes(serviceText.slice(0, 4))
            ? `${description.slice(0, 210)}（設施：${serviceText.slice(0, 45)}）`
            : description.slice(0, 260);

        spots.push({
          id: makeStableId('tpe', name, '臺北市'),
          name,
          city: '臺北市',
          district: extractDistrict(item.distric, address, '臺北市'),
          category: classifyCategory(name, description, `${categoryText} ${targetText}`),
          address: address || '臺北市',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          openTime: normalizeText(item.open_time) || '請依現場或官網公告為主',
          ticketInfo: normalizeText(item.ticket) || '請依現場公告為主',
          description: desc || '臺北推薦親子旅遊景點。',
          imageUrl: sanitizeImageUrl(firstImage),
          source: 'taipei-open-api',
        });
      }

      if (list.length < 30) break;
    }
    console.log(`[sync-gov] Taipei Open API matched ${spots.length} family spots.`);
  } catch (err) {
    console.warn(`[sync-gov] Taipei Open API partial/failed: ${err.message}`);
  }

  return spots;
}

/**
 * 來源 3：TDX 運輸資料流通服務平臺觀光 API V2（ScenicSpot）
 * 若環境變數未設定 TDX_CLIENT_ID / TDX_CLIENT_SECRET，優雅降級並略過。
 */
async function fetchTdxScenicSpots() {
  const clientId = process.env.TDX_CLIENT_ID?.trim();
  const clientSecret = process.env.TDX_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    console.log(
      '[sync-gov] TDX_CLIENT_ID / TDX_CLIENT_SECRET 未設定，已優雅降級略過 TDX API V2。',
    );
    return [];
  }

  try {
    console.log('[sync-gov] Authenticating with TDX OAuth2...');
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
    if (!tokenRes.ok) {
      throw new Error(`TDX token HTTP ${tokenRes.status}`);
    }
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson.access_token;
    if (!accessToken) {
      throw new Error('TDX response missing access_token');
    }

    console.log('[sync-gov] Fetching TDX ScenicSpot V2...');
    const list = await fetchJsonWithTimeout(
      TDX_SCENIC_SPOT_URL,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      30000,
    );

    if (!Array.isArray(list)) {
      throw new Error('Unexpected TDX ScenicSpot response');
    }

    const spots = [];
    for (const item of list) {
      const name = normalizeText(item.ScenicSpotName);
      const description = normalizeText(item.DescriptionDetail || item.Description);
      const address = normalizeText(item.Address);
      const lat = Number(item.Position?.PositionLat);
      const lng = Number(item.Position?.PositionLon);
      const city = normalizeCity(item.City, address);
      const hints = `${item.Class1 || ''} ${item.Class2 || ''} ${item.Keyword || ''}`;

      if (!name || !city || !isValidTaiwanCoord(lat, lng)) continue;
      if (!isFamilyRelevant(name, description, hints)) continue;

      spots.push({
        id: makeStableId('tdx', name, city),
        name,
        city,
        district: extractDistrict('', address, city),
        category: classifyCategory(name, description, hints),
        address: address || city,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        openTime: normalizeText(item.OpenTime) || '請依現場或官網公告為主',
        ticketInfo: normalizeText(item.TicketInfo) || '請依現場公告為主',
        description: description.slice(0, 260) || `${city}推薦親子景點。`,
        imageUrl: sanitizeImageUrl(item.Picture?.PictureUrl1),
        source: 'tdx-v2',
      });
    }

    console.log(`[sync-gov] TDX V2 matched ${spots.length} family spots.`);
    return spots;
  } catch (err) {
    console.warn(`[sync-gov] TDX V2 sync failed (gracefully ignored): ${err.message}`);
    return [];
  }
}

function completenessScore(spot) {
  let score = 0;
  if (spot.source === 'taipei-open-api') score += 3;
  if (spot.source === 'tdx-v2') score += 2;
  if (spot.imageUrl) score += 4;
  if (spot.address && spot.address.length > 6) score += 2;
  if (spot.openTime && !spot.openTime.includes('請依現場')) score += 2;
  if (spot.ticketInfo && !spot.ticketInfo.includes('請依現場')) score += 1;
  score += Math.min(3, Math.floor((spot.description?.length || 0) / 60));
  return score;
}

function mergeTwoGovSpots(existing, incoming) {
  const existingScore = completenessScore(existing);
  const incomingScore = completenessScore(incoming);
  const primary = incomingScore > existingScore ? incoming : existing;
  const secondary = primary === incoming ? existing : incoming;

  return {
    ...primary,
    district: primary.district || secondary.district,
    address:
      primary.address.length >= secondary.address.length ? primary.address : secondary.address,
    openTime: !primary.openTime.includes('請依現場') ? primary.openTime : secondary.openTime,
    ticketInfo: !primary.ticketInfo.includes('請依現場')
      ? primary.ticketInfo
      : secondary.ticketInfo,
    description:
      primary.description.length >= secondary.description.length
        ? primary.description
        : secondary.description,
    imageUrl: primary.imageUrl || secondary.imageUrl,
    lat:
      primary.source === 'tdx-v2'
        ? primary.lat
        : secondary.source === 'tdx-v2'
          ? secondary.lat
          : primary.lat,
    lng:
      primary.source === 'tdx-v2'
        ? primary.lng
        : secondary.source === 'tdx-v2'
          ? secondary.lng
          : primary.lng,
  };
}

/**
 * 依名稱相似度或經緯度 100 公尺內距離去重
 */
function deduplicateSpots(allSpots) {
  const deduped = [];
  const normalizedCache = [];

  for (const spot of allSpots) {
    const normName = normalizeNameForCompare(spot.name);
    let matchIndex = -1;

    for (let i = 0; i < deduped.length; i++) {
      const target = deduped[i];
      if (target.city !== spot.city) continue;

      const dist = haversineMeters(spot.lat, spot.lng, target.lat, target.lng);
      const sim = diceSimilarity(normName, normalizedCache[i]);

      if (
        (dist <= 100 && (sim >= 0.45 || target.category === spot.category)) ||
        (sim >= 0.85 && dist <= 2000)
      ) {
        matchIndex = i;
        break;
      }
    }

    if (matchIndex >= 0) {
      deduped[matchIndex] = mergeTwoGovSpots(deduped[matchIndex], spot);
      normalizedCache[matchIndex] = normalizeNameForCompare(deduped[matchIndex].name);
    } else {
      deduped.push(spot);
      normalizedCache.push(normName);
    }
  }

  return deduped.sort((a, b) =>
    a.city === b.city
      ? a.name.localeCompare(b.name, 'zh-Hant')
      : a.city.localeCompare(b.city, 'zh-Hant'),
  );
}

async function main() {
  const [tourismSpots, taipeiSpots, tdxSpots] = await Promise.all([
    fetchTourism7777(),
    fetchTaipeiOpenApi(),
    fetchTdxScenicSpots(),
  ]);

  const combined = [...tourismSpots, ...taipeiSpots, ...tdxSpots];

  if (combined.length === 0) {
    console.warn(
      '[sync-gov] No records fetched from any Open API (network unavailable or endpoints busy). Preserving existing data/spots-gov.json.',
    );
    process.exit(0);
  }

  const deduped = deduplicateSpots(combined);
  const payload = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    sources: {
      tourism7777: tourismSpots.length,
      taipeiOpenApi: taipeiSpots.length,
      tdxV2: tdxSpots.length,
    },
    totalCount: deduped.length,
    spots: deduped,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `[sync-gov] Wrote ${deduped.length} deduplicated family spots to ${OUTPUT_PATH}`,
  );
}

main().catch((err) => {
  console.error('[sync-gov] Unexpected fatal error:', err);
  process.exit(1);
});

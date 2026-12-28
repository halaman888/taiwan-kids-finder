/**
 * scripts/merge-catalog.mjs
 *
 * Build-Time 雙層靜態資料合併引擎：
 *   1. 讀取 data/spots-curated.json（高口碑背書層）與 data/spots-gov.json（政府 Open Data 基礎層）
 *   2. 依名稱正規化與 100 公尺距離自動匹配融合，讓精選評分、媒體背書、親子標籤覆蓋並增強政府景點
 *   3. 為政府景點自動推論基礎標籤（例如免費入園、博物館雨天備案）
 *   4. 計算綜合推薦權重分數（背書 + 貝葉斯加權 Google 星等 + 精選優先）
 *   5. 產出版本雜湊（SHA-256）供 Vite dev/build 使用
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CURATED_PATH = path.join(ROOT_DIR, 'data/spots-curated.json');
const GOV_PATH = path.join(ROOT_DIR, 'data/spots-gov.json');
const PUBLIC_OUT_PATH = path.join(ROOT_DIR, 'dist/data/spots.json');
const EVENTS_CURATED_PATH = path.join(ROOT_DIR, 'data/events-curated.json');
const EVENTS_GOV_PATH = path.join(ROOT_DIR, 'data/events-gov.json');
const EVENTS_OUT_PATH = path.join(ROOT_DIR, 'dist/data/events.json');

function normalizeName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/臺/g, '台')
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[\s\-_・·．.、，,！!？?]/g, '');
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

function inferGovTags(spot) {
  const tags = new Set();
  const ticket = `${spot.ticketInfo || ''} ${spot.description || ''}`;
  const text = `${spot.name} ${spot.description || ''}`;

  if (/免費|免門票|自由參觀|免費入園/.test(ticket)) {
    tags.add('免費入園');
  }
  if (spot.category === '室內球池/親子館' || /室內|冷氣|美術館|博物館|科教館|科學館|水族館/.test(text)) {
    tags.add('室內冷氣');
    tags.add('雨天備案');
  }
  if (/停車/.test(text)) {
    tags.add('附停車場');
  }
  if (/哺乳室/.test(text)) {
    tags.add('有哺乳室');
  }
  if (/無障礙|推車|平緩/.test(text)) {
    tags.add('推車友善');
  }
  if (/共融|沙坑|幼童|幼兒|親子館|球池/.test(text)) {
    tags.add('適合0-3歲');
    tags.add('適合4-8歲');
  } else {
    tags.add('適合4-8歲');
    tags.add('適合9歲以上');
  }
  return Array.from(tags);
}

/**
 * 計算綜合推薦權重：
 * - 精選資料基礎加權
 * - 媒體報導背書加權（每篇背書有感加分，封頂避免單一異常）
 * - Google 星等與評論數採貝葉斯加權（避免極少評論高分失真）
 */
function computeRecommendationScore(spot) {
  let score = 0;
  if (spot.isCurated) score += 45;

  const endorsementCount = Array.isArray(spot.endorsements) ? spot.endorsements.length : 0;
  if (endorsementCount > 0) {
    score += 30 + Math.min(2, endorsementCount - 1) * 8;
  }

  if (typeof spot.rating === 'number' && spot.rating > 0) {
    const reviews = Math.max(0, Number(spot.reviewCount || 0));
    // Bayesian average with prior mean 4.1, confidence weight 150
    const weightedRating = (spot.rating * reviews + 4.1 * 150) / (reviews + 150);
    score += weightedRating * 10;
    score += Math.min(12, Math.log10(reviews + 1) * 2.5);
  }

  if (spot.imageUrl) score += 2;
  return Number(score.toFixed(2));
}

function safeReadJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

export function buildMergedCatalog({ writeToDisk = false, quiet = false } = {}) {
  const curatedRaw = safeReadJson(CURATED_PATH, { updatedAt: '', spots: [] });
  const govRaw = safeReadJson(GOV_PATH, { updatedAt: '', spots: [] });

  const curatedList = Array.isArray(curatedRaw.spots) ? curatedRaw.spots : [];
  const govList = Array.isArray(govRaw.spots) ? govRaw.spots : [];

  const matchedGovIndices = new Set();
  const merged = [];

  // 1. 以精選背書層為主，向政府基礎層尋找對應紀錄補齊缺漏欄位（如官方高畫質照片）
  for (const curated of curatedList) {
    const normCurated = normalizeName(curated.name);
    let matchedGov = null;

    for (let i = 0; i < govList.length; i++) {
      if (matchedGovIndices.has(i)) continue;
      const gov = govList[i];
      if (gov.city !== curated.city) continue;

      const dist = haversineMeters(curated.lat, curated.lng, gov.lat, gov.lng);
      const sim = diceSimilarity(normCurated, normalizeName(gov.name));
      if ((dist <= 100 && sim >= 0.4) || (sim >= 0.85 && dist <= 1500)) {
        matchedGov = gov;
        matchedGovIndices.add(i);
        break;
      }
    }

    const spot = {
      id: curated.id,
      name: curated.name,
      city: curated.city,
      district: curated.district || matchedGov?.district || '',
      category: curated.category,
      address: curated.address || matchedGov?.address || curated.city,
      lat: Number(curated.lat),
      lng: Number(curated.lng),
      openTime: curated.openTime || matchedGov?.openTime || '請依現場或官網公告為主',
      ticketInfo: curated.ticketInfo || matchedGov?.ticketInfo || '請依現場公告為主',
      description: curated.description || matchedGov?.description || '',
      imageUrl: curated.imageUrl || matchedGov?.imageUrl || '',
      source: matchedGov ? `curated+${matchedGov.source}` : 'curated',
      isCurated: true,
      rating: typeof curated.rating === 'number' ? curated.rating : null,
      reviewCount: typeof curated.reviewCount === 'number' ? curated.reviewCount : null,
      ratingUpdatedAt: curated.ratingUpdatedAt || curatedRaw.updatedAt?.slice(0, 7) || '',
      endorsements: Array.isArray(curated.endorsements) ? curated.endorsements : [],
      tags: Array.isArray(curated.tags) ? curated.tags : [],
    };

    spot.recommendationScore = computeRecommendationScore(spot);
    merged.push(spot);
  }

  // 2. 併入尚未重複的政府 Open Data 基礎景點
  for (let i = 0; i < govList.length; i++) {
    if (matchedGovIndices.has(i)) continue;
    const gov = govList[i];

    const spot = {
      id: gov.id,
      name: gov.name,
      city: gov.city,
      district: gov.district || '',
      category: gov.category || '博物館/科教館',
      address: gov.address || gov.city,
      lat: Number(gov.lat),
      lng: Number(gov.lng),
      openTime: gov.openTime || '請依現場或官網公告為主',
      ticketInfo: gov.ticketInfo || '請依現場公告為主',
      description: gov.description || '',
      imageUrl: gov.imageUrl || '',
      source: gov.source || 'gov-open-data',
      isCurated: false,
      rating: null,
      reviewCount: null,
      ratingUpdatedAt: '',
      endorsements: [],
      tags: inferGovTags(gov),
    };

    spot.recommendationScore = computeRecommendationScore(spot);
    merged.push(spot);
  }

  // 3. 預設排序：綜合推薦分數高者優先（有背書 & 高星等優先）
  merged.sort((a, b) => {
    if (b.recommendationScore !== a.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    return a.name.localeCompare(b.name, 'zh-Hant');
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    curatedUpdatedAt: curatedRaw.updatedAt || '',
    govUpdatedAt: govRaw.updatedAt || '',
    stats: {
      total: merged.length,
      curatedCount: curatedList.length,
      govOnlyCount: merged.length - curatedList.length,
      endorsedCount: merged.filter((s) => s.endorsements.length > 0).length,
      highRatedCount: merged.filter((s) => (s.rating ?? 0) >= 4.0).length,
    },
    spots: merged,
  };

  const json = JSON.stringify(payload);
  const version = crypto.createHash('sha256').update(json).digest('hex').slice(0, 10);

  if (writeToDisk) {
    fs.mkdirSync(path.dirname(PUBLIC_OUT_PATH), { recursive: true });
    fs.writeFileSync(PUBLIC_OUT_PATH, json, 'utf8');
  }

  if (!quiet) {
    console.log(
      `[merge-catalog] Merged ${payload.stats.total} spots (${payload.stats.curatedCount} curated + ${payload.stats.govOnlyCount} gov-only), version=${version}`,
    );
  }

  return { payload, version };
}

export function buildMergedEventsCatalog({ writeToDisk = false, quiet = false } = {}) {
  const curatedRaw = safeReadJson(EVENTS_CURATED_PATH, { updatedAt: '', events: [] });
  const govRaw = safeReadJson(EVENTS_GOV_PATH, { updatedAt: '', events: [] });

  const curatedList = Array.isArray(curatedRaw.events) ? curatedRaw.events : [];
  const govList = Array.isArray(govRaw.events) ? govRaw.events : [];

  const seen = new Set();
  const merged = [];

  for (const evt of curatedList) {
    if (!evt?.title || !evt?.startDate) continue;
    const key = `${evt.city}:${normalizeName(evt.title)}:${evt.startDate}`;
    seen.add(key);
    merged.push({
      ...evt,
      isCurated: true,
    });
  }

  for (const evt of govList) {
    if (!evt?.title || !evt?.startDate) continue;
    const key = `${evt.city}:${normalizeName(evt.title)}:${evt.startDate}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      ...evt,
      isCurated: false,
    });
  }

  const catOrder = { 親子活動: 0, 節慶市集: 1, 展覽: 2 };
  merged.sort((a, b) => {
    if (a.isCurated !== b.isCurated) return a.isCurated ? -1 : 1;
    const ca = catOrder[a.category] ?? 9;
    const cb = catOrder[b.category] ?? 9;
    if (ca !== cb) return ca - cb;
    return String(a.startDate).localeCompare(String(b.startDate));
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    curatedUpdatedAt: curatedRaw.updatedAt || '',
    govUpdatedAt: govRaw.updatedAt || '',
    totalCount: merged.length,
    events: merged,
  };

  const json = JSON.stringify(payload);
  const version = crypto.createHash('sha256').update(json).digest('hex').slice(0, 10);

  if (writeToDisk) {
    fs.mkdirSync(path.dirname(EVENTS_OUT_PATH), { recursive: true });
    fs.writeFileSync(EVENTS_OUT_PATH, json, 'utf8');
  }

  if (!quiet) {
    console.log(
      `[merge-catalog] Merged ${payload.totalCount} events (${curatedList.length} curated + ${merged.length - curatedList.length} gov), version=${version}`,
    );
  }

  return { payload, version };
}

// 直接執行 CLI 時跑一次驗證與輸出
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildMergedCatalog({ writeToDisk: true, quiet: false });
  buildMergedEventsCatalog({ writeToDisk: true, quiet: false });
}

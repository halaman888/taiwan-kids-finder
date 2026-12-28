/**
 * scripts/merge-catalog.mjs
 *
 * Build-Time 雙層靜態資料合併與「景點 × 活動」雙向掛鉤引擎：
 *   1. 合併 data/spots-curated.json 與 data/spots-gov.json -> dist/data/spots.json
 *   2. 合併 data/events-curated.json 與 data/events-gov.json -> dist/data/events.json
 *   3. 執行高精度雙向掛鉤：
 *      - 同場館精準匹配（venue）：景點獲得 upcomingEvents 清單、活動獲得 linkedSpotId (relation='venue')
 *      - 500m 內周邊順遊匹配（nearby）：活動獲得鄰近親子景點推薦 (relation='nearby')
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

// 常見台灣大型親子場館簡稱對照，提升活動與場館直連準確率
const WELL_KNOWN_ALIASES = [
  ['國立自然科學博物館', ['科博館', '台中科博館']],
  ['國立臺灣科學教育館', ['科教館', '士林科教館']],
  ['國立科學工藝博物館', ['科工館', '高雄科工館']],
  ['國立海洋生物博物館', ['海生館', '屏東海生館']],
  ['國立海洋科技博物館', ['海科館', '基隆海科館']],
  ['國立傳統藝術中心', ['宜蘭傳藝', '傳藝園區', '傳藝中心']],
  ['國立故宮博物院南部院區', ['故宮南院']],
  ['臺北市立兒童新樂園', ['兒童新樂園']],
  ['臺北市立動物園', ['木柵動物園']],
  ['臺北市立天文科學教育館', ['台北天文館', '臺北天文館']],
  ['臺北市立美術館', ['北美館']],
  ['國立臺灣史前文化博物館', ['史前館']],
  ['新北市立十三行博物館', ['十三行博物館']],
  ['新北市立黃金博物館', ['黃金博物館']],
  ['屏菸1936文化基地', ['屏菸']],
];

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
  if (
    spot.category === '室內球池/親子館' ||
    /室內|冷氣|美術館|博物館|科教館|科學館|水族館/.test(text)
  ) {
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

function computeRecommendationScore(spot) {
  let score = 0;
  if (spot.isCurated) score += 45;

  const endorsementCount = Array.isArray(spot.endorsements) ? spot.endorsements.length : 0;
  if (endorsementCount > 0) {
    score += 30 + Math.min(2, endorsementCount - 1) * 8;
  }

  if (typeof spot.rating === 'number' && spot.rating > 0) {
    const reviews = Math.max(0, Number(spot.reviewCount || 0));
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

function buildSpotAliases(spot) {
  const aliases = new Set();
  const base = normalizeName(spot.name);
  if (base.length >= 4) aliases.add(base);

  // 括弧內別名（例：國立自然科學博物館（台中科博館） -> 台中科博館）
  const parenMatch = spot.name.match(/[（(]([^)）]{3,14})[)）]/);
  if (parenMatch) {
    const inner = normalizeName(parenMatch[1]);
    if (inner.length >= 3) aliases.add(inner);
  }

  // 空格切分後半段若夠具辨識度（例：國立傳統藝術中心 宜蘭傳藝園區）
  const spaceParts = spot.name.split(/\s+/);
  for (const part of spaceParts) {
    const normPart = normalizeName(part);
    if (normPart.length >= 4) aliases.add(normPart);
  }

  // 著名場館簡稱
  for (const [fullKey, shorts] of WELL_KNOWN_ALIASES) {
    if (spot.name.includes(fullKey) || base.includes(normalizeName(fullKey))) {
      for (const s of shorts) {
        aliases.add(normalizeName(s));
      }
    }
  }

  return Array.from(aliases);
}

/**
 * 將活動與景點做雙向掛鉤：
 *  - relation = 'venue'：同場館精準匹配（景點卡片會顯示「近期有活動」與活動清單）
 *  - relation = 'nearby'：500m 內最近親子景點順遊推薦（僅標示在活動卡片上）
 */
function linkSpotsAndEvents(spots, events) {
  const spotsByCity = new Map();
  for (const spot of spots) {
    const entry = {
      spot,
      aliases: buildSpotAliases(spot),
    };
    const list = spotsByCity.get(spot.city) || [];
    list.push(entry);
    spotsByCity.set(spot.city, list);
  }

  const eventsBySpotId = new Map();
  let venueLinkedCount = 0;
  let nearbyLinkedCount = 0;

  for (const evt of events) {
    const citySpots = spotsByCity.get(evt.city);
    if (!citySpots || citySpots.length === 0) continue;

    const normVenue = normalizeName(evt.venue);
    const normTitle = normalizeName(evt.title);
    const normOrg = normalizeName(evt.organizer);
    const hasCoords = Number.isFinite(evt.lat) && Number.isFinite(evt.lng);

    let venueMatch = null;
    let nearestCandidate = null;

    for (const { spot, aliases } of citySpots) {
      const dist = hasCoords ? haversineMeters(evt.lat, evt.lng, spot.lat, spot.lng) : Infinity;

      // 1. 精準場館名稱／簡稱比對（排除太泛用的 2-3 字詞如「公園」）
      const isNameHit = aliases.some((alias) => {
        if (alias.length < 3) return false;
        if (normVenue && (normVenue.includes(alias) || (alias.includes(normVenue) && normVenue.length >= 4))) {
          return true;
        }
        if (normTitle.includes(alias) && alias.length >= 3) {
          return true;
        }
        if (normOrg && normOrg.includes(alias) && alias.length >= 4) {
          return true;
        }
        return false;
      });

      // 2. 極近距離（<= 80m）且名稱或地址高度重疊
      const isUltraCloseSamePlace =
        dist <= 80 && (diceSimilarity(normVenue, normalizeName(spot.name)) >= 0.4);

      if (isNameHit || isUltraCloseSamePlace) {
        // 若同時有多個命中，優先選精選景點或距離更近者
        if (
          !venueMatch ||
          (spot.isCurated && !venueMatch.spot.isCurated) ||
          dist < venueMatch.dist
        ) {
          venueMatch = { spot, dist };
        }
      } else if (dist <= 500) {
        if (
          !nearestCandidate ||
          (spot.isCurated && !nearestCandidate.spot.isCurated && dist <= 350) ||
          dist < nearestCandidate.dist
        ) {
          nearestCandidate = { spot, dist };
        }
      }
    }

    if (venueMatch) {
      evt.linkedSpotId = venueMatch.spot.id;
      evt.linkedSpotName = venueMatch.spot.name;
      evt.linkedSpotRelation = 'venue';
      if (Number.isFinite(venueMatch.dist)) {
        evt.linkedSpotDistanceM = Math.round(venueMatch.dist);
      }

      const list = eventsBySpotId.get(venueMatch.spot.id) || [];
      list.push({
        id: evt.id,
        title: evt.title,
        category: evt.category,
        startDate: evt.startDate,
        endDate: evt.endDate,
        isFree: Boolean(evt.isFree),
        priceInfo: evt.priceInfo,
        timeText: evt.timeText,
        eventUrl: evt.eventUrl || '',
      });
      eventsBySpotId.set(venueMatch.spot.id, list);
      venueLinkedCount++;
    } else if (nearestCandidate) {
      evt.linkedSpotId = nearestCandidate.spot.id;
      evt.linkedSpotName = nearestCandidate.spot.name;
      evt.linkedSpotRelation = 'nearby';
      evt.linkedSpotDistanceM = Math.round(nearestCandidate.dist);
      nearbyLinkedCount++;
    }
  }

  // 把精準場館活動掛回各景點（依開始日期排序，最多保留 8 檔精簡摘要）
  for (const spot of spots) {
    const linked = eventsBySpotId.get(spot.id);
    if (linked && linked.length > 0) {
      linked.sort((a, b) => a.startDate.localeCompare(b.startDate));
      spot.upcomingEvents = linked.slice(0, 8);
    }
  }

  return {
    venueLinkedCount,
    nearbyLinkedCount,
    spotsWithEventsCount: eventsBySpotId.size,
  };
}

export function buildAllCatalogs({ writeToDisk = false, quiet = false } = {}) {
  const curatedRaw = safeReadJson(CURATED_PATH, { updatedAt: '', spots: [] });
  const govRaw = safeReadJson(GOV_PATH, { updatedAt: '', spots: [] });

  const curatedList = Array.isArray(curatedRaw.spots) ? curatedRaw.spots : [];
  const govList = Array.isArray(govRaw.spots) ? govRaw.spots : [];

  const matchedGovIndices = new Set();
  const mergedSpots = [];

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
    mergedSpots.push(spot);
  }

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
    mergedSpots.push(spot);
  }

  mergedSpots.sort((a, b) => {
    if (b.recommendationScore !== a.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    return a.name.localeCompare(b.name, 'zh-Hant');
  });

  // Merge events
  const eventsCuratedRaw = safeReadJson(EVENTS_CURATED_PATH, { updatedAt: '', events: [] });
  const eventsGovRaw = safeReadJson(EVENTS_GOV_PATH, { updatedAt: '', events: [] });
  const eventsCuratedList = Array.isArray(eventsCuratedRaw.events) ? eventsCuratedRaw.events : [];
  const eventsGovList = Array.isArray(eventsGovRaw.events) ? eventsGovRaw.events : [];

  const seenEvents = new Set();
  const mergedEvents = [];

  for (const evt of eventsCuratedList) {
    if (!evt?.title || !evt?.startDate) continue;
    const key = `${evt.city}:${normalizeName(evt.title)}:${evt.startDate}`;
    seenEvents.add(key);
    mergedEvents.push({ ...evt, isCurated: true });
  }
  for (const evt of eventsGovList) {
    if (!evt?.title || !evt?.startDate) continue;
    const key = `${evt.city}:${normalizeName(evt.title)}:${evt.startDate}`;
    if (seenEvents.has(key)) continue;
    seenEvents.add(key);
    mergedEvents.push({ ...evt, isCurated: false });
  }

  const catOrder = { 親子活動: 0, 節慶市集: 1, 展覽: 2 };
  mergedEvents.sort((a, b) => {
    if (a.isCurated !== b.isCurated) return a.isCurated ? -1 : 1;
    const ca = catOrder[a.category] ?? 9;
    const cb = catOrder[b.category] ?? 9;
    if (ca !== cb) return ca - cb;
    return String(a.startDate).localeCompare(String(b.startDate));
  });

  // Perform bidirectional spot <-> event linking
  const linkStats = linkSpotsAndEvents(mergedSpots, mergedEvents);

  const spotsPayload = {
    generatedAt: new Date().toISOString(),
    curatedUpdatedAt: curatedRaw.updatedAt || '',
    govUpdatedAt: govRaw.updatedAt || '',
    stats: {
      total: mergedSpots.length,
      curatedCount: curatedList.length,
      govOnlyCount: mergedSpots.length - curatedList.length,
      endorsedCount: mergedSpots.filter((s) => s.endorsements.length > 0).length,
      highRatedCount: mergedSpots.filter((s) => (s.rating ?? 0) >= 4.0).length,
      withEventsCount: linkStats.spotsWithEventsCount,
    },
    spots: mergedSpots,
  };

  const eventsPayload = {
    generatedAt: new Date().toISOString(),
    curatedUpdatedAt: eventsCuratedRaw.updatedAt || '',
    govUpdatedAt: eventsGovRaw.updatedAt || '',
    totalCount: mergedEvents.length,
    linkedStats: linkStats,
    events: mergedEvents,
  };

  const spotsJson = JSON.stringify(spotsPayload);
  const spotsVersion = crypto.createHash('sha256').update(spotsJson).digest('hex').slice(0, 10);

  const eventsJson = JSON.stringify(eventsPayload);
  const eventsVersion = crypto.createHash('sha256').update(eventsJson).digest('hex').slice(0, 10);

  if (writeToDisk) {
    fs.mkdirSync(path.dirname(PUBLIC_OUT_PATH), { recursive: true });
    fs.writeFileSync(PUBLIC_OUT_PATH, spotsJson, 'utf8');
    fs.writeFileSync(EVENTS_OUT_PATH, eventsJson, 'utf8');
  }

  if (!quiet) {
    console.log(
      `[merge-catalog] Merged ${spotsPayload.stats.total} spots (${spotsPayload.stats.curatedCount} curated + ${spotsPayload.stats.govOnlyCount} gov-only), version=${spotsVersion}`,
    );
    console.log(
      `[merge-catalog] Merged ${eventsPayload.totalCount} events (${linkStats.venueLinkedCount} venue-linked across ${linkStats.spotsWithEventsCount} spots, ${linkStats.nearbyLinkedCount} nearby-linked), version=${eventsVersion}`,
    );
  }

  return {
    spots: { payload: spotsPayload, version: spotsVersion, json: spotsJson },
    events: { payload: eventsPayload, version: eventsVersion, json: eventsJson },
  };
}

export function buildMergedCatalog(options = {}) {
  return buildAllCatalogs(options).spots;
}

export function buildMergedEventsCatalog(options = {}) {
  return buildAllCatalogs(options).events;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildAllCatalogs({ writeToDisk: true, quiet: false });
}

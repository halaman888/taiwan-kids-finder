/**
 * functions/placesEnrich.js
 *
 * 按需（On-Demand）查詢單一親子景點的即時 Google 地圖評分、評論數、營業狀態與最新 5 則評論。
 * - 平時瀏覽零 API 消耗，僅於使用者點擊「一鍵更新 Google 評分與評論」時呼叫。
 * - 內建 Cloudflare Edge Cache（6 小時）避免重複查詢相同景點，大幅節省 Google Places 額度。
 * - 未設定 GOOGLE_MAPS_API_KEY 或達到每日上限時優雅降級，回傳友善中文提示。
 */

const PLACE_ID_RE = /^[A-Za-z0-9_-]{1,256}$/;
const EDGE_CACHE_SECONDS = 6 * 60 * 60; // 6 hours shared edge cache

const DETAILS_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'businessStatus',
  'rating',
  'userRatingCount',
  'googleMapsUri',
  'websiteUri',
  'nationalPhoneNumber',
  'currentOpeningHours.openNow',
  'regularOpeningHours.weekdayDescriptions',
  'editorialSummary',
  'reviews',
].join(',');

const SEARCH_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.businessStatus',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.currentOpeningHours.openNow',
  'places.regularOpeningHours.weekdayDescriptions',
  'places.editorialSummary',
  'places.reviews',
].join(',');

function jsonResponse(payload, status = 200, cacheSeconds = 0) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  };
  if (cacheSeconds > 0 && status === 200) {
    headers['Cache-Control'] = `public, max-age=${cacheSeconds}`;
  } else {
    headers['Cache-Control'] = 'no-store';
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function mapPlacePayload(p) {
  if (!p || !p.id) return null;
  const reviews = Array.isArray(p.reviews)
    ? p.reviews.slice(0, 5).map((r) => ({
        authorName: r.authorAttribution?.displayName || 'Google 用戶',
        authorUri: r.authorAttribution?.uri || undefined,
        rating: typeof r.rating === 'number' ? r.rating : 0,
        relativePublishTimeDescription: r.relativePublishTimeDescription || '',
        text: r.text?.text || r.originalText?.text || '',
        publishTime: r.publishTime || undefined,
      }))
    : [];

  return {
    placeId: p.id,
    displayName: p.displayName?.text || '',
    formattedAddress: p.formattedAddress || '',
    rating: typeof p.rating === 'number' ? p.rating : null,
    userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
    googleMapsUri: p.googleMapsUri || undefined,
    websiteUri: p.websiteUri || undefined,
    nationalPhoneNumber: p.nationalPhoneNumber || undefined,
    businessStatus: p.businessStatus || undefined,
    openNow:
      typeof p.currentOpeningHours?.openNow === 'boolean'
        ? p.currentOpeningHours.openNow
        : undefined,
    weekdayDescriptions: Array.isArray(p.regularOpeningHours?.weekdayDescriptions)
      ? p.regularOpeningHours.weekdayDescriptions
      : undefined,
    editorialSummary: p.editorialSummary?.text || undefined,
    reviews,
    fetchedAt: new Date().toISOString(),
  };
}

async function callPlacesApi({ apiKey, url, fieldMask, body }) {
  if (!apiKey) {
    return {
      status: 503,
      error:
        '尚未在 Cloudflare Workers 設定 GOOGLE_MAPS_API_KEY 密鑰，目前無法即時抓取評論。您仍可直接點擊「Google 地圖評價與導航」查看最新星等！',
    };
  }

  try {
    const resp = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const rawMsg = data?.error?.message || '';
      if (resp.status === 429 || /quota exceeded|rate limit/i.test(rawMsg)) {
        return {
          status: 429,
          error:
            '今天的免費 Google 即時星等查詢次數已達上限～明天就會自動恢復，現在也可以先點進 Google 地圖直接看最新星星和評論喔！',
        };
      }
      return {
        status: resp.status,
        error: rawMsg || `Google Places API 錯誤 (HTTP ${resp.status})`,
      };
    }
    return { status: 200, data };
  } catch {
    return { status: 502, error: '無法連線至 Google Places API，請稍後再試。' };
  }
}

export async function handlePlacesEnrich(request, env, ctx) {
  let reqBody;
  try {
    reqBody = await request.json();
  } catch {
    return jsonResponse({ error: '無效的 JSON 請求內容。' }, 400);
  }

  const name = typeof reqBody?.name === 'string' ? reqBody.name.trim() : '';
  const city = typeof reqBody?.city === 'string' ? reqBody.city.trim() : '';
  const district = typeof reqBody?.district === 'string' ? reqBody.district.trim() : '';
  const placeId =
    typeof reqBody?.placeId === 'string'
      ? reqBody.placeId.replace(/^places\//, '').trim()
      : '';
  const forceRefresh = reqBody?.forceRefresh === true;

  if (!placeId && (!name || name.length > 120 || city.length > 30 || district.length > 30)) {
    return jsonResponse({ error: '缺少有效的景點名稱或 Place ID。' }, 400);
  }

  const apiKey = env?.GOOGLE_MAPS_API_KEY || (typeof process !== 'undefined' ? process.env?.GOOGLE_MAPS_API_KEY : '');

  // Cloudflare Edge Cache lookup (6h TTL) to conserve Google Places API quota across visitors
  const edgeCache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKeyUrl = new URL(request.url);
  cacheKeyUrl.pathname = '/__cache/places-enrich';
  cacheKeyUrl.search = new URLSearchParams({
    k: placeId || `${name}|${city}|${district}`.toLowerCase(),
  }).toString();
  const cacheRequest = new Request(cacheKeyUrl.toString(), { method: 'GET' });

  if (edgeCache && !forceRefresh) {
    try {
      const hit = await edgeCache.match(cacheRequest);
      if (hit) {
        const cachedData = await hit.json();
        return jsonResponse({ ...cachedData, cached: true }, 200);
      }
    } catch {
      // Ignore edge cache read failures
    }
  }

  let mapped = null;

  if (placeId && PLACE_ID_RE.test(placeId)) {
    const u = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
    u.searchParams.set('languageCode', 'zh-TW');
    u.searchParams.set('regionCode', 'TW');

    const result = await callPlacesApi({
      apiKey,
      url: u.toString(),
      fieldMask: DETAILS_FIELD_MASK,
    });
    if (result.error) return jsonResponse({ error: result.error }, result.status);
    mapped = mapPlacePayload(result.data);
  } else {
    const query = `${name} ${city}${district} 台灣`.trim();
    const result = await callPlacesApi({
      apiKey,
      url: 'https://places.googleapis.com/v1/places:searchText',
      fieldMask: SEARCH_FIELD_MASK,
      body: {
        textQuery: query,
        languageCode: 'zh-TW',
        regionCode: 'TW',
        pageSize: 1,
      },
    });
    if (result.error) return jsonResponse({ error: result.error }, result.status);
    const first = result.data?.places?.[0];
    if (!first) {
      return jsonResponse({ error: `在 Google 地圖上找不到「${name}」的即時資訊。` }, 404);
    }
    mapped = mapPlacePayload(first);
  }

  if (!mapped) {
    return jsonResponse({ error: '無法解析 Google 地圖回傳的景點資料。' }, 502);
  }

  const payload = { place: mapped, cached: false };
  const response = jsonResponse(payload, 200);

  if (edgeCache) {
    const toStore = jsonResponse(payload, 200, EDGE_CACHE_SECONDS);
    const putPromise = edgeCache.put(cacheRequest, toStore).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return response;
}

/**
 * Cloudflare Worker entry for 童遊台灣 (Taiwan Kids Finder)
 * - Serves `/api/mood-context` using 100% free live sources (MET Norway weather, TWSE stock index, Google News Taiwan RSS, UTC+8 date)
 * - Serves static build output via env.ASSETS with Cache-Control and security headers
 * - Strictly zero paid external API calls
 */

import { buildMoodContext } from './functions/moodContext.js';
import { handlePlacesEnrich } from './functions/placesEnrich.js';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    // Free live mood context endpoint for 來趣轉盤
    if (pathname === '/api/mood-context' && request.method === 'GET') {
      const city = searchParams.get('city') || '臺北市';
      const payload = await buildMoodContext(city);
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=180, s-maxage=300, stale-while-revalidate=600',
          ...SECURITY_HEADERS,
        },
      });
    }

    // On-demand single-spot Google Places rating & reviews refresh (user-triggered only)
    if (pathname === '/api/places/enrich' && request.method === 'POST') {
      return handlePlacesEnrich(request, env, ctx);
    }

    if (pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...SECURITY_HEADERS,
        },
      });
    }

    if (!env.ASSETS) {
      return new Response('Static assets binding missing.', { status: 500 });
    }

    // Serve merged static catalog JSON with edge & browser caching
    if (pathname.startsWith('/data/') && pathname.endsWith('.json')) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (!assetResponse.ok) {
        return assetResponse;
      }

      const headers = new Headers(assetResponse.headers);
      headers.set('Content-Type', 'application/json; charset=utf-8');

      if (searchParams.has('v')) {
        headers.set(
          'Cache-Control',
          'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        );
      } else {
        headers.set(
          'Cache-Control',
          'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
        );
      }

      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        headers.set(k, v);
      }

      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }

    // Fallback to Static Assets (SPA fallback handled by wrangler.toml [assets])
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      if (!headers.has(k)) {
        headers.set(k, v);
      }
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};

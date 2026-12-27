/**
 * Cloudflare Worker entry for 童遊台灣 (Taiwan Kids Finder)
 * Serves static build output via env.ASSETS with tailored Cache-Control headers
 * for merged JSON datasets and security headers for all responses.
 * Strictly zero external paid API calls at runtime.
 */

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default {
  async fetch(request, env) {
    if (!env.ASSETS) {
      return new Response('Static assets binding missing.', { status: 500 });
    }

    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    // Serve merged static catalog JSON with edge & browser caching
    if (pathname.startsWith('/data/') && pathname.endsWith('.json')) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (!assetResponse.ok) {
        return assetResponse;
      }

      const headers = new Headers(assetResponse.headers);
      headers.set('Content-Type', 'application/json; charset=utf-8');

      // When requested with build-time version hash (?v=...), cache aggressively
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

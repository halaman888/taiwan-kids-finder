import { useCallback, useState } from 'react';
import type { LiveGooglePlace, Spot } from '../types';

const STORAGE_KEY = 'taiwan-kids-finder:live-google:v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours browser cache

interface CachedEntry {
  expiresAt: number;
  place: LiveGooglePlace;
}

function readCache(): Record<string, LiveGooglePlace> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedEntry>;
    const now = Date.now();
    const valid: Record<string, LiveGooglePlace> = {};
    for (const [spotId, entry] of Object.entries(parsed)) {
      if (entry && entry.expiresAt > now && entry.place) {
        valid[spotId] = entry.place;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writeCacheEntry(spotId: string, place: LiveGooglePlace) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: Record<string, CachedEntry> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const pruned: Record<string, CachedEntry> = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && entry.expiresAt > now) {
        pruned[id] = entry;
      }
    }
    pruned[spotId] = {
      expiresAt: now + CACHE_TTL_MS,
      place,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore localStorage quota / private mode errors
  }
}

export function useLiveGooglePlaces() {
  const [liveBySpotId, setLiveBySpotId] = useState<Record<string, LiveGooglePlace>>(() =>
    readCache(),
  );
  const [loadingSpotId, setLoadingSpotId] = useState<string | null>(null);
  const [errorBySpotId, setErrorBySpotId] = useState<Record<string, string | null>>({});

  const refreshSpot = useCallback(
    async (spot: Spot, forceRefresh = false): Promise<LiveGooglePlace | null> => {
      if (!forceRefresh && liveBySpotId[spot.id]) {
        return liveBySpotId[spot.id];
      }

      setLoadingSpotId(spot.id);
      setErrorBySpotId((prev) => ({ ...prev, [spot.id]: null }));

      try {
        const resp = await fetch('/api/places/enrich', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: spot.name,
            city: spot.city,
            district: spot.district,
            placeId: liveBySpotId[spot.id]?.placeId || undefined,
            forceRefresh,
          }),
        });

        const data = (await resp.json().catch(() => ({}))) as {
          place?: LiveGooglePlace;
          error?: string;
        };

        if (!resp.ok || !data.place) {
          throw new Error(data.error || `更新失敗（HTTP ${resp.status}）`);
        }

        const livePlace = data.place;
        setLiveBySpotId((prev) => ({ ...prev, [spot.id]: livePlace }));
        writeCacheEntry(spot.id, livePlace);
        return livePlace;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : '暫時無法連線至 Google 評分服務，請稍後再試。';
        setErrorBySpotId((prev) => ({ ...prev, [spot.id]: message }));
        return null;
      } finally {
        setLoadingSpotId((prev) => (prev === spot.id ? null : prev));
      }
    },
    [liveBySpotId],
  );

  const clearSpotError = useCallback((spotId: string) => {
    setErrorBySpotId((prev) => ({ ...prev, [spotId]: null }));
  }, []);

  return {
    liveBySpotId,
    loadingSpotId,
    errorBySpotId,
    refreshSpot,
    clearSpotError,
  };
}

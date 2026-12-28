import { useEffect, useState } from 'react';
import type { EventsCatalogPayload } from '../types';

interface UseEventsCatalogResult {
  catalog: EventsCatalogPayload | null;
  loading: boolean;
  error: string | null;
}

export function useEventsCatalog(enabled: boolean): UseEventsCatalogResult {
  const [catalog, setCatalog] = useState<EventsCatalogPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || catalog) return;
    let active = true;
    const version = typeof __EVENTS_VERSION__ !== 'undefined' ? __EVENTS_VERSION__ : 'dev';

    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/data/events.json?v=${encodeURIComponent(version)}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`無法載入活動資料（HTTP ${res.status}）`);
        }
        const data = (await res.json()) as EventsCatalogPayload;
        if (active) {
          setCatalog(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : '活動資料載入失敗');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [enabled, catalog]);

  return { catalog, loading, error };
}

import { useEffect, useState } from 'react';
import type { CatalogPayload } from '../types';

interface UseSpotsCatalogResult {
  catalog: CatalogPayload | null;
  loading: boolean;
  error: string | null;
}

export function useSpotsCatalog(): UseSpotsCatalogResult {
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const version = typeof __CATALOG_VERSION__ !== 'undefined' ? __CATALOG_VERSION__ : 'dev';

    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/data/spots.json?v=${encodeURIComponent(version)}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`無法載入景點資料（HTTP ${res.status}）`);
        }
        const data = (await res.json()) as CatalogPayload;
        if (active) {
          setCatalog(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : '景點資料載入失敗');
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
  }, []);

  return { catalog, loading, error };
}

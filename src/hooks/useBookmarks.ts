import { useCallback, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'taiwan-kids-finder:pocket-list:v1';

function readStoredIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function useBookmarks() {
  const [ids, setIds] = useState<string[]>(() => readStoredIds());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Ignore storage quota or private-browsing errors gracefully
    }
  }, [ids]);

  const idSet = useMemo(() => new Set(ids), [ids]);

  const toggleBookmark = useCallback((spotId: string) => {
    setIds((prev) =>
      prev.includes(spotId) ? prev.filter((id) => id !== spotId) : [spotId, ...prev],
    );
  }, []);

  const clearBookmarks = useCallback(() => {
    setIds([]);
  }, []);

  return {
    bookmarkedIds: idSet,
    bookmarkedList: ids,
    count: ids.length,
    toggleBookmark,
    clearBookmarks,
  };
}

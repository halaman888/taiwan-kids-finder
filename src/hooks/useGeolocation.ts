import { useCallback, useState } from 'react';
import type { Coordinates } from '../types';

export type GeoStatus = 'idle' | 'locating' | 'granted' | 'denied' | 'unsupported';

export function useGeolocation() {
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const requestLocation = useCallback((onSuccess?: (loc: Coordinates) => void) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unsupported');
      setMessage('此瀏覽器不支援定位功能，您仍可依縣市與關鍵字自由篩選。');
      return;
    }

    setStatus('locating');
    setMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next: Coordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setCoords(next);
        setStatus('granted');
        setMessage(null);
        onSuccess?.(next);
      },
      (err) => {
        setStatus('denied');
        if (err.code === err.PERMISSION_DENIED) {
          setMessage('已略過定位權限，不影響瀏覽；您可改用縣市與標籤篩選景點。');
        } else {
          setMessage('暫時無法取得定位，不影響瀏覽；請稍後再試或直接選取縣市。');
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000,
      },
    );
  }, []);

  return { coords, status, message, requestLocation };
}

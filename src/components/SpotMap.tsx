import L from 'leaflet';
import 'leaflet.markercluster';
import {
  Bookmark,
  ExternalLink,
  MapPin,
  Navigation,
  Newspaper,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CATEGORY_STYLE, type Coordinates } from '../types';
import type { SpotWithDistance } from '../utils/filterAndSort';
import { formatDistanceKm } from '../utils/geo';
import { buildGoogleMapsUrl } from '../utils/links';

interface SpotMapProps {
  spots: SpotWithDistance[];
  userLocation: Coordinates | null;
  bookmarkedIds: Set<string>;
  onToggleBookmark: (spotId: string) => void;
  onSelectSpot: (spot: SpotWithDistance) => void;
}

const TAIWAN_CENTER: [number, number] = [23.85, 120.95];

function createSpotPinIcon(spot: SpotWithDistance, isSelected: boolean): L.DivIcon {
  const pinColor = CATEGORY_STYLE[spot.category]?.pinColor ?? '#E86A33';
  const symbol = spot.rating !== null && spot.rating >= 4.0 ? '★' : '•';

  return L.divIcon({
    className: 'tkf-pin-wrapper',
    html: `<div class="tkf-pin ${isSelected ? 'tkf-pin-active' : ''}" style="background:${pinColor}"><span class="tkf-pin-inner">${symbol}</span></div>`,
    iconSize: [34, 38],
    iconAnchor: [17, 36],
  });
}

export function SpotMap({
  spots,
  userLocation,
  bookmarkedIds,
  onToggleBookmark,
  onSelectSpot,
}: SpotMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterLayerRef = useRef<L.MarkerClusterGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

  const [previewSpot, setPreviewSpot] = useState<SpotWithDistance | null>(null);

  // Initialize Leaflet + OpenStreetMap once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: TAIWAN_CENTER,
      zoom: 8,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    const clusterGroup = L.markerClusterGroup({
      chunkedLoading: true,
      showCoverageOnHover: false,
      maxClusterRadius: 46,
      iconCreateFunction(cluster) {
        const count = cluster.getChildCount();
        const size = count >= 20 ? 44 : count >= 8 ? 38 : 34;
        const sizeClass = count >= 15 ? 'tkf-cluster-lg' : '';
        return L.divIcon({
          html: `<div class="tkf-cluster-badge ${sizeClass}" style="width:${size}px;height:${size}px;">${count}</div>`,
          className: '',
          iconSize: L.point(size, size),
        });
      },
    });

    map.addLayer(clusterGroup);
    map.on('click', () => setPreviewSpot(null));

    mapRef.current = map;
    clusterLayerRef.current = clusterGroup;

    // Ensure proper tile sizing after mount
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      mapRef.current = null;
      clusterLayerRef.current = null;
    };
  }, []);

  // Sync filtered spots to MarkerClusterGroup
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterLayerRef.current;
    if (!map || !cluster) return;

    cluster.clearLayers();

    const validSpots = spots.filter(
      (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng),
    );

    const markers = validSpots.map((spot) => {
      const marker = L.marker([spot.lat, spot.lng], {
        icon: createSpotPinIcon(spot, previewSpot?.id === spot.id),
        title: spot.name,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setPreviewSpot(spot);
        map.panTo([spot.lat, spot.lng], { animate: true });
      });

      return marker;
    });

    cluster.addLayers(markers);

    if (validSpots.length > 0 && !previewSpot) {
      const bounds = L.latLngBounds(validSpots.map((s) => [s.lat, s.lng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
      }
    }
  }, [spots, previewSpot?.id]);

  // Clear preview if spot is filtered out
  useEffect(() => {
    if (previewSpot && !spots.some((s) => s.id === previewSpot.id)) {
      setPreviewSpot(null);
    }
  }, [spots, previewSpot]);

  // Show user location marker when geolocation is available
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2563EB',
        fillOpacity: 0.95,
      })
        .bindTooltip('您的目前位置')
        .addTo(map);
    }
  }, [userLocation]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#E7DEC9] bg-white shadow-sm dark:border-stone-800 dark:bg-[#1E1C19]">
      {/* Category Pin Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DA] bg-[#FAF7F2]/90 px-4 py-2.5 text-xs dark:border-stone-800 dark:bg-stone-900/90">
        <div className="flex flex-wrap items-center gap-3">
          {(Object.keys(CATEGORY_STYLE) as Array<keyof typeof CATEGORY_STYLE>).map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1.5 text-stone-700 dark:text-stone-300">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: CATEGORY_STYLE[cat].pinColor }}
              />
              {cat}
            </span>
          ))}
        </div>
        <span className="text-[11px] text-stone-500 dark:text-stone-400">
          圖釘標記 ★ 代表 Google 4.0★ 以上精選・免付費 OpenStreetMap 圖資
        </span>
      </div>

      {/* Leaflet Canvas */}
      <div
        id="spots-leaflet-map"
        ref={containerRef}
        className="h-[64vh] min-h-[440px] w-full sm:h-[68vh]"
      />

      {/* Interactive Floating Preview Card when Marker Clicked */}
      {previewSpot && (
        <div className="absolute bottom-4 left-4 right-4 z-[450] mx-auto max-w-lg rounded-2xl border border-[#E7DEC9] bg-white/96 p-4 shadow-xl shadow-stone-900/20 backdrop-blur-md dark:border-stone-700 dark:bg-[#1E1C19]/96">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EDE2] px-2.5 py-0.5 text-[11px] font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <MapPin className="h-3 w-3 text-[#E86A33]" />
                  {previewSpot.city}
                  {previewSpot.district ? ` ${previewSpot.district}` : ''}
                </span>
                <span className="rounded-full bg-[#2C6E58]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#2C6E58] dark:bg-emerald-950/60 dark:text-emerald-300">
                  {previewSpot.category}
                </span>
                {previewSpot.distanceKm !== null && (
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                    距離 {formatDistanceKm(previewSpot.distanceKm)}
                  </span>
                )}
              </div>

              <h3 className="font-editorial mt-1.5 truncate text-base font-bold text-stone-900 dark:text-stone-100">
                {previewSpot.name}
              </h3>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {previewSpot.rating !== null && (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    {previewSpot.rating.toFixed(1)}
                    {previewSpot.reviewCount !== null && (
                      <span className="font-normal text-stone-500 dark:text-stone-400">
                        ({previewSpot.reviewCount.toLocaleString('zh-TW')})
                      </span>
                    )}
                  </span>
                )}
                {previewSpot.endorsements[0] && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#2C6E58] dark:text-emerald-300">
                    <Newspaper className="h-3 w-3" />
                    {previewSpot.endorsements[0].media}推薦
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleBookmark(previewSpot.id)}
                aria-label="收藏景點"
                className={`rounded-full p-2 transition ${
                  bookmarkedIds.has(previewSpot.id)
                    ? 'bg-[#E86A33] text-white'
                    : 'bg-[#F3EDE2] text-stone-600 hover:text-[#E86A33] dark:bg-stone-800 dark:text-stone-300'
                }`}
              >
                <Bookmark
                  className={`h-4 w-4 ${bookmarkedIds.has(previewSpot.id) ? 'fill-current' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setPreviewSpot(null)}
                aria-label="關閉預覽卡片"
                className="rounded-full p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
            {previewSpot.description}
          </p>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectSpot(previewSpot)}
              className="flex-1 rounded-xl border border-[#DFD5C0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-stone-800 transition hover:bg-[#F3EDE2] dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
            >
              展開完整介紹
            </button>
            <a
              href={buildGoogleMapsUrl(previewSpot)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#E86A33] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#D45822]"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>Google 地圖導航</span>
              <ExternalLink className="h-3 w-3 opacity-80" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

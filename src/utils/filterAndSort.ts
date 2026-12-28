import {
  AGE_GROUP_META,
  QUICK_TAG_META,
  TAIWAN_REGIONS,
  type Coordinates,
  type FilterState,
  type Spot,
} from '../types';
import { haversineKm } from './geo';

export interface SpotWithDistance extends Spot {
  distanceKm: number | null;
}

function normalizeQuery(text: string): string {
  return text.trim().toLowerCase().replace(/台/g, '臺');
}

export function filterAndSortSpots(
  spots: Spot[],
  filters: FilterState,
  bookmarkedIds: Set<string>,
  userLocation: Coordinates | null,
): SpotWithDistance[] {
  const q = normalizeQuery(filters.query);
  const regionCitySet =
    filters.region !== '全部'
      ? new Set(TAIWAN_REGIONS.find((r) => r.key === filters.region)?.cities ?? [])
      : null;

  const matched: SpotWithDistance[] = [];

  for (const spot of spots) {
    if (filters.onlyBookmarked && !bookmarkedIds.has(spot.id)) {
      continue;
    }

    if (filters.city !== '全部') {
      if (spot.city !== filters.city) continue;
      if (filters.district !== '全部' && spot.district !== filters.district) {
        continue;
      }
    } else if (regionCitySet && !regionCitySet.has(spot.city)) {
      continue;
    }

    if (filters.category !== '全部' && spot.category !== filters.category) {
      continue;
    }

    if (filters.onlyRating4Plus && (spot.rating === null || spot.rating < 4.0)) {
      continue;
    }

    if (filters.onlyEndorsed && spot.endorsements.length === 0) {
      continue;
    }

    if (filters.onlyWithEvents && (!spot.upcomingEvents || spot.upcomingEvents.length === 0)) {
      continue;
    }

    // 爸媽痛點快篩標籤：需同時符合所選條件（AND）
    if (filters.quickTags.length > 0) {
      const satisfiesAllQuickTags = filters.quickTags.every((tagKey) => {
        const meta = QUICK_TAG_META.find((m) => m.key === tagKey);
        if (!meta) return true;
        return meta.matchTags.some((t) => spot.tags.includes(t));
      });
      if (!satisfiesAllQuickTags) continue;
    }

    // 適齡篩選：只要符合任一勾選年齡段即保留（OR，方便多寶家庭一次勾選）
    if (filters.ageGroups.length > 0) {
      const satisfiesAnyAge = filters.ageGroups.some((ageKey) => {
        const meta = AGE_GROUP_META.find((m) => m.key === ageKey);
        if (!meta) return true;
        return meta.matchTags.some((t) => spot.tags.includes(t));
      });
      if (!satisfiesAnyAge) continue;
    }

    if (q) {
      const searchable = [
        spot.name,
        spot.city,
        spot.district,
        spot.category,
        spot.address,
        spot.description,
        ...spot.tags,
        ...spot.endorsements.map((e) => `${e.media} ${e.title}`),
      ]
        .join(' ')
        .toLowerCase()
        .replace(/台/g, '臺');

      if (!searchable.includes(q)) {
        continue;
      }
    }

    const distanceKm = userLocation
      ? haversineKm(userLocation, { lat: spot.lat, lng: spot.lng })
      : null;

    matched.push({
      ...spot,
      distanceKm,
    });
  }

  matched.sort((a, b) => {
    switch (filters.sortBy) {
      case 'distance': {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return b.recommendationScore - a.recommendationScore;
      }
      case 'rating': {
        const ratingA = a.rating ?? -1;
        const ratingB = b.rating ?? -1;
        if (ratingB !== ratingA) return ratingB - ratingA;
        return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
      }
      case 'reviews': {
        const revA = a.reviewCount ?? -1;
        const revB = b.reviewCount ?? -1;
        if (revB !== revA) return revB - revA;
        return (b.rating ?? 0) - (a.rating ?? 0);
      }
      case 'recommended':
      default: {
        if (b.recommendationScore !== a.recommendationScore) {
          return b.recommendationScore - a.recommendationScore;
        }
        return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
      }
    }
  });

  return matched;
}

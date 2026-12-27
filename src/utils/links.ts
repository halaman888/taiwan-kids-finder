import type { Spot } from '../types';

export const GITHUB_REPO_SLUG = 'halaman888/taiwan-kids-finder';

/**
 * 產生免付費 Google 地圖搜尋與導航直達連結，供使用者查看最新評價與即時路線。
 */
export function buildGoogleMapsUrl(spot: Pick<Spot, 'name' | 'city' | 'address'>): string {
  const query = [spot.name, spot.city].filter(Boolean).join(' ');
  const params = new URLSearchParams({
    api: '1',
    query,
  });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

/**
 * 產生「推薦新親子景點」GitHub Issue 預填連結
 */
export function buildSuggestSpotIssueUrl(): string {
  const params = new URLSearchParams({
    template: 'spot-submission.yml',
    title: '[景點推薦] ',
    labels: 'spot-submission',
  });
  return `https://github.com/${GITHUB_REPO_SLUG}/issues/new?${params.toString()}`;
}

/**
 * 產生「回報特定景點評分/營業資訊更新」GitHub Issue 預填連結
 */
export function buildReportUpdateIssueUrl(spot: Spot): string {
  const params = new URLSearchParams({
    template: 'rating-update.yml',
    title: `[資訊更新] ${spot.name} (${spot.city})`,
    labels: 'data-update',
    'spot-name': `${spot.name}（ID: ${spot.id}）`,
    city: `${spot.city}${spot.district ? ` ${spot.district}` : ''}`,
    'current-rating':
      spot.rating !== null
        ? `目前紀錄：★ ${spot.rating.toFixed(1)}（${spot.reviewCount?.toLocaleString('zh-TW') ?? '未知'} 則評論，更新於 ${spot.ratingUpdatedAt || '未標註'}）`
        : '目前為政府 Open Data 基礎資料（尚無 Google 評分紀錄）',
  });
  return `https://github.com/${GITHUB_REPO_SLUG}/issues/new?${params.toString()}`;
}

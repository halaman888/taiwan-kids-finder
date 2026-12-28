export type SpotCategory =
  | '共融公園'
  | '遊樂園'
  | '動物園/農場'
  | '博物館/科教館'
  | '室內球池/親子館';

export interface Endorsement {
  media: string;
  title: string;
  url: string;
}

export interface Spot {
  id: string;
  name: string;
  city: string;
  district: string;
  category: SpotCategory;
  address: string;
  lat: number;
  lng: number;
  openTime: string;
  ticketInfo: string;
  description: string;
  imageUrl: string;
  source: string;
  isCurated: boolean;
  rating: number | null;
  reviewCount: number | null;
  ratingUpdatedAt: string;
  endorsements: Endorsement[];
  tags: string[];
  recommendationScore: number;
  liveGoogle?: LiveGooglePlace;
  upcomingEvents?: SpotEventSummary[];
}

export interface SpotEventSummary {
  id: string;
  title: string;
  category: EventCategory;
  startDate: string;
  endDate: string;
  isFree: boolean;
  priceInfo: string;
  timeText: string;
  eventUrl: string;
}

export interface LiveGoogleReview {
  authorName: string;
  authorUri?: string;
  rating: number;
  relativePublishTimeDescription: string;
  text: string;
  publishTime?: string;
}

export interface LiveGooglePlace {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  businessStatus?: string;
  openNow?: boolean;
  weekdayDescriptions?: string[];
  editorialSummary?: string;
  reviews: LiveGoogleReview[];
  fetchedAt: string;
}

export interface CatalogPayload {
  generatedAt: string;
  curatedUpdatedAt: string;
  govUpdatedAt: string;
  stats: {
    total: number;
    curatedCount: number;
    govOnlyCount: number;
    endorsedCount: number;
    highRatedCount: number;
    withEventsCount?: number;
  };
  spots: Spot[];
}

export type SortOption = 'recommended' | 'rating' | 'reviews' | 'distance';

export type QuickTagKey = 'rainy' | 'free' | 'stroller' | 'nursing' | 'parking';

export type AgeFilterKey = '0-3' | '3-6' | '7+';

export type ViewMode = 'list' | 'map' | 'events';

export type EventCategory = '親子活動' | '展覽' | '節慶市集';

export interface FamilyEvent {
  id: string;
  title: string;
  category: EventCategory;
  city: string;
  district: string;
  venue: string;
  address: string;
  lat: number | null;
  lng: number | null;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  sessions: string[]; // Optional specific YYYY-MM-DD show dates
  timeText: string;
  priceInfo: string;
  isFree: boolean;
  organizer: string;
  description: string;
  imageUrl: string;
  eventUrl: string;
  source: string;
  isCurated?: boolean;
  linkedSpotId?: string;
  linkedSpotName?: string;
  linkedSpotRelation?: 'venue' | 'nearby';
  linkedSpotDistanceM?: number;
}

export interface EventsCatalogPayload {
  generatedAt: string;
  curatedUpdatedAt: string;
  govUpdatedAt: string;
  totalCount: number;
  events: FamilyEvent[];
}

export type TaiwanRegion = '全部' | '北部' | '中部' | '南部' | '東部' | '離島';

export interface FilterState {
  query: string;
  region: TaiwanRegion;
  city: string;
  district: string;
  category: '全部' | SpotCategory;
  onlyRating4Plus: boolean;
  onlyEndorsed: boolean;
  onlyWithEvents: boolean;
  onlyBookmarked: boolean;
  quickTags: QuickTagKey[];
  ageGroups: AgeFilterKey[];
  sortBy: SortOption;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export const TAIWAN_REGIONS: Array<{
  key: TaiwanRegion;
  label: string;
  cities: string[];
}> = [
  { key: '全部', label: '全台', cities: [] },
  {
    key: '北部',
    label: '北部',
    cities: ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '宜蘭縣'],
  },
  {
    key: '中部',
    label: '中部',
    cities: ['苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣'],
  },
  {
    key: '南部',
    label: '南部',
    cities: ['嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣'],
  },
  {
    key: '東部',
    label: '東部',
    cities: ['花蓮縣', '臺東縣'],
  },
  {
    key: '離島',
    label: '離島',
    cities: ['澎湖縣', '金門縣', '連江縣'],
  },
];

export const SPOT_CATEGORIES: Array<'全部' | SpotCategory> = [
  '全部',
  '共融公園',
  '遊樂園',
  '動物園/農場',
  '博物館/科教館',
  '室內球池/親子館',
];

export const TAIWAN_CITIES: string[] = [
  '全部',
  '臺北市',
  '新北市',
  '基隆市',
  '桃園市',
  '新竹市',
  '新竹縣',
  '苗栗縣',
  '臺中市',
  '彰化縣',
  '南投縣',
  '雲林縣',
  '嘉義市',
  '嘉義縣',
  '臺南市',
  '高雄市',
  '屏東縣',
  '宜蘭縣',
  '花蓮縣',
  '臺東縣',
  '澎湖縣',
  '金門縣',
  '連江縣',
];

export const QUICK_TAG_META: Array<{
  key: QuickTagKey;
  label: string;
  shortLabel: string;
  matchTags: string[];
}> = [
  {
    key: 'rainy',
    label: '雨天備案（室內）',
    shortLabel: '雨天備案',
    matchTags: ['雨天備案', '室內冷氣'],
  },
  {
    key: 'free',
    label: '免費景點',
    shortLabel: '免費入園',
    matchTags: ['免費入園'],
  },
  {
    key: 'stroller',
    label: '推車友善',
    shortLabel: '推車友善',
    matchTags: ['推車友善'],
  },
  {
    key: 'nursing',
    label: '有哺乳室',
    shortLabel: '有哺乳室',
    matchTags: ['有哺乳室'],
  },
  {
    key: 'parking',
    label: '好停車',
    shortLabel: '附停車場',
    matchTags: ['附停車場'],
  },
];

export const AGE_GROUP_META: Array<{
  key: AgeFilterKey;
  label: string;
  matchTags: string[];
}> = [
  { key: '0-3', label: '幼童 0-3歲', matchTags: ['適合0-3歲'] },
  { key: '3-6', label: '學齡前 3-6歲', matchTags: ['適合0-3歲', '適合4-8歲'] },
  { key: '7+', label: '國小 7歲+', matchTags: ['適合4-8歲', '適合9歲以上'] },
];

export const CATEGORY_STYLE: Record<
  SpotCategory,
  {
    color: string;
    softBg: string;
    darkSoftBg: string;
    text: string;
    darkText: string;
    gradient: string;
    pinColor: string;
  }
> = {
  共融公園: {
    color: '#2C6E58',
    softBg: 'bg-emerald-50 border-emerald-200/80',
    darkSoftBg: 'dark:bg-emerald-950/50 dark:border-emerald-800/60',
    text: 'text-emerald-800',
    darkText: 'dark:text-emerald-300',
    gradient: 'from-[#2C6E58] via-[#3F8D71] to-[#7FB896]',
    pinColor: '#2C6E58',
  },
  遊樂園: {
    color: '#E86A33',
    softBg: 'bg-orange-50 border-orange-200/80',
    darkSoftBg: 'dark:bg-orange-950/50 dark:border-orange-800/60',
    text: 'text-orange-800',
    darkText: 'dark:text-orange-300',
    gradient: 'from-[#D95B26] via-[#EB7C42] to-[#F4B16B]',
    pinColor: '#E86A33',
  },
  '動物園/農場': {
    color: '#A16207',
    softBg: 'bg-amber-50 border-amber-200/80',
    darkSoftBg: 'dark:bg-amber-950/50 dark:border-amber-800/60',
    text: 'text-amber-900',
    darkText: 'dark:text-amber-300',
    gradient: 'from-[#9A6324] via-[#C4873B] to-[#DFB97A]',
    pinColor: '#B4691E',
  },
  '博物館/科教館': {
    color: '#275D8A',
    softBg: 'bg-sky-50 border-sky-200/80',
    darkSoftBg: 'dark:bg-sky-950/50 dark:border-sky-800/60',
    text: 'text-sky-900',
    darkText: 'dark:text-sky-300',
    gradient: 'from-[#23527A] via-[#3A75A3] to-[#76A8CC]',
    pinColor: '#2B6899',
  },
  '室內球池/親子館': {
    color: '#C24A5C',
    softBg: 'bg-rose-50 border-rose-200/80',
    darkSoftBg: 'dark:bg-rose-950/50 dark:border-rose-800/60',
    text: 'text-rose-800',
    darkText: 'dark:text-rose-300',
    gradient: 'from-[#B84357] via-[#D96978] to-[#F0A4A9]',
    pinColor: '#C94E61',
  },
};

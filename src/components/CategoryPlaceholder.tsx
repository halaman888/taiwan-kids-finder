import { CATEGORY_STYLE, type SpotCategory } from '../types';

interface CategoryPlaceholderProps {
  category: SpotCategory;
  name: string;
  city: string;
  compact?: boolean;
}

function CategoryIllustration({ category }: { category: SpotCategory }) {
  switch (category) {
    case '共融公園':
      return (
        <svg viewBox="0 0 240 140" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="192" cy="34" r="18" fill="rgba(254, 240, 138, 0.72)" />
          <path d="M0 120 Q60 80 124 108 T240 96 L240 140 L0 140 Z" fill="rgba(255,255,255,0.18)" />
          <path d="M22 124 Q95 94 176 122 L240 112 L240 140 L0 140 Z" fill="rgba(255,255,255,0.26)" />
          {/* Tree */}
          <rect x="46" y="78" width="8" height="32" rx="4" fill="rgba(255,255,255,0.55)" />
          <circle cx="50" cy="64" r="22" fill="rgba(255,255,255,0.34)" />
          <circle cx="64" cy="70" r="15" fill="rgba(255,255,255,0.26)" />
          {/* Slide & Swing silhouette */}
          <path
            d="M112 108 L128 66 L142 66 L168 106"
            stroke="rgba(255,255,255,0.8)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <line x1="128" y1="66" x2="128" y2="108" stroke="rgba(255,255,255,0.55)" strokeWidth="4" />
        </svg>
      );
    case '遊樂園':
      return (
        <svg viewBox="0 0 240 140" className="h-full w-full opacity-90" aria-hidden="true">
          {/* Ferris Wheel */}
          <circle cx="128" cy="68" r="38" stroke="rgba(255,255,255,0.75)" strokeWidth="3.5" fill="none" />
          <circle cx="128" cy="68" r="24" stroke="rgba(255,255,255,0.38)" strokeWidth="2" fill="none" />
          <line x1="128" y1="30" x2="128" y2="106" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
          <line x1="90" y1="68" x2="166" y2="68" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
          <line x1="101" y1="41" x2="155" y2="95" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
          <line x1="155" y1="41" x2="101" y2="95" stroke="rgba(255,255,255,0.4)" strokeWidth="2" />
          <path d="M108 118 L128 70 L148 118" stroke="rgba(255,255,255,0.85)" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          {/* Flag pennants */}
          <path d="M24 34 Q82 54 140 28 T226 38" stroke="rgba(255,255,255,0.45)" strokeWidth="2" fill="none" />
          <circle cx="54" cy="100" r="14" fill="rgba(255,255,255,0.22)" />
          <circle cx="192" cy="96" r="18" fill="rgba(255,255,255,0.2)" />
        </svg>
      );
    case '動物園/農場':
      return (
        <svg viewBox="0 0 240 140" className="h-full w-full opacity-90" aria-hidden="true">
          <circle cx="52" cy="34" r="16" fill="rgba(254, 243, 199, 0.72)" />
          <path d="M0 108 Q75 82 145 104 T240 94 L240 140 L0 140 Z" fill="rgba(255,255,255,0.24)" />
          {/* Barn / Farm roof */}
          <path d="M138 72 L166 50 L194 72 V108 H138 Z" fill="rgba(255,255,255,0.34)" />
          <rect x="158" y="84" width="16" height="24" rx="2" fill="rgba(255,255,255,0.52)" />
          {/* Paw print motif */}
          <circle cx="76" cy="84" r="13" fill="rgba(255,255,255,0.62)" />
          <circle cx="62" cy="66" r="5.5" fill="rgba(255,255,255,0.62)" />
          <circle cx="76" cy="60" r="5.5" fill="rgba(255,255,255,0.62)" />
          <circle cx="90" cy="66" r="5.5" fill="rgba(255,255,255,0.62)" />
        </svg>
      );
    case '博物館/科教館':
      return (
        <svg viewBox="0 0 240 140" className="h-full w-full opacity-90" aria-hidden="true">
          {/* Dome & Pillars */}
          <path d="M62 62 L120 30 L178 62 Z" fill="rgba(255,255,255,0.42)" />
          <rect x="58" y="62" width="124" height="8" rx="3" fill="rgba(255,255,255,0.72)" />
          <rect x="74" y="70" width="10" height="38" rx="2" fill="rgba(255,255,255,0.55)" />
          <rect x="102" y="70" width="10" height="38" rx="2" fill="rgba(255,255,255,0.55)" />
          <rect x="128" y="70" width="10" height="38" rx="2" fill="rgba(255,255,255,0.55)" />
          <rect x="156" y="70" width="10" height="38" rx="2" fill="rgba(255,255,255,0.55)" />
          <rect x="50" y="108" width="140" height="9" rx="4" fill="rgba(255,255,255,0.75)" />
          {/* Orbit / Stars */}
          <circle cx="196" cy="36" r="5" fill="rgba(254, 240, 138, 0.85)" />
          <circle cx="42" cy="44" r="3.5" fill="rgba(255,255,255,0.65)" />
        </svg>
      );
    case '室內球池/親子館':
    default:
      return (
        <svg viewBox="0 0 240 140" className="h-full w-full opacity-90" aria-hidden="true">
          {/* Soft ball pit bubbles & arch */}
          <path d="M40 112 A80 70 0 0 1 200 112" stroke="rgba(255,255,255,0.45)" strokeWidth="10" fill="none" strokeLinecap="round" />
          <circle cx="72" cy="96" r="16" fill="rgba(255,255,255,0.52)" />
          <circle cx="102" cy="104" r="14" fill="rgba(254, 240, 138, 0.65)" />
          <circle cx="132" cy="94" r="18" fill="rgba(255,255,255,0.44)" />
          <circle cx="164" cy="102" r="15" fill="rgba(255,255,255,0.58)" />
          <circle cx="118" cy="64" r="11" fill="rgba(255,255,255,0.34)" />
          <circle cx="156" cy="62" r="8" fill="rgba(254, 240, 138, 0.55)" />
        </svg>
      );
  }
}

export function CategoryPlaceholder({
  category,
  name,
  city,
  compact = false,
}: CategoryPlaceholderProps) {
  const style = CATEGORY_STYLE[category];

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-end overflow-hidden bg-gradient-to-br ${style.gradient} select-none`}
    >
      <div className="pointer-events-none absolute inset-0">
        <CategoryIllustration category={category} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/38 via-black/5 to-transparent" />
      {!compact && (
        <div className="relative z-10 px-4 pb-3.5 pt-8 text-white">
          <p className="text-[11px] font-medium tracking-wider text-white/85">
            {city}・{category}
          </p>
          <p className="font-editorial mt-0.5 line-clamp-1 text-base font-bold tracking-tight drop-shadow-sm">
            {name}
          </p>
        </div>
      )}
    </div>
  );
}

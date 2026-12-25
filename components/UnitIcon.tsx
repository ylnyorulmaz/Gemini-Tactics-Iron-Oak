import React from 'react';
import { UnitType } from '../types';

interface UnitIconProps {
  type: UnitType;
  size?: number;
  className?: string;
}

/**
 * High-contrast, unmistakable medieval chess/heraldry SVG silhouettes
 * so every unit class is immediately recognizable at a glance.
 */
export const UnitIcon: React.FC<UnitIconProps> = ({ type, size = 24, className = '' }) => {
  const shared = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    className,
    'aria-hidden': true as const,
  };

  switch (type) {
    // 1. CAVALRY (Süvari) — Classic bold Chess Knight horse silhouette
    case UnitType.CAVALRY:
      return (
        <svg {...shared} fill="currentColor">
          <path d="M5 20.5a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1Z" />
          <path d="M7.4 18.2c.3-3.1 1.7-5.1 3.2-6.6l-2.3.5a1.6 1.6 0 0 1-1.8-.9l-.8-1.6a1.4 1.4 0 0 1 .4-1.7L9.3 5l-.4-2.1c-.1-.5.4-.9.9-.7l2.5 1.1c.6-.2 1.2-.3 1.9-.3 3.4 0 5.6 2.5 5.6 6.2 0 3.2-1.4 6-2.4 9H7.4Zm3.3-10.7a.9.9 0 1 0 0-1.8.9.9 0 0 0 0 1.8Z" />
        </svg>
      );

    // 2. CROSSBOW (Arbaletçi) — Distinct horizontal bow prod + wooden tiller + loaded bolt
    case UnitType.CROSSBOW:
      return (
        <svg {...shared} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          {/* Bow curved prod */}
          <path d="M4.2 9.5C7 5.8 17 5.8 19.8 9.5" strokeWidth="2.4" />
          {/* Pulled bowstring */}
          <path d="M4.6 9.8 12 14.8l7.4-5" strokeWidth="1.4" opacity="0.9" />
          {/* Wooden stock/tiller */}
          <path d="M12 20.5V7.5" strokeWidth="2.6" />
          {/* Loaded bolt tip pointing up */}
          <path d="M12 2.5l-2.6 4h5.2L12 2.5Z" fill="currentColor" stroke="none" />
          {/* Stock butt */}
          <path d="M9.8 20.5h4.4" strokeWidth="2.4" />
        </svg>
      );

    // 3. ARCHER (Okçu) — Curved vertical longbow with drawn fletched arrow
    case UnitType.ARCHER:
      return (
        <svg {...shared} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          {/* Curved longbow arc */}
          <path d="M14.2 3.2c4.4 3.4 4.4 14.2 0 17.6" strokeWidth="2.4" />
          {/* Drawn bowstring */}
          <path d="M14.2 3.5 7.2 12l7 8.5" strokeWidth="1.3" opacity="0.88" />
          {/* Arrow shaft */}
          <path d="M4.5 12h15.2" strokeWidth="2.1" />
          {/* Arrowhead */}
          <path d="M22 12l-4.2-2.7v5.4L22 12Z" fill="currentColor" stroke="none" />
          {/* Arrow fletching feathers */}
          <path d="M3.2 9.8 5.8 12l-2.6 2.2" strokeWidth="1.8" />
        </svg>
      );

    // 4. HEAVY INFANTRY (Muhafız) — Bold solid heater shield with raised cross ridge
    case UnitType.HEAVY_INFANTRY:
      return (
        <svg {...shared} fill="currentColor">
          <path d="M12 2.2 4.5 5v6.4c0 5 3.1 8.8 7.5 10.4 4.4-1.6 7.5-5.4 7.5-10.4V5L12 2.2Zm-1 4.3h2v4h3.5v2H13v5.2h-2v-5.2H7.5v-2H11v-4Z" />
        </svg>
      );

    // 5. PIKEMAN (Mızrakçı) — Distinct medieval halberd / spear with broad blade & side hook
    case UnitType.PIKEMAN:
      return (
        <svg {...shared} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          {/* Long diagonal polearm shaft */}
          <path d="M4.2 19.8 17.2 6.8" strokeWidth="2.3" />
          {/* Sharp diamond spear point */}
          <path d="M21 3l-2.1 6.7-4.6-4.6L21 3Z" fill="currentColor" stroke="none" />
          {/* Halberd side axe blade */}
          <path
            d="M14.8 9.2c1.8 1.5 2.7 3.2 2.4 5.2-1.9-.3-3.5-1.4-4.7-2.9l2.3-2.3Z"
            fill="currentColor"
            stroke="none"
          />
          {/* Back spike hook */}
          <path d="M13.2 7.6 10.6 6.4" strokeWidth="2" />
        </svg>
      );

    // 6. MAGE (Büyücü) — Iconic pointed wizard hat with 4-point arcane star
    case UnitType.MAGE:
      return (
        <svg {...shared} fill="currentColor">
          {/* Pointed hat cone + star cutout */}
          <path d="M13.8 2.5c-1.8 1.4-4 4.6-6.1 12.2h8.8c-.4-4.2-1.1-8.7-2.7-12.2Zm-1.9 7.8 1.1-.4.4-1.1.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4Z" />
          {/* Wide curved wizard hat brim */}
          <path d="M3 17.2c0-1.2 4-2.2 9-2.2s9 1 9 2.2c0 1.4-4 2.5-9 2.5s-9-1.1-9-2.5Z" />
        </svg>
      );

    // 7. INFANTRY (Piyade) — Bold medieval broadsword
    case UnitType.INFANTRY:
    default:
      return (
        <svg {...shared} fill="currentColor">
          <path d="M19.5 3 15 4.2 7.8 11.4l-1.9-1.9-1.4 1.4 2.4 2.4-3.2 3.2 1.8 1.8 3.2-3.2 2.4 2.4 1.4-1.4-1.9-1.9 7.2-7.2L19.5 3Z" />
        </svg>
      );
  }
};

import React from 'react';
import { TerrainType, Tile } from '../types';
import { BOARD_SIZE, TERRAIN_BONUSES } from '../constants';

interface TerrainTileArtProps {
  tile: Tile;
  tiles: Tile[][];
}

/**
 * 100% Offline Procedural SVG Miniature Wargame Map Tile.
 * Zero network requests, zero image load delay, crisp at any DPR.
 */
export const TerrainTileArt: React.FC<TerrainTileArtProps> = React.memo(({ tile, tiles }) => {
  const { x, y } = tile.position;
  const isAlt = (x + y) % 2 === 1;
  const seed = (x * 17 + y * 31) % 7;
  const def = TERRAIN_BONUSES[tile.terrain].defense;

  // Detect wooden river bridge: FIELD tile horizontally flanked by WATER
  const isBridge =
    tile.terrain === TerrainType.FIELD &&
    ((x > 0 && tiles[y][x - 1].terrain === TerrainType.WATER) ||
      (x < BOARD_SIZE - 1 && tiles[y][x + 1].terrain === TerrainType.WATER));

  const renderSvgArt = () => {
    if (isBridge) {
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
          {/* Flowing water beneath bridge */}
          <rect width="64" height="64" fill="#10364C" />
          <path d="M0 18 Q16 14 32 18 T64 18" stroke="#246282" strokeWidth="2" fill="none" opacity="0.65" />
          <path d="M0 46 Q16 42 32 46 T64 46" stroke="#246282" strokeWidth="2" fill="none" opacity="0.65" />
          {/* Bridge shadow */}
          <rect x="13" y="0" width="42" height="64" fill="#081C29" opacity="0.45" />
          {/* Wooden deck planks */}
          <rect x="14" y="0" width="36" height="64" fill="#6F4E32" />
          {[8, 16, 24, 32, 40, 48, 56].map((py) => (
            <line key={py} x1="15" y1={py} x2="49" y2={py} stroke="#49311D" strokeWidth="1.6" />
          ))}
          {/* Side timber beams & posts */}
          <rect x="12" y="0" width="4" height="64" fill="#8E6743" />
          <rect x="48" y="0" width="4" height="64" fill="#8E6743" />
          {[6, 30, 54].map((py) => (
            <g key={py}>
              <rect x="10.5" y={py} width="6.5" height="5" rx="1" fill="#A97F57" />
              <rect x="47" y={py} width="6.5" height="5" rx="1" fill="#A97F57" />
            </g>
          ))}
        </svg>
      );
    }

    switch (tile.terrain) {
      case TerrainType.FIELD:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill={isAlt ? '#1F2E26' : '#25362C'} />
            {/* Subtle meadow stipple tufts */}
            <path
              d={`M${12 + seed * 2} 22 l2 -4 l2 4 M${40 - seed} 44 l2 -4 l2 4 M${24 + seed} 50 l1.5 -3 l1.5 3`}
              stroke="#354C3E"
              strokeWidth="1.4"
              strokeLinecap="round"
              fill="none"
              opacity="0.7"
            />
          </svg>
        );

      case TerrainType.FOREST:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill="#172A20" />
            {/* Ground canopy shadow */}
            <ellipse cx="22" cy="44" rx="13" ry="6" fill="#0C1912" opacity="0.55" />
            <ellipse cx="44" cy="46" rx="12" ry="6" fill="#0C1912" opacity="0.55" />
            <ellipse cx="33" cy="30" rx="14" ry="7" fill="#0C1912" opacity="0.45" />
            {/* Back pine */}
            <polygon points="32,8 19,30 45,30" fill="#1F4A33" />
            <polygon points="32,14 21,33 43,33" fill="#265B3F" />
            {/* Left tree */}
            <rect x="19" y="40" width="4" height="8" fill="#4C3522" />
            <polygon points="21,20 9,41 33,41" fill="#24533A" />
            <polygon points="21,26 11,43 31,43" fill="#2F6A4A" />
            {/* Right tree */}
            <rect x="42" y="42" width="4" height="8" fill="#4C3522" />
            <polygon points="44,22 33,43 55,43" fill="#1F4932" />
            <polygon points="44,28 35,45 53,45" fill="#2C6345" />
          </svg>
        );

      case TerrainType.HILL:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill="#2E2B22" />
            {/* Terraced topographic elevation mounds */}
            <path d="M4 52 C14 28, 50 28, 60 52 Z" fill="#433E2F" />
            <path d="M12 52 C20 34, 44 34, 52 52 Z" fill="#564F3B" />
            <path d="M21 50 C26 40, 38 40, 43 50" stroke="#756C51" strokeWidth="1.6" fill="none" />
            <path d="M10 38 C20 20, 44 20, 54 38" stroke="#4D4736" strokeWidth="1.5" fill="none" opacity="0.8" />
          </svg>
        );

      case TerrainType.VILLAGE:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill="#322B20" />
            {/* Cobblestone yard */}
            <ellipse cx="32" cy="36" rx="24" ry="18" fill="#453C2E" opacity="0.7" />
            {/* Left cottage */}
            <rect x="11" y="30" width="19" height="15" fill="#9E8B70" />
            <polygon points="8,31 20.5,18 33,31" fill="#9E422E" />
            <rect x="18" y="37" width="5" height="8" fill="#4A321F" />
            <rect x="13" y="33" width="3.5" height="3.5" fill="#FBBF24" opacity="0.85" />
            {/* Right cottage */}
            <rect x="35" y="35" width="18" height="14" fill="#B09C7F" />
            <polygon points="32,36 44,24 56,36" fill="#B44D36" />
            <rect x="42" y="42" width="4.5" height="7" fill="#4A321F" />
            <rect x="37" y="38" width="3.5" height="3.5" fill="#FBBF24" opacity="0.85" />
          </svg>
        );

      case TerrainType.WATER:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill="#10364C" />
            {/* Subtle river bank highlights */}
            <rect x="0" y="0" width="64" height="4" fill="#1E4D66" opacity="0.55" />
            <rect x="0" y="60" width="64" height="4" fill="#0A2535" opacity="0.7" />
            {/* Current ripples */}
            <path d="M6 20 Q18 15 30 20 T56 20" stroke="#327A9E" strokeWidth="1.8" fill="none" opacity="0.75" />
            <path d="M10 34 Q22 29 34 34 T58 34" stroke="#4898BF" strokeWidth="1.5" fill="none" opacity="0.55" />
            <path d="M4 48 Q16 43 28 48 T54 48" stroke="#327A9E" strokeWidth="1.8" fill="none" opacity="0.65" />
          </svg>
        );

      case TerrainType.MOUNTAIN:
        return (
          <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
            <rect width="64" height="64" fill="#232831" />
            {/* Back peak */}
            <polygon points="10,56 26,18 42,56" fill="#3E4654" />
            <polygon points="26,18 33,34 42,56 26,56" fill="#2D333E" />
            {/* Main alpine peak */}
            <polygon points="18,58 39,10 60,58" fill="#545E70" />
            <polygon points="39,10 49,34 60,58 39,58" fill="#363E4B" />
            {/* Snow caps */}
            <polygon points="39,10 32.5,25 38,22 41,26 45.5,25" fill="#DCE4F0" />
            <polygon points="26,18 22,28 26,26 29.5,28" fill="#C7D2E2" opacity="0.85" />
          </svg>
        );
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden border border-black/30">
      {renderSvgArt()}
      {def > 0 && tile.terrain !== TerrainType.MOUNTAIN && (
        <span className="absolute bottom-0.5 right-1 px-1 rounded bg-black/55 text-[9px] font-mono font-semibold text-emerald-200 tabular-nums leading-tight pointer-events-none select-none">
          +{def}
        </span>
      )}
    </div>
  );
});

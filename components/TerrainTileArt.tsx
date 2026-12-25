import React, { useEffect, useRef } from 'react';
import { TerrainType, Tile } from '../types';
import { BOARD_SIZE, TERRAIN_BONUSES } from '../constants';

interface TerrainCanvasProps {
  tiles: Tile[][];
}

const TILE_PX = 128; // 1024x1024 crisp offscreen-grade bitmap rendered ONCE per match
const CANVAS_PX = TILE_PX * BOARD_SIZE;

function drawTile(ctx: CanvasRenderingContext2D, tile: Tile, tiles: Tile[][]) {
  const { x, y } = tile.position;
  const ox = x * TILE_PX;
  const oy = y * TILE_PX;
  const s = TILE_PX / 64; // scale factor = 2
  const isAlt = (x + y) % 2 === 1;
  const seed = (x * 17 + y * 31) % 7;

  const isBridge =
    tile.terrain === TerrainType.FIELD &&
    ((x > 0 && tiles[y][x - 1].terrain === TerrainType.WATER) ||
      (x < BOARD_SIZE - 1 && tiles[y][x + 1].terrain === TerrainType.WATER));

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);

  if (isBridge) {
    // Flowing river under wooden bridge
    ctx.fillStyle = '#10364C';
    ctx.fillRect(0, 0, 64, 64);

    ctx.strokeStyle = 'rgba(36, 98, 130, 0.7)';
    ctx.lineWidth = 2;
    for (const ry of [18, 46]) {
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.quadraticCurveTo(16, ry - 4, 32, ry);
      ctx.quadraticCurveTo(48, ry + 4, 64, ry);
      ctx.stroke();
    }

    // Bridge shadow
    ctx.fillStyle = 'rgba(8, 28, 41, 0.45)';
    ctx.fillRect(13, 0, 42, 64);

    // Timber planks
    ctx.fillStyle = '#6F4E32';
    ctx.fillRect(14, 0, 36, 64);
    ctx.strokeStyle = '#49311D';
    ctx.lineWidth = 1.6;
    for (let py = 8; py < 64; py += 8) {
      ctx.beginPath();
      ctx.moveTo(15, py);
      ctx.lineTo(49, py);
      ctx.stroke();
    }

    // Side rails & posts
    ctx.fillStyle = '#8E6743';
    ctx.fillRect(12, 0, 4, 64);
    ctx.fillRect(48, 0, 4, 64);
    ctx.fillStyle = '#A97F57';
    for (const py of [6, 30, 54]) {
      ctx.fillRect(10.5, py, 6.5, 5);
      ctx.fillRect(47, py, 6.5, 5);
    }
  } else {
    switch (tile.terrain) {
      case TerrainType.FIELD: {
        ctx.fillStyle = isAlt ? '#1F2E26' : '#25362C';
        ctx.fillRect(0, 0, 64, 64);
        ctx.strokeStyle = 'rgba(53, 76, 62, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        const tufts = [
          [12 + seed * 2, 22],
          [40 - seed, 44],
          [24 + seed, 50],
        ];
        for (const [tx, ty] of tufts) {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + 2, ty - 4);
          ctx.lineTo(tx + 4, ty);
          ctx.stroke();
        }
        break;
      }

      case TerrainType.FOREST: {
        ctx.fillStyle = '#172A20';
        ctx.fillRect(0, 0, 64, 64);

        // Ground shadows
        ctx.fillStyle = 'rgba(12, 25, 18, 0.55)';
        for (const [cx, cy, rx, ry] of [
          [22, 44, 13, 6],
          [44, 46, 12, 6],
          [33, 30, 14, 7],
        ]) {
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        const drawPine = (cx: number, topY: number, w: number, h: number, dark: string, light: string) => {
          ctx.fillStyle = '#4C3522';
          ctx.fillRect(cx - 2, topY + h - 2, 4, 8);
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.moveTo(cx, topY);
          ctx.lineTo(cx - w, topY + h);
          ctx.lineTo(cx + w, topY + h);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = light;
          ctx.beginPath();
          ctx.moveTo(cx, topY + 6);
          ctx.lineTo(cx - (w - 2), topY + h + 2);
          ctx.lineTo(cx + (w - 2), topY + h + 2);
          ctx.closePath();
          ctx.fill();
        };

        drawPine(32, 8, 13, 22, '#1F4A33', '#265B3F');
        drawPine(21, 20, 12, 21, '#24533A', '#2F6A4A');
        drawPine(44, 22, 11, 21, '#1F4932', '#2C6345');
        break;
      }

      case TerrainType.HILL: {
        ctx.fillStyle = '#2E2B22';
        ctx.fillRect(0, 0, 64, 64);

        ctx.fillStyle = '#433E2F';
        ctx.beginPath();
        ctx.moveTo(4, 52);
        ctx.bezierCurveTo(14, 28, 50, 28, 60, 52);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#564F3B';
        ctx.beginPath();
        ctx.moveTo(12, 52);
        ctx.bezierCurveTo(20, 34, 44, 34, 52, 52);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#756C51';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(21, 50);
        ctx.bezierCurveTo(26, 40, 38, 40, 43, 50);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(77, 71, 54, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(10, 38);
        ctx.bezierCurveTo(20, 20, 44, 20, 54, 38);
        ctx.stroke();
        break;
      }

      case TerrainType.VILLAGE: {
        ctx.fillStyle = '#322B20';
        ctx.fillRect(0, 0, 64, 64);

        ctx.fillStyle = 'rgba(69, 60, 46, 0.75)';
        ctx.beginPath();
        ctx.ellipse(32, 36, 24, 18, 0, 0, Math.PI * 2);
        ctx.fill();

        const drawCottage = (
          bx: number,
          by: number,
          bw: number,
          bh: number,
          wall: string,
          roof: string
        ) => {
          ctx.fillStyle = wall;
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = roof;
          ctx.beginPath();
          ctx.moveTo(bx - 3, by + 1);
          ctx.lineTo(bx + bw / 2, by - 12);
          ctx.lineTo(bx + bw + 3, by + 1);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#4A321F';
          ctx.fillRect(bx + bw * 0.37, by + bh - 8, 5, 8);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
          ctx.fillRect(bx + 2.5, by + 3, 3.5, 3.5);
        };

        drawCottage(11, 30, 19, 15, '#9E8B70', '#9E422E');
        drawCottage(35, 35, 18, 14, '#B09C7F', '#B44D36');
        break;
      }

      case TerrainType.WATER: {
        ctx.fillStyle = '#10364C';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = 'rgba(30, 77, 102, 0.55)';
        ctx.fillRect(0, 0, 64, 4);
        ctx.fillStyle = 'rgba(10, 37, 53, 0.7)';
        ctx.fillRect(0, 60, 64, 4);

        const ripples: [number, number, string, number][] = [
          [6, 20, 'rgba(50, 122, 158, 0.75)', 1.8],
          [10, 34, 'rgba(72, 152, 191, 0.55)', 1.5],
          [4, 48, 'rgba(50, 122, 158, 0.65)', 1.8],
        ];
        for (const [rx, ry, color, lw] of ripples) {
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(rx + 12, ry - 5, rx + 24, ry);
          ctx.quadraticCurveTo(rx + 36, ry + 5, rx + 48, ry);
          ctx.stroke();
        }
        break;
      }

      case TerrainType.MOUNTAIN: {
        ctx.fillStyle = '#232831';
        ctx.fillRect(0, 0, 64, 64);

        // Back peak
        ctx.fillStyle = '#3E4654';
        ctx.beginPath();
        ctx.moveTo(10, 56);
        ctx.lineTo(26, 18);
        ctx.lineTo(42, 56);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#2D333E';
        ctx.beginPath();
        ctx.moveTo(26, 18);
        ctx.lineTo(33, 34);
        ctx.lineTo(42, 56);
        ctx.lineTo(26, 56);
        ctx.closePath();
        ctx.fill();

        // Main alpine peak
        ctx.fillStyle = '#545E70';
        ctx.beginPath();
        ctx.moveTo(18, 58);
        ctx.lineTo(39, 10);
        ctx.lineTo(60, 58);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#363E4B';
        ctx.beginPath();
        ctx.moveTo(39, 10);
        ctx.lineTo(49, 34);
        ctx.lineTo(60, 58);
        ctx.lineTo(39, 58);
        ctx.closePath();
        ctx.fill();

        // Snow caps
        ctx.fillStyle = '#DCE4F0';
        ctx.beginPath();
        ctx.moveTo(39, 10);
        ctx.lineTo(32.5, 25);
        ctx.lineTo(38, 22);
        ctx.lineTo(41, 26);
        ctx.lineTo(45.5, 25);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(199, 210, 226, 0.85)';
        ctx.beginPath();
        ctx.moveTo(26, 18);
        ctx.lineTo(22, 28);
        ctx.lineTo(26, 26);
        ctx.lineTo(29.5, 28);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
  }

  // Crisp subtle tile border
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 63, 63);

  // Defense badge (+1 / +2 / +3) baked directly into the cached bitmap
  const def = TERRAIN_BONUSES[tile.terrain].defense;
  if (def > 0 && tile.terrain !== TerrainType.MOUNTAIN) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.68)';
    ctx.fillRect(46, 51, 15, 10);
    ctx.fillStyle = '#A7F3D0';
    ctx.font = 'bold 8px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`+${def}`, 53.5, 56.5);
  }

  ctx.restore();
}

/**
 * Single cached 1024x1024 Canvas bitmap for the entire 8x8 procedural wargame map.
 * Drawn ONCE per match in <1.5ms — 1 DOM node instead of 64 inline SVG trees.
 */
export const TerrainCanvas: React.FC<TerrainCanvasProps> = React.memo(({ tiles }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    for (let y = 0; y < tiles.length; y++) {
      const row = tiles[y];
      for (let x = 0; x < row.length; x++) {
        drawTile(ctx, row[x], tiles);
      }
    }
  }, [tiles]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_PX}
      height={CANVAS_PX}
      aria-hidden="true"
      className="block w-full h-full pointer-events-none select-none"
    />
  );
});

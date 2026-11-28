// Boden-Varianten: Rand dort, wo der Nachbar kein Boden ist. Läuft auch in Node.
import { Cell } from '../core/types.ts';
import type { TileGrid } from '../core/grid.ts';
import { grid, stamp, type PixelGrid } from './grid-ops.ts';
import { buildSprites } from './sprites.ts';
import type { WorldPalette } from './palette.ts';

export const GROUND_TILES = ['top', 'topL', 'topR', 'topLR', 'fill', 'fillL', 'fillR', 'fillLR'] as const;
/** Eiskacheln mit denselben acht Randvarianten, im Streifen hinter den Bodenkacheln. */
export const ICE_TILES = GROUND_TILES;

/** Bilder des dünnen Eises, heil und mit Rissstufe 1 bis 3. Es ist kein Boden-Autotile: `groundTileIndex` gibt -1, die WorldView zeichnet es. */
export const THIN_ICE_TEXTURES = ['thinIce0', 'thinIce1', 'thinIce2', 'thinIce3'] as const;

const isTerrain = (c: Cell) => c === Cell.Ground || c === Cell.Ice;

/**
 * Index im Kachelstreifen für eine Boden- oder Eiszelle, sonst -1: 0–7 Boden (GROUND_TILES), 8–15 Eis (ICE_TILES).
 * Rand dort, wo der Nachbar weder Boden noch Eis ist, so bleiben Boden und Eis an ihrer Naht offen.
 * Außerhalb des Levels zählt als Boden.
 */
export function groundTileIndex(g: TileGrid, cx: number, cy: number): number {
  const c = g.get(cx, cy);
  if (!isTerrain(c)) return -1;
  const top = !isTerrain(g.get(cx, cy - 1));
  const l = !isTerrain(g.get(cx - 1, cy));
  const r = !isTerrain(g.get(cx + 1, cy));
  return (c === Cell.Ice ? GROUND_TILES.length : 0) + (top ? 0 : 4) + (l ? 1 : 0) + (r ? 2 : 0);
}

/** Streifen aus 16 16×16-Kacheln: acht Boden-, dann acht Eiskacheln, je in der Reihenfolge von GROUND_TILES. */
export function buildGroundTileset(_w: WorldPalette, style?: 'burg'): PixelGrid {
  const sprites = buildSprites();
  const groundTop = style === 'burg' ? sprites.burgTop : sprites.groundTop;
  const groundFill = style === 'burg' ? sprites.burgFill : sprites.groundFill;
  const out = grid((GROUND_TILES.length + ICE_TILES.length) * 16, 16);
  const put = (names: readonly string[], top: PixelGrid, fill: PixelGrid, first: number) => names.forEach((name, i) => {
    const tile = (name.startsWith('top') ? top : fill).map((r) => r.slice());
    if (name.includes('L')) for (const row of tile) row[0] = 'o';
    if (name.endsWith('R')) for (const row of tile) row[15] = 'o';
    stamp(out, tile, (first + i) * 16, 0);
  });
  put(GROUND_TILES, groundTop, groundFill, 0);
  put(ICE_TILES, sprites.iceTop, sprites.iceFill, GROUND_TILES.length);
  return out;
}

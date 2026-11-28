import { describe, it, expect } from 'vitest';
import { TileGrid } from '../core/grid.ts';
import { parseLevel } from '../core/level.ts';
import { GROUND_TILES, ICE_TILES, THIN_ICE_TEXTURES, groundTileIndex, buildGroundTileset } from './tiles.ts';
import { BURG, WORLDS } from './palette.ts';

describe('Boden-Autotiling', () => {
  const g = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 1\n---\nP.....\n..###.\n..###.'));
  it('Boden mit Luft darüber und links ist topL, darunter fillL', () => {
    expect(GROUND_TILES[groundTileIndex(g, 2, 1)]).toBe('topL');
    expect(GROUND_TILES[groundTileIndex(g, 3, 2)]).toBe('fill');
    expect(GROUND_TILES[groundTileIndex(g, 4, 2)]).toBe('fillR');
    expect(groundTileIndex(g, 0, 0)).toBe(-1);
  });
  it('einzelne Säule ist topLR, am Levelrand gibt es keine Kante', () => {
    const s = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 1\n---\n.P.\n.#.\n###'));
    expect(GROUND_TILES[groundTileIndex(s, 1, 1)]).toBe('topLR');
    expect(GROUND_TILES[groundTileIndex(s, 0, 2)]).toBe('top');
  });
  it('Tileset ist 256×16 (acht Boden-, acht Eiskacheln) und Seitenränder sind dunkel', () => {
    const t = buildGroundTileset(WORLDS[0]);
    expect([t.length, t[0].length]).toEqual([16, 256]);
    const col = (x: number) => t.map((r) => r[x]);
    expect(col(1 * 16).every((c) => c === 'o')).toBe(true);        // topL, links
    expect(col(2 * 16 + 15).every((c) => c === 'o')).toBe(true);   // topR, rechts
    expect(col(4 * 16).every((c) => c === 'o')).toBe(false);       // fill, links offen
  });
});

describe('Eis-Kacheln', () => {
  const g = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 1\n---\nP......\n.IIII..\n.#####.'));
  const tile = (t: string[][], i: number) => t.map((r) => r.slice(i * 16, i * 16 + 16).join('')).join('|');
  it('Eis hat eigene Indizes hinter den Bodenkacheln, eine Reihe I hat oben eine durchgehende Kante', () => {
    expect(ICE_TILES.length).toBe(8);
    expect(ICE_TILES[groundTileIndex(g, 1, 1) - GROUND_TILES.length]).toBe('topL');
    expect(ICE_TILES[groundTileIndex(g, 2, 1) - GROUND_TILES.length]).toBe('top');
    expect(ICE_TILES[groundTileIndex(g, 3, 1) - GROUND_TILES.length]).toBe('top');
    expect(ICE_TILES[groundTileIndex(g, 4, 1) - GROUND_TILES.length]).toBe('topR');
  });
  it('Boden unter Eis hat keine eigene Oberkante, Boden neben Eis keine Seitenkante', () => {
    const s = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 1\n---\nP.....\n.II###\n.#####'));
    expect(GROUND_TILES[groundTileIndex(s, 2, 2)]).toBe('fill'); // Eis darüber, Boden daneben
    expect(GROUND_TILES[groundTileIndex(s, 3, 1)]).toBe('top');  // Eis links daneben: keine Seitenkante
  });
  it('die Eiskachel unterscheidet sich vom Boden und ist in jeder Welt dieselbe (das Tileset ignoriert die Palette, die Farben kommen erst beim Backen)', () => {
    const t = buildGroundTileset(WORLDS[0]);
    expect(buildGroundTileset(WORLDS[1])).toEqual(t);
    expect(tile(t, GROUND_TILES.length)).not.toBe(tile(t, 0));
    expect(tile(t, GROUND_TILES.length + 4)).not.toBe(tile(t, 4));
    // oberste Zeile ist die dunkle Umrandung, darunter Glanz
    expect(t[0].slice(128 + 32, 128 + 48).every((c) => c === 'o')).toBe(true);
    expect(t[1].slice(128 + 32, 128 + 48).some((c) => c === 'W')).toBe(true);
  });
});

describe('Burg-Stil', () => {
  it('Burg-Tileset hat dasselbe Format, andere Kacheln und dunkle Seitenränder', () => {
    const t = buildGroundTileset(BURG, 'burg');
    expect([t.length, t[0].length]).toEqual([16, 256]);
    expect(t.map((r) => r.join('')).join()).not.toBe(buildGroundTileset(WORLDS[0]).map((r) => r.join('')).join());
    expect(t.map((r) => r[16]).every((c) => c === 'o')).toBe(true); // topL, links
  });
  it('die Burg-Palette deckt alle Kachelbuchstaben ab', () => {
    expect(Object.keys(BURG.tiles).sort()).toEqual(['D', 'G', 'd', 'g', 'l', 'p']);
  });
});

describe('Dünnes Eis: Kacheln', () => {
  it('dünnes Eis ist kein Autotile (die WorldView zeichnet es) und hat vier Bilder', () => {
    const g = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 2\n---\nP....\n.DDD.\n#####'));
    expect(groundTileIndex(g, 2, 1)).toBe(-1);
    expect(THIN_ICE_TEXTURES).toEqual(['thinIce0', 'thinIce1', 'thinIce2', 'thinIce3']);
  });
  it('Eis neben dünnem Eis bekommt eine Seitenkante, der Boden darunter eine Oberkante', () => {
    const g = TileGrid.fromLevel(parseLevel('t', 'name: t\nworld: 2\n---\nP....\n.IDI.\n#####'));
    expect(ICE_TILES[groundTileIndex(g, 1, 1) - GROUND_TILES.length]).toBe('topLR');
    expect(GROUND_TILES[groundTileIndex(g, 2, 2)]).toBe('top');
  });
});

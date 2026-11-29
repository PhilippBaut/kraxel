import { describe, it, expect } from 'vitest';
import { BASE } from './palette.ts';
import { buildMapSprites, FULL_TILES, gateSprite, MAP_SPRITE_NAMES, mapGround, mapTileFor } from './map-tiles.ts';
import { WORLD_MAPS } from '../maps/index.ts';
import { buildSprites } from './sprites.ts';

const M: Record<string, string[][]> = buildMapSprites();

describe('Karten-Grafik', () => {
  it('liefert genau die benannten Sprites', () => {
    expect(Object.keys(M).sort()).toEqual([...MAP_SPRITE_NAMES].sort());
  });

  it('alle Raster sind rechteckig und nutzen nur Zeichen aus BASE', () => {
    for (const [name, g] of Object.entries(M)) {
      expect(new Set(g.map((r) => r.length)).size, name).toBe(1);
      for (const ch of g.flat()) expect(ch === '.' || ch in BASE, `${name}: ${ch}`).toBe(true);
    }
  });

  it('Kacheln und Punkte sind 16×16, die Marke 8×8', () => {
    for (const [name, g] of Object.entries(M)) {
      const size = name === 'mapMark' ? 8 : 16;
      expect([g.length, g[0].length], name).toEqual([size, size]);
    }
  });

  it('volle Kacheln füllen die Zelle, alle anderen lassen den Rand frei (nur Umrandung erlaubt)', () => {
    for (const name of FULL_TILES) expect(M[name].flat().includes('.'), name).toBe(false);
    const bad: string[] = [];
    for (const [name, g] of Object.entries(M)) {
      if (FULL_TILES.includes(name)) continue;
      const h = g.length, w = g[0].length;
      g.forEach((row, y) => row.forEach((c, x) => {
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        if (edge && c !== '.' && c !== 'o') bad.push(`${name} ${x},${y}:${c}`);
      }));
    }
    expect(bad).toEqual([]);
  });

  it('Namen kollidieren nicht mit den Spiel-Sprites', () => {
    const game = buildSprites();
    for (const name of Object.keys(M)) expect(name in game, name).toBe(false);
  });

  it('Punkt offen, gesperrt und geschafft unterscheiden sich, geschafft trägt ein weißes Kreuz', () => {
    const t = (n: string) => M[n].map((r) => r.join(''));
    expect(t('mapNodeOpen')).not.toEqual(t('mapNodeLocked'));
    expect(t('mapNodeDone')).not.toEqual(t('mapNodeOpen'));
    expect(M.mapNodeDone.flat().includes('W')).toBe(true);
    expect(M.mapNodeLocked.flat().includes('W')).toBe(false);
  });

  it('Eiswelt-Kacheln und der Pass-Wegweiser sind da; Schnee und Eis füllen die Zelle', () => {
    for (const n of ['mapSnowA', 'mapSnowB', 'mapIce', 'mapFir', 'mapIceRock', 'mapCrystal', 'mapGate']) expect(n in M, n).toBe(true);
    for (const n of ['mapSnowA', 'mapSnowB', 'mapIce']) expect(FULL_TILES.includes(n), n).toBe(true);
    expect(M.mapGate.flat().includes('A')).toBe(true); // der Pfeil
  });

  it('Kachelwahl: Welt 1 Wiese, Welt 2 Schnee; unbekannte Zeichen und Welten werfen', () => {
    expect([mapTileFor(1, '.'), mapTileFor(1, '~'), mapTileFor(1, 'T'), mapTileFor(1, '^'), mapTileFor(1, 'f')]).toEqual(['mapGrassA', 'mapWater', 'mapTree', 'mapHill', 'mapFlower']);
    expect([mapTileFor(2, '.'), mapTileFor(2, '~'), mapTileFor(2, 'T'), mapTileFor(2, '^'), mapTileFor(2, '*')]).toEqual(['mapSnowA', 'mapIce', 'mapFir', 'mapIceRock', 'mapCrystal']);
    expect(() => mapTileFor(2, 'f')).toThrow();
    expect(() => mapTileFor(3, '.')).toThrow();
    expect([mapGround(1, false), mapGround(1, true), mapGround(2, false), mapGround(2, true)]).toEqual(['mapGrassA', 'mapGrassB', 'mapSnowA', 'mapSnowB']);
    expect(() => mapGround(3, false)).toThrow();
  });

  it('jede Zeichenart jeder Karte hat eine Kachel', () => {
    for (const m of WORLD_MAPS) {
      for (const ch of new Set(m.tiles.join(''))) expect(() => mapTileFor(m.world, ch), `Welt ${m.world} "${ch}"`).not.toThrow();
    }
  });
});

describe('Pass-Schild', () => {
  it('gateSprite: rechts, links gespiegelt, oben eigenes Sprite', () => {
    expect(gateSprite('right')).toEqual({ texture: 'mapGate', flipX: false });
    expect(gateSprite('left')).toEqual({ texture: 'mapGate', flipX: true });
    expect(gateSprite('up')).toEqual({ texture: 'mapGateUp', flipX: false });
  });
  it('mapGateUp unterscheidet sich von mapGate', () => {
    expect(M.mapGateUp).not.toEqual(M.mapGate);
  });
});

import { describe, expect, it } from 'vitest';
import { BAKED_WORLDS, hazardTextureKeys, WORLD_LOOK, worldLook, worldTextureKeys } from './world-keys.ts';
import { LEVELS } from '../levels/index.ts';
import { parseLevel } from '../core/level.ts';

describe('worldTextureKeys', () => {
  it('Welt 1 und 2 haben eigene Kachel- und Hintergrundschlüssel', () => {
    expect(worldTextureKeys(1).tiles).toBe('tiles-w1');
    expect(worldTextureKeys(1).bg('sky')).toBe('bg-w1-sky');
    expect(worldTextureKeys(2).tiles).toBe('tiles-w2');
    expect(worldTextureKeys(2).bg('hills')).toBe('bg-w2-hills');
    expect(worldTextureKeys(2).bg('clouds')).toBe('bg-w2-clouds');
  });
  it('Burg-Stil: Welt 1 behält ihre Schlüssel, Welt 2 hat eine eisblaue Burg mit eigenen Schlüsseln', () => {
    expect(worldTextureKeys(1, 'burg').tiles).toBe('tiles-burg');
    expect(worldTextureKeys(1, 'burg').bg('far')).toBe('bg-burg-far');
    expect(worldTextureKeys(1, 'burg').bg('sky')).toBe('bg-burg-sky');
    expect(worldTextureKeys(2, 'burg').tiles).toBe('tiles-burg-w2');
    expect(worldTextureKeys(2, 'burg').bg('far')).toBe('bg-burg-w2-far');
    expect(worldTextureKeys(2, 'burg').bg('clouds')).toBe('bg-burg-w2-clouds');
  });
  it('eine unbekannte Welt ist ein Fehler', () => {
    expect(() => worldTextureKeys(0)).toThrow();
    expect(() => worldTextureKeys(99)).toThrow();
    expect(() => worldTextureKeys(1.5)).toThrow();
    expect(() => worldTextureKeys(99, 'burg')).toThrow();
  });
  it('eine Welt ohne gebackene Texturen ist ein Fehler, auch wenn die Palette existiert', () => {
    expect(() => worldTextureKeys(3)).toThrow(/Unbekannte Welt 3/);
  });
  it('jedes Level liegt in einer gebackenen Welt', () => {
    expect([...BAKED_WORLDS]).toEqual([1, 2]);
    for (const [id, text] of Object.entries(LEVELS)) {
      expect(BAKED_WORLDS as readonly number[], id).toContain(parseLevel(id, text).world);
    }
  });
});

describe('hazardTextureKeys', () => {
  it('Welt 1: Bachwasser und Felsbrocken; Welt 2: Eiswasser und Eiszapfen', () => {
    expect(hazardTextureKeys(1)).toEqual({ waterTop: ['waterTop1', 'waterTop2'], water: 'water', rock: 'fallRock', debris: 'debris' });
    expect(hazardTextureKeys(2)).toEqual({ waterTop: ['iceWaterTop1', 'iceWaterTop2'], water: 'iceWater', rock: 'icicle', debris: 'iceDebris' });
  });
  it('eine Welt ohne gebackene Texturen ist ein Fehler', () => {
    expect(() => hazardTextureKeys(3)).toThrow(/Unbekannte Welt 3/);
  });
});

describe('WORLD_LOOK: ein Eintrag je gebackene Welt', () => {
  it('hat genau die gebackenen Welten als Schlüssel', () => {
    expect(Object.keys(WORLD_LOOK).map(Number)).toEqual([...BAKED_WORLDS]);
  });
  it('Welt 1 liefert genau die alten Werte: Fels, Rumpeln, Staub, kein Versatz, violette Grube', () => {
    expect(worldLook(1)).toEqual({
      hazard: { waterTop: ['waterTop1', 'waterTop2'], water: 'water', rock: 'fallRock', debris: 'debris' },
      sounds: { rockWarn: 'rumble', rockBreak: 'rockBreak' },
      dust: [0xe0d0b0, 0x8a7a62], rockDx: 0, pitShade: 0x120a1e,
    });
  });
  it('Welt 2 liefert die Eis-Werte: Zapfen, Klirren, Eisstaub, 2 px Versatz, dunkles Eisblau in den Gruben', () => {
    const l = worldLook(2);
    expect(l.hazard.rock).toBe('icicle');
    expect(l.sounds).toEqual({ rockWarn: 'icicleWarn', rockBreak: 'icicleBreak' });
    expect(l.dust).toEqual([0xffffff, 0x8fd3f5]);
    expect(l.rockDx).toBe(-2);
    expect(l.pitShade).not.toBe(worldLook(1).pitShade);
    const [r, g, b] = [(l.pitShade >> 16) & 255, (l.pitShade >> 8) & 255, l.pitShade & 255];
    expect(b).toBeGreaterThan(r); // bläulich
    expect(b).toBeGreaterThan(g);
    expect(Math.max(r, g, b)).toBeLessThan(0x50); // dunkel
  });
  it('Welt 3 und andere ungebackene Welten sind ein Fehler', () => {
    expect(() => worldLook(3)).toThrow(/Unbekannte Welt 3/);
    expect(() => worldLook(0)).toThrow();
    expect(() => worldLook(1.5)).toThrow();
  });
});

import { describe, expect, it } from 'vitest';
import { BAKED_WORLDS, worldTextureKeys } from './world-keys.ts';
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
  it('Burg-Stil bleibt für alle Welten gleich', () => {
    expect(worldTextureKeys(2, 'burg').tiles).toBe('tiles-burg');
    expect(worldTextureKeys(2, 'burg').bg('far')).toBe('bg-burg-far');
    expect(worldTextureKeys(1, 'burg').bg('sky')).toBe('bg-burg-sky');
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

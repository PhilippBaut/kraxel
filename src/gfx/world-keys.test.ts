import { describe, expect, it } from 'vitest';
import { worldTextureKeys } from './world-keys.ts';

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
});

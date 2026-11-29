import { describe, it, expect } from 'vitest';
import { TileGrid, isWaterSurface } from './grid.ts';
import { Cell } from './types.ts';

describe('TileGrid', () => {
  it('außerhalb links/rechts ist Boden, oben/unten leer', () => {
    const g = new TileGrid(4, 3);
    expect(g.get(-1, 1)).toBe(Cell.Ground); expect(g.get(4, 1)).toBe(Cell.Ground);
    expect(g.get(1, -1)).toBe(Cell.Empty); expect(g.get(1, 3)).toBe(Cell.Empty);
  });
  it('versteckte Kiste ist nicht fest', () => {
    const g = new TileGrid(2, 2); g.set(0, 0, Cell.HiddenCrate);
    expect(g.isSolid(0, 0)).toBe(false);
  });
  it('Boden, Fels und Kisten sind fest', () => {
    const g = new TileGrid(5, 1);
    [Cell.Ground, Cell.Rock, Cell.Crate, Cell.CrateUsed].forEach((c, i) => g.set(i, 0, c));
    expect([0, 1, 2, 3, 4].map((x) => g.isSolid(x, 0))).toEqual([true, true, true, true, false]);
  });
});

describe('isWaterSurface', () => {
  const g = new TileGrid(3, 5);
  // Spalte 0: Luft, Wasser, Wasser. Spalte 1: dünnes Eis, Wasser, Wasser. Spalte 2: Boden, Wasser.
  for (const cx of [0, 1]) { g.set(cx, 2, Cell.Water); g.set(cx, 3, Cell.Water); }
  g.set(1, 1, Cell.ThinIce);
  g.set(2, 1, Cell.Ground);
  g.set(2, 2, Cell.Water);
  it('Wasser unter Luft ist Oberfläche, darunter Tiefe', () => {
    expect(isWaterSurface(g, 0, 2)).toBe(true);
    expect(isWaterSurface(g, 0, 3)).toBe(false);
  });
  it('Wasser unter dünnem Eis ist keine Oberfläche: der Kamm liegt in der Zelle des Eises', () => {
    expect(isWaterSurface(g, 1, 2)).toBe(false);
    expect(isWaterSurface(g, 1, 3)).toBe(false);
  });
  it('Wasser unter Boden zählt wie bisher als Oberfläche, Nicht-Wasser nie', () => {
    expect(isWaterSurface(g, 2, 2)).toBe(true);
    expect(isWaterSurface(g, 1, 1)).toBe(false);
    expect(isWaterSurface(g, 0, 0)).toBe(false);
  });
});

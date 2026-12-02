import { describe, expect, it } from 'vitest';
import { syncLength } from './list-sync.ts';

describe('syncLength', () => {
  it('wächst bis zur Länge der Quelle und legt nur neue Einträge an', () => {
    const list = ['a', 'b'];
    const made: number[] = [];
    expect(syncLength(list, 4, (i) => { made.push(i); return 'n' + i; })).toBe(true);
    expect(list).toEqual(['a', 'b', 'n2', 'n3']);
    expect(made).toEqual([2, 3]);
  });
  it('bei gleicher Länge geschieht nichts', () => {
    const list = ['a'];
    expect(syncLength(list, 1, () => { throw new Error('nicht aufrufen'); })).toBe(false);
    expect(list).toEqual(['a']);
  });
  it('schrumpft die Liste und räumt die überzähligen Einträge ab', () => {
    const list = ['a', 'b', 'c'];
    const dropped: string[] = [];
    expect(syncLength(list, 1, () => 'x', (s) => dropped.push(s))).toBe(true);
    expect(list).toEqual(['a']);
    expect(dropped).toEqual(['c', 'b']);
  });
});

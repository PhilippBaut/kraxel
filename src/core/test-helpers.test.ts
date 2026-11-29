// Der „natürliche Spieler“ der Level-Tests: was er als Wand ansieht.
import { describe, expect, it } from 'vitest';
import { istWand } from './test-helpers.ts';
import { Cell } from './types.ts';

describe('natürlicher Spieler: Wände', () => {
  it('feste Zellen sind Wände', () => {
    for (const c of [Cell.Ground, Cell.Rock, Cell.Ice, Cell.Crate, Cell.CrateUsed, Cell.LeafPad, Cell.ThinIce]) expect(istWand(c), `${c}`).toBe(true);
  });

  it('Luft, Wasser und versteckte Kisten sind keine Wand: durch eine versteckte Kiste läuft man hindurch', () => {
    for (const c of [Cell.Empty, Cell.Water, Cell.HiddenCrate]) expect(istWand(c), `${c}`).toBe(false);
  });
});

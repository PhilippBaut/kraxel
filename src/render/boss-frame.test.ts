import { describe, expect, it } from 'vitest';
import { frostbockFrame } from './boss-frame.ts';

describe('frostbockFrame', () => {
  it('jede Phase hat ein Bild, das es als Sprite gibt', async () => {
    const { buildSprites } = await import('../gfx/sprites.ts');
    const S = buildSprites();
    for (const p of ['paw', 'charge', 'dazed', 'turn', 'defeated'] as const) {
      for (const t of [0, 0.1, 0.3, 0.6]) expect(S[frostbockFrame(p, t)], `${p} @ ${t}`).toBeDefined();
    }
  });
  it('Scharren und Ansturm wechseln zwischen zwei Bildern, die übrigen Phasen sind fest', () => {
    expect(frostbockFrame('paw', 0)).toBe('frostPaw1');
    expect(frostbockFrame('paw', 0.5)).toBe('frostPaw2');
    expect(frostbockFrame('charge', 0)).toBe('frostCharge1');
    expect(frostbockFrame('charge', 1 / 12)).toBe('frostCharge2');
    expect(frostbockFrame('dazed', 3)).toBe('frostDazed');
    expect(frostbockFrame('turn', 3)).toBe('frostTurn');
    expect(frostbockFrame('defeated', 3)).toBe('frostDown');
  });
});

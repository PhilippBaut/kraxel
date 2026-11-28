import { describe, expect, it } from 'vitest';
import { carriesSling, hudSpecial } from './hud-items.ts';

describe('HUD-Gegenstände', () => {
  it('der Aktionsknopf gehört nur zur Schleuder', () => {
    expect(carriesSling('sling')).toBe(true);
    expect(carriesSling('crampons')).toBe(false);
    expect(carriesSling(null)).toBe(false);
  });
  it('das HUD-Symbol zeigt das Spezial-Item nur im laufenden Spiel', () => {
    expect(hudSpecial('playing', 'crampons')).toBe('crampons');
    expect(hudSpecial('playing', 'sling')).toBe('sling');
    expect(hudSpecial('playing', null)).toBeNull();
    expect(hudSpecial('dying', 'crampons')).toBeNull();
    expect(hudSpecial('goal', 'sling')).toBeNull();
  });
});

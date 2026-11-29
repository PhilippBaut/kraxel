// Platzhalter-Level 2-1 bis 2-F: gültig, kurz, mit Eis, beim Gipfelkreuz endbar. 2-2 hat zusätzlich das geheime Gipfelkreuz G.
import { describe, expect, it } from 'vitest';
import { createGame } from '../core/game.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import { runGame } from '../core/test-helpers.ts';
import type { GameEvent, Held } from '../core/types.ts';
import { LEVELS } from './index.ts';

const IDS = ['2-1', '2-2', '2-3', '2-4', '2-F'];
const rows = (id: string) => LEVELS[id].split('\n').slice(LEVELS[id].split('\n').indexOf('---') + 1);

describe('Platzhalter-Level', () => {
  for (const id of IDS) {
    it(`${id} ist gültig, kurz, mit Eis und trägt BAUSTELLE im Namen`, () => {
      const l = parseLevel(id, LEVELS[id]);
      expect(validateLevel(l, { requireEdelweiss: false, requireGoal: true })).toEqual([]);
      expect(l.world).toBe(2);
      expect(l.width).toBeGreaterThanOrEqual(40);
      expect(l.width).toBeLessThanOrEqual(60);
      expect(l.height).toBeGreaterThanOrEqual(12);
      expect(l.height).toBeLessThanOrEqual(14);
      expect(l.name).toMatch(/BAUSTELLE/);
      expect(rows(id).some((row) => row.includes('I'))).toBe(true);
    });
  }

  it('nur 2-2 hat ein geheimes Gipfelkreuz', () => {
    for (const id of IDS) {
      expect([id, parseLevel(id, LEVELS[id]).spawns.filter((s) => s.kind === 'secretGoal').length]).toEqual([id, id === '2-2' ? 1 : 0]);
    }
  });

  /** Läuft in eine Richtung und springt in festem Takt, solange das Level nicht beendet ist. */
  const dauerlauf = (s: ReturnType<typeof createGame>, dir: Partial<Held> = { right: true }) => {
    const events: GameEvent[] = [];
    for (let i = 0; i < 40 && s.phase !== 'goal'; i++) events.push(...runGame(s, [[{ ...dir, jump: true }, 30]]));
    return events;
  };

  it('Dauerlauf mit Sprüngen erreicht in jedem Platzhalter das normale Ziel', () => {
    for (const id of IDS) {
      const ev = dauerlauf(createGame(parseLevel(id, LEVELS[id])));
      expect([id, ev.find((e) => e.type === 'goal')]).toEqual([id, expect.objectContaining({ exit: 'normal' })]);
    }
  });

  it('in 2-2 führt ein Lauf nach links die kurze Treppe hinauf zum geheimen Gipfelkreuz G', () => {
    const ev = dauerlauf(createGame(parseLevel('2-2', LEVELS['2-2'])), { left: true });
    expect(ev.find((e) => e.type === 'goal')).toEqual(expect.objectContaining({ exit: 'secret' }));
  });
});

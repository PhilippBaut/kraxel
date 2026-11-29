// Platzhalter-Level 2-2 bis 2-F: gültig, kurz, mit Eis, beim Gipfelkreuz endbar. 2-2 hat zusätzlich das geheime Gipfelkreuz G.
// 2-1 ist inzwischen ein echtes Level (eigene Tests in level-2-1.test.ts).
import { describe, expect, it } from 'vitest';
import { createGame, stepGame } from '../core/game.ts';
import { STEP, TILE } from '../config.ts';
import { emptyHeld, InputSampler } from '../core/input-frame.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import { natuerlicherSpieler, runGame } from '../core/test-helpers.ts';
import type { GameEvent, Held } from '../core/types.ts';
import { LEVELS } from './index.ts';

const IDS = ['2-2', '2-3', '2-4', '2-F'];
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

  /** Natürlicher Spieler (siehe `natuerlicherSpieler`), als Text: `ok`, `Tod bei Kachel …`, `falscher Ausgang` oder `Zeitüberschreitung bei Kachel …`. */
  const natuerlich = (id: string, trigger: number, walk: boolean): string => {
    const r = natuerlicherSpieler(parseLevel(id, LEVELS[id]), trigger, walk);
    if (r.ende === 'ziel') return 'ok';
    if (r.ende === 'falscherAusgang') return 'falscher Ausgang';
    return `${r.ende === 'tod' ? 'Tod' : 'Zeitüberschreitung'} bei Kachel ${r.kachel.toFixed(1)}`;
  };

  it('ein natürlicher Spieler erreicht in jedem Platzhalter bei jeder Auslöse-Entfernung, gehend und rennend, das normale Ziel', () => {
    const fehler: string[] = [];
    let n = 0;
    for (const id of IDS) {
      for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
        for (const walk of [false, true]) {
          n++;
          const r = natuerlich(id, trigger, walk);
          if (r !== 'ok') fehler.push(`${id} a=${trigger} ${walk ? 'gehen' : 'rennen'}: ${r}`);
        }
      }
    }
    expect(n).toBe(48);
    expect(fehler).toEqual([]);
  });

  /** Erste Spalte mit dünnem Eis (die erste Kette im Level) oder -1. */
  const kettenStart = (id: string): number => {
    const l = parseLevel(id, LEVELS[id]);
    for (let x = 0; x < l.width; x++) for (let y = 0; y < l.height; y++) if (l.cells[y * l.width + x] === Cell.ThinIce) return x;
    return -1;
  };

  it('wer beim Auftauchen der Kette am Bildrand loslässt, bleibt am Leben (2-3, 2-F)', () => {
    for (const id of ['2-3', '2-F']) {
      const kette = kettenStart(id);
      expect(kette, id).toBeGreaterThan(0);
      const g = createGame(parseLevel(id, LEVELS[id]));
      const sampler = new InputSampler();
      let losgelassen = false;
      let tot = false;
      for (let f = 0; f < 900 && !tot; f++) {
        const b = g.player.body;
        // Sichtweite hochkant: etwa 9,7 Kacheln vor Kraxel (siehe Eiswelt-Regeln).
        if (!losgelassen && kette - (b.x + b.w) / TILE <= 9.7) losgelassen = true;
        const ev = stepGame(g, sampler.sample({ ...emptyHeld(), right: !losgelassen }), DEFAULT_TUNING, { x: Math.max(0, b.x - 128), w: 256 }, STEP);
        if (ev.some((e) => e.type === 'death')) tot = true;
      }
      expect([id, losgelassen, tot]).toEqual([id, true, false]);
    }
  });

  it('2-4: vor der Grube höchstens 6 Eiskacheln, hinter der Grube ein Landeplatz vor der Wand', () => {
    const l = parseLevel('2-4', LEVELS['2-4']);
    const reihe = 11;
    const gruben = [...Array(l.width).keys()].filter((x) => l.cells[reihe * l.width + x] === Cell.Empty);
    expect(gruben.length).toBeGreaterThan(0);
    let eis = 0;
    for (let x = gruben[0]! - 1; x >= 0 && l.cells[reihe * l.width + x] === Cell.Ice; x--) eis++;
    expect(eis).toBeLessThanOrEqual(6);
    const hinten = gruben[gruben.length - 1]! + 1;
    const wand = [...Array(l.width).keys()].find((x) => x > hinten && l.cells[(reihe - 1) * l.width + x] !== Cell.Empty)!;
    expect(wand - hinten).toBeGreaterThanOrEqual(1);
  });
});

import { describe, it, expect } from 'vitest';
import { STEP, TILE } from '../config.ts';
import { createGame, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import { held, placePlayer, runGame } from '../core/test-helpers.ts';
import type { Script } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { Held } from '../core/types.ts';
import { LEVELS } from './index.ts';

const lv = parseLevel('uebungsplatz-eis', LEVELS['uebungsplatz-eis']);
const at = (cx: number, cy: number) => lv.cells[cy * lv.width + cx];
const floor = lv.height - 5; // Reihe, in der Kraxel auf dem Boden steht
const spawnsOf = (kind: string) => lv.spawns.filter((sp) => sp.kind === kind);
const crateCols = (item: string) => [...lv.crates].filter(([, c]) => c.kind === 'item' && c.item === item).map(([i]) => i % lv.width);

const iceCols = [...Array(lv.width).keys()].filter((cx) => at(cx, lv.height - 1) === Cell.Ice);
const waterCols = [...Array(lv.width).keys()].filter((cx) => at(cx, lv.height - 1) === Cell.Water);
/** Erste Grube und die Eisfläche unmittelbar davor. */
const pitStart = waterCols[0]!;
const pitEnd = waterCols[waterCols.length - 1]! + 1; // erste Kachel hinter der Grube
const iceBeforePit = (() => {
  let n = 0;
  while (at(pitStart - 1 - n, lv.height - 1) === Cell.Ice) n++;
  return n;
})();

describe('Übungsplatz Eis: Aufbau', () => {
  it('ist gültig, spielt in Welt 2 und hat ein Ziel, aber kein Edelweiß', () => {
    expect(validateLevel(lv, { requireEdelweiss: false, requireGoal: true })).toEqual([]);
    expect(lv.world).toBe(2);
    expect(lv.name).toBe('Übungsplatz Eis');
    expect(spawnsOf('goal').length).toBe(1);
    expect(spawnsOf('edelweiss').length).toBe(0);
  });
  it('enthält Eis, Eiswasser, eine Steigeisen-Kiste und mindestens 2 Eiszapfen über freiem Boden', () => {
    expect(iceCols.length).toBeGreaterThan(0);
    expect(waterCols.length).toBeGreaterThan(0);
    expect(crateCols('crampons').length).toBe(1);
    const rocks = spawnsOf('fallingRock');
    expect(rocks.length).toBeGreaterThanOrEqual(2);
    for (const r of rocks) {
      expect(at(r.cx, lv.height - 1), 'Boden unter dem Zapfen').not.toBe(Cell.Water);
      for (let cy = r.cy + 1; cy <= floor; cy++) expect(at(r.cx, cy), `frei unter Zapfen ${r.cx}`).toBe(Cell.Empty);
    }
  });
  it('hat ein Steinmännchen in der Mitte und lässt vor dem Ziel Platz für weitere Abschnitte', () => {
    const s = spawnsOf('checkpoint');
    expect(s.length).toBe(1);
    expect(s[0]!.cx).toBeGreaterThan(lv.width * 0.35);
    expect(s[0]!.cx).toBeLessThan(lv.width * 0.65);
    const goal = spawnsOf('goal')[0]!;
    let plain = 0;
    for (let cx = goal.cx - 1; cx > s[0]!.cx; cx--) {
      let flat = at(cx, lv.height - 1) === Cell.Ground;
      for (let cy = 0; cy < lv.height - 4; cy++) if (at(cx, cy) !== Cell.Empty) flat = false;
      if (!flat) break;
      plain++;
    }
    expect(plain).toBeGreaterThanOrEqual(40);
  });
  it('Regel Sicht: vor der Grube ist die Eisfläche höchstens 6 Kacheln lang', () => {
    expect(iceBeforePit).toBeGreaterThanOrEqual(3);
    expect(iceBeforePit).toBeLessThanOrEqual(6);
  });
});

/** Ein Lauf mit Eingaben je Bild, eine Sampler-Instanz über den ganzen Lauf (Sprungkante bleibt korrekt). */
function drive(s: GameState, frames: number, input: (i: number, s: GameState) => Partial<Held>): void {
  const sampler = new InputSampler();
  for (let i = 0; i < frames; i++) stepGame(s, sampler.sample(held(input(i, s))), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
}
const alive = (s: GameState) => s.player.mode !== 'dead';
const pastPit = (s: GameState) => s.player.body.x > pitEnd * TILE && s.player.grounded;

describe('Übungsplatz Eis: Grube mit Eiswasser ist fair', () => {
  const startCx = pitStart - iceBeforePit - 10;

  it('früh loslassen: Kraxel bleibt an der Kante stehen und kommt mit Sprung aus dem Stand heil hinüber', () => {
    for (const releaseAfter of [60, 70, 80, 90, 100]) {
      const s = createGame(lv);
      placePlayer(s, startCx, floor);
      let release = -1;
      drive(s, 600, (i, st) => {
        const b = st.player.body;
        if (i < releaseAfter) return { right: true };
        if (release < 0 && b.vx === 0 && st.player.grounded) release = i;
        if (release < 0) return {}; // rutschen lassen
        const edge = pitStart * TILE - (b.x + b.w / 2);
        return edge < 6 ? { right: true, jump: true } : { right: true };
      });
      expect(alive(s), `loslassen ${releaseAfter}`).toBe(true);
      expect(pastPit(s), `loslassen ${releaseAfter}`).toBe(true);
    }
  });

  it('erst an der Kante abspringen: mit Anlauf über die Eisfläche klappt es ebenfalls', () => {
    let ok = 0;
    for (let lead = -6; lead <= 4; lead += 2) {
      const s = createGame(lv);
      placePlayer(s, startCx, floor);
      drive(s, 400, (_i, st) => {
        const b = st.player.body;
        const edge = pitStart * TILE - (b.x + b.w / 2);
        return { right: true, jump: edge < lead + 2 && edge > -24 };
      });
      if (alive(s) && pastPit(s)) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(5);
  });

  it('Eiswasser ist tödlich: wer von der Kante hineinspringt oder fällt, stirbt', () => {
    const s = createGame(lv);
    placePlayer(s, pitStart - 1, floor);
    drive(s, 40, () => ({ right: true, jump: true }));
    const mid = pitStart + 1; // Sprung zu kurz: Kraxel steht mitten über der Grube
    placePlayer(s, mid, floor + 1);
    drive(s, 60, () => ({}));
    expect(s.phase === 'dying' || s.phase === 'gameOver' || s.player.mode === 'dead').toBe(true);
  });
});

describe('Übungsplatz Eis: Steigeisen und die hohe Wand', () => {
  const tCx = crateCols('crampons')[0]!;
  const hCx = crateCols('helm').filter((cx) => cx < iceCols[0]!);
  /** Erste Wand nach der Steigeisen-Kiste: Boden in der Standreihe, links davon frei. */
  const wallCx = (() => {
    for (let cx = tCx + 1; cx < lv.width; cx++) if (at(cx, floor) === Cell.Ground && at(cx - 1, floor) === Cell.Empty) return cx;
    return -1;
  })();
  const wallRight = (() => {
    let cx = wallCx;
    while (at(cx + 1, floor) === Cell.Ground) cx++;
    return cx + 1;
  })();
  const goalCx = spawnsOf('goal')[0]!.cx;

  function overWall(s: GameState, script: Script): boolean {
    runGame(s, script);
    return s.player.body.x > wallRight * TILE;
  }
  function fresh(crampons: boolean): GameState {
    const s = createGame(lv);
    s.player.helm = true;
    if (crampons) s.player.special = 'crampons';
    return s;
  }
  function standingClimb(crampons: boolean, wait: number): boolean {
    const s = fresh(crampons);
    placePlayer(s, wallCx - 1, floor);
    return overWall(s, [[{ right: true }, 30], [{}, wait], [{ right: true, up: true, jump: true }, 370]]);
  }
  function runUpClimb(crampons: boolean, startCx: number, jumpAt: number): boolean {
    const s = fresh(crampons);
    placePlayer(s, startCx, floor);
    return overWall(s, [[{ right: true }, jumpAt], [{ right: true, up: true, jump: true }, 400 - jumpAt]]);
  }

  it('die Wand ist genau 8 Kacheln hoch und liegt hinter der Steigeisen-Kiste', () => {
    expect(wallCx).toBeGreaterThan(tCx);
    let h = 0;
    while (at(wallCx, floor - h) === Cell.Ground) h++;
    expect(h).toBe(8);
    expect(wallRight).toBeLessThan(goalCx);
  });

  it('ohne Steigeisen nie zu schaffen (Stand und Anlauf, viele Zeitpunkte)', () => {
    for (let wait = 10; wait < 90; wait += 4) expect(standingClimb(false, wait), `Stand ${wait}`).toBe(false);
    for (const startCx of [wallCx - 23, wallCx - 20, wallCx - 16, wallCx - 12, wallCx - 8, wallCx - 4, wallCx - 2]) {
      for (let j = 1; j < 200; j += 3) expect(runUpClimb(false, startCx, j), `Anlauf ${startCx}/${j}`).toBe(false);
    }
  });

  it('mit Steigeisen immer aus dem Stand zu schaffen', () => {
    for (let wait = 10; wait < 90; wait += 4) expect(standingClimb(true, wait), `Stand ${wait}`).toBe(true);
  });

  it('Sackgasse ausgeschlossen: ohne Helm gibt die H-Kiste den Helm, die T-Kiste die Steigeisen, dann geht die Wand', () => {
    expect(hCx.length).toBe(1);
    expect(hCx[0]!).toBeLessThan(iceCols[0]!);
    const s = createGame(lv);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    placePlayer(s, hCx[0]!, floor);
    runGame(s, [[{ jump: true }, 12], [{}, 40], [{ right: true }, 30]]);
    expect(s.player.helm).toBe(true);
    expect(alive(s)).toBe(true);
    expect(s.player.special).toBeNull();
    placePlayer(s, tCx, floor);
    runGame(s, [[{ jump: true }, 12], [{}, 40], [{ right: true }, 100]]);
    expect(s.player.special).toBe('crampons');
    placePlayer(s, wallCx - 1, floor);
    expect(overWall(s, [[{ right: true }, 30], [{}, 20], [{ right: true, up: true, jump: true }, 370]])).toBe(true);
  });
});

const WALL_CX = (() => { for (let cx = crateCols('crampons')[0]! + 1; cx < lv.width; cx++) if (at(cx, floor) === Cell.Ground && at(cx - 1, floor) === Cell.Empty) return cx; return -1; })();

describe('Übungsplatz Eis: vom Start bis zum Ziel', () => {
  it('Kraxel mit Steigeisen erreicht das Ziel mit einem echten Lauf (Grube übersprungen, Wand erklettert)', () => {
    const s = createGame(lv);
    s.player.helm = true;
    s.player.special = 'crampons';
    drive(s, 1500, (_i, st) => {
      const b = st.player.body, mid = b.x + b.w / 2;
      const nearPit = mid > (pitStart - 1.5) * TILE && mid < pitStart * TILE;
      const nearWall = mid > (WALL_CX - 1.2) * TILE && mid < (WALL_CX + 6) * TILE;
      return { right: true, jump: nearPit || nearWall, up: nearWall };
    });
    expect(s.phase).toBe('goal');
  });
});

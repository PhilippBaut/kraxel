import { describe, it, expect } from 'vitest';
import { STEP, TILE } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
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
/** Die erste Grube (zusammenhängende Wasserspalten); die Kette aus dünnem Eis weiter hinten ist eine eigene (siehe unten). */
const waterCols = (() => {
  const all = [...Array(lv.width).keys()].filter((cx) => at(cx, lv.height - 1) === Cell.Water);
  return all.filter((cx, i) => cx === all[0]! + i);
})();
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
      let flat = at(cx, lv.height - 1) === Cell.Ground || at(cx, lv.height - 1) === Cell.Ice; // der Pinguin-Abschnitt hat Eisflächen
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

describe('Übungsplatz Eis: Grube, voller Lauf und Loslassen am Eiseingang (Schlussreview)', () => {
  const iceStartCx = pitStart - iceBeforePit;
  it('aus vollem Lauf an jeder Stelle des Eiseingangs losgelassen: Kraxel bleibt auf dem Eis und fällt nicht in die Grube', () => {
    for (const rel of [-32, -16, -8, 0, 4, 8, 12, 16]) {
      const s = createGame(lv);
      placePlayer(s, iceStartCx - 15, floor);
      let released = false;
      const sampler = new InputSampler();
      for (let i = 0; i < 400; i++) {
        const b = s.player.body, mid = b.x + b.w / 2;
        if (!released && mid >= iceStartCx * TILE + rel) released = true;
        stepGame(s, sampler.sample(held({ right: !released })), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
        expect(s.phase, `loslassen Eis${rel >= 0 ? '+' : ''}${rel}, Bild ${i}`).toBe('playing');
      }
      const b = s.player.body;
      expect(b.vx).toBe(0);
      expect(b.x + b.w / 2, `Eis${rel}: bleibt an der Kante`).toBeLessThan(pitStart * TILE + 4); // die Fußmitte darf kurz über der Kante stehen (Gnade der Eiskante)
      expect(s.player.grounded).toBe(true);
    }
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

/** Reihe der Bodenoberfläche, auch die der dünnen Eiszellen (Kraxel steht in Reihe `floor` darüber). */
const surface = floor + 1;
/** Kette aus dünnem Eis über Eiswasser (Reihe `surface`): Spalten von `chainStart` bis vor `chainEnd`, danach eine offene Wasserlücke. */
const chain = [...Array(lv.width).keys()].filter((cx) => at(cx, surface) === Cell.ThinIce);
const chainStart = chain[0]!;
const chainEnd = chain[chain.length - 1]! + 1;
const gapEnd = (() => { let cx = chainEnd; while (at(cx, surface) === Cell.Water) cx++; return cx; })(); // erste feste Spalte hinter der Lücke

const WALL_CX = (() => { for (let cx = crateCols('crampons')[0]! + 1; cx < lv.width; cx++) if (at(cx, floor) === Cell.Ground && at(cx - 1, floor) === Cell.Empty) return cx; return -1; })();

describe('Übungsplatz Eis: vom Start bis zum Ziel', () => {
  it('Kraxel mit Steigeisen erreicht das Ziel mit einem echten Lauf (Grube übersprungen, Wand erklettert)', () => {
    const s = createGame(lv);
    s.player.helm = true;
    s.player.special = 'crampons';
    drive(s, 1500, (_i, st) => {
      const b = st.player.body, mid = b.x + b.w / 2;
      const nearPit = mid > (pitStart - 1.5) * TILE && mid < pitStart * TILE;
      const nearChain = mid > (chainEnd - 0.5) * TILE && mid < (chainEnd + 2.5) * TILE; // am Ende der Kette abspringen, Sprungtaste halten (volle Höhe)
      const nearWall = mid > (WALL_CX - 1.2) * TILE && mid < (WALL_CX + 6) * TILE;
      return { right: true, jump: nearPit || nearWall || nearChain, up: nearWall };
    });
    expect(s.phase).toBe('goal');
  });
});

describe('Übungsplatz Eis: Kette aus dünnem Eis', () => {
  const checkpointCx = spawnsOf('checkpoint')[0]!.cx;
  const goalCx = spawnsOf('goal')[0]!.cx;
  const gap = gapEnd - chainEnd;
  /** Letzte Spalte, bei der noch Anlauf auf Fels ist; der Läufer startet hier, am Steinmännchen. */
  const startCx = checkpointCx + 1;
  const over = (s: GameState) => s.player.mode !== 'dead' && s.phase === 'playing' && s.player.body.x > gapEnd * TILE && s.player.grounded;
  /** Absprung `lead` px vor dem Ende der Kette (negativ: danach). */
  const jumpAt = (lead: number) => (_i: number, st: GameState): Partial<Held> => {
    const b = st.player.body, edge = chainEnd * TILE - (b.x + b.w / 2);
    return { right: true, jump: edge < lead && edge > -40 };
  };
  const maxProgress = (s: GameState) => Math.max(...s.thinIce.cells.map((k) => s.thinIce.progress[k]!));

  it('Aufbau: genau 4 D in einer Reihe über Eiswasser, dahinter eine Lücke, vor und hinter fester Boden', () => {
    expect(chain.length).toBe(4);
    expect(chain[chain.length - 1]! - chainStart + 1).toBe(chain.length); // zusammenhängend
    for (const cx of chain) {
      for (let cy = surface + 1; cy < lv.height; cy++) expect(at(cx, cy), `unter D ${cx}`).toBe(Cell.Water);
      expect(at(cx, floor), `über D ${cx}`).toBe(Cell.Empty);
    }
    expect(at(chainStart - 1, surface)).toBe(Cell.Ground);
    expect(at(gapEnd, surface)).toBe(Cell.Ground);
    expect(gap).toBeGreaterThanOrEqual(4);
  });
  it('Sicht hochkant (256 px): beim Betreten der Kette ist das ferne Ufer schon im Bild', () => {
    const view = { w: 256, h: 256 }, levelPx = { w: lv.width * TILE, h: lv.height * TILE };
    {
      const s = createGame(lv);
      placePlayer(s, startCx, floor); // Anlauf vom Steinmännchen
      const cam = createCamera(s.player, view, levelPx);
      const sampler = new InputSampler();
      for (let i = 0; i < 400 && s.player.body.x + s.player.body.w / 2 < chainStart * TILE; i++) {
        stepGame(s, sampler.sample(held({ right: true })), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP);
        stepCamera(cam, s.player, view, levelPx, STEP);
      }
      expect(s.player.body.x + s.player.body.w / 2, 'Kette erreicht').toBeGreaterThanOrEqual(chainStart * TILE);
      expect(cam.x + view.w, `Ufer (Spalte ${gapEnd}) sichtbar`).toBeGreaterThan(gapEnd * TILE + 4);
    }
  });
  it('liegt hinter dem Steinmännchen und lässt vor dem Ziel mindestens 25 flache Spalten für den Pinguin-Abschnitt', () => {
    expect(chainStart).toBeGreaterThan(checkpointCx + 8); // Anlaufstrecke
    expect(goalCx - gapEnd).toBeGreaterThanOrEqual(25);
    for (let cx = gapEnd; cx < goalCx; cx++) {
      expect([Cell.Ground, Cell.Ice], `Boden ${cx}`).toContain(at(cx, lv.height - 1));
      for (let cy = 0; cy < lv.height - 4; cy++) expect(at(cx, cy), `frei ${cx}/${cy}`).toBe(Cell.Empty);
    }
  });
  it('im Rennen geht es: Anlauf vom Steinmännchen, Absprung am Ende der Kette, keine Zelle bricht, viele Zeitpunkte', () => {
    for (let lead = -2; lead <= 20; lead += 2) {
      const s = createGame(lv);
      placePlayer(s, startCx, floor);
      let broke = 0;
      const sampler = new InputSampler();
      for (let i = 0; i < 400 && !over(s); i++) { // bis zur Landung hinter der Lücke; dahinter beginnt der Pinguin-Abschnitt
        for (const e of stepGame(s, sampler.sample(held(jumpAt(lead)(i, s))), DEFAULT_TUNING, { x: 0, w: 512 }, STEP)) if (e.type === 'iceBreak') broke++;
      }
      expect(broke, `Absprung ${lead}`).toBe(0);
      expect(maxProgress(s), `Absprung ${lead}`).toBeLessThan(0.5);
      expect(over(s), `Absprung ${lead}`).toBe(true);
    }
  });
  it('im Gehen nicht: wer nur im Gehtempo antippt (kürzer als die Laufverzögerung), springt zu kurz und fällt ins Eiswasser', () => {
    for (let lead = -4; lead <= 30; lead += 2) {
      const s = createGame(lv);
      placePlayer(s, chainStart - 6, floor);
      const sampler = new InputSampler();
      let died = false;
      for (let i = 0; i < 500 && !died; i++) {
        const j = jumpAt(lead)(i, s);
        stepGame(s, sampler.sample(held({ right: i % 33 < 25, jump: j.jump })), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
        if (s.player.mode === 'dead') died = true;
      }
      expect(died, `Absprung ${lead}`).toBe(true);
    }
  });
  it('wer auf der Kette stehen bleibt, dem bricht sie unter den Füßen weg, und er fällt ins Eiswasser', () => {
    const s = createGame(lv);
    placePlayer(s, chainStart + 1, floor);
    const ev = runGame(s, [[{}, 40]]);
    expect(ev.some((e) => e.type === 'iceBreak')).toBe(true);
    runGame(s, [[{}, 60]]);
    expect(s.phase === 'dying' || s.player.mode === 'dead').toBe(true);
  });
});

describe('Übungsplatz Eis: Pinguin-Abschnitt', () => {
  const goalCx = spawnsOf('goal')[0]!.cx;
  const penguins = spawnsOf('penguin');
  const beetles = spawnsOf('beetle');
  const viewH = 256;
  const levelPx = { w: lv.width * TILE, h: lv.height * TILE };

  it('Aufbau: mindestens 2 Pinguine auf Eis hinter der Lücke, ein Käfer auf derselben Eisfläche', () => {
    expect(penguins.length).toBeGreaterThanOrEqual(2);
    for (const p of penguins) {
      expect(p.cx).toBeGreaterThan(gapEnd);
      expect(p.cx).toBeLessThan(goalCx);
      expect(at(p.cx, p.cy + 1), `Eis unter Pinguin ${p.cx}`).toBe(Cell.Ice);
    }
    const first = penguins[0]!;
    expect(beetles.some((b) => b.cx < first.cx && first.cx - b.cx <= 6 && at(b.cx, b.cy + 1) === Cell.Ice), 'Käfer zwischen Eingang und erstem Pinguin').toBe(true);
  });

  it('der Pinguin rutscht auf Kraxel zu und besiegt den Käfer dazwischen, bevor er Kraxel trifft', () => {
    const first = penguins[0]!, beetle = beetles.find((b) => b.cx < first.cx)!;
    const s = createGame(lv);
    s.player.helm = true;
    placePlayer(s, first.cx - 6, floor); // gerade noch in Reichweite des Pinguins
    const sampler = new InputSampler();
    const cam = createCamera(s.player, { w: 512, h: viewH }, levelPx);
    const events: Array<{ type: string }> = [];
    for (let i = 0; i < 300 && !events.some((e) => e.type === 'enemyDefeated' || e.type === 'hurt'); i++) {
      events.push(...stepGame(s, sampler.sample(held({})), DEFAULT_TUNING, { x: cam.x, w: 512 }, STEP));
      stepCamera(cam, s.player, { w: 512, h: viewH }, levelPx, STEP);
    }
    const kinds = events.map((e) => e.type);
    expect(kinds).toContain('penguinSlide');
    expect(kinds.indexOf('enemyDefeated')).toBeGreaterThanOrEqual(0);
    expect(kinds).not.toContain('hurt');
    expect(s.enemies.find((e) => e.kind === 'beetle')!.alive).toBe(false);
    expect(s.enemies.find((e) => e.kind === 'penguin')!.alive).toBe(true);
  });

  /**
   * Der Bot rennt nach rechts; vor einem Gegner vor ihm springt er: auf einen rutschenden Pinguin zu aus 20–75 px,
   * auf einen watschelnden Pinguin oder einen Käfer aus 10–42 px. Den Rest des Levels (Grube, Kette, Wand) fährt er wie im Test oben.
   */
  function botRun(viewW: number): { s: GameState; events: Array<{ type: string }> } {
    const s = createGame(lv);
    s.player.helm = true;
    s.player.special = 'crampons';
    const view = { w: viewW, h: viewH };
    const cam = createCamera(s.player, view, levelPx);
    const sampler = new InputSampler();
    const events: Array<{ type: string }> = [];
    for (let i = 0; i < 2600 && s.phase === 'playing'; i++) {
      const b = s.player.body, mid = b.x + b.w / 2;
      const nearPit = mid > (pitStart - 1.5) * TILE && mid < pitStart * TILE;
      const nearChain = mid > (chainEnd - 0.5) * TILE && mid < (chainEnd + 2.5) * TILE;
      const nearWall = mid > (WALL_CX - 1.2) * TILE && mid < (WALL_CX + 6) * TILE;
      let dodge = false;
      for (const e of s.enemies) {
        if (!e.alive) continue;
        const dx = e.body.x + e.body.w / 2 - mid;
        if (e.kind === 'penguin' && e.mode === 'slide') dodge ||= dx > 20 && dx < 75;
        else dodge ||= dx > 10 && dx < 42;
      }
      events.push(...stepGame(s, sampler.sample(held({ right: true, jump: nearPit || nearWall || nearChain || dodge, up: nearWall })), DEFAULT_TUNING, { x: cam.x, w: viewW }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
    }
    return { s, events };
  }

  it('ein Lauf von P zum Ziel mit wachen Pinguinen und echter Kamera bleibt ohne Treffer (hochkant, mittel, quer)', () => {
    for (const viewW of [256, 416, 512]) {
      const { s, events } = botRun(viewW);
      const kinds = events.map((e) => e.type);
      expect(kinds.filter((t) => t === 'hurt'), `Bild ${viewW}: Treffer`).toEqual([]);
      expect(s.phase, `Bild ${viewW}`).toBe('goal');
      expect(kinds, `Bild ${viewW}: ein Pinguin war wach und rutschte`).toContain('penguinSlide');
    }
  });
});

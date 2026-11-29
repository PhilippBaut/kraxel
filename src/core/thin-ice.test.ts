import { describe, expect, it } from 'vitest';
import { STEP, TILE } from '../config.ts';
import { killPlayer, respawn, restartLevel, stepGame } from './game.ts';
import type { GameState } from './game.ts';
import { InputSampler } from './input-frame.ts';
import { createThinIce, THIN_ICE_LANDING_LOAD, THIN_ICE_TIME } from './thin-ice.ts';
import { gameFrom, held, placePlayer, runGame } from './test-helpers.ts';
import { DEFAULT_TUNING } from './tuning.ts';
import { Cell } from './types.ts';
import type { GameEvent, Held } from './types.ts';

/** Zwei dünne Eiszellen (Spalte 4 und 5) in Reihe 8, darunter freie Luft bis zum Boden in Reihe 11. */
const ROWS = [
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....................',
  '....DD..............',
  '....................',
  '....................',
  '####################',
];
const DOWN_TILE = 11 * TILE;
const types = (ev: Array<{ type: string }>) => ev.map((e) => e.type);

/** Ein Schritt mit gedrückten Tasten; liefert die Events dieses Schritts. */
function step(s: GameState, sampler: InputSampler, input: Partial<Held> = {}): GameEvent[] {
  return stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
}

function level(): GameState {
  const s = gameFrom(ROWS);
  placePlayer(s, 4, 7);
  return s;
}
/** Wartet das erste Aufsetzen ab und nimmt dessen Landelast wieder weg: die Stehzeit-Tests messen nur das Stehen. */
function settle(s: GameState, sampler: InputSampler): void {
  for (let i = 0; i < 60 && !s.player.grounded; i++) step(s, sampler);
  s.thinIce.progress.fill(0);
}
const progress = (s: GameState, cx: number, cy = 8) => s.thinIce.progress[s.grid.index(cx, cy)]!;

describe('Dünnes Eis: Aufbau', () => {
  it('D wird als feste Zelle ThinIce gelesen', () => {
    const s = level();
    expect(s.grid.get(4, 8)).toBe(Cell.ThinIce);
    expect(s.grid.isSolid(4, 8)).toBe(true);
    expect(THIN_ICE_TIME).toBe(0.5);
  });
  it('der Fortschritt ist ein einziges Float32Array je Zelle, anfangs 0', () => {
    const s = level();
    expect(s.thinIce.progress).toBeInstanceOf(Float32Array);
    expect(s.thinIce.progress.length).toBe(s.grid.width * s.grid.height);
    expect(s.thinIce.progress.every((v) => v === 0)).toBe(true);
    expect(createThinIce(s.level).progress.length).toBe(s.thinIce.progress.length);
  });
  it('man kann darauf stehen und rutscht nicht: gleiche Bremswege wie auf Fels', () => {
    const run = (floor: string) => {
      const s = gameFrom([...Array(7).fill('.'.repeat(40)), floor.repeat(40).slice(0, 40), '#'.repeat(40)]);
      placePlayer(s, 2, 6);
      runGame(s, [[{ right: true }, 40], [{}, 40]]);
      return { x: s.player.body.x, vx: s.player.body.vx };
    };
    const onD = run('D');
    const onRock = run('#');
    expect(onD.vx).toBe(0);
    expect(onD.x).toBe(onRock.x);
  });
});

describe('Dünnes Eis: Rissstufen und Bruch', () => {
  it('Kraxel steht still: Stufe 1, 2, 3 bei 1/4, 2/4, 3/4 und Bruch nach 0,5 s (je ±1 Schritt)', () => {
    const s = level();
    const sampler = new InputSampler();
    const at: Record<string, number> = {};
    settle(s, sampler);
    for (let i = 1; i <= 45; i++) {
      for (const e of step(s, sampler)) {
        if (e.type === 'iceCrack') at[`stage${e.stage}`] = i;
        if (e.type === 'iceBreak') at.break = i;
      }
    }
    const n = THIN_ICE_TIME / STEP;
    expect(Math.abs(at.stage1! - n / 4)).toBeLessThanOrEqual(1);
    expect(Math.abs(at.stage2! - n / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(at.stage3! - (3 * n) / 4)).toBeLessThanOrEqual(1);
    expect(Math.abs(at.break! - n)).toBeLessThanOrEqual(1);
  });
  it('die Events tragen die Zelle; danach ist sie leer und Kraxel fällt', () => {
    const s = level();
    const ev = runGame(s, [[{}, 45]]);
    expect(ev).toContainEqual({ type: 'iceCrack', cx: 4, cy: 8, stage: 1 });
    expect(ev).toContainEqual({ type: 'iceBreak', cx: 4, cy: 8 });
    expect(s.grid.get(4, 8)).toBe(Cell.Empty);
    expect(s.player.body.y + s.player.body.h).toBeGreaterThan(9 * TILE);
    runGame(s, [[{}, 60]]);
    expect(s.player.body.y + s.player.body.h).toBe(DOWN_TILE);
    expect(s.player.grounded).toBe(true);
  });
  it('Abspringen nach 0,3 s und Landen: Bruch nach weiteren 0,2 s Stehen', () => {
    const s = level();
    const sampler = new InputSampler();
    settle(s, sampler);
    for (let i = 0; i < 18; i++) step(s, sampler);
    expect(progress(s, 4)).toBeCloseTo(0.3, 3);
    step(s, sampler, { jump: true });
    let air = 0;
    while (!s.player.grounded && air < 200) { step(s, sampler); air++; }
    expect(air).toBeGreaterThan(5);
    expect(progress(s, 4)).toBeGreaterThan(0.3 - 1e-3); // bleibt stehen, wird nicht zurückgesetzt
    // Die Landung nach dem Sprung kostet eine Rissstufe (0,125 s); der Rest ist Stehen.
    expect(progress(s, 4)).toBeLessThan(0.3 + THIN_ICE_LANDING_LOAD + 4 * STEP);
    const rest = THIN_ICE_TIME - progress(s, 4);
    let stood = 0, broke = false;
    for (let i = 0; i < 40 && !broke; i++) {
      for (const e of step(s, sampler)) if (e.type === 'iceBreak') broke = true;
      stood++;
    }
    expect(broke).toBe(true);
    expect(Math.abs(stood - rest / STEP)).toBeLessThanOrEqual(3);
  });
  it('Stoß von unten gegen D: kein Riss, kein Bruch', () => {
    const s = gameFrom(ROWS);
    placePlayer(s, 4, 10);
    const ev = runGame(s, [[{ jump: true }, 30], [{}, 30]]);
    expect(types(ev)).not.toContain('iceCrack');
    expect(types(ev)).not.toContain('iceBreak');
    expect(s.grid.get(4, 8)).toBe(Cell.ThinIce);
    expect(progress(s, 4)).toBe(0);
  });
  it('ein Käfer läuft über D: kein Fortschritt, kein Bruch', () => {
    const rows = [...ROWS];
    rows[7] = '....kk..............';
    rows[8] = '..DDDDDDDD..........';
    const s = gameFrom(rows);
    placePlayer(s, 15, 10);
    const x0 = s.enemies[0]!.body.x;
    const ev = runGame(s, [[{}, 240]]);
    expect(s.enemies[0]!.body.x).not.toBe(x0);
    expect(types(ev)).not.toContain('iceBreak');
    expect(s.thinIce.progress.every((v) => v === 0)).toBe(true);
  });
});

describe('Dünnes Eis: Landelast (Schlussreview Important 2)', () => {
  /** Lässt Kraxel (über der Zelle 4) einmal hüpfen und wieder landen; liefert die Events des Landeschritts. */
  function hop(s: GameState, sampler: InputSampler): GameEvent[] {
    step(s, sampler, { jump: true });
    for (let i = 0; i < 200; i++) {
      const ev = step(s, sampler);
      if (ev.some((e) => e.type === 'land')) return ev;
    }
    throw new Error('keine Landung');
  }
  it('eine Landung ergibt Fortschritt 0,125 und die Rissstufe 1 im Landeschritt', () => {
    const s = level();
    const sampler = new InputSampler();
    let ev: GameEvent[] = [];
    for (let i = 0; i < 60 && !ev.some((e) => e.type === 'land'); i++) ev = step(s, sampler);
    expect(types(ev)).toContain('land');
    expect(progress(s, 4)).toBeCloseTo(0.125, 5);
    expect(ev).toContainEqual({ type: 'iceCrack', cx: 4, cy: 8, stage: 1 });
  });
  it('Hüpfen auf der Stelle bricht D nach höchstens 4 Landungen', () => {
    const s = level();
    const sampler = new InputSampler();
    settle(s, sampler);
    let landings = 0, broke = false;
    while (!broke && landings < 8) {
      for (const e of hop(s, sampler)) if (e.type === 'iceBreak') broke = true;
      landings++;
    }
    expect(broke).toBe(true);
    expect(landings).toBeLessThanOrEqual(4);
  });
  it('ein Lauf über eine Kette aus 4 D, ohne Landung darauf, bricht nichts', () => {
    const rows = ['.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30),
      '####DDDD######################', 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', '#'.repeat(30)];
    const s = gameFrom(rows);
    placePlayer(s, 1, 7);
    const ev = runGame(s, [[{ right: true }, 90]]);
    expect(types(ev)).not.toContain('iceBreak');
    expect(s.player.body.x).toBeGreaterThan(9 * TILE);
  });
  it('die Landelast zählt für beide Zellen über der Naht', () => {
    const s = gameFrom(ROWS);
    placePlayer(s, 4, 6);
    s.player.body.x = 5 * TILE - s.player.body.w / 2;
    const sampler = new InputSampler();
    for (let i = 0; i < 60 && !s.player.grounded; i++) step(s, sampler);
    expect(progress(s, 4)).toBeCloseTo(0.125, 5);
    expect(progress(s, 5)).toBeCloseTo(0.125, 5);
  });
});

describe('Dünnes Eis: nur wo Kraxel steht (Review Focus 1)', () => {
  it('über der Grenze zweier D sammeln beide; bricht eine, fällt er nicht, die zweite bricht danach', () => {
    const s = level();
    const sampler = new InputSampler();
    for (let i = 0; i < 15; i++) step(s, sampler); // Zelle 4: 0,25 s
    const b = s.player.body;
    b.x = 5 * TILE - b.w / 2; // genau über der Naht
    let broke4 = -1, broke5 = -1;
    for (let i = 1; i <= 60; i++) {
      for (const e of step(s, sampler)) {
        if (e.type === 'iceBreak' && e.cx === 4) broke4 = i;
        if (e.type === 'iceBreak' && e.cx === 5) broke5 = i;
      }
      if (i === 5) {
        expect(progress(s, 5)).toBeGreaterThan(0); // beide sammeln
        expect(progress(s, 4)).toBeGreaterThan(0.25);
      }
      if (i === broke4) {
        expect(s.grid.get(5, 8)).toBe(Cell.ThinIce);
        expect(s.player.grounded).toBe(true);
        expect(b.y + b.h).toBe(8 * TILE);
      }
    }
    expect(broke4).toBeGreaterThan(0);
    expect(broke5).toBeGreaterThan(broke4);
    expect(s.grid.get(5, 8)).toBe(Cell.Empty);
  });
  it('ohne Boden unter den Füßen (in der Luft) sammelt nichts', () => {
    const s = gameFrom(ROWS);
    placePlayer(s, 4, 3);
    runGame(s, [[{}, 10]]);
    expect(s.thinIce.progress.every((v) => v === 0)).toBe(true);
  });
});

describe('Dünnes Eis: Stampfen', () => {
  it('Stampfen bricht D sofort, iceBreak im Aufprallschritt', () => {
    const s = gameFrom(ROWS);
    placePlayer(s, 4, 5);
    const sampler = new InputSampler();
    step(s, sampler);
    step(s, sampler, { down: true });
    let hit: GameEvent[] | null = null;
    for (let i = 0; i < 80 && !hit; i++) {
      const ev = step(s, sampler);
      if (ev.some((e) => e.type === 'poundLand')) hit = ev;
    }
    expect(hit).not.toBeNull();
    expect(hit).toContainEqual({ type: 'iceBreak', cx: 4, cy: 8 });
    expect(s.grid.get(4, 8)).toBe(Cell.Empty);
    expect(s.grid.get(5, 8)).toBe(Cell.ThinIce); // nur die Zelle unter ihm
    for (let i = 0; i < 80; i++) step(s, sampler);
    expect(s.player.body.y + s.player.body.h).toBe(DOWN_TILE); // fällt weiter
  });
});

describe('Dünnes Eis: Tod und Neustart (Review Focus 2)', () => {
  function damaged(): GameState {
    const s = level();
    runGame(s, [[{}, 45]]); // Zelle 4 gebrochen, Kraxel am Fallen
    runGame(s, [[{}, 60]]);
    s.thinIce.progress[s.grid.index(5, 8)] = 0.3; // die zweite hat einen Riss
    return s;
  }
  const intact = (s: GameState) => {
    expect(s.grid.get(4, 8)).toBe(Cell.ThinIce);
    expect(s.grid.get(5, 8)).toBe(Cell.ThinIce);
    expect(s.thinIce.progress.every((v) => v === 0)).toBe(true);
  };
  it('nach dem Respawn sind alle D wieder heil, Fortschritt 0', () => {
    const s = damaged();
    killPlayer(s);
    respawn(s);
    intact(s);
  });
  it('NOCHMAL (restartLevel) setzt ebenfalls zurück', () => {
    const s = damaged();
    restartLevel(s);
    intact(s);
  });
  it('der Tod im Spiel (stepGame bis zum Respawn) setzt zurück, dasselbe Array bleibt', () => {
    const s = damaged();
    const arr = s.thinIce.progress;
    killPlayer(s);
    for (let i = 0; i < 100 && s.phase === 'dying'; i++) runGame(s, [[{}, 1]]);
    expect(s.phase).toBe('playing');
    intact(s);
    expect(s.thinIce.progress).toBe(arr);
  });
});

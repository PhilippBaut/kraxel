// Nur für Tests: baut ein Raster aus Textzeilen, lässt Spieler und Spiel laufen und liefert den „natürlichen Spieler“ für Level-Tests.
import { Cell } from './types.ts';
import type { GameEvent, Held } from './types.ts';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from './camera.ts';
import { TileGrid } from './grid.ts';
import { emptyHeld, InputSampler } from './input-frame.ts';
import { createGame, stepGame } from './game.ts';
import type { GameState, Session } from './game.ts';
import { parseLevel } from './level.ts';
import type { LevelData } from './level.ts';
import { stepPlayer } from './player.ts';
import type { PlayerState } from './player.ts';
import { DEFAULT_TUNING } from './tuning.ts';
import type { Tuning } from './tuning.ts';

/** `#` Ground, `I` Ice, `B` Rock, `K` Crate, `U` CrateUsed, `V` HiddenCrate, `L` LeafPad, `W` Water, `D` ThinIce, alles andere leer. */
export function gridFrom(rows: string[]): TileGrid {
  const width = Math.max(...rows.map((r) => r.length));
  const g = new TileGrid(width, rows.length);
  const map: Record<string, Cell> = {
    '#': Cell.Ground, I: Cell.Ice, B: Cell.Rock, K: Cell.Crate, U: Cell.CrateUsed, V: Cell.HiddenCrate, L: Cell.LeafPad, W: Cell.Water, D: Cell.ThinIce,
  };
  rows.forEach((row, cy) => {
    for (let cx = 0; cx < row.length; cx++) g.set(cx, cy, map[row[cx]!] ?? Cell.Empty);
  });
  return g;
}

/** Flacher Boden in Reihe 10, 40 Spalten breit. */
export const FLAT = gridFrom([...Array(10).fill('.'.repeat(40)), '#'.repeat(40)]);

export function held(p: Partial<Held> = {}): Held {
  return { ...emptyHeld(), ...p };
}

/** Eingabe und Anzahl Schritte. */
export type Script = Array<[Partial<Held>, number]>;

export function runPlayer(p: PlayerState, grid: TileGrid, script: Script, t: Tuning = DEFAULT_TUNING) {
  const sampler = new InputSampler();
  const events: GameEvent[] = [];
  const headCells: Array<[number, number]> = [];
  const poundCells: Array<[number, number]> = [];
  let minY = p.body.y;
  let maxVy = p.body.vy;
  for (const [input, steps] of script) {
    for (let i = 0; i < steps; i++) {
      const r = stepPlayer(p, sampler.sample(held(input)), grid, t, STEP);
      events.push(...r.events);
      headCells.push(...r.headCells);
      poundCells.push(...r.poundCells);
      minY = Math.min(minY, p.body.y);
      maxVy = Math.max(maxVy, p.body.vy);
    }
  }
  return { events, headCells, poundCells, minY, maxVy };
}

/** Baut ein Spiel aus Textzeilen (Kopfzeilen werden davor gesetzt). `header`: weitere Kopfzeilen, z. B. `plattform: 4 8 3 h 6 2 stamm`. */
export function gameFrom(rows: string[], session?: Session, header: string[] = []): GameState {
  return createGame(parseLevel('test', ['name: test', 'world: 1', ...header, '---', ...rows].join('\n')), session);
}

/** Setzt Kraxel mit den Füßen auf die Unterkante der Zelle, waagerecht mittig, ohne Tempo. Helm und übriger Zustand bleiben, `grounded` erkennt der nächste Schritt. */
export function placePlayer(s: GameState, cx: number, cy: number): void {
  const p = s.player, b = p.body;
  b.x = cx * TILE + (TILE - b.w) / 2;
  b.y = (cy + 1) * TILE - b.h;
  b.vx = 0;
  b.vy = 0;
  p.mode = 'normal';
  p.grounded = false;
  s.playerPrevBottom = b.y + b.h;
}

/** Lässt das Spiel mit festem Schritt laufen und sammelt alle Ereignisse. */
export function runGame(s: GameState, script: Script, t: Tuning = DEFAULT_TUNING): GameEvent[] {
  const sampler = new InputSampler();
  const events: GameEvent[] = [];
  for (const [input, steps] of script) {
    for (let i = 0; i < steps; i++) {
      events.push(...stepGame(s, sampler.sample(held(input)), t, { x: 0, w: 512 }, STEP));
    }
  }
  return events;
}

/** Wie ein Lauf des natürlichen Spielers endete; `kachel` ist die linke Körperkante in Kacheln. */
export interface NatuerlichesEnde { ende: 'ziel' | 'tod' | 'falscherAusgang' | 'zeit'; kachel: number }

/** Sieht der natürliche Spieler die Zelle als Wand? Luft, Wasser und versteckte Kisten nicht: durch eine versteckte Kiste läuft man hindurch. */
export function istWand(c: Cell): boolean {
  return c !== Cell.Empty && c !== Cell.Water && c !== Cell.HiddenCrate;
}

/**
 * „Natürlicher Spieler“: hält rechts und springt voll (20 Bilder gehalten), sobald in `trigger` Kacheln vor ihm eine Wand, eine Grube,
 * Wasser oder dünnes Eis liegt. `walk`: lässt alle 20 Bilder für ein Bild los und kommt so nie ins Rennen. Er läuft mit echter Kamera
 * (Bildbreite `viewW`), Gegner werden also wie im Spiel geweckt; auf Gegner reagiert er nicht.
 */
export function natuerlicherSpieler(level: LevelData, trigger: number, walk: boolean, viewW = 256, maxSchritte = 3000): NatuerlichesEnde {
  const g = createGame(level);
  const view = { w: viewW, h: VIEW_H }, levelPx = { w: level.width * TILE, h: level.height * TILE };
  const cam = createCamera(g.player, view, levelPx);
  const sampler = new InputSampler();
  let sprungBeginn = -1000;
  for (let f = 0; f < maxSchritte; f++) {
    const b = g.player.body;
    const fussReihe = Math.floor((b.y + b.h - 1) / TILE);
    const vorn = (b.x + b.w) / TILE;
    if (g.player.grounded && f - sprungBeginn > 20) {
      for (let dx = 0; dx <= trigger; dx += 0.25) {
        const cx = Math.floor(vorn + dx);
        const vorne = g.grid.get(cx, fussReihe);
        const unten = g.grid.get(cx, fussReihe + 1);
        const wand = istWand(vorne);
        const grube = unten === Cell.Empty || unten === Cell.Water || unten === Cell.ThinIce;
        if (wand || grube) { sprungBeginn = f; break; }
      }
    }
    const rechts = !(walk && f % 20 === 19);
    const ev = stepGame(g, sampler.sample({ ...emptyHeld(), right: rechts, jump: f - sprungBeginn < 20 }), DEFAULT_TUNING, { x: cam.x, w: viewW }, STEP);
    stepCamera(cam, g.player, view, levelPx, STEP);
    for (const e of ev) {
      if (e.type === 'death') return { ende: 'tod', kachel: b.x / TILE };
      if (e.type === 'goal') return { ende: e.exit === 'normal' ? 'ziel' : 'falscherAusgang', kachel: b.x / TILE };
    }
  }
  return { ende: 'zeit', kachel: g.player.body.x / TILE };
}

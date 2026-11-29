// Dünnes Eis (Zeichen `D`): fest wie Eis, aber es bricht nach 0,5 s unter Kraxels Füßen.
import { TILE } from '../config.ts';
import type { GameState } from './game.ts';
import type { LevelData } from './level.ts';
import type { TileGrid } from './grid.ts';
import { Cell } from './types.ts';
import type { GameEvent } from './types.ts';

/** So lange (s) muss Kraxel insgesamt auf einer Zelle gestanden haben, bis sie bricht. */
export const THIN_ICE_TIME = 0.5;
/** Die Risse haben 3 Stufen; sie beginnen bei 1/4, 2/4 und 3/4 der Zeit, der Bruch kommt bei 4/4. */
export const THIN_ICE_STAGES = 4;
/** Jede Landung auf dünnem Eis kostet eine Rissstufe (1/4 der Zeit): Hüpfen auf der Stelle spart also keine Stehzeit. */
export const THIN_ICE_LANDING_LOAD = THIN_ICE_TIME / THIN_ICE_STAGES;
/** Geteilte leere Ergebnisliste: nicht verändern. */
const NO_EVENTS: GameEvent[] = [];
/** Rundungsspielraum, damit 30 Schritte à 1/60 s sicher 0,5 s ergeben (Float32 und Summenfehler). */
const EPS = 1e-6;

export interface ThinIceState {
  /** Stehzeit (s) je Zelle, Index wie `TileGrid.index`. Einmal angelegt, danach nur noch gefüllt. */
  progress: Float32Array;
  /** Indizes aller `D`-Zellen des Levels, einmal angelegt; `resetThinIce` setzt sie damit wieder ein. */
  cells: readonly number[];
}

export function createThinIce(level: LevelData): ThinIceState {
  const cells: number[] = [];
  level.cells.forEach((c, i) => { if (c === Cell.ThinIce) cells.push(i); });
  return { progress: new Float32Array(level.width * level.height), cells };
}

/** Alles heil: Fortschritt 0 und jede `D`-Zelle wieder `ThinIce` (nach Tod und bei NOCHMAL). */
export function resetThinIce(s: ThinIceState, grid: TileGrid): void {
  s.progress.fill(0);
  for (const i of s.cells) grid.cells[i] = Cell.ThinIce;
}

/** Rissstufe 0 (heil) bis 3 zu einer Stehzeit. */
export function thinIceStage(progress: number): 0 | 1 | 2 | 3 {
  return Math.min(THIN_ICE_STAGES - 1, Math.floor((progress / THIN_ICE_TIME) * THIN_ICE_STAGES + EPS)) as 0 | 1 | 2 | 3;
}

/** Die Zelle bricht auf einmal, z. B. beim Stampfen. Zerfällt nur, wenn dort noch dünnes Eis ist. */
export function breakThinIce(s: GameState, cx: number, cy: number): GameEvent[] {
  if (s.grid.get(cx, cy) !== Cell.ThinIce) return NO_EVENTS;
  s.grid.set(cx, cy, Cell.Empty);
  s.thinIce.progress[s.grid.index(cx, cy)] = 0;
  return [{ type: 'iceBreak', cx, cy }];
}

/**
 * Ein Schritt: Nur Zellen, auf denen Kraxel wirklich steht, sammeln Stehzeit. Er muss dafür am Boden sein (`grounded`),
 * und die Zelle muss in der Spanne unter seinen Füßen liegen, derselben, die auch `isOnGround` prüft. Steht er über der
 * Naht zweier Zellen, sammeln beide. Wer abspringt, behält den Fortschritt; er wird nie zurückgesetzt.
 * Setzt Kraxel in diesem Schritt auf (`landed`), kostet das einmalig `THIN_ICE_LANDING_LOAD` statt der Stehzeit des Schritts.
 * Stöße von unten, Gegner und Kiesel zählen nicht, hier läuft nur Kraxels Stehen und Landen.
 * Liefert meist eine geteilte leere Liste: nicht verändern.
 */
export function stepThinIce(s: GameState, dt: number, landed = false): GameEvent[] {
  const p = s.player, b = p.body;
  if (!p.grounded || p.mode === 'dead' || p.mode === 'goal' || s.thinIce.cells.length === 0) return NO_EVENTS;
  const x0 = Math.floor(b.x / TILE), x1 = Math.ceil((b.x + b.w) / TILE) - 1;
  const y0 = Math.floor((b.y + b.h) / TILE), y1 = Math.ceil((b.y + b.h + 1) / TILE) - 1;
  const add = landed ? THIN_ICE_LANDING_LOAD : dt;
  let events = NO_EVENTS;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (s.grid.get(cx, cy) !== Cell.ThinIce) continue;
      const i = s.grid.index(cx, cy);
      const before = thinIceStage(s.thinIce.progress[i]!);
      const now = s.thinIce.progress[i]! + add;
      s.thinIce.progress[i] = now;
      if (now >= THIN_ICE_TIME - EPS) {
        if (events === NO_EVENTS) events = [];
        events.push(...breakThinIce(s, cx, cy));
        continue;
      }
      for (let st = before + 1; st <= thinIceStage(now); st++) (events === NO_EVENTS ? (events = []) : events).push({ type: 'iceCrack', cx, cy, stage: st as 1 | 2 | 3 });
    }
  }
  return events;
}

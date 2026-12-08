// Frostbock Ferdl: der Festungsboss der Eiswelt. Er scharrt, rennt gegen die Arenawand, ist benommen und dreht um.
// Arena, Tür, Blitz, Schonzeit, Liegen und Gipfelkreuz teilt er mit dem Murmelkönig (`boss.ts`). Kein Phaser, kein DOM.
import { TILE } from '../config.ts';
import { bossTouch } from './boss.ts';
import type { BossState } from './boss.ts';
import { moveBody } from './collide.ts';
import type { GameState } from './game.ts';
import { addIcicle } from './rockfall.ts';
import { DEFAULT_TUNING } from './tuning.ts';
import type { Tuning } from './tuning.ts';
import type { GameEvent } from './types.ts';

/** Scharren am Platz (s); je Treffer um `FROST_PAW_STEP` kürzer. */
export const FROST_PAW = 1.0;
export const FROST_PAW_STEP = 0.25;
/** Ansturmtempo in Kacheln/s; je Treffer kommt `FROST_CHARGE_STEP` dazu. */
export const FROST_CHARGE = 6;
export const FROST_CHARGE_STEP = 1.5;
/** Benommen: so lange (s) ist der Frostbock verwundbar. */
export const FROST_STUN = 1.5;
export const FROST_TURN = 0.4;
/** Am Anfang von `turn` tut Berührung noch nicht weh (s): Kraxel kann im benommenen Körper stehen und sich lösen (wie `BOSS_THROW_GRACE`). */
export const FROST_TURN_GRACE = 0.2;
/** So viele Zapfen löst jeder Aufprall aus. */
export const FROST_ICICLES = 2;
/** Die Kacheln direkt vor der Prallwand, in die kein Zapfen fällt (der Frostbock steht dort). */
const WALL_FRONT = 3;
const GRAVITY = 900;
const EPS = 1e-9;

/** Nächster Wert eines kleinen LCG (deterministisch, ohne `Math.random`). */
function lcg(x: number): number {
  return (Math.imul(x, 1664525) + 1013904223) >>> 0;
}

/**
 * Zwei verschiedene Arena-Spalten für die Aufprall-Zapfen. Ausgeschlossen sind die Spalten unter dem Körper und die 3 Spalten
 * direkt vor der Wand, gegen die er geprallt ist (`bumpDir` 1: rechte Wand, -1: linke). Dieselbe `seed` ergibt dieselben Spalten.
 */
export function frostIcicleColumns(arena: { x0: number; x1: number }, bossBody: { x: number; w: number }, bumpDir: 1 | -1, seed: number): [number, number] {
  const bodyLo = Math.floor(bossBody.x / TILE), bodyHi = Math.floor((bossBody.x + bossBody.w - EPS) / TILE);
  const wallLo = bumpDir > 0 ? arena.x1 - (WALL_FRONT - 1) : arena.x0;
  const wallHi = bumpDir > 0 ? arena.x1 : arena.x0 + (WALL_FRONT - 1);
  const free: number[] = [];
  for (let cx = arena.x0; cx <= arena.x1; cx++) {
    if (cx >= bodyLo && cx <= bodyHi) continue;
    if (cx >= wallLo && cx <= wallHi) continue;
    free.push(cx);
  }
  let r = lcg(lcg((seed >>> 0) + 1));
  const a = free.splice((r >>> 8) % free.length, 1)[0]!;
  r = lcg(r);
  const b = free[(r >>> 8) % free.length]!;
  return [a, b];
}

/** Zelle, in der der Zapfen hängt: unter der untersten festen Zelle über dem Arenaboden (der Decke); ohne Decke oben im Level. */
function icicleRow(s: GameState, cx: number, floorRow: number): number {
  for (let cy = floorRow - 1; cy >= 0; cy--) if (s.grid.isSolid(cx, cy)) return cy + 1;
  return 0;
}

/** Ein Schritt des Frostbocks: Phasenfolge, Berührung mit Kraxel. Läuft erst, wenn die Arenatür zu ist. */
export function stepFrostbock(s: GameState, dt: number, t: Tuning = DEFAULT_TUNING, jumpHeld = false): GameEvent[] {
  const b = s.boss;
  if (!b || b.kind !== 'frostbock' || !s.arena?.closed) return [];
  const events: GameEvent[] = [];
  b.invuln = Math.max(0, b.invuln - dt);
  b.flash = Math.max(0, b.flash - dt);
  if (s.phase !== 'playing') return events;
  stepPhase(s, b, s.arena, dt, events);
  if (s.phase === 'playing') events.push(...bossTouch(s, b, t, jumpHeld));
  return events;
}

function stepPhase(s: GameState, b: BossState, a: { x0: number; x1: number }, dt: number, events: GameEvent[]): void {
  const body = b.body;
  b.t += dt;
  switch (b.phase) {
    case 'paw': {
      const d = Math.sign(s.player.body.x + s.player.body.w / 2 - (body.x + body.w / 2)); // er schaut zu Kraxel
      if (d !== 0) b.dir = d > 0 ? 1 : -1;
      if (b.t >= FROST_PAW - FROST_PAW_STEP * b.hits - EPS) {
        b.phase = 'charge';
        b.t = 0;
        events.push({ type: 'bossCharge', dir: b.dir });
      }
      break;
    }
    case 'charge': {
      body.vx = b.dir * (FROST_CHARGE + FROST_CHARGE_STEP * b.hits) * TILE;
      body.vy += GRAVITY * dt;
      const m = moveBody(body, dt, s.grid);
      if (m.left || m.right) bump(s, b, a, events);
      break;
    }
    case 'dazed':
      if (b.t >= FROST_STUN - EPS) {
        b.phase = 'turn';
        b.t = 0;
      }
      break;
    case 'turn':
      if (b.t >= FROST_TURN - EPS) {
        b.phase = 'paw';
        b.t = 0;
        b.dir = b.dir > 0 ? -1 : 1; // jetzt schaut er zurück; im Scharren folgt der Blick wieder Kraxel
      }
      break;
    default:
      break; // `defeated` liegt nur da
  }
}

/** Aufprall an der Wand: benommen, und `FROST_ICICLES` Zapfen fallen an gesäten Spalten (mit Vorwarnung). */
function bump(s: GameState, b: BossState, a: { x0: number; x1: number }, events: GameEvent[]): void {
  b.phase = 'dazed';
  b.t = 0;
  b.bumps += 1;
  b.body.vx = 0;
  events.push({ type: 'bossBump', dir: b.dir });
  const cols = frostIcicleColumns(a, b.body, b.dir, b.bumps);
  const floorRow = b.floorY / TILE;
  for (let i = 0; i < FROST_ICICLES; i++) events.push(addIcicle(s, cols[i]!, icicleRow(s, cols[i]!, floorRow)));
}

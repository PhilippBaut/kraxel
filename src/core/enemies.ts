// Gegner: Krabbelkäfer, Stachelschnecke und Rutschpinguin.
import { TILE } from '../config.ts';
import { inWater, isOnGround, moveBody, overlaps } from './collide.ts';
import { damagePlayer } from './game.ts';
import type { GameState, ViewWindow } from './game.ts';
import type { TileGrid } from './grid.ts';
import { platformTopAt } from './platforms.ts';
import type { PlatformState } from './platforms.ts';
import type { EntitySpawn } from './level.ts';
import type { Tuning } from './tuning.ts';
import type { Body, GameEvent, InputFrame } from './types.ts';

export type EnemyKind = 'beetle' | 'snail' | 'penguin';
/** Nur der Pinguin wechselt den Modus; Käfer und Schnecke bleiben bei `walk`. */
export type EnemyMode = 'walk' | 'windup' | 'slide';
export interface EnemyState {
  kind: EnemyKind; body: Body; dir: -1 | 1; active: boolean; alive: boolean; defeatTimer: number;
  mode: EnemyMode;
  /** Restzeit im Modus `windup` oder `slide`, im Modus `walk` die Aufstehpause nach dem Rutschen (Sekunden). */
  modeTimer: number;
}

export const ENEMY_SPEC: Readonly<Record<EnemyKind, { speed: number; w: number; h: number; stompable: boolean; turnAtEdges: boolean }>> = {
  beetle: { speed: 30, w: 12, h: 12, stompable: true, turnAtEdges: false },
  snail: { speed: 15, w: 14, h: 12, stompable: false, turnAtEdges: true },
  penguin: { speed: 24, w: 14, h: 14, stompable: true, turnAtEdges: true },
};

/** Der Pinguin setzt an, wenn Kraxel waagerecht höchstens so weit (Mitte zu Mitte) entfernt ist ... */
export const PENGUIN_RANGE_X = 6 * TILE;
/** ... und senkrecht höchstens so weit. */
export const PENGUIN_RANGE_Y = TILE;
export const PENGUIN_WINDUP = 0.3;
export const PENGUIN_SLIDE_SPEED = 150;
export const PENGUIN_SLIDE_TIME = 2.0;
/** Nach dem Rutschen watschelt er so lange (s), bevor er wieder ansetzen kann. */
export const PENGUIN_RECOVER = 0.6;

const GRAVITY = 700;
const MAX_FALL = 270;
const ACTIVATE_MARGIN = 32;
const DEFEAT_TIME = 0.5;
/** So weit dürfen die Füße beim Draufspringen im vorigen Schritt unter der Oberkante des Gegners liegen. */
const STOMP_TOLERANCE = 4;

/** `beetle`, `snail` oder `penguin`; läuft zunächst nach links (zum Spieler). */
export function createEnemy(sp: EntitySpawn): EnemyState {
  const kind: EnemyKind = sp.kind === 'snail' ? 'snail' : sp.kind === 'penguin' ? 'penguin' : 'beetle';
  const { w, h } = ENEMY_SPEC[kind];
  return {
    kind, dir: -1, active: false, alive: true, defeatTimer: 0, mode: 'walk', modeTimer: 0,
    body: { x: sp.cx * TILE + (TILE - w) / 2, y: (sp.cy + 1) * TILE - h, w, h, vx: 0, vy: 0 },
  };
}

function nearView(b: Body, view: ViewWindow): boolean {
  return b.x + b.w > view.x - ACTIVATE_MARGIN && b.x < view.x + view.w + ACTIVATE_MARGIN;
}

/** Steht vor dem Gegner noch Boden (oder eine Plattform)? Geprüft wird unter seiner Vorderkante. */
function groundAhead(e: EnemyState, grid: TileGrid, platforms: readonly PlatformState[]): boolean {
  const b = e.body;
  const x = e.dir > 0 ? b.x + b.w : b.x - 0.01;
  return grid.isSolid(Math.floor(x / TILE), Math.floor((b.y + b.h + 1) / TILE)) || platformTopAt(x, b.y + b.h, platforms) !== null;
}

const NO_EVENTS: GameEvent[] = [];

/** Ist Kraxel in Reichweite des Pinguins (Körpermitten)? */
function playerInRange(b: Body, player: Body): boolean {
  return Math.abs(player.x + player.w / 2 - (b.x + b.w / 2)) <= PENGUIN_RANGE_X
    && Math.abs(player.y + player.h / 2 - (b.y + b.h / 2)) <= PENGUIN_RANGE_Y;
}

/** Zustandswechsel des Pinguins: Watscheln, Ansetzen (steht still), Rutschen. Liefert true, wenn er in diesem Schritt zu rutschen beginnt. */
function stepPenguinMode(e: EnemyState, grid: TileGrid, dt: number, platforms: readonly PlatformState[], player: Body): boolean {
  const b = e.body;
  if (e.mode === 'walk') {
    if (e.modeTimer > 0) e.modeTimer -= dt; // Aufstehpause nach dem Rutschen (Restzeit im Modus `walk`)
    else if (isOnGround(b, grid, platforms) && playerInRange(b, player)) {
      e.mode = 'windup';
      e.modeTimer = PENGUIN_WINDUP;
      const dx = player.x + player.w / 2 - (b.x + b.w / 2);
      if (dx !== 0) e.dir = dx > 0 ? 1 : -1; // Richtung steht ab hier fest
    }
  } else if (e.mode === 'windup') {
    e.modeTimer -= dt;
    if (e.modeTimer <= 1e-9) {
      e.mode = 'slide';
      e.modeTimer = PENGUIN_SLIDE_TIME;
      return true;
    }
  } else {
    e.modeTimer -= dt;
    if (e.modeTimer <= 1e-9) {
      e.mode = 'walk';
      e.modeTimer = PENGUIN_RECOVER;
    }
  }
  return false;
}

/** Ein rutschender Pinguin besiegt jeden wachen, lebenden Käfer und jede Schnecke, die er berührt. Hängt die Ereignisse an `events` an und liefert die Liste (die geteilte leere, solange nichts passiert). */
function slideHits(list: EnemyState[], p: EnemyState, events: GameEvent[]): GameEvent[] {
  for (const o of list) {
    if (o === p || o.kind === 'penguin' || !o.alive || !o.active || !overlaps(p.body, o.body)) continue;
    if (events === NO_EVENTS) events = [];
    defeat(o, events);
  }
  return events;
}

/** Bewegt alle Gegner einen Schritt. `player` ist Kraxels Körper (der Pinguin richtet sich nach ihm). Liefert die Ereignisse (meist eine geteilte leere Liste: nicht verändern). */
export function stepEnemies(list: EnemyState[], grid: TileGrid, view: ViewWindow, dt: number, platforms: readonly PlatformState[], player: Body): GameEvent[] {
  let events = NO_EVENTS;
  for (const e of list) {
    if (!e.alive) {
      e.defeatTimer = Math.max(0, e.defeatTimer - dt);
      continue;
    }
    if (!e.active) {
      if (!nearView(e.body, view)) continue;
      e.active = true;
    }
    const b = e.body, spec = ENEMY_SPEC[e.kind];
    let speed = spec.speed, edges = spec.turnAtEdges;
    if (e.kind === 'penguin') {
      if (stepPenguinMode(e, grid, dt, platforms, player)) {
        if (events === NO_EVENTS) events = [];
        events.push({ type: 'penguinSlide', x: b.x + b.w / 2, y: b.y + b.h / 2 });
      }
      if (e.mode === 'windup') { speed = 0; edges = false; } // beim Ansetzen steht er still, die Richtung zu Kraxel steht fest
      else if (e.mode === 'slide') { speed = PENGUIN_SLIDE_SPEED; edges = false; } // beim Rutschen dreht er nur an Wänden um
    }
    if (edges && isOnGround(b, grid, platforms) && !groundAhead(e, grid, platforms)) e.dir = e.dir > 0 ? -1 : 1;
    b.vx = e.dir * speed;
    b.vy = Math.min(b.vy + GRAVITY * dt, MAX_FALL);
    const r = moveBody(b, dt, grid, 0, platforms);
    if (r.left || r.right) e.dir = r.left ? 1 : -1;
    if (b.y > grid.height * TILE) e.alive = false; // unter das Level gefallen
    if (inWater(b, grid)) e.alive = false; // im Bach verschwindet er ohne Besiegt-Effekt (`defeatTimer` bleibt 0)
    if (e.alive && e.mode === 'slide') {
      events = slideHits(list, e, events);
    }
  }
  return events;
}

export function defeat(e: EnemyState, events: GameEvent[]): void {
  e.alive = false;
  e.defeatTimer = DEFEAT_TIME;
  events.push({ type: 'enemyDefeated', x: e.body.x + e.body.w / 2, y: e.body.y + e.body.h / 2 });
}

/** Kopfstoß von unten gegen die Zelle: besiegt jeden Gegner, der darauf steht. */
export function defeatEnemiesOn(s: GameState, cx: number, cy: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (const e of s.enemies) {
    const b = e.body;
    if (!e.alive || Math.abs(b.y + b.h - cy * TILE) > 1) continue;
    if (b.x < (cx + 1) * TILE && b.x + b.w > cx * TILE) defeat(e, events);
  }
  return events;
}

/** Berührung zwischen Spieler und Gegnern. Draufspringen nutzt die Fußhöhe aus dem vorigen Schritt. */
export function resolvePlayerEnemies(s: GameState, input: InputFrame, t: Tuning): GameEvent[] {
  const events: GameEvent[] = [];
  const p = s.player, pb = p.body;
  // Fallen oder Steigen wird einmal zu Schrittbeginn entschieden: ein Abprall darf weitere Gegner nicht zu Seitenkontakt machen.
  const falling = pb.vy > 0;
  for (const e of s.enemies) {
    if (!e.alive || !overlaps(pb, e.body)) continue;
    const stompable = ENEMY_SPEC[e.kind].stompable;
    if (p.enzian > 0) defeat(e, events); // Enzian: Berührung besiegt jeden Gegner
    else if (p.mode === 'pound') {
      if (stompable) defeat(e, events);
      else events.push(...hurt(s, t));
    } else if (falling && s.playerPrevBottom <= e.body.y + STOMP_TOLERANCE) {
      if (stompable) {
        defeat(e, events);
        events.push({ type: 'stomp', x: e.body.x + e.body.w / 2, y: e.body.y });
        pb.vy = -(input.jump ? t.stompBounceHeld : t.stompBounce);
        p.grounded = false;
        p.jumpRising = false;
      } else events.push(...hurt(s, t));
    } else events.push(...hurt(s, t));
    if (s.phase !== 'playing') break; // gestorben: weitere Gegner zählen nicht
  }
  return events;
}

/** Schaden, außer während der Schonzeit. */
function hurt(s: GameState, t: Tuning): GameEvent[] {
  return s.player.invuln > 0 ? [] : damagePlayer(s, t);
}

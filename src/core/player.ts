// Kraxels Bewegung. Fester Schritt, keine Phaser-Abhängigkeit.
import { TILE } from '../config.ts';
import { isOnGround, moveBody, wallAt } from './collide.ts';
import type { TileGrid } from './grid.ts';
import type { PlatformState } from './platforms.ts';
import { DEFAULT_TUNING, jumpGravity, jumpVelocity, LEAF_BOUNCE_HELD_TILES, LEAF_BOUNCE_TILES } from './tuning.ts';
import type { Tuning } from './tuning.ts';
import { Cell } from './types.ts';
import type { Body, GameEvent, InputFrame, SpecialItem } from './types.ts';

export type PlayerMode = 'normal' | 'wallSlide' | 'climb' | 'poundHang' | 'pound' | 'poundRecover' | 'dead' | 'goal';
export type PlayerAnim = 'idle' | 'walk' | 'run' | 'skid' | 'jump' | 'fall' | 'wallSlide' | 'climb' | 'pound' | 'hurt' | 'dead' | 'cheer';

/** So lange wirkt der Goldene Enzian (s). */
export const ENZIAN_TIME = 8;
export const PLAYER_W = 10;
export const PLAYER_H = 14;
const SKID_MIN_SPEED = 30;
const MANTLE_SPEED_X = 60;
/** Eis (nur unter den Füßen, ohne Steigeisen): Faktoren auf `groundAccel`, `groundDecel` und `skidDecel`. */
export const ICE_ACCEL_MUL = 0.3;
export const ICE_DECEL_MUL = 0.12;
export const ICE_SKID_MUL = 0.15;
/** Mit Steigeisen reicht das Kraxeln so viel mal weiter. */
export const CRAMPON_CLIMB_MUL = 2;
const WALL_LOCK_ACCEL_MUL = 0.3;
/** So lange schiebt Kraxel nach dem Hochhieven weiter zur Wand, auch ohne Seitentaste. */
const MANTLE_PUSH_TIME = 0.25;

export interface PlayerState {
  body: Body; facing: -1 | 1; mode: PlayerMode; modeTimer: number;
  grounded: boolean; coyote: number; jumpBuffer: number; jumpRising: boolean;
  runTimer: number; runDir: -1 | 0 | 1; speedCap: number;
  wallDir: -1 | 0 | 1; wallLock: number; climbLeft: number;
  helm: boolean;
  /** Spezial-Item (höchstens eins); ein Treffer nimmt es vor dem Helm. */
  special: SpecialItem | null;
  /** Restzeit des Goldenen Enzians in s; 0 = nicht aktiv. */
  enzian: number;
  invuln: number; anim: PlayerAnim; animTime: number;
  /** Restzeit der Schmerz-Haltung in s (`anim = 'hurt'`). */
  hurtTimer: number;
  /** Restzeit des Hochhievens in s: Kraxel schiebt zur Wand (`wallDir`), bis er oben steht. */
  mantleTimer: number;
}

export interface PlayerStepResult {
  events: GameEvent[];
  headCells: Array<[number, number]>;
  poundCells: Array<[number, number]>;
}

/** Füße auf der Unterkante der Zelle, waagerecht mittig. `grounded` wird im ersten Schritt erkannt. */
export function createPlayer(cx: number, cy: number): PlayerState {
  return {
    body: { x: cx * TILE + (TILE - PLAYER_W) / 2, y: (cy + 1) * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H, vx: 0, vy: 0 },
    facing: 1, mode: 'normal', modeTimer: 0,
    grounded: false, coyote: 0, jumpBuffer: 0, jumpRising: false,
    runTimer: 0, runDir: 0, speedCap: DEFAULT_TUNING.walkSpeed,
    wallDir: 0, wallLock: 0, climbLeft: DEFAULT_TUNING.climbBudget,
    helm: false, special: null, enzian: 0, invuln: 0, anim: 'idle', animTime: 0, hurtTimer: 0, mantleTimer: 0,
  };
}

/**
 * Steht Kraxel auf Eis? Maßgeblich ist die Kachel unter der Fußmitte; liegt die Mitte genau auf einer Kachelgrenze,
 * gilt die rechte Kachel (`floor`, wie bei `primaryCell` und `padUnderFeet`). Die Reihe ist wie in `isOnGround`
 * höchstens 1 px unter den Füßen. Steigeisen sind hier nicht berücksichtigt (das tut die Bewegung).
 * Randregel (gewollt, durch Test festgehalten): liegt die Fußmitte über Luft, ist es kein Eis. Die letzten Pixel vor einer
 * Eiskante haben also Steinreibung, ein langsames Rutschen bleibt auf der Kante stehen statt hinunterzugleiten.
 */
export function onIce(p: PlayerState, grid: TileGrid): boolean {
  if (!p.grounded) return false;
  const b = p.body;
  return grid.get(Math.floor((b.x + b.w / 2) / TILE), Math.floor((b.y + b.h + 1) / TILE)) === Cell.Ice;
}

/** Kraxel-Kraft am Boden: mit Steigeisen doppelt. */
function climbBudgetOf(p: PlayerState, t: Tuning): number {
  return p.special === 'crampons' ? t.climbBudget * CRAMPON_CLIMB_MUL : t.climbBudget;
}

/** Bewegt `v` um höchstens `delta` auf `target` zu. */
function approach(v: number, target: number, delta: number): number {
  return v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);
}

/** `platforms`: bewegte Plattformen, die von oben tragen wie Boden. */
export function stepPlayer(p: PlayerState, input: InputFrame, grid: TileGrid, t: Tuning, dt: number, platforms: readonly PlatformState[] = []): PlayerStepResult {
  const events: GameEvent[] = [];
  const poundCells: Array<[number, number]> = [];
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.animTime += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.jumpBuffer = input.jumpPressed ? t.jumpBuffer : Math.max(0, p.jumpBuffer - dt);

  let headCells: Array<[number, number]> = [];
  switch (p.mode) {
    case 'poundHang': stepPoundHang(p, grid, platforms, t, dt, events, poundCells); break;
    case 'pound': stepPound(p, grid, platforms, t, dt, events, poundCells); break;
    case 'poundRecover':
      if (!stepPoundRecover(p, dt)) break;
      headCells = stepFree(p, input, dir, grid, platforms, t, dt, events);
      break;
    case 'dead': case 'goal': break;
    default: headCells = stepFree(p, input, dir, grid, platforms, t, dt, events);
  }
  if (p.hurtTimer > 0 && p.mode !== 'dead') p.anim = 'hurt';
  return { events, headCells, poundCells };
}

/** normal, wallSlide und climb: alles, was Kraxel nicht in einer Stampf-Phase ist. */
function stepFree(p: PlayerState, input: InputFrame, dir: number, grid: TileGrid, platforms: readonly PlatformState[], t: Tuning, dt: number, events: GameEvent[]): Array<[number, number]> {
  const b = p.body;
  p.coyote = p.grounded ? t.coyoteTime : Math.max(0, p.coyote - dt);
  p.wallLock = Math.max(0, p.wallLock - dt);
  p.climbLeft = Math.min(p.climbLeft, climbBudgetOf(p, t)); // Steigeisen im Kraxeln verloren: Rest gekappt
  if (p.grounded) {
    p.climbLeft = climbBudgetOf(p, t);
    updateRun(p, dir, t, dt);
  }

  // Rutschig nur ohne Steigeisen und mit Eis unter der Fußmitte; einmal je Schritt, für Bewegung und Haltung.
  const ice = p.grounded && p.special !== 'crampons' && onIce(p, grid);

  // Modus für diesen Schritt bestimmen: Kraxeln vor Wandrutschen vor normal.
  const prevMode = p.mode;
  const climbDir = dir !== 0 ? dir : p.facing;
  // Steigt Kraxel noch schneller als das Kraxel-Tempo (Sprung), bleibt der Sprung unberührt: sonst ginge Höhe verloren.
  const risingFast = b.vy < -t.climbSpeed;
  if (input.up && p.climbLeft > 0 && !risingFast && wallAt(b, grid, climbDir as -1 | 1)) {
    p.mode = 'climb';
    p.wallDir = climbDir as -1 | 1;
  } else {
    const leftClimb = prevMode === 'climb';
    if (leftClimb && b.vy < 0) b.vy = 0;
    if (!p.grounded && dir !== 0 && (b.vy > 0 || leftClimb) && wallAt(b, grid, dir as -1 | 1)) {
      p.mode = 'wallSlide';
      p.wallDir = dir as -1 | 1;
    } else {
      p.mode = 'normal';
      if (p.wallLock <= 0 && p.mantleTimer <= 0) p.wallDir = 0;
    }
  }

  // Stampfen: nur frei in der Luft und nur, wenn „unten“ ohne Seite neu gedrückt wird (Flanke von down, dabei weder links noch rechts).
  // Schräg unten (Daumen rutscht am Steuerkreuz) stampft nie; wer unten hält und die Seite loslässt, muss neu drücken.
  // Der Wechsel passiert vor der Bewegung.
  if (p.mode === 'normal' && !p.grounded && input.downPressed && !input.left && !input.right && !isOnGround(b, grid, platforms)) {
    startPound(p, t, events);
    return [];
  }

  // Springen: Boden vor Wand.
  let overrideVx = false;
  if (tryJump(p, t, events)) p.mode = 'normal'; // Bodensprung hat Vorrang vor Kraxeln
  else if (p.jumpBuffer > 0 && (p.mode === 'wallSlide' || p.mode === 'climb')) {
    wallJump(p, t, events);
    overrideVx = true;
  }
  if (p.jumpRising && !input.jump && b.vy < -t.jumpCutSpeed) b.vy = -t.jumpCutSpeed;

  // Kraxeln: am Rand der Wand hochhieven, sonst mit festem Tempo steigen.
  let skidding = false;
  if (p.mode === 'climb') {
    if (wallCellFreeAtMid(p, grid)) {
      b.vy = -t.mantleSpeedY;
      b.vx = p.wallDir * MANTLE_SPEED_X;
      p.mantleTimer = MANTLE_PUSH_TIME;
      p.facing = p.wallDir as -1 | 1;
      p.mode = 'normal';
    } else {
      b.vx = 0;
      b.vy = -Math.min(t.climbSpeed, p.climbLeft / dt);
      p.facing = p.wallDir as -1 | 1;
    }
  }
  if (p.mode !== 'climb') {
    if (!overrideVx) skidding = moveHorizontal(p, dir, t, dt, ice);
    // Hochhieven zu Ende bringen: weiter zur Wand schieben. Wegdrücken oder Landen beendet es.
    if (p.mantleTimer > 0) {
      p.mantleTimer = Math.max(0, p.mantleTimer - dt);
      if (overrideVx || dir === -p.wallDir || (p.grounded && b.vy >= 0)) p.mantleTimer = 0;
      else b.vx = p.wallDir * MANTLE_SPEED_X;
    }
    applyGravity(p, input, t, dt);
    if (p.mode === 'wallSlide') b.vy = Math.min(b.vy, t.wallSlideSpeed);
  }

  const y0 = b.y;
  const vyBefore = b.vy;
  const res = moveBody(b, dt, grid, t.cornerCorrection, platforms);
  if (p.mode === 'climb') {
    p.climbLeft = Math.max(0, p.climbLeft - (y0 - b.y));
    if (p.climbLeft < 1e-6) p.climbLeft = 0;
    if (res.up) { // Decke über dem Kletterweg: Kraft weg, Klettern endet (vy ist nach dem Stoß 0)
      p.climbLeft = 0;
      p.mode = 'normal';
    }
  }

  const wasGrounded = p.grounded;
  p.grounded = b.vy >= 0 && isOnGround(b, grid, platforms);
  // Landung von oben (aus der Luft, fallend) auf ein Blätterpolster: federn statt landen.
  const pad = p.grounded && !wasGrounded && vyBefore > 0 ? padUnderFeet(b, grid) : null;
  if (pad) leafBounce(p, t, input.jump, pad, events);
  else if (p.grounded && !wasGrounded) events.push({ type: 'land' });
  if (b.vy >= 0) p.jumpRising = false;
  if (p.grounded && p.mode === 'wallSlide') p.mode = 'normal';

  // Animation.
  if (p.mode === 'climb') p.anim = 'climb';
  else if (p.mode === 'wallSlide') p.anim = 'wallSlide';
  else if (!p.grounded) p.anim = b.vy < 0 ? 'jump' : 'fall';
  else if (skidding) p.anim = 'skid';
  else if (ice && dir === 0 && Math.abs(b.vx) >= 1) p.anim = 'idle'; // gleitet aufrecht, die Beine laufen nicht
  else if (Math.abs(b.vx) < 1) p.anim = 'idle';
  else p.anim = Math.abs(b.vx) > t.walkSpeed + 1 ? 'run' : 'walk';

  return res.headCells;
}

/**
 * Randregel: Federn löst aus, sobald unter mindestens einem Fuß (also irgendwo unter der Körperbreite, auch unter der Körpermitte)
 * ein Polster liegt. Steht der andere Fuß auf Boden, gewinnt das Polster. Bei mehreren Polstern zählt das unter der Körpermitte,
 * sonst das erste von links.
 */
function padUnderFeet(b: Body, grid: TileGrid): [number, number] | null {
  const row = Math.floor((b.y + b.h + 1) / TILE); // wie `isOnGround`: Auflage höchstens 1 px unter den Füßen
  const mid = Math.floor((b.x + b.w / 2) / TILE);
  if (grid.get(mid, row) === Cell.LeafPad) return [mid, row];
  for (let cx = Math.floor(b.x / TILE); cx <= Math.floor((b.x + b.w - 1e-9) / TILE); cx++) {
    if (grid.get(cx, row) === Cell.LeafPad) return [cx, row];
  }
  return null;
}

/** Federn: `vy = -√(2·g·H)` mit der Sprungschwerkraft g, H = 96 px (mit gehaltenem Sprung 112 px). */
function leafBounce(p: PlayerState, t: Tuning, high: boolean, pad: [number, number], events: GameEvent[]): void {
  const tiles = high ? LEAF_BOUNCE_HELD_TILES : LEAF_BOUNCE_TILES;
  p.body.vy = -Math.sqrt(2 * jumpGravity(t) * tiles * TILE);
  p.grounded = false;
  p.coyote = 0;
  p.jumpRising = false;
  p.climbLeft = climbBudgetOf(p, t);
  events.push({ type: 'bounce', cx: pad[0], cy: pad[1] });
}

/** Rennen: ununterbrochen am Boden in eine Richtung halten. Loslassen oder Umdrehen setzt zurück. */
function updateRun(p: PlayerState, dir: number, t: Tuning, dt: number): void {
  const vx = p.body.vx;
  if (dir !== p.runDir) p.runTimer = 0;
  p.runDir = dir as -1 | 0 | 1;
  if (dir !== 0 && (vx === 0 || Math.sign(vx) === dir)) p.runTimer += dt;
  else p.runTimer = 0;
  const ramp = Math.min(1, Math.max(0, (p.runTimer - t.runDelay) / t.runRamp));
  p.speedCap = t.walkSpeed + (t.runSpeed - t.walkSpeed) * ramp;
}

function tryJump(p: PlayerState, t: Tuning, events: GameEvent[]): boolean {
  if (p.jumpBuffer <= 0 || !(p.grounded || p.coyote > 0)) return false;
  const b = p.body;
  b.vy = -jumpVelocity(t, Math.abs(b.vx) > t.walkSpeed + 1);
  p.speedCap = Math.max(t.walkSpeed, Math.abs(b.vx));
  p.jumpRising = true;
  p.grounded = false;
  p.coyote = 0;
  p.jumpBuffer = 0;
  events.push({ type: 'jump' });
  return true;
}

/** Stößt von der Wand ab. Die Werte überschreiben die Beschleunigung dieses Schritts. */
function wallJump(p: PlayerState, t: Tuning, events: GameEvent[]): void {
  const b = p.body;
  const away = -p.wallDir as -1 | 1;
  b.vx = away * t.wallJumpSpeedX;
  b.vy = -t.wallJumpSpeedY;
  p.facing = away;
  p.wallLock = t.wallJumpLock;
  p.mode = 'normal';
  p.jumpRising = true;
  p.jumpBuffer = 0;
  p.speedCap = Math.max(t.walkSpeed, t.wallJumpSpeedX);
  events.push({ type: 'wallJump' });
}

/** Steuerung nach links/rechts. Gibt zurück, ob Kraxel gerade bremsend umdreht. */
function moveHorizontal(p: PlayerState, dir: number, t: Tuning, dt: number, ice: boolean): boolean {
  const b = p.body;
  const locked = p.wallLock > 0 && dir === p.wallDir; // kurz nach dem Wandsprung kaum zur alten Wand zurück
  if (dir !== 0 && !locked && !(p.grounded && b.vx * dir < -SKID_MIN_SPEED)) p.facing = dir > 0 ? 1 : -1;
  if (p.grounded) {
    const decel = ice ? t.groundDecel * ICE_DECEL_MUL : t.groundDecel;
    if (dir === 0) b.vx = approach(b.vx, 0, decel * dt);
    else if (b.vx * dir < 0) {
      const skidding = Math.abs(b.vx) > SKID_MIN_SPEED;
      b.vx = approach(b.vx, dir * p.speedCap, (ice ? t.skidDecel * ICE_SKID_MUL : t.skidDecel) * dt);
      return skidding;
    } else {
      const accel = Math.abs(b.vx) > p.speedCap ? decel : ice ? t.groundAccel * ICE_ACCEL_MUL : t.groundAccel;
      b.vx = approach(b.vx, dir * p.speedCap, accel * dt);
    }
  } else if (dir === 0) {
    b.vx = approach(b.vx, 0, t.airDecel * dt);
  } else {
    let accel = b.vx * dir > 0 && Math.abs(b.vx) > p.speedCap ? t.airDecel : t.airAccel;
    if (locked) accel *= WALL_LOCK_ACCEL_MUL;
    b.vx = approach(b.vx, dir * p.speedCap, accel * dt);
  }
  return false;
}

function applyGravity(p: PlayerState, input: InputFrame, t: Tuning, dt: number): void {
  const b = p.body;
  let g = jumpGravity(t);
  if (Math.abs(b.vy) < t.apexThreshold && input.jump) g *= t.apexGravityMul;
  else if (b.vy > 0) g *= t.fallGravityMul;
  b.vy = Math.min(b.vy + g * dt, t.maxFallSpeed);
}

/** Ist die Wandzelle auf Höhe der Körpermitte frei, ist die Wand zu Ende. */
function wallCellFreeAtMid(p: PlayerState, grid: TileGrid): boolean {
  const b = p.body;
  const px = p.wallDir > 0 ? b.x + b.w + 0.5 : b.x - 0.5;
  return !grid.isSolid(Math.floor(px / TILE), Math.floor((b.y + b.h / 2) / TILE));
}

function startPound(p: PlayerState, t: Tuning, events: GameEvent[]): void {
  p.mode = 'poundHang';
  p.modeTimer = t.poundHang;
  p.body.vx = 0;
  p.body.vy = 0;
  p.jumpRising = false;
  p.anim = 'pound';
  events.push({ type: 'pound' });
}

/** Innehalten in der Luft. Danach geht es ohne Pause in den Fall über. */
function stepPoundHang(p: PlayerState, grid: TileGrid, platforms: readonly PlatformState[], t: Tuning, dt: number, events: GameEvent[], poundCells: Array<[number, number]>): void {
  p.modeTimer -= dt;
  p.anim = 'pound';
  if (p.modeTimer > 1e-9) return;
  p.mode = 'pound';
  stepPound(p, grid, platforms, t, dt, events, poundCells);
}

/** Schneller Fall ohne Begrenzung und ohne Seitensteuerung bis zur Landung. */
function stepPound(p: PlayerState, grid: TileGrid, platforms: readonly PlatformState[], t: Tuning, dt: number, events: GameEvent[], poundCells: Array<[number, number]>): void {
  const b = p.body;
  b.vx = 0;
  b.vy = t.poundSpeed;
  p.anim = 'pound';
  const res = moveBody(b, dt, grid, 0, platforms);
  if (!res.down) return;
  const row = Math.round((b.y + b.h) / TILE);
  // Stampfen auf ein Polster: hoch federn (hoher Wert), das Stampfen ist damit vorbei.
  const pad = padUnderFeet(b, grid);
  if (pad) {
    p.mode = 'normal';
    leafBounce(p, t, true, pad, events);
    p.anim = 'jump';
    return;
  }
  // Auf einer Plattform landet Kraxel wie auf Boden, es gibt nur keine Zellen zu treffen.
  if (isOnGround(b, grid)) {
    for (let cx = Math.floor(b.x / TILE); cx <= Math.floor((b.x + b.w - 1e-9) / TILE); cx++) {
      if (grid.isSolid(cx, row)) poundCells.push([cx, row]);
    }
  }
  events.push({ type: 'poundLand', x: b.x + b.w / 2, y: b.y + b.h });
  p.mode = 'poundRecover';
  p.modeTimer = t.poundRecover;
  p.grounded = true;
  p.climbLeft = climbBudgetOf(p, t);
}

/** Kurze Erholung am Boden. Gibt true zurück, wenn sie in diesem Schritt endet. */
function stepPoundRecover(p: PlayerState, dt: number): boolean {
  p.modeTimer -= dt;
  p.body.vx = 0;
  p.body.vy = 0;
  p.anim = 'pound';
  if (p.modeTimer > 1e-9) return false;
  p.mode = 'normal';
  return true;
}

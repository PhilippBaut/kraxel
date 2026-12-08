// Nur für Tests: gemeinsames Werkzeug der Level-Tests (2-1, 2-2, …): Raster-Abfragen, Level-Varianten, Spielen mit echtem Eingabe-Takt
// und Kamera, Sichtprüfung, gesteuertes Gehen und Springen, Ausweichen vor Pinguinen und die Auswertung des natürlichen Spielers.
// Wird nur von *.test.ts benutzt, nie vom Spiel selbst.
import { expect } from 'vitest';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
import type { CameraLock } from '../core/camera.ts';
import type { EnemyState } from '../core/enemies.ts';
import { createGame, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import type { TileGrid } from '../core/grid.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import type { FallingRock } from '../core/rockfall.ts';
import { ICE_SKID_MUL, onIce } from '../core/player.ts';
import { held, placePlayer } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held, SpecialItem } from '../core/types.ts';
import { LEVELS } from './index.ts';

export type Opts = { helm?: boolean; special?: SpecialItem | null };
export type Span = { from: number; to: number };
export const feetRow = (s: GameState) => (s.player.body.y + s.player.body.h) / TILE;
export const midX = (s: GameState) => s.player.body.x + s.player.body.w / 2;
export const midCol = (s: GameState) => midX(s) / TILE;
export const standsAt = (s: GameState, feet: number) => s.player.grounded && Math.abs(feetRow(s) - feet) < 1e-6;
export const has = (ev: GameEvent[], type: GameEvent['type']) => ev.some((e) => e.type === type);
export const count = (ev: GameEvent[], type: GameEvent['type']) => ev.filter((e) => e.type === type).length;
export const exitOf = (ev: GameEvent[]) => ev.find((e) => e.type === 'goal')?.exit ?? null;
export const nameOf = (o: Span & { kind?: string }) => `${o.kind ?? 'Grube'} ${o.from}-${o.to}`;

/**
 * Abfragen und Spielaufbau für ein Level `L` mit seinem Raster `G`: Zellen, Oberflächen, Gruben, Eis, Anlauf, Spawns und Kisten.
 * Alles, was vom Level abhängt, hängt hier; die Spielhelfer darunter kennen nur den Spielstand.
 */
export function levelKit(L: LevelData, G: TileGrid) {
  const cellAt = (cx: number, cy: number) => G.get(cx, cy);
  const solid = (cx: number, cy: number) => G.isSolid(cx, cy);
  /** Ohne Gegner: für Wege, bei denen es nur um Sprünge, Eis, Kisten und Plattformen geht. */
  const calm = (l: LevelData = L, opts: Opts = {}) => {
    const s = createGame(l, undefined, opts);
    s.enemies = [];
    return s;
  };
  /** Ohne Gegner und ohne Eiszapfen: für reine Sprungphysik. */
  const still = (l: LevelData = L, opts: Opts = {}) => {
    const s = calm(l, opts);
    s.rocks = [];
    return s;
  };
  const edelweiss = (i: number) => L.spawns.find((s) => s.kind === 'edelweiss' && s.index === i)!;
  const spawns = (kind: string) => L.spawns.filter((s) => s.kind === kind);
  const crates = (item: string) => [...L.crates]
    .filter(([, c]) => c.kind === 'item' && c.item === item)
    .map(([i]) => ({ cx: i % L.width, cy: Math.floor(i / L.width) }));
  const rockAt = (s: GameState, r: { cx: number; cy: number }): FallingRock => s.rocks.find((k) => k.cx === r.cx && k.cy === r.cy)!;
  /** Oberkante der festen Säule, die in Spalte cx am Levelboden beginnt (schwebende Teile zählen nicht). */
  function surface(cx: number): number {
    let cy = L.height - 1;
    if (!solid(cx, cy)) return L.height;
    while (cy > 0 && solid(cx, cy - 1)) cy--;
    return cy;
  }
  /** Lücken in der untersten Reihe (Luft oder Eiswasser) als Spaltenbereiche. */
  function pits(): Span[] {
    const out: Span[] = [];
    for (let cx = 0; cx < L.width; cx++) {
      if (solid(cx, L.height - 1)) continue;
      const last = out[out.length - 1];
      if (last && last.to === cx - 1) last.to = cx;
      else out.push({ from: cx, to: cx });
    }
    return out;
  }
  /** Zusammenhängende Eiszellen an der Oberfläche direkt vor Spalte `cx` (nach links gezählt). */
  function iceBefore(cx: number): number {
    let n = 0;
    while (cellAt(cx - 1 - n, surface(cx - 1 - n)) === Cell.Ice) n++;
    return n;
  }
  /** Anlauf vor einem Hindernis: so viele Kacheln auf gleicher Höhe, mit zwei freien Reihen darüber, höchstens `max`. Liefert die erste Spalte. */
  function runUp(o: Span, max: number): number {
    const top = surface(o.from - 1);
    let start = o.from - 1;
    while (start > o.from - max && surface(start - 1) === top && !solid(start - 1, top - 1) && !solid(start - 1, top - 2)) start--;
    return start;
  }
  /** Das Level mit geändertem Text: `cells` setzt Zellen, `start` versetzt P, `noPlatform` lässt die Kopfzeile dieser bewegten Plattform weg. */
  function variant(o: { cells?: Array<[number, number, string]>; start?: [number, number]; noPlatform?: number }): LevelData {
    const lines = LEVELS[L.id]!.split('\n');
    const sep = lines.indexOf('---');
    const set = (cx: number, cy: number, ch: string) => {
      const r = lines[sep + 1 + cy]!;
      lines[sep + 1 + cy] = r.slice(0, cx) + ch + r.slice(cx + 1);
    };
    for (const [cx, cy, ch] of o.cells ?? []) set(cx, cy, ch);
    if (o.start) {
      set(L.start.cx, L.start.cy, '.');
      set(o.start[0], o.start[1], 'P');
    }
    let text = lines.join('\n');
    if (o.noPlatform !== undefined) {
      const spec = L.platforms[o.noPlatform]!;
      const line = `plattform: ${spec.cx} ${spec.cy} ${spec.width} ${spec.axis} ${spec.travel} ${spec.speed} ${spec.art}\n`;
      expect(text.includes(line), 'Kopfzeile der Plattform gefunden').toBe(true);
      text = text.replace(line, '');
    }
    return parseLevel(L.id, text);
  }
  /**
   * Geht Kraxel mit der echten Kamera (Bildbreite `w`) in Richtung `facing` an die Stelle (cx, cy) und bleibt dort stehen: der Kamera-Vorlauf
   * stammt aus dem Lauf, wie im Spiel. Der Anlauf beginnt bis zu 4 Kacheln davor, soweit der Boden dort eben und frei ist; bei kürzerem
   * Anlauf ist der Vorlauf kleiner als im Spiel, der Test also strenger. Liegt die Zelle (tx, ty) dann ganz im Bild (mindestens `minPx`
   * hoch) und unter der Info-Leiste (12 px)? `platforms: false` nimmt die bewegten Plattformen heraus.
   */
  function inView(cx: number, cy: number, tx: number, ty: number, w: number, o: { facing?: -1 | 1; minPx?: number; platforms?: boolean } = {}): boolean {
    const facing = o.facing ?? 1, minPx = o.minPx ?? TILE;
    let back = 0;
    while (back < 4) {
      const c = cx - (back + 1) * facing;
      if (!solid(c, cy + 1) || solid(c, cy) || solid(c, cy - 1)) break;
      back++;
    }
    expect(back, `Anlauf vor Spalte ${cx}`).toBeGreaterThanOrEqual(1);
    const s = still();
    if (o.platforms === false) s.platforms = [];
    placePlayer(s, cx - back * facing, cy);
    const p = play(s, w, true);
    p.step({}, 5);
    goTo(s, p, cx);
    p.step({}, 120);
    expect(Math.abs(midX(s) - (cx + 0.5) * TILE), `Kraxel steht an Spalte ${cx}`).toBeLessThanOrEqual(2);
    const x = tx * TILE, y = ty * TILE, c = p.cam;
    return x >= c.x && x + TILE <= c.x + w && y >= c.y + 12 && y + minPx <= c.y + VIEW_H;
  }
  return { cellAt, solid, calm, still, edelweiss, spawns, crates, rockAt, surface, pits, iceBefore, runUp, variant, inView };
}

/**
 * Spielt mit einem durchgehenden Eingabe-Takt (Sprung gilt nur beim ersten gehaltenen Schritt als gedrückt).
 * `camera`: echte Kamera mit Bildbreite `viewW`; Gegner werden dann nur im Bild aktiv, wie im Spiel.
 * Ist die Tür einer Bosskampf-Arena zu, steht die Kamera wie in PlayScene fest auf der Arena (ohne Arena ändert sich nichts).
 */
export function play(s: GameState, viewW = 512, camera = false) {
  const sampler = new InputSampler();
  const view = { w: viewW, h: VIEW_H };
  const levelPx = { w: s.level.width * TILE, h: s.level.height * TILE };
  const cam = createCamera(s.player, view, levelPx);
  const lock = (): CameraLock | null => {
    const a = s.arena;
    return a?.closed ? { x0: a.x0 * TILE, x1: (a.x1 + 1) * TILE, floorY: s.boss?.floorY ?? levelPx.h } : null;
  };
  const events: GameEvent[] = [];
  const step = (input: Partial<Held> = {}, n = 1): GameEvent[] => {
    const out: GameEvent[] = [];
    for (let i = 0; i < n; i++) {
      const ev = stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, camera ? { x: cam.x, w: viewW } : { x: 0, w: 512 }, STEP);
      if (ev.some((e) => e.type === 'respawn')) Object.assign(cam, createCamera(s.player, view, levelPx)); // wie PlayScene
      stepCamera(cam, s.player, view, levelPx, STEP, lock());
      out.push(...ev);
    }
    events.push(...out);
    return out;
  };
  /** Spielt mit `input`, bis `done` gilt (höchstens `max` Schritte). */
  const until = (input: Partial<Held>, done: () => boolean, max = 400): void => {
    for (let i = 0; i < max && !done() && s.phase === 'playing'; i++) step(input);
  };
  return { step, until, cam, events, view, levelPx };
}
export type Play = ReturnType<typeof play>;

/** Rutscht Kraxel gerade auf Eis (ohne Steigeisen)? */
export const slippery = (s: GameState) => s.player.grounded && s.player.special !== 'crampons' && onIce(s.player, s.grid);
/**
 * Eine Eingabe hin zu `x` (px, Körpermitte). Auf Fels: drücken, solange der Bremsweg reicht, sonst loslassen.
 * Auf Eis reicht Loslassen nicht: dort wird gegengelenkt, wenn der Bremsweg beim Gegenlenken erreicht ist.
 */
export function steer(s: GameState, x: number): Partial<Held> {
  const b = s.player.body, dx = x - midX(s);
  if (!slippery(s)) {
    const stop = (b.vx * b.vx) / (2 * DEFAULT_TUNING.groundDecel);
    if (dx > 1 && (b.vx <= 0 || dx > stop + 1)) return { right: true };
    if (dx < -1 && (b.vx >= 0 || -dx > stop + 1)) return { left: true };
    return {};
  }
  const stop = (b.vx * b.vx) / (2 * DEFAULT_TUNING.skidDecel * ICE_SKID_MUL);
  if (Math.abs(dx) <= 1) return {};
  if (dx > 0 && (b.vx <= 0 || dx > stop + 1)) return { right: true };
  if (dx < 0 && (b.vx >= 0 || -dx > stop + 1)) return { left: true };
  return b.vx > 4 ? { left: true } : b.vx < -4 ? { right: true } : {};
}
/** Geht gesteuert, bis die Körpermitte höchstens 1,5 px neben `x` (px) liegt, und bleibt stehen. Springt nicht. */
export function goToX(s: GameState, p: Play, x: number): void {
  for (let i = 0; i < 900 && s.phase === 'playing'; i++) {
    if (Math.abs(x - midX(s)) <= 1.5 && Math.abs(s.player.body.vx) < 1 && s.player.grounded) return;
    p.step(steer(s, x));
  }
}
/** Körpermitte auf die Mitte von Spalte `cx`. */
export const goTo = (s: GameState, p: Play, cx: number) => goToX(s, p, (cx + 0.5) * TILE);
/** An die rechte Kante der Fläche, die in Spalte `edge` endet: Körper 2 px vor dem Rand. */
export const toEdge = (s: GameState, p: Play, edge: number) => goToX(s, p, (edge + 1) * TILE - 7);

/** Läuft nach rechts, bis die Körpermitte hinter Spalte `cx` liegt; vor einer Stufe oder einem Höcker (feste Zelle auf Fußhöhe) ein Hüpfer. */
export function walkRight(s: GameState, p: Play, cx: number, max = 900): void {
  for (let i = 0; i < max && midCol(s) < cx && s.phase === 'playing'; i++) {
    const b = s.player.body;
    const ahead = Math.floor((b.x + b.w + 1) / TILE), row = Math.floor((b.y + b.h - 1) / TILE);
    p.step({ right: true, jump: s.player.grounded && s.grid.isSolid(ahead, row) });
  }
}

/**
 * Springt (Sprung `hold` Schritte gehalten) und steuert in der Luft auf `target()` (px, Körpermitte) zu, wie ein Spieler, der eine
 * Landestelle anpeilt: drücken, solange der Bremsweg noch reicht, sonst gegensteuern. Endet, wenn Kraxel wieder steht.
 */
export function jumpTo(s: GameState, p: Play, target: () => number, hold = 20, settle = 10): void {
  const brakeAccel = DEFAULT_TUNING.airAccel;
  for (let i = 0; i < 150 && s.phase === 'playing' && (i === 0 || !s.player.grounded); i++) {
    const b = s.player.body, dx = target() - midX(s);
    const brake = (b.vx * Math.abs(b.vx)) / (2 * brakeAccel);
    const dir = dx - brake > 3 ? { right: true } : dx - brake < -3 ? { left: true } : {};
    p.step({ ...dir, jump: i < hold });
  }
  p.step({}, settle);
}

/** Läuft (rechts gehalten, also mit Anlauf) bis an die Kante vor `pit` und springt mit vollem Sprung auf die Fläche dahinter. */
export function runAndJump(s: GameState, p: Play, pit: Span): void {
  p.until({ right: true }, () => s.player.body.x + s.player.body.w >= pit.from * TILE - 2, 600);
  jumpTo(s, p, () => (pit.to + 2.5) * TILE, 40);
}

/** Über ein Hindernis aus dem Stand: an die Kante, kurz warten, hinüber auf die Fläche dahinter. */
export function hopOver(s: GameState, p: Play, o: Span, wait = 20): void {
  toEdge(s, p, o.from - 1);
  p.step({}, wait);
  jumpTo(s, p, () => (o.to + 2.5) * TILE);
}

/** Körpermitte eines Gegners (px). */
export const enemyMid = (e: EnemyState) => e.body.x + e.body.w / 2;
/** Der Pinguin, der zwischen den Spalten `t.from` und `t.to` steht (linke Körperkante). */
export const penguinOn = (s: GameState, t: Span) => s.enemies.find((e) => e.kind === 'penguin' && e.body.x >= t.from * TILE - 1 && e.body.x < (t.to + 1) * TILE)!;

/**
 * Steht (oder bremst auf Eis) bei `x` und springt senkrecht, sobald der Pinguin `e` rutschend auf Kraxel zukommt und nah ist. Das geht so
 * lange, bis der Pinguin nicht mehr lebt (er rutscht hinter Kraxel ins Eiswasser) oder ausgerutscht hinter Kraxel liegt.
 */
export function dodge(s: GameState, p: Play, e: EnemyState, x: number, max = 900, check?: () => void): void {
  for (let i = 0; i < max && e.alive && s.phase === 'playing'; i++) {
    const dx = enemyMid(e) - midX(s);
    if (e.mode !== 'slide' && dx < -24) return; // vorbei und ausgerutscht: liegt hinter Kraxel
    const coming = e.mode === 'slide' && Math.sign(e.body.vx) === -Math.sign(dx) && Math.abs(dx) < 56;
    if (coming && s.player.grounded) for (let k = 0; k < 20; k++) { p.step({ jump: true }); check?.(); }
    else { p.step(steer(s, x)); check?.(); }
  }
}
/** Liefert eine Prüfung für `dodge`: Beginnt ein Pinguin zu rutschen, liegt er ganz im Bild. Zählt die geprüften Rutscher. */
export function slideInView(p: Play, viewW: number) {
  const seen = { n: 0 };
  let last = 0;
  const check = () => {
    for (const ev of p.events.slice(last)) {
      if (ev.type !== 'penguinSlide') continue;
      seen.n++;
      expect(ev.x - 7 >= p.cam.x && ev.x + 7 <= p.cam.x + viewW, `Pinguin bei ${ev.x} rutscht im Bild (Kamera ${p.cam.x}–${p.cam.x + viewW})`).toBe(true);
    }
    last = p.events.length;
  };
  return { check, seen };
}

/**
 * Natürlicher Spieler: prüft, dass jeder Ausgang erlaubt ist (erlaubte Menge, keine Karte je Variante), mindestens `minZiel` Varianten am Ziel
 * enden und mindestens `minZeit` Varianten sicher stehen bleiben (`zeit`).
 */
export function expectOutcomes(got: Record<string, string>, erlaubt: string[], minZiel = 0, minZeit = 0): void {
  for (const [key, ende] of Object.entries(got)) expect(erlaubt, key).toContain(ende);
  expect(Object.values(got).filter((v) => v === 'ziel').length, 'Varianten am Ziel').toBeGreaterThanOrEqual(minZiel);
  expect(Object.values(got).filter((v) => v === 'zeit').length, 'Varianten, die sicher stehen bleiben').toBeGreaterThanOrEqual(minZeit);
}

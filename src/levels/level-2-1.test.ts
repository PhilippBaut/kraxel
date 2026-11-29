// Level 2-1 „Verschneite Alm“: Aufbau, kurze Eisflächen, Gruben (auch hochkant mit Renntempo aufs Eis), Pinguin-Mulden, Steigeisen
// am Eiszahn, die drei Edelweiß, Eiszapfen, Kamera, der natürliche Spieler und der ganze Weg von P bis Z, auch mit wachen Gegnern.
// Alle Wege laufen über echte Eingabe-Skripte mit durchgehendem Eingabe-Takt, nichts wird zum Ziel teleportiert.
import { describe, expect, it } from 'vitest';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
import { createGame, respawn, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import { TileGrid } from '../core/grid.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import { ICE_SKID_MUL, onIce } from '../core/player.ts';
import type { FallingRock } from '../core/rockfall.ts';
import { held, natuerlicherSpieler, placePlayer, runGame } from '../core/test-helpers.ts';
import type { Script } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held, SpecialItem } from '../core/types.ts';
import { LEVELS } from './index.ts';

const L = parseLevel('2-1', LEVELS['2-1']);
const G = TileGrid.fromLevel(L);

// Stellen aus 2-1.txt als (Spalte, Reihe). „Füße“ meint die Reihe, auf deren Oberkante Kraxel steht.
const FLOOR = 14;                                           // Grundboden, Fels oder Eis
const ICE_ROCK = { from: 16, to: 21, rock: 22 };            // erster Eisfleck, endet auf Fels (22–25) vor Grube 1
const ICE_WALL = { from: 30, to: 35, wall: 36 };            // zweiter Eisfleck, endet an der Stufe zur Felsstufe
const SHELF = { from: 36, to: 70, feet: 13 };               // Felsstufe (eine Kachel höher) mit Eisfleck 3, Grube 2 und Mulde 1
const ICE_PIT = { from: 43, to: 47 };                       // dritter Eisfleck, endet an Grube 2
const PITS = [{ from: 26, to: 27 }, { from: 48, to: 50 }, { from: 115, to: 117 }, { from: 124, to: 125 }, { from: 176, to: 177 }];
const WATER = [PITS[2]!, PITS[4]!];                         // Gruben mit Eiswasser
const TROUGHS = [{ from: 60, to: 62, rim: 13 }, { from: 134, to: 136, rim: 14 }, { from: 154, to: 156, rim: 14 }, { from: 162, to: 164, rim: 14 }];
const PEN = { left: 73, right: 85 };                        // Pferch mit Helm- und Steigeisen-Kiste
const TOWER = { x0: 92, x1: 95, top: 6, bottom: 11 };      // schwebender Eiszahn, oben 8 Kacheln über dem Boden, Edelweiß 2 obenauf
const CHECKPOINT = { cx: 100 };
const LONG_ICE = { from: 106, to: 114 };                    // lange Eisfläche vor dem Eiswasser
const NEST = { x0: 145, x1: 147, top: 8, bottom: 10 };     // Felsnest: Edelweiß 1 zwischen zwei Felsblöcken
const NEST_ROCK = { cx: 146, cy: 10 };                      // unterer Felsblock, der obere liegt in Reihe 8
const ISLAND = { from: 157, to: 161 };                      // Felsinsel zwischen den Mulden 3 und 4
const ROOF = { x0: 186, x1: 196, top: 9, bottom: 10 };     // Felsdach: zwei Eiszapfen darunter, versteckte Kiste darüber
const ICICLES = [{ cx: 188, cy: 11 }, { cx: 194, cy: 11 }];
const HIDDEN = { cx: 191, cy: 6 };                          // versteckte Kiste über dem Felsdach, Edelweiß 3 ganz oben
const GOAL = { cx: 209 };

type Opts = { helm?: boolean; special?: SpecialItem | null };
type Span = { from: number; to: number };
const feetRow = (s: GameState) => (s.player.body.y + s.player.body.h) / TILE;
const midX = (s: GameState) => s.player.body.x + s.player.body.w / 2;
const midCol = (s: GameState) => midX(s) / TILE;
const cellAt = (cx: number, cy: number) => G.get(cx, cy);
const solid = (cx: number, cy: number) => G.isSolid(cx, cy);
/** Ohne Gegner: für Wege, bei denen es nur um Sprünge, Eis und Kisten geht. */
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
const standsAt = (s: GameState, feet: number) => s.player.grounded && Math.abs(feetRow(s) - feet) < 1e-6;
const has = (ev: GameEvent[], type: GameEvent['type']) => ev.some((e) => e.type === type);
const count = (ev: GameEvent[], type: GameEvent['type']) => ev.filter((e) => e.type === type).length;
const exitOf = (ev: GameEvent[]) => ev.find((e) => e.type === 'goal')?.exit ?? null;
const edelweiss = (i: number) => L.spawns.find((s) => s.kind === 'edelweiss' && s.index === i)!;
const spawns = (kind: string) => L.spawns.filter((s) => s.kind === kind);
const crates = (item: string) => [...L.crates]
  .filter(([, c]) => c.kind === 'item' && c.item === item)
  .map(([i]) => ({ cx: i % L.width, cy: Math.floor(i / L.width) }));
const rockAt = (s: GameState, r: { cx: number; cy: number }): FallingRock => s.rocks.find((k) => k.cx === r.cx && k.cy === r.cy)!;
/** Level, in dem die Zelle (cx, cy) leer ist. */
const withEmpty = (cx: number, cy: number) => {
  const rows = LEVELS['2-1'].split('\n');
  const sep = rows.indexOf('---');
  const r = rows[sep + 1 + cy]!;
  rows[sep + 1 + cy] = r.slice(0, cx) + '.' + r.slice(cx + 1);
  return parseLevel('2-1', rows.join('\n'));
};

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
/** Hindernisse, über die gesprungen wird: Gruben und Mulden. `feet` ist die Absprunghöhe. */
const OBSTACLES = [
  ...PITS.map((p) => ({ ...p, kind: 'Grube', feet: surface(p.from - 1) })),
  ...TROUGHS.map((t) => ({ from: t.from, to: t.to, kind: 'Mulde', feet: t.rim })),
].sort((a, b) => a.from - b.from);
const nameOf = (o: Span & { kind?: string }) => `${o.kind ?? 'Grube'} ${o.from}-${o.to}`;
/** Anlauf vor einem Hindernis: so viele Kacheln auf gleicher Höhe, mit zwei freien Reihen darüber, höchstens `max`. Liefert die erste Spalte. */
function runUp(o: Span, max: number): number {
  const top = surface(o.from - 1);
  let start = o.from - 1;
  while (start > o.from - max && surface(start - 1) === top && !solid(start - 1, top - 1) && !solid(start - 1, top - 2)) start--;
  return start;
}

/**
 * Spielt mit einem durchgehenden Eingabe-Takt (Sprung gilt nur beim ersten gehaltenen Schritt als gedrückt).
 * `camera`: echte Kamera mit Bildbreite `viewW`; Gegner werden dann nur im Bild aktiv, wie im Spiel.
 */
function play(s: GameState, viewW = 512, camera = false) {
  const sampler = new InputSampler();
  const view = { w: viewW, h: VIEW_H };
  const levelPx = { w: s.level.width * TILE, h: s.level.height * TILE };
  const cam = createCamera(s.player, view, levelPx);
  const events: GameEvent[] = [];
  const step = (input: Partial<Held> = {}, n = 1): GameEvent[] => {
    const out: GameEvent[] = [];
    for (let i = 0; i < n; i++) {
      const ev = stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, camera ? { x: cam.x, w: viewW } : { x: 0, w: 512 }, STEP);
      if (ev.some((e) => e.type === 'respawn')) Object.assign(cam, createCamera(s.player, view, levelPx)); // wie PlayScene
      stepCamera(cam, s.player, view, levelPx, STEP);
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
type Play = ReturnType<typeof play>;

/** Rutscht Kraxel gerade auf Eis (ohne Steigeisen)? */
const slippery = (s: GameState) => s.player.grounded && s.player.special !== 'crampons' && onIce(s.player, s.grid);
/**
 * Eine Eingabe hin zu `x` (px, Körpermitte). Auf Fels: drücken, solange der Bremsweg reicht, sonst loslassen.
 * Auf Eis reicht Loslassen nicht: dort wird gegengelenkt, wenn der Bremsweg beim Gegenlenken erreicht ist.
 */
function steer(s: GameState, x: number): Partial<Held> {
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
function goToX(s: GameState, p: Play, x: number): void {
  for (let i = 0; i < 900 && s.phase === 'playing'; i++) {
    if (Math.abs(x - midX(s)) <= 1.5 && Math.abs(s.player.body.vx) < 1 && s.player.grounded) return;
    p.step(steer(s, x));
  }
}
/** Körpermitte auf die Mitte von Spalte `cx`. */
const goTo = (s: GameState, p: Play, cx: number) => goToX(s, p, (cx + 0.5) * TILE);
/** An die rechte Kante der Fläche, die in Spalte `edge` endet: Körper 2 px vor dem Rand. */
const toEdge = (s: GameState, p: Play, edge: number) => goToX(s, p, (edge + 1) * TILE - 7);

/** Läuft nach rechts, bis die Körpermitte hinter Spalte `cx` liegt; vor einer Stufe oder einem Höcker (feste Zelle auf Fußhöhe) ein Hüpfer. */
function walkRight(s: GameState, p: Play, cx: number, max = 900): void {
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
function jumpTo(s: GameState, p: Play, target: () => number, hold = 20, settle = 10): void {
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
function runAndJump(s: GameState, p: Play, pit: Span): void {
  p.until({ right: true }, () => s.player.body.x + s.player.body.w >= pit.from * TILE - 2, 600);
  jumpTo(s, p, () => (pit.to + 2.5) * TILE, 40);
}

/** Über ein Hindernis aus dem Stand: an die Kante, kurz warten, hinüber auf die Fläche dahinter. */
function hopOver(s: GameState, p: Play, o: Span, wait = 20): void {
  toEdge(s, p, o.from - 1);
  p.step({}, wait);
  jumpTo(s, p, () => (o.to + 2.5) * TILE);
}

// Abschnitte des Hauptwegs. Jeder beginnt dort, wo der vorige endet; zusammen ergeben sie den Weg von P bis Z.
const route = {
  /** Startwiese → erster Eisfleck → Grube 1 → zweiter Eisfleck an die Stufe und hinauf. */
  start(s: GameState, p: Play) {
    walkRight(s, p, ICE_ROCK.rock + 1);
    toEdge(s, p, PITS[0]!.from - 1);
    jumpTo(s, p, () => (PITS[0]!.to + 2.5) * TILE);
    expect(standsAt(s, FLOOR) && midCol(s) > PITS[0]!.to + 1, 'hinter Grube 1').toBe(true);
    walkRight(s, p, SHELF.from + 1.5);
    expect(standsAt(s, SHELF.feet), 'auf der Felsstufe').toBe(true);
  },
  /** Mit Anlauf über den dritten Eisfleck und Grube 2, dann über die erste Mulde und die Stufe hinab. */
  shelf(s: GameState, p: Play) {
    runAndJump(s, p, PITS[1]!);
    expect(standsAt(s, SHELF.feet) && midCol(s) > PITS[1]!.to + 1, 'hinter Grube 2').toBe(true);
    hopOver(s, p, TROUGHS[0]!, 30);
    expect(standsAt(s, SHELF.feet) && midCol(s) > TROUGHS[0]!.to + 1, 'hinter Mulde 1').toBe(true);
    walkRight(s, p, SHELF.to + 2);
    p.until({}, () => s.player.grounded, 60);
    expect(standsAt(s, FLOOR), 'unten am Pferch').toBe(true);
  },
  /** Über die Höcker des Pferchs, unter dem Eiszahn durch zum Steinmännchen. */
  pen(s: GameState, p: Play) {
    walkRight(s, p, CHECKPOINT.cx + 1);
    expect(standsAt(s, FLOOR), 'am Steinmännchen').toBe(true);
  },
  /** Mit Anlauf über das lange Eis und das Eiswasser, gleich weiter über Grube 4. */
  longIce(s: GameState, p: Play) {
    runAndJump(s, p, PITS[2]!);
    expect(standsAt(s, FLOOR) && midCol(s) > PITS[2]!.to + 1, 'hinter dem Eiswasser').toBe(true);
    runAndJump(s, p, PITS[3]!);
    expect(standsAt(s, FLOOR) && midCol(s) > PITS[3]!.to + 1, 'hinter Grube 4').toBe(true);
  },
  /** Über die Mulde zwischen den Eiskanten, unter dem Felsnest durch, über beide Mulden mit der Felsinsel. */
  troughs(s: GameState, p: Play) {
    runAndJump(s, p, TROUGHS[1]!); // die Kanten sind Eis: mit Schwung hinüber statt an der Kante anzuhalten
    expect(standsAt(s, FLOOR) && midCol(s) > TROUGHS[1]!.to + 1, 'hinter Mulde 2').toBe(true);
    walkRight(s, p, TROUGHS[2]!.from - 2);
    hopOver(s, p, TROUGHS[2]!);
    expect(standsAt(s, FLOOR) && midCol(s) > ISLAND.from, 'auf der Felsinsel').toBe(true);
    hopOver(s, p, TROUGHS[3]!);
    expect(standsAt(s, FLOOR) && midCol(s) > TROUGHS[3]!.to + 1, 'hinter Mulde 4').toBe(true);
  },
  /** Mit Anlauf übers Eiswasser, unter dem Felsdach mit den Eiszapfen durch zum Gipfelkreuz. */
  finish(s: GameState, p: Play) {
    runAndJump(s, p, PITS[4]!);
    expect(standsAt(s, FLOOR) && midCol(s) > PITS[4]!.to + 1, 'hinter dem zweiten Eiswasser').toBe(true);
    walkRight(s, p, L.width, 900);
  },
};

describe('Level 2-1: Aufbau', () => {
  it('ist gültig, heißt Verschneite Alm, spielt in Welt 2 und hat die Maße', () => {
    expect(validateLevel(L, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    expect(L.name).toBe('Verschneite Alm');
    expect(L.world).toBe(2);
    expect(L.width).toBeGreaterThanOrEqual(200); expect(L.width).toBeLessThanOrEqual(240);
    expect(L.height).toBeGreaterThanOrEqual(14); expect(L.height).toBeLessThanOrEqual(24);
    expect(L.platforms).toEqual([]);
  });

  it('genau ein Steinmännchen bei 40–65 % der Breite, hinter dem Eiszahn; das Gipfelkreuz am Ende; kein geheimes', () => {
    const cps = spawns('checkpoint');
    expect(cps.length).toBe(1);
    expect(cps[0]!.cx).toBe(CHECKPOINT.cx);
    expect(cps[0]!.cx / L.width).toBeGreaterThanOrEqual(0.4); expect(cps[0]!.cx / L.width).toBeLessThanOrEqual(0.65);
    expect(cps[0]!.cx).toBeGreaterThan(TOWER.x1);
    const goals = spawns('goal');
    expect(goals.length).toBe(1);
    expect(goals[0]!.cx).toBe(GOAL.cx);
    expect(goals[0]!.cx).toBeGreaterThan(L.width - 10);
    expect(goals[0]!.cy).toBe(FLOOR - 1);
    expect(spawns('secretGoal')).toEqual([]);
    expect(L.start).toEqual({ cx: 3, cy: FLOOR - 1 });
  });

  it('mindestens 3 Pinguine, höchstens 2 Eiszapfen, kein dünnes Eis, keine anderen Gegner', () => {
    expect(spawns('penguin').length).toBeGreaterThanOrEqual(3);
    expect(spawns('fallingRock').length).toBeLessThanOrEqual(2);
    expect([...L.cells].filter((c) => c === Cell.ThinIce)).toEqual([]);
    expect([...spawns('beetle'), ...spawns('snail'), ...spawns('boss')]).toEqual([]);
  });

  it('je eine Helm- und eine Steigeisen-Kiste, die Helm-Kiste zuerst; eine versteckte Kiste; mindestens 30 Kristalle', () => {
    const helm = crates('helm'), crampons = crates('crampons');
    expect(helm.length).toBe(1);
    expect(crampons.length).toBe(1);
    expect(helm[0]!.cx).toBeLessThan(crampons[0]!.cx);
    expect(crates('sling')).toEqual([]);
    expect(crates('enzian')).toEqual([]);
    expect([...L.cells].filter((c) => c === Cell.HiddenCrate).length).toBe(1);
    expect(cellAt(HIDDEN.cx, HIDDEN.cy)).toBe(Cell.HiddenCrate);
    expect(spawns('crystal').length).toBeGreaterThanOrEqual(30);
  });

  it('beide Kisten stehen im Pferch zwischen zwei Höckern, vor dem Eiszahn; die Höcker sind eine Kachel hoch', () => {
    for (const c of [...crates('helm'), ...crates('crampons')]) {
      expect(c.cx).toBeGreaterThan(PEN.left); expect(c.cx).toBeLessThan(PEN.right);
      expect(c.cy).toBe(FLOOR - 4);
    }
    for (const hx of [PEN.left, PEN.right]) {
      expect(solid(hx, FLOOR - 1) && !solid(hx, FLOOR - 2), `Höcker ${hx}`).toBe(true);
    }
    expect(PEN.right).toBeLessThan(TOWER.x0);
  });
});

describe('Level 2-1: kurze Eisflächen', () => {
  it('die drei Eisflecken am Anfang sind höchstens 6 lang: einer endet auf Fels, einer an einer Stufe, einer an einer Grube', () => {
    for (const ice of [ICE_ROCK, ICE_WALL, ICE_PIT]) {
      const feet = surface(ice.from);
      for (let cx = ice.from; cx <= ice.to; cx++) expect(cellAt(cx, feet), `Eis ${cx}`).toBe(Cell.Ice);
      expect(cellAt(ice.from - 1, feet), `vor Eis ${ice.from}`).not.toBe(Cell.Ice);
      expect(cellAt(ice.to + 1, feet), `hinter Eis ${ice.to}`).not.toBe(Cell.Ice);
      expect(ice.to - ice.from + 1).toBeLessThanOrEqual(6);
    }
    expect(cellAt(ICE_ROCK.rock, FLOOR)).toBe(Cell.Ground);
    expect(PITS[0]!.from - ICE_ROCK.rock).toBe(4);
    expect(solid(ICE_WALL.wall, FLOOR - 1) && !solid(ICE_WALL.wall, FLOOR - 2)).toBe(true);
    expect(ICE_PIT.to + 1).toBe(PITS[1]!.from);
  });

  it('wer aus vollem Lauf auf dem ersten Eisfleck loslässt, rutscht auf den Fels und bleibt vor Grube 1 stehen', () => {
    for (const rel of [0, 1, 2, 3, 4, 5]) {
      const s = still();
      placePlayer(s, 2, FLOOR - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => midX(s) >= (ICE_ROCK.from + rel) * TILE, 300);
      expect(s.player.body.vx, `loslassen bei ${ICE_ROCK.from + rel}: Renntempo`).toBeGreaterThan(DEFAULT_TUNING.walkSpeed + 1);
      p.step({}, 200);
      expect(has(p.events, 'death'), `loslassen bei ${ICE_ROCK.from + rel}`).toBe(false);
      expect(standsAt(s, FLOOR) && s.player.body.vx === 0, `loslassen bei ${ICE_ROCK.from + rel}: steht`).toBe(true);
      expect(s.player.body.x + s.player.body.w, `loslassen bei ${ICE_ROCK.from + rel}: vor der Grube`).toBeLessThanOrEqual(PITS[0]!.from * TILE);
    }
  });

  it('wer aus vollem Lauf auf dem zweiten Eisfleck loslässt, rutscht an die Stufe und bleibt heil', () => {
    for (const rel of [0, 2, 4, 5]) {
      const s = still();
      placePlayer(s, PITS[0]!.to + 1, FLOOR - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => midX(s) >= (ICE_WALL.from + rel) * TILE, 300);
      p.step({}, 200);
      expect(has(p.events, 'death'), `loslassen bei ${ICE_WALL.from + rel}`).toBe(false);
      expect(standsAt(s, FLOOR) && Math.abs(s.player.body.vx) < 1, `loslassen bei ${ICE_WALL.from + rel}: steht`).toBe(true);
      expect(s.player.body.x + s.player.body.w).toBeLessThanOrEqual(ICE_WALL.wall * TILE + 1e-6);
    }
  });
});

describe('Level 2-1: Gruben', () => {
  it('die Gruben sind 2 bis 3 breit (höchstens 4 ohne Rennen); zwei davon sind Eiswasser, die Ränder liegen gleich hoch', () => {
    expect(pits()).toEqual(PITS);
    for (const pit of PITS) {
      const w = pit.to - pit.from + 1;
      expect(w, nameOf(pit)).toBeGreaterThanOrEqual(2);
      expect(w, nameOf(pit)).toBeLessThanOrEqual(3);
      expect(surface(pit.from - 1), `${nameOf(pit)}: Ränder`).toBe(surface(pit.to + 1));
    }
    for (const w of WATER) for (let cx = w.from; cx <= w.to; cx++) expect(cellAt(cx, FLOOR), `Eiswasser ${cx}`).toBe(Cell.Water);
  });

  it('Eis-Regel: vor jeder Grube liegen höchstens 6 Eiskacheln, außer vor dem ersten Eiswasser, das man schon vor dem Anlauf sieht', () => {
    for (const pit of PITS) {
      const n = iceBefore(pit.from);
      if (pit === PITS[2]) {
        expect(n).toBe(LONG_ICE.to - LONG_ICE.from + 1);
        expect(n).toBeLessThanOrEqual(9);
      } else expect(n, nameOf(pit)).toBeLessThanOrEqual(6);
    }
  });

  it('jede Grube ist mit Renntempo überspringbar', () => {
    for (const pit of PITS) {
      const s = still();
      placePlayer(s, runUp(pit, 10), surface(pit.from - 1) - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => s.player.body.x + s.player.body.w >= pit.from * TILE - 2, 300);
      p.step({ right: true, jump: true }, 40);
      p.until({ right: true }, () => s.player.grounded, 200);
      expect(has(p.events, 'death'), nameOf(pit)).toBe(false);
      expect(s.player.grounded && midX(s) > (pit.to + 1) * TILE, nameOf(pit)).toBe(true);
    }
  });

  it('jede Grube und jede Mulde geht auch aus dem Stand von der Kante', () => {
    for (const o of OBSTACLES) {
      const s = still();
      placePlayer(s, o.from - 1, o.feet - 1);
      s.player.body.x = o.from * TILE - 2 - s.player.body.w;
      const p = play(s);
      p.step({}, 10);
      jumpTo(s, p, () => (o.to + 2.5) * TILE);
      expect(has(p.events, 'death'), nameOf(o)).toBe(false);
      expect(standsAt(s, o.feet) && midX(s) > (o.to + 1) * TILE, nameOf(o)).toBe(true);
    }
  });

  it('kein Gegner steht direkt an einer Landestelle', () => {
    for (const o of OBSTACLES) {
      const close = L.spawns.filter((e) => (e.kind === 'penguin' || e.kind === 'beetle' || e.kind === 'snail') && e.cx > o.to && e.cx <= o.to + 3);
      expect(close, nameOf(o)).toEqual([]);
    }
  });

  it('Pinguine nehmen niemandem die Landung, mit echter Kamera und wartendem Spieler (alle Gruben und Mulden, hochkant und quer)', () => {
    const levelPx = { w: L.width * TILE, h: L.height * TILE };
    function tryJump(o: (typeof OBSTACLES)[number], viewW: number, mode: 'run' | 'stand', wait: number) {
      const s = createGame(L); // mit Gegnern
      s.rocks = [];
      placePlayer(s, mode === 'run' ? runUp(o, 6) : o.from - 1, o.feet - 1);
      if (mode === 'stand') s.player.body.x = o.from * TILE - 2 - s.player.body.w;
      const view = { w: viewW, h: VIEW_H };
      const cam = createCamera(s.player, view, levelPx);
      const sampler = new InputSampler();
      const events: GameEvent[] = [];
      let recording = false;
      const step = (input: Partial<Held>) => {
        const ev = stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: viewW }, STEP);
        if (recording) events.push(...ev);
        stepCamera(cam, s.player, view, levelPx, STEP);
      };
      for (let i = 0; i < 3 + Math.round(wait * 60); i++) step({});
      if (mode === 'run') for (let n = 0; n < 300 && s.player.body.x + s.player.body.w < o.from * TILE - 2; n++) step({ right: true });
      recording = true;
      // Absprung mit vollem Sprung, in der Luft auf die Landestelle gesteuert.
      for (let i = 0; i < 200 && s.phase === 'playing' && (i === 0 || !s.player.grounded); i++) {
        const b = s.player.body, dx = (o.to + 2.5) * TILE - midX(s), brake = (b.vx * Math.abs(b.vx)) / (2 * DEFAULT_TUNING.airAccel);
        step({ ...(dx - brake > 3 ? { right: true } : dx - brake < -3 ? { left: true } : {}), jump: i < 40 });
      }
      const landed = s.player.grounded && midX(s) > (o.to + 1) * TILE;
      for (let i = 0; i < 6; i++) step({ right: true });
      return { events, landed };
    }
    for (const o of OBSTACLES) {
      for (const viewW of [256, 416, 512]) {
        for (const wait of [0, 0.5, 1, 2, 3]) {
          for (const mode of ['run', 'stand'] as const) {
            const r = tryJump(o, viewW, mode, wait);
            const name = `${nameOf(o)} ${mode === 'run' ? 'Anlauf' : 'Stand'} nach ${wait} s, Bild ${viewW}`;
            expect(r.events.filter((e) => e.type === 'hurt'), name).toEqual([]);
            expect(r.landed, `${name}: gelandet`).toBe(true);
          }
        }
      }
    }
  }, 30_000);
});

describe('Level 2-1: Eis vor einer Grube, hochkant mit Renntempo (Review #1)', () => {
  /** Gruben, vor denen Eis liegt, und wo der Anlauf dazu auf Fels beginnt. */
  const ICE_PITS = [{ pit: PITS[1]!, from: SHELF.from }, { pit: PITS[2]!, from: CHECKPOINT.cx - 4 }, { pit: PITS[3]!, from: CHECKPOINT.cx - 4 }, { pit: PITS[4]!, from: TROUGHS[3]!.to + 1 }];
  const levelPx = { w: L.width * TILE, h: L.height * TILE };
  const view = { w: 256, h: VIEW_H };

  it('die Liste ist vollständig: vor genau diesen Gruben liegt Eis', () => {
    expect(PITS.filter((pit) => iceBefore(pit.from) > 0)).toEqual(ICE_PITS.map((e) => e.pit));
  });

  /**
   * Rennt ab `from` nach rechts (echte Kamera, 256 px) und springt an jeder Grubenkante. Ab dem Bild, in dem `pit` am rechten Rand
   * auftaucht, gilt `react`. Liefert die Ereignisse, ob Kraxel heil ist, und wo er beim Auftauchen stand.
   */
  function iceRun(e: (typeof ICE_PITS)[number], react: 'jump' | 'brake', reaction = 0.2) {
    const s = still();
    placePlayer(s, e.from, surface(e.from) - 1);
    const cam = createCamera(s.player, view, levelPx);
    const sampler = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, seenAt = 0, iceVx = -1, jumping = 0;
    const iceStart = e.pit.from - iceBefore(e.pit.from);
    for (let f = 0; f < 900 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && e.pit.from * TILE < cam.x + view.w) { seen = f; seenAt = (e.pit.from * TILE - (b.x + b.w)) / TILE; }
      if (iceVx < 0 && s.player.grounded && midX(s) >= iceStart * TILE) iceVx = b.vx;
      let input: Partial<Held> = { right: true };
      const braking = react === 'brake' && seen >= 0 && f >= seen + Math.round(reaction * 60);
      if (braking) input = b.vx > 0 ? { left: true } : {};
      else {
        // An jeder Grubenkante abspringen und den Sprung voll halten.
        const edge = PITS.some((pit) => s.player.grounded && b.x + b.w >= pit.from * TILE - 2 && b.x < pit.from * TILE);
        if (edge && jumping <= 0) jumping = 40;
        if (jumping > 0) { input = { right: true, jump: true }; jumping--; }
      }
      events.push(...stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (react === 'jump' && s.player.grounded && midX(s) > (e.pit.to + 2) * TILE) break;
      if (braking && s.player.grounded && Math.abs(b.vx) < 1 && f > seen + 60) break;
    }
    return { s, events, seenAt, iceVx };
  }

  it('wer mit Renntempo aufs Eis kommt, sieht die Grube rechtzeitig und kommt mit einem Sprung an der Kante heil hinüber', () => {
    for (const e of ICE_PITS) {
      const { s, events, iceVx } = iceRun(e, 'jump');
      const name = nameOf(e.pit);
      expect(iceVx, `${name}: Renntempo beim Betreten des Eises`).toBeGreaterThan(DEFAULT_TUNING.walkSpeed + 1);
      expect(has(events, 'death'), name).toBe(false);
      expect(s.player.grounded && midX(s) > (e.pit.to + 1) * TILE, `${name}: drüben`).toBe(true);
    }
  });

  it('wer beim Auftauchen der Grube sofort oder nach bis zu 0,35 s Schrecksekunde gegenlenkt, kommt vor ihr zum Stehen, wenn keine andere Grube dazwischen liegt', () => {
    let tested = 0;
    for (const e of ICE_PITS) {
      const probe = iceRun(e, 'jump');
      // Liegt beim Auftauchen noch eine andere Grube davor, gilt das Bremsen für diese; die ist dann schon früher zu sehen.
      const front = e.pit.from - probe.seenAt; // Vorderkante beim Auftauchen, in Kacheln
      const before = PITS.filter((pit) => pit.from < e.pit.from && pit.from > front - 1);
      if (before.length > 0) continue;
      for (const reaction of [0, 0.2, 0.35]) {
        const { s, events } = iceRun(e, 'brake', reaction);
        const name = `${nameOf(e.pit)}, Schreck ${reaction} s`;
        expect(has(events, 'death'), name).toBe(false);
        expect(s.player.grounded, name).toBe(true);
        expect(s.player.body.x + s.player.body.w / 2, `${name}: vor der Grube`).toBeLessThan(e.pit.from * TILE + 4); // Gnade der Eiskante
      }
      tested++;
    }
    expect(tested).toBe(3); // Grube 2, das erste Eiswasser und das zweite; vor Grube 4 liegt beim Auftauchen das erste Eiswasser
  });

  it('das erste Eiswasser ist schon vom Fels vor dem langen Eis zu sehen (hochkant): man sieht es, bevor man aufs Eis kommt', () => {
    const { seenAt } = iceRun(ICE_PITS[1]!, 'jump');
    expect(iceBefore(PITS[2]!.from)).toBe(LONG_ICE.to - LONG_ICE.from + 1);
    expect(seenAt, 'Abstand zur Grube beim Auftauchen').toBeGreaterThan(iceBefore(PITS[2]!.from));
  });
});

describe('Level 2-1: Pinguin-Mulden', () => {
  it('jeder Pinguin steht in einer Mulde: 3 breit, eine Kachel tief, Eisboden, auf beiden Seiten eine Kachel hohe Wand', () => {
    const list = spawns('penguin');
    expect(list.length).toBe(TROUGHS.length);
    for (const t of TROUGHS) {
      const inside = list.filter((e) => e.cx >= t.from && e.cx <= t.to);
      expect(inside.length, `Mulde ${t.from}`).toBe(1);
      expect(inside[0]!.cy, `Mulde ${t.from}`).toBe(t.rim);
      for (let cx = t.from; cx <= t.to; cx++) {
        expect(solid(cx, t.rim), `Mulde ${t.from}: Zelle ${cx}`).toBe(false);
        expect(cellAt(cx, t.rim + 1), `Mulde ${t.from}: Boden ${cx}`).toBe(Cell.Ice);
      }
      for (const wx of [t.from - 1, t.to + 1]) {
        expect(solid(wx, t.rim) && !solid(wx, t.rim - 1), `Mulde ${t.from}: Rand ${wx}`).toBe(true);
      }
    }
    // Die erste Mulde liegt auf Fels, die zweite zwischen Eiskanten.
    expect(cellAt(TROUGHS[0]!.from - 1, TROUGHS[0]!.rim)).toBe(Cell.Ground);
    expect(cellAt(TROUGHS[1]!.from - 1, TROUGHS[1]!.rim)).toBe(Cell.Ice);
    expect(cellAt(TROUGHS[1]!.to + 1, TROUGHS[1]!.rim)).toBe(Cell.Ice);
    expect([ISLAND.from - 1, ISLAND.to + 1]).toEqual([TROUGHS[2]!.to, TROUGHS[3]!.from]);
  });

  it('vor der ersten Mulde liegen mindestens 8 Kacheln freier Fels: Platz, den ersten Pinguin zu beobachten', () => {
    const t = TROUGHS[0]!;
    for (let cx = t.from - 8; cx < t.from; cx++) {
      expect(cellAt(cx, t.rim), `Fels ${cx}`).toBe(Cell.Ground);
      expect(solid(cx, t.rim - 1) || solid(cx, t.rim - 2), `frei über ${cx}`).toBe(false);
    }
  });

  it('wer am Rand wartet, sieht den Pinguin rutschen und abprallen und wird nicht getroffen; der Pinguin bleibt 20 s in seiner Mulde', () => {
    for (const t of TROUGHS) {
      for (const side of [-1, 1] as const) {
        const s = createGame(L, undefined, { helm: true });
        s.rocks = [];
        placePlayer(s, side < 0 ? t.from - 1 : t.to + 1, t.rim - 1);
        const p = play(s, 256, true);
        const e = s.enemies.find((en) => en.body.x >= t.from * TILE - 1 && en.body.x < (t.to + 1) * TILE)!;
        for (let i = 0; i < 20 * 60; i++) {
          p.step({});
          expect(e.alive, `Mulde ${t.from}`).toBe(true);
          expect(e.body.x >= t.from * TILE - 1e-6 && e.body.x + e.body.w <= (t.to + 1) * TILE + 1e-6, `Mulde ${t.from} nach ${i} Schritten`).toBe(true);
        }
        const name = `Mulde ${t.from}, ${side < 0 ? 'links' : 'rechts'}`;
        expect(count(p.events, 'penguinSlide'), `${name}: rutscht immer wieder`).toBeGreaterThanOrEqual(3);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(s.player.helm, name).toBe(true);
      }
    }
  }, 30_000);

  it('wer unten in einer Mulde steht, wird vom Pinguin getroffen; wer vom Rand auf ihn fällt, stampft ihn', () => {
    for (const t of TROUGHS) {
      const s = createGame(L, undefined, { helm: true });
      s.rocks = [];
      placePlayer(s, t.from, t.rim); // auf dem Muldenboden, links neben dem Pinguin
      const p = play(s, 256, true);
      p.step({}, 120);
      expect(has(p.events, 'hurt'), `Mulde ${t.from}`).toBe(true);
    }
    // Der Pinguin ist nur 2 px niedriger als der Rand: wer genau dann hineinfällt, wenn er vorbeirutscht, landet auf ihm.
    const t = TROUGHS[1]!;
    const s = createGame(L, undefined, { helm: true });
    s.rocks = [];
    placePlayer(s, t.from - 3, t.rim - 1);
    const p = play(s, 256, true);
    p.step({}, 2);
    p.until({ right: true }, () => feetRow(s) > t.rim + 0.5 || has(p.events, 'stomp'), 200);
    expect(has(p.events, 'stomp')).toBe(true);
    expect(has(p.events, 'hurt')).toBe(false);
  });

  it('auf der Eiskante vor der zweiten Mulde: wer mit Renntempo vom Fels aufs Eis kommt und gleich gegenlenkt, bleibt oben', () => {
    const t = TROUGHS[1]!;
    const s = still();
    placePlayer(s, PITS[3]!.from - 6, FLOOR - 1); // Anlauf auf dem Eis hinter dem ersten Eiswasser, dann mit Renntempo über Grube 4
    const p = play(s);
    p.step({}, 2);
    p.until({ right: true }, () => s.player.body.x + s.player.body.w >= PITS[3]!.from * TILE - 2, 200);
    p.step({ right: true, jump: true }, 40);
    p.until({ right: true }, () => s.player.grounded, 100);
    p.until({ right: true }, () => midX(s) >= (t.from - 4) * TILE, 200); // erste Zelle der Eiskante
    expect(cellAt(t.from - 4, FLOOR), 'Eiskante beginnt').toBe(Cell.Ice);
    expect(s.player.body.vx, 'Renntempo am Eis').toBeGreaterThan(DEFAULT_TUNING.walkSpeed + 1);
    p.until({ left: true }, () => s.player.body.vx <= 0, 120);
    p.step({}, 60);
    expect(has(p.events, 'death')).toBe(false);
    expect(standsAt(s, FLOOR), 'oben auf der Eiskante').toBe(true);
    expect(midX(s)).toBeLessThan(t.from * TILE + 4);
  });
});

describe('Level 2-1: Steigeisen am Eiszahn', () => {
  /** Kraxel steht neben dem Eiszahn (links oder rechts), bleibt `wait` Schritte stehen, dann Sprung + oben + zum Zahn. */
  const onTop = (s: GameState) => standsAt(s, TOWER.top) && midCol(s) >= TOWER.x0 && midCol(s) <= TOWER.x1 + 1;
  /** Kraxel steht neben dem Eiszahn (links oder rechts), bleibt `wait` Schritte stehen, dann Sprung + oben + zum Zahn. `top`: stand er je oben? */
  function standingClimb(opts: Opts, side: -1 | 1, wait: number, upAfter = 0) {
    const s = still(L, opts);
    placePlayer(s, side < 0 ? TOWER.x0 - 1 : TOWER.x1 + 1, FLOOR - 1);
    const dir = side < 0 ? { right: true } : { left: true };
    const jumpPart: Script = upAfter > 0 ? [[{ ...dir, jump: true }, upAfter]] : [];
    const sm = new InputSampler();
    let top = false;
    for (const [input, n] of [[{}, 2 + wait], ...jumpPart, [{ ...dir, up: true, jump: true }, 200 - upAfter], [{}, 20]] as Script) {
      for (let i = 0; i < n; i++) {
        stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
        top ||= onTop(s);
      }
    }
    return { s, top };
  }

  it('der Eiszahn schwebt mit einem Durchgang darunter, sein Dach liegt 8 Kacheln über dem Boden, Edelweiß 2 obenauf', () => {
    for (let cx = TOWER.x0; cx <= TOWER.x1; cx++) {
      for (let cy = TOWER.top; cy <= TOWER.bottom; cy++) expect(solid(cx, cy), `Zahn ${cx},${cy}`).toBe(true);
      expect(solid(cx, TOWER.top - 1), `über dem Zahn ${cx}`).toBe(false);
      for (let cy = TOWER.bottom + 1; cy < FLOOR; cy++) expect(solid(cx, cy), `Durchgang ${cx},${cy}`).toBe(false);
      expect(surface(cx)).toBe(FLOOR);
    }
    expect(FLOOR - TOWER.top).toBe(8);
    expect(FLOOR - TOWER.bottom - 1).toBe(2);
    expect(edelweiss(1)).toMatchObject({ cx: TOWER.x0 + 1, cy: TOWER.top - 1 });
  });

  it('in 6 Spalten um den Eiszahn gibt es nichts, auf das man steigen könnte: nur ebenen Boden', () => {
    for (let cx = TOWER.x0 - 6; cx <= TOWER.x1 + 6; cx++) {
      if (cx >= TOWER.x0 && cx <= TOWER.x1) continue;
      expect(surface(cx), `Boden ${cx}`).toBe(FLOOR);
      for (let cy = 0; cy < FLOOR; cy++) expect(cellAt(cx, cy), `frei ${cx},${cy}`).toBe(Cell.Empty);
    }
  });

  it('ohne Steigeisen nie zu schaffen: stehen, dann Sprung + oben + Richtung, von beiden Seiten und zu vielen Zeitpunkten', () => {
    for (const side of [-1, 1] as const) {
      for (let wait = 0; wait < 80; wait += 4) {
        for (const upAfter of [0, 8, 16]) {
          const { s, top } = standingClimb({ helm: true }, side, wait, upAfter);
          const name = `Seite ${side}, warten ${wait}, oben nach ${upAfter}`;
          expect(top, name).toBe(false);
          expect(s.session.edelweiss[1], name).toBe(false);
        }
      }
    }
  });

  it('ohne Steigeisen nie zu schaffen: mit Anlauf aus vielen Entfernungen und mit vielen Absprungzeitpunkten', () => {
    let tries = 0;
    for (const side of [-1, 1] as const) {
      const dir = side < 0 ? { right: true } : { left: true };
      for (const back of [2, 4, 6, 8, 10, 12]) {
        for (let j = 1; j < 120; j += 3) {
          const s = still(L, { helm: true });
          placePlayer(s, side < 0 ? TOWER.x0 - back : TOWER.x1 + back, FLOOR - 1);
          const sm = new InputSampler();
          let top = false;
          for (const [input, n] of [[{}, 2], [dir, j], [{ ...dir, up: true, jump: true }, 250]] as Script) {
            for (let i = 0; i < n; i++) {
              stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
              top ||= feetRow(s) <= TOWER.top + 1e-6;
            }
          }
          tries++;
          expect(top || s.session.edelweiss[1], `Seite ${side}, ${back} zurück, Absprung nach ${j}`).toBe(false);
        }
      }
    }
    expect(tries).toBeGreaterThanOrEqual(400);
  }, 30_000);

  it('mit Steigeisen aus dem Stand immer zu schaffen, von beiden Seiten und egal wann oben gedrückt wird', () => {
    for (const side of [-1, 1] as const) {
      for (let wait = 0; wait < 80; wait += 8) {
        for (const upAfter of [0, 6, 12]) {
          const { s, top } = standingClimb({ special: 'crampons' }, side, wait, upAfter);
          const name = `Seite ${side}, warten ${wait}, oben nach ${upAfter}`;
          expect(s.session.edelweiss[1], name).toBe(true);
          expect(top, name).toBe(true);
        }
      }
    }
  });

  it('Sackgasse ausgeschlossen: ohne Helm gibt die H-Kiste den Helm, die T-Kiste dann die Steigeisen, und der Zahn geht', () => {
    const s = calm();
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    const p = play(s);
    const take = (crate: { cx: number; cy: number }) => {
      placePlayer(s, crate.cx, FLOOR - 1);
      p.step({}, 2);
      p.step({ jump: true }, 10);
      p.step({}, 40);
      const item = s.pickups.find((it) => it.kind === 'item' && !it.taken)!;
      expect(item, `Item aus ${crate.cx}`).toBeDefined();
      for (let i = 0; i < 400 && !item.taken; i++) {
        const dx = item.body.x + item.body.w / 2 - midX(s);
        p.step(dx > 2 ? { right: true } : dx < -2 ? { left: true } : {});
      }
      expect(item.taken, `Item aus ${crate.cx} genommen`).toBe(true);
    };
    take(crates('helm')[0]!);
    expect([s.player.helm, s.player.special]).toEqual([true, null]);
    take(crates('crampons')[0]!);
    expect([s.player.helm, s.player.special]).toEqual([true, 'crampons']);
    walkRight(s, p, TOWER.x0 - 3);
    goTo(s, p, TOWER.x0 - 1);
    p.step({}, 10);
    p.step({ right: true, up: true, jump: true }, 200);
    p.step({}, 20);
    expect(s.session.edelweiss[1]).toBe(true);
    expect(has(p.events, 'death')).toBe(false);
  });

  it('wer die T-Kiste ohne Helm öffnet, bekommt zuerst den Helm', () => {
    const s = calm();
    const t = crates('crampons')[0]!;
    placePlayer(s, t.cx, FLOOR - 1);
    const ev = runGame(s, [[{}, 2], [{ jump: true }, 10], [{}, 40]]);
    expect(ev).toContainEqual(expect.objectContaining({ type: 'itemSpawn', item: 'helm' }));
  });

  it('Helm und Steigeisen bleiben im Pferch und laufen nicht davon', () => {
    const inPen = (it: { body: { x: number; w: number } }) => it.body.x > (PEN.left + 1) * TILE - 1 && it.body.x + it.body.w < PEN.right * TILE + 1;
    // Der Helm allein: Kiste öffnen, aus dem Weg gehen, 10 s warten.
    {
      const s = calm();
      const h = crates('helm')[0]!;
      placePlayer(s, h.cx, FLOOR - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 10], [{}, 20]]);
      placePlayer(s, PEN.left - 3, FLOOR - 1);
      runGame(s, [[{}, 10 * 60]]);
      const helm = s.pickups.find((it) => it.kind === 'item')!;
      expect([helm.item, helm.taken, inPen(helm)]).toEqual(['helm', false, true]);
    }
    // Die Steigeisen: mit Helm die T-Kiste öffnen, aus dem Weg gehen, 10 s warten.
    {
      const s = calm(L, { helm: true });
      const t = crates('crampons')[0]!;
      placePlayer(s, t.cx, FLOOR - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 10], [{}, 20]]);
      placePlayer(s, PEN.left - 3, FLOOR - 1);
      runGame(s, [[{}, 10 * 60]]);
      const crampons = s.pickups.find((it) => it.kind === 'item')!;
      expect([crampons.item, crampons.taken, inPen(crampons)]).toEqual(['crampons', false, true]);
    }
  });
});

describe('Level 2-1: Edelweiß 1 im Felsnest', () => {
  it('das Nest schwebt: Edelweiß 1 zwischen zwei Felsblöcken, sonst fester Fels; darunter drei Kacheln frei', () => {
    expect(edelweiss(0)).toMatchObject({ cx: NEST_ROCK.cx, cy: NEST.top + 1 });
    expect(cellAt(NEST_ROCK.cx, NEST.top)).toBe(Cell.Rock);
    expect(cellAt(NEST_ROCK.cx, NEST.bottom)).toBe(Cell.Rock);
    for (const cx of [NEST.x0, NEST.x1]) for (let cy = NEST.top; cy <= NEST.bottom; cy++) expect(cellAt(cx, cy), `${cx},${cy}`).toBe(Cell.Ground);
    for (let cx = NEST.x0; cx <= NEST.x1; cx++) {
      for (let cy = NEST.bottom + 1; cy < FLOOR; cy++) expect(solid(cx, cy), `unter dem Nest ${cx},${cy}`).toBe(false);
      expect(solid(cx, NEST.top - 1)).toBe(false);
    }
  });

  it('mit Helm von unten erreichbar', () => {
    const s = still(L, { helm: true });
    placePlayer(s, NEST_ROCK.cx, FLOOR - 1);
    const ev = runGame(s, [[{}, 2], [{ jump: true }, 20], [{}, 40], [{ jump: true }, 30], [{}, 40]]);
    expect(ev).toContainEqual({ type: 'rockBreak', ...NEST_ROCK });
    expect(s.session.edelweiss[0]).toBe(true);
  });

  it('ohne Helm: aufs Nest kraxeln (von links und rechts) und von oben durchstampfen', () => {
    for (const side of [-1, 1] as const) {
      const s = still();
      placePlayer(s, side < 0 ? NEST.x0 - 1 : NEST.x1 + 1, FLOOR - 1);
      const p = play(s);
      const dir = side < 0 ? { right: true } : { left: true };
      p.step({}, 2);
      p.step({ ...dir, jump: true }, 6);
      p.until({ ...dir, up: true, jump: true }, () => standsAt(s, NEST.top), 120);
      p.step({}, 10);
      expect(standsAt(s, NEST.top), `Seite ${side}: oben auf dem Nest`).toBe(true);
      goTo(s, p, NEST_ROCK.cx);
      p.step({ jump: true }, 8);
      p.step({ down: true }, 1);
      p.step({}, 80);
      expect(p.events, `Seite ${side}`).toContainEqual({ type: 'rockBreak', cx: NEST_ROCK.cx, cy: NEST.top });
      expect(s.session.edelweiss[0], `Seite ${side}`).toBe(true);
      expect(standsAt(s, FLOOR), `Seite ${side}: wieder unten`).toBe(true);
    }
  });

  it('ohne Helm und ohne Stampfen bleibt Edelweiß 1 im Nest', () => {
    for (const [feet, dir] of [[FLOOR, {}], [NEST.top, {}], [NEST.top, { right: true }], [NEST.top, { left: true }]] as const) {
      const s = still();
      placePlayer(s, NEST_ROCK.cx, feet - 1);
      runGame(s, [[{}, 2], [{ ...dir, jump: true }, 20], [dir, 40], [{ ...dir, jump: true }, 30], [dir, 40]]);
      expect(s.session.edelweiss[0], `Füße ${feet} ${JSON.stringify(dir)}`).toBe(false);
    }
    const s = still();
    placePlayer(s, NEST_ROCK.cx, FLOOR - 1);
    expect(runGame(s, [[{}, 2], [{ jump: true }, 20], [{}, 30]])).toContainEqual({ type: 'bump', ...NEST_ROCK });
  });
});

describe('Level 2-1: Edelweiß 3 über dem Felsdach', () => {
  /** Kraxel steht auf dem Felsdach unter der versteckten Kiste, deckt sie auf und kommt wieder zur Ruhe. */
  function revealHidden(l: LevelData = L) {
    const s = still(l);
    placePlayer(s, HIDDEN.cx, ROOF.top - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ jump: true }, 8);
    p.step({}, 60);
    return { s, p };
  }

  it('das Felsdach schwebt drei Kacheln über dem Boden; die versteckte Kiste liegt zwei Reihen über dem Dach, Edelweiß 3 fünf Reihen darüber', () => {
    for (let cx = ROOF.x0; cx <= ROOF.x1; cx++) {
      for (let cy = ROOF.top; cy <= ROOF.bottom; cy++) expect(solid(cx, cy), `Dach ${cx},${cy}`).toBe(true);
      for (let cy = ROOF.bottom + 1; cy < FLOOR; cy++) expect(solid(cx, cy), `unter dem Dach ${cx},${cy}`).toBe(false);
      for (let cy = 0; cy < ROOF.top; cy++) if (cx !== HIDDEN.cx || cy !== HIDDEN.cy) expect(solid(cx, cy), `über dem Dach ${cx},${cy}`).toBe(false);
    }
    expect(HIDDEN.cy).toBe(ROOF.top - 3);
    expect(edelweiss(2)).toMatchObject({ cx: HIDDEN.cx, cy: HIDDEN.cy - 5 });
    expect(L.spawns.some((s) => s.kind === 'crystal' && s.cx === HIDDEN.cx && s.cy === ROOF.top - 1), 'Hinweis-Kristall unter der Kiste').toBe(true);
  });

  it('aufs Felsdach kommt man durch Kraxeln, von links und von rechts, egal wann oben gedrückt wird', () => {
    for (const [cx, dir] of [[ROOF.x0 - 1, { right: true }], [ROOF.x0 - 2, { right: true }], [ROOF.x1 + 1, { left: true }], [ROOF.x1 + 2, { left: true }]] as const) {
      for (const upAfter of [0, 6, 12, 20]) {
        const s = still();
        placePlayer(s, cx, FLOOR - 1);
        const jumpPart: Script = upAfter > 0 ? [[{ ...dir, jump: true }, upAfter]] : [];
        runGame(s, [[{}, 2], ...jumpPart, [{ ...dir, up: true, jump: true }, 80 - upAfter], [{}, 20]]);
        expect(standsAt(s, ROOF.top), `Start ${cx}, oben nach ${upAfter}`).toBe(true);
      }
    }
  });

  it('der Hinweis-Kristall führt an die versteckte Kiste; von ihr aus springt Kraxel an Edelweiß 3, von links und von rechts', () => {
    for (const side of [-1, 1] as const) {
      const { s, p } = revealHidden();
      expect(p.events).toContainEqual({ type: 'crateOpen', ...HIDDEN });
      goTo(s, p, HIDDEN.cx + side);
      const toward = side < 0 ? { right: true } : { left: true };
      p.step({ jump: true }, 14);
      p.until({ ...toward, jump: true }, () => s.player.body.vy > 0 && Math.abs(midCol(s) - HIDDEN.cx - 0.5) < 0.2, 60);
      p.until({ jump: true }, () => s.player.grounded, 60);
      p.step({}, 20);
      expect(standsAt(s, HIDDEN.cy), `von ${side < 0 ? 'links' : 'rechts'}: auf der Kiste`).toBe(true);
      p.step({ jump: true }, 30);
      p.step({}, 30);
      expect(s.session.edelweiss[2], `von ${side < 0 ? 'links' : 'rechts'}`).toBe(true);
    }
  });

  it('ohne die versteckte Kiste ist Edelweiß 3 nicht erreichbar, auch nicht mit Anlauf auf dem Dach, Kraxeln oder Steigeisen', () => {
    const without = withEmpty(HIDDEN.cx, HIDDEN.cy);
    expect(validateLevel(without, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    let tries = 0, highest = Infinity;
    for (let cx = ROOF.x0; cx <= ROOF.x1; cx += 2) {
      for (const dir of [{ right: true }, { left: true }, {}]) {
        for (const run of [0, 12, 30, 60]) {
          for (const opts of [{}, { special: 'crampons' as const }]) {
            const s = still(without, opts);
            placePlayer(s, cx, ROOF.top - 1);
            const script: Script = [[{}, 2], [dir, run], [{ ...dir, jump: true }, 40], [{ ...dir, up: true, jump: true }, 100], [{}, 20]];
            const sm = new InputSampler();
            for (const [input, n] of script) {
              for (let i = 0; i < n; i++) {
                stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                highest = Math.min(highest, s.player.body.y);
              }
            }
            tries++;
            expect(s.session.edelweiss[2], `Start ${cx}, Anlauf ${run}, ${JSON.stringify(dir)}, ${JSON.stringify(opts)}`).toBe(false);
          }
        }
      }
    }
    expect(tries).toBeGreaterThanOrEqual(100);
    // Der höchste Kopf bleibt deutlich unter der Zelle von Edelweiß 3.
    expect(highest).toBeGreaterThan((edelweiss(2).cy + 1) * TILE + 8);
  });
});

describe('Level 2-1: Eiszapfen (Review #4)', () => {
  /** Reihe des Bodens unter einem Zapfen. */
  const floorUnder = (r: { cx: number; cy: number }) => { let cy = r.cy; while (!solid(r.cx, cy)) cy++; return cy; };

  it('beide Zapfen hängen unter dem Felsdach über freiem Fels; weit weg von jeder Landestelle und jedem Absprung', () => {
    expect(spawns('fallingRock').map((r) => ({ cx: r.cx, cy: r.cy }))).toEqual(ICICLES);
    for (const r of ICICLES) {
      expect(solid(r.cx, r.cy - 1), `Decke über ${r.cx}`).toBe(true);
      expect(floorUnder(r), `Boden unter ${r.cx}`).toBe(FLOOR);
      expect(cellAt(r.cx, FLOOR), `fester Fels unter ${r.cx}`).toBe(Cell.Ground);
      for (const o of OBSTACLES) expect(r.cx - o.to > 6 || o.from - r.cx > 6, `${r.cx} neben ${nameOf(o)}`).toBe(true);
    }
  });

  it('wer unter einem Zapfen stehen bleibt, wird nach der Warnung getroffen; der Zapfen zerplatzt', () => {
    for (const r of ICICLES) {
      const s = calm(L, { helm: true });
      placePlayer(s, r.cx, FLOOR - 1);
      const p = play(s);
      p.step({}, 2 * 60);
      const warn = p.events.findIndex((e) => e.type === 'rockWarn');
      const hurt = p.events.findIndex((e) => e.type === 'hurt');
      expect(warn, `Zapfen ${r.cx}: Warnung`).toBeGreaterThanOrEqual(0);
      expect(hurt, `Zapfen ${r.cx}: Treffer nach der Warnung`).toBeGreaterThan(warn);
      expect(rockAt(s, r).state).toBe('gone');
      expect(s.player.helm).toBe(false);
    }
  });

  it('wer bei der Warnung einen Schritt zur Seite tritt, wird nicht getroffen', () => {
    for (const r of ICICLES) {
      for (const side of [-1, 1] as const) {
        const s = calm(L, { helm: true });
        placePlayer(s, r.cx, FLOOR - 1);
        const p = play(s);
        p.until({}, () => rockAt(s, r).state === 'warn', 10);
        expect(rockAt(s, r).state, `Zapfen ${r.cx}: Warnung`).toBe('warn');
        goToX(s, p, side < 0 ? r.cx * TILE - 6 : (r.cx + 1) * TILE + 6);
        p.until({}, () => rockAt(s, r).state === 'gone', 120);
        p.step({}, 10);
        expect(rockAt(s, r).state, `Zapfen ${r.cx}: zerplatzt`).toBe('gone');
        expect(has(p.events, 'hurt'), `Zapfen ${r.cx}, Seite ${side}`).toBe(false);
      }
    }
  });

  it('wer unter dem Dach durchgeht oder durchrennt, wird nicht getroffen, egal wann er losgeht', () => {
    for (const walk of [true, false]) {
      for (const wait of [0, 0.4, 1, 2]) {
        const s = calm(L, { helm: true });
        placePlayer(s, ROOF.x0 - (walk ? 2 : 7), FLOOR - 1);
        const p = play(s);
        p.step({}, 2 + Math.round(wait * 60));
        for (let i = 0; i < 600 && midCol(s) < ROOF.x1 + 3; i++) p.step({ right: !(walk && i % 20 === 19) });
        p.step({}, 90);
        const name = `${walk ? 'gehend' : 'rennend'}, nach ${wait} s`;
        expect(count(p.events, 'rockWarn'), `${name}: beide gewarnt`).toBe(2);
        expect(count(p.events, 'rockBreak'), `${name}: beide gefallen`).toBe(2);
        expect(has(p.events, 'hurt'), name).toBe(false);
      }
    }
  });
});

describe('Level 2-1: Kamera', () => {
  const levelPx = { w: L.width * TILE, h: L.height * TILE };
  /** Steht Kraxel an (cx, cy) und schaut in Richtung `facing`, liegt die Zelle (tx, ty) ganz im Bild und unter der Info-Leiste (12 px)? */
  function inView(cx: number, cy: number, tx: number, ty: number, w: number, facing: -1 | 1 = 1, minPx = TILE): boolean {
    const s = still();
    placePlayer(s, cx, cy);
    runGame(s, [[{}, 5]]);
    s.player.facing = facing;
    const view = { w, h: VIEW_H };
    const c = createCamera(s.player, view, levelPx);
    c.look = facing * 32;
    for (let i = 0; i < 120; i++) stepCamera(c, s.player, view, levelPx, STEP);
    const x = tx * TILE, y = ty * TILE;
    return x >= c.x && x + TILE <= c.x + w && y >= c.y + 12 && y + minPx <= c.y + VIEW_H;
  }
  /** Ist irgendein Teil der Zelle (tx, ty) im Bild und unter der Info-Leiste? */
  function partlyInView(cx: number, cy: number, tx: number, ty: number, w: number, facing: -1 | 1, prep: (s: GameState) => void = () => {}): boolean {
    const s = still();
    prep(s);
    placePlayer(s, cx, cy);
    runGame(s, [[{}, 5]]);
    s.player.facing = facing;
    const view = { w, h: VIEW_H };
    const c = createCamera(s.player, view, levelPx);
    c.look = facing * 32;
    for (let i = 0; i < 120; i++) stepCamera(c, s.player, view, levelPx, STEP);
    const x = tx * TILE, y = ty * TILE;
    return x + TILE > c.x && x < c.x + w && y + TILE > c.y + 12 && y < c.y + VIEW_H;
  }
  const LANDING_PX = TILE / 2;

  it('zeigt Edelweiß 2 vom Boden am Eiszahn und Edelweiß 1 vom Boden unter dem Nest, hochkant und quer', () => {
    for (const w of [256, 416]) {
      expect(inView(TOWER.x0 - 2, FLOOR - 1, edelweiss(1).cx, edelweiss(1).cy, w), `E2, Bild ${w}`).toBe(true);
      expect(inView(NEST.x0 - 2, FLOOR - 1, edelweiss(0).cx, edelweiss(0).cy, w), `E1, Bild ${w}`).toBe(true);
    }
  });

  it('Edelweiß 3 ist vom Weg unten nirgends zu sehen, auch nicht quer; von der versteckten Kiste aus schon', () => {
    for (let cx = ROOF.x0 - 12; cx <= ROOF.x1 + 12; cx++) {
      if (surface(cx) !== FLOOR) continue; // über dem Eiswasser steht niemand
      for (const facing of [-1, 1] as const) {
        expect(partlyInView(cx, FLOOR - 1, edelweiss(2).cx, edelweiss(2).cy, 512, facing), `vom Boden bei ${cx}`).toBe(false);
      }
    }
    expect(partlyInView(HIDDEN.cx, HIDDEN.cy - 1, edelweiss(2).cx, edelweiss(2).cy, 256, 1, (s) => s.grid.set(HIDDEN.cx, HIDDEN.cy, Cell.CrateUsed)), 'von der aufgedeckten Kiste').toBe(true);
  });

  it('von jeder Absprungstelle ist die Landestelle zu sehen (hochkant)', () => {
    for (const o of OBSTACLES) {
      expect(inView(o.from - 1, o.feet - 1, o.to + 2, o.feet, 256, 1, LANDING_PX), nameOf(o)).toBe(true);
    }
    expect(inView(SHELF.to, SHELF.feet - 1, SHELF.to + 2, FLOOR, 256, 1, LANDING_PX), 'Stufe hinab zum Pferch').toBe(true);
  });

  it('die Pinguine sind zu sehen, bevor sie Kraxel erreichen können (hochkant): vom Rand aus liegt die ganze Mulde im Bild', () => {
    for (const t of TROUGHS) for (let cx = t.from; cx <= t.to; cx++) expect(inView(t.from - 1, t.rim - 1, cx, t.rim, 256), `Mulde ${t.from}, Zelle ${cx}`).toBe(true);
  });
});

describe('Level 2-1: natürlicher Spieler', () => {
  // Er hält rechts und springt voll, sobald ein Hindernis 0,5–3 Kacheln vor ihm liegt; auf Pinguine reagiert er nicht.
  // Rennend kommt er in allen Varianten ins Ziel, gehend mit Auslöse-Entfernung 0,5 und 1. Jeder Tod ist hier einzeln begründet:
  // - Grube 1 (26–27, 2 breit, auf Fels): Wer im Gehen 2,5 oder 3 Kacheln vor der Kante abspringt, springt zu kurz (ein Sprung aus dem Gehen
  //   trägt etwa 4,2 Kacheln). Die Grube ist vom Eisfleck davor aus voll zu sehen; jeder Spieler springt an der Kante und kommt hinüber.
  // - Grube 2 (48–50, 3 breit, hinter 5 Kacheln Eis): Im Gehen 1,5 oder 2 Kacheln vor der Kante abgesprungen, reicht es nicht. Die Grube ist
  //   schon vom Fels vor dem Eis zu sehen; wer an der Kante springt oder Anlauf nimmt, kommt hinüber (Test „jede Grube … aus dem Stand“).
  // An keiner Mulde und keinem Pinguin stirbt er: Pinguine kommen nicht aus ihren Mulden.
  const ERWARTET: Record<string, string> = {
    'rennen 0.5': 'ziel', 'rennen 1': 'ziel', 'rennen 1.5': 'ziel', 'rennen 2': 'ziel', 'rennen 2.5': 'ziel', 'rennen 3': 'ziel',
    'gehen 0.5': 'ziel', 'gehen 1': 'ziel', 'gehen 1.5': 'Grube 48-50', 'gehen 2': 'Grube 48-50', 'gehen 2.5': 'Grube 26-27', 'gehen 3': 'Grube 26-27',
  };
  /** Ordnet einen Tod der Grube zu, in der er passiert ist. */
  const where = (kachel: number) => {
    const pit = PITS.find((p) => kachel >= p.from - 1 && kachel <= p.to + 1);
    return pit ? nameOf(pit) : `unbekannt bei ${kachel.toFixed(1)}`;
  };

  for (const viewW of [256, 416, 512]) {
    it(`ergibt bei jeder Auslöse-Entfernung, gehend und rennend, das begründete Ergebnis (Bild ${viewW})`, () => {
      const got: Record<string, string> = {};
      for (const walk of [false, true]) {
        for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
          const r = natuerlicherSpieler(L, trigger, walk, viewW, 4000);
          got[`${walk ? 'gehen' : 'rennen'} ${trigger}`] = r.ende === 'tod' ? where(r.kachel) : r.ende;
        }
      }
      expect(got).toEqual(ERWARTET);
      expect(Object.values(got).filter((v) => v === 'ziel').length).toBeGreaterThanOrEqual(7);
    });
  }
});

describe('Level 2-1: Weg von P bis Z', () => {
  it('Review #2: wer am Steinmännchen ohne Helm und ohne Item neu startet, kommt ohne Kisten bis ins Ziel', () => {
    const s = calm(L, { special: 'crampons' });
    s.checkpoint = 0;
    respawn(s);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    const p = play(s);
    p.step({}, 2);
    route.longIce(s, p);
    route.troughs(s, p);
    route.finish(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(has(p.events, 'death')).toBe(false);
  }, 30_000);

  for (const opts of [{}, { helm: true }, { special: 'crampons' as const }]) {
    it(`ohne Gegner von P bis Z erreicht das Gipfelkreuz ${JSON.stringify(opts)}`, () => {
      const s = calm(L, opts);
      const p = play(s);
      p.step({}, 2);
      route.start(s, p);
      route.shelf(s, p);
      route.pen(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.longIce(s, p);
      route.troughs(s, p);
      route.finish(s, p);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(count(p.events, 'goal')).toBe(1);
      expect(has(p.events, 'death')).toBe(false);
    }, 30_000);
  }

  for (const viewW of [256, 416, 512]) {
    it(`mit wachen Gegnern und echter Kamera von P bis Z, ohne einen Treffer (Bild ${viewW})`, () => {
      const s = createGame(L);
      const p = play(s, viewW, true);
      p.step({}, 2);
      route.start(s, p);
      route.shelf(s, p);
      route.pen(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.longIce(s, p);
      route.troughs(s, p);
      route.finish(s, p);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect(s.enemies.filter((e) => e.active).length, 'die Pinguine waren wach').toBe(TROUGHS.length);
      expect(count(p.events, 'penguinSlide'), 'und sind gerutscht').toBeGreaterThanOrEqual(TROUGHS.length);
      expect(count(p.events, 'rockWarn'), 'die Eiszapfen haben gewarnt').toBe(2);
    }, 30_000);
  }
});

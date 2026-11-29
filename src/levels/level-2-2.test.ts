// Level 2-2 „Eisfall“: Aufbau, Höhe, Eisfall und Steigeisenwand, Steinlift, Gruben (auch hochkant mit Renntempo aufs Eis), Pinguin-Mulden,
// Eiszapfen-Gassen, die drei Edelweiß, der geheime Kamin zum goldenen Gipfelkreuz, Kamera, der natürliche Spieler und der Weg von P bis Z.
// Alle Wege laufen über echte Eingabe-Skripte mit durchgehendem Eingabe-Takt, nichts wird zum Ziel teleportiert.
import { describe, expect, it } from 'vitest';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
import { platformSupports } from '../core/collide.ts';
import { createGame, respawn, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import { TileGrid } from '../core/grid.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import type { PlatformState } from '../core/platforms.ts';
import { ICE_SKID_MUL, onIce } from '../core/player.ts';
import type { FallingRock } from '../core/rockfall.ts';
import { held, natuerlicherSpieler, placePlayer, runGame } from '../core/test-helpers.ts';
import type { Script } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held, SpecialItem } from '../core/types.ts';
import { LEVELS } from './index.ts';

const L = parseLevel('2-2', LEVELS['2-2']);
const G = TileGrid.fromLevel(L);

// Stellen aus 2-2.txt als (Spalte, Reihe). „Füße“ meint die Reihe, auf deren Oberkante Kraxel steht.
const FLOOR = 22;                                           // Grundboden: Start und Klamm
const ICE_A = { from: 9, to: 13 };                          // Eisfleck am Start, endet auf Fels vor Grube A
const FALL = { x: 36, feet: 16 };                           // Eisfall 1: Wand bei Spalte 36, 6 hoch, oben der Sims
const LEDGE = { from: 36, to: 62, feet: 16 };               // Sims mit Mulde 1 und der ersten Eiszapfen-Gasse
const ROOF = { x0: 47, x1: 59, top: 11, bottom: 12 };      // Felsdach über der ersten Gasse
const STAIR = { from: 63, to: 65, feet: 19 };               // Stufe hinab in die Klamm
const NEST = { x0: 75, x1: 77, top: 16, bottom: 18 };      // Felsnest: Edelweiß 1 zwischen zwei Felsblöcken
const NEST_ROCK = { cx: 76, cy: 18 };                       // unterer Felsblock, der obere liegt in Reihe 16
const PEN = { left: 80, right: 93 };                        // Pferch mit einer Helm- und zwei Steigeisen-Kisten
const WALL = { x: 104, feet: 14 };                          // Steigeisenwand: Spalte 104, 8 hoch, Eis an der Wand
const PLATEAU = { from: 104, to: 110, feet: 14 };           // Absatz oben auf der Steigeisenwand, Wartestelle am Lift
const CHASM = { from: 111, to: 118 };                       // Schlucht mit dem Steinlift (links 2, rechts 3 Kacheln Luft)
const LIFT = 0;                                             // Index des Steinlifts
const HIGH = { from: 119, feet: 9 };                        // Hochfläche, 13 Kacheln über der Klamm
const CHECKPOINT = { cx: 122 };
const CAVE = { x0: 130, x1: 158, ceil: 5 };                 // Gang unter der Eisdecke (Reihen 0–5 fest, 6–8 frei)
const CHIMNEY = { x0: 145, x1: 146, top: 2, bottom: 5 };   // Kamin in der Decke
const CHAMBER = { x0: 145, x1: 150, row: 1 };              // Kammer über dem Kamin, Boden in Reihe 2
const SECRET = { cx: 150, cy: 1 };                          // goldenes Gipfelkreuz G
const TOWER = { x0: 166, x1: 168, top: 3, bottom: 6 };     // schwebender Eiszahn, Edelweiß 2 obenauf
const ICE_PIT = { from: 185, to: 189 };                     // Eis vor der letzten Grube
const PITS = [{ from: 17, to: 18 }, { from: CHASM.from, to: CHASM.to }, { from: 190, to: 191 }];
const JUMP_PITS = [PITS[0]!, PITS[2]!];                     // Gruben ohne Lift
const TROUGHS = [{ from: 41, to: 43, rim: 16 }, { from: 69, to: 71, rim: 22 }, { from: 175, to: 177, rim: 9 }];
const LANE1 = [{ cx: 50, cy: 13 }, { cx: 53, cy: 13 }, { cx: 56, cy: 13 }];
const LANE2 = [{ cx: 134, cy: 6 }, { cx: 138, cy: 6 }, { cx: 154, cy: 6 }];
const ICICLES = [...LANE1, ...LANE2];
const HIDDEN = { cx: 199, cy: 6 };                          // versteckte Kiste, Edelweiß 3 fünf Reihen darüber
const GOAL = { cx: 213 };

type Opts = { helm?: boolean; special?: SpecialItem | null };
type Span = { from: number; to: number };
const feetRow = (s: GameState) => (s.player.body.y + s.player.body.h) / TILE;
const midX = (s: GameState) => s.player.body.x + s.player.body.w / 2;
const midCol = (s: GameState) => midX(s) / TILE;
const cellAt = (cx: number, cy: number) => G.get(cx, cy);
const solid = (cx: number, cy: number) => G.isSolid(cx, cy);
/** Ohne Gegner: für Wege, bei denen es nur um Sprünge, Eis, Kisten und den Lift geht. */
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
const platRight = (pl: PlatformState) => pl.x + pl.spec.width * TILE;
const onPlat = (s: GameState, pl: PlatformState) => s.player.grounded && platformSupports(s.player.body, pl);
/** Das Level mit geändertem Text: `cells` setzt Zellen, `start` versetzt P, `noLift` lässt die Plattform-Kopfzeile weg. */
function variant(o: { cells?: Array<[number, number, string]>; start?: [number, number]; noLift?: boolean }): LevelData {
  const lines = LEVELS['2-2'].split('\n');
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
  if (o.noLift) {
    const spec = L.platforms[LIFT]!;
    const line = `plattform: ${spec.cx} ${spec.cy} ${spec.width} ${spec.axis} ${spec.travel} ${spec.speed} ${spec.art}\n`;
    expect(text.includes(line), 'Kopfzeile des Lifts gefunden').toBe(true);
    text = text.replace(line, '');
  }
  return parseLevel('2-2', text);
}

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
/** Hindernisse, über die gesprungen wird: Gruben ohne Lift und Mulden. `feet` ist die Absprunghöhe. */
const OBSTACLES = [
  ...JUMP_PITS.map((p) => ({ ...p, kind: 'Grube', feet: surface(p.from - 1) })),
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

/** Kraxelt aus dem Stand an der Wand rechts hinauf (Sprung + oben + rechts), bis Kraxel auf Höhe `feet` steht. */
function climbRight(s: GameState, p: Play, feet: number): void {
  p.step({ right: true, jump: true }, 6);
  p.until({ right: true, up: true, jump: true }, () => standsAt(s, feet), 150);
  p.step({}, 10);
}

/** Öffnet die Kiste über Spalte `cx` mit einem Kopfstoß und holt das Item, das herauskommt (hingehen, nicht hinsetzen). */
function takeCrate(s: GameState, p: Play, crate: { cx: number; cy: number }): void {
  goTo(s, p, crate.cx);
  p.step({ jump: true }, 10);
  p.step({}, 40);
  const item = s.pickups.find((it) => it.kind === 'item' && !it.taken)!;
  expect(item, `Item aus ${crate.cx}`).toBeDefined();
  for (let i = 0; i < 400 && !item.taken; i++) {
    const dx = item.body.x + item.body.w / 2 - midX(s);
    p.step(dx > 2 ? { right: true } : dx < -2 ? { left: true } : {});
  }
  expect(item.taken, `Item aus ${crate.cx} genommen`).toBe(true);
}

/** Wartet an der Absatzkante, bis der Lift unten steht, springt hinauf, fährt mit und geht oben über seinen rechten Rand auf die Hochfläche. */
function rideLift(s: GameState, p: Play): void {
  const pl = s.platforms[LIFT]!;
  toEdge(s, p, PLATEAU.to);
  p.until({}, () => pl.y >= PLATEAU.feet * TILE - 1, 900); // unten angekommen
  jumpTo(s, p, () => pl.x + (pl.spec.width * TILE) / 2);
  expect(onPlat(s, pl), 'auf dem Lift').toBe(true);
  goToX(s, p, pl.x + TILE); // links auf dem Lift: Platz für den Anlauf
  p.until({}, () => pl.y <= HIGH.feet * TILE, 600);
  p.until({ right: true }, () => s.player.body.x + s.player.body.w >= platRight(pl) - 1, 60); // über den Lift laufen, an seiner Kante abspringen
  jumpTo(s, p, () => (HIGH.from + 1.5) * TILE);
  expect(standsAt(s, HIGH.feet) && midCol(s) > HIGH.from, 'auf der Hochfläche').toBe(true);
}

// Abschnitte des Hauptwegs. Jeder beginnt dort, wo der vorige endet; zusammen ergeben sie den Weg von P bis Z.
const route = {
  /** Startwiese → Eisfleck → Grube A → an den Fuß des Eisfalls und hinauf auf den Sims. */
  start(s: GameState, p: Play) {
    walkRight(s, p, PITS[0]!.from - 3);
    hopOver(s, p, PITS[0]!);
    expect(standsAt(s, FLOOR) && midCol(s) > PITS[0]!.to + 1, 'hinter Grube A').toBe(true);
    goTo(s, p, FALL.x - 1);
    p.step({}, 10);
    climbRight(s, p, FALL.feet);
    expect(standsAt(s, LEDGE.feet), 'auf dem Sims').toBe(true);
  },
  /** Über Mulde 1, im Gehen durch die Eiszapfen-Gasse unter dem Felsdach, die Stufe hinab in die Klamm, über Mulde 2. */
  ledge(s: GameState, p: Play) {
    hopOver(s, p, TROUGHS[0]!, 30);
    expect(standsAt(s, LEDGE.feet) && midCol(s) > TROUGHS[0]!.to + 1, 'hinter Mulde 1').toBe(true);
    walkRight(s, p, LEDGE.to + 2);
    p.until({}, () => s.player.grounded, 60);
    walkRight(s, p, STAIR.to + 2);
    p.until({}, () => s.player.grounded, 60);
    expect(standsAt(s, FLOOR), 'unten in der Klamm').toBe(true);
    hopOver(s, p, TROUGHS[1]!, 30);
    expect(standsAt(s, FLOOR) && midCol(s) > TROUGHS[1]!.to + 1, 'hinter Mulde 2').toBe(true);
  },
  /** Unter dem Felsnest durch in den Pferch; Helm und Steigeisen holen, wenn sie fehlen. */
  pen(s: GameState, p: Play) {
    walkRight(s, p, PEN.left + 1.5);
    if (!s.player.helm) takeCrate(s, p, crates('helm')[0]!);
    if (s.player.special !== 'crampons') takeCrate(s, p, crates('crampons')[0]!);
    expect([s.player.helm, s.player.special], 'Helm und Steigeisen').toEqual([true, 'crampons']);
  },
  /** Über den rechten Höcker an den Fuß der Steigeisenwand, hinauf auf den Absatz, mit dem Lift auf die Hochfläche zum Steinmännchen. */
  wall(s: GameState, p: Play) {
    walkRight(s, p, PEN.right + 2);
    goTo(s, p, WALL.x - 1);
    p.step({}, 10);
    climbRight(s, p, WALL.feet);
    expect(standsAt(s, PLATEAU.feet), 'auf dem Absatz').toBe(true);
    rideLift(s, p);
    walkRight(s, p, CHECKPOINT.cx + 0.5);
  },
  /** Durch den Gang unter den Eiszapfen hindurch (ohne stehen zu bleiben), unter dem Eiszahn durch, über Mulde 3. */
  cave(s: GameState, p: Play) {
    walkRight(s, p, CAVE.x1 + 2);
    walkRight(s, p, TROUGHS[2]!.from - 3);
    hopOver(s, p, TROUGHS[2]!, 30);
    expect(standsAt(s, HIGH.feet) && midCol(s) > TROUGHS[2]!.to + 1, 'hinter Mulde 3').toBe(true);
  },
  /** Mit Anlauf übers Eis und die letzte Grube, dann zum Gipfelkreuz. */
  finish(s: GameState, p: Play) {
    runAndJump(s, p, PITS[2]!);
    expect(standsAt(s, HIGH.feet) && midCol(s) > PITS[2]!.to + 1, 'hinter der letzten Grube').toBe(true);
    walkRight(s, p, L.width, 900);
  },
};

describe('Level 2-2: Aufbau', () => {
  it('ist gültig, heißt Eisfall, spielt in Welt 2 und hat die Maße; die Höhe ist mindestens 18', () => {
    expect(validateLevel(L, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    expect(L.name).toBe('Eisfall');
    expect(L.world).toBe(2);
    expect(L.width).toBeGreaterThanOrEqual(200); expect(L.width).toBeLessThanOrEqual(240);
    expect(L.height).toBeGreaterThanOrEqual(18); expect(L.height).toBeLessThanOrEqual(24);
  });

  it('genau ein Steinmännchen bei 40–65 % der Breite, oben hinter dem Lift; das Gipfelkreuz am Ende; genau ein goldenes Kreuz in der Kammer', () => {
    const cps = spawns('checkpoint');
    expect(cps.length).toBe(1);
    expect(cps[0]!).toMatchObject({ cx: CHECKPOINT.cx, cy: HIGH.feet - 1 });
    expect(cps[0]!.cx / L.width).toBeGreaterThanOrEqual(0.4); expect(cps[0]!.cx / L.width).toBeLessThanOrEqual(0.65);
    expect(cps[0]!.cx).toBeGreaterThan(CHASM.to);
    const goals = spawns('goal');
    expect(goals.length).toBe(1);
    expect(goals[0]!).toMatchObject({ cx: GOAL.cx, cy: HIGH.feet - 1 });
    expect(goals[0]!.cx).toBeGreaterThan(L.width - 10);
    expect(spawns('secretGoal').map((g) => ({ cx: g.cx, cy: g.cy }))).toEqual([SECRET]);
    expect(L.start).toEqual({ cx: 3, cy: FLOOR - 1 });
  });

  it('mindestens 3 Pinguine, mindestens 5 Eiszapfen, kein dünnes Eis, keine anderen Gegner', () => {
    expect(spawns('penguin').length).toBeGreaterThanOrEqual(3);
    expect(spawns('fallingRock').length).toBeGreaterThanOrEqual(5);
    expect([...L.cells].filter((c) => c === Cell.ThinIce)).toEqual([]);
    expect([...spawns('beetle'), ...spawns('snail'), ...spawns('boss')]).toEqual([]);
  });

  it('genau ein Steinlift: senkrecht, aus Stein, in der Schlucht zwischen Absatz und Hochfläche', () => {
    expect(L.platforms.length).toBe(1);
    const lift = L.platforms[LIFT]!;
    expect(lift).toMatchObject({ axis: 'v', art: 'stein', cy: PLATEAU.feet, travel: HIGH.feet - PLATEAU.feet });
    expect(lift.cx).toBeGreaterThan(CHASM.from); expect(lift.cx + lift.width - 1).toBeLessThan(CHASM.to);
    expect(lift.cx - CHASM.from).toBe(2);
    expect(CHASM.to - (lift.cx + lift.width - 1)).toBe(3);
  });

  it('eine Helm- und zwei Steigeisen-Kisten im Pferch, die Helm-Kiste zuerst, alle vor der Steigeisenwand; eine versteckte Kiste; mindestens 30 Kristalle', () => {
    const helm = crates('helm'), crampons = crates('crampons');
    expect(helm.length).toBe(1);
    expect(crampons.length).toBe(2);
    for (const t of crampons) expect(helm[0]!.cx).toBeLessThan(t.cx);
    // Zwischen P und der T-Kiste liegt die H-Kiste; das Steinmännchen liegt hinter der Steigeisenwand, eine zweite H-Kiste braucht es nicht.
    expect(L.start.cx).toBeLessThan(helm[0]!.cx);
    expect(spawns('checkpoint').every((c) => c.cx > WALL.x)).toBe(true);
    for (const c of [...helm, ...crampons]) {
      expect(c.cx).toBeGreaterThan(PEN.left); expect(c.cx).toBeLessThan(PEN.right);
      expect(c.cy).toBe(FLOOR - 4);
    }
    for (const hx of [PEN.left, PEN.right]) expect(solid(hx, FLOOR - 1) && !solid(hx, FLOOR - 2), `Höcker ${hx}`).toBe(true);
    expect(PEN.right).toBeLessThan(WALL.x);
    expect(crates('sling')).toEqual([]);
    expect(crates('enzian')).toEqual([]);
    expect([...L.cells].filter((c) => c === Cell.HiddenCrate).length).toBe(1);
    expect(cellAt(HIDDEN.cx, HIDDEN.cy)).toBe(Cell.HiddenCrate);
    expect(spawns('crystal').length).toBeGreaterThanOrEqual(30);
  });
});

describe('Level 2-2: Höhe', () => {
  it('Klamm, Absatz und Hochfläche: ein Aufstieg über 13 Kacheln aus Steigeisenwand (8) und Lift (5)', () => {
    expect(surface(WALL.x - 1)).toBe(FLOOR);
    expect(surface(WALL.x)).toBe(PLATEAU.feet);
    expect(FLOOR - WALL.feet).toBe(8);
    for (let cx = PLATEAU.from; cx <= PLATEAU.to; cx++) expect(surface(cx), `Absatz ${cx}`).toBe(PLATEAU.feet);
    for (let cx = CHASM.from; cx <= CHASM.to; cx++) expect(surface(cx), `Schlucht ${cx}`).toBe(L.height);
    expect(surface(HIGH.from)).toBe(HIGH.feet);
    expect(PLATEAU.feet - HIGH.feet).toBe(5);
    expect(FLOOR - HIGH.feet).toBeGreaterThan(12);
  });

  it('die Hochfläche liegt mehr als einen Bildschirm über der Klamm: vom Fuß der Wand ist sie nicht zu sehen, auch nicht quer', () => {
    const levelPx = { w: L.width * TILE, h: L.height * TILE };
    for (const w of [256, 512]) {
      const s = still();
      placePlayer(s, WALL.x - 1, FLOOR - 1);
      runGame(s, [[{}, 5]]);
      const view = { w, h: VIEW_H };
      const c = createCamera(s.player, view, levelPx);
      for (let i = 0; i < 120; i++) stepCamera(c, s.player, view, levelPx, STEP);
      expect(c.y, `Bild ${w}`).toBeGreaterThan((HIGH.feet + 1) * TILE);
    }
  });
});

describe('Level 2-2: Eisfall', () => {
  it('die Wand ist 6 hoch, Eis an der Wand, Fels obenauf; davor ebener Fels ohne Stufe', () => {
    expect(surface(FALL.x - 1)).toBe(FLOOR);
    expect(surface(FALL.x)).toBe(FALL.feet);
    expect(FLOOR - FALL.feet).toBe(6);
    for (let cy = FALL.feet + 1; cy < FLOOR; cy++) expect(cellAt(FALL.x, cy), `Eis ${cy}`).toBe(Cell.Ice);
    expect(cellAt(FALL.x, FALL.feet)).toBe(Cell.Ground);
    for (let cx = PITS[0]!.to + 1; cx < FALL.x; cx++) {
      expect(surface(cx), `Boden ${cx}`).toBe(FLOOR);
      for (let cy = FALL.feet - 4; cy < FLOOR; cy++) expect(solid(cx, cy) && cellAt(cx, cy) !== Cell.Crate, `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('aus dem Stand kraxelt Kraxel hinauf, aus einer oder zwei Kacheln Abstand, egal wann oben gedrückt wird', () => {
    for (const cx of [FALL.x - 1, FALL.x - 2]) {
      for (const upAfter of [0, 6, 12, 20]) {
        const s = still();
        placePlayer(s, cx, FLOOR - 1);
        const jumpPart: Script = upAfter > 0 ? [[{ right: true, jump: true }, upAfter]] : [];
        const sm = new InputSampler();
        let up = false;
        for (const [input, n] of [[{}, 2], ...jumpPart, [{ right: true, up: true, jump: true }, 80 - upAfter]] as Script) {
          for (let i = 0; i < n && !up; i++) {
            stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
            up = standsAt(s, LEDGE.feet);
          }
        }
        expect(up && midCol(s) < TROUGHS[0]!.from, `Start ${cx}, oben nach ${upAfter}`).toBe(true);
      }
    }
  });

  it('ohne Kraxeln kommt niemand hinauf: Sprünge aus dem Stand und mit Anlauf, mit und ohne Steigeisen', () => {
    let tries = 0;
    for (const back of [1, 2, 4, 8, 12]) {
      for (const run of [0, 20, 40, 70]) {
        for (const opts of [{}, { special: 'crampons' as const }]) {
          const s = still(L, opts);
          placePlayer(s, FALL.x - back, FLOOR - 1);
          const sm = new InputSampler();
          let highest = FLOOR;
          for (const [input, n] of [[{}, 2], [{ right: true }, run], [{ right: true, jump: true }, 40], [{ right: true }, 60], [{}, 30]] as Script) {
            for (let i = 0; i < n; i++) {
              stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
              highest = Math.min(highest, feetRow(s));
            }
          }
          tries++;
          const name = `${back} zurück, Anlauf ${run}, ${JSON.stringify(opts)}`;
          expect(highest, `${name}: höchste Füße`).toBeGreaterThan(FALL.feet + 0.5);
          expect(standsAt(s, FLOOR) && midCol(s) < FALL.x, `${name}: wieder unten vor der Wand`).toBe(true);
        }
      }
    }
    expect(tries).toBe(40);
  });
});

describe('Level 2-2: Steigeisenwand', () => {
  const onTop = (s: GameState) => feetRow(s) <= WALL.feet + 1e-6;
  /** Kraxel steht vor der Wand, bleibt `wait` Schritte stehen, dann Sprung + oben + rechts. `top`: stand er je oben? */
  function standingClimb(opts: Opts, wait: number, upAfter = 0, back = 1) {
    const s = still(L, opts);
    placePlayer(s, WALL.x - back, FLOOR - 1);
    const jumpPart: Script = upAfter > 0 ? [[{ right: true, jump: true }, upAfter]] : [];
    const sm = new InputSampler();
    let top = false;
    for (const [input, n] of [[{}, 2 + wait], ...jumpPart, [{ right: true, up: true, jump: true }, 200 - upAfter], [{}, 20]] as Script) {
      for (let i = 0; i < n; i++) {
        stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
        top ||= onTop(s);
      }
    }
    return { s, top };
  }

  it('die Wand ist 8 hoch, Eis an der Wand, Fels obenauf; davor mindestens 10 Spalten ebener Boden ohne etwas, auf das man steigen könnte', () => {
    expect(FLOOR - WALL.feet).toBe(8);
    for (const cx of [WALL.x, WALL.x + 1]) {
      expect(cellAt(cx, WALL.feet), `Fels obenauf ${cx}`).toBe(Cell.Ground);
      for (let cy = WALL.feet + 1; cy < FLOOR; cy++) expect(cellAt(cx, cy), `Eis ${cx},${cy}`).toBe(Cell.Ice);
    }
    for (let cx = PEN.right + 1; cx < WALL.x; cx++) {
      expect(surface(cx), `Boden ${cx}`).toBe(FLOOR);
      for (let cy = 0; cy < FLOOR; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
    expect(WALL.x - PEN.right - 1).toBeGreaterThanOrEqual(10);
    // Weit und breit keine Gegenwand für Wandsprünge: links der Wand bis zum Pferch ist alles frei (oben geprüft).
  });

  it('ohne Steigeisen nie zu schaffen: stehen, dann Sprung + oben + rechts, zu vielen Zeitpunkten, aus einer und zwei Kacheln Abstand', () => {
    for (const back of [1, 2]) {
      for (let wait = 0; wait < 80; wait += 4) {
        for (const upAfter of [0, 8, 16]) {
          const { top } = standingClimb({ helm: true }, wait, upAfter, back);
          expect(top, `${back} zurück, warten ${wait}, oben nach ${upAfter}`).toBe(false);
        }
      }
    }
  });

  it('ohne Steigeisen nie zu schaffen: mit Anlauf aus vielen Entfernungen und mit vielen Absprungzeitpunkten', () => {
    let tries = 0;
    for (const back of [2, 4, 6, 8, 10]) {
      for (let j = 1; j < 120; j += 3) {
        const s = still(L, { helm: true });
        placePlayer(s, WALL.x - back, FLOOR - 1);
        const sm = new InputSampler();
        let top = false;
        for (const [input, n] of [[{}, 2], [{ right: true }, j], [{ right: true, up: true, jump: true }, 250]] as Script) {
          for (let i = 0; i < n; i++) {
            stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
            top ||= onTop(s);
          }
        }
        tries++;
        expect(top, `${back} zurück, Absprung nach ${j}`).toBe(false);
      }
    }
    expect(tries).toBeGreaterThanOrEqual(200);
  }, 30_000);

  it('ohne Steigeisen nie zu schaffen: auch nicht mit Wandsprüngen (an die Wand, abstoßen, zurück und kraxeln)', () => {
    let wallJumps = 0;
    for (const slide of [0, 6, 12, 20]) {
      for (const away of [4, 8, 14, 20]) {
        const s = still(L, { helm: true });
        placePlayer(s, WALL.x - 2, FLOOR - 1);
        const sm = new InputSampler();
        let top = false;
        const script: Script = [[{}, 2], [{ right: true, jump: true }, 20], [{ right: true }, slide], [{ right: true, jump: true }, 1],
          [{ left: true, jump: true }, away], [{ right: true, up: true, jump: true }, 120], [{}, 20]];
        for (const [input, n] of script) {
          for (let i = 0; i < n; i++) {
            const ev = stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
            wallJumps += count(ev, 'wallJump');
            top ||= onTop(s);
          }
        }
        expect(top, `rutschen ${slide}, weg ${away}`).toBe(false);
      }
    }
    expect(wallJumps, 'die Läufe stoßen sich wirklich ab').toBeGreaterThan(0);
  });

  it('mit Steigeisen aus dem Stand immer zu schaffen, egal wann oben gedrückt wird', () => {
    for (let wait = 0; wait < 80; wait += 8) {
      for (const upAfter of [0, 6, 12]) {
        const { top } = standingClimb({ special: 'crampons' }, wait, upAfter);
        expect(top, `warten ${wait}, oben nach ${upAfter}`).toBe(true);
      }
    }
  });

  it('Sackgasse ausgeschlossen: ohne Helm gibt die H-Kiste den Helm, die T-Kiste dann die Steigeisen, und die Wand geht', () => {
    const s = calm();
    placePlayer(s, PEN.left + 1, FLOOR - 1);
    const p = play(s);
    p.step({}, 2);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    takeCrate(s, p, crates('helm')[0]!);
    expect([s.player.helm, s.player.special]).toEqual([true, null]);
    takeCrate(s, p, crates('crampons')[0]!);
    expect([s.player.helm, s.player.special]).toEqual([true, 'crampons']);
    route.wall(s, p);
    expect(s.checkpoint).toBe(0);
    expect(has(p.events, 'death')).toBe(false);
  });

  it('Sackgasse ausgeschlossen, egal in welcher Reihenfolge die drei Kisten geöffnet werden: am Ende hat Kraxel Helm und Steigeisen', () => {
    const all = [crates('helm')[0]!, ...crates('crampons')];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const order of orders) {
      const s = calm();
      placePlayer(s, PEN.left + 1, FLOOR - 1);
      const p = play(s);
      p.step({}, 2);
      for (const i of order) takeCrate(s, p, all[i]!);
      expect([s.player.helm, s.player.special], `Reihenfolge ${order.map((i) => all[i]!.cx).join(', ')}`).toEqual([true, 'crampons']);
    }
  });

  it('wer nach den Steigeisen getroffen wird, holt aus der zweiten T-Kiste neue', () => {
    const s = calm();
    placePlayer(s, PEN.left + 1, FLOOR - 1);
    const p = play(s);
    p.step({}, 2);
    takeCrate(s, p, crates('helm')[0]!);
    takeCrate(s, p, crates('crampons')[0]!);
    s.player.special = null; // ein Treffer nimmt das Spezial-Item, der Helm bleibt
    takeCrate(s, p, crates('crampons')[1]!);
    expect([s.player.helm, s.player.special]).toEqual([true, 'crampons']);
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
    for (const [item, opts, c] of [['helm', {}, crates('helm')[0]!], ['crampons', { helm: true }, crates('crampons')[0]!], ['crampons', { helm: true }, crates('crampons')[1]!]] as const) {
      const s = calm(L, opts);
      placePlayer(s, c.cx, FLOOR - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 10], [{}, 20]]);
      placePlayer(s, PEN.left - 3, FLOOR - 1);
      runGame(s, [[{}, 10 * 60]]);
      const it = s.pickups.find((k) => k.kind === 'item')!;
      expect([it.item, it.taken, inPen(it)]).toEqual([item, false, true]);
    }
  });
});

describe('Level 2-2: Steinlift', () => {
  it('der Lift fährt in höchstens 6 s hinauf und hinab; über ihm und eine Spalte daneben ist der ganze Weg frei', () => {
    const lift = L.platforms[LIFT]!;
    expect((2 * Math.abs(lift.travel)) / lift.speed).toBeLessThanOrEqual(6);
    for (let cx = lift.cx - 1; cx <= lift.cx + lift.width; cx++) {
      for (let cy = lift.cy + lift.travel - 2; cy <= lift.cy; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('aufsteigen, hinauffahren, oben auf die Hochfläche, egal wann Kraxel ankommt', () => {
    const lift = L.platforms[LIFT]!;
    const period = (2 * Math.abs(lift.travel)) / lift.speed;
    for (let wait = 0; wait < period; wait += 0.6) {
      const s = still();
      placePlayer(s, PLATEAU.from + 2, PLATEAU.feet - 1);
      const p = play(s);
      p.step({}, 2 + Math.round(wait * 60));
      rideLift(s, p);
      expect(has(p.events, 'death'), `nach ${wait} s`).toBe(false);
    }
  });

  it('ohne den Lift kommt niemand vom Absatz auf die Hochfläche, auch nicht mit Anlauf, Kraxeln oder Steigeisen', () => {
    const without = variant({ noLift: true });
    let tries = 0, overChasm = 0;
    for (const start of [PLATEAU.from, PLATEAU.from + 2, PLATEAU.to - 2, PLATEAU.to]) {
      for (const run of [0, 8, 16, 30]) {
        for (const hold of [8, 20, 40]) {
          for (const opts of [{}, { special: 'crampons' as const }]) {
            const s = still(without, opts);
            placePlayer(s, start, PLATEAU.feet - 1);
            const sm = new InputSampler();
            const script: Script = [[{}, 2], [{ right: true }, run], [{ right: true, jump: true }, hold], [{ right: true, up: true, jump: hold >= 40 }, 150], [{}, 20]];
            let up = false;
            for (const [input, n] of script) {
              for (let k = 0; k < n; k++) {
                stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                if (s.player.body.x + s.player.body.w >= (CHASM.from + 2) * TILE) overChasm++;
                up ||= standsAt(s, HIGH.feet);
              }
            }
            tries++;
            expect(up, `Start ${start}, Anlauf ${run}, halten ${hold}, ${JSON.stringify(opts)}`).toBe(false);
          }
        }
      }
    }
    expect(tries).toBe(96);
    expect(overChasm, 'manche Läufe kommen weit über die Schlucht').toBeGreaterThan(0);
  }, 30_000);

  it('wer über den Rand des Lifts hinaussteht, fährt zwei ganze Runden mit und wird nirgends eingeklemmt', () => {
    const spec = L.platforms[LIFT]!;
    const period = (2 * Math.abs(spec.travel)) / spec.speed;
    for (const side of [-1, 1] as const) {
      const s = still();
      const pl = s.platforms[LIFT]!, b = s.player.body;
      b.x = side < 0 ? pl.x - b.w + 2 : platRight(pl) - 2;
      b.y = pl.y - b.h;
      s.playerPrevBottom = b.y + b.h;
      const p = play(s);
      p.step({}, 2);
      for (let n = 0; n < Math.round(2 * period * 60); n++) {
        p.step({});
        const ok = s.player.grounded && s.phase === 'playing';
        expect(ok, `${side < 0 ? 'links' : 'rechts'} überstehend, Schritt ${n}`).toBe(true);
        if (!ok) break;
      }
    }
  });
});

describe('Level 2-2: Gruben', () => {
  it('drei Gruben: zwei 2 breit, dazu die 8 breite Schlucht mit dem Lift; die Ränder liegen gleich hoch', () => {
    expect(pits()).toEqual(PITS);
    for (const pit of JUMP_PITS) {
      expect(pit.to - pit.from + 1, nameOf(pit)).toBe(2);
      expect(surface(pit.from - 1), `${nameOf(pit)}: Ränder`).toBe(surface(pit.to + 1));
    }
  });

  it('Eis-Regel: vor keiner Grube liegen mehr als 6 Eiskacheln; vor Grube A endet der Eisfleck auf Fels', () => {
    for (const pit of PITS) expect(iceBefore(pit.from), nameOf(pit)).toBeLessThanOrEqual(6);
    for (let cx = ICE_A.from; cx <= ICE_A.to; cx++) expect(cellAt(cx, FLOOR), `Eis ${cx}`).toBe(Cell.Ice);
    expect(iceBefore(PITS[0]!.from)).toBe(0);
    expect(iceBefore(PITS[2]!.from)).toBe(ICE_PIT.to - ICE_PIT.from + 1);
    expect(ICE_PIT.to + 1).toBe(PITS[2]!.from);
  });

  it('jede Grube ist mit Renntempo überspringbar', () => {
    for (const pit of JUMP_PITS) {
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

  it('kein Gegner steht direkt an einer Landestelle, auch nicht am Lift und unter der Stufe', () => {
    for (const o of [...OBSTACLES, { from: CHASM.from, to: CHASM.to, kind: 'Schlucht' }, { from: STAIR.from, to: STAIR.to, kind: 'Stufe' }]) {
      const close = L.spawns.filter((e) => (e.kind === 'penguin' || e.kind === 'beetle' || e.kind === 'snail') && e.cx > o.to && e.cx <= o.to + 3);
      expect(close, nameOf(o)).toEqual([]);
    }
  });

  it('Review #3: Pinguine nehmen niemandem die Landung, mit echter Kamera und wartendem Spieler (alle Gruben und Mulden, hochkant und quer)', () => {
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

describe('Level 2-2: Eis vor der letzten Grube, hochkant mit Renntempo (Review #1)', () => {
  const levelPx = { w: L.width * TILE, h: L.height * TILE };
  const view = { w: 256, h: VIEW_H };
  const pit = PITS[2]!;
  const FROM = TROUGHS[2]!.to + 1; // Anlauf ab dem rechten Rand von Mulde 3, auf Fels

  it('nur vor der letzten Grube liegt Eis; der Anlauf davor ist 7 Kacheln Fels', () => {
    expect(PITS.filter((p) => iceBefore(p.from) > 0)).toEqual([pit]);
    for (let cx = FROM; cx < ICE_PIT.from; cx++) expect(cellAt(cx, HIGH.feet), `Fels ${cx}`).toBe(Cell.Ground);
    expect(ICE_PIT.from - FROM).toBe(7);
  });

  /** Rennt ab FROM nach rechts (echte Kamera, 256 px). Ab dem Bild, in dem die Grube am rechten Rand auftaucht, gilt `react`. */
  function iceRun(react: 'jump' | 'brake', reaction = 0.2) {
    const s = still();
    placePlayer(s, FROM, HIGH.feet - 1);
    const cam = createCamera(s.player, view, levelPx);
    const sampler = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, seenAt = 0, iceVx = -1, jumping = 0;
    for (let f = 0; f < 900 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && pit.from * TILE < cam.x + view.w) { seen = f; seenAt = (pit.from * TILE - (b.x + b.w)) / TILE; }
      if (iceVx < 0 && s.player.grounded && midX(s) >= ICE_PIT.from * TILE) iceVx = b.vx;
      let input: Partial<Held> = { right: true };
      const braking = react === 'brake' && seen >= 0 && f >= seen + Math.round(reaction * 60);
      if (braking) input = b.vx > 0 ? { left: true } : {};
      else {
        const edge = s.player.grounded && b.x + b.w >= pit.from * TILE - 2 && b.x < pit.from * TILE;
        if (edge && jumping <= 0) jumping = 40;
        if (jumping > 0) { input = { right: true, jump: true }; jumping--; }
      }
      events.push(...stepGame(s, sampler.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (react === 'jump' && s.player.grounded && midX(s) > (pit.to + 2) * TILE) break;
      if (braking && s.player.grounded && Math.abs(b.vx) < 1 && f > seen + 60) break;
    }
    return { s, events, seenAt, iceVx };
  }

  it('wer mit Renntempo aufs Eis kommt, kommt mit einem Sprung an der Kante heil hinüber', () => {
    const { s, events, iceVx } = iceRun('jump');
    expect(iceVx, 'Renntempo beim Betreten des Eises').toBeGreaterThan(DEFAULT_TUNING.walkSpeed + 1);
    expect(has(events, 'death')).toBe(false);
    expect(s.player.grounded && midX(s) > (pit.to + 1) * TILE, 'drüben').toBe(true);
  });

  it('wer beim Auftauchen der Grube sofort oder nach bis zu 0,35 s Schrecksekunde gegenlenkt, kommt vor ihr zum Stehen', () => {
    for (const reaction of [0, 0.2, 0.35]) {
      const { s, events } = iceRun('brake', reaction);
      const name = `Schreck ${reaction} s`;
      expect(has(events, 'death'), name).toBe(false);
      expect(s.player.grounded, name).toBe(true);
      expect(midX(s), `${name}: vor der Grube`).toBeLessThan(pit.from * TILE + 4); // Gnade der Eiskante
    }
  });

  it('die Grube taucht hochkant schon auf, bevor Kraxel aufs Eis kommt', () => {
    const { seenAt } = iceRun('jump');
    expect(seenAt, 'Abstand zur Grube beim Auftauchen').toBeGreaterThan(iceBefore(pit.from));
  });
});

describe('Level 2-2: Pinguin-Mulden', () => {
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
      for (const wx of [t.from - 1, t.to + 1]) expect(solid(wx, t.rim) && !solid(wx, t.rim - 1), `Mulde ${t.from}: Rand ${wx}`).toBe(true);
    }
  });

  it('wer am Rand wartet, sieht den Pinguin rutschen und wird nicht getroffen; der Pinguin bleibt 20 s in seiner Mulde', () => {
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
      }
    }
  }, 30_000);

  it('wer unten in einer Mulde steht, wird vom Pinguin getroffen', () => {
    for (const t of TROUGHS) {
      const s = createGame(L, undefined, { helm: true });
      s.rocks = [];
      placePlayer(s, t.from, t.rim);
      const p = play(s, 256, true);
      p.step({}, 120);
      expect(has(p.events, 'hurt'), `Mulde ${t.from}`).toBe(true);
    }
  });
});

describe('Level 2-2: Eiszapfen-Gassen (Review #4)', () => {
  /** Reihe des Bodens unter einem Zapfen. */
  const floorUnder = (r: { cx: number; cy: number }) => { let cy = r.cy; while (cy < L.height && !solid(r.cx, cy)) cy++; return cy; };
  /** Stellen, an denen man warten muss oder wartet: Liftkante, Kamin, Mulden-Ränder, Fuß beider Wände, versteckte Kiste. */
  const WAITS = [PLATEAU.to, CHIMNEY.x0, CHIMNEY.x1, WALL.x - 1, FALL.x - 1, HIDDEN.cx, ...TROUGHS.flatMap((t) => [t.from - 1, t.to + 1])];

  it('sechs Zapfen in zwei Gassen: drei unter dem Felsdach auf dem Sims, drei unter der Eisdecke im Gang; jeder hängt direkt unter fester Decke über freiem Fels', () => {
    expect(spawns('fallingRock').map((r) => ({ cx: r.cx, cy: r.cy })).sort((a, b) => a.cx - b.cx)).toEqual(ICICLES);
    for (const r of LANE1) {
      expect(r.cy).toBe(ROOF.bottom + 1);
      expect(r.cx).toBeGreaterThan(ROOF.x0); expect(r.cx).toBeLessThan(ROOF.x1);
      expect(floorUnder(r)).toBe(LEDGE.feet);
    }
    for (const r of LANE2) {
      expect(r.cy).toBe(CAVE.ceil + 1);
      expect(r.cx).toBeGreaterThan(CAVE.x0); expect(r.cx).toBeLessThan(CAVE.x1);
      expect(floorUnder(r)).toBe(HIGH.feet);
    }
    for (const r of ICICLES) {
      expect(solid(r.cx, r.cy - 1), `Decke über ${r.cx}`).toBe(true);
      expect(cellAt(r.cx, floorUnder(r)), `fester Fels unter ${r.cx}`).toBe(Cell.Ground);
    }
  });

  it('kein Zapfen hängt über einer Stelle, an der man wartet, und keiner neben einer Landestelle oder einem Absprung', () => {
    for (const r of ICICLES) {
      for (const w of WAITS) expect(Math.abs(r.cx - w), `Zapfen ${r.cx} bei Wartestelle ${w}`).toBeGreaterThan(3);
      for (const o of OBSTACLES) expect(r.cx - o.to > 6 || o.from - r.cx > 6, `${r.cx} neben ${nameOf(o)}`).toBe(true);
    }
  });

  it('wer unter einem Zapfen stehen bleibt, wird nach der Warnung getroffen; der Zapfen zerplatzt', () => {
    for (const r of ICICLES) {
      const s = calm(L, { helm: true });
      placePlayer(s, r.cx, floorUnder(r) - 1);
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
        placePlayer(s, r.cx, floorUnder(r) - 1);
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

  it('wer durch eine Gasse geht oder rennt, wird nicht getroffen, egal wann er losgeht', () => {
    const lanes = [{ name: 'Sims', from: TROUGHS[0]!.to + 2, to: LEDGE.to, feet: LEDGE.feet, n: LANE1.length },
      { name: 'Gang', from: CHECKPOINT.cx, to: CAVE.x1 + 2, feet: HIGH.feet, n: LANE2.length }];
    for (const lane of lanes) {
      for (const walk of [true, false]) {
        for (const wait of [0, 0.4, 1, 2]) {
          const s = calm(L, { helm: true });
          placePlayer(s, lane.from, lane.feet - 1);
          const p = play(s);
          p.step({}, 2 + Math.round(wait * 60));
          for (let i = 0; i < 600 && midCol(s) < lane.to; i++) p.step({ right: !(walk && i % 20 === 19) });
          p.step({}, 90);
          const name = `${lane.name}, ${walk ? 'gehend' : 'rennend'}, nach ${wait} s`;
          expect(count(p.events, 'rockWarn'), `${name}: alle gewarnt`).toBe(lane.n);
          expect(count(p.events, 'rockBreak'), `${name}: alle gefallen`).toBe(lane.n);
          expect(has(p.events, 'hurt'), name).toBe(false);
        }
      }
    }
  });

  it('wer unter dem Kamin wartet und hinaufspringt, löst keinen Zapfen aus', () => {
    const s = calm(L, { helm: true });
    placePlayer(s, CHIMNEY.x0, HIGH.feet - 1);
    const p = play(s);
    p.step({}, 3 * 60);
    p.step({ jump: true }, 30);
    p.step({}, 60);
    expect(has(p.events, 'rockWarn')).toBe(false);
    expect(has(p.events, 'hurt')).toBe(false);
  });
});

describe('Level 2-2: Edelweiß 1 im Felsnest', () => {
  it('das Nest schwebt in der Klamm: Edelweiß 1 zwischen zwei Felsblöcken, sonst fester Fels; darunter drei Kacheln frei', () => {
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

describe('Level 2-2: Edelweiß 2 auf dem Eiszahn', () => {
  it('der Eiszahn schwebt über der Hochfläche: 6 Kacheln hoch über dem Boden, darunter zwei Reihen Durchgang; ringsum 6 Spalten nichts zum Steigen', () => {
    for (let cx = TOWER.x0; cx <= TOWER.x1; cx++) {
      for (let cy = TOWER.top; cy <= TOWER.bottom; cy++) expect(solid(cx, cy), `Zahn ${cx},${cy}`).toBe(true);
      expect(solid(cx, TOWER.top - 1)).toBe(false);
      for (let cy = TOWER.bottom + 1; cy < HIGH.feet; cy++) expect(solid(cx, cy), `Durchgang ${cx},${cy}`).toBe(false);
      expect(surface(cx)).toBe(HIGH.feet);
    }
    expect(HIGH.feet - TOWER.top).toBe(6);
    expect(edelweiss(1)).toMatchObject({ cx: TOWER.x0 + 1, cy: TOWER.top - 1 });
    for (let cx = TOWER.x0 - 6; cx <= TOWER.x1 + 6; cx++) {
      if (cx >= TOWER.x0 && cx <= TOWER.x1) continue;
      expect(surface(cx), `Boden ${cx}`).toBe(HIGH.feet);
      for (let cy = 0; cy < HIGH.feet; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('mit Kraxeln aus dem Stand immer zu schaffen, von links und rechts, egal wann oben gedrückt wird', () => {
    for (const side of [-1, 1] as const) {
      for (const upAfter of [0, 6, 12, 20]) {
        const s = still();
        placePlayer(s, side < 0 ? TOWER.x0 - 1 : TOWER.x1 + 1, HIGH.feet - 1);
        const dir = side < 0 ? { right: true } : { left: true };
        const jumpPart: Script = upAfter > 0 ? [[{ ...dir, jump: true }, upAfter]] : [];
        runGame(s, [[{}, 2], ...jumpPart, [{ ...dir, up: true, jump: true }, 120 - upAfter], [{}, 20]]);
        expect(s.session.edelweiss[1], `Seite ${side}, oben nach ${upAfter}`).toBe(true);
      }
    }
  });

  it('ohne Kraxeln nicht zu erreichen: Sprünge aus dem Stand und mit Anlauf von beiden Seiten und von unten', () => {
    let tries = 0;
    for (const side of [-1, 1] as const) {
      const dir = side < 0 ? { right: true } : { left: true };
      for (const back of [0, 1, 2, 4, 6]) {
        for (const run of [0, 12, 30, 60]) {
          for (const hold of [10, 20, 40]) {
            const s = still();
            placePlayer(s, side < 0 ? TOWER.x0 - 1 - back : TOWER.x1 + 1 + back, HIGH.feet - 1);
            runGame(s, [[{}, 2], [dir, run], [{ ...dir, jump: true }, hold], [dir, 80]]);
            tries++;
            expect(s.session.edelweiss[1], `Seite ${side}, ${back} zurück, Anlauf ${run}, halten ${hold}`).toBe(false);
          }
        }
      }
    }
    for (let cx = TOWER.x0; cx <= TOWER.x1; cx++) {
      const s = still();
      placePlayer(s, cx, HIGH.feet - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 30], [{}, 40]]);
      expect(s.session.edelweiss[1], `von unten ${cx}`).toBe(false);
    }
    expect(tries).toBe(120);
  });
});

describe('Level 2-2: Edelweiß 3 über der versteckten Kiste', () => {
  /** Kraxel steht unter der versteckten Kiste, deckt sie auf und kommt wieder zur Ruhe. */
  function revealHidden() {
    const s = still();
    placePlayer(s, HIDDEN.cx, HIGH.feet - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ jump: true }, 8);
    p.step({}, 60);
    return { s, p };
  }

  it('die Kiste schwebt drei Reihen über der Hochfläche, Edelweiß 3 fünf Reihen darüber; ringsum 6 Spalten nichts Festes; ein Hinweis-Kristall darunter', () => {
    expect(HIDDEN.cy).toBe(HIGH.feet - 3);
    expect(edelweiss(2)).toMatchObject({ cx: HIDDEN.cx, cy: HIDDEN.cy - 5 });
    for (let cx = HIDDEN.cx - 6; cx <= HIDDEN.cx + 6; cx++) {
      expect(surface(cx), `Boden ${cx}`).toBe(HIGH.feet);
      for (let cy = 0; cy < HIGH.feet; cy++) if (cx !== HIDDEN.cx || cy !== HIDDEN.cy) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
    expect(L.spawns.some((s) => s.kind === 'crystal' && s.cx === HIDDEN.cx && s.cy === HIGH.feet - 1), 'Hinweis-Kristall unter der Kiste').toBe(true);
  });

  it('ein Kopfstoß deckt die Kiste auf; von ihr aus springt Kraxel an Edelweiß 3, von links und von rechts', () => {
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

  it('ohne die versteckte Kiste ist Edelweiß 3 nicht erreichbar, auch nicht mit Anlauf, Kraxeln oder Steigeisen', () => {
    const without = variant({ cells: [[HIDDEN.cx, HIDDEN.cy, '.']] });
    expect(validateLevel(without, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    let tries = 0, highest = Infinity;
    for (let cx = HIDDEN.cx - 6; cx <= HIDDEN.cx + 6; cx += 2) {
      for (const dir of [{ right: true }, { left: true }, {}]) {
        for (const run of [0, 12, 30, 60]) {
          for (const opts of [{}, { special: 'crampons' as const }]) {
            const s = still(without, opts);
            placePlayer(s, cx, HIGH.feet - 1);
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
    expect(highest).toBeGreaterThan((edelweiss(2).cy + 1) * TILE + 8);
  });
});

describe('Level 2-2: geheimer Weg durch den Kamin (Review #5)', () => {
  /** Unter dem Kamin: Sprung, an die linke Kaminwand, Wandsprung nach rechts, an der rechten Wand hinaufkraxeln und in die Kammer. */
  function wallJumpUp(s: GameState, p: Play): void {
    goTo(s, p, CHIMNEY.x1);
    p.step({}, 10);
    p.step({ left: true, jump: true }, 20);
    p.until({ left: true }, () => s.player.mode === 'wallSlide', 30);
    expect(s.player.mode, 'rutscht an der linken Kaminwand').toBe('wallSlide');
    p.step({ left: true, jump: true }, 1);
    p.step({ right: true, jump: true }, 12);
    p.until({ right: true, up: true, jump: true }, () => s.player.grounded || s.phase !== 'playing', 90);
    p.until({ right: true }, () => s.phase !== 'playing', 120);
  }

  it('der Kamin ist 2 breit und führt aus dem Gang durch die Eisdecke in eine Kammer; sonst ist die Decke geschlossen', () => {
    for (let cx = CAVE.x0; cx <= CAVE.x1; cx++) {
      for (let cy = 0; cy <= CAVE.ceil; cy++) {
        const chimney = cx >= CHIMNEY.x0 && cx <= CHIMNEY.x1 && cy >= CHIMNEY.top;
        const chamber = cx >= CHAMBER.x0 && cx <= CHAMBER.x1 && cy === CHAMBER.row;
        expect(solid(cx, cy), `Decke ${cx},${cy}`).toBe(!chimney && !chamber);
      }
      for (let cy = CAVE.ceil + 1; cy < HIGH.feet; cy++) expect(solid(cx, cy), `Gang ${cx},${cy}`).toBe(false);
      expect(surface(cx), `Gangboden ${cx}`).toBe(HIGH.feet);
    }
    expect(CHIMNEY.x1 - CHIMNEY.x0 + 1).toBe(2);
    expect(HIGH.feet - (CHAMBER.row + 1)).toBe(7);
    expect(SECRET).toEqual({ cx: CHAMBER.x1, cy: CHAMBER.row });
  });

  it('mit Wissen: Wandsprung im Kamin und hinein in die Kammer meldet secret, ohne Helm, mit Helm und mit Steigeisen', () => {
    for (const opts of [{}, { helm: true }, { special: 'crampons' as const }]) {
      const s = calm(L, opts);
      placePlayer(s, CHECKPOINT.cx, HIGH.feet - 1);
      const p = play(s);
      p.step({}, 2);
      walkRight(s, p, CHIMNEY.x0 - 2);
      wallJumpUp(s, p);
      const name = JSON.stringify(opts);
      expect(count(p.events, 'wallJump'), `${name}: ein Wandsprung`).toBe(1);
      expect(exitOf(p.events), name).toBe('secret');
      expect(has(p.events, 'hurt') || has(p.events, 'death'), name).toBe(false);
    }
  });

  it('mit Steigeisen geht es auch ohne Wandsprung: aus dem Stand hinaufkraxeln', () => {
    const s = still(L, { special: 'crampons' });
    placePlayer(s, CHIMNEY.x1, HIGH.feet - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ right: true, jump: true }, 6);
    p.until({ right: true, up: true, jump: true }, () => s.phase !== 'playing', 120);
    p.until({ right: true }, () => s.phase !== 'playing', 60);
    expect(exitOf(p.events)).toBe('secret');
    expect(has(p.events, 'wallJump')).toBe(false);
  });

  it('ohne Steigeisen reicht Springen und Kraxeln aus dem Stand nicht: Kraxel kommt in den Kamin, aber nicht in die Kammer', () => {
    let inChimney = 0;
    for (const cx of [CHIMNEY.x0, CHIMNEY.x1]) {
      for (const dir of [{ right: true }, { left: true }]) {
        for (const upAfter of [0, 6, 12, 20]) {
          const s = still(L, { helm: true });
          placePlayer(s, cx, HIGH.feet - 1);
          const jumpPart: Script = upAfter > 0 ? [[{ ...dir, jump: true }, upAfter]] : [];
          const sm = new InputSampler();
          const ev: GameEvent[] = [];
          for (const [input, n] of [[{}, 2], ...jumpPart, [{ ...dir, up: true, jump: true }, 120 - upAfter], [dir, 60]] as Script) {
            for (let i = 0; i < n; i++) {
              ev.push(...stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP));
              if (feetRow(s) < CAVE.ceil + 1) inChimney++;
            }
          }
          expect(exitOf(ev), `Start ${cx}, ${JSON.stringify(dir)}, oben nach ${upAfter}`).toBe(null);
          expect(has(ev, 'wallJump')).toBe(false);
        }
      }
    }
    expect(inChimney, 'die Sprünge reichen bis in den Kamin').toBeGreaterThan(0);
  });

  it('ohne Kraxeln und ohne Wandsprung nie: Sprünge aus dem Stand und mit Anlauf durch den Gang', () => {
    let tries = 0;
    for (const [start, dir] of [[CAVE.x0 + 2, { right: true }], [CHIMNEY.x0 - 4, { right: true }], [CAVE.x1 - 2, { left: true }], [CHIMNEY.x1 + 4, { left: true }]] as const) {
      for (let j = 0; j < 90; j += 3) {
        for (const hold of [10, 20, 40]) {
          const s = still(L, { helm: true });
          placePlayer(s, start, HIGH.feet - 1);
          const ev = runGame(s, [[{}, 2], [dir, j], [{ ...dir, jump: true }, hold], [dir, 60]]);
          tries++;
          expect(exitOf(ev), `Start ${start}, Absprung nach ${j}, halten ${hold}`).toBe(null);
        }
      }
    }
    expect(tries).toBe(360);
  });

  it('wer stur nach rechts läuft und an Hindernissen springt (natürlicher Spieler ab dem Steinmännchen), kommt nie zum goldenen Kreuz', () => {
    const fromS = variant({ start: [CHECKPOINT.cx + 1, HIGH.feet - 1] });
    for (const viewW of [256, 512]) {
      for (const walk of [false, true]) {
        for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
          const r = natuerlicherSpieler(fromS, trigger, walk, viewW, 3000);
          expect(r.ende, `${walk ? 'gehen' : 'rennen'} ${trigger}, Bild ${viewW}`).not.toBe('falscherAusgang');
        }
      }
    }
  });
});

describe('Level 2-2: Kamera', () => {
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
  const LANDING_PX = TILE / 2;

  it('zeigt Edelweiß 1 vom Boden unter dem Nest und Edelweiß 2 vom Boden am Eiszahn, hochkant und quer', () => {
    for (const w of [256, 416]) {
      expect(inView(NEST.x0 - 2, FLOOR - 1, edelweiss(0).cx, edelweiss(0).cy, w), `E1, Bild ${w}`).toBe(true);
      expect(inView(TOWER.x0 - 2, HIGH.feet - 1, edelweiss(1).cx, edelweiss(1).cy, w), `E2, Bild ${w}`).toBe(true);
    }
  });

  it('wer unter dem Kamin steht, sieht den Kamin bis hinauf zur Kammer und die Kristalle darin, hochkant und quer', () => {
    const lure = L.spawns.filter((c) => c.kind === 'crystal' && c.cx >= CHIMNEY.x0 && c.cx <= CHIMNEY.x1 && c.cy >= CHIMNEY.top && c.cy <= CHIMNEY.bottom);
    expect(lure.length, 'Kristalle im Kamin').toBeGreaterThanOrEqual(2);
    for (const w of [256, 416]) {
      for (const cx of [CHIMNEY.x0, CHIMNEY.x1]) {
        for (let cy = CHIMNEY.top; cy <= CHIMNEY.bottom; cy++) expect(inView(cx, HIGH.feet - 1, CHIMNEY.x0, cy, w), `Bild ${w}, unter ${cx}, Kamin ${cy}`).toBe(true);
        for (const c of lure) expect(inView(cx, HIGH.feet - 1, c.cx, c.cy, w), `Bild ${w}, Kristall ${c.cx},${c.cy}`).toBe(true);
      }
    }
  });

  it('von jeder Absprungstelle ist die Landestelle zu sehen (hochkant), auch die Stufen hinab in die Klamm', () => {
    for (const o of OBSTACLES) expect(inView(o.from - 1, o.feet - 1, o.to + 2, o.feet, 256, 1, LANDING_PX), nameOf(o)).toBe(true);
    expect(inView(LEDGE.to, LEDGE.feet - 1, STAIR.from + 1, STAIR.feet, 256, 1, LANDING_PX), 'Sims hinab auf die Stufe').toBe(true);
    expect(inView(STAIR.to, STAIR.feet - 1, STAIR.to + 2, FLOOR, 256, 1, LANDING_PX), 'Stufe hinab in die Klamm').toBe(true);
  });

  it('von der Liftkante sieht man den Lift unten und oben und den Rand der Hochfläche, hochkant', () => {
    const lift = L.platforms[LIFT]!;
    for (const cy of [lift.cy, lift.cy + lift.travel]) expect(inView(PLATEAU.to, PLATEAU.feet - 1, lift.cx + 1, cy, 256), `Lift in Reihe ${cy}`).toBe(true);
    expect(inView(PLATEAU.to, PLATEAU.feet - 1, HIGH.from, HIGH.feet, 256)).toBe(true);
  });

  it('die Pinguine sind zu sehen, bevor sie Kraxel erreichen können (hochkant): vom Rand aus liegt die ganze Mulde im Bild', () => {
    for (const t of TROUGHS) for (let cx = t.from; cx <= t.to; cx++) expect(inView(t.from - 1, t.rim - 1, cx, t.rim, 256), `Mulde ${t.from}, Zelle ${cx}`).toBe(true);
  });

  it('die Zapfen hängen im Bild, bevor Kraxel sie auslöst (hochkant)', () => {
    for (const r of ICICLES) {
      const feet = r.cy < CAVE.ceil + 2 ? HIGH.feet : LEDGE.feet;
      expect(inView(r.cx - 2, feet - 1, r.cx, r.cy, 256), `Zapfen ${r.cx}`).toBe(true);
    }
  });
});

describe('Level 2-2: natürlicher Spieler', () => {
  // Er hält rechts und springt voll, sobald ein Hindernis 0,5–3 Kacheln vor ihm liegt; er kraxelt nicht und wartet nicht.
  // Ab P bleibt er am Eisfall stehen (6 hoch, nur mit Kraxeln): Zeitüberschreitung vor der Wand ist sicher, kein Tod.
  // Jeder Tod ist hier einzeln begründet:
  // - Grube A (17–18, 2 breit, auf Fels): Wer im Gehen 2,5 oder 3 Kacheln vor der Kante abspringt, springt zu kurz (ein Sprung aus dem Gehen
  //   trägt etwa 4,2 Kacheln). Die Grube ist vom Eisfleck davor voll zu sehen; wer an der Kante springt, kommt hinüber.
  const AB_P: Record<string, string> = {
    'rennen 0.5': 'zeit', 'rennen 1': 'zeit', 'rennen 1.5': 'zeit', 'rennen 2': 'zeit', 'rennen 2.5': 'zeit', 'rennen 3': 'zeit',
    'gehen 0.5': 'zeit', 'gehen 1': 'zeit', 'gehen 1.5': 'zeit', 'gehen 2': 'zeit', 'gehen 2.5': 'Grube 17-18', 'gehen 3': 'Grube 17-18',
  };
  /** Ordnet einen Tod der Grube oder Mulde zu, in der er passiert ist; ein Stillstand heißt `zeit` mit der Stelle davor. */
  const where = (kachel: number) => {
    const pit = PITS.find((p) => kachel >= p.from - 1 && kachel <= p.to + 1);
    if (pit) return pit === PITS[1] ? 'Schlucht' : nameOf(pit);
    const t = TROUGHS.find((m) => kachel >= m.from - 1 && kachel <= m.to + 1);
    return t ? `Mulde ${t.from}-${t.to}` : `unbekannt bei ${kachel.toFixed(1)}`;
  };
  function results(l: LevelData, viewW: number, stuckAt: number): Record<string, string> {
    const got: Record<string, string> = {};
    for (const walk of [false, true]) {
      for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const r = natuerlicherSpieler(l, trigger, walk, viewW, 4000);
        const key = `${walk ? 'gehen' : 'rennen'} ${trigger}`;
        if (r.ende === 'zeit') {
          expect(r.kachel, `${key}: steht vor der Wand`).toBeCloseTo(stuckAt, 0);
          got[key] = 'zeit';
        } else got[key] = r.ende === 'tod' ? where(r.kachel) : r.ende;
      }
    }
    return got;
  }

  for (const viewW of [256, 416, 512]) {
    it(`ab P: bleibt am Eisfall stehen oder stirbt begründet an Grube A (Bild ${viewW})`, () => {
      expect(results(L, viewW, FALL.x - 0.6)).toEqual(AB_P);
    });
  }

  // Hinter dem Eisfall (oben auf den Sims gesetzt) läuft er über Mulde 1, durch die Gasse, in die Klamm und bleibt an der Steigeisenwand stehen.
  // - Mulde 2 (69–71): Hochkant springt er im Gehen mit 3 Kacheln Auslöse-Entfernung zu früh ab und landet in der Mulde beim Pinguin. Die
  //   Mulde ist von der Stufe aus ganz zu sehen und der Pinguin rutscht schon, wenn Kraxel am Rand ankommt (Test „Pinguine sind zu sehen“);
  //   wer am Rand springt, kommt hinüber.
  const AB_SIMS: Record<number, Record<string, string>> = {
    256: { ...Object.fromEntries(Object.keys(AB_P).map((k) => [k, 'zeit'])), 'gehen 3': 'Mulde 69-71' },
    512: Object.fromEntries(Object.keys(AB_P).map((k) => [k, 'zeit'])),
  };
  for (const viewW of [256, 512]) {
    it(`hinter dem Eisfall: läuft bis an die Steigeisenwand, ein begründeter Tod in Mulde 2 (Bild ${viewW})`, () => {
      expect(results(variant({ start: [FALL.x + 3, LEDGE.feet - 1] }), viewW, WALL.x - 0.6)).toEqual(AB_SIMS[viewW]);
    });
  }

  // Auf dem Absatz über der Steigeisenwand springt er an der Kante zum Lift, ohne auf ihn zu warten. Die Schlucht ist 8 breit, der Lift fährt
  // sichtbar auf und ab (Kamera-Test „von der Liftkante“); wer wartet, bis er unten steht, fährt hinauf (Test „egal wann Kraxel ankommt“).
  // - Schlucht (111–118): Fast jede Variante springt ins Leere oder läuft oben über den Lift hinaus. Nur rennend mit 0,5 Kacheln trifft er den
  //   Lift im richtigen Moment und kommt bis zum Gipfelkreuz.
  for (const viewW of [256, 512]) {
    it(`auf dem Absatz: ohne zu warten fällt er in die Schlucht, das ist der begründete Tod (Bild ${viewW})`, () => {
      const got = results(variant({ start: [PLATEAU.from + 2, PLATEAU.feet - 1] }), viewW, 0);
      expect(got).toEqual({ ...Object.fromEntries(Object.keys(AB_P).map((k) => [k, 'Schlucht'])), 'rennen 0.5': 'ziel' });
    });
  }

  // Ab dem Steinmännchen (Review #5): rennend kommt er in jeder Variante zum normalen Gipfelkreuz, nie zum goldenen.
  // - Mulde 3 (175–177): Im Gehen mit 3 Kacheln (hochkant) oder 2 Kacheln (quer) Auslöse-Entfernung landet er in der Mulde beim Pinguin;
  //   die Mulde ist ganz zu sehen und der Pinguin rutscht vorher.
  // - letzte Grube (190–191, 2 breit, hinter 5 Kacheln Eis): Im Gehen mit 2,5 Kacheln (und quer mit 3) springt er zu kurz. Sie ist schon vom
  //   Fels vor dem Eis zu sehen (Review #1); wer an der Kante springt, kommt hinüber.
  const AB_S: Record<number, Record<string, string>> = {
    256: { 'rennen 0.5': 'ziel', 'rennen 1': 'ziel', 'rennen 1.5': 'ziel', 'rennen 2': 'ziel', 'rennen 2.5': 'ziel', 'rennen 3': 'ziel',
      'gehen 0.5': 'ziel', 'gehen 1': 'ziel', 'gehen 1.5': 'ziel', 'gehen 2': 'ziel', 'gehen 2.5': 'Grube 190-191', 'gehen 3': 'Mulde 175-177' },
    512: { 'rennen 0.5': 'ziel', 'rennen 1': 'ziel', 'rennen 1.5': 'ziel', 'rennen 2': 'ziel', 'rennen 2.5': 'ziel', 'rennen 3': 'ziel',
      'gehen 0.5': 'ziel', 'gehen 1': 'ziel', 'gehen 1.5': 'ziel', 'gehen 2': 'Mulde 175-177', 'gehen 2.5': 'Grube 190-191', 'gehen 3': 'Grube 190-191' },
  };
  for (const viewW of [256, 512]) {
    it(`ab dem Steinmännchen: rennend immer zum normalen Gipfelkreuz, gehend begründete Tode (Bild ${viewW})`, () => {
      const got = results(variant({ start: [CHECKPOINT.cx + 1, HIGH.feet - 1] }), viewW, 0);
      expect(got).toEqual(AB_S[viewW]);
    });
  }
});

describe('Level 2-2: Weg von P bis Z', () => {
  it('Review #2: wer am Steinmännchen ohne Helm und ohne Item neu startet, kommt ohne Kisten bis ins Ziel', () => {
    const s = calm(L, { special: 'crampons' });
    s.checkpoint = 0;
    respawn(s);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    const p = play(s);
    p.step({}, 2);
    route.cave(s, p);
    route.finish(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(has(p.events, 'death')).toBe(false);
  }, 30_000);

  for (const opts of [{}, { helm: true }, { special: 'crampons' as const }]) {
    it(`ohne Gegner von P bis Z erreicht das normale Gipfelkreuz, nie das goldene ${JSON.stringify(opts)}`, () => {
      const s = calm(L, opts);
      const p = play(s);
      p.step({}, 2);
      route.start(s, p);
      route.ledge(s, p);
      route.pen(s, p);
      route.wall(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.cave(s, p);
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
      route.ledge(s, p);
      route.pen(s, p);
      route.wall(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.cave(s, p);
      route.finish(s, p);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect(s.enemies.filter((e) => e.active).length, 'die Pinguine waren wach').toBe(TROUGHS.length);
      expect(count(p.events, 'penguinSlide'), 'und sind gerutscht').toBeGreaterThanOrEqual(TROUGHS.length);
      expect(count(p.events, 'rockWarn'), 'die Eiszapfen haben gewarnt').toBe(ICICLES.length);
    }, 30_000);
  }
});

// Level 2-3 „Gletscherspalte“: Aufbau, die drei Ketten aus dünnem Eis (Pinguin, Fähre, Sackgasse im Eiskeller), freie Pinguine auf Eis,
// die Bremsstelle auf dem Eisschelf mit dem Steinlift, Gruben, die drei Edelweiß, Kamera, der natürliche Spieler und der Weg von P bis Z.
// Alle Wege laufen über echte Eingabe-Skripte mit durchgehendem Eingabe-Takt, nichts wird zum Ziel teleportiert.
//
// Steigerung gegenüber den Nachbarn (Zählung aus den Level-Texten; „frei“ heißt: nicht in einer Mulde, der Pinguin kann Kraxel erreichen):
//
// | Level | Gegner                                  | Gruben (Breite)                                  | Pflicht-Techniken                                                  | Steinmännchen (P→S / S→Z) |
// |-------|-----------------------------------------|--------------------------------------------------|--------------------------------------------------------------------|---------------------------|
// | 1-4   | 12 (7 Käfer, 5 Schnecken, in Pferchen)  | 7: 3, 6, 12 (Platte), 6, 3, 3, 7                 | lange Sprünge mit Anlauf, Steinplatten, Enzian-Sprint              | 105/228: 104 / 121        |
// | 2-1   | 4 Pinguine (alle in Mulden), 2 Zapfen   | 4: 2, 2, 3, 2                                    | Eis laufen, Gruben nach Eis                                        | 100/216: 97 / 109         |
// | 2-2   | 3 Pinguine (alle in Mulden), 6 Zapfen   | 3: 2, 8 (Lift), 2                                | Kraxeln (6), Steigeisenwand (8), Lift abpassen                     | 107/220: 104 / 106        |
// | 2-3   | 3 Pinguine (2 frei auf Eis, 1 in Mulde) | 4: 3, 6 (Fähre), 2, 9 (Lift); dazu 3 Ketten D    | dünnes Eis queren, Fähre abpassen, über freie Pinguine springen,   | 100/210: 97 / 104         |
// |       |                                         |                                                  | auf Eis bis zum Stillstand bremsen, Lift abpassen                  |                           |
//
// 2-3 ist schwerer als 2-2: Zwei Pinguine stehen frei auf Eistischen und rutschen Kraxel bis auf seine Ebene entgegen (Pinguin 2 sogar,
// während Kraxel selbst auf Eis steht); man muss zweimal ein Gefährt abpassen (Fähre über dünnem Eis, Lift vom Eisschelf) und vor dem Lift
// auf Eis zum Stehen kommen. Es bleibt unter 2-4: keine Eiszapfen, keine langen Eisflächen an Abgründen, keine Pflicht-Kraxelwand.
// Das Steinmännchen steht vor allen drei tödlichen Stellen der zweiten Hälfte (Fähre, Pinguin 2, Lift).
import { describe, expect, it } from 'vitest';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
import { platformSupports } from '../core/collide.ts';
import { createGame, respawn, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import type { EnemyState } from '../core/enemies.ts';
import { TileGrid } from '../core/grid.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import type { PlatformState } from '../core/platforms.ts';
import { held, natuerlicherSpieler, placePlayer, runGame } from '../core/test-helpers.ts';
import type { Script } from '../core/test-helpers.ts';
import { THIN_ICE_LANDING_LOAD, THIN_ICE_TIME } from '../core/thin-ice.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held } from '../core/types.ts';
import { LEVELS } from './index.ts';
import { count, exitOf, feetRow, goTo, goToX, has, hopOver, jumpTo, levelKit, midCol, midX, nameOf, play, standsAt, steer, toEdge, walkRight } from './level-kit.ts';
import type { Play, Span } from './level-kit.ts';

const L = parseLevel('2-3', LEVELS['2-3']);
const G = TileGrid.fromLevel(L);
const { cellAt, solid, calm, still, edelweiss, spawns, surface, pits, iceBefore, runUp } = levelKit(L, G);

// Stellen aus 2-3.txt als (Spalte, Reihe). „Füße“ meint die Reihe, auf deren Oberkante Kraxel steht.
const FLOOR = 13;                                           // Grundboden der Spalte; dünnes Eis liegt in dieser Reihe, Eiswasser darunter
const ICE_START = { from: 14, to: 19 };                     // Eisfleck am Start, endet auf Fels vor Grube A
const PIT_A = { from: 23, to: 25 };                         // Grube A (Eiswasser), in sie rutscht Pinguin 1
const WAIT_A = { from: 26, to: 28 };                        // Fels vor Kette (a): Landeplatz und Warteplatz
const CHAIN_A = { from: 29, to: 33 };                       // Kette (a): Pinguin 1 wacht am Ende
const TABLE_1 = { from: 34, to: 38, feet: 12 };             // Eistisch mit Pinguin 1, eine Kachel höher als die Kette
const PLATEAU = { from: 48, to: 82, feet: 10 };             // Hochfläche über dem Eiskeller, mit dem Serac
const SHAFT = { from: 51, to: 52 };                         // Loch in der Hochfläche hinab in den Eiskeller
const CELLAR = { x0: 51, x1: 69, top: 11, bottom: 12 };    // Eiskeller: zwei Reihen hoch, Boden in Reihe 13
const WAIT_C = { from: 51, to: 53 };                        // Fels unter dem Loch, vor Kette (c)
const CHAIN_C = { from: 54, to: 57 };                       // Kette (c) in die Sackgasse
const NOOK = { from: 58, to: 69 };                          // Sackgasse hinter Kette (c): Anlauf zum Zurückrennen
const LID = { cx: 64, cy: 13 };                             // Felsblock im Boden der Sackgasse, darunter die Tasche mit Edelweiß 1
const POCKET = { x0: 64, x1: 66, row: 14 };                 // Tasche unter dem Eiskeller
const SERAC = { x0: 74, x1: 76, top: 4, bottom: 7 };       // schwebender Serac über der Hochfläche, Edelweiß 2 obenauf
const FLAT = { from: 83, to: 104 };                         // ebener Fels unter der Hochfläche bis zum Fährtunnel, mit dem Steinmännchen
const CHECKPOINT = { cx: 100 };
const TUNNEL = { x0: 105, x1: 124, ceil: 9 };               // Fährtunnel durch die Gletscherwand: Reihen 0–9 fest, darunter drei Reihen frei
const WAIT_B = { from: 105, to: 107 };                      // Fels vor Kette (b): hier wartet man auf die Fähre
const CHAIN_B = { from: 108, to: 110 };                     // Kette (b) zur Fähre
const FERRY_GAP = { from: 111, to: 116 };                   // offenes Eiswasser, über dem die Fähre pendelt
const SHORE_B = 117;                                        // erstes Felsfeld am anderen Ufer
const FERRY = 0, LIFT = 1;                                  // Indizes der beiden Steinplatten
const PIT_C = { from: 127, to: 128 };                       // Grube C (Eiswasser), in sie rutscht Pinguin 2
const ICE_C = { from: 129, to: 139 };                       // Eisboden hinter Grube C mit dem Eistisch
const TABLE_2 = { from: 136, to: 139, feet: 12 };           // Eistisch mit Pinguin 2
const RUN_UP = { from: 140, to: 147 };                      // 8 Kacheln Fels: Anlauf bis zum Renntempo vor dem Eisschelf
const SHELF = { from: 148, to: 153 };                       // Eisschelf vor der Schlucht: hier muss man auf Eis bremsen
const CHASM = { from: 154, to: 162 };                       // Schlucht mit dem Steinlift (4 breit; links 2, rechts 3 Kacheln Luft)
const HIGH = { from: 163, feet: 8 };                        // Hochufer bis zum Gipfelkreuz, 5 Kacheln über dem Schelf
const LIP = { cx: 162, cy: 8 };                             // Felslippe des Hochufers über der Schlucht: kein Hinaufkraxeln an der Wand
const HIDDEN = { cx: 175, cy: 5 };                          // versteckte Kiste, Edelweiß 3 fünf Reihen darüber
const TROUGH = { from: 190, to: 192, rim: 8 };              // Mulde mit Pinguin 3
const GOAL = { cx: 204 };
const CHAINS = [{ ...CHAIN_A, name: 'Kette (a) Pinguin', wait: WAIT_A }, { ...CHAIN_C, name: 'Kette (c) Sackgasse', wait: WAIT_C }, { ...CHAIN_B, name: 'Kette (b) Fähre', wait: WAIT_B }];
const TABLES = [TABLE_1, TABLE_2];
const PITS = [PIT_A, CHAIN_A, CHAIN_C, { from: CHAIN_B.from, to: FERRY_GAP.to }, PIT_C, CHASM];
const JUMP_PITS = [PIT_A, PIT_C];                            // Gruben ohne dünnes Eis und ohne Gefährt
const FERRY_PERIOD = (2 * Math.abs(L.platforms[FERRY]?.travel ?? 1)) / (L.platforms[FERRY]?.speed ?? 1);

const platMid = (pl: PlatformState) => pl.x + (pl.spec.width * TILE) / 2;
const platRight = (pl: PlatformState) => pl.x + pl.spec.width * TILE;
const onPlat = (s: GameState, pl: PlatformState) => s.player.grounded && platformSupports(s.player.body, pl);
const maxCrack = (s: GameState) => Math.max(0, ...s.thinIce.cells.map((k) => s.thinIce.progress[k]!));
const penguinOn = (s: GameState, t: Span) => s.enemies.find((e) => e.kind === 'penguin' && e.body.x >= t.from * TILE - 1 && e.body.x < (t.to + 1) * TILE)!;
const enemyMid = (e: EnemyState) => e.body.x + e.body.w / 2;

/** Das Level mit geändertem Text: `cells` setzt Zellen, `start` versetzt P, `noPlatform` lässt die Kopfzeile dieser Steinplatte weg. */
function variant(o: { cells?: Array<[number, number, string]>; start?: [number, number]; noPlatform?: number }): LevelData {
  const lines = LEVELS['2-3'].split('\n');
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
    expect(text.includes(line), 'Kopfzeile der Platte gefunden').toBe(true);
    text = text.replace(line, '');
  }
  return parseLevel('2-3', text);
}

/** Hindernisse, über die gesprungen wird: Gruben ohne Eis und Gefährt und die Mulde. `feet` ist die Absprunghöhe. */
const OBSTACLES = [
  ...JUMP_PITS.map((p) => ({ ...p, kind: 'Grube', feet: FLOOR })),
  { from: TROUGH.from, to: TROUGH.to, kind: 'Mulde', feet: TROUGH.rim },
].sort((a, b) => a.from - b.from);

/**
 * Steht (oder bremst auf Eis) bei `x` und springt senkrecht, sobald der Pinguin `e` rutschend auf Kraxel zukommt und nah ist; so lange,
 * bis der Pinguin nicht mehr lebt (er rutscht hinter Kraxel ins Eiswasser).
 */
function dodge(s: GameState, p: Play, e: EnemyState, x: number, max = 900, check?: () => void): void {
  for (let i = 0; i < max && e.alive && s.phase === 'playing'; i++) {
    const dx = enemyMid(e) - midX(s);
    const coming = e.mode === 'slide' && Math.sign(e.body.vx) === -Math.sign(dx) && Math.abs(dx) < 56;
    if (coming && s.player.grounded) for (let k = 0; k < 20; k++) { p.step({ jump: true }); check?.(); }
    else { p.step(steer(s, x)); check?.(); }
  }
}
/** Liefert eine Prüfung für `dodge`: Beginnt ein Pinguin zu rutschen, liegt er ganz im Bild. Zählt die geprüften Rutscher. */
function slideInView(s: GameState, p: Play, viewW: number) {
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

/** Springt aus dem Stand voll auf eine Stufe rechts: an die Wand, dann hinauf auf die Fläche dahinter. */
function stepUp(s: GameState, p: Play, wallX: number, feet: number): void {
  goTo(s, p, wallX - 1);
  p.step({}, 6);
  jumpTo(s, p, () => (wallX + 1.5) * TILE);
  expect(standsAt(s, feet), `oben auf der Stufe bei ${wallX}`).toBe(true);
}

/** Wartet auf dem Fels vor Kette (b), bis die Fähre umkehrt und auf die Kette zufährt, geht dann über die Kette und steigt auf. */
function boardFerry(s: GameState, p: Play): void {
  const pl = s.platforms[FERRY]!;
  toEdge(s, p, WAIT_B.to);
  p.until({}, () => pl.dir < 0 && pl.x <= (FERRY_GAP.from + 1) * TILE, 600);
  p.until({ right: true }, () => s.player.body.x + s.player.body.w >= (CHAIN_B.to + 1) * TILE - 3 || onPlat(s, pl), 120);
  if (!onPlat(s, pl)) jumpTo(s, p, () => platMid(pl), 10);
  expect(onPlat(s, pl), 'auf der Fähre').toBe(true);
}
/** Fährt mit bis ans andere Ufer: kurz vor der Ankunft an den rechten Rand der Fähre, dann aufs Ufer. */
function leaveFerry(s: GameState, p: Play): void {
  const pl = s.platforms[FERRY]!;
  p.until({}, () => pl.dir > 0 && platRight(pl) >= SHORE_B * TILE - TILE, 400);
  p.until({ right: true }, () => midCol(s) > SHORE_B + 1.5 || s.phase !== 'playing', 120);
  p.step({}, 10);
  expect(standsAt(s, FLOOR) && midCol(s) > SHORE_B, 'am anderen Ufer').toBe(true);
}
function rideFerry(s: GameState, p: Play): void {
  boardFerry(s, p);
  leaveFerry(s, p);
}

/** Bremst auf dem Eisschelf an der Kante, wartet, bis der Lift unten steht, und springt auf seine Mitte. */
function boardLift(s: GameState, p: Play): void {
  const pl = s.platforms[LIFT]!;
  toEdge(s, p, SHELF.to);
  p.until({}, () => pl.y >= FLOOR * TILE - 1, 900);
  jumpTo(s, p, () => platMid(pl));
  expect(onPlat(s, pl), 'auf dem Lift').toBe(true);
}
/** Fährt hinauf und geht oben im Lauf über den rechten Rand des Lifts aufs Hochufer. */
function leaveLift(s: GameState, p: Play, early = 0): void {
  const pl = s.platforms[LIFT]!;
  goToX(s, p, pl.x + TILE);
  p.until({}, () => pl.y <= HIGH.feet * TILE + early, 600);
  p.until({ right: true }, () => s.player.body.x + s.player.body.w >= platRight(pl) - 1, 60);
  jumpTo(s, p, () => (HIGH.from + 1.5) * TILE);
  expect(standsAt(s, HIGH.feet) && midCol(s) > HIGH.from, 'auf dem Hochufer').toBe(true);
}

// Abschnitte des Hauptwegs. Jeder beginnt dort, wo der vorige endet; zusammen ergeben sie den Weg von P bis Z.
const route = {
  /** Startwiese → Eisfleck → über Grube A auf den Warteplatz; dort Pinguin 1 kommen lassen und überspringen; über Kette (a) auf den Tisch. */
  start(s: GameState, p: Play) {
    walkRight(s, p, PIT_A.from - 3);
    hopOver(s, p, PIT_A);
    expect(standsAt(s, FLOOR) && midCol(s) > WAIT_A.from, 'auf dem Warteplatz vor Kette (a)').toBe(true);
    const e = penguinOn(s, TABLE_1);
    if (e) dodge(s, p, e, (WAIT_A.to + 1) * TILE - 7);
    expect(e === undefined || !e.alive, 'Pinguin 1 ist ins Eiswasser gerutscht').toBe(true);
    walkRight(s, p, TABLE_1.from + 1);
    expect(standsAt(s, TABLE_1.feet), 'auf dem Eistisch').toBe(true);
  },
  /** Hinab, auf die Hochfläche, über das Kellerloch, unter dem Serac durch und hinab zum Steinmännchen. */
  plateau(s: GameState, p: Play) {
    walkRight(s, p, PLATEAU.from - 2);
    p.until({}, () => s.player.grounded, 60);
    stepUp(s, p, PLATEAU.from, PLATEAU.feet);
    hopOver(s, p, SHAFT);
    expect(standsAt(s, PLATEAU.feet) && midCol(s) > SHAFT.to + 1, 'hinter dem Kellerloch').toBe(true);
    walkRight(s, p, PLATEAU.to + 3);
    p.until({}, () => s.player.grounded, 60);
    walkRight(s, p, CHECKPOINT.cx + 0.5);
  },
  /** Mit der Fähre durch den Tunnel, dann über Grube C; auf dem Eis Pinguin 2 überspringen; über den Tisch an den Eisschelf. */
  ferry(s: GameState, p: Play) {
    rideFerry(s, p);
    walkRight(s, p, PIT_C.from - 3);
    hopOver(s, p, PIT_C);
    const e = penguinOn(s, { from: PIT_C.to, to: TABLE_2.to });
    if (e) dodge(s, p, e, (ICE_C.from + 2.5) * TILE);
    expect(e === undefined || !e.alive, 'Pinguin 2 ist ins Eiswasser gerutscht').toBe(true);
    goTo(s, p, ICE_C.from + 2);
    walkRight(s, p, TABLE_2.to + 2);
    p.until({}, () => s.player.grounded, 60);
  },
  /** Auf dem Eisschelf bremsen, mit dem Lift hinauf, über die Mulde zum Gipfelkreuz. */
  finish(s: GameState, p: Play) {
    boardLift(s, p);
    leaveLift(s, p);
    walkRight(s, p, TROUGH.from - 3);
    hopOver(s, p, TROUGH, 30);
    expect(standsAt(s, HIGH.feet) && midCol(s) > TROUGH.to + 1, 'hinter der Mulde').toBe(true);
    walkRight(s, p, L.width, 900);
  },
};

describe('Level 2-3: Aufbau', () => {
  it('ist gültig, heißt Gletscherspalte, spielt in Welt 2 und hat die Maße', () => {
    expect(validateLevel(L, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    expect(L.name).toBe('Gletscherspalte');
    expect(L.world).toBe(2);
    expect(L.width).toBeGreaterThanOrEqual(200); expect(L.width).toBeLessThanOrEqual(240);
    expect(L.height).toBeGreaterThanOrEqual(14); expect(L.height).toBeLessThanOrEqual(24);
    expect(L.start).toEqual({ cx: 3, cy: FLOOR - 1 });
  });

  it('genau ein Steinmännchen bei 40–65 % der Breite, auf Fels vor allen tödlichen Stellen der zweiten Hälfte; das Gipfelkreuz am Ende', () => {
    const cps = spawns('checkpoint');
    expect(cps.length).toBe(1);
    expect(cps[0]!).toMatchObject({ cx: CHECKPOINT.cx, cy: FLOOR - 1 });
    expect(cellAt(CHECKPOINT.cx, FLOOR)).toBe(Cell.Ground);
    expect(cps[0]!.cx / L.width).toBeGreaterThanOrEqual(0.4); expect(cps[0]!.cx / L.width).toBeLessThanOrEqual(0.65);
    // Die tödlichsten Stellen sind Fähre, Pinguin 2 auf dem Eis und der Lift vom Eisschelf: alle hinter dem Steinmännchen.
    for (const x of [WAIT_B.from, PIT_C.from, SHELF.from]) expect(cps[0]!.cx, `vor Spalte ${x}`).toBeLessThan(x);
    for (let cx = FLAT.from; cx <= FLAT.to; cx++) expect(surface(cx), `ebener Fels ${cx}`).toBe(FLOOR); // wer von der Hochfläche springt, landet nie vor einer Grube
    const goals = spawns('goal');
    expect(goals.length).toBe(1);
    expect(goals[0]!).toMatchObject({ cx: GOAL.cx, cy: HIGH.feet - 1 });
    expect(goals[0]!.cx).toBeGreaterThan(L.width - 10);
    expect(spawns('secretGoal')).toEqual([]);
  });

  it('drei Ketten aus dünnem Eis, zwei Steinplatten über Eiswasser, drei Pinguine, keine anderen Gegner und keine Zapfen', () => {
    const thin = [...Array(L.width).keys()].filter((cx) => cellAt(cx, FLOOR) === Cell.ThinIce);
    expect(thin).toEqual(CHAINS.flatMap((c) => [...Array(c.to - c.from + 1).keys()].map((i) => c.from + i)).sort((a, b) => a - b));
    expect([...L.cells].filter((c) => c === Cell.ThinIce).length).toBe(thin.length);
    expect(L.platforms.length).toBe(2);
    for (const pl of L.platforms) {
      expect(pl.art).toBe('stein');
      for (let cx = pl.cx; cx < pl.cx + pl.width; cx++) expect(cellAt(cx, FLOOR + 1), `Eiswasser unter Platte ${pl.cx}`).toBe(Cell.Water);
    }
    expect(spawns('penguin').length).toBe(3);
    expect([...spawns('beetle'), ...spawns('snail'), ...spawns('boss'), ...spawns('fallingRock')]).toEqual([]);
  });

  it('keine Item-Kisten (nichts ist Pflicht), eine versteckte Kiste, ein Felsblock, mindestens 30 Kristalle', () => {
    expect([...L.crates.values()].filter((c) => c.kind === 'item')).toEqual([]);
    expect([...L.cells].filter((c) => c === Cell.HiddenCrate).length).toBe(1);
    expect(cellAt(HIDDEN.cx, HIDDEN.cy)).toBe(Cell.HiddenCrate);
    expect([...L.cells].filter((c) => c === Cell.Rock).length).toBe(1);
    expect(cellAt(LID.cx, LID.cy)).toBe(Cell.Rock);
    expect(spawns('crystal').length).toBeGreaterThanOrEqual(30);
  });
});

describe('Level 2-3: Ketten aus dünnem Eis (Eis-Regeln)', () => {
  it('jede Kette liegt über Eiswasser; davor 2–3 Felskacheln, kein Eis; Kette plus Lücke höchstens 9; P und S stehen nicht auf D', () => {
    for (const c of CHAINS) {
      for (let cx = c.from; cx <= c.to; cx++) {
        expect(cellAt(cx, FLOOR), `${c.name}: D bei ${cx}`).toBe(Cell.ThinIce);
        expect(cellAt(cx, FLOOR + 1), `${c.name}: Wasser unter ${cx}`).toBe(Cell.Water);
      }
      expect(c.wait.to + 1, c.name).toBe(c.from);
      const rock = c.wait.to - c.wait.from + 1;
      expect(rock, `${c.name}: Felskacheln davor`).toBeGreaterThanOrEqual(2); expect(rock).toBeLessThanOrEqual(3);
      for (let cx = c.wait.from; cx <= c.wait.to; cx++) expect(cellAt(cx, FLOOR), `${c.name}: Fels ${cx}`).toBe(Cell.Ground);
    }
    expect(CHAIN_A.to - CHAIN_A.from + 1, 'Kette (a), ohne Lücke').toBeLessThanOrEqual(9);
    expect(CHAIN_C.to - CHAIN_C.from + 1, 'Kette (c), ohne Lücke').toBeLessThanOrEqual(9);
    expect(FERRY_GAP.to - CHAIN_B.from + 1, 'Kette (b) mit der Fährlücke').toBe(9);
    expect(cellAt(L.start.cx, L.start.cy + 1)).not.toBe(Cell.ThinIce);
    expect(cellAt(CHECKPOINT.cx, FLOOR)).not.toBe(Cell.ThinIce);
  });

  it('jede Kette hat einen Grund: (a) Pinguin 1 auf dem Tisch direkt dahinter, (b) die Fähre am Ende, (c) Edelweiß 1 in der Sackgasse', () => {
    expect(TABLE_1.from).toBe(CHAIN_A.to + 1);
    expect(penguinOn(createGame(L), TABLE_1), 'Pinguin 1 auf dem Tisch hinter Kette (a)').toBeDefined();
    expect(L.platforms[FERRY]!).toMatchObject({ axis: 'h', cx: CHAIN_B.to + 1, cy: FLOOR });
    expect(L.platforms[FERRY]!.cx + L.platforms[FERRY]!.width - 1 + L.platforms[FERRY]!.travel, 'die Fähre reicht bis ans Ufer').toBe(SHORE_B - 1);
    expect(edelweiss(0).cx).toBeGreaterThan(CHAIN_C.to);
    for (let cy = CELLAR.top; cy <= CELLAR.bottom; cy++) expect(solid(NOOK.to + 1, cy), `Ende der Sackgasse ${cy}`).toBe(true);
  });

  it('hochkant (256 px) ist das Ufer hinter jeder Kette zu sehen, bevor Kraxel sie betritt', () => {
    const levelPx = { w: L.width * TILE, h: L.height * TILE };
    const shores = [TABLE_1.from, NOOK.from, SHORE_B];
    CHAINS.forEach((c, i) => {
      const s = still();
      placePlayer(s, c.wait.from, FLOOR - 1);
      s.platforms = [];
      const view = { w: 256, h: VIEW_H };
      const cam = createCamera(s.player, view, levelPx);
      const sm = new InputSampler();
      for (let n = 0; n < 300 && midX(s) < c.from * TILE; n++) {
        stepGame(s, sm.sample(held({ right: true })), DEFAULT_TUNING, { x: cam.x, w: 256 }, STEP);
        stepCamera(cam, s.player, view, levelPx, STEP);
      }
      expect(midX(s), `${c.name}: erreicht`).toBeGreaterThanOrEqual(c.from * TILE);
      expect(cam.x + 256, `${c.name}: Ufer ${shores[i]} im Bild`).toBeGreaterThan(shores[i]! * TILE + 4);
    });
  });

  it('wer auf einer Kette stehen bleibt, bricht ein und fällt ins Eiswasser (jede Kette)', () => {
    for (const c of CHAINS) {
      const s = still();
      s.platforms = [];
      placePlayer(s, c.from + 1, FLOOR - 1);
      const ev = runGame(s, [[{}, 40], [{}, 80]]);
      expect(has(ev, 'iceBreak'), c.name).toBe(true);
      expect(has(ev, 'death'), c.name).toBe(true);
    }
  });
});

describe('Level 2-3: Kette (a) mit Pinguin 1', () => {
  it('der Eistisch ist eine Kachel höher als die Kette, aus Eis, mit Kanten auf beiden Seiten; Pinguin 1 bleibt 20 s darauf, solange Kraxel fern ist', () => {
    for (let cx = TABLE_1.from; cx <= TABLE_1.to; cx++) expect(cellAt(cx, TABLE_1.feet), `Eis ${cx}`).toBe(Cell.Ice);
    expect(solid(TABLE_1.from - 1, TABLE_1.feet)).toBe(false);
    expect(solid(TABLE_1.to + 1, TABLE_1.feet)).toBe(false);
    const s = createGame(L);
    placePlayer(s, PIT_A.from - 3, FLOOR - 1);
    const p = play(s, 512, true);
    const e = penguinOn(s, TABLE_1);
    for (let i = 0; i < 20 * 60; i++) {
      p.step({});
      expect(e.body.x >= TABLE_1.from * TILE - 1 && e.body.x + e.body.w <= (TABLE_1.to + 1) * TILE + 1, `nach ${i} Schritten`).toBe(true); // er dreht an der Kante, ein Schritt (0,4 px) darf überstehen
    }
    expect(e.active, 'wach').toBe(true);
    expect(has(p.events, 'penguinSlide')).toBe(false);
  });

  it('Technik: auf dem Warteplatz stehen bleiben, Pinguin 1 kommen lassen und überspringen; er rutscht in Grube A, egal wann Kraxel ankommt', () => {
    for (const wait of [0, 1, 2, 3, 4, 5]) {
      for (const viewW of [256, 512]) {
        const s = createGame(L);
        placePlayer(s, WAIT_A.from, FLOOR - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + wait * 60);
        const e = penguinOn(s, TABLE_1);
        const view = slideInView(s, p, viewW);
        dodge(s, p, e, (WAIT_A.to + 1) * TILE - 7, 1200, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(e.defeatTimer, `${name}: ertrunken, nicht besiegt`).toBe(0);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'iceBreak'), name).toBe(false);
      }
    }
  });

  it('wer ohne zu warten über die Kette läuft, wird von Pinguin 1 fast immer getroffen (mit Helm: der Helm ist weg)', () => {
    let hits = 0, runs = 0;
    for (let wait = 0; wait < 6; wait += 0.5) {
      const s = createGame(L, undefined, { helm: true });
      placePlayer(s, WAIT_A.from, FLOOR - 1);
      const p = play(s, 512, true);
      p.step({}, 2 + Math.round(wait * 60));
      // Läuft stur nach rechts und hüpft nur an der Stufe auf den Tisch (wie `walkRight`), bis er getroffen ist oder vorbei.
      for (let i = 0; i < 300 && !has(p.events, 'hurt') && s.phase === 'playing' && midCol(s) < TABLE_1.to + 2; i++) {
        const b = s.player.body;
        p.step({ right: true, jump: s.player.grounded && s.grid.isSolid(Math.floor((b.x + b.w + 1) / TILE), Math.floor((b.y + b.h - 1) / TILE)) });
      }
      runs++;
      if (has(p.events, 'hurt')) { hits++; expect(s.player.helm, `nach ${wait} s`).toBe(false); }
    }
    expect(runs).toBe(12);
    expect(hits, 'getroffene Läufe von 12').toBeGreaterThanOrEqual(9);
  });
});

describe('Level 2-3: Kette (b) mit der Fähre (Review #1)', () => {
  it('die Fähre: Stein, waagerecht, Takt höchstens 3 s; über ihr und eine Spalte daneben drei Reihen frei, darüber die Gletscherwand bis ganz oben', () => {
    const f = L.platforms[FERRY]!;
    expect(f).toMatchObject({ axis: 'h', art: 'stein', cx: FERRY_GAP.from, cy: FLOOR });
    expect(FERRY_PERIOD).toBeLessThanOrEqual(3);
    for (let cx = FERRY_GAP.from; cx <= FERRY_GAP.to; cx++) {
      expect(cellAt(cx, FLOOR), `Lücke ${cx}`).toBe(Cell.Empty);
      for (let cy = FLOOR + 1; cy < L.height; cy++) expect(cellAt(cx, cy), `Wasser ${cx},${cy}`).toBe(Cell.Water);
    }
    for (let cx = TUNNEL.x0; cx <= TUNNEL.x1; cx++) {
      for (let cy = 0; cy <= TUNNEL.ceil; cy++) expect(solid(cx, cy), `Gletscherwand ${cx},${cy}`).toBe(true);
      for (let cy = TUNNEL.ceil + 1; cy < FLOOR; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('Takt und Bruchzeit: Gehen über eine Zelle samt einer Landung bleibt unter der Bruchzeit; von der Wende am Ufer bis zur Ankunft vergeht weniger, als drei Hüpfer tragen', () => {
    const f = L.platforms[FERRY]!;
    const cellWalk = (TILE + 10) / DEFAULT_TUNING.walkSpeed; // Körper 10 px breit
    expect(cellWalk + THIN_ICE_LANDING_LOAD).toBeLessThan(THIN_ICE_TIME);
    const oneWay = Math.abs(f.travel) / f.speed;
    expect(oneWay).toBeLessThanOrEqual(1.5);
    // Drei Landungen sind die sichere Zahl auf einer Zelle (die vierte bricht), ein Hüpfer dauert gemessen gut 0,45 s.
    expect(oneWay).toBeLessThan(3 * 0.45 + cellWalk);
  });

  it('wer auf dem Fels wartet, bis die Fähre umkehrt, und dann über die Kette geht, kommt mit, egal wann er ankommt; keine Zelle reißt bis zum Bruch', () => {
    for (let wait = 0; wait < FERRY_PERIOD; wait += 0.25) {
      const s = still();
      placePlayer(s, WAIT_B.from, FLOOR - 1);
      const p = play(s);
      p.step({}, 2 + Math.round(wait * 60));
      rideFerry(s, p);
      expect(has(p.events, 'death'), `nach ${wait} s`).toBe(false);
      expect(has(p.events, 'iceBreak'), `nach ${wait} s`).toBe(false);
      expect(maxCrack(s), `nach ${wait} s`).toBeLessThan(THIN_ICE_TIME - THIN_ICE_LANDING_LOAD);
    }
  });

  /** Ab der Wende der Fähre am Ufer: über die Kette an ihr Ende, dort `mode` (hüpfen oder stehen), bis die Fähre da ist, dann aufsteigen. */
  function waitOnChain(wait: number, mode: 'hop' | 'stand') {
    const s = still();
    placePlayer(s, WAIT_B.from, FLOOR - 1);
    const p = play(s);
    p.step({}, 2 + Math.round(wait * 60));
    const pl = s.platforms[FERRY]!;
    toEdge(s, p, WAIT_B.to);
    p.until({}, () => pl.dir < 0 && pl.x > (FERRY_GAP.from + Math.abs(pl.spec.travel) - 0.5) * TILE, 600); // Wende am Ufer
    goToX(s, p, (CHAIN_B.to + 0.5) * TILE);
    for (let i = 0; i < 300 && s.phase === 'playing' && pl.x > CHAIN_B.to * TILE + TILE + 4; i++) p.step({ jump: mode === 'hop' && s.player.grounded });
    p.until({}, () => s.player.grounded || s.phase !== 'playing', 60);
    if (s.phase === 'playing') jumpTo(s, p, () => platMid(pl), 10);
    return { s, p, on: s.phase === 'playing' && onPlat(s, pl) };
  }

  it('wer ab der Wende der Fähre auf der Kette hüpft, kommt mit; wer am Kettenende steht, bricht ein (jede Ankunftsphase)', () => {
    for (let wait = 0; wait < FERRY_PERIOD; wait += 0.5) {
      const hop = waitOnChain(wait, 'hop');
      expect(hop.on, `hüpfen nach ${wait} s`).toBe(true);
      expect(has(hop.p.events, 'death'), `hüpfen nach ${wait} s`).toBe(false);
      expect(count(hop.p.events, 'land'), `hüpfen nach ${wait} s: wirklich gehüpft`).toBeGreaterThanOrEqual(2);
      const stand = waitOnChain(wait, 'stand');
      expect(has(stand.p.events, 'iceBreak'), `stehen nach ${wait} s`).toBe(true);
      expect(has(stand.p.events, 'death'), `stehen nach ${wait} s`).toBe(true);
    }
  });

  it('ohne die Fähre kommt niemand über die Lücke: Sprünge aus dem Stand und mit Anlauf unter der Tunneldecke', () => {
    const without = variant({ noPlatform: FERRY });
    let tries = 0;
    for (const start of [WAIT_B.from, WAIT_B.to, CHAIN_B.to]) {
      for (const run of [0, 10, 20, 40]) {
        for (const hold of [8, 20, 40]) {
          const s = still(without);
          placePlayer(s, start, FLOOR - 1);
          const ev = runGame(s, [[{}, 2], [{ right: true }, run], [{ right: true, jump: true }, hold], [{ right: true }, 120]]);
          tries++;
          expect(has(ev, 'death') && midCol(s) < SHORE_B, `Start ${start}, Anlauf ${run}, halten ${hold}`).toBe(true);
        }
      }
    }
    expect(tries).toBe(36);
  });

  it('über die Gletscherwand kommt niemand an der Fähre vorbei: Sprung und Kraxeln an der Wand, mit Anlauf und mit Steigeisen', () => {
    let tries = 0, highest = Infinity;
    for (const opts of [{}, { special: 'crampons' as const }]) {
      for (const start of [CHECKPOINT.cx - 4, CHECKPOINT.cx, TUNNEL.x0 - 2, TUNNEL.x0 - 1]) {
        for (const run of [0, 12, 30, 60]) {
          for (const upAfter of [0, 6, 12]) {
            const s = still(L, opts);
            s.platforms = [];
            placePlayer(s, start, FLOOR - 1);
            const jumpPart: Script = upAfter > 0 ? [[{ right: true, jump: true }, upAfter]] : [];
            const sm = new InputSampler();
            for (const [input, n] of [[{}, 2], [{ right: true }, run], ...jumpPart, [{ right: true, up: true, jump: true }, 120], [{}, 20]] as Script) {
              for (let i = 0; i < n; i++) {
                stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                if (s.player.grounded) highest = Math.min(highest, feetRow(s));
              }
            }
            tries++;
          }
        }
      }
    }
    expect(tries).toBe(96);
    expect(highest, 'nie höher als der Boden gestanden').toBeGreaterThan(FLOOR - 0.5);
  });
});

describe('Level 2-3: Kette (c) in die Sackgasse im Eiskeller (Review #2)', () => {
  it('der Keller ist zwei Reihen hoch und nur durch das Loch zu erreichen; hinten die Sackgasse mit 12 Kacheln Fels', () => {
    for (let cx = CELLAR.x0; cx <= CELLAR.x1; cx++) {
      for (let cy = CELLAR.top; cy <= CELLAR.bottom; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
      expect(solid(cx, PLATEAU.feet), `Decke ${cx}`).toBe(cx < SHAFT.from || cx > SHAFT.to);
    }
    for (let cy = CELLAR.top; cy <= CELLAR.bottom; cy++) { expect(solid(CELLAR.x0 - 1, cy)).toBe(true); expect(solid(CELLAR.x1 + 1, cy)).toBe(true); }
    for (let cx = NOOK.from; cx <= NOOK.to; cx++) expect([Cell.Ground, Cell.Rock], `Boden ${cx}`).toContain(cellAt(cx, FLOOR));
    expect(NOOK.to - NOOK.from + 1).toBe(12);
  });

  /** Fällt durchs Loch in den Keller, geht hinein, holt Edelweiß 1 und kehrt `back` zurück bis unter das Loch. Gehen: alle 20 Bilder kurz loslassen. */
  function deadEnd(back: 'walk' | 'run', pause = 0) {
    const s = still();
    placePlayer(s, SHAFT.from, FLOOR - 1);
    const p = play(s);
    p.step({}, 10);
    for (let i = 0; i < 400 && midCol(s) < NOOK.from + 2 && s.phase === 'playing'; i++) p.step({ right: i % 20 !== 19 });
    const afterIn = maxCrack(s);
    goTo(s, p, NOOK.to);
    p.step({}, 10);
    let paused = false;
    for (let i = 0; i < 400 && midCol(s) > WAIT_C.from + 1 && s.phase === 'playing'; i++) {
      if (pause > 0 && !paused && midX(s) <= (CHAIN_C.from + 2) * TILE) { p.step({}, pause); paused = true; continue; }
      p.step({ left: back === 'run' || i % 20 !== 19 });
    }
    p.step({}, 40);
    return { s, p, afterIn };
  }

  it('hinein geht man aus dem Stand im Gehen, die Kette hält; zurück im Gehen bricht sie hinter Kraxel weg', () => {
    const { s, p, afterIn } = deadEnd('walk');
    expect(afterIn, 'nach dem Hinweg').toBeGreaterThan(0.2);
    expect(afterIn).toBeLessThan(THIN_ICE_TIME - 0.15);
    expect(count(p.events, 'iceBreak'), 'zurück im Gehen bricht die Kette').toBeGreaterThanOrEqual(1);
    expect(standsAt(s, FLOOR) && midCol(s) < CHAIN_C.from, 'gerade noch zurück auf den Fels').toBe(true);
  });

  it('zurück im Rennen (Anlauf in der Sackgasse) bleibt die Kette heil', () => {
    const { s, p } = deadEnd('run');
    expect(has(p.events, 'iceBreak')).toBe(false);
    expect(maxCrack(s)).toBeLessThan(THIN_ICE_TIME);
    expect(standsAt(s, FLOOR) && midCol(s) < CHAIN_C.from).toBe(true);
  });

  it('wer zurück im Gehen auf der Kette kurz zögert, fällt ins Eiswasser; auf dem Hinweg trägt dieselbe Pause noch', () => {
    const back = deadEnd('walk', 12);
    expect(has(back.p.events, 'death'), 'Pause auf dem Rückweg').toBe(true);
    const s = still();
    placePlayer(s, SHAFT.from, FLOOR - 1);
    const p = play(s);
    p.step({}, 10);
    let paused = false;
    for (let i = 0; i < 400 && midCol(s) < NOOK.from + 2 && s.phase === 'playing'; i++) {
      if (!paused && midX(s) >= (CHAIN_C.to - 1) * TILE) { p.step({}, 12); paused = true; continue; }
      p.step({ right: i % 20 !== 19 });
    }
    expect(has(p.events, 'death'), 'Pause auf dem Hinweg').toBe(false);
  });

  it('aus dem Keller kommt man durch das Loch wieder hinauf, nach links und nach rechts', () => {
    for (const [dir, side] of [[{ left: true }, SHAFT.from - 1], [{ right: true }, SHAFT.to + 1]] as const) {
      const s = still();
      placePlayer(s, side === SHAFT.from - 1 ? SHAFT.from : SHAFT.to, FLOOR - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 12], [{ ...dir, jump: true }, 20], [dir, 10], [{}, 30]]);
      expect(standsAt(s, PLATEAU.feet), JSON.stringify(dir)).toBe(true);
    }
  });
});

describe('Level 2-3: Edelweiß 1 in der Tasche unter dem Eiskeller', () => {
  it('die Tasche liegt unter dem Felsblock im Boden der Sackgasse, sonst rundum Fels; daneben das Eiswasser der Kette, durch Fels getrennt', () => {
    expect(edelweiss(0)).toMatchObject({ cx: POCKET.x1, cy: POCKET.row });
    for (let cx = POCKET.x0 - 1; cx <= POCKET.x1 + 1; cx++) {
      expect(solid(cx, POCKET.row + 1), `Boden ${cx}`).toBe(true);
      const inside = cx >= POCKET.x0 && cx <= POCKET.x1;
      expect(solid(cx, POCKET.row), `Tasche ${cx}`).toBe(!inside);
      if (cx !== LID.cx) expect(solid(cx, FLOOR), `Decke ${cx}`).toBe(true);
    }
    for (let cx = CHAIN_C.to + 1; cx < POCKET.x0; cx++) expect(cellAt(cx, POCKET.row), `Fels zwischen Wasser und Tasche ${cx}`).toBe(Cell.Ground);
  });

  it('Stampfen auf den Felsblock öffnet die Tasche: Edelweiß 1 holen und wieder hinauf in die Sackgasse', () => {
    for (const opts of [{}, { helm: true }]) {
      const s = still(L, opts);
      placePlayer(s, LID.cx, FLOOR - 1);
      const p = play(s);
      p.step({}, 2);
      p.step({ jump: true }, 6);
      p.step({ down: true }, 1);
      p.step({}, 40);
      expect(p.events, JSON.stringify(opts)).toContainEqual({ type: 'rockBreak', ...LID });
      goTo(s, p, POCKET.x1);
      expect(s.session.edelweiss[0], JSON.stringify(opts)).toBe(true);
      goTo(s, p, LID.cx);
      runGame(s, [[{ jump: true }, 10], [{ left: true, jump: true }, 10], [{ left: true }, 8], [{}, 20]]);
      expect(standsAt(s, FLOOR), `${JSON.stringify(opts)}: wieder in der Sackgasse`).toBe(true);
    }
  });

  it('ohne Stampfen bleibt Edelweiß 1 in der Tasche: Gehen, Springen und Kopfstöße mit und ohne Helm', () => {
    for (const opts of [{}, { helm: true }]) {
      for (const dir of [{}, { left: true }, { right: true }]) {
        for (let cx = LID.cx - 2; cx <= POCKET.x1 + 2; cx++) {
          const s = still(L, opts);
          placePlayer(s, cx, FLOOR - 1);
          runGame(s, [[{}, 2], [{ ...dir, jump: true }, 20], [dir, 30], [{ ...dir, jump: true }, 20], [dir, 30]]);
          expect(s.session.edelweiss[0], `${cx} ${JSON.stringify(dir)} ${JSON.stringify(opts)}`).toBe(false);
        }
      }
    }
  });
});

describe('Level 2-3: Edelweiß 2 auf dem Serac', () => {
  it('der Serac schwebt über der Hochfläche: 6 Kacheln hoch über dem Boden, darunter zwei Reihen Durchgang; ringsum 6 Spalten nichts zum Steigen', () => {
    for (let cx = SERAC.x0; cx <= SERAC.x1; cx++) {
      for (let cy = SERAC.top; cy <= SERAC.bottom; cy++) expect(solid(cx, cy), `Serac ${cx},${cy}`).toBe(true);
      expect(solid(cx, SERAC.top - 1)).toBe(false);
      for (let cy = SERAC.bottom + 1; cy < PLATEAU.feet; cy++) expect(solid(cx, cy), `Durchgang ${cx},${cy}`).toBe(false);
    }
    expect(PLATEAU.feet - SERAC.top).toBe(6);
    expect(edelweiss(1)).toMatchObject({ cx: SERAC.x0 + 1, cy: SERAC.top - 1 });
    for (let cx = SERAC.x0 - 6; cx <= SERAC.x1 + 6; cx++) {
      if (cx >= SERAC.x0 && cx <= SERAC.x1) continue;
      expect(solid(cx, PLATEAU.feet), `Boden ${cx}`).toBe(true);
      for (let cy = 0; cy < PLATEAU.feet; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('mit Kraxeln aus dem Stand immer zu schaffen, von links und rechts, egal wann oben gedrückt wird', () => {
    for (const side of [-1, 1] as const) {
      for (const upAfter of [0, 6, 12, 20]) {
        const s = still();
        placePlayer(s, side < 0 ? SERAC.x0 - 1 : SERAC.x1 + 1, PLATEAU.feet - 1);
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
            placePlayer(s, side < 0 ? SERAC.x0 - 1 - back : SERAC.x1 + 1 + back, PLATEAU.feet - 1);
            runGame(s, [[{}, 2], [dir, run], [{ ...dir, jump: true }, hold], [dir, 80]]);
            tries++;
            expect(s.session.edelweiss[1], `Seite ${side}, ${back} zurück, Anlauf ${run}, halten ${hold}`).toBe(false);
          }
        }
      }
    }
    for (let cx = SERAC.x0; cx <= SERAC.x1; cx++) {
      const s = still();
      placePlayer(s, cx, PLATEAU.feet - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 30], [{}, 40]]);
      expect(s.session.edelweiss[1], `von unten ${cx}`).toBe(false);
    }
    expect(tries).toBe(120);
  });
});

describe('Level 2-3: Edelweiß 3 über der versteckten Kiste', () => {
  function revealHidden() {
    const s = still();
    placePlayer(s, HIDDEN.cx, HIGH.feet - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ jump: true }, 8);
    p.step({}, 60);
    return { s, p };
  }

  it('die Kiste schwebt drei Reihen über dem Hochufer, Edelweiß 3 fünf Reihen darüber; ringsum 6 Spalten nichts Festes; ein Hinweis-Kristall darunter', () => {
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

describe('Level 2-3: freie Pinguine auf Eis', () => {
  it('zwei Pinguine stehen frei auf Eistischen (Eis, eine Kachel hoch, Kanten auf beiden Seiten), einer in einer Mulde', () => {
    const list = spawns('penguin');
    for (const t of TABLES) {
      const on = list.filter((e) => e.cx >= t.from && e.cx <= t.to);
      expect(on.length, `Tisch ${t.from}`).toBe(1);
      expect(on[0]!.cy).toBe(t.feet - 1);
      for (let cx = t.from; cx <= t.to; cx++) expect(cellAt(cx, t.feet), `Tisch ${t.from}: Eis ${cx}`).toBe(Cell.Ice);
    }
    const inTrough = list.filter((e) => e.cx >= TROUGH.from && e.cx <= TROUGH.to);
    expect(inTrough.length).toBe(1);
    expect(inTrough[0]!.cy).toBe(TROUGH.rim);
    for (let cx = TROUGH.from; cx <= TROUGH.to; cx++) expect(cellAt(cx, TROUGH.rim + 1)).toBe(Cell.Ice);
    for (const wx of [TROUGH.from - 1, TROUGH.to + 1]) expect(solid(wx, TROUGH.rim) && !solid(wx, TROUGH.rim - 1)).toBe(true);
  });

  it('Pinguin 2: der Eisboden reicht von Grube C bis zum Tisch; Pinguin 2 bleibt 20 s auf seinem Tisch, solange Kraxel fern ist', () => {
    for (let cx = ICE_C.from; cx <= ICE_C.to; cx++) expect(cellAt(cx, FLOOR), `Eis ${cx}`).toBe(Cell.Ice);
    expect(ICE_C.from).toBe(PIT_C.to + 1);
    const s = createGame(L);
    placePlayer(s, PIT_C.from - 4, FLOOR - 1);
    const p = play(s, 512, true);
    const e = penguinOn(s, TABLE_2);
    for (let i = 0; i < 20 * 60; i++) {
      p.step({});
      expect(e.body.x >= TABLE_2.from * TILE - 1 && e.body.x + e.body.w <= (TABLE_2.to + 1) * TILE + 1, `nach ${i} Schritten`).toBe(true);
    }
    expect(e.active).toBe(true);
  });

  it('Pinguin 2: wer über Grube C springt, auf dem Eis bremst und über den Pinguin springt, wird nicht getroffen; er rutscht in Grube C', () => {
    for (const wait of [0, 0.5, 1, 2, 3]) {
      for (const viewW of [256, 416, 512]) {
        const s = createGame(L);
        placePlayer(s, PIT_C.from - 3, FLOOR - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + Math.round(wait * 60));
        hopOver(s, p, PIT_C, 0);
        const e = penguinOn(s, { from: PIT_C.to, to: TABLE_2.to });
        const view = slideInView(s, p, viewW);
        dodge(s, p, e, (ICE_C.from + 2.5) * TILE, 1200, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'death'), name).toBe(false);
      }
    }
  });
});

describe('Level 2-3: Bremsstelle auf dem Eisschelf und Steinlift', () => {
  const levelPx = { w: L.width * TILE, h: L.height * TILE };
  it('6 Kacheln Eis vor der Schlucht, davor Fels; die Schlucht ist 9 breit, das Hochufer 5 Kacheln höher mit einer Felslippe; der Lift fährt in 4 s auf und ab', () => {
    for (let cx = SHELF.from; cx <= SHELF.to; cx++) expect(cellAt(cx, FLOOR), `Eis ${cx}`).toBe(Cell.Ice);
    expect(cellAt(SHELF.from - 1, FLOOR)).toBe(Cell.Ground);
    expect(iceBefore(CHASM.from)).toBe(6);
    for (let cx = CHASM.from; cx <= CHASM.to; cx++) expect(surface(cx), `Schlucht ${cx}`).toBe(L.height);
    expect(surface(HIGH.from)).toBe(HIGH.feet);
    expect(FLOOR - HIGH.feet).toBe(5);
    expect(solid(LIP.cx, LIP.cy) && !solid(LIP.cx, LIP.cy + 1) && LIP.cx === CHASM.to && LIP.cy === HIGH.feet, 'Lippe').toBe(true);
    const lift = L.platforms[LIFT]!;
    expect(lift).toMatchObject({ axis: 'v', art: 'stein', cy: FLOOR, travel: HIGH.feet - FLOOR, cx: CHASM.from + 2 });
    expect(CHASM.to - (lift.cx + lift.width - 1)).toBe(3);
    expect((2 * Math.abs(lift.travel)) / lift.speed).toBeLessThanOrEqual(4);
  });

  /** Rennt vom Fels vor dem Schelf los (echte Kamera, 256 px); `react` ab dem Betreten des Eises: gegenlenken oder loslassen. Ohne Lift. */
  function shelfRun(react: 'brake' | 'release', delay = 0) {
    const s = still(variant({ noPlatform: LIFT }));
    placePlayer(s, RUN_UP.from, FLOOR - 1);
    const view = { w: 256, h: VIEW_H };
    const cam = createCamera(s.player, view, levelPx);
    const sm = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, onIceAt = -1, iceVx = 0;
    for (let f = 0; f < 600 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && CHASM.from * TILE < cam.x + view.w) seen = midX(s) / TILE;
      if (onIceAt < 0 && s.player.grounded && midX(s) >= SHELF.from * TILE) { onIceAt = f; iceVx = b.vx; }
      let input: Partial<Held> = { right: true };
      if (onIceAt >= 0 && f >= onIceAt + delay) input = react === 'brake' ? (b.vx > 0 ? { left: true } : {}) : {};
      events.push(...stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (onIceAt >= 0 && s.player.grounded && Math.abs(b.vx) < 1 && f > onIceAt + 30) break;
    }
    return { s, events, seen, iceVx };
  }

  it('die Schlucht ist hochkant schon vom Fels vor dem Eis zu sehen', () => {
    const { seen } = shelfRun('brake');
    expect(seen).toBeGreaterThan(0);
    expect(seen).toBeLessThan(SHELF.from);
  });

  it('wer mit Renntempo aufs Eis kommt, muss bremsen: gegenlenken (auch nach 0,3 s) hält ihn auf dem Schelf, Loslassen bis 0,2 s gerade noch an der Kante, späteres Loslassen und Weiterlaufen nicht', () => {
    const onShelf = (s: GameState) => s.player.grounded && midX(s) > SHELF.from * TILE && midX(s) < CHASM.from * TILE + 4;
    for (const delay of [0, 18]) {
      const { s, events, iceVx } = shelfRun('brake', delay);
      expect(iceVx, 'volles Renntempo beim Betreten des Eises').toBeGreaterThan(DEFAULT_TUNING.runSpeed - 1);
      expect(has(events, 'death'), `gegenlenken nach ${delay}`).toBe(false);
      expect(onShelf(s), `auf dem Schelf nach ${delay}`).toBe(true);
      if (delay === 0) expect(midX(s), 'sofort gegengelenkt: mit Abstand zur Kante').toBeLessThan(CHASM.from * TILE - 8);
    }
    const now = shelfRun('release', 0);
    expect(has(now.events, 'death'), 'sofort loslassen').toBe(false);
    expect(onShelf(now.s) && midX(now.s) > (CHASM.from - 0.5) * TILE, 'sofort loslassen: erst an der Kante (Gnade der Eiskante)').toBe(true);
    expect(has(shelfRun('release', 12).events, 'death'), 'bis 0,2 s spät losgelassen: die Kante hält noch').toBe(false);
    expect(has(shelfRun('release', 18).events, 'death'), '0,3 s zu spät losgelassen').toBe(true);
    expect(has(shelfRun('brake', 600).events, 'death'), 'gar nicht gebremst').toBe(true);
  });

  it('auf dem Schelf an der Kante bremsen, warten, aufsteigen und oben aufs Hochufer, egal wann Kraxel ankommt', () => {
    const lift = L.platforms[LIFT]!;
    const period = (2 * Math.abs(lift.travel)) / lift.speed;
    for (let wait = 0; wait < period; wait += 0.4) {
      const s = still();
      placePlayer(s, SHELF.from - 3, FLOOR - 1);
      const p = play(s);
      p.step({}, 2 + Math.round(wait * 60));
      p.until({ right: true }, () => midX(s) >= SHELF.from * TILE, 120); // mit Schwung aufs Eis
      boardLift(s, p);
      leaveLift(s, p);
      expect(has(p.events, 'death'), `nach ${wait} s`).toBe(false);
    }
  });

  it('ohne den Lift kommt niemand vom Schelf aufs Hochufer, auch nicht mit Anlauf, Kraxeln oder Steigeisen', () => {
    const without = variant({ noPlatform: LIFT });
    let tries = 0;
    for (const start of [RUN_UP.from, SHELF.from - 3, SHELF.from, SHELF.to - 2, SHELF.to]) {
      for (const run of [0, 8, 16, 30, 60]) {
        for (const opts of [{}, { special: 'crampons' as const }]) {
          const s = still(without, opts);
          placePlayer(s, start, FLOOR - 1);
          let up = false;
          const sm = new InputSampler();
          for (const [input, n] of [[{}, 2], [{ right: true }, run], [{ right: true, jump: true }, 40], [{ right: true, up: true, jump: true }, 150], [{}, 20]] as Script) {
            for (let k = 0; k < n; k++) {
              stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
              up ||= standsAt(s, HIGH.feet);
            }
          }
          tries++;
          expect(up, `Start ${start}, Anlauf ${run}, ${JSON.stringify(opts)}`).toBe(false);
        }
      }
    }
    expect(tries).toBe(50);
  });
});

describe('Level 2-3: Gruben', () => {
  it('die Gruben laut Raster: zwei Wassergruben (3, 2), die drei Ketten, Fährlücke und Liftschlucht; die Ränder der Sprunggruben gleich hoch', () => {
    expect(pits()).toEqual(PITS);
    expect(JUMP_PITS.map((p) => p.to - p.from + 1)).toEqual([3, 2]);
    for (const pit of JUMP_PITS) {
      expect(surface(pit.from - 1), nameOf(pit)).toBe(FLOOR);
      expect(surface(pit.to + 1), nameOf(pit)).toBe(FLOOR);
      for (let cx = pit.from; cx <= pit.to; cx++) expect(cellAt(cx, FLOOR + 1), `${nameOf(pit)}: Eiswasser`).toBe(Cell.Water);
    }
  });

  it('Eis-Regel: vor keiner Grube liegen mehr als 6 Eiskacheln; nur vor der Liftschlucht liegt Eis', () => {
    for (const pit of PITS) expect(iceBefore(pit.from), nameOf(pit)).toBeLessThanOrEqual(6);
    expect(PITS.filter((p) => iceBefore(p.from) > 0)).toEqual([CHASM]);
  });

  it('jede Sprunggrube ist mit Renntempo überspringbar und geht auch aus dem Stand von der Kante', () => {
    for (const pit of JUMP_PITS) {
      const s = still();
      placePlayer(s, runUp(pit, 10), FLOOR - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => s.player.body.x + s.player.body.w >= pit.from * TILE - 2, 300);
      p.step({ right: true, jump: true }, 40);
      p.until({}, () => s.player.grounded, 200);
      expect(has(p.events, 'death'), `${nameOf(pit)} mit Anlauf`).toBe(false);
      expect(s.player.grounded && midX(s) > (pit.to + 1) * TILE, `${nameOf(pit)} mit Anlauf`).toBe(true);
    }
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

  it('kein Gegner steht direkt an einer Landestelle (3 Kacheln hinter Gruben, Mulde, Fährufer und Liftufer)', () => {
    for (const o of [...OBSTACLES, { from: FERRY_GAP.from, to: SHORE_B - 1, kind: 'Fähre' }, { from: CHASM.from, to: CHASM.to, kind: 'Schlucht' }]) {
      const close = spawns('penguin').filter((e) => e.cx > o.to && e.cx <= o.to + 3);
      expect(close, nameOf(o)).toEqual([]);
    }
  });

  it('Pinguine nehmen niemandem die Landung, mit echter Kamera und wartendem Spieler (Sprunggruben und Mulde, hochkant und quer)', () => {
    const levelPx = { w: L.width * TILE, h: L.height * TILE };
    function tryJump(o: (typeof OBSTACLES)[number], viewW: number, mode: 'run' | 'stand', wait: number) {
      const s = createGame(L);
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
      for (let i = 0; i < 6; i++) step({});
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

describe('Level 2-3: Kamera', () => {
  /**
   * Geht Kraxel mit der echten Kamera (Bildbreite `w`) an die Stelle (cx, cy) und bleibt stehen; der Anlauf beginnt bis zu 4 Kacheln davor,
   * soweit der Boden eben und frei ist. Liegt die Zelle (tx, ty) dann im Bild und unter der Info-Leiste (12 px)?
   */
  function inView(cx: number, cy: number, tx: number, ty: number, w: number, minPx = TILE): boolean {
    let back = 0;
    while (back < 4) {
      const c = cx - (back + 1);
      if (!solid(c, cy + 1) || solid(c, cy) || solid(c, cy - 1)) break;
      back++;
    }
    expect(back, `Anlauf vor Spalte ${cx}`).toBeGreaterThanOrEqual(1);
    const s = still();
    s.platforms = [];
    placePlayer(s, cx - back, cy);
    const p = play(s, w, true);
    p.step({}, 5);
    goTo(s, p, cx);
    p.step({}, 120);
    expect(Math.abs(midX(s) - (cx + 0.5) * TILE), `Kraxel steht an Spalte ${cx}`).toBeLessThanOrEqual(2);
    const x = tx * TILE, y = ty * TILE, c = p.cam;
    return x >= c.x && x + TILE <= c.x + w && y >= c.y + 12 && y + minPx <= c.y + VIEW_H;
  }

  it('von jeder Absprungstelle ist die Landestelle zu sehen (hochkant), auch die Stufen hinab', () => {
    for (const o of OBSTACLES) expect(inView(o.from - 1, o.feet - 1, o.to + 2, o.feet, 256, TILE / 2), nameOf(o)).toBe(true);
    expect(inView(TABLE_1.to, TABLE_1.feet - 1, TABLE_1.to + 2, FLOOR, 256, TILE / 2), 'vom Tisch hinab').toBe(true);
    expect(inView(PLATEAU.to, PLATEAU.feet - 1, PLATEAU.to + 2, FLOOR, 256, TILE / 2), 'von der Hochfläche hinab').toBe(true);
    expect(inView(SHAFT.from - 1, PLATEAU.feet - 1, SHAFT.to + 2, PLATEAU.feet, 256, TILE / 2), 'über das Kellerloch').toBe(true);
  });

  it('zeigt Edelweiß 1 von der Hochfläche neben dem Loch und Edelweiß 2 vom Boden am Serac, hochkant und quer', () => {
    for (const w of [256, 416]) {
      expect(inView(SERAC.x0 - 2, PLATEAU.feet - 1, edelweiss(1).cx, edelweiss(1).cy, w), `E2, Bild ${w}`).toBe(true);
    }
    expect(inView(NOOK.from + 2, FLOOR - 1, edelweiss(0).cx, edelweiss(0).cy, 256), 'E1 aus der Sackgasse').toBe(true);
  });

  // Die freien Pinguine: In den Technik-Tests (Kette (a), Pinguin 2) liegt jeder Pinguin ganz im Bild, wenn er zu rutschen beginnt.
  it('vom Warteplatz ist der Pinguin auf der linken Tischhälfte zu sehen, und vom Mulden-Rand die ganze Mulde (hochkant)', () => {
    for (let cx = TABLE_1.from; cx <= TABLE_1.from + 2; cx++) expect(inView(WAIT_A.to, FLOOR - 1, cx, TABLE_1.feet - 1, 256), `Tisch 1, ${cx}`).toBe(true);
    for (let cx = TROUGH.from; cx <= TROUGH.to; cx++) expect(inView(TROUGH.from - 1, TROUGH.rim - 1, cx, TROUGH.rim, 256), `Mulde, ${cx}`).toBe(true);
  });

  it('vom Warteplatz der Fähre sieht man die ganze Fährlücke und das Ufer, von der Schelfkante den Lift unten und oben und die Lippe des Hochufers (hochkant)', () => {
    for (let cx = FERRY_GAP.from; cx <= FERRY_GAP.from + 3; cx++) expect(inView(WAIT_B.to, FLOOR - 1, cx, FLOOR, 256), `Fähre vor dem Warteplatz, ${cx}`).toBe(true);
    const lift = L.platforms[LIFT]!;
    for (const cy of [lift.cy, lift.cy + lift.travel]) expect(inView(SHELF.to, FLOOR - 1, lift.cx + 1, cy, 256), `Lift in Reihe ${cy}`).toBe(true);
    expect(inView(SHELF.to, FLOOR - 1, LIP.cx, LIP.cy, 256), 'die Lippe des Hochufers').toBe(true);
  });
});

describe('Level 2-3: natürlicher Spieler', () => {
  // Er hält rechts und springt voll, sobald ein Hindernis 0,5–3 Kacheln vor ihm liegt (auch dünnes Eis); er wartet nicht, kraxelt nicht und
  // reagiert nicht auf Gegner. Jede Variante endet an einer der erlaubten, einzeln begründeten Stellen (erlaubte Menge, keine Karte):
  /** Prüft, dass jeder Ausgang erlaubt ist und mindestens `minZiel` Varianten am Ziel enden. */
  function expectOutcomes(got: Record<string, string>, erlaubt: string[], minZiel = 0): void {
    for (const [key, ende] of Object.entries(got)) expect(erlaubt, key).toContain(ende);
    expect(Object.values(got).filter((v) => v === 'ziel').length, 'Varianten am Ziel').toBeGreaterThanOrEqual(minZiel);
  }
  /** Ordnet ein Ende der Stelle zu, an der es passiert ist. */
  const where = (kachel: number) => {
    if (kachel >= PIT_A.from - 1 && kachel < WAIT_A.from) return nameOf(PIT_A);
    if (kachel >= WAIT_A.from && kachel <= TABLE_1.to + 1) return 'Kette (a)';
    if (kachel >= CELLAR.x0 && kachel <= CELLAR.x1 + 1) return 'Keller';
    if (kachel >= WAIT_B.from && kachel <= SHORE_B) return 'Fähre';
    if (kachel >= PIT_C.from - 1 && kachel <= TABLE_2.to + 1) return 'Pinguin 2';
    if (kachel >= SHELF.from && kachel <= CHASM.to + 1) return 'Schlucht';
    if (kachel >= TROUGH.from - 1 && kachel <= TROUGH.to + 1) return 'Mulde';
    return `unbekannt bei ${kachel.toFixed(1)}`;
  };
  function results(l: LevelData, viewW: number): Record<string, string> {
    const got: Record<string, string> = {};
    for (const walk of [false, true]) {
      for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const r = natuerlicherSpieler(l, trigger, walk, viewW, 4000);
        got[`${walk ? 'gehen' : 'rennen'} ${trigger}`] = r.ende === 'ziel' || r.ende === 'falscherAusgang' ? r.ende : `${r.ende === 'tod' ? '' : 'zeit '}${where(r.kachel)}`.trim();
      }
    }
    return got;
  }

  // Ab P:
  // - Grube A (23–25, 3 breit, auf Fels): Wer im Gehen 1,5–3 Kacheln vor der Kante abspringt, springt zu kurz (ein Sprung aus dem Gehen
  //   trägt etwa 4,2 Kacheln). Die Grube ist vom Eisfleck davor voll zu sehen; wer an der Kante springt, kommt hinüber (Test „Gruben“).
  // - Kette (a): Pinguin 1 rutscht vom Tisch über die Kette in ihn hinein. Er ist im Bild, wenn er ansetzt, und wer auf dem Warteplatz
  //   stehen bleibt und springt, überlebt (Test „Technik“).
  // - Keller: Wer über das Loch in der Hochfläche nicht springt, fällt in den Keller und bleibt vor dem Ende der Sackgasse stehen
  //   (Zeitüberschreitung, kein Tod).
  // - Fähre: Er springt am Kettenende ins Wasser, wenn die Fähre nicht da ist. Sie ist vom Warteplatz zu sehen (Kamera-Test).
  // - Pinguin 2 und Schlucht: wie ab dem Steinmännchen.
  const ERLAUBT_P = [nameOf(PIT_A), 'Kette (a)', 'zeit Keller', 'Fähre', 'Pinguin 2', 'Schlucht', 'ziel'];
  for (const viewW of [256, 416, 512]) {
    it(`ab P: endet an einer begründeten Stelle (Bild ${viewW})`, () => {
      expectOutcomes(results(L, viewW), ERLAUBT_P);
    });
  }

  // Ab dem Steinmännchen: Die Fähre ist der erste Prüfstein. Wer zufällig im richtigen Moment ankommt, fährt mit; dann warten Pinguin 2
  // (rutscht auf dem Eis heran, vom Landeplatz hinter Grube C ganz zu sehen) und die Liftschlucht (Lift sichtbar, Warten ist die Technik).
  const ERLAUBT_S = ['Fähre', 'Pinguin 2', 'Schlucht', 'Mulde', 'ziel'];
  for (const viewW of [256, 512]) {
    it(`ab dem Steinmännchen: endet an der Fähre, bei Pinguin 2, in der Schlucht oder zufällig am Ziel (Bild ${viewW})`, () => {
      expectOutcomes(results(variant({ start: [CHECKPOINT.cx + 1, FLOOR - 1] }), viewW), ERLAUBT_S);
    });
  }

  // Ab dem Hochufer: rennend immer zum Gipfelkreuz.
  // - Mulde (190–192): Wer im Gehen mit 2 oder 3 Kacheln Auslöse-Entfernung zu früh springt, landet beim Pinguin; die Mulde ist vom Rand
  //   ganz zu sehen (Kamera-Test) und der Pinguin rutscht vorher; wer am Rand springt, kommt hinüber (Landungs-Test).
  for (const viewW of [256, 512]) {
    it(`ab dem Hochufer: rennend immer zum Gipfelkreuz (Bild ${viewW})`, () => {
      const got = results(variant({ start: [HIGH.from + 3, HIGH.feet - 1] }), viewW);
      expectOutcomes(got, ['ziel', 'Mulde'], 10);
      for (const [key, ende] of Object.entries(got)) if (key.startsWith('rennen')) expect(ende, key).toBe('ziel');
    });
  }
});

describe('Level 2-3: Weg von P bis Z', () => {
  it('Review #3: wer am Steinmännchen ohne Helm und ohne Item neu startet, kommt ohne Kisten bis ins Ziel', () => {
    const s = calm(L, { special: 'crampons' });
    s.checkpoint = 0;
    respawn(s);
    s.enemies = [];
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    const p = play(s);
    p.step({}, 2);
    route.ferry(s, p);
    route.finish(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(has(p.events, 'death')).toBe(false);
  }, 30_000);

  for (const opts of [{}, { helm: true }]) {
    it(`ohne Gegner von P bis Z erreicht das Gipfelkreuz ${JSON.stringify(opts)}`, () => {
      const s = calm(L, opts);
      const p = play(s);
      p.step({}, 2);
      route.start(s, p);
      route.plateau(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.ferry(s, p);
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
      route.plateau(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.ferry(s, p);
      route.finish(s, p);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect(s.enemies.filter((e) => e.active).length, 'alle Pinguine waren wach').toBe(3);
      expect(s.enemies.filter((e) => !e.alive).length, 'beide freien Pinguine sind ins Eiswasser gerutscht').toBe(2);
      expect(count(p.events, 'penguinSlide'), 'und alle sind gerutscht').toBeGreaterThanOrEqual(3);
    }, 30_000);
  }
});

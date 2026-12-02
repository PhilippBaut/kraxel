// Level 2-4 „Frostgrat“: Aufbau, Pinguin 1 auf dem Eistisch, zwei Eiszapfen-Gassen auf Eis, die Kette aus dünnem Eis mit Pinguin 2, zwei
// Eiswasserspalten mit Polster und Lippe, Grat und Dach mit dem Steinmännchen, die Galerie über dem Dach, das lange Eis vor der Schlucht, die
// Kammer mit der Enzian-Kiste, die Eisstufen mit den Pinguinen 3 bis 5, Gruben, die drei Edelweiß, Kamera, der natürliche Spieler und der Weg von P bis Z.
// Alle Wege laufen über echte Eingabe-Skripte mit durchgehendem Eingabe-Takt, nichts wird zum Ziel teleportiert.
//
// Steigerung gegenüber den Nachbarn (Zählung aus den Level-Texten; „frei“ heißt: nicht in einer Mulde, der Pinguin kann Kraxel erreichen):
//
// | Level | Gegner                                         | Gruben (Breite)                                   | Pflicht-Techniken                                                   | Steinmännchen (P→S / S→Z) |
// |-------|------------------------------------------------|---------------------------------------------------|---------------------------------------------------------------------|---------------------------|
// | 1-4   | 12 (7 Käfer, 5 Schnecken, in Pferchen)         | 7: 3, 6, 12 (Platte), 6, 3, 3, 7                  | lange Sprünge mit Anlauf, Steinplatten, Enzian-Sprint               | 105/228: 104 / 121        |
// | 2-1   | 4 Pinguine (alle in Mulden), 2 Zapfen          | 4: 2, 2, 3, 2                                     | Eis laufen, Gruben nach Eis                                         | 100/216: 97 / 109         |
// | 2-2   | 3 Pinguine (alle in Mulden), 6 Zapfen          | 3: 2, 8 (Lift), 2                                 | Kraxeln (6), Steigeisenwand (8), Lift abpassen                      | 107/220: 104 / 106        |
// | 2-3   | 3 Pinguine (2 frei auf Eis, 1 in Mulde)        | 4: 3, 6 (Fähre), 2, 9 (Lift); dazu 3 Ketten D     | dünnes Eis queren, Fähre abpassen, über freie Pinguine springen,    | 100/210: 97 / 104         |
// |       |                                                |                                                   | auf Eis bis zum Stillstand bremsen, Lift abpassen                   |                           |
// | 2-4   | 5 Pinguine (alle frei auf Eis: 2 auf Tischen,  | 5: 3, 3, 3 (nach 13 Eis), Spalte 1 (3 + Polster   | über 5 freie Pinguine springen, auf Eis bremsen (Pinguin 1, Fall    | 127/236: 124 / 104        |
// |       | 3 auf Eisstufen), 6 Zapfen über Eis            | + 2), Spalte 2 (3 + Polster + 2); dazu 1 Kette D  | vom Dach aufs lange Eis vor der Schlucht, 3 Eisstufen, Kante vor    |                           |
// |       |                                                |                                                   | Spalte 2), 2 Zapfengassen auf Eis, dünnes Eis mit Pinguin, 2 Polster|                           |
// |       |                                                |                                                   | über Eiswasser zu einer Lippe 7 Kacheln hoch                        |                           |
//
// 2-4 ist das schwerste Level der Eiswelt: alle Pinguine stehen frei auf Eis und rutschen Kraxel entgegen, drei davon nacheinander auf
// Eisstufen, wo Kraxel selbst auf Eis steht (wer blind hinaufrennt, wird jedes Mal getroffen). Beide Zapfengassen liegen über Eis. Wer vom
// Dach aufs lange Eis fällt, muss vor der Schlucht bremsen oder springen. Es bleibt fair: jede Gefahr ist vorher im Bild, jede Pflichtstelle
// geht ohne Items und hat eine sichere Technik, und das Steinmännchen steht vor den tödlichsten Stellen (Schlucht, Eisstufen, Spalte 2).
// „Tödlichst“ heißt: Dort stirbt auch, wer die Technik kennt, am ehesten, weil er auf Eis bei vollem Tempo bremsen, abpassen oder einem
// freien Pinguin ausweichen muss. Der natürliche Spieler stirbt vor dem Steinmännchen öfter (Grube A, Spalte 1), aber das sind die
// Einführungen mit Anlauf auf Fels; die Begründung steht beim Test „genau ein Steinmännchen“.
import { describe, expect, it } from 'vitest';
import { STEP, TILE, VIEW_H } from '../config.ts';
import { createCamera, stepCamera } from '../core/camera.ts';
import { createGame, respawn, stepGame } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import { TileGrid } from '../core/grid.ts';
import { InputSampler } from '../core/input-frame.ts';
import { parseLevel, validateLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import { held, natuerlicherSpieler, placePlayer, runGame } from '../core/test-helpers.ts';
import type { Script } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held } from '../core/types.ts';
import { LEVELS } from './index.ts';
import {
  count, dodge, enemyMid, exitOf, expectOutcomes, feetRow, goTo, has, hopOver, jumpTo, levelKit, midCol, midX, nameOf, penguinOn, play,
  slideInView, standsAt, toEdge, walkRight,
} from './level-kit.ts';
import type { Opts, Play } from './level-kit.ts';

const L = parseLevel('2-4', LEVELS['2-4']);
const G = TileGrid.fromLevel(L);
const { cellAt, solid, calm, still, edelweiss, spawns, crates, rockAt, surface, pits, iceBefore, runUp, variant, inView } = levelKit(L, G);
const levelPx = { w: L.width * TILE, h: L.height * TILE };

// Stellen aus 2-4.txt als (Spalte, Reihe). „Füße“ meint die Reihe, auf deren Oberkante Kraxel steht.
const FLOOR = 19;                                           // Grundboden; Gruben und dünnes Eis liegen in dieser Reihe, Eiswasser darunter
const ICE_START = { from: 8, to: 12 };                      // Eisfleck am Start, endet auf Fels vor Grube A
const PIT_A = { from: 16, to: 18 };                         // Grube A (Eiswasser), in sie rutscht Pinguin 1
const WAIT_1 = { from: 19, to: 21 };                        // Fels hinter Grube A
const ICE_1 = { from: 22, to: 29 };                         // Eisboden vor Tisch 1: hier bremst man und lässt Pinguin 1 kommen
const WAIT_P1 = ICE_1.from + 3.5;                           // Warteplatz auf dem Eis (Spalte, Körpermitte)
const TABLE_1 = { from: 30, to: 34, feet: 18 };             // Eistisch mit Pinguin 1, eine Kachel höher
const NEST = { x0: 36, x1: 38, top: 13, bottom: 15 };      // schwebendes Felsnest, Edelweiß 1 zwischen zwei Felsblöcken
const NEST_ROCK = { cx: 37, cy: 15 };                       // unterer Felsblock, der obere liegt in Reihe 13
const TUNNEL_1 = { x0: 40, x1: 55, ceil: 15 };              // Gasse 1: Massiv Reihen 0–15, darunter drei Reihen frei, Boden Eis
const LANE_1 = [{ cx: 44, cy: 16 }, { cx: 48, cy: 16 }, { cx: 52, cy: 16 }];
const PIT_B = { from: 63, to: 65 };                         // Grube B (Eiswasser), in sie rutscht Pinguin 2
const WAIT_D = { from: 66, to: 68 };                        // Fels vor der Kette: Landeplatz und Warteplatz
const CHAIN = { from: 69, to: 73 };                         // Kette aus dünnem Eis
const TABLE_2 = { from: 74, to: 78, feet: 18 };             // Eistisch mit Pinguin 2, direkt hinter der Kette
const CREV_1 = { edge: 84, gapA: { from: 85, to: 87 }, pad: { from: 88, to: 89, cy: 17 }, gapB: { from: 90, to: 91 }, lip: { cx: 91, cy: 12 }, face: 92, feet: FLOOR, high: 12 };
const RIDGE = { from: 91, to: 115, feet: 12 };              // Grat, 7 Kacheln über dem Boden
const SERAC = { x0: 98, x1: 100, top: 6, bottom: 9 };      // schwebender Serac über dem Grat, Edelweiß 2 obenauf
const HIDDEN = { cx: 107, cy: 9 };                          // versteckte Kiste, Edelweiß 3 fünf Reihen darüber
const STEP_DOWN = { from: 116, to: 126, feet: 14 };        // Absatz zwei Kacheln unter dem Grat, darunter die Kammer
const CHAMBER = { x0: 116, x1: 125, top: 15 };              // Kammer unter dem Absatz (Reihen 15–19 frei), links die Gratwand
const DIP = { from: 116, to: 123, feet: 20 };               // Mulde der Kammer (Boden Reihe 20); rechts eine Felsstufe auf Eishöhe
const SILL = { from: 124, to: 125, feet: 19 };              // Felsstufe in der Kammer, von ihr geht es in den Eisgang
const PILLAR = { cx: 126, top: 14, bottom: 16 };            // Pfeiler am Ende des Absatzes; darunter der Durchgang (Reihen 17–18)
const ENZIAN = { cx: 121, cy: 17 };                         // Enzian-Kiste drei Reihen über dem Muldenboden
const SHELF = { from: 127, to: 134, feet: 17 };             // Dach über dem Eisgang, nur 2 Kacheln über dem langen Eis
const TUBE = { x0: 127, x1: 134, row: 18 };                 // Eisgang unter dem Dach (eine Reihe hoch), links in die Kammer offen
const GALLERY = { x0: 128, x1: 133, ceil: 14 };             // Massiv (Reihen 0–14) über dem Dach: dort ist über Kraxel nur 2 Reihen Platz;
                                                            // es endet eine Spalte vor dem Dachende, über der letzten Dachkachel ist frei
const CHECKPOINT = { cx: 127 };                             // Steinmännchen auf dem Dach, vor der Galerie und dem Fall aufs lange Eis
const LONG_ICE = { from: 126, to: 138 };                    // 13 Kacheln Eis bis zur Schlucht, die linken 9 im Durchgang und im Eisgang
const CHASM = { from: 139, to: 141 };                       // Schlucht (Eiswasser), in sie rutscht Pinguin 3
const LANDING = { from: 142, to: 143 };                     // Fels hinter der Schlucht
const STEP0_ICE = { from: 144, to: 147 };                   // Eis vor der ersten Stufe
const STEPS = [{ from: 148, to: 157, feet: 17 }, { from: 158, to: 167, feet: 15 }, { from: 168, to: 177, feet: 13 }]; // Eisstufen, je 2 hoch, Pinguin auf jeder
const PLATEAU = { from: 178, feet: 12 };                    // Hochfläche, eine Kachel über Stufe 3
const TUNNEL_2 = { x0: 191, x1: 206, ceil: 8 };             // Gasse 2: Massiv Reihen 0–8, darunter drei Reihen frei, Boden Eis
const LANE_2 = [{ cx: 195, cy: 9 }, { cx: 199, cy: 9 }, { cx: 203, cy: 9 }];
const ICE_2 = { from: 210, to: 213 };                       // Eis vor Spalte 2: hier bremst man an der Kante
const CREV_2 = { edge: 213, gapA: { from: 214, to: 216 }, pad: { from: 217, to: 218, cy: 10 }, gapB: { from: 219, to: 220 }, lip: { cx: 220, cy: 5 }, face: 221, feet: 12, high: 5 };
const SUMMIT = { from: 221, feet: 5 };
const GOAL = { cx: 231 };
const ICICLES = [...LANE_1, ...LANE_2];
const CREVS = [{ ...CREV_1, name: 'Spalte 1' }, { ...CREV_2, name: 'Spalte 2' }];
const JUMP_PITS = [PIT_A, PIT_B, CHASM];                    // Gruben ohne dünnes Eis und ohne Polster
const PITS = [PIT_A, PIT_B, CHAIN, CREV_1.gapA, CREV_1.gapB, CHASM, CREV_2.gapA, CREV_2.gapB];

/** Hindernisse, über die gesprungen wird, mit Absprunghöhe. */
const OBSTACLES = JUMP_PITS.map((p) => ({ ...p, kind: 'Grube', feet: FLOOR }));

/**
 * Springt aus dem Stand von der Kante `edge` aufs Polster: rechts und Sprung `hold` Bilder gehalten, danach rechts (und `extra`) halten, bis
 * Kraxel wieder steht. Mit `walk` geht er zwei Kacheln vorher los und springt an der Kante im Gehen.
 */
function padJump(s: GameState, p: Play, edge: number, o: { hold?: number; walk?: boolean; extra?: Partial<Held> } = {}): void {
  const hold = o.hold ?? 40;
  if (o.walk) {
    goTo(s, p, edge - 2);
    p.step({}, 10);
    p.until({ right: true }, () => s.player.body.x + s.player.body.w >= (edge + 1) * TILE - 2, 120);
  } else {
    toEdge(s, p, edge);
    p.step({}, 10);
  }
  for (let i = 0; i < 300 && s.phase === 'playing' && (i < hold + 5 || !s.player.grounded); i++) p.step({ right: true, ...(i < hold ? { jump: true } : {}), ...o.extra });
  p.step({}, 10);
}

/** Wartet am Fuß der Stufe `k`, bis ihr Pinguin weit rechts nach rechts watschelt, springt hinauf, bremst und lässt ihn kommen. */
function climbStep(s: GameState, p: Play, k: number, check?: () => void): void {
  const st = STEPS[k]!;
  const e = penguinOn(s, st);
  if (s.enemies.length > 0) expect(e, `Pinguin auf Stufe ${k + 1}`).toBeDefined();
  toEdge(s, p, st.from - 1);
  if (e) p.until({}, () => !e.alive || (enemyMid(e) >= (st.from + 8) * TILE && e.dir > 0), 900);
  jumpTo(s, p, () => (st.from + 1.5) * TILE);
  expect(standsAt(s, st.feet), `auf Stufe ${k + 1}`).toBe(true);
  if (e?.alive) dodge(s, p, e, (st.from + 1.5) * TILE, 1200, check);
}

// Abschnitte des Hauptwegs. Jeder beginnt dort, wo der vorige endet; zusammen ergeben sie den Weg von P bis Z.
const route = {
  /** Startwiese → über Grube A; auf dem Eis bremsen, Pinguin 1 kommen lassen und überspringen; über den Tisch durch Gasse 1 an Grube B. */
  start(s: GameState, p: Play, check?: () => void) {
    walkRight(s, p, PIT_A.from - 3);
    hopOver(s, p, PIT_A);
    expect(standsAt(s, FLOOR) && midCol(s) > WAIT_1.from, 'hinter Grube A').toBe(true);
    if (s.enemies.length > 0) { // ohne Gegner (`calm`) gibt es nichts zu überspringen
      const e = penguinOn(s, TABLE_1);
      expect(e, 'Pinguin 1 auf seinem Tisch').toBeDefined();
      dodge(s, p, e, WAIT_P1 * TILE, 1200, check);
      expect(e.alive, 'Pinguin 1 ist ins Eiswasser gerutscht').toBe(false);
    }
    walkRight(s, p, TUNNEL_1.x1 + 3);
    walkRight(s, p, PIT_B.from - 3);
  },
  /** Über Grube B; auf dem Fels Pinguin 2 kommen lassen und überspringen; über die Kette und den Tisch an die Kante von Spalte 1. */
  chain(s: GameState, p: Play, check?: () => void) {
    hopOver(s, p, PIT_B);
    expect(standsAt(s, FLOOR) && midCol(s) > WAIT_D.from, 'auf dem Warteplatz vor der Kette').toBe(true);
    if (s.enemies.length > 0) {
      const e = penguinOn(s, TABLE_2);
      expect(e, 'Pinguin 2 auf seinem Tisch').toBeDefined();
      dodge(s, p, e, (WAIT_D.to + 1) * TILE - 7, 1200, check);
      expect(e.alive, 'Pinguin 2 ist ins Eiswasser gerutscht').toBe(false);
    }
    walkRight(s, p, TABLE_2.to + 2);
    p.until({}, () => s.player.grounded, 60);
  },
  /** Übers Polster auf den Grat, über Grat und Absatz aufs Dach über dem Eisgang zum Steinmännchen. */
  ridge(s: GameState, p: Play) {
    padJump(s, p, CREV_1.edge, { walk: true });
    expect(standsAt(s, RIDGE.feet), 'auf dem Grat').toBe(true);
    walkRight(s, p, STEP_DOWN.from + 2);
    p.until({}, () => s.player.grounded, 60);
    p.until({ right: true }, () => standsAt(s, SHELF.feet), 240); // vom Absatz aufs Dach
    goTo(s, p, CHECKPOINT.cx);
    expect(standsAt(s, SHELF.feet), 'beim Steinmännchen').toBe(true);
  },
  /** An die Kante des Dachs, im Gehen hinab aufs lange Eis, bremsen, aus dem Stand über die Schlucht. */
  drop(s: GameState, p: Play) {
    toEdge(s, p, SHELF.to);
    p.until({ right: true }, () => !s.player.grounded, 60);
    p.until({}, () => s.player.grounded, 120);
    expect(standsAt(s, FLOOR), 'auf dem langen Eis').toBe(true);
    hopOver(s, p, CHASM);
    expect(standsAt(s, FLOOR) && midCol(s) > CHASM.to + 1, 'hinter der Schlucht').toBe(true);
  },
  /** Die drei Eisstufen: jeweils unten warten, hinauf, bremsen, den Pinguin überspringen. */
  steps(s: GameState, p: Play, check?: () => void) {
    for (let k = 0; k < 3; k++) climbStep(s, p, k, check);
  },
  /** Auf die Hochfläche, durch Gasse 2, an der Eiskante bremsen, übers Polster auf den Gipfel zum Gipfelkreuz. */
  finish(s: GameState, p: Play) {
    walkRight(s, p, PLATEAU.from + 1);
    walkRight(s, p, TUNNEL_2.x1 + 2);
    goTo(s, p, ICE_2.from - 1);
    padJump(s, p, CREV_2.edge);
    expect(standsAt(s, SUMMIT.feet), 'auf dem Gipfel').toBe(true);
    walkRight(s, p, L.width, 900);
  },
};

describe('Level 2-4: Aufbau', () => {
  it('ist gültig, heißt Frostgrat, spielt in Welt 2 und hat die Maße', () => {
    expect(validateLevel(L, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
    expect(L.name).toBe('Frostgrat');
    expect(L.world).toBe(2);
    expect(L.width).toBeGreaterThanOrEqual(200); expect(L.width).toBeLessThanOrEqual(240);
    expect(L.height).toBeGreaterThanOrEqual(14); expect(L.height).toBeLessThanOrEqual(24);
    expect(L.start).toEqual({ cx: 3, cy: FLOOR - 1 });
  });

  it('genau ein Steinmännchen bei 40–65 % der Breite, auf Fels vor Schlucht, Eisstufen und Spalte 2; das Gipfelkreuz am Ende', () => {
    const cps = spawns('checkpoint');
    expect(cps.length).toBe(1);
    expect(cps[0]!).toMatchObject({ cx: CHECKPOINT.cx, cy: SHELF.feet - 1 });
    expect(cellAt(CHECKPOINT.cx, SHELF.feet)).toBe(Cell.Ground);
    expect(cps[0]!.cx / L.width).toBeGreaterThanOrEqual(0.4); expect(cps[0]!.cx / L.width).toBeLessThanOrEqual(0.65);
    // Die tödlichsten Stellen sind die Steigerung der zweiten Hälfte, dort stirbt auch, wer die Technik kennt, am ehesten: der Fall vom Dach
    // aufs lange Eis vor der Schlucht (bei vollem Tempo bremsen oder springen), die Eisstufen (drei freie Pinguine nacheinander, Kraxel steht
    // selbst auf Eis, blind hinauf trifft es ihn jedes Mal) und Spalte 2 (Polster und Lippe hinter einer Eiskante, an der man bremsen muss).
    // Vor dem Steinmännchen stirbt der natürliche Spieler ab P zwar am häufigsten: an Grube A (nur Gehende, die zu früh abspringen) und an
    // Spalte 1 (die Hälfte der Rennenden). Das sind aber die Einführungen: Grube A ist eine einfache 3er-Grube auf Fels, und Spalte 1 ist
    // dasselbe Polster mit Lippe wie Spalte 2, nur mit Anlauf auf Fels statt Eis; Grube, Polster und Lippe sind von der Kante zu sehen.
    // Wer an der Steigerung scheitert, startet hinter den Einführungen neu.
    for (const x of [LONG_ICE.to, CHASM.from, STEPS[0]!.from, CREV_2.edge]) expect(cps[0]!.cx, `vor Spalte ${x}`).toBeLessThan(x);
    const goals = spawns('goal');
    expect(goals.length).toBe(1);
    expect(goals[0]!).toMatchObject({ cx: GOAL.cx, cy: SUMMIT.feet - 1 });
    expect(goals[0]!.cx).toBeGreaterThan(L.width - 10);
    expect(spawns('secretGoal')).toEqual([]);
  });

  it('fünf Pinguine (alle frei auf Eis), sechs Eiszapfen, eine Kette aus dünnem Eis, zwei Polster aus je zwei Zellen; keine Plattformen und keine anderen Gegner', () => {
    expect(spawns('penguin').length).toBe(5);
    expect(spawns('fallingRock').length).toBe(6);
    const thin = [...Array(L.width).keys()].filter((cx) => cellAt(cx, FLOOR) === Cell.ThinIce);
    expect(thin).toEqual([...Array(CHAIN.to - CHAIN.from + 1).keys()].map((i) => CHAIN.from + i));
    expect([...L.cells].filter((c) => c === Cell.ThinIce).length).toBe(thin.length);
    const pads = [...L.cells.keys()].filter((i) => L.cells[i] === Cell.LeafPad).map((i) => ({ cx: i % L.width, cy: Math.floor(i / L.width) }));
    expect(pads).toEqual([{ cx: CREV_2.pad.from, cy: CREV_2.pad.cy }, { cx: CREV_2.pad.to, cy: CREV_2.pad.cy }, { cx: CREV_1.pad.from, cy: CREV_1.pad.cy }, { cx: CREV_1.pad.to, cy: CREV_1.pad.cy }]);
    expect(L.platforms).toEqual([]);
    expect([...spawns('beetle'), ...spawns('snail'), ...spawns('boss')]).toEqual([]);
  });

  it('Einstieg auch über die Abkürzung aus 2-2: keine Helm- oder Steigeisen-Kiste, nur die Enzian-Kiste (frei wählbar); eine versteckte Kiste, zwei Felsblöcke, mindestens 30 Kristalle', () => {
    const items = [...L.crates.values()].filter((c) => c.kind === 'item');
    expect(items).toEqual([{ kind: 'item', item: 'enzian' }]);
    expect(crates('enzian')).toEqual([ENZIAN]);
    expect([...L.cells].filter((c) => c === Cell.HiddenCrate).length).toBe(1);
    expect(cellAt(HIDDEN.cx, HIDDEN.cy)).toBe(Cell.HiddenCrate);
    expect([...L.cells].filter((c) => c === Cell.Rock).length).toBe(2);
    expect(spawns('crystal').length).toBeGreaterThanOrEqual(30);
    // Ob es eine Pflicht-Steigeisenwand gibt, zeigt der Weg: „ohne Gegner von P bis Z {}“ (unten) kommt ohne jedes Item ins Ziel.
  });
});

describe('Level 2-4: Pinguin 1 auf dem Eistisch', () => {
  it('der Tisch ist eine Kachel höher als der Eisboden davor, aus Eis, mit Kanten auf beiden Seiten; Pinguin 1 bleibt 20 s darauf, solange Kraxel fern ist', () => {
    for (let cx = TABLE_1.from; cx <= TABLE_1.to; cx++) expect(cellAt(cx, TABLE_1.feet), `Eis ${cx}`).toBe(Cell.Ice);
    for (let cx = ICE_1.from; cx <= ICE_1.to; cx++) expect(cellAt(cx, FLOOR), `Eisboden ${cx}`).toBe(Cell.Ice);
    expect(solid(TABLE_1.from - 1, TABLE_1.feet)).toBe(false);
    expect(solid(TABLE_1.to + 1, TABLE_1.feet)).toBe(false);
    const s = createGame(L);
    placePlayer(s, PIT_A.from - 3, FLOOR - 1);
    const p = play(s, 512, true);
    const e = penguinOn(s, TABLE_1);
    for (let i = 0; i < 20 * 60; i++) {
      p.step({});
      expect(e.body.x >= TABLE_1.from * TILE - 1 && e.body.x + e.body.w <= (TABLE_1.to + 1) * TILE + 1, `nach ${i} Schritten`).toBe(true);
    }
    expect(e.active).toBe(true);
    expect(has(p.events, 'penguinSlide')).toBe(false);
  });

  it('Technik: über Grube A, aufs Eis, bremsen und Pinguin 1 überspringen; er rutscht in Grube A, egal wann Kraxel ankommt', () => {
    for (const wait of [0, 0.5, 1, 2, 3, 5]) {
      for (const viewW of [256, 416, 512]) {
        const s = createGame(L);
        placePlayer(s, PIT_A.from - 3, FLOOR - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + Math.round(wait * 60));
        hopOver(s, p, PIT_A, 0);
        const e = penguinOn(s, TABLE_1);
        const view = slideInView(p, viewW);
        dodge(s, p, e, WAIT_P1 * TILE, 1200, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(e.defeatTimer, `${name}: ertrunken, nicht besiegt`).toBe(0);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'death'), name).toBe(false);
      }
    }
  });
});

describe('Level 2-4: Eiszapfen-Gassen auf Eis (Review #4)', () => {
  /** Reihe des Bodens unter einem Zapfen. */
  const floorUnder = (r: { cx: number; cy: number }) => { let cy = r.cy; while (cy < L.height && !solid(r.cx, cy)) cy++; return cy; };
  /** Stellen, an denen man wartet oder warten muss: Warteplatz von Pinguin 1, Warteplatz der Kette, Kanten der Spalten, Nest, Serac, versteckte Kiste, Füße der Stufen. */
  const WAITS = [Math.floor(WAIT_P1), WAIT_D.from, WAIT_D.to, CREV_1.edge, CREV_2.edge, NEST.x0 - 1, NEST.x1 + 1, SERAC.x0 - 1, SERAC.x1 + 1, HIDDEN.cx,
    CHECKPOINT.cx, SHELF.to, ...STEPS.flatMap((st) => [st.from - 1, st.from + 1])];
  const TUNNELS = [{ ...TUNNEL_1, lane: LANE_1, feet: FLOOR }, { ...TUNNEL_2, lane: LANE_2, feet: PLATEAU.feet }];

  it('sechs Zapfen in zwei Gassen: je drei unter der Decke eines Tunnels, jeder über Eis; die Massive reichen bis Reihe 0', () => {
    expect(spawns('fallingRock').map((r) => ({ cx: r.cx, cy: r.cy })).sort((a, b) => a.cx - b.cx)).toEqual(ICICLES);
    for (const t of TUNNELS) {
      for (const r of t.lane) {
        expect(r.cy).toBe(t.ceil + 1);
        expect(r.cx).toBeGreaterThan(t.x0); expect(r.cx).toBeLessThan(t.x1);
        expect(floorUnder(r)).toBe(t.feet);
        expect(cellAt(r.cx, t.feet), `Eis unter ${r.cx}`).toBe(Cell.Ice);
      }
      for (let cx = t.x0; cx <= t.x1; cx++) {
        for (let cy = 0; cy <= t.ceil; cy++) expect(solid(cx, cy), `Massiv ${cx},${cy}`).toBe(true);
        for (let cy = t.ceil + 1; cy < t.feet; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
        expect(cellAt(cx, t.feet), `Eisboden ${cx}`).toBe(Cell.Ice);
      }
    }
  });

  it('kein Zapfen hängt über einer Stelle, an der man wartet, und keiner neben einer Landestelle oder einem Absprung', () => {
    for (const r of ICICLES) {
      for (const w of WAITS) expect(Math.abs(r.cx - w), `Zapfen ${r.cx} bei Wartestelle ${w}`).toBeGreaterThan(3);
      for (const o of [...PITS, ...CREVS.map((c) => ({ from: c.edge, to: c.face }))]) expect(r.cx - o.to > 6 || o.from - r.cx > 6, `${r.cx} neben ${nameOf(o)}`).toBe(true);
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

  it('wer zügig durch eine Gasse geht oder rennt, wird nicht getroffen, egal wann er losgeht', () => {
    for (const t of TUNNELS) {
      for (const walk of [true, false]) {
        for (const wait of [0, 0.4, 1, 2]) {
          const s = calm(L, { helm: true });
          placePlayer(s, t.x0 - 3, t.feet - 1);
          const p = play(s);
          p.step({}, 2 + Math.round(wait * 60));
          for (let i = 0; i < 600 && midCol(s) < t.x1 + 3; i++) p.step({ right: !(walk && i % 20 === 19) });
          p.step({}, 90);
          const name = `Gasse ${t.x0}, ${walk ? 'gehend' : 'rennend'}, nach ${wait} s`;
          expect(count(p.events, 'rockWarn'), `${name}: alle gewarnt`).toBe(t.lane.length);
          expect(count(p.events, 'rockBreak'), `${name}: alle gefallen`).toBe(t.lane.length);
          expect(has(p.events, 'hurt'), name).toBe(false);
        }
      }
    }
  });

  it('über die Massive kommt niemand an einer Gasse vorbei: Sprung und Kraxeln an der Wand, mit Anlauf und mit Steigeisen', () => {
    let tries = 0, highest = Infinity;
    for (const t of TUNNELS) {
      for (const opts of [{}, { special: 'crampons' as const }]) {
        for (const back of [1, 3, 6]) {
          for (const run of [0, 12, 30]) {
            for (const upAfter of [0, 6, 12]) {
              const s = still(L, opts);
              placePlayer(s, t.x0 - back, t.feet - 1);
              const jumpPart: Script = upAfter > 0 ? [[{ right: true, jump: true }, upAfter]] : [];
              const sm = new InputSampler();
              for (const [input, n] of [[{}, 2], [{ right: true }, run], ...jumpPart, [{ right: true, up: true, jump: true }, 120], [{}, 20]] as Script) {
                for (let i = 0; i < n; i++) {
                  stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                  if (s.player.grounded && midCol(s) >= t.x0 - 0.2) highest = Math.min(highest, feetRow(s) - t.feet);
                }
              }
              tries++;
            }
          }
        }
      }
    }
    expect(tries).toBe(108);
    expect(highest, 'über einer Gasse nie höher als ihr Boden gestanden').toBeGreaterThan(-0.5);
  });
});

describe('Level 2-4: Kette aus dünnem Eis mit Pinguin 2', () => {
  it('die Kette liegt über Eiswasser; davor 3 Felskacheln, kein Eis, davor Grube B; Kette höchstens 9; P und S stehen nicht auf D', () => {
    for (let cx = CHAIN.from; cx <= CHAIN.to; cx++) {
      expect(cellAt(cx, FLOOR), `D bei ${cx}`).toBe(Cell.ThinIce);
      expect(cellAt(cx, FLOOR + 1), `Wasser unter ${cx}`).toBe(Cell.Water);
    }
    expect(WAIT_D.to + 1).toBe(CHAIN.from);
    expect(WAIT_D.from - 1).toBe(PIT_B.to);
    for (let cx = WAIT_D.from; cx <= WAIT_D.to; cx++) expect(cellAt(cx, FLOOR), `Fels ${cx}`).toBe(Cell.Ground);
    expect(CHAIN.to - CHAIN.from + 1).toBeLessThanOrEqual(9);
    expect(cellAt(L.start.cx, L.start.cy + 1)).not.toBe(Cell.ThinIce);
    expect(cellAt(CHECKPOINT.cx, SHELF.feet)).not.toBe(Cell.ThinIce);
  });

  it('der Grund: Pinguin 2 steht auf dem Eistisch direkt hinter der Kette, eine Kachel höher, mit Kanten auf beiden Seiten', () => {
    expect(TABLE_2.from).toBe(CHAIN.to + 1);
    for (let cx = TABLE_2.from; cx <= TABLE_2.to; cx++) expect(cellAt(cx, TABLE_2.feet), `Eis ${cx}`).toBe(Cell.Ice);
    expect(solid(TABLE_2.to + 1, TABLE_2.feet)).toBe(false);
    expect(penguinOn(createGame(L), TABLE_2), 'Pinguin 2 auf dem Tisch').toBeDefined();
  });

  it('hochkant (256 px) ist der Tisch hinter der Kette zu sehen, bevor Kraxel sie betritt', () => {
    const s = still();
    placePlayer(s, WAIT_D.from, FLOOR - 1);
    const view = { w: 256, h: VIEW_H };
    const cam = createCamera(s.player, view, levelPx);
    const sm = new InputSampler();
    for (let n = 0; n < 300 && midX(s) < CHAIN.from * TILE; n++) {
      stepGame(s, sm.sample(held({ right: true })), DEFAULT_TUNING, { x: cam.x, w: 256 }, STEP);
      stepCamera(cam, s.player, view, levelPx, STEP);
    }
    expect(midX(s)).toBeGreaterThanOrEqual(CHAIN.from * TILE);
    expect(cam.x + 256, 'Ufer im Bild').toBeGreaterThan(TABLE_2.to * TILE);
  });

  it('wer auf der Kette stehen bleibt, bricht ein und fällt ins Eiswasser', () => {
    for (let cx = CHAIN.from; cx <= CHAIN.to; cx++) {
      const s = still();
      placePlayer(s, cx, FLOOR - 1);
      const ev = runGame(s, [[{}, 40], [{}, 80]]);
      expect(has(ev, 'iceBreak'), `${cx}`).toBe(true);
      expect(has(ev, 'death'), `${cx}`).toBe(true);
    }
  });

  it('Technik: auf dem Warteplatz stehen bleiben, Pinguin 2 kommen lassen und überspringen; er rutscht in Grube B, egal wann Kraxel ankommt', () => {
    for (const wait of [0, 1, 2, 3, 4, 5]) {
      for (const viewW of [256, 512]) {
        const s = createGame(L);
        placePlayer(s, WAIT_D.from, FLOOR - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + wait * 60);
        const e = penguinOn(s, TABLE_2);
        const view = slideInView(p, viewW);
        dodge(s, p, e, (WAIT_D.to + 1) * TILE - 7, 1200, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'iceBreak'), name).toBe(false);
      }
    }
  });

  it('wer ohne zu warten über die Kette läuft, wird von Pinguin 2 fast immer getroffen (mit Helm: der Helm ist weg)', () => {
    let hits = 0, runs = 0;
    for (let wait = 0; wait < 6; wait += 0.5) {
      const s = createGame(L, undefined, { helm: true });
      placePlayer(s, WAIT_D.from, FLOOR - 1);
      const p = play(s, 512, true);
      p.step({}, 2 + Math.round(wait * 60));
      for (let i = 0; i < 300 && !has(p.events, 'hurt') && s.phase === 'playing' && midCol(s) < TABLE_2.to + 2; i++) {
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

describe('Level 2-4: Spalten mit Polster und Lippe', () => {
  it('Polster aus zwei Zellen auf einem Felszahn zwei Kacheln über dem Absprungboden; Eiswasser davor (3) und dahinter (2); die Gegenwand steigt aus dem Wasser 7 Kacheln hoch, oben eine Lippe', () => {
    for (const c of CREVS) {
      expect(surface(c.edge), `${c.name}: Absprungkante`).toBe(c.feet);
      for (const gap of [c.gapA, c.gapB]) {
        for (let cx = gap.from; cx <= gap.to; cx++) {
          expect(cellAt(cx, c.feet), `${c.name}: offen ${cx}`).toBe(Cell.Empty);
          for (let cy = c.feet + 1; cy < L.height; cy++) expect(cellAt(cx, cy), `${c.name}: Wasser ${cx},${cy}`).toBe(Cell.Water);
        }
      }
      expect(c.gapA.to - c.gapA.from + 1).toBe(3);
      expect(c.gapB.to - c.gapB.from + 1).toBe(2);
      for (let cx = c.pad.from; cx <= c.pad.to; cx++) {
        expect(cellAt(cx, c.pad.cy), `${c.name}: Polster ${cx}`).toBe(Cell.LeafPad);
        for (let cy = c.pad.cy + 1; cy < L.height; cy++) expect(cellAt(cx, cy), `${c.name}: Zahn ${cx},${cy}`).toBe(Cell.Ground);
      }
      expect(c.feet - c.pad.cy).toBe(2);
      expect(c.feet - c.high).toBe(7);
      // Lippe: oben eine Zelle über dem letzten Wasser, darunter frei bis ins Wasser; die Wand dahinter vom Wasser bis oben fest.
      expect(c.lip).toEqual({ cx: c.gapB.to, cy: c.high });
      expect(solid(c.lip.cx, c.lip.cy)).toBe(true);
      for (let cy = c.lip.cy + 1; cy <= c.feet; cy++) expect(solid(c.lip.cx, cy), `${c.name}: unter der Lippe ${cy}`).toBe(false);
      for (let cy = c.high; cy < L.height; cy++) expect(solid(c.face, cy), `${c.name}: Wand ${cy}`).toBe(true);
      expect(solid(c.face, c.high - 1)).toBe(false);
    }
  });

  it('Technik: vom Rand im Gehen oder aus dem Stand aufs Polster springen und rechts halten, so federt Kraxel über die Lippe nach oben (auch mit oben gedrückt)', () => {
    for (const c of CREVS) {
      for (const o of [{ walk: true, hold: 20 }, { walk: true, hold: 40 }, { hold: 40 }, { hold: 40, extra: { up: true } }, { walk: true, hold: 20, extra: { up: true } }]) {
        const s = still();
        placePlayer(s, c.edge - 3, c.feet - 1);
        const p = play(s);
        p.step({}, 5);
        padJump(s, p, c.edge, o);
        const name = `${c.name} ${JSON.stringify(o)}`;
        expect(has(p.events, 'bounce'), `${name}: gefedert`).toBe(true);
        expect(has(p.events, 'death'), name).toBe(false);
        expect(s.player.grounded && feetRow(s) <= c.high + 1e-6 && midCol(s) > c.lip.cx, `${name}: oben`).toBe(true);
      }
    }
  });

  it('ohne den Felszahn kommt niemand hinüber: Sprünge mit und ohne Anlauf, Kraxeln, Wandsprung unter der Lippe, auch mit Steigeisen', () => {
    for (const c of CREVS) {
      const cells: Array<[number, number, string]> = [];
      for (let cx = c.pad.from; cx <= c.pad.to; cx++) {
        cells.push([cx, c.pad.cy, '.'], [cx, c.feet, '.']);
        for (let cy = c.feet + 1; cy < L.height; cy++) cells.push([cx, cy, 'W']);
        if (c.pad.cy + 1 < c.feet) cells.push([cx, c.pad.cy + 1, '.']);
      }
      const without = variant({ cells });
      expect(validateLevel(without, { requireEdelweiss: true, requireGoal: true })).toEqual([]);
      let tries = 0, best = Infinity;
      const tails: Script[] = [
        [[{ right: true, up: true, jump: true }, 150]],
        [[{ right: true, up: true }, 40], [{ left: true, jump: true }, 12], [{ right: true, up: true, jump: true }, 100]],
        [[{ right: true, up: true }, 25], [{ jump: true }, 8], [{ right: true, jump: true }, 60], [{ right: true, up: true }, 60]],
        [[{ right: true }, 120]],
      ];
      for (const opts of [{}, { special: 'crampons' as const }]) {
        for (const back of [0, 2, 5]) {
          for (const run of [0, 12, 30, 60, 90]) {
            for (const hold of [8, 20, 40]) {
              for (const tail of tails) {
                const s = still(without, opts);
                placePlayer(s, c.edge - back - Math.round(run / 15), c.feet - 1);
                const sm = new InputSampler();
                for (const [input, n] of [[{}, 2], [{ right: true }, run], [{ right: true, jump: true }, hold], ...tail, [{}, 20]] as Script) {
                  for (let i = 0; i < n && s.phase === 'playing'; i++) {
                    stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                    if (s.player.grounded && midCol(s) > c.gapB.from) best = Math.min(best, feetRow(s));
                  }
                }
                tries++;
              }
            }
          }
        }
      }
      expect(tries, c.name).toBe(360);
      expect(best, `${c.name}: oben nie gestanden`).toBeGreaterThan(c.high + 0.5);
    }
  });

  it('an Spalte 2 muss man an der Eiskante bremsen: wer mit Renntempo aus Gasse 2 kommt und an der Kante springt, fliegt übers Polster ins Wasser', () => {
    for (const hold of [12, 20, 40]) {
      const s = still();
      placePlayer(s, TUNNEL_2.x0, PLATEAU.feet - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => s.player.body.x + s.player.body.w >= (CREV_2.edge + 1) * TILE - 2, 400);
      expect(s.player.body.vx, 'Renntempo an der Kante').toBeGreaterThan(DEFAULT_TUNING.runSpeed - 2);
      for (let i = 0; i < 200 && s.phase === 'playing'; i++) p.step({ right: true, jump: i < hold });
      expect(has(p.events, 'bounce'), `halten ${hold}: übers Polster hinweg`).toBe(false);
      expect(has(p.events, 'death'), `halten ${hold}`).toBe(true);
    }
  });
});

describe('Level 2-4: Edelweiß 1 im Felsnest', () => {
  it('das Nest schwebt über dem Fels zwischen Tisch 1 und Gasse 1: Edelweiß 1 zwischen zwei Felsblöcken, sonst fester Fels; darunter drei Kacheln frei', () => {
    expect(edelweiss(0)).toMatchObject({ cx: NEST_ROCK.cx, cy: NEST.top + 1 });
    expect(cellAt(NEST_ROCK.cx, NEST.top)).toBe(Cell.Rock);
    expect(cellAt(NEST_ROCK.cx, NEST.bottom)).toBe(Cell.Rock);
    for (const cx of [NEST.x0, NEST.x1]) for (let cy = NEST.top; cy <= NEST.bottom; cy++) expect(cellAt(cx, cy), `${cx},${cy}`).toBe(Cell.Ground);
    for (let cx = NEST.x0 - 1; cx <= NEST.x1 + 1; cx++) {
      for (let cy = NEST.bottom + 1; cy < FLOOR; cy++) expect(solid(cx, cy), `unter dem Nest ${cx},${cy}`).toBe(false);
      expect(cellAt(cx, FLOOR), `Fels ${cx}`).toBe(Cell.Ground);
      expect(solid(cx, NEST.top - 1)).toBe(false);
    }
    expect(FLOOR - NEST.top).toBe(6);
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

describe('Level 2-4: Edelweiß 2 auf dem Serac', () => {
  it('der Serac schwebt über dem Grat: 6 Kacheln hoch über dem Boden, darunter zwei Reihen Durchgang; ringsum 6 Spalten nichts zum Steigen', () => {
    for (let cx = SERAC.x0; cx <= SERAC.x1; cx++) {
      for (let cy = SERAC.top; cy <= SERAC.bottom; cy++) expect(solid(cx, cy), `Serac ${cx},${cy}`).toBe(true);
      expect(solid(cx, SERAC.top - 1)).toBe(false);
      for (let cy = SERAC.bottom + 1; cy < RIDGE.feet; cy++) expect(solid(cx, cy), `Durchgang ${cx},${cy}`).toBe(false);
    }
    expect(RIDGE.feet - SERAC.top).toBe(6);
    expect(edelweiss(1)).toMatchObject({ cx: SERAC.x0 + 1, cy: SERAC.top - 1 });
    for (let cx = SERAC.x0 - 6; cx <= SERAC.x1 + 6; cx++) {
      if (cx >= SERAC.x0 && cx <= SERAC.x1) continue;
      expect(solid(cx, RIDGE.feet), `Boden ${cx}`).toBe(true);
      for (let cy = 0; cy < RIDGE.feet; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
  });

  it('mit Kraxeln aus dem Stand immer zu schaffen, von links und rechts, egal wann oben gedrückt wird', () => {
    for (const side of [-1, 1] as const) {
      for (const upAfter of [0, 6, 12, 20]) {
        const s = still();
        placePlayer(s, side < 0 ? SERAC.x0 - 1 : SERAC.x1 + 1, RIDGE.feet - 1);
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
            placePlayer(s, side < 0 ? SERAC.x0 - 1 - back : SERAC.x1 + 1 + back, RIDGE.feet - 1);
            runGame(s, [[{}, 2], [dir, run], [{ ...dir, jump: true }, hold], [dir, 80]]);
            tries++;
            expect(s.session.edelweiss[1], `Seite ${side}, ${back} zurück, Anlauf ${run}, halten ${hold}`).toBe(false);
          }
        }
      }
    }
    for (let cx = SERAC.x0; cx <= SERAC.x1; cx++) {
      const s = still();
      placePlayer(s, cx, RIDGE.feet - 1);
      runGame(s, [[{}, 2], [{ jump: true }, 30], [{}, 40]]);
      expect(s.session.edelweiss[1], `von unten ${cx}`).toBe(false);
    }
    expect(tries).toBe(120);
  });
});

describe('Level 2-4: Edelweiß 3 über der versteckten Kiste', () => {
  function revealHidden() {
    const s = still();
    placePlayer(s, HIDDEN.cx, RIDGE.feet - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ jump: true }, 8);
    p.step({}, 60);
    return { s, p };
  }

  it('die Kiste schwebt drei Reihen über dem Grat, Edelweiß 3 fünf Reihen darüber; ringsum 6 Spalten nichts Festes; ein Hinweis-Kristall darunter', () => {
    expect(HIDDEN.cy).toBe(RIDGE.feet - 3);
    expect(edelweiss(2)).toMatchObject({ cx: HIDDEN.cx, cy: HIDDEN.cy - 5 });
    for (let cx = HIDDEN.cx - 6; cx <= HIDDEN.cx + 6; cx++) {
      expect(solid(cx, RIDGE.feet), `Boden ${cx}`).toBe(true);
      for (let cy = 0; cy < RIDGE.feet; cy++) if (cx !== HIDDEN.cx || cy !== HIDDEN.cy) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
    expect(L.spawns.some((s) => s.kind === 'crystal' && s.cx === HIDDEN.cx && s.cy === RIDGE.feet - 1), 'Hinweis-Kristall unter der Kiste').toBe(true);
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
            placePlayer(s, cx, RIDGE.feet - 1);
            const script: Script = [[{}, 2], [dir, run], [{ ...dir, jump: true }, 40], [{ ...dir, up: true, jump: true }, 100], [{}, 20]];
            const sm = new InputSampler();
            for (const [input, n] of script) {
              for (let i = 0; i < n; i++) {
                stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: 0, w: 512 }, STEP);
                if (Math.abs(midCol(s) - HIDDEN.cx - 0.5) < 3) highest = Math.min(highest, s.player.body.y); // nahe E3 (der Serac weiter links zählt nicht)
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

describe('Level 2-4: langes Eis vor der Schlucht (Review #5)', () => {
  it('13 Kacheln Eis direkt vor der Schlucht, die linken 9 unter dem Dach; das Dach liegt 2 Kacheln über dem Eis und endet 5 Spalten vor der Schlucht; darüber die Galerie, die eine Spalte vor dem Dachende aufhört; die Schlucht ist 3 breit', () => {
    for (let cx = LONG_ICE.from; cx <= LONG_ICE.to; cx++) expect(cellAt(cx, FLOOR), `Eis ${cx}`).toBe(Cell.Ice);
    expect(iceBefore(CHASM.from)).toBe(LONG_ICE.to - LONG_ICE.from + 1);
    expect(iceBefore(CHASM.from)).toBeGreaterThanOrEqual(12);
    expect(LONG_ICE.from).toBe(PILLAR.cx);
    for (let cx = SHELF.from; cx <= SHELF.to; cx++) {
      expect(solid(cx, SHELF.feet), `Dach ${cx}`).toBe(true);
      expect(solid(cx, TUBE.row), `Eisgang ${cx}`).toBe(false);
    }
    expect(TUBE.row).toBe(FLOOR - 1);
    for (let cx = SHELF.to + 1; cx < CHASM.from; cx++) for (let cy = 0; cy < FLOOR; cy++) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    // Galerie: über dem Dach ab Spalte 128 ein Massiv bis Reihe 0, darunter zwei freie Reihen. Ein Sprung darunter stößt an und bleibt kurz.
    for (let cx = GALLERY.x0; cx <= GALLERY.x1; cx++) {
      for (let cy = 0; cy <= GALLERY.ceil; cy++) expect(solid(cx, cy), `Massiv ${cx},${cy}`).toBe(true);
      for (let cy = GALLERY.ceil + 1; cy < SHELF.feet; cy++) expect(solid(cx, cy), `Galerie ${cx},${cy}`).toBe(false);
    }
    expect(SHELF.feet - GALLERY.ceil - 1).toBe(2);
    // Sie hört eine Spalte vor dem Dachende auf: Über der letzten Dachkachel ist bis Reihe 0 frei, ein Sprung von dort fliegt ungebremst
    // (Tests „Dachende“).
    expect(GALLERY.x1).toBe(SHELF.to - 1);
    for (let cx = GALLERY.x1 + 1; cx <= SHELF.to; cx++) for (let cy = 0; cy < SHELF.feet; cy++) expect(solid(cx, cy), `über dem Dachende ${cx},${cy}`).toBe(false);
    // Grat → Absatz → Dach → Eis: 2, 3 und 2 Kacheln hinab.
    expect([STEP_DOWN.feet - RIDGE.feet, SHELF.feet - STEP_DOWN.feet, FLOOR - SHELF.feet]).toEqual([2, 3, 2]);
    expect([RIDGE.to + 1, STEP_DOWN.to + 1]).toEqual([STEP_DOWN.from, SHELF.from]);
    expect(CHASM.from - SHELF.to).toBe(5);
    for (let cx = CHASM.from; cx <= CHASM.to; cx++) expect(surface(cx), `Schlucht ${cx}`).toBe(L.height);
    expect(CHASM.to - CHASM.from + 1).toBe(3);
  });

  /** Sichtbar heißt: die erste Spalte der Schlucht liegt waagerecht ganz im Bild, und die Eisoberfläche davor mit ihrer ganzen Reihe (16 px). */
  const chasmInView = (cam: { x: number; y: number }) => (CHASM.from + 1) * TILE <= cam.x + 256 && (FLOOR + 1) * TILE <= cam.y + VIEW_H;

  /**
   * Läuft (`run`) oder geht über Grat, Absatz und Dach (echte Kamera, 256 px). `react`: sobald die Schlucht sichtbar ist loslassen
   * (`release`, nach `delay` Bildern), an ihrer Kante springen (`jumpEdge`) oder nach der Landung auf dem Eis loslassen (`releaseOnIce`).
   */
  function ridgeRun(mode: 'run' | 'walk', react: 'release' | 'jumpEdge' | 'releaseOnIce', delay = 0) {
    const s = still();
    placePlayer(s, RIDGE.to - 6, RIDGE.feet - 1);
    const view = { w: 256, h: VIEW_H };
    const cam = createCamera(s.player, view, levelPx);
    const sm = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, seenCol = -1, seenFeet = -1, iceAt = -1, jumping = 0;
    for (let f = 0; f < 900 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && chasmInView(cam)) { seen = f; seenCol = midCol(s); seenFeet = feetRow(s); }
      if (iceAt < 0 && standsAt(s, FLOOR)) iceAt = f;
      let input: Partial<Held> = { right: mode === 'run' || f % 20 !== 19 };
      if (react === 'release' && seen >= 0 && f >= seen + delay) input = {};
      if (react === 'releaseOnIce' && iceAt >= 0 && f >= iceAt + delay) input = {};
      if (react === 'jumpEdge') {
        if (s.player.grounded && jumping <= 0 && b.x + b.w >= CHASM.from * TILE - 2 && b.x < CHASM.from * TILE) jumping = 40;
        if (jumping > 0) { input = { right: true, jump: true }; jumping--; }
      }
      events.push(...stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (react === 'jumpEdge' && standsAt(s, FLOOR) && midCol(s) > CHASM.to + 1) break;
      const from = react === 'release' ? seen : iceAt;
      if (react !== 'jumpEdge' && from >= 0 && f > from + delay + 20 && s.player.grounded && Math.abs(b.vx) < 1) break;
    }
    return { s, events, seenCol, seenFeet };
  }

  it('hochkant liegt die Schlucht mit ganzer Eisreihe im Bild, während Kraxel noch auf dem Fels des Dachs unter der Galerie steht, gehend wie rennend: vor dem Anlauf aufs Eis', () => {
    for (const mode of ['run', 'walk'] as const) {
      const { seenCol, seenFeet } = ridgeRun(mode, 'jumpEdge');
      expect(seenCol, `${mode}: unter der Galerie`).toBeGreaterThan(GALLERY.x0 + 1);
      expect(seenCol, `${mode}: mit Abstand zur Kante des Dachs`).toBeLessThan(SHELF.to - 3);
      expect(seenFeet, `${mode}: auf dem Dach, nicht auf dem Eis`).toBeCloseTo(SHELF.feet, 5);
    }
  });

  it('wer beim Auftauchen loslässt (auch 0,2 und 0,33 s später), bleibt auf dem Dach; wer an der Kante der Schlucht springt, kommt hinüber', () => {
    for (const mode of ['run', 'walk'] as const) {
      for (const delay of [0, 12, 20]) {
        const { s, events } = ridgeRun(mode, 'release', delay);
        const name = `${mode}, ${delay} Bilder`;
        expect(has(events, 'death'), name).toBe(false);
        expect(standsAt(s, SHELF.feet) && midCol(s) < SHELF.to + 1, `${name}: auf dem Dach`).toBe(true);
      }
      const jump = ridgeRun(mode, 'jumpEdge');
      expect(has(jump.events, 'death'), `${mode}: Sprung an der Kante`).toBe(false);
      expect(standsAt(jump.s, FLOOR) && midCol(jump.s) > CHASM.to + 1, `${mode}: drüben`).toBe(true);
    }
  });

  /**
   * Springt, sobald die Schlucht sichtbar ist (nach `delay` Bildern), mit `hold` Bildern gehaltenem Sprung und rechts. Danach `after`:
   * `release`: alles los, sobald der Sprung losgelassen wird oder Kraxel landet; `rightToLanding`: rechts bis zur Landung, dann los;
   * `forward`: weiter rechts halten (er will nach vorn) und an der Kante der Schlucht springen.
   */
  function jumpAtSight(mode: 'run' | 'walk', hold: number, after: 'release' | 'rightToLanding' | 'forward', delay: number) {
    const s = still();
    placePlayer(s, RIDGE.to - 6, RIDGE.feet - 1);
    const view = { w: 256, h: VIEW_H };
    const cam = createCamera(s.player, view, levelPx);
    const sm = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, jumpAt = -1, landed = -1, edge = 0, seenFeet = -1;
    for (let f = 0; f < 1200 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && chasmInView(cam)) { seen = f; seenFeet = feetRow(s); }
      let input: Partial<Held> = { right: mode === 'run' || f % 20 !== 19 };
      if (seen >= 0 && f >= seen + delay && jumpAt < 0 && s.player.grounded) jumpAt = f;
      if (jumpAt >= 0 && landed < 0 && f > jumpAt + 2 && s.player.grounded) landed = f;
      if (jumpAt >= 0) {
        if (after === 'forward') {
          input = { right: true, jump: f - jumpAt < hold };
          if (landed >= 0 && s.player.grounded && edge <= 0 && b.x + b.w >= CHASM.from * TILE - 2 && b.x < CHASM.from * TILE) edge = 40;
          if (edge > 0) { input = { right: true, jump: true }; edge--; }
        } else if (landed >= 0) input = {};
        else if (f - jumpAt < hold) input = { right: true, jump: true };
        else input = after === 'release' ? {} : { right: true };
      }
      events.push(...stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (after === 'forward' && standsAt(s, FLOOR) && midCol(s) > CHASM.to + 1) break;
      if (after !== 'forward' && landed >= 0 && f > landed + 10 && s.player.grounded && Math.abs(b.vx) < 1) break;
    }
    return { s, events, seenFeet };
  }

  it('Review #5: wer beim Auftauchen springt, überlebt: rennend und gehend, kurz oder lang gehalten, in der Luft losgelassen, bis zur Landung rechts gehalten oder weiter nach vorn mit Sprung an der Kante, auch 0,1 und 0,2 s später', () => {
    let runs = 0;
    for (const mode of ['run', 'walk'] as const) {
      for (const hold of [8, 20, 40]) {
        for (const after of ['release', 'rightToLanding', 'forward'] as const) {
          for (const delay of [0, 6, 12]) {
            const { s, events, seenFeet } = jumpAtSight(mode, hold, after, delay);
            const name = `${mode}, halten ${hold}, ${after}, ${delay} Bilder`;
            runs++;
            expect(seenFeet, `${name}: Absprung vom Dach`).toBeCloseTo(SHELF.feet, 5);
            expect(has(events, 'death'), name).toBe(false);
            if (after === 'forward') expect(standsAt(s, FLOOR) && midCol(s) > CHASM.to + 1, `${name}: drüben`).toBe(true);
            else expect(s.player.grounded && midX(s) < CHASM.from * TILE + 4, `${name}: steht vor der Schlucht`).toBe(true);
          }
        }
      }
    }
    expect(runs).toBe(54);
  });

  /**
   * Dachende (Final-Review): Kraxel kommt rennend oder gehend über Grat und Absatz (`ridge`) oder startet am Steinmännchen und hält rechts
   * (`S`, wie nach einem Neustart). Er springt, sobald seine rechte Kante `k` Pixel vor dem Ende des Dachs ist (2 und 8: von der letzten
   * Kachel, 16: eine Kachel davor), hält den Sprung `hold` Bilder und rechts bis zur Landung. Landet er vor der Schlucht, lässt er los.
   * Echte Kamera, 256 px. `end`: `drüben` (steht hinter der Schlucht), `steht` (steht still vor der Schlucht, der Körper noch auf dem Eis,
   * und eine halbe Sekunde später immer noch) oder `tot`; `vx` ist das Tempo beim Absprung.
   */
  function roofEndJump(start: 'ridge' | 'S', mode: 'run' | 'walk', k: number, hold: number) {
    const s = still();
    if (start === 'S') placePlayer(s, CHECKPOINT.cx, SHELF.feet - 1);
    else placePlayer(s, RIDGE.to - 6, RIDGE.feet - 1);
    const p = play(s, 256, true);
    let jumpAt = -1, landed = -1, vx = 0;
    for (let f = 0; f < 1200 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (jumpAt < 0 && standsAt(s, SHELF.feet) && b.x + b.w >= (SHELF.to + 1) * TILE - k) { jumpAt = f; vx = b.vx; }
      if (jumpAt < 0) p.step({ right: mode === 'run' || f % 20 !== 19 });
      else p.step(landed < 0 ? { right: true, jump: f - jumpAt < hold } : {});
      if (jumpAt >= 0 && landed < 0 && f > jumpAt + 2 && s.player.grounded) landed = f;
      if (landed < 0 || !s.player.grounded) continue;
      if (standsAt(s, FLOOR) && midX(s) > (CHASM.to + 1) * TILE) return { end: 'drüben', vx };
      if (Math.abs(b.vx) < 1) {
        p.step({}, 30);
        if (has(p.events, 'death')) return { end: 'tot', vx };
        return { end: standsAt(s, FLOOR) && b.x < CHASM.from * TILE ? 'steht' : 'offen', vx };
      }
    }
    return { end: has(p.events, 'death') ? 'tot' : 'offen', vx };
  }

  // Warum die Tode am Dachende fair sind: Die Schlucht ist vom Dach aus mit ganzer Eisreihe zu sehen, ihr Ufer auch (Kamera-Test), und vom
  // Dachende bis zum Ufer sind es 7 Kacheln (4 Eis, 3 Schlucht). Ein Rennsprung trägt so weit, ein kurz angetippter nur von der letzten
  // Kachel aus, und ein Sprung aus dem Gehen trägt vom Dach nur etwa 5 Kacheln (auf ebenem Boden etwa 4,2). Sichere Wege sind getestet:
  // mit Renntempo am Dachende springen (hier), vom Dach fallen und an der Kante der Schlucht springen, beim Auftauchen loslassen oder
  // springen (oben).
  // Keine Form der Galerie rettet Gehende und Rennende zugleich: Beide stoßen fast an derselben Stelle an (gemessen 5 px Unterschied beim
  // Absprung). Ohne Anstoßen landet ein Sprung aus dem Gehen vom Dachende in der Schlucht und ein Rennsprung drüben. Reichte die Galerie bis
  // über das Dachende (so war es vor der Final-Review), stieß jeder Sprung dort an: Der Gehende landete vor der Schlucht, der Rennende aber
  // mit vollem Tempo eine halbe bis anderthalb Kacheln davor, und nur Nachspringen binnen etwa 0,2 s rettete ihn. Rennen ist der Normalfall
  // (wer rechts hält, rennt nach 0,6 s von selbst; auch vom Steinmännchen aus hat Kraxel am Dachende fast volles Renntempo), deshalb endet
  // die Galerie vor der letzten Dachkachel.
  it('Dachende rennend: wer von der letzten Kachel des Dachs oder eine Kachel davor springt, kommt in einem Sprung über die Schlucht, kurz oder lang gehalten, vom Grat wie vom Steinmännchen aus; nur kurz angetippt eine Kachel vor dem Ende ist der Sprung zu kurz und landet in der Schlucht', () => {
    expect(LANDING.from - (SHELF.to + 1)).toBe(7);
    let runs = 0;
    for (const start of ['ridge', 'S'] as const) {
      for (const k of [2, 8, 16]) {
        for (const hold of [8, 20, 40]) {
          const { end, vx } = roofEndJump(start, 'run', k, hold);
          const name = `${start}, ${k} px vor dem Ende, halten ${hold}`;
          runs++;
          expect(vx, `${name}: Renntempo beim Absprung`).toBeGreaterThan(DEFAULT_TUNING.runSpeed - 3);
          expect(end, name).toBe(k === 16 && hold === 8 ? 'tot' : 'drüben');
        }
      }
    }
    expect(runs).toBe(18);
  });

  it('Dachende gehend: ein Sprung aus dem Gehen trägt nicht über die 7 Kacheln bis zum Ufer; von der letzten Kachel landet er in der Schlucht, eine Kachel davor kurz oder mittel gehalten landet er vor ihr und bleibt nach dem Loslassen an der Kante stehen, lang gehalten in der Schlucht', () => {
    let runs = 0;
    for (const start of ['ridge', 'S'] as const) {
      for (const k of [2, 8, 16]) {
        for (const hold of [8, 20, 40]) {
          const { end, vx } = roofEndJump(start, 'walk', k, hold);
          const name = `${start}, ${k} px vor dem Ende, halten ${hold}`;
          runs++;
          expect(vx, `${name}: Gehtempo beim Absprung`).toBeCloseTo(DEFAULT_TUNING.walkSpeed, 5);
          expect(end, name).toBe(k === 16 && hold < 40 ? 'steht' : 'tot');
        }
      }
    }
    expect(runs).toBe(18);
  });

  it('Bremsstelle: wer im Gehen vom Dach fällt und nach der Landung loslässt (auch 0,17 s später), bleibt vor der Schlucht; wer mit Renntempo fällt und dann loslässt, rutscht hinein', () => {
    for (const delay of [0, 10]) {
      const { s, events } = ridgeRun('walk', 'releaseOnIce', delay);
      expect(has(events, 'death'), `gehend, ${delay}`).toBe(false);
      expect(standsAt(s, FLOOR) && midX(s) < CHASM.from * TILE + 4, `gehend, ${delay}: vor der Schlucht`).toBe(true);
    }
    expect(has(ridgeRun('run', 'releaseOnIce', 0).events, 'death'), 'rennend').toBe(true);
  });

  /** Rennt aus der Kammer über die Felsstufe und die ganzen 13 Kacheln Eis (echte Kamera, 256 px): beim Auftauchen loslassen oder an der Kante springen. */
  function caveRun(react: 'release' | 'jumpEdge', delay = 0) {
    const s = still();
    placePlayer(s, DIP.to - 1, DIP.feet - 1);
    const view = { w: 256, h: VIEW_H };
    const cam = createCamera(s.player, view, levelPx);
    const sm = new InputSampler();
    const events: GameEvent[] = [];
    let seen = -1, hopped = false, jumping = 0, vxAtEdge = 0;
    for (let f = 0; f < 900 && s.phase === 'playing'; f++) {
      const b = s.player.body;
      if (seen < 0 && chasmInView(cam)) seen = f;
      let input: Partial<Held> = { right: true };
      if (!hopped && s.player.grounded && b.x + b.w >= SILL.from * TILE - 3) { jumping = 14; hopped = true; } // auf die Felsstufe
      if (react === 'release' && seen >= 0 && f >= seen + delay) input = {};
      if (react === 'jumpEdge' && hopped && jumping <= 0 && s.player.grounded && b.x + b.w >= CHASM.from * TILE - 2 && b.x < CHASM.from * TILE) { jumping = 40; vxAtEdge = b.vx; }
      if (jumping > 0) { input = { right: true, jump: true }; jumping--; }
      events.push(...stepGame(s, sm.sample(held(input)), DEFAULT_TUNING, { x: cam.x, w: view.w }, STEP));
      stepCamera(cam, s.player, view, levelPx, STEP);
      if (react === 'jumpEdge' && standsAt(s, FLOOR) && midCol(s) > CHASM.to + 1) break;
      if (react === 'release' && seen >= 0 && f > seen + delay + 20 && Math.abs(b.vx) < 1) break;
    }
    return { s, events, vxAtEdge };
  }

  it('aus der Kammer mit Renntempo über das ganze lange Eis (die Schlucht war vom Dach aus schon zu sehen): wer beim Auftauchen loslässt (auch 0,4 s später), bleibt vor der Schlucht; wer an der Kante springt, kommt hinüber', () => {
    for (const delay of [0, 12, 24]) {
      const { s, events } = caveRun('release', delay);
      expect(has(events, 'death'), `${delay}`).toBe(false);
      expect(standsAt(s, FLOOR) && midX(s) < CHASM.from * TILE + 4, `${delay}: vor der Schlucht`).toBe(true);
    }
    const jump = caveRun('jumpEdge');
    expect(jump.vxAtEdge, 'volles Renntempo an der Kante').toBeGreaterThan(DEFAULT_TUNING.runSpeed - 1);
    expect(has(jump.events, 'death')).toBe(false);
    expect(standsAt(jump.s, FLOOR) && midCol(jump.s) > CHASM.to + 1, 'drüben').toBe(true);
  });
});

describe('Level 2-4: Enzian-Kiste in der Kammer unter dem Absatz', () => {
  it('die Kammer liegt unter dem Absatz, links die Gratwand; die Mulde hat rechts eine Felsstufe auf Eishöhe, dahinter der Durchgang unter dem Pfeiler; die Kiste hängt drei Reihen über dem Muldenboden', () => {
    for (let cx = CHAMBER.x0; cx <= CHAMBER.x1; cx++) {
      expect(solid(cx, STEP_DOWN.feet), `Decke ${cx}`).toBe(true);
      for (let cy = CHAMBER.top; cy < FLOOR; cy++) if (cx !== ENZIAN.cx || cy !== ENZIAN.cy) expect(solid(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
    for (let cy = RIDGE.feet; cy <= DIP.feet; cy++) expect(solid(CHAMBER.x0 - 1, cy), `Gratwand ${cy}`).toBe(true);
    for (let cx = DIP.from; cx <= DIP.to; cx++) {
      expect(solid(cx, FLOOR), `Mulde ${cx}`).toBe(false);
      expect(cellAt(cx, DIP.feet), `Muldenboden ${cx}`).toBe(Cell.Ground);
    }
    for (let cx = SILL.from; cx <= SILL.to; cx++) expect(cellAt(cx, SILL.feet), `Felsstufe ${cx}`).toBe(Cell.Ground);
    for (let cy = PILLAR.top; cy <= PILLAR.bottom; cy++) expect(solid(PILLAR.cx, cy), `Pfeiler ${cy}`).toBe(true);
    for (let cy = PILLAR.bottom + 1; cy < FLOOR; cy++) expect(solid(PILLAR.cx, cy), `Durchgang ${cy}`).toBe(false);
    expect(cellAt(PILLAR.cx, FLOOR), 'Eis im Durchgang').toBe(Cell.Ice);
    expect(DIP.feet - ENZIAN.cy).toBe(3);
    expect(ENZIAN.cx).toBeGreaterThanOrEqual(DIP.from); expect(ENZIAN.cx).toBeLessThanOrEqual(DIP.to);
    expect(crates('enzian')).toEqual([ENZIAN]);
  });

  /** Öffnet die Enzian-Kiste mit einem Kopfstoß; liefert das Item. */
  function openEnzian(s: GameState, p: Play) {
    goTo(s, p, ENZIAN.cx);
    p.step({ jump: true }, 10);
    p.step({}, 40);
    const item = s.pickups.find((it) => it.kind === 'item')!;
    expect(item?.item).toBe('enzian');
    return item;
  }

  it('der Enzian bleibt in der Mulde und läuft nicht davon, solange Kraxel ihn nicht holt', () => {
    const s = still();
    placePlayer(s, DIP.from, DIP.feet - 1);
    const p = play(s);
    p.step({}, 2);
    const item = openEnzian(s, p);
    placePlayer(s, TUBE.x0 + 2, TUBE.row); // Kraxel geht in den Eisgang, damit er ihn nicht nimmt
    for (let i = 0; i < 20 * 60; i++) {
      p.step({});
      expect(item.taken, `nach ${i} Schritten noch da`).toBe(false);
      expect(item.body.x >= DIP.from * TILE - 1 && item.body.x + item.body.w <= (DIP.to + 1) * TILE + 1, `nach ${i} Schritten`).toBe(true);
    }
  });

  it('Enzian-Sprint: aus der Kammer über das lange Eis und die Schlucht, die Eisstufen hinauf durch alle drei Pinguine, mit mindestens 0,5 s Enzian übrig', () => {
    for (const viewW of [256, 416, 512]) {
      const s = createGame(L);
      s.rocks = [];
      placePlayer(s, DIP.to - 3, DIP.feet - 1);
      const p = play(s, viewW, true);
      p.step({}, 5);
      const item = openEnzian(s, p);
      for (let i = 0; i < 400 && !item.taken; i++) {
        const dx = item.body.x + item.body.w / 2 - midX(s);
        p.step(dx > 2 ? { right: true } : dx < -2 ? { left: true } : {});
      }
      expect(s.player.enzian, `Bild ${viewW}: Enzian`).toBeGreaterThan(7.5);
      let jumping = 0;
      const left: number[] = [];
      for (let i = 0; i < 900 && s.phase === 'playing' && midCol(s) < PLATEAU.from + 3; i++) {
        const b = s.player.body;
        const wall = s.grid.isSolid(Math.floor((b.x + b.w + 1) / TILE), Math.floor((b.y + b.h - 1) / TILE));
        const edge = b.x + b.w >= CHASM.from * TILE - 2 && b.x < CHASM.from * TILE;
        if (s.player.grounded && jumping <= 0 && (wall || edge)) jumping = edge ? 40 : 12;
        for (const ev of p.step({ right: true, jump: jumping-- > 0 })) if (ev.type === 'enemyDefeated') left.push(s.player.enzian);
      }
      const name = `Bild ${viewW}`;
      expect(Math.min(...left), `${name}: Enzian übrig beim letzten Pinguin`).toBeGreaterThanOrEqual(0.5);
      expect(midCol(s), `${name}: auf der Hochfläche`).toBeGreaterThan(PLATEAU.from);
      expect(count(p.events, 'enemyDefeated'), `${name}: die drei Stufen-Pinguine besiegt`).toBe(3);
      expect(has(p.events, 'hurt'), name).toBe(false);
      expect(has(p.events, 'death'), name).toBe(false);
    }
  });
});

describe('Level 2-4: Eisstufen mit den Pinguinen 3 bis 5', () => {
  it('drei Eisstufen, je 10 breit und 2 Kacheln höher als die vorige; auf jeder ein Pinguin weit rechts; Stufe 3 endet an der Hochfläche, eine Kachel höher', () => {
    let feet = FLOOR;
    for (const st of STEPS) {
      expect(st.to - st.from + 1).toBe(10);
      expect(feet - st.feet).toBe(2);
      feet = st.feet;
      for (let cx = st.from; cx <= st.to; cx++) expect(cellAt(cx, st.feet), `Eis ${cx}`).toBe(Cell.Ice);
      const on = spawns('penguin').filter((e) => e.cx >= st.from && e.cx <= st.to);
      expect(on).toEqual([expect.objectContaining({ cx: st.from + 8, cy: st.feet - 1 })]);
    }
    for (let cx = STEP0_ICE.from; cx <= STEP0_ICE.to; cx++) expect(cellAt(cx, FLOOR), `Eis ${cx}`).toBe(Cell.Ice);
    expect(STEP0_ICE.to + 1).toBe(STEPS[0]!.from);
    expect(STEPS[2]!.feet - PLATEAU.feet).toBe(1);
    expect(PLATEAU.from).toBe(STEPS[2]!.to + 1);
  });

  it('von unten sieht ein Pinguin Kraxel nicht: wer am Fuß einer Stufe wartet, sieht ihn 20 s auf seiner Stufe watscheln', () => {
    for (let k = 0; k < 3; k++) {
      const st = STEPS[k]!;
      const s = createGame(L);
      for (const e of s.enemies) if (e.body.x < st.from * TILE && e.body.x > CHASM.from * TILE) e.alive = false; // die unteren sind im echten Lauf schon vorbei
      placePlayer(s, st.from - 1, st.feet + 1);
      const p = play(s, 512, true);
      const e = penguinOn(s, st);
      for (let i = 0; i < 20 * 60; i++) {
        p.step({});
        expect(e.body.x >= st.from * TILE - 1 && e.body.x + e.body.w <= (st.to + 1) * TILE + 1, `Stufe ${k + 1} nach ${i} Schritten`).toBe(true);
      }
      expect(e.active, `Stufe ${k + 1}: wach`).toBe(true);
      expect(has(p.events, 'penguinSlide'), `Stufe ${k + 1}`).toBe(false);
    }
  });

  it('Technik: unten warten, bis der Pinguin weit rechts ist, hinauf, auf dem Eis bremsen und ihn überspringen; egal wann Kraxel ankommt', () => {
    for (let k = 0; k < 3; k++) {
      const st = STEPS[k]!;
      for (const viewW of [256, 416, 512]) {
        for (const wait of [0, 0.5, 1, 2, 3, 5]) {
          const s = createGame(L);
          s.rocks = [];
          for (const e of s.enemies) if (e.body.x < st.from * TILE && e.body.x > CHASM.from * TILE) e.alive = false;
          placePlayer(s, st.from - 2, (k === 0 ? FLOOR : STEPS[k - 1]!.feet) - 1);
          const p = play(s, viewW, true);
          p.step({}, 2 + Math.round(wait * 60));
          const e = penguinOn(s, st);
          const view = slideInView(p, viewW);
          climbStep(s, p, k, view.check);
          const name = `Stufe ${k + 1}, Bild ${viewW}, nach ${wait} s`;
          expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
          expect(!e.alive || enemyMid(e) < midX(s) - 24, `${name}: vorbei`).toBe(true);
          expect(has(p.events, 'hurt'), name).toBe(false);
          expect(has(p.events, 'death'), name).toBe(false);
        }
      }
    }
  }, 30_000);

  it('wer ohne Enzian blind die Stufen hinaufrennt oder -geht und nur an den Stufen springt, wird jedes Mal getroffen', () => {
    let runs = 0;
    for (const viewW of [256, 512]) {
      for (const wait of [0, 0.5, 1, 1.5, 2, 3]) {
        for (const hopHold of [8, 12, 20]) {
          for (const walk of [false, true]) {
            const s = createGame(L, undefined, { helm: true });
            s.rocks = [];
            placePlayer(s, LONG_ICE.from, FLOOR - 1);
            const p = play(s, viewW, true);
            p.step({}, 2 + Math.round(wait * 60));
            let jumping = 0;
            for (let i = 0; i < 900 && s.phase === 'playing' && midCol(s) < PLATEAU.from + 3 && !has(p.events, 'hurt'); i++) {
              const b = s.player.body;
              const wall = s.grid.isSolid(Math.floor((b.x + b.w + 1) / TILE), Math.floor((b.y + b.h - 1) / TILE));
              const edge = b.x + b.w >= CHASM.from * TILE - 2 && b.x < CHASM.from * TILE;
              if (s.player.grounded && jumping <= 0 && (wall || edge)) jumping = edge ? 40 : hopHold;
              p.step({ right: !(walk && i % 20 === 19), jump: jumping-- > 0 });
            }
            runs++;
            expect(has(p.events, 'hurt'), `Bild ${viewW}, nach ${wait} s, halten ${hopHold}, ${walk ? 'gehend' : 'rennend'}`).toBe(true);
          }
        }
      }
    }
    expect(runs).toBe(72);
  }, 30_000);
});

describe('Level 2-4: Gruben', () => {
  it('die Gruben laut Raster: Grube A und B (je 3), die Kette, Spalte 1 (3 + 2), die Schlucht (3) und Spalte 2 (3 + 2); die Ränder der Sprunggruben gleich hoch', () => {
    expect(pits()).toEqual(PITS);
    for (const pit of JUMP_PITS) {
      expect(pit.to - pit.from + 1, nameOf(pit)).toBe(3);
      expect(surface(pit.from - 1), nameOf(pit)).toBe(FLOOR);
      expect(surface(pit.to + 1), nameOf(pit)).toBe(FLOOR);
      for (let cx = pit.from; cx <= pit.to; cx++) expect(cellAt(cx, FLOOR + 1), `${nameOf(pit)}: Eiswasser`).toBe(Cell.Water);
    }
  });

  it('Eis-Regel: vor keiner Grube liegen mehr als 6 Eiskacheln, außer vor der Schlucht, die man schon vom Dach aus sieht (Review #5); vor Spalte 2 liegen 4', () => {
    for (let cx = ICE_START.from; cx <= ICE_START.to; cx++) expect(cellAt(cx, FLOOR), `Eisfleck am Start ${cx}`).toBe(Cell.Ice);
    expect(ICE_START.to - ICE_START.from + 1).toBeLessThanOrEqual(6);
    expect(PITS.filter((p) => iceBefore(p.from) > 6)).toEqual([CHASM]);
    expect(PITS.filter((p) => iceBefore(p.from) > 0)).toEqual([CHASM, CREV_2.gapA]);
    expect(iceBefore(CREV_2.gapA.from)).toBe(ICE_2.to - ICE_2.from + 1);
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

  it('kein Gegner steht direkt an einer Landestelle (3 Kacheln hinter Gruben, Spalten und am Anfang jeder Stufe)', () => {
    const landings = [...OBSTACLES, ...CREVS.map((c) => ({ from: c.edge + 1, to: c.face - 1, kind: c.name })),
      ...STEPS.map((st) => ({ from: st.from - 1, to: st.from - 1, kind: 'Stufe' }))];
    for (const o of landings) expect(spawns('penguin').filter((e) => e.cx > o.to && e.cx <= o.to + 3), nameOf(o)).toEqual([]);
  });

  it('Pinguine nehmen niemandem die Landung, mit echter Kamera und wartendem Spieler (Sprunggruben, hochkant und quer)', () => {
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

describe('Level 2-4: Kamera', () => {
  const HALF = { minPx: TILE / 2 };

  it('von jeder Absprungstelle ist die Landestelle zu sehen (hochkant): Gruben, Polster, Lippen, die Schlucht vom Dach, die Stufen von unten', () => {
    for (const o of OBSTACLES) expect(inView(o.from - 1, o.feet - 1, o.to + 2, o.feet, 256, HALF), nameOf(o)).toBe(true);
    for (const c of CREVS) {
      expect(inView(c.edge, c.feet - 1, c.pad.to, c.pad.cy, 256, HALF), `${c.name}: Polster`).toBe(true);
      expect(inView(c.edge, c.feet - 1, c.lip.cx, c.lip.cy, 256, HALF), `${c.name}: Lippe`).toBe(true);
      expect(inView(c.edge, c.feet - 1, c.face + 1, c.high, 256, HALF), `${c.name}: oben`).toBe(true);
    }
    expect(inView(RIDGE.to, RIDGE.feet - 1, STEP_DOWN.from + 1, STEP_DOWN.feet, 256, HALF), 'vom Grat hinab auf den Absatz').toBe(true);
    expect(inView(STEP_DOWN.to, STEP_DOWN.feet - 1, SHELF.from + 1, SHELF.feet, 256, HALF), 'vom Absatz hinab aufs Dach').toBe(true);
    // Vom Dach liegt die Eisoberfläche mit ganzer Reihe im Bild (nicht nur ein Streifen), ebenso die Lücke der Schlucht und ihr Ufer.
    expect(inView(SHELF.to, SHELF.feet - 1, SHELF.to + 2, FLOOR, 256), 'vom Dach hinab aufs Eis').toBe(true);
    for (const cx of [CHASM.from, CHASM.to, CHASM.to + 1]) expect(inView(SHELF.to, SHELF.feet - 1, cx, FLOOR, 256), `vom Dach die Schlucht, Spalte ${cx}`).toBe(true);
    expect(inView(TABLE_1.to, TABLE_1.feet - 1, TABLE_1.to + 2, FLOOR, 256, HALF), 'vom Tisch 1 hinab').toBe(true);
    expect(inView(TABLE_2.to, TABLE_2.feet - 1, TABLE_2.to + 2, FLOOR, 256, HALF), 'vom Tisch 2 hinab').toBe(true);
  });

  it('vom Fuß jeder Stufe sieht man die Stufe bis zum Startplatz ihres Pinguins (hochkant)', () => {
    STEPS.forEach((st, k) => {
      const below = k === 0 ? FLOOR : STEPS[k - 1]!.feet;
      for (let cx = st.from; cx <= st.from + 8; cx++) expect(inView(st.from - 1, below - 1, cx, st.feet - 1, 256), `Stufe ${k + 1}, Zelle ${cx}`).toBe(true);
    });
  });

  it('zeigt Edelweiß 1 vom Fels neben dem Nest und Edelweiß 2 vom Grat am Serac, hochkant und quer', () => {
    for (const w of [256, 416]) {
      expect(inView(NEST.x1 + 1, FLOOR - 1, edelweiss(0).cx, edelweiss(0).cy, w), `E1, Bild ${w}`).toBe(true);
      expect(inView(SERAC.x0 - 2, RIDGE.feet - 1, edelweiss(1).cx, edelweiss(1).cy, w), `E2, Bild ${w}`).toBe(true);
    }
  });

  it('die Zapfen hängen im Bild, bevor Kraxel sie auslöst, und vom Warteplatz auf dem Eis ist der Pinguin auf der linken Tischhälfte zu sehen (hochkant)', () => {
    for (const r of LANE_1) expect(inView(r.cx - 2, FLOOR - 1, r.cx, r.cy, 256), `Zapfen ${r.cx}`).toBe(true);
    for (const r of LANE_2) expect(inView(r.cx - 2, PLATEAU.feet - 1, r.cx, r.cy, 256), `Zapfen ${r.cx}`).toBe(true);
    for (let cx = TABLE_1.from; cx <= TABLE_1.from + 2; cx++) expect(inView(Math.floor(WAIT_P1), FLOOR - 1, cx, TABLE_1.feet - 1, 256), `Tisch 1, ${cx}`).toBe(true);
    for (let cx = TABLE_2.from; cx <= TABLE_2.from + 2; cx++) expect(inView(WAIT_D.to, FLOOR - 1, cx, TABLE_2.feet - 1, 256), `Tisch 2, ${cx}`).toBe(true);
  });
});

describe('Level 2-4: natürlicher Spieler', () => {
  // Er hält rechts und springt voll, sobald ein Hindernis 0,5–3 Kacheln vor ihm liegt (auch dünnes Eis); er wartet nicht, kraxelt nicht und
  // reagiert nicht auf Gegner. Jede Variante endet an einer der erlaubten, einzeln begründeten Stellen (erlaubte Menge, keine Karte).
  /** Ordnet ein Ende der Stelle zu, an der es passiert ist. */
  const where = (kachel: number) => {
    if (kachel >= PIT_A.from - 1 && kachel < WAIT_1.from) return nameOf(PIT_A);
    if (kachel >= WAIT_1.from && kachel <= TABLE_1.to + 1) return 'Pinguin 1';
    if (kachel >= TUNNEL_1.x0 && kachel <= TUNNEL_1.x1) return 'Gasse 1';
    if (kachel >= PIT_B.from - 1 && kachel < WAIT_D.from) return nameOf(PIT_B);
    if (kachel >= WAIT_D.from && kachel <= TABLE_2.to + 1) return 'Kette';
    if (kachel >= CREV_1.edge - 1 && kachel <= CREV_1.face) return 'Spalte 1';
    if (kachel >= SHELF.to - 1 && kachel <= CHASM.to + 1) return 'Schlucht';
    if (kachel >= LANDING.from && kachel <= STEPS[2]!.to + 1) return 'Stufen';
    if (kachel >= TUNNEL_2.x0 && kachel <= TUNNEL_2.x1) return 'Gasse 2';
    if (kachel >= ICE_2.from - 1 && kachel <= CREV_2.face) return 'Spalte 2';
    return `unbekannt bei ${kachel.toFixed(1)}`;
  };
  function results(l: LevelData, viewW: number): Record<string, string> {
    const got: Record<string, string> = {};
    for (const walk of [false, true]) {
      for (const trigger of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const r = natuerlicherSpieler(l, trigger, walk, viewW, 6000);
        got[`${walk ? 'gehen' : 'rennen'} ${trigger}`] = r.ende === 'ziel' || r.ende === 'falscherAusgang' ? r.ende : `${r.ende === 'tod' ? '' : 'zeit '}${where(r.kachel)}`.trim();
      }
    }
    return got;
  }

  // Ab P (kein Ziel-Boden, wie 2-2 und 2-3; begründet: Auf dem Weg rutschen fünf freie Pinguine heran, und der natürliche Spieler reagiert
  // auf keinen; dazu zwei Polster, die er nur trifft, wenn er zufällig passend abspringt):
  // - Grube A (16–18, 3 breit, auf Fels): Wer im Gehen 1,5–3 Kacheln vor der Kante abspringt, springt zu kurz (ein Sprung aus dem Gehen
  //   trägt etwa 4,2 Kacheln). Die Grube ist vom Eisfleck davor voll zu sehen; wer an der Kante springt, kommt hinüber (Test „Gruben“).
  // - Pinguin 1 und Kette (Pinguin 2): Sie rutschen auf ihn zu. Beide sind im Bild, wenn sie ansetzen, und wer wartet und springt, überlebt
  //   (Technik-Tests); dünnes Eis bricht ihm nicht, er rennt darüber.
  // - Spalte 1: Er springt an der Kante und verfehlt je nach Absprung das Polster oder federt unter die Lippe. Polster und Lippe sind von der
  //   Kante zu sehen (Kamera-Test), wer im Gehen oder aus dem Stand abspringt und rechts hält, kommt hinauf (Technik-Test).
  // - Schlucht, Stufen und Spalte 2: wie ab dem Steinmännchen und ab der Hochfläche.
  const ERLAUBT_P = [nameOf(PIT_A), 'Pinguin 1', 'Kette', 'Spalte 1', 'Schlucht', 'Stufen', 'Spalte 2', 'ziel'];
  for (const viewW of [256, 416, 512]) {
    it(`ab P: endet an einer begründeten Stelle (Bild ${viewW})`, () => {
      expectOutcomes(results(L, viewW), ERLAUBT_P);
    });
  }

  // Ab dem Steinmännchen (kein Ziel-Boden; begründet: die Eisstufen verlangen dreimal Warten auf einen Pinguin):
  // - Schlucht (139–141): Rennend mit 2,5–3 und gehend mit 1,5–2 Kacheln Auslöse-Entfernung springt er noch unter der Galerie ab, stößt an,
  //   landet wieder auf dem Dach und springt von dessen letzter Kachel gleich noch einmal, ohne Renntempo. Das trägt nicht über die 7 Kacheln
  //   bis zum Ufer (Tests „Dachende“). Schlucht und Ufer sind vom Dach aus zu sehen, bevor er aufs Eis kommt (Review #5); wer mit Renntempo
  //   am Dachende springt oder hinabfällt und an der Kante springt, kommt hinüber. Die übrigen Varianten kommen hinüber und enden auf den
  //   Stufen: rennend in einem Sprung vom Dachende oder nach dem Anstoßen mit einem Sprung an der Kante, gehend knapp vor der Kante gelandet
  //   und sofort weitergesprungen.
  // - Stufen: Der Pinguin der Stufe rutscht ihm entgegen, sobald er oben ist; er ist von unten ganz zu sehen und wer unten wartet, hinaufspringt
  //   und ihn kommen lässt, überlebt (Technik-Test). Blind hinauf wird man jedes Mal getroffen (eigener Test).
  const ERLAUBT_S = ['Schlucht', 'Stufen', 'Spalte 2', 'ziel'];
  for (const viewW of [256, 512]) {
    it(`ab dem Steinmännchen: endet an der Schlucht, auf den Stufen, an Spalte 2 oder zufällig am Ziel (Bild ${viewW})`, () => {
      expectOutcomes(results(variant({ start: [CHECKPOINT.cx + 1, SHELF.feet - 1] }), viewW), ERLAUBT_S);
    });
  }

  // Ab der Hochfläche: durch Gasse 2 (er wird nie getroffen) an Spalte 2. Mindestens 4 Varianten erreichen das Gipfelkreuz.
  // - Spalte 2: Rennend mit kurzer Auslöse-Entfernung springt er an der Eiskante mit Renntempo ab und fliegt übers Polster (Test „an der
  //   Eiskante bremsen“); gehend mit weiter Auslöse-Entfernung springt er zu früh und fällt vor dem Polster ins Wasser. Polster und Lippe
  //   sind von der Kante zu sehen; wer an der Kante bremst und abspringt, kommt hinauf (Technik-Test).
  for (const viewW of [256, 512]) {
    it(`ab der Hochfläche: endet am Gipfelkreuz oder begründet an Spalte 2 (Bild ${viewW})`, () => {
      expectOutcomes(results(variant({ start: [PLATEAU.from + 3, PLATEAU.feet - 1] }), viewW), ['ziel', 'Spalte 2'], 4);
    });
  }
});

describe('Level 2-4: Weg von P bis Z', () => {
  it('Review #3: wer am Steinmännchen ohne Helm und ohne Item neu startet, kommt ohne Kisten bis ins Ziel', () => {
    const s = createGame(L, undefined, { special: 'crampons' });
    s.checkpoint = 0;
    respawn(s); // legt Gegner, Zapfen und Kisten neu an: Gasse 2 läuft also mit
    expect(s.rocks.length).toBe(ICICLES.length);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    const p = play(s, 256, true);
    p.step({}, 2);
    route.drop(s, p);
    route.steps(s, p);
    route.finish(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(has(p.events, 'hurt')).toBe(false);
    expect(has(p.events, 'death')).toBe(false);
    expect([...p.events].some((e) => e.type === 'powerUp')).toBe(false);
  }, 30_000);

  for (const opts of [{}, { helm: true }, { special: 'crampons' as const }] as Opts[]) {
    it(`ohne Gegner von P bis Z erreicht das Gipfelkreuz ${JSON.stringify(opts)}`, () => {
      const s = calm(L, opts);
      const p = play(s);
      p.step({}, 2);
      route.start(s, p);
      route.chain(s, p);
      route.ridge(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.drop(s, p);
      route.steps(s, p);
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
      const view = slideInView(p, viewW);
      p.step({}, 2);
      route.start(s, p, view.check);
      route.chain(s, p, view.check);
      route.ridge(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      route.drop(s, p);
      route.steps(s, p, view.check);
      route.finish(s, p);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect(s.enemies.filter((e) => e.active).length, 'alle Pinguine waren wach').toBe(5);
      expect(view.seen.n, 'alle sind gerutscht, jeder im Bild').toBeGreaterThanOrEqual(5);
      expect(s.enemies.filter((e) => !e.alive).length, 'mindestens Pinguin 1 bis 3 sind ins Eiswasser gerutscht').toBeGreaterThanOrEqual(3);
      expect(count(p.events, 'rockWarn'), 'die Eiszapfen haben gewarnt').toBe(ICICLES.length);
    }, 30_000);
  }
});

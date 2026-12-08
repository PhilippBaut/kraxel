// Festung 2-F „Frostburg“: Aufbau, Burgtor, Burggraben (Kette aus dünnem Eis mit Pinguin 1), Zapfenhalle, Eispfeiler über der Zisterne,
// Eisstufen mit den Pinguinen 2 und 3, die Kiste vor der Tür, Gruben, Kamera, natürlicher Spieler, der Weg von P in die Arena und der Kampf
// gegen Frostbock Ferdl bis zum Gipfelkreuz. Alle Wege laufen über echte Eingabe-Skripte mit durchgehendem Eingabe-Takt; nichts wird in die
// Arena oder zum Kreuz teleportiert (`placePlayer` setzt nur Startstellen).
//
// Steigerung gegenüber 1-F und 2-4 (Zählung aus den Level-Texten; „frei“ heißt: nicht in einer Mulde, der Pinguin kann Kraxel erreichen;
// „Weg“ ist P bis zur Tür bzw. bis Z):
//
// | Level | Weg                 | Gegner                                         | Gruben (Breite)                                   | Pflicht-Techniken                                                  |
// |-------|---------------------|------------------------------------------------|---------------------------------------------------|--------------------------------------------------------------------|
// | 1-F   | 123 Kacheln + Arena | 3 (2 Käfer, 1 Schnecke), 7 Brocken,            | 8: 3, 6, 2, 2, 3, 2 (Pfeilerlücken), 12 und 5     | Anlauf, Steinschlag, 2 Steinplatten abpassen, Murmelkönig          |
// |       |                     | Murmelkönig                                    | (mit Steinplatten)                                |                                                                    |
// | 2-4   | 228 Kacheln         | 5 Pinguine (alle frei auf Eis), 6 Zapfen über  | 5: 3, 3, 3 (nach 13 Eis), Spalte 1 (3 + Polster   | über 5 freie Pinguine springen, auf Eis bremsen, 2 Zapfengassen auf|
// |       |                     | Eis                                            | + 2), Spalte 2 (3 + Polster + 2); dazu 1 Kette D  | Eis, Kette mit Pinguin, 2 Polster zu einer Lippe, 3 Eisstufen      |
// | 2-F   | 124 Kacheln + Arena | 3 Pinguine (alle frei auf Eis), 4 Zapfen (3    | 7: A 3 (nach 5 Eis), C 2, B 3 (nach 15 Eis und 3  | Torzapfen, Kette mit Pinguin, Zapfenhalle auf Eis mit Bremsstelle  |
// |       |                     | über Eis), Frostbock Ferdl auf Eisboden (je    | Fels, danach 3 Fels Ufer), Zisterne: 4 Lücken je  | vor Grube B, kurzes Ufer, 3 Eispfeiler, 2 Eisstufen mit Pinguin,   |
// |       |                     | Aufprall 2 Zapfen)                             | 2 zwischen 3 Eispfeilern (je 2); dazu 1 Kette D   | Bosskampf auf Eis: Ansturm in 3 Tempi überspringen, Zapfen meiden  |
//
// Je 100 Kacheln Weg hat 2-F 2,4 freie Pinguine (2-4: 2,2), 3,2 Zapfen (2-4: 2,6) und 5,6 Gruben (2-4: 2,2), dazu den Kampf. Neu sind die
// Eispfeiler über der Zisterne: 2 Kacheln Eis zwischen Eiswasser. Im Gehtempo hält die Eiskante Kraxel (Eiswelt-Regeln), mit Renntempo
// fliegt er schon über das kurze Ufer davor. Am Ende kämpft Kraxel auf einem Eisboden gegen einen Boss, der von Treffer zu Treffer
// schneller wird. Fair bleibt es so: Jede Gefahr ist vorher im Bild, jede Pflichtstelle geht ohne Items und hat eine sichere Technik, und
// das Steinmännchen steht direkt vor der Tür (Neustart vor dem Kampf, ohne Items: der Kampf geht auch so).
import { describe, expect, it } from 'vitest';
import { TILE, VIEW_H } from '../config.ts';
import { BOSS_LIE } from '../core/boss.ts';
import { FROST_CHARGE, FROST_CHARGE_STEP, FROST_STUN } from '../core/frostbock.ts';
import { createGame, respawn } from '../core/game.ts';
import type { GameState } from '../core/game.ts';
import { TileGrid } from '../core/grid.ts';
import { BOSS_FROSTBOCK, parseLevel, validateLevel } from '../core/level.ts';
import type { LevelData } from '../core/level.ts';
import { natuerlicherSpieler, placePlayer, runGame } from '../core/test-helpers.ts';
import { DEFAULT_TUNING } from '../core/tuning.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent, Held } from '../core/types.ts';
import { LEVELS } from './index.ts';
import {
  count, dodge, enemyMid, exitOf, expectOutcomes, feetRow, goTo, goToX, has, hopOver, jumpTo, levelKit, midCol, midX, nameOf, penguinOn,
  play, slideInView, standsAt, steer, toEdge, walkRight,
} from './level-kit.ts';
import type { Opts, Play } from './level-kit.ts';

const L = parseLevel('2-F', LEVELS['2-F']);
const G = TileGrid.fromLevel(L);
const { cellAt, solid, calm, still, spawns, crates, rockAt, surface, pits, iceBefore, runUp, variant, inView } = levelKit(L, G);

// Stellen aus 2-F.txt als (Spalte, Reihe). „Füße“ meint die Reihe, auf deren Oberkante Kraxel steht.
const FEET = 13;                                            // Burgboden, auch in der Arena; Eiswasser liegt darunter (Reihen 14–15)
const CEIL = 4;                                             // Burgdecke: Reihen 0–4 sind überall fest
const GATE = { x0: 6, x1: 9, bottom: 8 };                   // Torwand: hängt bis Reihe 8 herab, darunter 4 Reihen Durchgang über Fels
const GATE_ROCK = { cx: 8, cy: 9 };                         // Zapfen unter der Torwand, über Fels
const ICE_GATE = { from: 11, to: 15 };                      // Eis hinter dem Tor, endet an Grube A
const PIT_A = { from: 16, to: 18 };                         // Grube A (Eiswasser), in sie rutscht Pinguin 1
const WAIT_1 = { from: 19, to: 21 };                        // Fels vor der Kette: Landeplatz und Warteplatz
const CHAIN = { from: 22, to: 26 };                         // Kette aus dünnem Eis über dem Burggraben
const TABLE = { from: 27, to: 31, feet: 12 };               // Eistisch mit Pinguin 1, direkt hinter der Kette
const PIT_C = { from: 34, to: 35 };                         // Grube C hinter dem Tisch: ein Pinguin, der Kraxel nachrutscht, landet darin
const HALL = { x0: 40, x1: 55, ceil: 9 };                   // Zapfenhalle: Massiv Reihen 0–9, darunter drei Reihen frei
const HALL_ICE = { from: 40, to: 54 };                      // Eisboden der Halle; danach 3 Kacheln Fels bis Grube B
const LANE = [{ cx: 43, cy: 10 }, { cx: 47, cy: 10 }, { cx: 51, cy: 10 }];
const PIT_B = { from: 58, to: 60 };
const BANK_W = { from: 61, to: 63 };                        // Fels vor der Zisterne
const PILLARS = [{ x0: 66, x1: 67 }, { x0: 70, x1: 71 }, { x0: 74, x1: 75 }]; // Eispfeiler, je 2 breit, aus dem Zisternenboden
const GAPS = [{ from: 64, to: 65 }, { from: 68, to: 69 }, { from: 72, to: 73 }, { from: 76, to: 77 }];
const BANK_E = { from: 78, to: 81 };                        // Fels hinter der Zisterne, Fuß von Stufe 1
const STEPS = [{ from: 82, to: 91, feet: 11 }, { from: 92, to: 101, feet: 9 }]; // Eisstufen, je 2 hoch, Pinguin auf jeder
const LEDGE = { from: 102, to: 103, feet: 11 };             // Absatz hinter Stufe 2, auf halber Höhe hinab in die Vorkammer
const ANTE = { from: 104, to: 127 };                        // Vorkammer bis zur Tür
const KIT_HUMPS = [112, 119];                               // Höcker um die Kiste (Pferch)
const KIT = { cx: 115, cy: 9 };                             // Kiste: Helm, mit Helm die Steigeisen
const CHECKPOINT = { cx: 126, cy: FEET - 1 };               // Steinmännchen direkt vor der Tür
const ARENA = { x0: 128, x1: 143 };
const DOOR = ARENA.x0 - 1;
const BOSS = { cx: 139, cy: FEET - 1 };                     // Zelle unten links des Frostbocks
const ICICLES = [GATE_ROCK, ...LANE];
const JUMP_PITS = [PIT_A, PIT_C, PIT_B, GAPS[0]!];          // Gruben, die vom Fels aus übersprungen werden
const ALL_PITS = [PIT_A, CHAIN, PIT_C, PIT_B, ...GAPS];

const solidCell = (cx: number, cy: number) => solid(cx, cy);
const bossMid = (s: GameState) => s.boss!.body.x + s.boss!.body.w / 2;
const onPillar = (s: GameState, pl: { x0: number; x1: number }) => standsAt(s, FEET) && midX(s) >= pl.x0 * TILE && midX(s) < (pl.x1 + 1) * TILE;

/** Wartet am Fuß der Stufe `k`, bis ihr Pinguin weit rechts nach rechts watschelt, springt hinauf, bremst und lässt ihn kommen. */
function climbStep(s: GameState, p: Play, k: number, check?: () => void): void {
  const st = STEPS[k]!;
  const e = penguinOn(s, st);
  if (s.enemies.length > 0) expect(e, `Pinguin auf Stufe ${k + 1}`).toBeDefined();
  toEdge(s, p, st.from - 1);
  if (e) p.until({}, () => !e.alive || (enemyMid(e) >= (st.from + 7) * TILE && e.dir > 0), 900);
  jumpTo(s, p, () => (st.from + 1.5) * TILE);
  expect(standsAt(s, st.feet), `auf Stufe ${k + 1}`).toBe(true);
  if (e?.alive) dodge(s, p, e, (st.from + 1.5) * TILE, 1200, check);
}

/**
 * Von der Kante `edge` gezielt auf die vordere Hälfte des Pfeilers `pl` springen (in der Luft bremsen) und ausrutschen lassen: Kraxel
 * landet mit Restschwung und rutscht zur Mitte.
 */
function pillarJump(s: GameState, p: Play, edge: number, pl: { x0: number; x1: number }): void {
  toEdge(s, p, edge);
  p.step({}, 10);
  jumpTo(s, p, () => (pl.x0 + 0.5) * TILE);
  p.until({}, () => Math.abs(s.player.body.vx) < 1, 120);
}

/** Öffnet die Kiste vor der Tür mit einem Kopfstoß und holt das Item, das herauskommt. */
function takeKit(s: GameState, p: Play): GameEvent[] {
  const ev: GameEvent[] = [];
  goTo(s, p, KIT.cx);
  ev.push(...p.step({ jump: true }, 10), ...p.step({}, 40));
  const item = s.pickups.find((it) => it.kind === 'item' && !it.taken)!;
  expect(item, 'Item aus der Kiste').toBeDefined();
  for (let i = 0; i < 600 && !item.taken; i++) ev.push(...p.step(steer(s, item.body.x + item.body.w / 2)));
  expect(item.taken, 'Item geholt').toBe(true);
  return ev;
}

// Abschnitte des Hauptwegs. Jeder beginnt dort, wo der vorige endet; zusammen ergeben sie den Weg von P in die Arena.
const route = {
  /** Unter dem Torzapfen durch, übers Eis an die Kante von Grube A, aus dem Stand hinüber; Pinguin 1 kommen lassen und überspringen. */
  gate(s: GameState, p: Play, check?: () => void) {
    walkRight(s, p, ICE_GATE.from + 1);
    hopOver(s, p, PIT_A);
    expect(standsAt(s, FEET) && midCol(s) > WAIT_1.from, 'hinter Grube A').toBe(true);
    if (s.enemies.length > 0) { // ohne Gegner (`calm`) gibt es nichts zu überspringen
      const e = penguinOn(s, TABLE);
      expect(e, 'Pinguin 1 auf seinem Tisch').toBeDefined();
      dodge(s, p, e, (WAIT_1.to + 1) * TILE - 7, 1200, check);
      expect(e.alive, 'Pinguin 1 ist in Grube A gerutscht').toBe(false);
    }
  },
  /** Über die Kette und den Tisch, über Grube C, zügig durch die Zapfenhalle an die Kante von Grube B und hinüber. */
  hall(s: GameState, p: Play) {
    walkRight(s, p, TABLE.to + 1.5);
    p.until({}, () => s.player.grounded, 60);
    hopOver(s, p, PIT_C);
    expect(standsAt(s, FEET) && midCol(s) > PIT_C.to + 1, 'hinter Grube C').toBe(true);
    walkRight(s, p, PIT_B.from - 3);
    hopOver(s, p, PIT_B);
    expect(standsAt(s, FEET) && midCol(s) > BANK_W.from, 'hinter Grube B').toBe(true);
  },
  /** Von Pfeiler zu Pfeiler: an die Kante, kurz stehen, gezielt auf die vordere Pfeilerhälfte; vom letzten aufs Ufer. */
  pillars(s: GameState, p: Play) {
    PILLARS.forEach((pl, i) => {
      pillarJump(s, p, i === 0 ? BANK_W.to : PILLARS[i - 1]!.x1, pl);
      expect(onPillar(s, pl), `auf Pfeiler ${i + 1}`).toBe(true);
    });
    toEdge(s, p, PILLARS[2]!.x1);
    p.step({}, 10);
    jumpTo(s, p, () => (BANK_E.from + 1.5) * TILE);
    expect(standsAt(s, FEET) && midCol(s) > BANK_E.from, 'am Ufer hinter der Zisterne').toBe(true);
  },
  /** Die zwei Eisstufen: jeweils unten warten, hinauf, bremsen, den Pinguin überspringen. */
  steps(s: GameState, p: Play, check?: () => void) {
    for (let k = 0; k < STEPS.length; k++) climbStep(s, p, k, check);
  },
  /** Über den Absatz hinab in die Vorkammer, über die Höcker (wenn `kit`, mit dem Item aus der Kiste) zum Steinmännchen und durch die Tür. */
  door(s: GameState, p: Play, kit = false) {
    walkRight(s, p, ANTE.from + 1);
    p.until({}, () => s.player.grounded, 60);
    expect(standsAt(s, FEET), 'in der Vorkammer').toBe(true);
    if (kit) {
      walkRight(s, p, KIT_HUMPS[0]! + 1.5);
      takeKit(s, p);
    }
    walkRight(s, p, CHECKPOINT.cx + 0.5);
    expect(s.checkpoint, 'Steinmännchen').toBe(0);
    walkRight(s, p, ARENA.x0 + 0.9);
    expect(s.arena!.closed, 'die Tür ist zu').toBe(true);
  },
};

/** Der ganze Weg von P durch die Tür. */
function toArena(s: GameState, p: Play, check?: () => void, kit = false): void {
  route.gate(s, p, check);
  route.hall(s, p);
  route.pillars(s, p);
  route.steps(s, p, check);
  route.door(s, p, kit);
}

/** Aktive Zapfen (warnen oder fallen) als Mitten (px). */
const activeIcicles = (s: GameState) => s.rocks.filter((r) => r.state === 'warn' || r.state === 'fall').map((r) => r.body.x + r.body.w / 2);

/**
 * Kampf-Skript wie ein Spieler, der nur sieht, was das Bild zeigt (Phase, Körper, Staub über den Zapfen):
 * - Scharren und Umdrehen: zur Wartestelle `spot` Kacheln vor der Wand, die dem Frostbock gegenüberliegt. Vor einem Zapfen, der warnt oder
 *   fällt, bleibt Kraxel stehen (eine Kachel Abstand), bis er zerplatzt ist.
 * - Ansturm: springen, sobald der Frostbock in `ttc` Sekunden bei Kraxel wäre; in der Luft gegen seine Laufrichtung über ihn hinweg, bis er
 *   unter Kraxel durch ist. Kraxel landet hinter ihm, der Frostbock prallt an die Wand.
 * - Benommen: auf seinen Kopf springen (in der Luft auf seine Mitte zu, mit Bremsweg). Nach dem Treffer weg von ihm, nicht unter einen Zapfen.
 * Endet beim Sieg, bei Tod, wenn `stop` gilt, oder nach `maxSec` Sekunden.
 */
function fight(s: GameState, p: Play, o: { spot?: number; ttc?: number; maxSec?: number; stop?: () => boolean } = {}): void {
  const a = s.arena!, lo = a.x0 * TILE, hi = (a.x1 + 1) * TILE;
  const spot = o.spot ?? 3, ttc = o.ttc ?? 0.25, hold = 20;
  let jumpAt = -1, attackAt = -1;
  for (let i = 0; i < 60 * (o.maxSec ?? 40) && s.phase === 'playing' && s.boss!.phase !== 'defeated' && !(o.stop?.() ?? false); i++) {
    const b = s.boss!, pb = s.player.body, x = midX(s), bx = bossMid(s);
    const openRight = bx < (lo + hi) / 2; // der Frostbock steht links: Kraxel wartet rechts
    const wallSpot = openRight ? hi - (spot + 0.5) * TILE : lo + (spot + 0.5) * TILE;
    const side = (d: number): Partial<Held> => (d < 0 ? { left: true } : { right: true });
    if (b.phase !== 'charge' && s.player.grounded) jumpAt = -1;
    if (b.phase !== 'dazed') attackAt = -1;
    const icy = activeIcicles(s);
    /** Das Ziel, aber vor einem aktiven Zapfen auf dem Weg dorthin halt (Mitten mindestens eine Kachel auseinander). */
    const safe = (tx: number) => {
      let t = tx;
      for (const c of icy) {
        if ((c - x) * (c - t) > 0 && Math.abs(c - t) >= 14) continue;
        const stop = c - Math.sign(c - x || 1) * TILE;
        if (Math.abs(stop - x) < Math.abs(t - x)) t = stop;
      }
      return t;
    };
    let input: Partial<Held> = {};
    switch (b.phase) {
      case 'paw': case 'turn':
        input = steer(s, safe(wallSpot));
        break;
      case 'charge': {
        const front = b.dir > 0 ? b.body.x + b.body.w : b.body.x;
        const gap = ((b.dir > 0 ? pb.x : pb.x + pb.w) - front) * b.dir;
        if (jumpAt < 0 && s.player.grounded && gap > -4 && gap / Math.abs(b.body.vx) <= ttc) jumpAt = i;
        if (jumpAt >= 0) {
          const passed = b.dir > 0 ? b.body.x > pb.x + pb.w : b.body.x + b.body.w < pb.x;
          input = { jump: i - jumpAt < hold, ...(!s.player.grounded && !passed ? side(-b.dir) : {}) };
        } else input = steer(s, safe(wallSpot));
        break;
      }
      case 'dazed': {
        if (b.invuln > 0) { // getroffen: weg vom Frostbock zur offenen Seite, aber nicht unter einen Zapfen
          const flee = openRight ? Math.max(x, bx + 3.5 * TILE) : Math.min(x, bx - 3.5 * TILE);
          input = s.player.grounded ? steer(s, safe(flee)) : Math.abs(x - bx) > 2.5 * TILE ? {} : side(openRight ? 1 : -1);
          break;
        }
        if (attackAt < 0 && s.player.grounded) attackAt = i;
        else if (s.player.grounded && i - attackAt > hold) attackAt = i; // gelandet, ohne zu treffen: neu ansetzen
        const brake = (pb.vx * Math.abs(pb.vx)) / (2 * DEFAULT_TUNING.airAccel);
        const dx = bx - x - brake;
        input = { ...(dx > 3 ? { right: true } : dx < -3 ? { left: true } : {}), jump: attackAt >= 0 && i - attackAt < hold };
        break;
      }
      default:
        break;
    }
    p.step(input);
  }
}

/** Nach dem Sieg zum Gipfelkreuz mitten auf dem Arenaboden; es erscheint erst nach der Liegezeit des Frostbocks. */
function toCross(s: GameState, p: Play): void {
  for (let i = 0; i < 600 && s.phase === 'playing'; i++) p.step(steer(s, (ARENA.x0 + 8.5) * TILE));
}

/** Kraxel startet am Steinmännchen (wie nach einem Neustart dort) und geht durch die Tür. */
function atDoor(opts: Opts = {}, viewW = 256) {
  const s = calm(L, opts);
  placePlayer(s, CHECKPOINT.cx, CHECKPOINT.cy);
  const p = play(s, viewW, true);
  p.step({}, 2);
  walkRight(s, p, ARENA.x0 + 0.9);
  expect(s.arena!.closed, 'die Tür ist zu').toBe(true);
  return { s, p };
}

/** Längste Folge aufeinanderfolgender Zahlen in einer aufsteigenden Liste. */
function longestRun(a: number[]): number {
  let best = 0, cur = 0;
  a.forEach((v, i) => { cur = i > 0 && v === a[i - 1]! + 1 ? cur + 1 : 1; best = Math.max(best, cur); });
  return best;
}

/**
 * Sprung über den anstürmenden Frostbock: `delay` Schritte nach Beginn des Ansturms springen (20 gehalten) und in der Luft gegen seine
 * Laufrichtung drücken, bis er unter Kraxel durch ist. Läuft bis 0,5 s nach dem Aufprall. Gelungen heißt: kein Treffer für Kraxel, der
 * Frostbock prallt an die Wand und ist benommen (oder, nach zwei Treffern, besiegt, wenn Kraxel genau einmal auf ihm landet), und Kraxel steht
 * auf der Seite, von der der Frostbock kam. `speed`: das Tempo des Ansturms (px/s).
 */
function jumpOver(s: GameState, p: Play, delay: number): { ok: boolean; speed: number } {
  const b = s.boss!;
  expect(b.phase, 'der Ansturm hat begonnen').toBe('charge');
  const dir = b.dir, from = p.events.length;
  let bump = -1, speed = 0;
  for (let i = 0; i < 400 && s.phase === 'playing' && (bump < 0 || i < bump + 30); i++) {
    const passed = dir > 0 ? b.body.x > s.player.body.x + s.player.body.w : b.body.x + b.body.w < s.player.body.x;
    const over = i >= delay && !s.player.grounded && b.phase === 'charge' && !passed;
    const ev = p.step({ jump: i >= delay && i < delay + 20, ...(over ? (dir > 0 ? { left: true } : { right: true }) : {}) });
    if (b.phase === 'charge') speed = Math.max(speed, Math.abs(b.body.vx));
    if (bump < 0 && has(ev, 'bossBump')) bump = i;
  }
  const ev = p.events.slice(from);
  const hits = count(ev, 'bossHit');
  const behind = (midX(s) - bossMid(s)) * dir < 0;
  const ok = bump >= 0 && !has(ev, 'hurt') && s.phase === 'playing' && ((b.phase === 'dazed' && hits === 0 && behind) || (b.phase === 'defeated' && hits === 1));
  return { ok, speed };
}

describe('Festung 2-F: Aufbau', () => {
  it('ist gültig ohne Edelweiß, heißt Frostburg, im Burgstil der Welt 2, rund 120 Kacheln Weg plus Arena', () => {
    expect(validateLevel(L, { requireEdelweiss: false, requireGoal: true })).toEqual([]);
    expect(L.name).toBe('Frostburg');
    expect(L.world).toBe(2);
    expect(L.style).toBe('burg');
    expect(L.arena).toEqual(ARENA);
    expect(L.start).toEqual({ cx: 3, cy: FEET - 1 });
    expect(DOOR - L.start.cx).toBeGreaterThanOrEqual(110); expect(DOOR - L.start.cx).toBeLessThanOrEqual(135);
    expect(L.height).toBeGreaterThanOrEqual(14); expect(L.height).toBeLessThanOrEqual(20);
  });

  it('kein Edelweiß, kein Z, kein geheimes Gipfelkreuz: das Kreuz erscheint erst nach dem Sieg', () => {
    for (const kind of ['edelweiss', 'goal', 'secretGoal'] as const) expect(spawns(kind), kind).toEqual([]);
  });

  it('die Arena ist 16 breit, ihr Boden ist ganz aus Eis, darüber 8 Reihen frei unter einer festen Decke; genau ein Frostbock in der rechten Hälfte', () => {
    expect(ARENA.x1 - ARENA.x0 + 1).toBe(16);
    expect(spawns('boss')).toEqual([{ kind: 'boss', ...BOSS, index: BOSS_FROSTBOCK }]);
    expect(BOSS.cx).toBeGreaterThan(ARENA.x0 + 8);
    for (let cx = ARENA.x0; cx <= ARENA.x1; cx++) {
      expect(cellAt(cx, FEET), `Eisboden ${cx}`).toBe(Cell.Ice);
      for (let cy = CEIL + 1; cy < FEET; cy++) expect(solidCell(cx, cy), `frei ${cx},${cy}`).toBe(false);
      for (let cy = 0; cy <= CEIL; cy++) expect(solidCell(cx, cy), `Decke ${cx},${cy}`).toBe(true);
    }
  });

  it('rechts der Arena stehen mindestens 8 Spalten Burgmauer bis zum Levelrand (quer sieht man rechts nur Mauer)', () => {
    expect(L.width - 1 - ARENA.x1).toBeGreaterThanOrEqual(8);
    for (let cx = ARENA.x1 + 1; cx < L.width; cx++) for (let cy = 0; cy < L.height; cy++) expect(solidCell(cx, cy), `Mauer ${cx},${cy}`).toBe(true);
  });

  it('genau ein Steinmännchen, auf Fels direkt vor der Tür; die Tür ist offen, bis Kraxel in der Arena ist', () => {
    expect(spawns('checkpoint')).toEqual([{ kind: 'checkpoint', ...CHECKPOINT, index: 0 }]);
    expect(CHECKPOINT.cx).toBe(DOOR - 1);
    expect(cellAt(CHECKPOINT.cx, FEET)).toBe(Cell.Ground);
    for (let cy = CEIL + 1; cy < FEET; cy++) expect(solidCell(DOOR, cy), `Türspalte ${cy}`).toBe(false);
    expect(surface(DOOR)).toBe(FEET);
  });

  it('vier Zapfen: einer unter der Torwand über Fels, drei unter der Hallendecke über Eis; jeder unter fester Decke, darunter mindestens 3 Reihen frei', () => {
    expect(spawns('fallingRock').map(({ cx, cy }) => ({ cx, cy })).sort((a, b) => a.cx - b.cx)).toEqual(ICICLES);
    expect(ICICLES.length).toBeGreaterThanOrEqual(4);
    for (const r of ICICLES) {
      expect(solidCell(r.cx, r.cy - 1), `Decke über ${r.cx}`).toBe(true);
      let cy = r.cy;
      while (!solidCell(r.cx, cy)) cy++;
      expect(cy - r.cy, `Fallhöhe unter ${r.cx}`).toBeGreaterThanOrEqual(3);
      expect(cy, `Boden unter ${r.cx}`).toBe(FEET);
    }
    expect(cellAt(GATE_ROCK.cx, FEET)).toBe(Cell.Ground);
    for (const r of LANE) expect(cellAt(r.cx, FEET), `Eis unter ${r.cx}`).toBe(Cell.Ice);
  });

  it('drei Pinguine, alle frei auf Eis (Tisch, zwei Stufen); eine Kette aus dünnem Eis; keine Plattformen und keine anderen Gegner', () => {
    expect(spawns('penguin').map(({ cx, cy }) => ({ cx, cy })).sort((a, b) => a.cx - b.cx)).toEqual([{ cx: 30, cy: TABLE.feet - 1 }, { cx: 89, cy: STEPS[0]!.feet - 1 }, { cx: 99, cy: STEPS[1]!.feet - 1 }]);
    for (const e of spawns('penguin')) expect(cellAt(e.cx, e.cy + 1), `Eis unter Pinguin ${e.cx}`).toBe(Cell.Ice);
    const thin = [...L.cells.keys()].filter((i) => L.cells[i] === Cell.ThinIce).map((i) => i % L.width);
    expect(thin).toEqual([22, 23, 24, 25, 26]);
    expect(L.platforms).toEqual([]);
    expect([...spawns('beetle'), ...spawns('snail')]).toEqual([]);
  });

  it('genau eine Item-Kiste: die Steigeisen-Kiste im Pferch der Vorkammer, vor dem Steinmännchen; keine versteckten Kisten', () => {
    const items = [...L.crates.values()].filter((c) => c.kind === 'item');
    expect(items).toEqual([{ kind: 'item', item: 'crampons' }]);
    expect(crates('crampons')).toEqual([KIT]);
    expect(KIT.cx).toBeGreaterThan(KIT_HUMPS[0]!); expect(KIT.cx).toBeLessThan(KIT_HUMPS[1]!);
    for (const hx of KIT_HUMPS) expect(solidCell(hx, FEET - 1) && !solidCell(hx, FEET - 2), `Höcker ${hx}`).toBe(true);
    expect(KIT.cy).toBe(FEET - 4); // per Kopfstoß vom Boden aus
    expect(solidCell(KIT.cx, KIT.cy - 1), 'über der Kiste frei').toBe(false);
    expect(KIT_HUMPS[1]!).toBeLessThan(CHECKPOINT.cx);
    expect([...L.cells].filter((c) => c === Cell.HiddenCrate).length).toBe(0);
  });
});

describe('Festung 2-F: Burgtor', () => {
  it('die Torwand hängt bis Reihe 8, darunter 4 Reihen Durchgang über Fels; dahinter 5 Kacheln Eis bis Grube A', () => {
    for (let cx = GATE.x0; cx <= GATE.x1; cx++) {
      for (let cy = 0; cy <= GATE.bottom; cy++) expect(solidCell(cx, cy), `Torwand ${cx},${cy}`).toBe(true);
      for (let cy = GATE.bottom + 1; cy < FEET; cy++) expect(solidCell(cx, cy), `Durchgang ${cx},${cy}`).toBe(false);
      expect(cellAt(cx, FEET)).toBe(Cell.Ground);
    }
    for (let cx = ICE_GATE.from; cx <= ICE_GATE.to; cx++) expect(cellAt(cx, FEET), `Eis ${cx}`).toBe(Cell.Ice);
    expect(ICE_GATE.to + 1).toBe(PIT_A.from);
    expect(cellAt(ICE_GATE.from - 1, FEET)).toBe(Cell.Ground);
  });

  it('wer unter dem Torzapfen stehen bleibt, wird getroffen; wer im Gehen oder Rennen durchgeht, nicht, egal wann er losgeht', () => {
    const s = calm(L, { helm: true });
    placePlayer(s, GATE_ROCK.cx, FEET - 1);
    const p = play(s);
    p.step({}, 2 * 60);
    expect(has(p.events, 'rockWarn') && has(p.events, 'hurt'), 'stehen geblieben').toBe(true);
    for (const walk of [true, false]) {
      for (const wait of [0, 0.5, 1.3]) {
        const t = calm(L, { helm: true });
        const q = play(t);
        q.step({}, 2 + Math.round(wait * 60));
        for (let i = 0; i < 300 && midCol(t) < ICE_GATE.from; i++) q.step({ right: !(walk && i % 20 === 19) });
        q.step({}, 90);
        const name = `${walk ? 'gehend' : 'rennend'}, nach ${wait} s`;
        expect(count(q.events, 'rockBreak'), `${name}: der Zapfen ist gefallen`).toBe(1);
        expect(has(q.events, 'hurt'), name).toBe(false);
        expect(has(q.events, 'death'), name).toBe(false);
      }
    }
  });
});

describe('Festung 2-F: Burggraben (Kette aus dünnem Eis mit Pinguin 1)', () => {
  it('die Kette liegt über Eiswasser; davor 3 Felskacheln, davor Grube A; Kette höchstens 9; P und S stehen nicht auf D', () => {
    for (let cx = CHAIN.from; cx <= CHAIN.to; cx++) {
      expect(cellAt(cx, FEET), `D bei ${cx}`).toBe(Cell.ThinIce);
      expect(cellAt(cx, FEET + 1), `Wasser unter ${cx}`).toBe(Cell.Water);
    }
    expect(WAIT_1.to + 1).toBe(CHAIN.from);
    expect(WAIT_1.from - 1).toBe(PIT_A.to);
    for (let cx = WAIT_1.from; cx <= WAIT_1.to; cx++) expect(cellAt(cx, FEET), `Fels ${cx}`).toBe(Cell.Ground);
    expect(CHAIN.to - CHAIN.from + 1).toBeLessThanOrEqual(9);
    expect(cellAt(L.start.cx, L.start.cy + 1)).not.toBe(Cell.ThinIce);
    expect(cellAt(CHECKPOINT.cx, FEET)).not.toBe(Cell.ThinIce);
  });

  it('der Grund: Pinguin 1 steht auf dem Eistisch direkt hinter der Kette, eine Kachel höher, mit Kanten auf beiden Seiten; dahinter Grube C', () => {
    expect(TABLE.from).toBe(CHAIN.to + 1);
    for (let cx = TABLE.from; cx <= TABLE.to; cx++) expect(cellAt(cx, TABLE.feet), `Eis ${cx}`).toBe(Cell.Ice);
    expect(solidCell(TABLE.from - 1, TABLE.feet)).toBe(false);
    expect(solidCell(TABLE.to + 1, TABLE.feet)).toBe(false);
    expect(penguinOn(createGame(L), TABLE), 'Pinguin 1 auf dem Tisch').toBeDefined();
    for (let cx = PIT_C.from; cx <= PIT_C.to; cx++) expect(cellAt(cx, FEET + 1), `Eiswasser ${cx}`).toBe(Cell.Water);
    expect(PIT_C.from - TABLE.to).toBeLessThanOrEqual(3);
  });

  it('hochkant (256 px) ist der Tisch hinter der Kette zu sehen, bevor Kraxel sie betritt', () => {
    const s = still();
    placePlayer(s, WAIT_1.from, FEET - 1);
    const p = play(s, 256, true);
    p.until({ right: true }, () => midX(s) >= CHAIN.from * TILE, 300);
    expect(midX(s)).toBeGreaterThanOrEqual(CHAIN.from * TILE);
    expect(p.cam.x + 256, 'Ufer im Bild').toBeGreaterThan(TABLE.to * TILE);
  });

  it('wer auf der Kette stehen bleibt, bricht ein und fällt ins Eiswasser', () => {
    for (let cx = CHAIN.from; cx <= CHAIN.to; cx++) {
      const s = still();
      placePlayer(s, cx, FEET - 1);
      const ev = runGame(s, [[{}, 120]]);
      expect(has(ev, 'iceBreak'), `${cx}`).toBe(true);
      expect(has(ev, 'death'), `${cx}`).toBe(true);
    }
  });

  it('Technik: über Grube A, auf dem Warteplatz stehen bleiben, Pinguin 1 kommen lassen und überspringen; er rutscht in Grube A, egal wann Kraxel ankommt', () => {
    for (const wait of [0, 1, 2, 3, 5]) {
      for (const viewW of [256, 512]) {
        const s = createGame(L);
        placePlayer(s, ICE_GATE.from - 2, FEET - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + wait * 60);
        hopOver(s, p, PIT_A, 0);
        const e = penguinOn(s, TABLE);
        const view = slideInView(p, viewW);
        dodge(s, p, e, (WAIT_1.to + 1) * TILE - 7, 1200, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: er ist gerutscht, im Bild`).toBeGreaterThanOrEqual(1);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'iceBreak'), name).toBe(false);
      }
    }
  });

  it('wer ohne zu warten über die Kette läuft, wird von Pinguin 1 fast immer getroffen (mit Helm: der Helm ist weg)', () => {
    let hits = 0, runs = 0;
    for (let wait = 0; wait < 6; wait += 0.5) {
      const s = createGame(L, undefined, { helm: true });
      placePlayer(s, WAIT_1.from, FEET - 1);
      const p = play(s, 512, true);
      p.step({}, 2 + Math.round(wait * 60));
      for (let i = 0; i < 300 && !has(p.events, 'hurt') && s.phase === 'playing' && midCol(s) < TABLE.to + 1; i++) {
        const b = s.player.body;
        p.step({ right: true, jump: s.player.grounded && s.grid.isSolid(Math.floor((b.x + b.w + 1) / TILE), Math.floor((b.y + b.h - 1) / TILE)) });
      }
      runs++;
      if (has(p.events, 'hurt')) { hits++; expect(s.player.helm, `nach ${wait} s`).toBe(false); }
    }
    expect(runs).toBe(12);
    expect(hits, 'getroffene Läufe von 12').toBeGreaterThanOrEqual(9);
  });

  it('Grube C fängt Pinguin 1 ab: steht Kraxel hinter dem Tisch, rutscht er ihm nach; wer hochspringt, lässt ihn in Grube C rutschen, egal wo er gerade watschelt', () => {
    for (const cx of [TABLE.to + 1, PIT_C.from - 1]) {
      for (const wait of [0, 0.5, 1, 1.5, 2, 3, 4]) {
        const s = createGame(L);
        const e = penguinOn(s, TABLE);
        placePlayer(s, 1, FEET - 1); // vor dem Tor: der Pinguin watschelt im Bild, sieht Kraxel aber nicht
        const p = play(s, 512, true);
        p.step({}, Math.round(wait * 60));
        expect(has(p.events, 'penguinSlide'), `${cx}, nach ${wait} s: noch nicht gerutscht`).toBe(false);
        placePlayer(s, cx, FEET - 1); // Kraxel steht hinter dem Tisch, wie nach einem Sprung über den Pinguin
        p.until({}, () => e.mode === 'slide', 30);
        expect(e.mode, `${cx}, nach ${wait} s: er hat Kraxel gesehen`).toBe('slide');
        dodge(s, p, e, (cx + 0.5) * TILE, 600);
        p.step({}, 60);
        const name = `${cx}, nach ${wait} s`;
        expect(has(p.events, 'penguinSlide'), `${name}: er ist gerutscht`).toBe(true);
        expect(e.alive, `${name}: im Wasser`).toBe(false);
        expect(enemyMid(e) / TILE, `${name}: in Grube C`).toBeGreaterThanOrEqual(PIT_C.from);
        expect(enemyMid(e) / TILE, `${name}: in Grube C`).toBeLessThan(PIT_C.to + 1);
        expect(has(p.events, 'hurt'), name).toBe(false);
      }
    }
  });
});

describe('Festung 2-F: Zapfenhalle', () => {
  it('drei Zapfen unter der Hallendecke, je über Eis; das Massiv reicht bis Reihe 0, darunter drei Reihen frei; nach dem Eis 3 Kacheln Fels bis Grube B', () => {
    for (const r of LANE) {
      expect(r.cy).toBe(HALL.ceil + 1);
      expect(r.cx).toBeGreaterThan(HALL.x0); expect(r.cx).toBeLessThan(HALL.x1);
    }
    for (let cx = HALL.x0; cx <= HALL.x1; cx++) {
      for (let cy = 0; cy <= HALL.ceil; cy++) expect(solidCell(cx, cy), `Massiv ${cx},${cy}`).toBe(true);
      for (let cy = HALL.ceil + 1; cy < FEET; cy++) expect(solidCell(cx, cy), `frei ${cx},${cy}`).toBe(false);
    }
    for (let cx = HALL_ICE.from; cx <= HALL_ICE.to; cx++) expect(cellAt(cx, FEET), `Eisboden ${cx}`).toBe(Cell.Ice);
    for (let cx = HALL_ICE.to + 1; cx < PIT_B.from; cx++) expect(cellAt(cx, FEET), `Fels ${cx}`).toBe(Cell.Ground);
    expect(PIT_B.from - HALL_ICE.to - 1).toBe(3);
  });

  it('kein Zapfen hängt über einer Stelle, an der man wartet, und keiner neben einer Landestelle oder einem Absprung', () => {
    const waits = [L.start.cx, WAIT_1.from, WAIT_1.to, TABLE.from, BANK_W.from, BANK_W.to, BANK_E.to, KIT.cx, CHECKPOINT.cx];
    expect(spawns('fallingRock').length, 'die Zapfen stehen im Level').toBe(ICICLES.length);
    for (const r of ICICLES) {
      for (const w of waits) expect(Math.abs(r.cx - w), `Zapfen ${r.cx} bei Wartestelle ${w}`).toBeGreaterThan(3);
      for (const o of ALL_PITS) expect(r.cx - o.to > 6 || o.from - r.cx > 6, `${r.cx} neben ${nameOf(o)}`).toBe(true);
    }
  });

  it('wer unter einem Zapfen der Halle stehen bleibt, wird nach der Warnung getroffen; der Zapfen zerplatzt', () => {
    for (const r of LANE) {
      const s = calm(L, { helm: true });
      placePlayer(s, r.cx, FEET - 1);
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

  it('wer zügig durch die Halle geht oder rennt, wird nicht getroffen, egal wann er losgeht', () => {
    for (const walk of [true, false]) {
      for (const wait of [0, 0.4, 1, 2]) {
        const s = calm(L, { helm: true });
        placePlayer(s, HALL.x0 - 3, FEET - 1);
        const p = play(s);
        p.step({}, 2 + Math.round(wait * 60));
        for (let i = 0; i < 600 && midCol(s) < HALL_ICE.to + 1.5; i++) p.step({ right: !(walk && i % 20 === 19) });
        p.step({}, 90);
        const name = `${walk ? 'gehend' : 'rennend'}, nach ${wait} s`;
        expect(count(p.events, 'rockWarn'), `${name}: alle gewarnt`).toBe(LANE.length);
        expect(count(p.events, 'rockBreak'), `${name}: alle gefallen`).toBe(LANE.length);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(has(p.events, 'death'), name).toBe(false);
      }
    }
  });

  it('Bremsstelle: wer mit Renntempo aus der Halle kommt und am Ende des Eises loslässt, bleibt auf dem Fels vor Grube B stehen (auch 0,1 s später)', () => {
    for (const late of [0, 6]) {
      const s = still();
      placePlayer(s, HALL.x0 - 3, FEET - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => midX(s) >= (HALL_ICE.to + 1) * TILE, 400);
      expect(s.player.body.vx, 'Renntempo am Ende des Eises').toBeGreaterThan(DEFAULT_TUNING.runSpeed - 2);
      p.step({ right: true }, late);
      p.step({}, 120);
      expect(standsAt(s, FEET) && s.player.body.x + s.player.body.w <= PIT_B.from * TILE + 2, `${late} Schritte später losgelassen`).toBe(true);
      expect(has(p.events, 'death')).toBe(false);
    }
  });
});

describe('Festung 2-F: Eispfeiler über der Zisterne', () => {
  it('drei Pfeiler, je 2 breit, Eis auf Fels vom Zisternenboden; dazwischen und an den Ufern Lücken von 2 Kacheln mit Eiswasser; die Ufer sind Fels', () => {
    for (const pl of PILLARS) {
      for (let cx = pl.x0; cx <= pl.x1; cx++) {
        expect(cellAt(cx, FEET), `Eis ${cx}`).toBe(Cell.Ice);
        for (let cy = FEET + 1; cy < L.height; cy++) expect(cellAt(cx, cy), `Fels ${cx},${cy}`).toBe(Cell.Ground);
        for (let cy = CEIL + 1; cy < FEET; cy++) expect(solidCell(cx, cy), `frei über ${cx},${cy}`).toBe(false);
      }
    }
    for (const gap of GAPS) {
      expect(gap.to - gap.from + 1).toBe(2);
      for (let cx = gap.from; cx <= gap.to; cx++) {
        expect(cellAt(cx, FEET), `offen ${cx}`).toBe(Cell.Empty);
        for (let cy = FEET + 1; cy < L.height; cy++) expect(cellAt(cx, cy), `Eiswasser ${cx},${cy}`).toBe(Cell.Water);
      }
    }
    expect([BANK_W.to + 1, PILLARS[0]!.x1 + 1, PILLARS[1]!.x1 + 1, PILLARS[2]!.x1 + 1]).toEqual(GAPS.map((g) => g.from));
    for (const cx of [BANK_W.to, BANK_E.from]) expect(cellAt(cx, FEET)).toBe(Cell.Ground);
  });

  it('Technik: aus dem Stand von der Kante gezielt auf die vordere Pfeilerhälfte springen (in der Luft bremsen): Kraxel bleibt auf jedem Pfeiler stehen, mit und ohne Steigeisen', () => {
    for (const opts of [{}, { special: 'crampons' as const }]) {
      const s = still(L, opts);
      placePlayer(s, BANK_W.from, FEET - 1);
      const p = play(s);
      p.step({}, 2);
      route.pillars(s, p);
      p.step({}, 60);
      expect(has(p.events, 'death'), JSON.stringify(opts)).toBe(false);
    }
  });

  it('auf einem Pfeiler stehen ist sicher: wer gelandet ist, bleibt 3 s stehen und rutscht nicht ab', () => {
    for (const [i, pl] of PILLARS.entries()) {
      const s = still();
      placePlayer(s, i === 0 ? BANK_W.to : PILLARS[i - 1]!.x0, FEET - 1);
      const p = play(s);
      p.step({}, 2);
      pillarJump(s, p, i === 0 ? BANK_W.to : PILLARS[i - 1]!.x1, pl);
      p.step({}, 3 * 60);
      expect(onPillar(s, pl), `Pfeiler ${i + 1}`).toBe(true);
    }
  });

  it('das kurze Ufer: wer mit Renntempo aus der Halle rechts gehalten über Grube B springt, fliegt in die Zisterne; wer in der Luft rechtzeitig loslässt, landet auf dem Ufer', () => {
    /** Renntempo aus der Halle, voller Sprung an der Kante von Grube B, rechts gehalten bis Bild `k` des Sprungs, dann losgelassen. */
    const run = (k: number) => {
      const s = still();
      placePlayer(s, HALL_ICE.to - 10, FEET - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => s.player.body.x + s.player.body.w >= PIT_B.from * TILE - 2, 400);
      expect(s.player.body.vx, 'Renntempo an der Kante').toBeGreaterThan(DEFAULT_TUNING.runSpeed - 2);
      for (let i = 0; i < 200 && s.phase === 'playing' && (i < 22 || !s.player.grounded); i++) p.step({ jump: i < 20, ...(i < k ? { right: true } : {}) });
      p.step({}, 60);
      return !has(p.events, 'death') && standsAt(s, FEET) && midCol(s) > BANK_W.from && midCol(s) < BANK_W.to + 1.4;
    };
    expect(run(200), 'rechts gehalten: in der Zisterne').toBe(false);
    const ok: number[] = [];
    for (let k = 0; k < 60; k++) if (run(k)) ok.push(k);
    expect(ok[0], 'gleich beim Absprung losgelassen: auf dem Ufer').toBe(0);
    expect(longestRun(ok), 'Bilder, in denen man loslassen kann').toBeGreaterThanOrEqual(20);
  });
});

describe('Festung 2-F: Eisstufen mit den Pinguinen 2 und 3', () => {
  it('zwei Eisstufen, je 10 breit und 2 Kacheln höher als das Stück davor; auf jeder ein Pinguin weit rechts; hinter Stufe 2 geht es über einen Absatz hinab in die Vorkammer', () => {
    let below = FEET;
    STEPS.forEach((st, k) => {
      expect(st.to - st.from + 1).toBe(10);
      expect(below - st.feet, `Stufe ${k + 1}`).toBe(2);
      for (let cx = st.from; cx <= st.to; cx++) {
        expect(cellAt(cx, st.feet), `Eis ${cx}`).toBe(Cell.Ice);
        expect(surface(cx), `Oberfläche ${cx}`).toBe(st.feet);
      }
      const e = spawns('penguin').find((sp) => sp.cx >= st.from && sp.cx <= st.to)!;
      expect(e.cx - st.from, `Pinguin auf Stufe ${k + 1} weit rechts`).toBeGreaterThanOrEqual(6);
      below = st.feet;
    });
    for (let cx = BANK_E.from; cx <= BANK_E.to; cx++) expect(cellAt(cx, FEET), `Fels ${cx}`).toBe(Cell.Ground);
    expect(LEDGE.from).toBe(STEPS[1]!.to + 1);
    for (let cx = LEDGE.from; cx <= LEDGE.to; cx++) expect(surface(cx), `Absatz ${cx}`).toBe(LEDGE.feet);
    expect(LEDGE.feet - STEPS[1]!.feet).toBe(2);
    expect(ANTE.from).toBe(LEDGE.to + 1);
    expect(surface(ANTE.from)).toBe(FEET);
    expect(cellAt(ANTE.from, FEET)).toBe(Cell.Ground);
  });

  it('von unten sieht ein Pinguin Kraxel nicht: wer am Fuß einer Stufe wartet, sieht ihn 20 s auf seiner Stufe watscheln', () => {
    STEPS.forEach((st, k) => {
      const s = createGame(L);
      const e = penguinOn(s, st);
      s.enemies = [e]; // nur der Pinguin dieser Stufe (am Fuß von Stufe 2 stünde Kraxel sonst bei Pinguin 2)
      placePlayer(s, st.from - 1, (k === 0 ? FEET : STEPS[k - 1]!.feet) - 1);
      const p = play(s, 256, true);
      for (let i = 0; i < 20 * 60; i++) {
        p.step({});
        expect(e.body.x >= st.from * TILE - 1 && e.body.x + e.body.w <= (st.to + 1) * TILE + 1, `Stufe ${k + 1} nach ${i} Schritten`).toBe(true);
      }
      expect(e.active, `Stufe ${k + 1}: wach`).toBe(true);
      expect(has(p.events, 'penguinSlide'), `Stufe ${k + 1}`).toBe(false);
    });
  });

  it('Technik: unten warten, bis der Pinguin weit rechts ist, hinauf, auf dem Eis bremsen und ihn überspringen; egal wann Kraxel ankommt', () => {
    for (const wait of [0, 1, 2.5, 4]) {
      for (const viewW of [256, 512]) {
        const s = createGame(L);
        placePlayer(s, BANK_E.from, FEET - 1);
        const p = play(s, viewW, true);
        p.step({}, 2 + Math.round(wait * 60));
        const view = slideInView(p, viewW);
        route.steps(s, p, view.check);
        const name = `nach ${wait} s, Bild ${viewW}`;
        expect(view.seen.n, `${name}: beide sind gerutscht, im Bild`).toBeGreaterThanOrEqual(2);
        expect(has(p.events, 'hurt'), name).toBe(false);
        expect(standsAt(s, STEPS[1]!.feet), `${name}: oben`).toBe(true);
      }
    }
  });

  it('wer blind die Stufen hinaufrennt oder -geht und nur an den Stufen springt, wird meistens getroffen', () => {
    let hits = 0, runs = 0;
    for (const walk of [false, true]) {
      for (let wait = 0; wait < 4; wait += 0.5) {
        const s = createGame(L, undefined, { helm: true });
        placePlayer(s, BANK_E.from, FEET - 1);
        const p = play(s, 512, true);
        p.step({}, 2 + Math.round(wait * 60));
        for (let i = 0; i < 600 && !has(p.events, 'hurt') && s.phase === 'playing' && midCol(s) < STEPS[1]!.to; i++) {
          const b = s.player.body;
          p.step({ right: !(walk && i % 20 === 19), jump: s.player.grounded && s.grid.isSolid(Math.floor((b.x + b.w + 1) / TILE), Math.floor((b.y + b.h - 1) / TILE)) });
        }
        runs++;
        if (has(p.events, 'hurt')) hits++;
      }
    }
    expect(runs).toBe(16);
    expect(hits, 'getroffene Läufe von 16 (gemessen: 10, Spielraum 1)').toBeGreaterThanOrEqual(9);
  });
});

describe('Festung 2-F: Kiste vor der Tür', () => {
  /** Kraxel steht im Pferch unter der Kiste und holt das Item. */
  function kit(opts: Opts) {
    const s = calm(L, opts);
    placePlayer(s, KIT.cx, FEET - 1);
    const p = play(s);
    p.step({}, 2);
    const before = s.session.crystals;
    const ev = takeKit(s, p);
    return { s, ev, crystals: s.session.crystals - before - count(ev, 'crystal') };
  }

  it('ohne Item gibt die Kiste den Helm', () => {
    const { s, ev } = kit({});
    expect(ev).toContainEqual(expect.objectContaining({ type: 'itemSpawn', item: 'helm' }));
    expect([s.player.helm, s.player.special]).toEqual([true, null]);
  });

  it('wer den Helm mitbringt, bekommt aus ihr die Steigeisen', () => {
    const { s, ev } = kit({ helm: true });
    expect(ev).toContainEqual(expect.objectContaining({ type: 'itemSpawn', item: 'crampons' }));
    expect([s.player.helm, s.player.special]).toEqual([true, 'crampons']);
  });

  it('wer mit den Steigeisen kommt, behält sie; die Kiste gibt dann 10 Kristalle', () => {
    const { s, ev, crystals } = kit({ special: 'crampons' });
    expect(has(ev, 'powerUp')).toBe(false);
    expect(crystals).toBe(10);
    expect([s.player.helm, s.player.special]).toEqual([true, 'crampons']);
  });

  it('das Item bleibt im Pferch und läuft nicht zur Tür', () => {
    const s = calm();
    placePlayer(s, KIT.cx, FEET - 1);
    const p = play(s);
    p.step({}, 2);
    p.step({ jump: true }, 10);
    placePlayer(s, ANTE.from + 2, FEET - 1); // aus dem Weg
    p.step({}, 10 * 60);
    const item = s.pickups.find((it) => it.kind === 'item')!;
    expect(item.taken).toBe(false);
    expect(item.body.x).toBeGreaterThan((KIT_HUMPS[0]! + 1) * TILE - 1);
    expect(item.body.x + item.body.w).toBeLessThan(KIT_HUMPS[1]! * TILE + 1);
  });
});

describe('Festung 2-F: Gruben', () => {
  it('die Gruben laut Raster: Grube A (3), die Kette, Grube C (2), Grube B (3) und vier Lücken der Zisterne (je 2); alle über Eiswasser', () => {
    expect(pits()).toEqual(ALL_PITS);
    for (const pit of ALL_PITS) for (let cx = pit.from; cx <= pit.to; cx++) expect(cellAt(cx, FEET + 1), `${nameOf(pit)}: Eiswasser ${cx}`).toBe(Cell.Water);
    for (const pit of JUMP_PITS) {
      expect(surface(pit.from - 1), nameOf(pit)).toBe(FEET);
      expect(surface(pit.to + 1), nameOf(pit)).toBe(FEET);
    }
  });

  it('Eis-Regel: vor keiner Grube liegen mehr als 6 Eiskacheln; vor Grube A 5 (die Grube ist schon vom Fels vor dem Eis zu sehen), vor den Pfeilerlücken je 2', () => {
    expect(ALL_PITS.filter((p) => iceBefore(p.from) > 6)).toEqual([]);
    expect(iceBefore(PIT_A.from)).toBe(ICE_GATE.to - ICE_GATE.from + 1);
    expect(ALL_PITS.filter((p) => iceBefore(p.from) > 0)).toEqual([PIT_A, GAPS[1], GAPS[2], GAPS[3]]);
    for (const g of GAPS.slice(1)) expect(iceBefore(g.from), nameOf(g)).toBe(2);
    expect(inView(ICE_GATE.from - 1, FEET - 1, PIT_A.to + 1, FEET, 256), 'Grube A und ihr Ufer vom Fels vor dem Eis').toBe(true);
  });

  it('jede Sprunggrube ist mit Renntempo überspringbar und geht auch aus dem Stand von der Kante', () => {
    for (const pit of JUMP_PITS) {
      const s = still();
      placePlayer(s, runUp(pit, 8), FEET - 1);
      const p = play(s);
      p.step({}, 2);
      p.until({ right: true }, () => s.player.body.x + s.player.body.w >= pit.from * TILE - 2, 300);
      jumpTo(s, p, () => (pit.to + 1.6) * TILE, 40);
      expect(has(p.events, 'death'), `${nameOf(pit)} mit Anlauf`).toBe(false);
      expect(s.player.grounded && midX(s) > (pit.to + 1) * TILE, `${nameOf(pit)} mit Anlauf`).toBe(true);
    }
    for (const pit of JUMP_PITS) {
      const s = still();
      placePlayer(s, pit.from - 1, FEET - 1);
      const p = play(s);
      p.step({}, 2);
      hopOver(s, p, pit, 10);
      expect(has(p.events, 'death'), `${nameOf(pit)} aus dem Stand`).toBe(false);
      expect(s.player.grounded && midX(s) > (pit.to + 1) * TILE, `${nameOf(pit)} aus dem Stand`).toBe(true);
    }
  });

  it('kein Gegner steht direkt an einer Landestelle (3 Kacheln hinter Gruben und am Anfang jeder Stufe)', () => {
    const landings = [...ALL_PITS, ...STEPS.map((st) => ({ from: st.from - 1, to: st.from - 1, kind: 'Stufe' }))];
    expect(spawns('penguin').length, 'die Pinguine stehen im Level').toBe(3);
    for (const o of landings) expect(spawns('penguin').filter((e) => e.cx > o.to && e.cx <= o.to + 3), nameOf(o)).toEqual([]);
  });
});

describe('Festung 2-F: Kamera', () => {
  const HALF = { minPx: TILE / 2 };

  it('von jeder Absprungstelle ist die Landestelle zu sehen (hochkant): Gruben, Pfeiler, Ufer, Tisch, Stufen und die Vorkammer', () => {
    for (const pit of JUMP_PITS) expect(inView(pit.from - 1, FEET - 1, pit.to + 2, FEET, 256, HALF), nameOf(pit)).toBe(true);
    PILLARS.forEach((pl, i) => {
      const edge = i === 0 ? BANK_W.to : PILLARS[i - 1]!.x1;
      for (let cx = pl.x0; cx <= pl.x1; cx++) expect(inView(edge, FEET - 1, cx, FEET, 256, HALF), `Pfeiler ${i + 1} von ${edge}`).toBe(true);
    });
    expect(inView(PILLARS[2]!.x1, FEET - 1, BANK_E.from + 1, FEET, 256, HALF), 'Ufer vom letzten Pfeiler').toBe(true);
    expect(inView(TABLE.to, TABLE.feet - 1, PIT_C.to + 1, FEET, 256, HALF), 'vom Tisch über Grube C').toBe(true);
    STEPS.forEach((st, k) => {
      const below = k === 0 ? FEET : STEPS[k - 1]!.feet;
      for (let cx = st.from; cx <= st.from + 6; cx++) expect(inView(st.from - 1, below - 1, cx, st.feet - 1, 256), `Stufe ${k + 1}, Zelle ${cx}`).toBe(true);
    });
    expect(inView(STEPS[1]!.to, STEPS[1]!.feet - 1, LEDGE.from + 1, LEDGE.feet, 256, HALF), 'von Stufe 2 auf den Absatz').toBe(true);
    expect(inView(LEDGE.to, LEDGE.feet - 1, ANTE.from + 2, FEET, 256, HALF), 'vom Absatz in die Vorkammer').toBe(true);
    // Von der Absprungkante vor Grube B sind das kurze Ufer, die erste Lücke und Pfeiler 1 zu sehen.
    expect(inView(PIT_B.from - 1, FEET - 1, PILLARS[0]!.x0, FEET, 256, HALF), 'von Grube B bis Pfeiler 1').toBe(true);
  });

  it('die Zapfen hängen im Bild, bevor Kraxel sie auslöst, und vom Warteplatz ist Pinguin 1 auf der linken Tischhälfte zu sehen (hochkant)', () => {
    for (const r of ICICLES) expect(inView(r.cx - 3, FEET - 1, r.cx, r.cy, 256), `Zapfen ${r.cx}`).toBe(true);
    for (let cx = TABLE.from; cx <= TABLE.from + 2; cx++) expect(inView(WAIT_1.to, FEET - 1, cx, TABLE.feet - 1, 256), `Tisch ${cx}`).toBe(true);
  });

  it('nach dem Schließen der Tür steht die Kamera mittig auf der Arena, hochkant und quer; rechts sieht man nur Mauer; Decke, Zapfenreihe und Boden liegen im Bild', () => {
    for (const w of [256, 416, 512]) {
      const { s, p } = atDoor({}, w);
      p.step({}, 90);
      const centred = (ARENA.x0 * TILE + (ARENA.x1 + 1) * TILE) / 2 - w / 2;
      expect(Math.abs(p.cam.x - centred), `Bild ${w}`).toBeLessThan(1);
      for (let cx = ARENA.x1 + 1; cx * TILE < p.cam.x + w; cx++) {
        for (let cy = Math.floor(p.cam.y / TILE); cy * TILE < p.cam.y + VIEW_H && cy < L.height; cy++) expect(solidCell(cx, cy), `Bild ${w}: Mauer ${cx},${cy}`).toBe(true);
      }
      // Die Aufprall-Zapfen hängen in der Reihe unter der Decke: ganz im Bild, unter der Info-Leiste (12 px).
      expect((CEIL + 1) * TILE, `Bild ${w}: Zapfenreihe`).toBeGreaterThanOrEqual(p.cam.y + 12);
      expect(FEET * TILE + TILE / 2).toBeLessThanOrEqual(p.cam.y + VIEW_H);
      expect(s.arena!.closed).toBe(true);
    }
  });
});

describe('Festung 2-F: natürlicher Spieler', () => {
  // Er hält rechts und springt voll, sobald ein Hindernis 0,5–3 Kacheln vor ihm liegt (auch dünnes Eis); er wartet nicht und reagiert nicht
  // auf Gegner. Den Frostbock kann er nicht besiegen. Jede Variante endet an einer der erlaubten, einzeln begründeten Stellen.
  /** Ordnet ein Ende der Stelle zu, an der es passiert ist. */
  const where = (kachel: number) => {
    if (kachel >= PIT_A.from - 1 && kachel < WAIT_1.from) return nameOf(PIT_A);
    if (kachel >= WAIT_1.from && kachel <= TABLE.to + 1) return 'Pinguin 1';
    if (kachel >= PIT_C.from - 1 && kachel < PIT_C.to + 1) return nameOf(PIT_C);
    if (kachel >= HALL.x0 && kachel <= HALL.x1) return 'Zapfenhalle';
    if (kachel >= PIT_B.from - 1 && kachel < PIT_B.to + 1) return nameOf(PIT_B);
    if (kachel >= GAPS[0]!.from - 1 && kachel < BANK_E.from) return 'Zisterne';
    if (kachel >= BANK_E.from && kachel <= STEPS[1]!.to + 1) return 'Stufen';
    if (kachel >= ARENA.x0 - 1 && kachel <= ARENA.x1) return 'Frostbock';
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

  // Ab P (Zapfenhalle, Grube B und Vorkammer sind nicht erlaubt: dort stirbt niemand):
  // - Grube A (3, nach 5 Eis): Wer im Gehen 1,5–3 Kacheln vor der Kante abspringt, springt zu kurz. Die Grube ist vom Fels vor dem Eis zu
  //   sehen; aus dem Stand und mit Anlauf kommt man hinüber (Test „Gruben“).
  // - Pinguin 1: Er rutscht ihm entgegen; er ist im Bild, wenn er ansetzt, und wer wartet und springt, überlebt (Technik-Test).
  // - Grube C (2): Nach dem Sprung auf Pinguin 1 federt er vom Tisch und kommt erst an ihrer Kante auf, zu spät zum Abspringen. Vom Tisch
  //   aus ist sie zu sehen (Kamera-Test).
  // - Zisterne: Mit Renntempo aus der Halle fliegt er über Grube B und das kurze Ufer hinweg in die erste Lücke. Die Lücke ist beim Absprung
  //   im Bild, und wer in der Luft loslässt, landet auf dem Ufer (Test „das kurze Ufer“). Wer an der Kante steht und gezielt springt, bleibt
  //   auf jedem Pfeiler (Technik-Test).
  // - Stufen: Pinguin 2 rutscht ihm entgegen, sobald er oben ist; von unten ist er zu sehen, und wer wartet, überlebt (Technik-Test).
  // - Frostbock: Er läuft in den Frostbock hinein. Der Kampf hat eine sichere Technik (Kampf-Tests).
  const ERLAUBT_P = [nameOf(PIT_A), 'Pinguin 1', nameOf(PIT_C), 'Zisterne', 'Stufen', 'Frostbock'];
  for (const viewW of [256, 512]) {
    it(`ab P: endet an einer begründeten Stelle (Bild ${viewW})`, () => {
      expectOutcomes(results(L, viewW), ERLAUBT_P);
    });
  }

  // Ab dem Ufer hinter Grube B (aus dem Stand): Wer 2,5–3 Kacheln vor der Kante abspringt, landet in der ersten Lücke (zu kurz); die anderen
  // kommen im Gehtempo über die Pfeiler und enden an den Stufen oder im Kampf.
  for (const viewW of [256, 512]) {
    it(`ab dem Ufer hinter Grube B: endet in der Zisterne, auf den Stufen oder beim Frostbock (Bild ${viewW})`, () => {
      expectOutcomes(results(variant({ start: [BANK_W.from, FEET - 1] }), viewW), ['Zisterne', 'Stufen', 'Frostbock']);
    });
  }

  // Ab dem Steinmännchen: Er kommt immer bis in die Arena und endet dort am Frostbock.
  it('ab dem Steinmännchen: jede Variante endet in der Arena beim Frostbock', () => {
    const got = results(variant({ start: [CHECKPOINT.cx - 1, FEET - 1] }), 256);
    expect(Object.values(got).every((v) => v === 'Frostbock'), JSON.stringify(got)).toBe(true);
  });
});

describe('Festung 2-F: Weg von P in die Arena', () => {
  for (const opts of [{}, { helm: true }, { special: 'crampons' as const }] as Opts[]) {
    it(`ohne Gegner von P durch die Tür (Zapfen, Gruben, Pfeiler, Stufen) ${JSON.stringify(opts)}`, () => {
      const s = calm(L, opts);
      const p = play(s);
      p.step({}, 2);
      toArena(s, p);
      expect(has(p.events, 'checkpoint')).toBe(true);
      expect(has(p.events, 'arenaClose')).toBe(true);
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect([s.player.helm, s.player.special]).toEqual([opts.helm === true || 'special' in opts, opts.special ?? null]);
    }, 30_000);
  }

  for (const viewW of [256, 416]) {
    it(`mit wachen Gegnern und echter Kamera von P durch die Tür, ohne einen Treffer (Bild ${viewW})`, () => {
      const s = createGame(L);
      const p = play(s, viewW, true);
      const view = slideInView(p, viewW);
      p.step({}, 2);
      toArena(s, p, view.check);
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect(s.enemies.filter((e) => e.active).length, 'alle Pinguine waren wach').toBe(3);
      expect(view.seen.n, 'alle sind gerutscht, jeder im Bild').toBeGreaterThanOrEqual(3);
      expect(count(p.events, 'rockWarn'), 'die Zapfen haben gewarnt').toBe(ICICLES.length);
    }, 30_000);
  }
});

describe('Festung 2-F: Frostbock ausweichen (Review Focus #1)', () => {
  // Kraxel steht auf dem Eisboden der Arena vor der Türwand, auf die der Frostbock zurennt, und springt im richtigen Moment über ihn. Bei 7,5 und
  // 9 Kacheln/s käme Kraxel ohne Steigeisen im echten Kampf nicht rechtzeitig vor der Gegenwand zum Stehen (der Ansturm beginnt 2,4–2,65 s nach
  // dem Aufprall); deshalb bekommt der Frostbock seine Treffer hier zugesprochen, sobald Kraxel steht: Ist das kürzere Scharren dann schon um,
  // beginnt der Ansturm sofort. Den echten Kampfverlauf prüft der nächste Test.
  /** Vom Steinmännchen durch die Tür an die Stelle `spot` Kacheln vor der Türwand; steht Kraxel, hat der Frostbock `hits` Treffer. */
  function standAtWall(hits: number, spot: number, opts: Opts) {
    const s = calm(L, opts);
    placePlayer(s, CHECKPOINT.cx, CHECKPOINT.cy);
    const p = play(s, 256, true);
    p.step({}, 2);
    goToX(s, p, (ARENA.x0 + spot + 0.5) * TILE);
    expect(s.arena!.closed, 'die Tür ist zu').toBe(true);
    expect(s.boss!.phase, 'er scharrt noch, Kraxel steht').toBe('paw');
    expect(Math.abs(s.player.body.vx)).toBeLessThan(1);
    s.boss!.hits = hits;
    p.until({}, () => s.boss!.phase === 'charge', 120);
    return { s, p };
  }

  for (const opts of [{}, { special: 'crampons' as const }] as Opts[]) {
    for (const hits of [0, 1, 2]) {
      it(`vor der Wand stehend über den Frostbock springen (${FROST_CHARGE + FROST_CHARGE_STEP * hits} Kacheln/s, ${opts.special ? 'mit Steigeisen' : 'ohne Steigeisen'}): ein Zeitfenster von mindestens 0,2 s, kein Treffer, er ist benommen`, () => {
        for (const spot of [1, 2]) {
          const ok: number[] = [];
          for (let d = 0; d < 110; d++) {
            const { s, p } = standAtWall(hits, spot, opts);
            if (jumpOver(s, p, d).ok) ok.push(d);
          }
          expect(longestRun(ok), `Stelle ${spot}: zusammenhängende Absprung-Bilder`).toBeGreaterThanOrEqual(12);
          // Mitten im Fenster: Kraxel landet hinter ihm und rutscht nicht in ihn hinein; der Frostbock ist benommen.
          const { s, p } = standAtWall(hits, spot, opts);
          const from = p.events.length;
          const mid = jumpOver(s, p, ok[Math.floor(ok.length / 2)]!);
          expect(mid.ok, `Stelle ${spot}: Mitte des Fensters`).toBe(true);
          expect(mid.speed, `Stelle ${spot}: Tempo des Ansturms`).toBeCloseTo((FROST_CHARGE + FROST_CHARGE_STEP * hits) * TILE, 6);
          expect(has(p.events.slice(from), 'bossBump')).toBe(true);
          // Ohne Sprung trifft es Kraxel.
          const t = standAtWall(hits, spot, opts);
          t.p.until({}, () => has(t.p.events, 'hurt') || t.s.boss!.phase !== 'charge', 200);
          expect(has(t.p.events, 'hurt'), `Stelle ${spot}: ohne Sprung`).toBe(true);
        }
      }, 30_000);
    }
  }

  it('im echten Kampf (vom Steinmännchen, ohne und mit Steigeisen): bei jedem der drei Anstürme gibt es ein Sprungfenster von mindestens 0,2 s', () => {
    for (const opts of [{}, { special: 'crampons' as const }] as Opts[]) {
      for (const hits of [0, 1, 2]) {
        const toCharge = () => {
          const r = atDoor(opts);
          fight(r.s, r.p, { stop: () => r.s.boss!.hits === hits && r.s.boss!.phase === 'charge' });
          expect(r.s.boss!.hits, 'so viele Treffer vor dem Ansturm').toBe(hits);
          expect(has(r.p.events, 'hurt')).toBe(false);
          return r;
        };
        const ok: number[] = [];
        for (let d = 0; d < 110; d++) {
          const { s, p } = toCharge();
          if (jumpOver(s, p, d).ok) ok.push(d);
        }
        expect(longestRun(ok), `${JSON.stringify(opts)}, nach ${hits} Treffern`).toBeGreaterThanOrEqual(12);
      }
    }
  }, 30_000);
});

describe('Festung 2-F: Kampf gegen Frostbock Ferdl', () => {
  for (const [name, opts] of [['ohne Item', {}], ['mit Helm', { helm: true }], ['mit Steigeisen', { special: 'crampons' as const }]] as const) {
    it(`Kampf-Skript: drei Treffer, Sieg, Gipfelkreuz, kein Treffer für Kraxel (${name})`, () => {
      const { s, p } = atDoor(opts);
      expect(has(p.events, 'arenaClose')).toBe(true);
      fight(s, p);
      expect(s.boss!.phase, 'besiegt').toBe('defeated');
      expect(p.events.filter((e) => e.type === 'bossHit').map((e) => (e.type === 'bossHit' ? e.hits : 0))).toEqual([1, 2, 3]);
      expect(count(p.events, 'bossDefeated')).toBe(1);
      expect(count(p.events, 'bossCharge')).toBe(3);
      expect(count(p.events, 'bossBump')).toBe(3);
      expect(count(p.events, 'rockWarn'), 'je Aufprall zwei Zapfen mit Warnung').toBe(2 * count(p.events, 'bossBump'));
      // Die Kamera steht während des Kampfs fest auf der Arena.
      expect(Math.abs(p.cam.x - ((ARENA.x0 + ARENA.x1 + 1) * TILE / 2 - 128))).toBeLessThan(1);
      // Sieg und Ziel liegen nie im selben Schritt: das Kreuz erscheint erst, wenn er BOSS_LIE gelegen hat.
      expect(has(p.events, 'goal'), 'noch kein Ziel im Siegschritt').toBe(false);
      expect(s.phase).toBe('playing');
      toCross(s, p);
      expect(s.boss!.t, 'Ziel frühestens nach der Liegezeit').toBeGreaterThanOrEqual(BOSS_LIE - 1e-6);
      expect(s.phase).toBe('goal');
      expect(exitOf(p.events)).toBe('normal');
      expect(has(p.events, 'hurt')).toBe(false);
      expect(has(p.events, 'death')).toBe(false);
      expect([s.player.helm, s.player.special]).toEqual(['helm' in opts || 'special' in opts, 'special' in opts ? 'crampons' : null]);
    }, 30_000);
  }

  it('Review: wer mit Helm und Steigeisen aus der Kiste in der Arena stirbt, steht ohne Items am Steinmännchen; Tür offen, Frostbock voll, keine Aufprall-Zapfen; ohne Item klappt der Kampf', () => {
    const s = calm(L, { helm: true });
    placePlayer(s, KIT_HUMPS[0]! + 1, FEET - 1);
    const p = play(s, 256, true);
    p.step({}, 2);
    takeKit(s, p);
    expect([s.player.helm, s.player.special], 'Helm und Steigeisen').toEqual([true, 'crampons']);
    walkRight(s, p, CHECKPOINT.cx + 0.5);
    walkRight(s, p, ARENA.x0 + 0.9);
    expect(s.arena!.closed).toBe(true);
    p.until({}, () => s.boss!.phase === 'dazed', 600); // stehen bleiben: er rennt Kraxel um und prallt an die Tür
    expect(s.rocks.some((r) => r.dynamic), 'Aufprall-Zapfen fallen').toBe(true);
    p.until({ right: true }, () => s.phase !== 'playing', 1800); // immer wieder in den Frostbock hinein
    expect(count(p.events, 'hurt'), 'Steigeisen, Helm, dann Kraxel').toBeGreaterThanOrEqual(3);
    expect(has(p.events, 'death')).toBe(true);
    for (let i = 0; i < 200 && !has(p.events, 'respawn'); i++) p.step({}); // `until` stünde, solange Kraxel tot ist
    expect(has(p.events, 'respawn')).toBe(true);
    expect([s.player.helm, s.player.special], 'ohne Items').toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    expect(s.arena!.closed).toBe(false);
    expect(s.grid.isSolid(DOOR, FEET - 1)).toBe(false);
    expect(s.boss).toMatchObject({ kind: 'frostbock', phase: 'paw', hits: 0, bumps: 0 });
    expect(s.rocks.filter((r) => r.dynamic)).toEqual([]);
    expect(s.rocks.map((r) => ({ cx: r.cx, cy: r.cy, state: r.state })).sort((a, b) => a.cx - b.cx)).toEqual(ICICLES.map((r) => ({ ...r, state: 'idle' })));
    p.step({}, 2);
    walkRight(s, p, ARENA.x0 + 0.9);
    expect(s.arena!.closed).toBe(true);
    const from = p.events.length;
    fight(s, p);
    toCross(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(has(p.events.slice(from), 'hurt')).toBe(false);
  }, 30_000);

  it('Respawn über das Spiel: am Steinmännchen neu gestartet, mit Steigeisen ins Level gekommen, kommt Kraxel ohne Item in die Arena und gewinnt', () => {
    const s = createGame(L, undefined, { special: 'crampons' });
    s.checkpoint = 0;
    respawn(s);
    expect([s.player.helm, s.player.special]).toEqual([false, null]);
    expect(Math.floor(midCol(s))).toBe(CHECKPOINT.cx);
    const p = play(s, 256, true);
    p.step({}, 2);
    walkRight(s, p, ARENA.x0 + 0.9);
    fight(s, p);
    toCross(s, p);
    expect(s.phase).toBe('goal');
    expect(has(p.events, 'hurt')).toBe(false);
    expect(has(p.events, 'powerUp')).toBe(false);
  }, 30_000);

  it('der ganze Weg in einem Zug: mit wachen Gegnern von P in die Arena, Helm aus der Kiste, Kampf, Gipfelkreuz', () => {
    const s = createGame(L);
    const p = play(s, 256, true);
    p.step({}, 2);
    toArena(s, p, undefined, true);
    expect(s.player.helm, 'Helm aus der Kiste').toBe(true);
    fight(s, p);
    toCross(s, p);
    expect(s.phase).toBe('goal');
    expect(exitOf(p.events)).toBe('normal');
    expect(count(p.events, 'goal')).toBe(1);
    expect(count(p.events, 'bossHit')).toBe(3);
    expect(has(p.events, 'hurt')).toBe(false);
    expect(has(p.events, 'death')).toBe(false);
  }, 30_000);

  it('Berührung im Level: im Ansturm schadet sie (mit Helm: der Helm ist weg), benommen ist Seitenberührung harmlos', () => {
    {
      const { s, p } = atDoor({ helm: true });
      p.until({}, () => s.boss!.phase === 'charge', 120);
      p.until({}, () => has(p.events, 'hurt') || s.boss!.phase !== 'charge', 300);
      expect(has(p.events, 'hurt'), 'im Ansturm getroffen').toBe(true);
      expect(s.player.helm).toBe(false);
      expect(s.boss!.hits).toBe(0);
      expect(feetRow(s)).toBe(FEET);
    }
    // Nach dem ersten Sprung über ihn ist er benommen: Kraxel läuft seitlich in ihn hinein (ohne zu springen), bis kurz vor dem Umdrehen.
    const { s, p } = atDoor();
    fight(s, p, { stop: () => s.boss!.phase === 'dazed' });
    expect([s.boss!.phase, s.boss!.hits]).toEqual(['dazed', 0]);
    const from = p.events.length;
    let touched = 0;
    while (s.boss!.phase === 'dazed' && s.boss!.t < FROST_STUN - 0.2) {
      p.step(steer(s, bossMid(s)));
      const b = s.boss!.body, k = s.player.body;
      if (k.x < b.x + b.w && k.x + k.w > b.x && k.y < b.y + b.h && k.y + k.h > b.y && s.player.grounded) touched++;
    }
    expect(touched, 'Bilder mit Seitenberührung').toBeGreaterThanOrEqual(10);
    expect(has(p.events.slice(from), 'hurt')).toBe(false);
    expect(s.boss!.hits).toBe(0);
  });
});

describe('Festung 2-F: später Stampfer, danach weg (Fairness)', () => {
  // Wer den benommenen Frostbock spät in der Benommenheit trifft, hat ihn bis in das Umdrehen blinkend. Der Abprall dauert etwa 0,5 s; wer mit
  // Gehtempo auf ihn zukam und sofort wegsteuert, darf von dem blinkenden Frostbock nicht getroffen werden. Der Test springt aus der Luft auf den
  // Kopf (Eintrittstempo gegen die Wand, Stelle neben der Mitte), setzt die Benommenheitszeit und hält zur offenen Seite (bis 3,5 Kacheln Abstand), bis der nächste Ansturm beginnt.
  for (const [name, opts] of [['ohne Steigeisen', {}], ['mit Steigeisen', { special: 'crampons' as const }]] as const) {
    it(`Stampfer bei Benommenheitszeit 1,0 bis 1,4 s, Tempo 30 bis 120 px/s, 2 bis 14 px neben der Mitte: kein Treffer für Kraxel (${name})`, () => {
      let runs = 0;
      for (const t0 of [1.0, 1.2, 1.4]) {
        for (const speed of [30, 60, 120]) {
          for (const off of [2, 8, 14]) {
            const { s, p } = atDoor(opts);
            fight(s, p, { stop: () => s.boss!.phase === 'dazed' });
            expect([s.boss!.phase, s.boss!.hits]).toEqual(['dazed', 0]);
            const b = s.boss!, k = s.player.body;
            const open = bossMid(s) < ((ARENA.x0 + ARENA.x1 + 1) / 2) * TILE ? 1 : -1; // zu dieser Seite ist Platz
            b.t = t0;
            k.x = bossMid(s) + open * off - k.w / 2;
            k.y = b.body.y - k.h - 1;
            k.vx = -open * speed;
            k.vy = 100;
            s.playerPrevBottom = k.y + k.h;
            const from = p.events.length;
            for (let i = 0; i < 400 && s.boss!.phase !== 'charge' && !has(p.events, 'hurt') && s.phase === 'playing'; i++) {
              // weg vom Frostbock zur offenen Seite, aber nur bis 3,5 Kacheln von ihm (die Aufprall-Zapfen fallen weiter rechts)
              p.step(Math.abs(midX(s) - bossMid(s)) < 3.5 * TILE ? (open > 0 ? { right: true } : { left: true }) : {});
            }
            const label = `${name} t0 ${t0} Tempo ${speed} Versatz ${off} [${s.boss!.phase} t ${s.boss!.t} inv ${s.boss!.invuln} bx ${s.boss!.body.x} kx ${k.x} open ${open}]`;
            expect(p.events.slice(from).filter((e) => e.type === 'bossHit'), label).toEqual([{ type: 'bossHit', hits: 1 }]);
            expect(has(p.events.slice(from), 'hurt'), label).toBe(false);
            runs++;
          }
        }
      }
      expect(runs).toBe(27);
    }, 30_000);
  }
});

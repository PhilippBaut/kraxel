import { describe, expect, it } from 'vitest';
import { TILE } from '../config.ts';
import { PENGUIN_RANGE_X, PENGUIN_RANGE_Y, PENGUIN_RECOVER, PENGUIN_SLIDE_SPEED, PENGUIN_SLIDE_TIME, PENGUIN_WINDUP, stepEnemies } from './enemies.ts';
import type { EnemyState } from './enemies.ts';
import type { GameState } from './game.ts';
import { Cell } from './types.ts';
import { PLAYER_H } from './player.ts';
import { soundsForEvents } from '../audio/sfx.ts';
import { gameFrom, runGame } from './test-helpers.ts';
import { STEP } from '../config.ts';
import type { Body } from './types.ts';

const types = (ev: Array<{ type: string }>) => ev.map((e) => e.type);
/** Kraxel steht 30 Kacheln rechts vom Pinguin: weit außerhalb der Reichweite. */
const FAR = ['.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '..........p' + '.'.repeat(38) + 'P' + '.'.repeat(10), '#'.repeat(60)];
const pen = (s: GameState): EnemyState => s.enemies[0]!;
/** Setzt den Pinguin in einen Zustand. */
function setMode(s: GameState, mode: 'walk' | 'windup' | 'slide', dir: -1 | 1, e: EnemyState = pen(s)): void {
  e.mode = mode;
  e.dir = dir;
  e.modeTimer = mode === 'slide' ? PENGUIN_SLIDE_TIME : mode === 'windup' ? PENGUIN_WINDUP : 0;
}

describe('Rutschpinguin: Konstanten und Aufbau', () => {
  it('hat die festgelegten Werte', () => {
    expect([PENGUIN_RANGE_X, PENGUIN_RANGE_Y, PENGUIN_WINDUP, PENGUIN_SLIDE_SPEED, PENGUIN_SLIDE_TIME]).toEqual([6 * TILE, TILE, 0.3, 150, 2.0]);
  });
  it('p ist ein Pinguin, 14×14, steht auf der Kachel und beginnt im Watschelmodus', () => {
    const s = gameFrom(FAR);
    const e = pen(s);
    expect(e.kind).toBe('penguin');
    expect([e.body.w, e.body.h]).toEqual([14, 14]);
    expect(e.body.y + e.body.h).toBe(5 * TILE);
    expect(e.mode).toBe('walk');
  });
  it('Käfer und Schnecke bleiben immer im Watschelmodus', () => {
    const s = gameFrom(['..........', '.k....s..P', '##########']);
    runGame(s, [[{}, 120]]);
    expect(s.enemies.map((e) => e.mode)).toEqual(['walk', 'walk']);
  });
});

describe('Rutschpinguin: Watscheln', () => {
  it('läuft mit 24 px/s', () => {
    const s = gameFrom(FAR);
    runGame(s, [[{}, 1]]);
    const x0 = pen(s).body.x;
    runGame(s, [[{}, 60]]);
    expect(Math.abs(pen(s).body.x - x0)).toBeCloseTo(24, 0);
  });
  it('dreht an einer Wand und an einer Kante um und bleibt 10 s auf seiner Fläche', () => {
    const rows = [
      ...Array(8).fill('.'.repeat(40)),
      '....#' + '.'.repeat(35),
      '....#' + '.'.repeat(35),
      '....#.....p' + '.'.repeat(25) + 'P...',
      '....##########' + '.'.repeat(22) + '####',
    ];
    const s = gameFrom(rows);
    const y0 = pen(s).body.y;
    let turnedAtWall = false, turnedAtEdge = false;
    for (let i = 0; i < 600; i++) {
      const d = pen(s).dir;
      runGame(s, [[{}, 1]]);
      if (pen(s).dir !== d) { if (d < 0) turnedAtWall = true; else turnedAtEdge = true; }
      expect(pen(s).alive, `Bild ${i}`).toBe(true);
      expect(pen(s).body.y, `Bild ${i}`).toBe(y0);
    }
    expect(turnedAtWall && turnedAtEdge).toBe(true);
  });
});

describe('Rutschpinguin: Auslösen', () => {
  /** Pinguin in Spalte 10, Kraxel `abstand` Kacheln rechts (negativ: links), `hoch` Kacheln höher auf einem Sockel. */
  const field = (abstand: number, hoch: number): GameState => {
    const rows = Array.from({ length: 12 }, () => Array<string>(40).fill('.'));
    rows[10]![10] = 'p';
    rows[10 - hoch]![10 + abstand] = 'P';
    const ground = Array(40).fill('#');
    const s = gameFrom([...rows.slice(0, 11).map((r) => r.join('')), ground.join('')]);
    if (hoch) for (let cx = 0; cx < 40; cx++) if (cx >= 10 + abstand - 1 && cx <= 10 + abstand + 1) s.grid.set(cx, 10 - hoch + 1, Cell.Ground);
    return s;
  };

  it('Kraxel 5 Kacheln entfernt auf gleicher Höhe: nach 0,3 s rutscht der Pinguin mit 150 px/s auf ihn zu', () => {
    const s = field(5, 0);
    const ev: Array<{ type: string }> = [];
    ev.push(...runGame(s, [[{}, 1]]));
    expect(pen(s).mode).toBe('windup');
    expect(pen(s).body.vx).toBe(0);
    const x0 = pen(s).body.x;
    ev.push(...runGame(s, [[{}, 15]]));
    expect(pen(s).mode).toBe('windup');
    expect(pen(s).body.x).toBe(x0); // steht still
    ev.push(...runGame(s, [[{}, 5]]));
    expect(pen(s).mode).toBe('slide');
    expect(pen(s).body.vx).toBe(PENGUIN_SLIDE_SPEED);
    expect(types(ev).filter((t) => t === 'penguinSlide')).toHaveLength(1);
  });
  it('Richtung wird beim Ansetzen festgelegt: Kraxel links, also rutscht er nach links', () => {
    const s = field(-5, 0);
    runGame(s, [[{}, 20]]);
    expect(pen(s).mode).toBe('slide');
    expect(pen(s).body.vx).toBe(-PENGUIN_SLIDE_SPEED);
  });
  it('Die Richtung ändert sich während des Ansetzens nicht, auch wenn Kraxel die Seite wechselt', () => {
    const s = field(5, 0);
    runGame(s, [[{}, 5]]);
    s.player.body.x = pen(s).body.x - 60;
    runGame(s, [[{}, 15]]);
    expect(pen(s).body.vx).toBe(PENGUIN_SLIDE_SPEED);
  });
  it('Das Event penguinSlide trägt die Position des Pinguins und hat einen Klang', () => {
    const s = field(5, 0);
    const ev = runGame(s, [[{}, 20]]).filter((e) => e.type === 'penguinSlide');
    expect(ev).toHaveLength(1);
    const e = ev[0] as { type: 'penguinSlide'; x: number; y: number };
    expect(Math.abs(e.x - (pen(s).body.x + 7))).toBeLessThan(6);
    expect(soundsForEvents(ev)).toEqual(['penguinSlide']);
  });
  it('Kraxel 7 Kacheln entfernt: kein Auslösen', () => {
    const s = field(7, 0);
    runGame(s, [[{}, 60]]);
    expect(pen(s).mode).toBe('walk');
  });
  it('Kraxel 2 Kacheln höher: kein Auslösen', () => {
    const s = field(4, 2);
    runGame(s, [[{}, 60]]);
    expect(pen(s).mode).toBe('walk');
  });
  it('Ein Pinguin außerhalb des aktiven Bereichs setzt nicht an', () => {
    const s = field(5, 0);
    pen(s).body.x = 3000; // weit rechts vom Sichtfenster; Kraxel bleibt in Reichweite
    s.player.body.x = 3000 + 5 * TILE;
    runGame(s, [[{}, 40]]);
    expect(pen(s).active).toBe(false);
    expect(pen(s).mode).toBe('walk');
  });
  it('Ein Pinguin in der Luft setzt nicht an', () => {
    const s = field(5, 0);
    pen(s).body.y -= 3 * TILE;
    runGame(s, [[{}, 3]]);
    expect(pen(s).mode).toBe('walk');
  });
});

describe('Rutschpinguin: Rutschen', () => {
  it('dreht an einer Wand um und rutscht weiter', () => {
    const rows = [...Array(8).fill('.'.repeat(40)), '....#' + '.'.repeat(35), '....#' + '.'.repeat(35), '....#.....p' + '.'.repeat(24) + 'P.....', '#'.repeat(40)];
    const s = gameFrom(rows);
    setMode(s, 'slide', -1);
    runGame(s, [[{}, 60]]);
    expect(pen(s).dir).toBe(1);
    expect(pen(s).mode).toBe('slide');
    expect(pen(s).body.vx).toBe(PENGUIN_SLIDE_SPEED);
  });
  it('dreht an einer Kante nicht um: er rutscht hinaus und fällt', () => {
    const rows = [...Array(8).fill('.'.repeat(40)), '.'.repeat(40), '.'.repeat(40), '.....p' + '.'.repeat(30) + 'P...', '.....####' + '.'.repeat(27) + '####', ...Array(4).fill('.'.repeat(40))];
    const s = gameFrom(rows);
    const y0 = pen(s).body.y;
    setMode(s, 'slide', 1);
    let maxY = y0;
    for (let i = 0; i < 90; i++) {
      runGame(s, [[{}, 1]]);
      maxY = Math.max(maxY, pen(s).body.y);
    }
    expect(maxY).toBeGreaterThan(y0 + 16);
    expect(pen(s).alive).toBe(false); // aus dem Level gefallen
  });
  it('steht nach 2,0 s auf und watschelt weiter', () => {
    const s = gameFrom(FAR);
    setMode(s, 'slide', -1);
    s.enemies[0]!.body.x = 40 * TILE; // viel Platz
    s.enemies[0]!.body.x = 30 * TILE;
    runGame(s, [[{}, 110]]);
    expect(pen(s).mode).toBe('slide');
    runGame(s, [[{}, 15]]);
    expect(pen(s).mode).toBe('walk');
    const x0 = pen(s).body.x;
    runGame(s, [[{}, 30]]);
    expect(Math.abs(pen(s).body.x - x0)).toBeCloseTo(12, 0);
  });
  it('rutschender Pinguin besiegt Käfer und Schnecke und rutscht weiter', () => {
    const s = gameFrom([...Array(4).fill('.'.repeat(50)), '.'.repeat(50), '.'.repeat(50), '.'.repeat(50), '..........k..s..p' + '.'.repeat(32) + 'P', '#'.repeat(50)]);
    const [k, sn, p] = s.enemies as [EnemyState, EnemyState, EnemyState];
    expect([k.kind, sn.kind, p.kind]).toEqual(['beetle', 'snail', 'penguin']);
    runGame(s, [[{}, 1]]);
    setMode(s, 'slide', -1, p);
    s.enemies.forEach((e) => { e.active = true; });
    const ev = runGame(s, [[{}, 90]]);
    expect(types(ev).filter((t) => t === 'enemyDefeated').length).toBe(2);
    expect(k.alive).toBe(false);
    expect(sn.alive).toBe(false);
    expect(p.alive).toBe(true);
    expect(p.mode).toBe('slide');
  });
  it('Pinguine besiegen sich nicht gegenseitig', () => {
    const s = gameFrom([...Array(8).fill('.'.repeat(50)), '..........p..p' + '.'.repeat(35) + 'P', '#'.repeat(50)]);
    runGame(s, [[{}, 1]]);
    s.enemies[1]!.body.x = s.enemies[0]!.body.x + 20;
    setMode(s, 'slide', 1);
    runGame(s, [[{}, 30]]);
    expect(s.enemies.every((e) => e.alive)).toBe(true);
  });
  it('inaktive Käfer außerhalb des Sichtfensters werden vom rutschenden Pinguin nicht besiegt', () => {
    const s = gameFrom([...Array(8).fill('.'.repeat(60)), 'P' + '.'.repeat(32) + 'pk' + '.'.repeat(25), '#'.repeat(60)]);
    const [p, k] = s.enemies as [EnemyState, EnemyState];
    runGame(s, [[{}, 1]]);
    expect([p.active, k.active]).toEqual([true, false]);
    setMode(s, 'slide', 1, p);
    runGame(s, [[{}, 5]]);
    expect(k.alive).toBe(true);
  });
  it('rutscht in Eiswasser: verschwindet ohne Besiegt-Effekt', () => {
    const s = gameFrom([...Array(8).fill('.'.repeat(40)), '.'.repeat(40), '.'.repeat(40), '.....p' + '.'.repeat(30) + 'P...', '.....####WW' + '#'.repeat(29), '.....####WW' + '#'.repeat(29)]);
    setMode(s, 'slide', 1);
    s.enemies[0]!.dir = 1;
    const ev = runGame(s, [[{}, 80]]);
    expect(pen(s).alive).toBe(false);
    expect(pen(s).defeatTimer).toBe(0);
    expect(types(ev)).not.toContain('enemyDefeated');
  });
});

describe('Rutschpinguin: Begegnung mit Kraxel', () => {
  const stand = (): GameState => {
    const s = gameFrom([...Array(8).fill('.'.repeat(40)), '.'.repeat(40), '.'.repeat(40), '..........p...P' + '.'.repeat(25), '#'.repeat(40)]);
    s.player.body.x = pen(s).body.x; // gleiche Stelle wird unten überschrieben
    return s;
  };
  const above = (s: GameState): void => {
    const e = pen(s);
    s.player.body.x = e.body.x;
    s.player.body.y = e.body.y - PLAYER_H - 2;
    s.player.body.vy = 120;
    s.player.grounded = false;
  };
  it('Draufspringen besiegt ihn beim Watscheln und federt', () => {
    const s = stand();
    above(s);
    const ev = runGame(s, [[{}, 3]]);
    expect(types(ev)).toEqual(expect.arrayContaining(['stomp', 'enemyDefeated']));
    expect(pen(s).alive).toBe(false);
    expect(s.player.body.vy).toBeLessThan(-200);
  });
  it('Draufspringen besiegt ihn beim Rutschen', () => {
    const s = stand();
    setMode(s, 'slide', 1);
    above(s);
    const ev = runGame(s, [[{}, 3]]);
    expect(types(ev)).toContain('stomp');
    expect(pen(s).alive).toBe(false);
  });
  it('Draufspringen besiegt ihn beim Ansetzen', () => {
    const s = stand();
    setMode(s, 'windup', 1);
    above(s);
    runGame(s, [[{}, 3]]);
    expect(pen(s).alive).toBe(false);
  });
  it('Stampfen besiegt ihn', () => {
    const s = stand();
    above(s);
    s.player.mode = 'pound';
    s.player.body.vy = 300;
    expect(types(runGame(s, [[{}, 1]]))).toContain('enemyDefeated');
    expect(pen(s).alive).toBe(false);
  });
  it('Seitliche Berührung ist ein Treffer', () => {
    const s = stand();
    s.player.helm = true;
    setMode(s, 'slide', 1);
    s.player.body.x = pen(s).body.x + 20;
    s.player.body.y = pen(s).body.y;
    const ev = runGame(s, [[{}, 20]]);
    expect(types(ev)).toContain('hurt');
    expect(s.player.helm).toBe(false);
  });
  it('Gegen Kraxel mit Enzian: der Pinguin ist besiegt, kein Treffer', () => {
    const s = stand();
    s.player.helm = true;
    s.player.enzian = 10;
    setMode(s, 'slide', 1);
    s.player.body.x = pen(s).body.x + 20;
    s.player.body.y = pen(s).body.y;
    const ev = runGame(s, [[{}, 20]]);
    expect(types(ev)).not.toContain('hurt');
    expect(types(ev)).toContain('enemyDefeated');
    expect(pen(s).alive).toBe(false);
    expect(s.player.helm).toBe(true);
  });
  it('Gegen einen blinkenden Kraxel gibt es keinen zweiten Treffer', () => {
    const s = stand();
    s.player.helm = true;
    setMode(s, 'slide', 1);
    s.player.body.x = pen(s).body.x + 20;
    s.player.body.y = pen(s).body.y;
    const ev = runGame(s, [[{}, 40]]);
    expect(types(ev).filter((t) => t === 'hurt')).toHaveLength(1);
    expect(s.phase).toBe('playing');
  });
  it('Kiesel besiegen ihn', () => {
    const s = stand();
    s.pebbles.push({ age: 0, body: { x: pen(s).body.x + 4, y: pen(s).body.y + 4, w: 4, h: 4, vx: 0, vy: 0 } });
    const ev = runGame(s, [[{}, 1]]);
    expect(types(ev)).toContain('enemyDefeated');
    expect(pen(s).alive).toBe(false);
  });
});

/** Ein Schritt nur für die Gegner, mit einem frei gesetzten Spielerkörper (kein Fallen, keine Treffer). */
function stepPen(s: GameState, player: Body, n = 1): void {
  for (let i = 0; i < n; i++) stepEnemies(s.enemies, s.grid, { x: 0, w: 512 }, STEP, s.platforms, player);
}
/** Spielerkörper 14×14 mit der Mitte `dx`/`dy` px von der Mitte des Pinguins. */
const playerAt = (s: GameState, dx: number, dy: number): Body => {
  const b = pen(s).body;
  return { x: b.x + b.w / 2 + dx - 7, y: b.y + b.h / 2 + dy - 7, w: 14, h: 14, vx: 0, vy: 0 };
};

describe('Rutschpinguin: Auslöse-Grenzen (genau)', () => {
  const flat = () => gameFrom(['.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '..........p' + '.'.repeat(19), '#'.repeat(30)]);
  it('genau 6 Kacheln waagerecht löst aus, 6 Kacheln + 1 px nicht', () => {
    const a = flat();
    stepPen(a, playerAt(a, PENGUIN_RANGE_X, 0));
    expect(pen(a).mode).toBe('windup');
    const b = flat();
    stepPen(b, playerAt(b, PENGUIN_RANGE_X + 1, 0));
    expect(pen(b).mode).toBe('walk');
  });
  it('genau 1 Kachel senkrecht löst aus, 1 Kachel + 1 px nicht', () => {
    const a = flat();
    stepPen(a, playerAt(a, 40, -PENGUIN_RANGE_Y));
    expect(pen(a).mode).toBe('windup');
    const b = flat();
    stepPen(b, playerAt(b, 40, -PENGUIN_RANGE_Y - 1));
    expect(pen(b).mode).toBe('walk');
    const c = flat();
    stepPen(c, playerAt(c, 40, PENGUIN_RANGE_Y + 1));
    expect(pen(c).mode).toBe('walk');
  });
});

describe('Rutschpinguin: Ansetzen an der Kante (Schlussreview Minor 2)', () => {
  it('steht seine Front beim Ansetzen auf einer Kante, bleibt die Richtung zu Kraxel; er rutscht hinaus', () => {
    // Boden nur links vom Pinguin und unter ihm; rechts davon Luft. Kraxel ist rechts, also auf der Luftseite.
    const rows = [...Array(8).fill('.'.repeat(30)), '.'.repeat(30), '.'.repeat(30), '.....p' + '.'.repeat(24), '######' + '.'.repeat(24)];
    rows[10] = '.....p' + '.'.repeat(24);
    const s = gameFrom(rows);
    const e = pen(s);
    e.body.x = 5 * TILE + 2; // ganz rechts auf der letzten Bodenkachel
    const player = playerAt(s, 5 * TILE, 0);
    stepPen(s, player);
    expect(e.mode).toBe('windup');
    expect(e.dir).toBe(1);
    stepPen(s, player, 25);
    expect(e.dir).toBe(1);
    expect(e.mode).toBe('slide');
    expect(e.body.vx).toBe(PENGUIN_SLIDE_SPEED);
  });
});

describe('Rutschpinguin: Aufstehpause (Schlussreview Minor 3)', () => {
  it('nach dem Rutschen watschelt er mindestens 0,6 s, bevor er wieder ansetzt', () => {
    const s = gameFrom(['.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '.'.repeat(60), '..............p' + '.'.repeat(45), '#'.repeat(60)]);
    expect(PENGUIN_RECOVER).toBe(0.6);
    const e = pen(s);
    setMode(s, 'slide', -1);
    e.modeTimer = STEP; // das Rutschen endet im nächsten Schritt
    const player = playerAt(s, 3 * TILE, 0);
    stepPen(s, player);
    expect(e.mode).toBe('walk');
    let steps = 0;
    while (e.mode === 'walk' && steps < 120) { stepPen(s, playerAt(s, 3 * TILE, 0)); steps++; }
    expect(e.mode).toBe('windup');
    expect(steps).toBeGreaterThanOrEqual(Math.round(PENGUIN_RECOVER / STEP) - 1);
    expect(steps).toBeLessThanOrEqual(Math.round(PENGUIN_RECOVER / STEP) + 2);
  });
});

import { describe, expect, it } from 'vitest';
import { createPlayer, CRAMPON_CLIMB_MUL, ICE_ACCEL_MUL, ICE_DECEL_MUL, ICE_SKID_MUL, onIce, PLAYER_W } from './player.ts';
import type { PlayerState } from './player.ts';
import { DEFAULT_TUNING } from './tuning.ts';
import { gameFrom, gridFrom, held, runGame, runPlayer } from './test-helpers.ts';
import { InputSampler } from './input-frame.ts';
import { stepPlayer } from './player.ts';
import { STEP } from '../config.ts';
import type { Held } from './types.ts';
import type { TileGrid } from './grid.ts';

const T = DEFAULT_TUNING;
const flat = (ch: string, cols = 200): TileGrid => gridFrom([...Array(10).fill('.'.repeat(cols)), ch.repeat(cols)]);

/** Kraxel steht auf dem Boden (Reihe 10) bei x, mit Tempo vx. */
function standing(x: number, vx = 0): PlayerState {
  const p = createPlayer(0, 9);
  p.body.x = x;
  p.body.vx = vx;
  p.grounded = true;
  p.speedCap = Math.max(T.walkSpeed, Math.abs(vx));
  return p;
}

/** Schritte, bis `done` wahr wird (höchstens 3000), und der zurückgelegte Weg. */
function until(p: PlayerState, g: TileGrid, input: Partial<Held>, done: (p: PlayerState) => boolean) {
  const sampler = new InputSampler();
  const x0 = p.body.x;
  let n = 0;
  while (!done(p) && n < 3000) {
    stepPlayer(p, sampler.sample(held(input)), g, T, STEP);
    n++;
  }
  return { steps: n, dist: Math.abs(p.body.x - x0) };
}

describe('Eisphysik', () => {
  it('Bremsweg aus voller Rennfahrt ist auf Eis mindestens 5-mal so lang', () => {
    const a = until(standing(20, T.runSpeed), flat('#'), {}, (p) => p.body.vx === 0);
    const b = until(standing(20, T.runSpeed), flat('I'), {}, (p) => p.body.vx === 0);
    expect(a.dist).toBeGreaterThan(5);
    expect(b.dist).toBeGreaterThanOrEqual(5 * a.dist);
  });

  it('Anlaufen bis Gehtempo dauert auf Eis mindestens 3-mal so lange', () => {
    const a = until(standing(20), flat('#'), { right: true }, (p) => p.body.vx >= T.walkSpeed);
    const b = until(standing(20), flat('I'), { right: true }, (p) => p.body.vx >= T.walkSpeed);
    expect(b.steps).toBeGreaterThanOrEqual(3 * a.steps);
  });

  it('Umdrehen: die Rutschphase dauert auf Eis mindestens 4-mal so lange', () => {
    const a = until(standing(20, T.runSpeed), flat('#'), { left: true }, (p) => p.body.vx <= 0);
    const b = until(standing(20, T.runSpeed), flat('I'), { left: true }, (p) => p.body.vx <= 0);
    expect(b.steps).toBeGreaterThanOrEqual(4 * a.steps);
  });

  it('Faktoren: 0,3 / 0,12 / 0,15, Tuning unverändert', () => {
    expect([ICE_ACCEL_MUL, ICE_DECEL_MUL, ICE_SKID_MUL, CRAMPON_CLIMB_MUL]).toEqual([0.3, 0.12, 0.15, 2]);
    expect([T.groundAccel, T.groundDecel, T.skidDecel, T.climbBudget]).toEqual([600, 900, 1400, 32]);
  });

  it('Sprunghöhe und Sprungweite aus dem Stand sind auf Eis wie auf Stein', () => {
    const jump = (ch: string) => {
      const p = standing(20);
      const r = runPlayer(p, flat(ch), [[{ right: true, jump: true }, 40]]);
      return { y: r.minY, x: p.body.x };
    };
    expect(jump('I')).toEqual(jump('#'));
  });

  it('Absprung mit Renntempo von Stein, Landung auf Eis: Luft gleich, danach langes Rutschen', () => {
    const mixed = gridFrom([...Array(10).fill('.'.repeat(200)), '#'.repeat(10) + 'I'.repeat(190)]);
    const stone = flat('#');
    const trace = (g: TileGrid) => {
      const p = standing(100, T.runSpeed);
      const xs: number[] = [];
      const sampler = new InputSampler();
      for (let i = 0; i < 30; i++) {
        stepPlayer(p, sampler.sample(held({ right: true, jump: i === 0 })), g, T, STEP);
        xs.push(p.body.x, p.body.y, p.body.vx);
        if (p.grounded) break; // ab der Landung gelten die Bodenwerte (dort liegt der Unterschied)
      }
      expect(xs.length).toBeGreaterThan(30); // es wurde wirklich bis zur Landung verglichen
      return xs;
    };
    expect(trace(mixed)).toEqual(trace(stone));

    const slide = (g: TileGrid) => {
      const p = standing(100, T.runSpeed);
      runPlayer(p, g, [[{ right: true, jump: true }, 1], [{ right: true }, 80]]);
      expect(p.grounded).toBe(true);
      const landed = p.body.x;
      runPlayer(p, g, [[{}, 400]]);
      return { onIce: onIce(p, g), dist: p.body.x - landed };
    };
    const a = slide(stone), b = slide(mixed);
    expect(a.onIce).toBe(false);
    expect(b.onIce).toBe(true);
    expect(b.dist).toBeGreaterThanOrEqual(5 * a.dist);
  });

  it('Rutschen gegen eine Wand: vx ist 0, kein Wandrutschen, keine Zitterbewegung', () => {
    const g = gridFrom([...Array(9).fill('.'.repeat(20) + '#'), 'I'.repeat(20) + '#', 'I'.repeat(20) + '#']);
    const p = createPlayer(0, 8);
    p.body.x = 290; p.body.vx = T.runSpeed; p.grounded = true; p.speedCap = T.runSpeed;
    runPlayer(p, g, [[{}, 120]]);
    expect(p.body.vx).toBe(0);
    expect(p.mode).toBe('normal');
    const x = p.body.x;
    expect(x).toBe(320 - PLAYER_W); // wirklich an der Wand angekommen, nicht nur ausgerutscht
    for (let i = 0; i < 10; i++) {
      runPlayer(p, g, [[{}, 1]]);
      expect(p.body.x).toBe(x);
      expect(p.body.vx).toBe(0);
      expect(p.mode).not.toBe('wallSlide');
    }
    runPlayer(p, g, [[{ right: true }, 10]]);
    expect(p.body.x).toBe(x);
    expect(p.mode).toBe('normal');
  });

  it('Mit Steigeisen: Bahn, Bremsweg und Beschleunigung Bild für Bild wie auf Stein', () => {
    const script = [[{ right: true }, 90], [{}, 80], [{ left: true }, 60], [{}, 60]] as Array<[Partial<Held>, number]>;
    const trace = (ch: string) => {
      const p = standing(20);
      p.special = 'crampons';
      const g = flat(ch);
      const xs: number[] = [];
      const sampler = new InputSampler();
      for (const [inp, n] of script) for (let i = 0; i < n; i++) {
        stepPlayer(p, sampler.sample(held(inp)), g, T, STEP);
        xs.push(p.body.x, p.body.vx);
      }
      return xs;
    };
    expect(trace('I')).toEqual(trace('#'));
  });

  it('Mit Steigeisen reicht das Kraxeln doppelt so hoch, ohne einfach so hoch', () => {
    const wall = gridFrom([...Array(30).fill('......#####'), '###########']);
    const climb = (special: PlayerState['special']) => {
      const p = createPlayer(4, 29);
      p.body.x = 96 - PLAYER_W;
      p.special = special;
      runPlayer(p, wall, [[{}, 3]]);
      const y0 = p.body.y;
      const r = runPlayer(p, wall, [[{ right: true, up: true }, 200]]);
      return y0 - r.minY;
    };
    const plain = climb(null), spiked = climb('crampons');
    expect(plain).toBeGreaterThanOrEqual(T.climbBudget - 2);
    expect(plain).toBeLessThanOrEqual(T.climbBudget + 2);
    expect(spiked).toBeGreaterThanOrEqual(2 * T.climbBudget - 2);
    expect(spiked).toBeLessThanOrEqual(2 * T.climbBudget + 2);
  });

  it('Gegner rutschen nicht: Käfer läuft auf Eis wie auf Stein', () => {
    const run = (ch: string) => {
      const s = gameFrom(['P.........', '..........', '.........k', ch.repeat(10)]);
      const e = s.enemies[0]!;
      e.active = true;
      const x0 = e.body.x;
      runGame(s, [[{}, 20]]);
      return x0 - e.body.x;
    };
    expect(run('#')).toBeGreaterThan(5);
    expect(run('I')).toBe(run('#'));
  });
});

describe('Eis: Haltung beim Gleiten', () => {
  it('nach dem Loslassen im Renntempo ist die Haltung auf Eis nie Lauf oder Gehen, solange er noch gleitet', () => {
    const p = standing(20, T.runSpeed);
    const g = flat('I');
    const sampler = new InputSampler();
    let gliding = 0;
    for (let i = 0; i < 600 && p.body.vx > 0; i++) {
      stepPlayer(p, sampler.sample(held({})), g, T, STEP);
      if (p.body.vx >= 1) {
        gliding++;
        expect(p.anim, `Schritt ${i} vx ${p.body.vx}`).toBe('idle');
      }
    }
    expect(gliding).toBeGreaterThan(60); // er glitt wirklich lange
  });

  it('Umdrehen auf Eis zeigt weiter die Bremshaltung', () => {
    const p = standing(20, T.runSpeed);
    const g = flat('I');
    const sampler = new InputSampler();
    stepPlayer(p, sampler.sample(held({ left: true })), g, T, STEP);
    expect(p.anim).toBe('skid');
  });

  it('auf Stein bleibt es beim Auslaufen bei Lauf, dann Gehen', () => {
    const p = standing(20, T.runSpeed);
    const g = flat('#');
    const sampler = new InputSampler();
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      stepPlayer(p, sampler.sample(held({})), g, T, STEP);
      seen.add(p.anim);
    }
    expect(seen.has('run') || seen.has('walk')).toBe(true);
  });

  it('mit Steigeisen gleitet er nicht, die Haltung folgt dem Tempo wie auf Stein', () => {
    const p = standing(20, T.runSpeed);
    p.special = 'crampons';
    const sampler = new InputSampler();
    stepPlayer(p, sampler.sample(held({})), flat('I'), T, STEP);
    expect(['run', 'walk']).toContain(p.anim);
  });
});

describe('Eiskante: Randregel (festgehalten)', () => {
  it('Loslassen im Renntempo 5 Kacheln vor der Eiskante lässt Kraxel auf der Fläche stehen, nicht abstürzen', () => {
    // Eisfläche Spalten 0-9, danach Luft; Kante bei x = 160. Sobald die Fußmitte über Luft liegt, zählt das nicht mehr als Eis
    // (Steinreibung, gewollt: nachsichtig am Rand). Gemessen: aus Renntempo, 80 px vor der Kante losgelassen, kommt Kraxel
    // mit der Fußmitte etwa 2 px über der Kante zum Stehen, stützt sich aber noch mit dem hinteren Fuß und fällt nicht.
    const g = gridFrom([...Array(10).fill('.'.repeat(12)), 'I'.repeat(10) + '..']);
    const p = standing(0, T.runSpeed);
    p.body.x = 160 - PLAYER_W - 80;
    runPlayer(p, g, [[{}, 600]]);
    expect(p.grounded).toBe(true);
    expect(p.body.vx).toBe(0);
    expect(p.body.y + p.body.h).toBe(160);
    expect(p.body.x).toBeLessThan(160); // der Körper liegt noch zum Teil auf der Fläche
  });
});

describe('onIce: Kachel unter der Fußmitte', () => {
  // Reihe 10: Spalten 0-1 Eis, ab Spalte 2 Stein (Grenze bei x = 32)
  const iceLeft = gridFrom([...Array(10).fill('.'.repeat(8)), 'II######']);
  const iceRight = gridFrom([...Array(10).fill('.'.repeat(8)), '##IIIIII']);
  const at = (centre: number): PlayerState => {
    const p = createPlayer(0, 9);
    p.body.x = centre - PLAYER_W / 2;
    p.grounded = true;
    return p;
  };

  it('Fußmitte über Eis, Ecke über Stein: rutschig', () => {
    expect(onIce(at(31), iceLeft)).toBe(true);
  });
  it('Fußmitte über Stein, Ecke über Eis: nicht rutschig', () => {
    expect(onIce(at(33), iceLeft)).toBe(false);
    expect(onIce(at(31), iceRight)).toBe(false);
  });
  it('Fußmitte genau auf der Grenze: die rechte Kachel gilt (floor, wie primaryCell und Polsterprüfung)', () => {
    expect(onIce(at(32), iceLeft)).toBe(false); // rechts Stein
    expect(onIce(at(32), iceRight)).toBe(true); // rechts Eis
  });
  it('in der Luft nie rutschig', () => {
    const p = at(8);
    p.grounded = false;
    expect(onIce(p, iceLeft)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { STEP, TILE } from '../config.ts';
import { BOSS_FLASH, BOSS_LIE, summitSpawn } from './boss.ts';
import type { BossPhase } from './boss.ts';
import {
  FROST_CHARGE, FROST_CHARGE_STEP, FROST_ICICLES, FROST_PAW, FROST_PAW_STEP, FROST_STUN, FROST_TURN, FROST_TURN_GRACE, frostIcicleColumns,
} from './frostbock.ts';
import { createGame, killPlayer, respawn } from './game.ts';
import type { GameState } from './game.ts';
import { ROCK_WARN_TIME } from './rockfall.ts';
import type { GameEvent } from './types.ts';
import { gameFrom, held, placePlayer, runGame } from './test-helpers.ts';

/** Arena Spalte 2 bis 17, Tür in Spalte 1, rechte Mauer in Spalte 18. Frostbock Y unten links in Spalte 14, Reihe 10 (Körper: Spalten 14-15).
 *  Der Arenaboden (Reihe 11) ist Eis. Ein R hängt links an der Decke (Spalte 4). */
const ROWS = [
  '####################',
  '#..R..............##',
  ...Array(8).fill('#.................##'),
  '#P............Y...##',
  '##IIIIIIIIIIIIIIII##',
];
const HEADER = ['arena: 2 17'];
const types = (ev: Array<{ type: string }>) => ev.map((e) => e.type);
const steps = (sec: number) => Math.round(sec / STEP);

function arena(opts: { special?: 'crampons' } = {}): GameState {
  const s = createGame(gameFrom(ROWS, undefined, HEADER).level, undefined, opts);
  placePlayer(s, 4, 10); // schon in der Arena: die Tür schließt im ersten Schritt
  return s;
}
const boss = (s: GameState) => s.boss!;
const bossCx = (s: GameState) => boss(s).body.x + boss(s).body.w / 2;

/** Schritt für Schritt, bis `done` gilt (höchstens `max` Schritte). */
function until(s: GameState, done: () => boolean, max: number, input: Partial<Parameters<typeof held>[0]> = {}) {
  const events: GameEvent[] = [];
  let n = 0;
  while (!done() && n < max) {
    events.push(...runGame(s, [[input, 1]]));
    n++;
  }
  return { events, n };
}

function setPhase(s: GameState, phase: BossPhase, t = 0): void {
  boss(s).phase = phase;
  boss(s).t = t;
}

/** Kraxel fällt von oben auf den Kopf des Frostbocks. */
function dropOnHead(s: GameState): void {
  placePlayer(s, Math.floor(bossCx(s) / TILE), 7);
  s.player.body.vy = 100;
}

describe('Frostbock: Aufbau im Level', () => {
  it('Y erzeugt einen Frostbock im Scharren, Arena und Körper wie beim Murmelkönig', () => {
    const s = gameFrom(ROWS, undefined, HEADER);
    expect(s.arena).toEqual({ x0: 2, x1: 17, closed: false });
    expect(boss(s)).toMatchObject({ kind: 'frostbock', phase: 'paw', t: 0, hits: 0, invuln: 0, flash: 0, bumps: 0 });
    expect(boss(s).body).toMatchObject({ x: 14 * TILE, y: 11 * TILE - 32, w: 32, h: 32 });
  });
  it('X bleibt der Murmelkönig', () => {
    const s = gameFrom(ROWS.map((r) => r.replace('Y', 'X')), undefined, HEADER);
    expect(boss(s)).toMatchObject({ kind: 'murmel', phase: 'wait' });
  });
  it('vor dem Schließen der Tür ruht er', () => {
    const s = gameFrom(ROWS, undefined, HEADER);
    placePlayer(s, 1, 10);
    runGame(s, [[{}, 30]]);
    expect(boss(s)).toMatchObject({ phase: 'paw', t: 0 });
  });
});

describe('Frostbock: Phasenfolge', () => {
  /** Kraxel (unverwundbar, links in der Arena) lässt den Frostbock anrennen; liefert Phasenwechsel mit Schrittnummer. */
  function trace(s: GameState, n: number): Array<{ phase: BossPhase; at: number }> {
    s.player.enzian = 999;
    const out: Array<{ phase: BossPhase; at: number }> = [];
    let last: BossPhase | null = null;
    for (let i = 0; i < n; i++) {
      runGame(s, [[{}, 1]]);
      if (boss(s).phase !== last) {
        last = boss(s).phase;
        out.push({ phase: last, at: i });
      }
    }
    return out;
  }

  it('Scharren 1,0 s, Ansturm bis zur Wand, Benommen 1,5 s, Umdrehen 0,4 s, wieder Scharren', () => {
    const s = arena();
    const tr = trace(s, steps(6));
    expect(tr.map((x) => x.phase).slice(0, 5)).toEqual(['paw', 'charge', 'dazed', 'turn', 'paw']);
    const at = (i: number) => tr[i]!.at;
    expect(at(1) - at(0)).toBeGreaterThanOrEqual(steps(FROST_PAW) - 2);
    expect(at(1) - at(0)).toBeLessThanOrEqual(steps(FROST_PAW) + 2);
    expect(Math.abs(at(3) - at(2) - steps(FROST_STUN))).toBeLessThanOrEqual(2);
    expect(Math.abs(at(4) - at(3) - steps(FROST_TURN))).toBeLessThanOrEqual(2);
    // Ansturm: 12 Kacheln bis zur Wand bei 6 Kacheln/s dauert 2 s (Kraxel steht links, er rennt nach links: von Spalte 14 bis Spalte 2 = 12 Kacheln).
    expect(Math.abs(at(2) - at(1) - steps(12 / FROST_CHARGE))).toBeLessThanOrEqual(3);
  });
  it('er schaut im Scharren zu Kraxel und rennt in dessen Richtung bis an die Wand', () => {
    const s = arena();
    s.player.enzian = 999;
    const ev = runGame(s, [[{}, steps(FROST_PAW) + 2]]);
    expect(ev).toContainEqual({ type: 'bossCharge', dir: -1 });
    expect(boss(s).dir).toBe(-1);
    until(s, () => boss(s).phase === 'dazed', steps(4));
    expect(boss(s).body.x).toBe(2 * TILE); // an der Tür (Spalte 1 ist fest)
  });
  it('nach dem Umdrehen scharrt er in die andere Richtung', () => {
    const s = arena();
    s.player.enzian = 999;
    until(s, () => boss(s).phase === 'turn', steps(6));
    until(s, () => boss(s).phase === 'paw', steps(1));
    runGame(s, [[{}, 1]]);
    expect(boss(s).dir).toBe(1);
    expect(boss(s).t).toBeLessThan(0.1);
  });
  it('bossCharge beim Anlauf, bossBump am Aufprall, beide mit Richtung', () => {
    const s = arena();
    s.player.enzian = 999;
    const ev = runGame(s, [[{}, steps(4)]]);
    expect(ev.filter((e) => e.type === 'bossCharge')).toEqual([{ type: 'bossCharge', dir: -1 }]);
    expect(ev.filter((e) => e.type === 'bossBump')).toEqual([{ type: 'bossBump', dir: -1 }]);
  });
  it('der Aufprall löst 2 Zapfen mit Vorwarnung aus, die nach 0,6 s fallen und am Boden zerplatzen', () => {
    const s = arena();
    s.player.enzian = 999;
    const { events } = until(s, () => boss(s).phase === 'dazed', steps(4));
    expect(types(events).filter((x) => x === 'rockWarn')).toHaveLength(1 + FROST_ICICLES); // 1 R (Kraxel steht darunter) + 2 Zapfen
    const dyn = s.rocks.filter((r) => r.dynamic);
    expect(dyn).toHaveLength(FROST_ICICLES);
    expect(dyn.every((r) => r.state === 'warn')).toBe(true);
    // Sie hängen an der Decke (Reihe 0 ist fest, also Zelle 1) und in Spalten, die nicht unter dem Körper oder vor der Wand liegen.
    for (const r of dyn) {
      expect(r.cy).toBe(1);
      expect(r.cx).toBeGreaterThanOrEqual(2 + 3); // vor der linken Wand (Spalte 2 bis 4) fällt keiner
      expect(r.cx).toBeLessThanOrEqual(17);
    }
    const fall = runGame(s, [[{}, steps(ROCK_WARN_TIME) + 2]]);
    expect(types(fall).filter((x) => x === 'rockFall')).toHaveLength(FROST_ICICLES);
    const more = runGame(s, [[{}, steps(1.5)]]);
    expect(types([...fall, ...more]).filter((x) => x === 'rockBreak')).toHaveLength(FROST_ICICLES);
  });
  it('je Treffer: Scharren 0,25 s kürzer, Ansturm 1,5 Kacheln/s schneller', () => {
    for (const hits of [0, 1, 2]) {
      const s = arena();
      s.player.enzian = 999;
      boss(s).hits = hits;
      const { n } = until(s, () => boss(s).phase === 'charge', steps(2));
      expect(Math.abs(n - steps(FROST_PAW - FROST_PAW_STEP * hits))).toBeLessThanOrEqual(2);
      runGame(s, [[{}, 3]]);
      expect(Math.abs(boss(s).body.vx)).toBeCloseTo((FROST_CHARGE + FROST_CHARGE_STEP * hits) * TILE, 6);
      expect(boss(s).body.vx).toBeLessThan(0);
    }
  });
});

describe('Frostbock: Treffer', () => {
  it('Draufspringen in Benommen zählt: Treffer, Abprall, Schonzeit bis zum Ende der Benommenheit', () => {
    const s = arena();
    setPhase(s, 'dazed');
    dropOnHead(s);
    const { events } = until(s, () => boss(s).hits > 0, 60);
    expect(events).toContainEqual({ type: 'bossHit', hits: 1 });
    expect(types(events)).toContain('stomp');
    expect(types(events)).not.toContain('hurt');
    expect(s.player.body.vy).toBeLessThan(0);
    expect(boss(s).invuln).toBeGreaterThan(0.7);
    expect(boss(s).invuln).toBeLessThanOrEqual(FROST_STUN);
  });
  it('Stampfen in Benommen zählt auch', () => {
    const s = arena();
    setPhase(s, 'dazed');
    placePlayer(s, 14, 7);
    s.player.mode = 'pound';
    s.player.body.vy = 300;
    const { events } = until(s, () => boss(s).hits > 0, 60);
    expect(events).toContainEqual({ type: 'bossHit', hits: 1 });
  });
  it('in Benommen ist Seitenberührung harmlos', () => {
    const s = arena();
    setPhase(s, 'dazed');
    placePlayer(s, 13, 10);
    const ev = runGame(s, [[{}, 5]]);
    expect(types(ev)).not.toContain('hurt');
    expect(boss(s).hits).toBe(0);
  });
  it('Berührung im Scharren, Ansturm und Umdrehen trifft Kraxel, auch Draufspringen, ohne Abprall und ohne Treffer', () => {
    for (const phase of ['paw', 'charge', 'turn'] as const) {
      const s = arena();
      setPhase(s, phase);
      dropOnHead(s);
      const ev = runGame(s, [[{}, 60]]);
      expect(types(ev), phase).toContain('hurt');
      expect(types(ev), phase).not.toContain('stomp');
      expect(boss(s).hits, phase).toBe(0);
    }
  });
  it('Kiesel prallen ab, ohne Wirkung', () => {
    for (const phase of ['paw', 'dazed'] as const) {
      const s = arena();
      s.player.special = 'sling';
      setPhase(s, phase);
      s.pebbles.push({ age: 0, body: { x: bossCx(s) - 2, y: boss(s).body.y + 12, w: 4, h: 4, vx: 0, vy: 0 } });
      const ev = runGame(s, [[{}, 2]]);
      expect(types(ev)).toContain('pebblePop');
      expect(boss(s).hits).toBe(0);
      expect(boss(s).phase).toBe(phase);
    }
  });
  it('mit Enzian gibt es kein hurt und keinen Treffer; ein Stampfer in Benommen zählt trotzdem', () => {
    const s = arena();
    s.player.enzian = 30;
    setPhase(s, 'charge');
    dropOnHead(s);
    const ev = runGame(s, [[{}, 30]]);
    expect(types(ev)).not.toContain('hurt');
    expect(boss(s).hits).toBe(0);
    const s2 = arena();
    s2.player.enzian = 30;
    setPhase(s2, 'dazed');
    dropOnHead(s2);
    const { events } = until(s2, () => boss(s2).hits > 0, 60);
    expect(types(events)).not.toContain('hurt');
    expect(events).toContainEqual({ type: 'bossHit', hits: 1 });
  });
  it('Blitz: flash > 0 für BOSS_FLASH nach dem Treffer, die Schonzeit läuft unabhängig weiter', () => {
    const s = arena();
    setPhase(s, 'dazed');
    dropOnHead(s);
    until(s, () => boss(s).hits > 0, 60);
    expect(boss(s).flash).toBeGreaterThan(0);
    expect(boss(s).flash).toBeLessThanOrEqual(BOSS_FLASH);
    runGame(s, [[{}, steps(BOSS_FLASH) + 2]]);
    expect(boss(s).flash).toBe(0);
    expect(boss(s).invuln).toBeGreaterThan(0);
  });
  it('Review 4: wer den Sprung hält und auf dem Kopf hüpft, trifft je Benommenheit genau einmal (Treffer 1, 2, 3)', () => {
    const s = arena();
    for (const round of [1, 2, 3]) {
      setPhase(s, 'dazed');
      boss(s).invuln = 0;
      dropOnHead(s);
      const ev = runGame(s, [[{ jump: true }, steps(FROST_STUN) + 4]]);
      expect(ev.filter((e) => e.type === 'bossHit'), `Runde ${round}`).toEqual([{ type: 'bossHit', hits: round }]);
      expect(types(ev)).not.toContain('hurt');
    }
    expect(boss(s).phase).toBe('defeated');
  });
  it('Review 4 bis zum Umdrehen: wer weiter den Sprung hält, wird erst getroffen, wenn er nicht mehr blinkt und die Schonfrist des Umdrehens um ist', () => {
    // Wie beim Murmelkönig: Kraxel soll sich nach dem Stampfen lösen. Wer auf dem Kopf weiterhüpft, wird getroffen, sobald der Frostbock
    // nicht mehr blinkt (`invuln` 0) und `FROST_TURN_GRACE` vorbei ist; vorher federt er nur ab.
    const s = arena();
    setPhase(s, 'dazed');
    dropOnHead(s);
    let hurtAt: { invuln: number; phase: BossPhase; t: number } | null = null;
    for (let i = 0; i < steps(FROST_STUN + FROST_TURN + 1) && !hurtAt; i++) {
      const before = { invuln: boss(s).invuln, phase: boss(s).phase, t: boss(s).t };
      if (types(runGame(s, [[{ jump: true }, 1]])).includes('hurt')) hurtAt = before;
    }
    expect(boss(s).hits).toBe(1);
    expect(hurtAt).not.toBeNull();
    expect(hurtAt!.phase).not.toBe('dazed');
    expect(hurtAt!.invuln).toBeLessThanOrEqual(STEP + 1e-9);
    expect(hurtAt!.phase === 'turn' && hurtAt!.t < FROST_TURN_GRACE - 2 * STEP).toBe(false);
  });
  it('drei Treffer besiegen ihn; das Gipfelkreuz erscheint erst nach BOSS_LIE, nie im selben Schritt', () => {
    const s = arena();
    s.player.enzian = 999;
    runGame(s, [[{}, 1]]);
    boss(s).hits = 2;
    setPhase(s, 'dazed');
    dropOnHead(s);
    let defeatedAt = -1;
    for (let i = 0; i < 80 && defeatedAt < 0; i++) {
      const ev = runGame(s, [[{}, 1]]);
      if (types(ev).includes('bossDefeated')) defeatedAt = i;
    }
    expect(defeatedAt).toBeGreaterThanOrEqual(0);
    expect(boss(s).phase).toBe('defeated');
    expect(summitSpawn(s)).toBeNull();
    runGame(s, [[{}, steps(BOSS_LIE) - 5]]);
    expect(summitSpawn(s)).toBeNull();
    runGame(s, [[{}, 10]]);
    expect(summitSpawn(s)).not.toBeNull();
  });
  it('nach dem Sieg fallen keine Aufprall-Zapfen mehr', () => {
    const s = arena();
    s.player.enzian = 999;
    until(s, () => boss(s).phase === 'dazed', steps(4));
    expect(s.rocks.filter((r) => r.dynamic && r.state !== 'gone')).toHaveLength(2);
    boss(s).hits = 2;
    boss(s).invuln = 0;
    dropOnHead(s);
    until(s, () => boss(s).phase === 'defeated', 80);
    expect(s.rocks.filter((r) => r.dynamic && r.state !== 'gone')).toHaveLength(0);
  });
});

describe('Frostbock: fair nach dem Stampfen', () => {
  it('ein später Stampfer, danach sofort weg: kein hurt, auch wenn der Abprall im Umdrehen oder Scharren landet (I1)', () => {
    for (const t0 of [1.0, 1.1, 1.2, 1.3, 1.4]) {
      for (const vx of [-120, -60, 0, 60, 120]) {
        const s = arena();
        setPhase(s, 'dazed', t0);
        placePlayer(s, Math.floor(bossCx(s) / TILE), 7);
        s.player.body.x = bossCx(s) + (vx > 0 ? -8 : 8) - s.player.body.w / 2; // 8 px hinter der Mitte, aus Sicht der Anlaufrichtung
        s.player.body.y = boss(s).body.y - s.player.body.h - 1; // landet im nächsten Schritt: der Stampfer fällt auf t0
        s.player.body.vy = 100;
        s.player.body.vx = vx;
        s.playerPrevBottom = s.player.body.y + s.player.body.h;
        const away = vx > 0 ? { left: true } : { right: true };
        const ev = until(s, () => boss(s).phase === 'charge', steps(4), away).events; // bis zum nächsten Ansturm (dann ist er nicht mehr geschont)
        expect(ev, `t0 ${t0} vx ${vx}`).toContainEqual({ type: 'bossHit', hits: 1 });
        expect(types(ev), `t0 ${t0} vx ${vx}`).not.toContain('hurt');
      }
    }
  });
  it('blinkend und außerhalb von Benommen: Draufspringen federt ab, ohne Treffer; Seitenberührung ist harmlos', () => {
    for (const phase of ['turn', 'paw'] as const) {
      const s = arena();
      setPhase(s, phase, FROST_TURN_GRACE + 0.05);
      boss(s).invuln = 0.5;
      dropOnHead(s);
      const ev = runGame(s, [[{}, 30]]);
      expect(types(ev), phase).toContain('stomp');
      expect(types(ev), phase).not.toContain('hurt');
      expect(boss(s).hits, phase).toBe(0);
      const s2 = arena();
      setPhase(s2, phase, FROST_TURN_GRACE + 0.05);
      boss(s2).invuln = 0.5;
      placePlayer(s2, 13, 10);
      expect(types(runGame(s2, [[{}, 5]])), phase).not.toContain('hurt');
    }
  });
  it('Schonfrist am Anfang des Umdrehens: erst danach tut Berührung weh (ohne Treffer, nicht blinkend)', () => {
    const s = arena();
    setPhase(s, 'turn');
    placePlayer(s, 14, 10); // steht im Körper
    expect(types(runGame(s, [[{}, steps(FROST_TURN_GRACE) - 3]]))).not.toContain('hurt');
    expect(types(runGame(s, [[{}, 10]]))).toContain('hurt');
  });
  it('die Schonzeit endet immer vor dem nächsten Ansturm: kein Blinken im Ansturm, die Schonung schwächt ihn nicht', () => {
    for (const hits of [0, 1]) {
      for (let t0 = 0; t0 <= 1.4; t0 += 0.1) {
        const s = arena();
        s.player.enzian = 999;
        boss(s).hits = hits;
        setPhase(s, 'dazed', t0);
        dropOnHead(s);
        until(s, () => boss(s).phase === 'charge', steps(6));
        expect(boss(s).phase, `hits ${hits} t0 ${t0}`).toBe('charge');
        expect(boss(s).hits).toBe(hits + 1);
        expect(boss(s).invuln, `hits ${hits} t0 ${t0}`).toBe(0);
      }
    }
  });
});

describe('frostIcicleColumns', () => {
  const A = { x0: 2, x1: 17 };
  it('nie unter dem Körper, nie vor der Prallwand, immer zwei verschiedene Spalten in der Arena (viele Saaten und Lagen)', () => {
    for (const dir of [1, -1] as const) {
      for (let x = 2 * TILE; x <= 16 * TILE; x += 5) {
        for (let seed = 0; seed < 30; seed++) {
          const [a, b] = frostIcicleColumns(A, { x, w: 32 }, dir, seed);
          const lo = Math.floor(x / TILE), hi = Math.floor((x + 31.999) / TILE);
          const wall = dir > 0 ? [15, 16, 17] : [2, 3, 4];
          expect(a).not.toBe(b);
          for (const c of [a, b]) {
            expect(c).toBeGreaterThanOrEqual(A.x0);
            expect(c).toBeLessThanOrEqual(A.x1);
            expect(c >= lo && c <= hi, `Körper x=${x} Spalte ${c}`).toBe(false);
            expect(wall, `Wand dir=${dir} Spalte ${c}`).not.toContain(c);
          }
        }
      }
    }
  });
  it('ist deterministisch und hängt von der Saat ab', () => {
    const body = { x: 2 * TILE, w: 32 };
    expect(frostIcicleColumns(A, body, -1, 7)).toEqual(frostIcicleColumns(A, body, -1, 7));
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) seen.add(frostIcicleColumns(A, body, -1, seed).join(','));
    expect(seen.size).toBeGreaterThan(5);
  });
  it('im Spiel gilt dasselbe: die Zapfen nach dem Aufprall liegen nicht unter dem Körper', () => {
    for (const hits of [0, 1, 2]) {
      const s = arena();
      s.player.enzian = 999;
      boss(s).hits = hits;
      until(s, () => boss(s).phase === 'dazed', steps(4));
      const lo = Math.floor(boss(s).body.x / TILE);
      for (const r of s.rocks.filter((x) => x.dynamic)) expect(r.cx === lo || r.cx === lo + 1).toBe(false);
    }
  });
});

describe('Frostbock: ausweichen auf Eis', () => {
  /** Der Frostbock steht links (Spalte 3), Kraxel `cx` auf dem Eis (die Wand ist Spalte 18) und springt `delay` Schritte nach Beginn des Scharrens
   *  (Sprung 20 Bilder gehalten). Läuft bis 0,5 s nach dem Aufprall. */
  function dodge(cx: number, delay: number, special?: 'crampons') {
    const s = arena(special ? { special } : {});
    placePlayer(s, cx, 10);
    boss(s).body.x = 3 * TILE;
    runGame(s, [[{}, 1]]);
    const events: GameEvent[] = [];
    let after = -1;
    for (let i = 0; i < steps(6) && after < steps(0.5); i++) {
      const ev = runGame(s, [[{ jump: i >= delay && i < delay + 20 }, 1]]);
      events.push(...ev);
      if (after >= 0 || types(ev).includes('bossBump')) after++;
    }
    return { s, events };
  }
  /** Alle Sprungzeitpunkte, bei denen Kraxel bis kurz nach dem Aufprall nicht getroffen wird. */
  function safeDelays(cx: number, special?: 'crampons'): number[] {
    const ok: number[] = [];
    for (let d = 100; d <= 220; d++) if (!dodge(cx, d, special).events.some((e) => e.type === 'hurt')) ok.push(d);
    return ok;
  }
  for (const special of [undefined, 'crampons'] as const) {
    for (const cx of [16, 17]) {
      it(`Review 1 (${special ?? 'ohne Steigeisen'}, Spalte ${cx}): Sprung im richtigen Moment vor der Wand bleibt ohne hurt, der Frostbock ist danach benommen`, () => {
        const ok = safeDelays(cx, special);
        expect(ok.length).toBeGreaterThanOrEqual(5); // ein Zeitfenster, kein Zufallstreffer
        const { s, events } = dodge(cx, ok[Math.floor(ok.length / 2)]!, special);
        expect(types(events)).not.toContain('hurt');
        expect(types(events)).toContain('bossBump');
        // Kraxel landet auf dem Kopf des Benommenen (oder hinter ihm): in beiden Fällen ist er heil und der Frostbock benommen.
        expect(boss(s).phase).toBe('dazed');
        expect(s.player.mode).not.toBe('dead');
      });
    }
  }
  it('ein Sprung zu spät oder gar keiner trifft Kraxel', () => {
    expect(types(dodge(16, 9999).events)).toContain('hurt');
  });
});

describe('Frostbock: Tod und Respawn', () => {
  it('Tod, während zwei Zapfen fallen: nach dem Respawn gibt es keine Aufprall-Zapfen, die R hängen wieder und der Frostbock scharrt mit 0 Treffern', () => {
    const s = arena();
    s.player.enzian = 999;
    until(s, () => boss(s).phase === 'dazed', steps(4));
    runGame(s, [[{}, steps(ROCK_WARN_TIME) + 3]]);
    expect(s.rocks.filter((r) => r.dynamic && r.state === 'fall')).toHaveLength(2);
    boss(s).hits = 2;
    killPlayer(s);
    respawn(s);
    expect(s.rocks.filter((r) => r.dynamic)).toHaveLength(0);
    expect(s.rocks).toHaveLength(1);
    expect(s.rocks[0]).toMatchObject({ cx: 3, cy: 1, state: 'idle', dynamic: false });
    expect(boss(s)).toMatchObject({ kind: 'frostbock', phase: 'paw', hits: 0, bumps: 0, invuln: 0, flash: 0 });
    expect(boss(s).body.x).toBe(14 * TILE);
    expect(s.arena!.closed).toBe(false);
  });
});

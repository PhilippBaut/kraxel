import { describe, expect, it } from 'vitest';
import { STEP } from '../config.ts';
import { createGame, killPlayer, respawn, restartLevel } from './game.ts';
import type { GameState } from './game.ts';
import { parseLevel } from './level.ts';
import { ENZIAN_TIME } from './player.ts';
import { newRun, runAfterLevel, sessionFor } from './run.ts';
import { gameFrom, runGame } from './test-helpers.ts';

const CRATE = ['..........', '....J.....', '..........', '..........', '....P.....', '##########'];
const withCrate = (ch: string) => CRATE.map((r) => r.replace('J', ch));

/** Stößt die Kiste von unten an, wartet bis das Item draußen ist und legt es auf Kraxel. */
function openAndCollect(s: GameState) {
  const ev = runGame(s, [[{ jump: true }, 30], [{}, 45]]);
  const item = s.pickups.find((p) => p.kind === 'item')!;
  item.body.x = s.player.body.x;
  item.body.y = s.player.body.y;
  return [...ev, ...runGame(s, [[{}, 1]])];
}

describe('Spezial-Item und Enzian', () => {
  it('J ohne Helm gibt Helm, mit Helm Schleuder, mit Schleuder +10 Kristalle', () => {
    const a = gameFrom(withCrate('J'));
    openAndCollect(a);
    expect(a.player.helm).toBe(true);
    expect(a.player.special).toBe(null);

    const b = gameFrom(withCrate('J'));
    b.player.helm = true;
    openAndCollect(b);
    expect(b.player.special).toBe('sling');

    const c = gameFrom(withCrate('J'));
    c.player.helm = true;
    c.player.special = 'sling';
    openAndCollect(c);
    expect(c.session.crystals).toBe(10);
  });

  it('E gibt immer den Enzian', () => {
    const s = gameFrom(withCrate('E'));
    const ev = openAndCollect(s);
    expect(s.player.helm).toBe(false);
    expect(s.player.enzian).toBeGreaterThan(0);
    expect(s.player.enzian).toBeLessThanOrEqual(ENZIAN_TIME);
    expect(ev.map((e) => e.type)).toEqual(expect.arrayContaining(['powerUp', 'enzianStart']));
  });

  it('Schleuder aufnehmen setzt auch den Helm', () => {
    const s = gameFrom(['....P.....', '##########']);
    expect(s.player.helm).toBe(false);
    s.pickups.push({ kind: 'item', item: 'sling', index: 0, emerge: 0, taken: false, dir: 1,
      body: { ...s.player.body, vx: 0, vy: 0 } });
    runGame(s, [[{}, 1]]);
    expect(s.player.special).toBe('sling');
    expect(s.player.helm).toBe(true);
  });

  it('Treffer-Reihenfolge: Schleuder, dann Helm, dann Tod', () => {
    // Käfer läuft von rechts auf stehenden Kraxel zu; Schonzeit zwischen den Treffern abwarten.
    const s = gameFrom(['..........', '..........', '.P......k.', '##########']);
    s.player.helm = true;
    s.player.special = 'sling';
    const hits: string[] = [];
    for (let round = 0; round < 3; round++) {
      s.enemies.forEach((e) => { e.alive = true; e.active = true; e.body.x = s.player.body.x + 4; e.body.y = s.player.body.y; });
      const ev = runGame(s, [[{}, 2]]);
      hits.push(`${s.player.special ?? '-'}/${s.player.helm ? 'H' : '-'}/${ev.some((e) => e.type === 'death') ? 'tot' : 'lebt'}`);
      if (s.phase !== 'playing') break;
      runGame(s, [[{}, 100]]); // Schonzeit (1,5 s) läuft ab
    }
    expect(hits).toEqual(['-/H/lebt', '-/-/lebt', '-/-/tot']);
  });

  it('Enzian: kein Schaden, Gegner bei Berührung besiegt, nach 8 s vorbei', () => {
    const s = gameFrom(['..........', '..........', '.P......k.', '##########']);
    s.player.enzian = ENZIAN_TIME;
    const e = s.enemies[0]!;
    e.active = true;
    e.body.x = s.player.body.x + 4;
    e.body.y = s.player.body.y;
    const ev = runGame(s, [[{}, 2]]);
    expect(ev.map((x) => x.type)).toContain('enemyDefeated');
    expect(ev.map((x) => x.type)).not.toContain('hurt');
    expect(e.alive).toBe(false);
    expect(s.phase).toBe('playing');
    const ev2 = runGame(s, [[{}, Math.ceil(ENZIAN_TIME / STEP)]]);
    expect(s.player.enzian).toBe(0);
    expect(ev2.map((x) => x.type)).toContain('enzianEnd');
  });

  it('Enzian endet im Gegner: Schonzeit statt Sofort-Treffer', () => {
    const s = gameFrom(['..........', '..........', '.P......k.', '##########']);
    s.player.enzian = STEP * 1.5; // läuft im zweiten Schritt ab
    const e = s.enemies[0]!;
    e.active = true;
    e.body.x = s.player.body.x + 4;
    e.body.y = s.player.body.y;
    e.body.vx = 0;
    // Gegner bleibt stehen: keine Berührung im ersten Schritt zählen, daher lebendig halten
    e.alive = true;
    const ev: string[] = [];
    for (let i = 0; i < 3; i++) {
      e.alive = true;
      e.body.x = s.player.body.x + 4;
      ev.push(...runGame(s, [[{}, 1]]).map((x) => x.type));
    }
    expect(s.player.enzian).toBe(0);
    expect(s.player.invuln).toBeGreaterThan(0);
    expect(ev).toContain('enzianEnd');
    expect(ev).not.toContain('hurt');
    expect(s.phase).toBe('playing');
  });

  it('Runde trägt Schleuder ins nächste Level, Tod nimmt sie', () => {
    const L = parseLevel('t', 'name: t\nworld: 1\n---\n.......\nP......\n#######');
    const a = createGame(L);
    a.player.helm = true;
    a.player.special = 'sling';
    const run = runAfterLevel(newRun(), a);
    expect(run.special).toBe('sling');
    const b = createGame(L, sessionFor(run), { helm: run.helm, special: run.special });
    expect(b.player.special).toBe('sling');
    expect(b.player.helm).toBe(true);
    killPlayer(b);
    respawn(b);
    expect(b.player.special).toBe(null);
    restartLevel(b);
    expect(b.player.special).toBe('sling');
  });
});

describe('Steigeisen', () => {
  const give = (s: GameState, sp: 'sling' | 'crampons' | null, helm = true) => { s.player.helm = helm; s.player.special = sp; };

  it('T ohne Helm gibt Helm, mit Helm Steigeisen (setzt auch den Helm), mit Steigeisen +10 Kristalle', () => {
    const a = gameFrom(withCrate('T'));
    openAndCollect(a);
    expect(a.player.helm).toBe(true);
    expect(a.player.special).toBe(null);

    const b = gameFrom(withCrate('T'));
    b.player.helm = true;
    const ev = openAndCollect(b);
    expect(b.player.special).toBe('crampons');
    expect(b.player.helm).toBe(true);
    expect(ev).toContainEqual({ type: 'powerUp', item: 'crampons' });

    const c = gameFrom(withCrate('T'));
    give(c, 'crampons');
    openAndCollect(c);
    expect(c.session.crystals).toBe(10);
    expect(c.player.special).toBe('crampons');
  });

  it('ein neues Spezial-Item ersetzt das alte, in beide Richtungen', () => {
    const a = gameFrom(withCrate('T'));
    give(a, 'sling');
    openAndCollect(a);
    expect(a.player.special).toBe('crampons');
    expect(a.session.crystals).toBe(0);

    const b = gameFrom(withCrate('J'));
    give(b, 'crampons');
    openAndCollect(b);
    expect(b.player.special).toBe('sling');
    expect(b.session.crystals).toBe(0);
  });

  it('ein Treffer nimmt die Steigeisen, der Helm bleibt', () => {
    const s = gameFrom(['..........', '..........', '.P......k.', '##########']);
    give(s, 'crampons');
    s.enemies.forEach((e) => { e.active = true; e.body.x = s.player.body.x + 4; e.body.y = s.player.body.y; });
    runGame(s, [[{}, 2]]);
    expect(s.player.special).toBe(null);
    expect(s.player.helm).toBe(true);
    expect(s.phase).toBe('playing');
  });

  it('Schleuder-Steine gibt es mit Steigeisen nicht', () => {
    const s = gameFrom(['..........', '.P........', '##########']);
    give(s, 'crampons');
    runGame(s, [[{ action: true }, 3]]);
    expect(s.pebbles.length).toBe(0);
  });

  it('Start mit Steigeisen: nach Tod und Levelneustart wieder da; im Level gefunden: nach dem Tod weg', () => {
    const L = parseLevel('t', 'name: t\nworld: 1\n---\n.......\nP......\n#######');
    const a = createGame(L, undefined, { special: 'crampons' });
    expect(a.player.special).toBe('crampons');
    expect(a.player.helm).toBe(true);
    killPlayer(a);
    respawn(a); // wie bei der Schleuder: am Steinmännchen ohne Spezial-Item
    expect(a.player.special).toBe(null);
    restartLevel(a); // der Neustart des Levels stellt die mitgebrachten Steigeisen wieder her
    expect(a.player.special).toBe('crampons');
    expect(a.player.helm).toBe(true);

    const b = createGame(L);
    b.player.helm = true;
    b.player.special = 'crampons';
    killPlayer(b);
    respawn(b);
    expect(b.player.special).toBe(null);
  });

  it('runAfterLevel gibt die Steigeisen weiter', () => {
    const L = parseLevel('t', 'name: t\nworld: 1\n---\n.......\nP......\n#######');
    const a = createGame(L);
    a.player.helm = true;
    a.player.special = 'crampons';
    const run = runAfterLevel(newRun(), a);
    expect(run.special).toBe('crampons');
    const b = createGame(L, sessionFor(run), { helm: run.helm, special: run.special });
    expect(b.player.special).toBe('crampons');
  });
});

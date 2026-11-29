import { describe, expect, it } from 'vitest';
import { defaultSave, type LevelRecord, type SaveData } from '../core/save.ts';
import { enterable, nodeOpen, openedBetween, validateMap, worldCleared } from '../core/worldmap.ts';
import { gateArrow, gateIsNew, gateTarget, mapForLevel, mapForNode, WORLD_MAPS } from './index.ts';
import { WORLD1 } from './world1.ts';
import { WORLD2 } from './world2.ts';

const IDS1 = ['1-1', '1-2', '1-3', '1-4', '1-F'];
const IDS2 = ['2-1', '2-2', '2-3', '2-4', '2-F'];

const rec = (r: Partial<LevelRecord>): LevelRecord => ({ bestTime: null, edelweiss: [false, false, false], completed: false, exits: { normal: false, secret: false }, ...r });
const save = (levels: Record<string, Partial<LevelRecord>>): SaveData => ({ ...defaultSave(), levels: Object.fromEntries(Object.entries(levels).map(([id, r]) => [id, rec(r)])) });
const normal = (...ids: string[]): SaveData => save(Object.fromEntries(ids.map((id) => [id, { completed: true, exits: { normal: true, secret: false } }])));
const secret = (...ids: string[]): SaveData => save(Object.fromEntries(ids.map((id) => [id, { completed: true, exits: { normal: false, secret: true } }])));
const names = (m: typeof WORLD2, a: SaveData, b: SaveData) => openedBetween(m, a, b).map((p) => `${p.from}→${p.to}`);

describe('Karten', () => {
  it('WORLD1 und WORLD2 sind gültig', () => {
    expect(validateMap(WORLD1, IDS1)).toEqual([]);
    expect(validateMap(WORLD2, IDS2)).toEqual([]);
  });

  it('WORLD_MAPS enthält beide Karten, Welten 1 und 2, 16 x 12', () => {
    expect(WORLD_MAPS).toEqual([WORLD1, WORLD2]);
    expect(WORLD_MAPS.map((m) => m.world)).toEqual([1, 2]);
    expect(WORLD2.width).toBe(16);
    expect(WORLD2.height).toBe(12);
  });

  it('Punkt-IDs sind über beide Karten eindeutig, jede Level-ID steht auf genau einer Karte', () => {
    const ids = WORLD_MAPS.flatMap((m) => m.nodes.map((n) => n.id));
    expect(new Set(ids).size).toBe(ids.length);
    const levels = WORLD_MAPS.flatMap((m) => m.nodes.map((n) => n.levelId)).filter((l) => l !== null);
    expect(new Set(levels).size).toBe(levels.length);
    expect([...levels].sort()).toEqual([...IDS1, ...IDS2].sort());
  });

  it('Punkte von Karte 2 laut Plan', () => {
    const n = (id: string) => WORLD2.nodes.find((x) => x.id === id)!;
    expect(WORLD2.start).toBe('pass-2');
    expect([n('pass-2').kind, n('pass-2').name]).toEqual(['gate', 'ZUR ALMWIESE']);
    expect(n('2-2').name).toBe('EISFALL');
    expect([n('2-F').kind, n('2-F').name]).toEqual(['fortress', 'FROSTBURG']);
    expect([n('teaser-2').kind, n('teaser-2').name]).toEqual(['teaser', 'FORTSETZUNG FOLGT']);
    expect(WORLD2.paths.map((p) => `${p.from}→${p.to}:${p.via}`)).toEqual(['pass-2→2-1:always', '2-1→2-2:normal', '2-2→2-3:normal', '2-3→2-4:normal', '2-2→2-4:secret', '2-4→2-F:normal', '2-F→teaser-2:normal']);
  });

  it('mapForLevel, mapForNode', () => {
    expect(mapForLevel('2-3')).toBe(WORLD2);
    expect(mapForLevel('1-3')).toBe(WORLD1);
    expect(mapForLevel('uebungsplatz')).toBeUndefined();
    expect(mapForNode('pass-1')).toBe(WORLD1);
    expect(mapForNode('pass-2')).toBe(WORLD2);
    expect(mapForNode('unbekannt')).toBeUndefined();
  });

  it('gateTarget führt hin und zurück', () => {
    expect(gateTarget(WORLD1, 'pass-1')).toEqual({ map: WORLD2, node: 'pass-2' });
    expect(gateTarget(WORLD2, 'pass-2')).toEqual({ map: WORLD1, node: 'pass-1' });
    expect(gateTarget(WORLD1, '1-1')).toBeNull();
    expect(gateTarget(WORLD1, 'gibtsnicht')).toBeNull();
  });
});

describe('Pass auf Karte 1', () => {
  it('pass-1 ist nur nach dem normalen Ausgang von 1-F offen und betretbar', () => {
    const before = normal('1-1', '1-2', '1-3', '1-4');
    const after = normal('1-1', '1-2', '1-3', '1-4', '1-F');
    expect(nodeOpen(WORLD1, 'pass-1', before)).toBe(false);
    expect(enterable(WORLD1, 'pass-1', before)).toBe(false);
    expect(nodeOpen(WORLD1, 'pass-1', after)).toBe(true);
    expect(enterable(WORLD1, 'pass-1', after)).toBe(true);
    expect(names(WORLD1, before, after)).toEqual(['1-F→pass-1']);
  });
  it('der Pass ist kein Level: Hütte bleibt nicht betretbar', () => {
    expect(enterable(WORLD1, 'hut', normal('1-1'))).toBe(false);
  });
});

describe('Karte 2', () => {
  it('pass-2 ist als Start immer offen und betretbar', () => {
    expect(nodeOpen(WORLD2, 'pass-2', defaultSave())).toBe(true);
    expect(enterable(WORLD2, 'pass-2', defaultSave())).toBe(true);
    expect(nodeOpen(WORLD2, '2-1', defaultSave())).toBe(true);
    expect(nodeOpen(WORLD2, '2-2', defaultSave())).toBe(false);
  });
  it('2-1 normal öffnet 2-1→2-2', () => {
    expect(names(WORLD2, defaultSave(), normal('2-1'))).toEqual(['2-1→2-2']);
  });
  it('der geheime Ausgang von 2-2 öffnet 2-2→2-4', () => {
    const before = normal('2-1');
    expect(names(WORLD2, before, { ...before, levels: { ...before.levels, ...secret('2-2').levels } })).toEqual(['2-2→2-4']);
    expect(nodeOpen(WORLD2, '2-4', secret('2-2', '2-1'))).toBe(false); // 2-1 hat hier keinen normalen Ausgang
    expect(nodeOpen(WORLD2, '2-4', { ...normal('2-1'), levels: { ...normal('2-1').levels, ...secret('2-2').levels } })).toBe(true);
  });
  it('worldCleared nur beim normalen Ausgang von 2-F', () => {
    const base = normal('2-1', '2-2', '2-3', '2-4');
    const secretF = { ...base, levels: { ...base.levels, ...secret('2-F').levels } };
    const normalF = normal('2-1', '2-2', '2-3', '2-4', '2-F');
    expect(worldCleared(WORLD2, openedBetween(WORLD2, base, secretF))).toBe(false);
    expect(worldCleared(WORLD2, openedBetween(WORLD2, base, normalF))).toBe(true);
    expect(worldCleared(WORLD2, openedBetween(WORLD2, normal('2-1'), normal('2-1', '2-2')))).toBe(false);
  });

  it('jeder Pass führt auf einen vorhandenen Punkt der Zielkarte', () => {
    let gates = 0;
    for (const m of WORLD_MAPS) {
      for (const n of m.nodes.filter((x) => x.kind === 'gate')) {
        gates++;
        const t = gateTarget(m, n.id);
        expect(t, n.id).not.toBeNull();
        expect(t!.map.nodes.some((x) => x.id === t!.node), n.id).toBe(true);
      }
    }
    expect(gates).toBeGreaterThanOrEqual(2);
  });
});

describe('Pass: neu und Pfeilrichtung', () => {
  const g1 = WORLD1.nodes.find((n) => n.id === 'pass-1')!;
  const g2 = WORLD2.nodes.find((n) => n.id === 'pass-2')!;
  it('gateIsNew: wahr, solange kein Level der Zielkarte einen Eintrag hat', () => {
    expect(gateIsNew(g1, normal('1-1', '1-2', '1-3', '1-4', '1-F'))).toBe(true);
    expect(gateIsNew(g1, normal('1-1', '1-F', '2-1'))).toBe(false);
    expect(gateIsNew(g1, save({ '2-3': {} }))).toBe(false); // auch ein Eintrag ohne Sieg (Game Over, Edelweiß) zählt
  });
  it('gateIsNew: pass-2 zeigt zurück auf Karte 1, die längst Einträge hat', () => {
    expect(gateIsNew(g2, normal('1-1'))).toBe(false);
    expect(gateIsNew(g2, defaultSave())).toBe(true);
  });
  it('gateIsNew: kein Pass ergibt falsch', () => {
    expect(gateIsNew(WORLD1.nodes.find((n) => n.id === '1-1')!, defaultSave())).toBe(false);
  });
  it('gateArrow: der Pfeil zeigt vom Kartenrand hinaus', () => {
    expect(gateArrow(WORLD2, g2)).toBe('left');
    expect(gateArrow(WORLD1, g1)).toBe('up');
  });
  it('gateArrow: für jeden Pass der Karten wohldefiniert und zum Rand hin', () => {
    for (const m of WORLD_MAPS) for (const n of m.nodes.filter((x) => x.kind === 'gate')) {
      const a = gateArrow(m, n);
      const dist = { left: n.cx, right: m.width - 1 - n.cx, up: n.cy }[a];
      expect([n.id, dist <= 2]).toEqual([n.id, true]);
    }
  });
});

describe('Kartenkacheln unter Wegen', () => {
  it('jede Wegzelle ist in tiles ein Grundboden (.)', () => {
    const bad: string[] = [];
    for (const m of WORLD_MAPS) for (const p of m.paths) for (const [x, y] of p.cells) if (m.tiles[y]![x] !== '.') bad.push(`Welt ${m.world} ${p.from}→${p.to} ${x},${y}:${m.tiles[y]![x]}`);
    expect(bad).toEqual([]);
  });
});

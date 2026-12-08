// Speicherstand: Bestzeiten, Edelweiß, Ausgänge, Stummschaltung und letzter Kartenpunkt. Kein Phaser, kein DOM.
import type { KeyValueStore } from './types.ts';

export const SAVE_KEY = 'kraxel-save-v2';
export const SAVE_KEY_V1 = 'kraxel-save-v1';

export type ExitKind = 'normal' | 'secret';
export interface LevelRecord { bestTime: number | null; edelweiss: [boolean, boolean, boolean]; completed: boolean; exits: { normal: boolean; secret: boolean } }
/** `levelRevs`: Fassung der Level-Einträge je Level-ID. Steigt die Fassung eines Levels, wird sein alter Eintrag einmal verworfen (siehe `LEVEL_REVS`). */
export interface SaveData { version: 2; levels: Record<string, LevelRecord>; muted: boolean; musicMuted: boolean; lastNode: string | null; levelRevs: Record<string, number> }

/**
 * Fassung der Level-Einträge je Level-ID. Stimmt die gespeicherte Fassung nicht mit dieser Tabelle überein, wird der Eintrag dieses Levels einmal verworfen (Version 2 bleibt).
 * 1-F war zuerst ein Platzhalter, der in Sekunden zu schaffen war. Wird ein Platzhalter-Level durch das echte ersetzt, kommt seine ID mit der nächsten Fassung hierher
 * (2-1: echtes Level „Verschneite Alm“ statt Platzhalter, 2-2: echtes Level „Eisfall“ statt Platzhalter, 2-3: echtes Level „Gletscherspalte“ statt Platzhalter,
 * 2-4: echtes Level „Frostgrat“ statt Platzhalter, 2-F: echte Festung „Frostburg“ statt Platzhalter).
 */
export const LEVEL_REVS: Readonly<Record<string, number>> = { '1-F': 1, '2-1': 1, '2-2': 1, '2-3': 1, '2-4': 1, '2-F': 1 };

export function defaultSave(): SaveData {
  return { version: 2, levels: {}, muted: false, musicMuted: false, lastNode: null, levelRevs: { ...LEVEL_REVS } };
}

/** Gültige Fassungen übernehmen; alles andere (fehlend, kaputt) gilt als nicht vorhanden. */
function readRevs(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(v)) return out;
  for (const [id, rev] of Object.entries(v)) if (typeof rev === 'number' && Number.isFinite(rev)) out[id] = rev;
  return out;
}

/**
 * Einmalig und wiederholbar: Einträge mit veralteter Fassung verwerfen und die Fassung nachtragen. Ein verworfenes Level lässt `lastNode` stehen (die Karte fällt selbst auf den Start zurück).
 * Sonderfall Teaser: Zeigt `lastNode` auf den nun gesperrten Teaser, geht es zur Festung zurück, wenn deren Platzhalter-Eintrag fiel. Mit echtem 1-F-Eintrag heißt der Teaser inzwischen Pass `pass-1`.
 */
function migrate(d: SaveData, revs: Readonly<Record<string, number>>): SaveData {
  const stale = Object.keys(revs).filter((id) => d.levelRevs[id] !== revs[id]);
  const teaser = d.lastNode === 'teaser';
  if (stale.length === 0) return teaser ? { ...d, lastNode: 'pass-1' } : d;
  const levels = { ...d.levels };
  const levelRevs = { ...d.levelRevs };
  for (const id of stale) { delete levels[id]; levelRevs[id] = revs[id]!; }
  return { ...d, levels, lastNode: teaser ? (stale.includes('1-F') ? '1-F' : 'pass-1') : d.lastNode, levelRevs };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Gemeinsame Prüfung von Bestzeit, Edelweiß und `completed` (v1 und v2). */
function baseLevelOk(v: Record<string, unknown>): boolean {
  const { bestTime, edelweiss, completed } = v;
  const timeOk = bestTime === null || (typeof bestTime === 'number' && Number.isFinite(bestTime));
  const edelweissOk = Array.isArray(edelweiss) && edelweiss.length === 3 && edelweiss.every((e) => typeof e === 'boolean');
  return timeOk && edelweissOk && typeof completed === 'boolean';
}

function parseV2(raw: string, revs: Readonly<Record<string, number>>): SaveData | null {
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || data.version !== 2) return null;
  const { levels, muted, musicMuted, lastNode } = data;
  if (!isRecord(levels) || typeof muted !== 'boolean' || typeof musicMuted !== 'boolean') return null;
  if (lastNode !== null && typeof lastNode !== 'string') return null;
  const out: Record<string, LevelRecord> = {};
  for (const [id, rec] of Object.entries(levels)) {
    if (!isRecord(rec) || !baseLevelOk(rec)) return null;
    const exits = rec.exits;
    if (!isRecord(exits) || typeof exits.normal !== 'boolean' || typeof exits.secret !== 'boolean') return null;
    const e = rec.edelweiss as boolean[];
    out[id] = { bestTime: rec.bestTime as number | null, edelweiss: [e[0], e[1], e[2]], completed: rec.completed as boolean, exits: { normal: exits.normal, secret: exits.secret } };
  }
  return migrate({ version: 2, levels: out, muted, musicMuted, lastNode, levelRevs: readRevs(data.levelRevs) }, revs);
}

/** Alten v1-Stand übernehmen: ein abgeschlossenes Level zählt als normaler Ausgang. */
function parseV1(raw: string, revs: Readonly<Record<string, number>>): SaveData | null {
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data) || data.version !== 1) return null;
  const { levels, muted } = data;
  if (!isRecord(levels) || typeof muted !== 'boolean') return null;
  const out: Record<string, LevelRecord> = {};
  for (const [id, rec] of Object.entries(levels)) {
    if (!isRecord(rec) || !baseLevelOk(rec)) return null;
    const e = rec.edelweiss as boolean[];
    const completed = rec.completed as boolean;
    out[id] = { bestTime: rec.bestTime as number | null, edelweiss: [e[0], e[1], e[2]], completed, exits: { normal: completed, secret: false } };
  }
  return migrate({ version: 2, levels: out, muted, musicMuted: false, lastNode: null, levelRevs: {} }, revs);
}

function tryRead(store: KeyValueStore, key: string, parse: (raw: string, revs: Readonly<Record<string, number>>) => SaveData | null, revs: Readonly<Record<string, number>>): SaveData | null {
  try {
    const raw = store.getItem(key);
    return raw === null ? null : parse(raw, revs);
  } catch {
    return null;
  }
}

/** Gespeicherten Stand lesen: v2, sonst v1 übernommen, sonst Standard. Wirft nie. `revs`: Fassungstabelle (nur Tests ersetzen sie). */
export function loadSave(store: KeyValueStore | null, revs: Readonly<Record<string, number>> = LEVEL_REVS): SaveData {
  if (!store) return defaultSave();
  return tryRead(store, SAVE_KEY, parseV2, revs) ?? tryRead(store, SAVE_KEY_V1, parseV1, revs) ?? defaultSave();
}

/** Speichern wirft nie: ist der Speicher voll oder gesperrt, gilt der Stand nur für diese Sitzung. */
export function writeSave(store: KeyValueStore | null, d: SaveData): void {
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(d));
  } catch {
    // Speicher voll oder gesperrt: nichts weiter zu tun.
  }
}

function mergeEdelweiss(prev: LevelRecord | undefined, e: [boolean, boolean, boolean]): [boolean, boolean, boolean] {
  return [(prev?.edelweiss[0] ?? false) || e[0], (prev?.edelweiss[1] ?? false) || e[1], (prev?.edelweiss[2] ?? false) || e[2]];
}

/** Ergebnis eines Levels einarbeiten. Bestzeit ist das Minimum, Edelweiß wird vereinigt. Die Eingabe bleibt unverändert. */
export function recordResult(
  d: SaveData,
  levelId: string,
  time: number,
  edelweiss: [boolean, boolean, boolean],
  exit: ExitKind = 'normal',
): { data: SaveData; newBest: boolean } {
  const prev = d.levels[levelId];
  const prevBest = prev?.bestTime ?? null;
  const newBest = prevBest === null || time < prevBest;
  const merged: LevelRecord = { bestTime: newBest ? time : prevBest, edelweiss: mergeEdelweiss(prev, edelweiss), completed: true, exits: { normal: prev?.exits.normal === true || exit === 'normal', secret: prev?.exits.secret === true || exit === 'secret' } };
  return {
    data: { ...d, levels: { ...d.levels, [levelId]: merged } },
    newBest,
  };
}

/** Nur Edelweiß einarbeiten (Game Over): vereinigt, Bestzeit und `completed` bleiben, wie sie waren. Die Eingabe bleibt unverändert. */
export function recordEdelweiss(d: SaveData, levelId: string, edelweiss: [boolean, boolean, boolean]): SaveData {
  const prev = d.levels[levelId];
  const merged: LevelRecord = { bestTime: prev?.bestTime ?? null, edelweiss: mergeEdelweiss(prev, edelweiss), completed: prev?.completed ?? false, exits: { normal: prev?.exits.normal ?? false, secret: prev?.exits.secret ?? false } };
  return { ...d, levels: { ...d.levels, [levelId]: merged } };
}

/** Letzten Kartenpunkt merken. Die Eingabe bleibt unverändert. */
export function withLastNode(d: SaveData, node: string): SaveData {
  return { ...d, lastNode: node };
}

/**
 * localStorage, oder null wenn es fehlt oder der Zugriff wirft (z. B. privater Modus in Safari).
 * Ohne `document` (Node-Tests) wird localStorage gar nicht angefasst: Node 26 gibt beim Zugriff eine Warnung aus.
 */
export function safeStorage(): KeyValueStore | null {
  if (typeof globalThis.document === 'undefined') return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

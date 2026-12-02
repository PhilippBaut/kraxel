// Textur-Schlüssel je Welt. Rein, damit Szenen und Tests dieselben Namen benutzen.

import type { SoundName } from '../audio/sfx.ts';

export type BgLayer = 'sky' | 'far' | 'hills' | 'clouds';

/** Welten, deren Texturen der Start (BootScene) backt. Nur für diese gibt es Schlüssel; eine neue Welt hier eintragen. */
export const BAKED_WORLDS = [1, 2] as const;

/** Kacheln und Hintergrund-Ebenen eines Levels. Die Burg (`stil: burg`) hat je Welt eigene Schlüssel: Welt 1 `tiles-burg` / `bg-burg-*` (unverändert), Welt 2 `tiles-burg-w2` / `bg-burg-w2-*` (eisblau). */
export function worldTextureKeys(world: number, style?: 'burg'): { tiles: string; bg: (layer: BgLayer) => string } {
  if (!isBakedWorld(world)) throw new Error(`Unbekannte Welt ${world}`);
  if (style === 'burg') {
    const tag = world === 1 ? '' : `-w${world}`;
    return { tiles: `tiles-burg${tag}`, bg: (layer) => `bg-burg${tag}-${layer}` };
  }
  return { tiles: `tiles-w${world}`, bg: (layer) => `bg-w${world}-${layer}` };
}

export type BakedWorld = (typeof BAKED_WORLDS)[number];

/** Alles, was in einer gebackenen Welt anders aussieht oder klingt als in den anderen; eine Welt trägt hier genau einen Eintrag. */
export interface WorldLook {
  /** Wasseroberfläche (zwei Wellenbilder), Wassertiefe, Deckenbrocken und dessen Splitter. */
  hazard: { waterTop: readonly [string, string]; water: string; rock: string; debris: string };
  /** Klänge für die Warnung und den Aufprall des Deckenbrockens. */
  sounds: { rockWarn: SoundName; rockBreak: SoundName };
  /** Staubfarben des rieselnden Brockens (zwei Farben im Wechsel). */
  dust: readonly [number, number];
  /** Waagerechter Versatz des Brockenbildes zum Körper (px): das Zapfenbild ist 16 px breit, der Körper 12 px. */
  rockDx: number;
  /** Farbe, in der Gruben nach unten dunkel werden. */
  pitShade: number;
}

export const WORLD_LOOK: Readonly<Record<BakedWorld, WorldLook>> = {
  1: {
    hazard: { waterTop: ['waterTop1', 'waterTop2'], water: 'water', rock: 'fallRock', debris: 'debris' },
    sounds: { rockWarn: 'rumble', rockBreak: 'rockBreak' },
    dust: [0xe0d0b0, 0x8a7a62], rockDx: 0, pitShade: 0x120a1e,
  },
  2: {
    hazard: { waterTop: ['iceWaterTop1', 'iceWaterTop2'], water: 'iceWater', rock: 'icicle', debris: 'iceDebris' },
    sounds: { rockWarn: 'icicleWarn', rockBreak: 'icicleBreak' },
    dust: [0xffffff, 0x8fd3f5], rockDx: -2, pitShade: 0x0a1c36,
  },
};

/** Der Eintrag der Welt; eine Welt ohne gebackene Texturen ist ein Fehler (wie bei `worldTextureKeys`). */
export function worldLook(world: number): WorldLook {
  if (!isBakedWorld(world)) throw new Error(`Unbekannte Welt ${world}`);
  return WORLD_LOOK[world];
}

function isBakedWorld(world: number): world is BakedWorld {
  return Number.isInteger(world) && (BAKED_WORLDS as readonly number[]).includes(world);
}

/** Schlüssel für Wasser, Deckenbrocken und Splitter je Welt (Welt 2: Eiswasser, Eiszapfen, Eissplitter). */
export function hazardTextureKeys(world: number): WorldLook['hazard'] {
  return worldLook(world).hazard;
}

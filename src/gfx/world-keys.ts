// Textur-Schlüssel je Welt. Rein, damit Szenen und Tests dieselben Namen benutzen.

export type BgLayer = 'sky' | 'far' | 'hills' | 'clouds';

/** Welten, deren Texturen der Start (BootScene) backt. Nur für diese gibt es Schlüssel; eine neue Welt hier eintragen. */
export const BAKED_WORLDS = [1, 2] as const;

/** Kacheln und Hintergrund-Ebenen eines Levels; der Burg-Stil hat für alle Welten dieselben Schlüssel (bis zur Burg je Welt). */
export function worldTextureKeys(world: number, style?: 'burg'): { tiles: string; bg: (layer: BgLayer) => string } {
  if (!Number.isInteger(world) || !(BAKED_WORLDS as readonly number[]).includes(world)) throw new Error(`Unbekannte Welt ${world}`);
  if (style === 'burg') return { tiles: 'tiles-burg', bg: (layer) => `bg-burg-${layer}` };
  return { tiles: `tiles-w${world}`, bg: (layer) => `bg-w${world}-${layer}` };
}

/** Schlüssel für Wasser, Deckenbrocken und Splitter je Welt: Welt 2 hat Eiswasser, Eiszapfen und Eissplitter, alles andere Bach und Fels. */
export function hazardTextureKeys(world: number): { waterTop: readonly [string, string]; water: string; rock: string; debris: string } {
  if (world === 2) return { waterTop: ['iceWaterTop1', 'iceWaterTop2'], water: 'iceWater', rock: 'icicle', debris: 'iceDebris' };
  return { waterTop: ['waterTop1', 'waterTop2'], water: 'water', rock: 'fallRock', debris: 'debris' };
}

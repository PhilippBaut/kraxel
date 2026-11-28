// Textur-Schlüssel je Welt. Rein, damit Szenen und Tests dieselben Namen benutzen.
import { WORLDS } from './palette.ts';

export type BgLayer = 'sky' | 'far' | 'hills' | 'clouds';

/** Kacheln und Hintergrund-Ebenen eines Levels; der Burg-Stil hat für alle Welten dieselben Schlüssel (bis zur Burg je Welt). */
export function worldTextureKeys(world: number, style?: 'burg'): { tiles: string; bg: (layer: BgLayer) => string } {
  if (!Number.isInteger(world) || world < 1 || world > WORLDS.length) throw new Error(`Unbekannte Welt ${world}`);
  if (style === 'burg') return { tiles: 'tiles-burg', bg: (layer) => `bg-burg-${layer}` };
  return { tiles: `tiles-w${world}`, bg: (layer) => `bg-w${world}-${layer}` };
}

// Alle Weltkarten und die Wege zwischen ihnen. Hier, damit `core/worldmap.ts` frei von Kartendaten bleibt.
import type { SaveData } from '../core/save.ts';
import type { MapNode, WorldMap } from '../core/worldmap.ts';
import { WORLD1 } from './world1.ts';
import { WORLD2 } from './world2.ts';

export const WORLD_MAPS: readonly WorldMap[] = [WORLD1, WORLD2];

/** Die Karte, auf der ein Punkt liegt (Punkt-IDs sind über alle Karten eindeutig). */
export function mapForNode(id: string): WorldMap | undefined {
  return WORLD_MAPS.find((m) => m.nodes.some((n) => n.id === id));
}

/** Die Karte, auf der ein Level liegt (undefined z. B. beim Übungsplatz). */
export function mapForLevel(levelId: string): WorldMap | undefined {
  return WORLD_MAPS.find((m) => m.nodes.some((n) => n.levelId === levelId));
}

/** Ziel eines Passes: die andere Karte und ihr Punkt; null, wenn `id` kein Pass ist oder das Ziel fehlt. */
export function gateTarget(m: WorldMap, id: string): { map: WorldMap; node: string } | null {
  const gate = m.nodes.find((n) => n.id === id)?.gate;
  if (!gate) return null;
  const map = WORLD_MAPS.find((w) => w.world === gate.world);
  return map && map.nodes.some((n) => n.id === gate.node) ? { map, node: gate.node } : null;
}

/** Ein Pass ist neu, solange noch kein Level seiner Zielkarte einen Eintrag hat: die Karte blinkt ihn dann an. Kein Pass: false. */
export function gateIsNew(node: MapNode, save: SaveData): boolean {
  if (node.kind !== 'gate' || !node.gate) return false;
  const target = WORLD_MAPS.find((w) => w.world === node.gate!.world);
  if (!target) return false;
  return !target.nodes.some((n) => n.levelId !== null && save.levels[n.levelId] !== undefined);
}

/** Richtung des Pass-Pfeils: hinaus über den nächsten Kartenrand (links, rechts oder oben; unten gibt es keinen Pfeil). Gleichstand: links vor rechts vor oben. */
export function gateArrow(m: WorldMap, node: MapNode): 'left' | 'right' | 'up' {
  const left = node.cx, right = m.width - 1 - node.cx, up = node.cy;
  if (left <= right && left <= up) return 'left';
  return right <= up ? 'right' : 'up';
}

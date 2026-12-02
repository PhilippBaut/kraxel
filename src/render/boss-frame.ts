// Bildwahl des Frostbocks nach Phase (rein, damit sie ohne Phaser testbar ist).
import type { BossPhase } from '../core/boss.ts';

/** Scharren wechselt zweimal pro Sekunde das Bild (der Huf kratzt), der Ansturm 12-mal (Galopp). */
export const PAW_FPS = 2, GALLOP_FPS = 12;

/** Texturname des Frostbocks für die Phase; `time` ist die Szenenzeit in Sekunden. Er schaut im Bild nach rechts, die Ansicht spiegelt nach `dir`. */
export function frostbockFrame(phase: BossPhase, time: number): string {
  switch (phase) {
    case 'paw': return Math.floor(time * PAW_FPS) % 2 === 0 ? 'frostPaw1' : 'frostPaw2';
    case 'charge': return Math.floor(time * GALLOP_FPS) % 2 === 0 ? 'frostCharge1' : 'frostCharge2';
    case 'dazed': return 'frostDazed';
    case 'turn': return 'frostTurn';
    case 'defeated': return 'frostDown';
    default: return 'frostPaw1';
  }
}

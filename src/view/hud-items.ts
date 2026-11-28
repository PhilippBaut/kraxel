// Welches Spezial-Item das HUD zeigt und wann der Aktionsknopf erscheint. Ohne Phaser.
import type { Phase } from '../core/game.ts';
import type { SpecialItem } from '../core/types.ts';

/** Nur die Schleuder hat einen Aktionsknopf; Steigeisen wirken von selbst. */
export function carriesSling(special: SpecialItem | null): boolean {
  return special === 'sling';
}

/** Nur im Spielen: Beim Fallen nach dem Tod und bei GAME OVER bleiben Symbol und Knopf weg, obwohl `special` noch gesetzt ist. */
export function hudSpecial(phase: Phase, special: SpecialItem | null): SpecialItem | null {
  return phase === 'playing' ? special : null;
}

// Alle sichtbaren Texte, Deutsch in Großbuchstaben („ß“ wird „SS“).
export const TEXT = {
  TITLE: 'KRAXEL',
  TAP_TO_START: 'TIPPEN ZUM STARTEN',
  IOS_HINT: ['FÜR VOLLBILD: TEILEN →', 'ZUM HOME-BILDSCHIRM'],
  PAUSE: 'PAUSE',
  RESUME: 'WEITER',
  RESTART: 'NEU STARTEN',
  SOUND_ON: 'TON: AN',
  SOUND_OFF: 'TON: AUS',
  GOAL: 'GIPFEL ERREICHT!',
  TIME: 'ZEIT',
  BEST: 'BESTZEIT',
  NEW_RECORD: 'NEUER REKORD!',
  AGAIN: 'NOCHMAL',
  NEXT: 'WEITER',
  GAME_OVER: 'GAME OVER',
  CRYSTALS: 'KRISTALLE',
  EDELWEISS: 'EDELWEISS',
  CONTROLS: 'STEUERUNG',
  CONTROLS_HINT: 'KNOPF ZIEHEN ZUM VERSCHIEBEN',
  DEFAULTS: 'STANDARD',
  DONE: 'FERTIG',
  TO_MAP: 'ZUR KARTE',
  TO_TITLE: 'TITEL',
  COMING_SOON: 'FORTSETZUNG FOLGT',
  NO_TIME: '-:--',
} as const;

const WORLD_CLEAR: Readonly<Record<number, string>> = { 1: 'GRASWELT GESCHAFFT!', 2: 'EISWELT GESCHAFFT!' };

/** Band auf der Karte nach dem ersten Sieg über die Festung einer Welt. */
export function worldClearText(world: number): string {
  const t = WORLD_CLEAR[world];
  if (t === undefined) throw new Error(`Kein Band-Text für Welt ${world}`);
  return t;
}

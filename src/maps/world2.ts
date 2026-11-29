// Karte der Eiswelt: ein verschneites Hochtal mit gefrorenem See, 16 x 12 Kacheln (256 x 192 px bei 16 px Kacheln).
// Kachelzeichen (nur Deko; unter Wegen und Punkten steht immer `.`, Wege und Punkte zeichnet die Karten-Szene aus `nodes` und `paths`):
//   .  Schnee      ~  gefrorener See      T  Tanne      ^  Eisfelsen      *  Eiskristall
// Unten links liegt der Pass zurück zur Almwiese, die Level steigen nach oben zur Frostburg, darüber am Rand der Platzhalter.
// Der geheime Weg 2-2 → 2-4 läuft nördlich am Weg über 2-3 vorbei und trifft ihn nur an den Enden.
import type { WorldMap } from '../core/worldmap.ts';

/** Zellen einer geraden Strecke, Endpunkte eingeschlossen. */
function line(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
  for (let x = x0, y = y0; ; x += sx, y += sy) {
    out.push([x, y]);
    if (x === x1 && y === y1) return out;
  }
}
/** Streckenzug aus geraden Teilstücken, Knickpunkte nur einmal. */
function walk(...pts: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 1; i < pts.length; i++) out.push(...line(...pts[i - 1], ...pts[i]).slice(i === 1 ? 0 : 1));
  return out;
}

export const WORLD2: WorldMap = {
  world: 2,
  width: 16,
  height: 12,
  tiles: [
    '^^T^.*^^T^.^^.T^',
    '^T..*T.^..T.*..^',
    'T.*..T..^T..T.^T',
    '^..T..*.T.^....T',
    'T*.............^',
    '^..~.~~...T..*.^',
    'T.*~.~~~......^T',
    '^T...~~..*T....^',
    'T..*..........^T',
    '^.*T..*...T...*^',
    '*.............T^',
    '^^T..~~~~~~~.^^^',
  ],
  nodes: [
    { id: 'pass-2', kind: 'gate', cx: 2, cy: 10, levelId: null, name: 'ZUR ALMWIESE', gate: { world: 1, node: 'pass-1' } },
    { id: '2-1', kind: 'level', cx: 7, cy: 10, levelId: '2-1', name: 'VERSCHNEITE ALM' },
    { id: '2-2', kind: 'level', cx: 12, cy: 8, levelId: '2-2', name: 'EISFALL' },
    { id: '2-3', kind: 'level', cx: 4, cy: 7, levelId: '2-3', name: 'GLETSCHERSPALTE' },
    { id: '2-4', kind: 'level', cx: 8, cy: 4, levelId: '2-4', name: 'FROSTGRAT' },
    { id: '2-F', kind: 'fortress', cx: 13, cy: 4, levelId: '2-F', name: 'FROSTBURG' },
    { id: 'teaser-2', kind: 'teaser', cx: 13, cy: 0, levelId: null, name: 'FORTSETZUNG FOLGT' },
  ],
  paths: [
    { from: 'pass-2', to: '2-1', via: 'always', cells: walk([2, 10], [7, 10]) },
    { from: '2-1', to: '2-2', via: 'normal', cells: walk([7, 10], [12, 10], [12, 8]) },
    { from: '2-2', to: '2-3', via: 'normal', cells: walk([12, 8], [4, 8], [4, 7]) },
    { from: '2-3', to: '2-4', via: 'normal', cells: walk([4, 7], [4, 4], [8, 4]) },
    { from: '2-2', to: '2-4', via: 'secret', cells: walk([12, 8], [12, 6], [8, 6], [8, 4]) },
    { from: '2-4', to: '2-F', via: 'normal', cells: walk([8, 4], [13, 4]) },
    { from: '2-F', to: 'teaser-2', via: 'normal', cells: walk([13, 4], [13, 0]) },
  ],
  start: 'pass-2',
};

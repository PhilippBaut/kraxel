import { describe, it, expect } from 'vitest';
import { BASE } from './palette.ts';
import { buildSprites, KRAXEL_FRAMES, BOSS_FRAMES, FROST_FRAMES, helmName, crampName, platformSprite } from './sprites.ts';

const S = buildSprites();
const text = (name: string) => S[name].map((r) => r.join(''));

describe('sprites', () => {
  it('alle Sprites sind rechteckig und nutzen nur Zeichen aus BASE', () => {
    for (const [name, g] of Object.entries(S)) {
      expect(new Set(g.map((r) => r.length)).size, name).toBe(1);
      for (const ch of g.flat()) expect(ch === '.' || ch in BASE, `${name}: ${ch}`).toBe(true);
    }
  });

  it('Kraxel-Bilder sind 16×16 und haben eine Helm-Variante', () => {
    for (const f of KRAXEL_FRAMES) {
      expect([S[f].length, S[f][0].length]).toEqual([16, 16]);
      expect([S[helmName(f)].length, S[helmName(f)][0].length]).toEqual([16, 16]);
    }
    expect(KRAXEL_FRAMES).toContain('kraxelPound');
  });

  it('Umrandung wird nirgends am Rand abgeschnitten (kein Farbpixel am Rasterrand)', () => {
    const TILES = new Set(['groundTop', 'groundFill', 'iceTop', 'iceFill', 'burgTop', 'burgFill', 'arenaDoor', 'waterTop1', 'waterTop2', 'water', 'iceWaterTop1', 'iceWaterTop2', 'iceWater']); // Kacheln füllen die Zelle bis zum Rand
    const bad: string[] = [];
    for (const [name, g] of Object.entries(S)) {
      if (TILES.has(name)) continue;
      const h = g.length, w = g[0].length;
      g.forEach((row, y) => row.forEach((c, x) => {
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        if (edge && c !== '.' && c !== 'o' && !(c === 'm' && name.endsWith('HelmCramp'))) bad.push(`${name} ${x},${y}:${c}`);
      }));
    }
    expect(bad).toEqual([]);
  });

  it('HUD-Symbol iCrampon hat die Größe der anderen Symbole und nur Palettenzeichen', () => {
    expect([S.iCrampon.length, S.iCrampon[0].length]).toEqual([S.iSling.length, S.iSling[0].length]);
    for (const ch of S.iCrampon.flat()) expect(ch === '.' || ch in BASE).toBe(true);
    expect(S.iCrampon.flat().some((c) => c !== '.')).toBe(true);
  });

  it('jedes Kraxel-Bild außer dem Tod hat eine Steigeisen-Variante mit Zacken an den Stiefeln', () => {
    for (const f of KRAXEL_FRAMES) {
      const c = S[crampName(f)];
      expect(c, f).toBeDefined();
      expect([c.length, c[0].length]).toEqual([16, 16]);
      if (f === 'kraxelDead') continue;
      const base = S[helmName(f)];
      let diff = 0;
      c.forEach((row, y) => row.forEach((ch, x) => { if (ch !== base[y][x]) diff++; }));
      expect(diff, f).toBeGreaterThanOrEqual(3);
    }
    expect(crampName('kraxelJ')).toBe('kraxelJHelmCramp');
  });

  it('Steigeisen-Zacken sitzen in den unteren Zeilen, der Rest bleibt wie die Helm-Variante', () => {
    for (const f of KRAXEL_FRAMES) {
      const c = S[crampName(f)], base = S[helmName(f)];
      const bottom = Math.max(...base.map((r, y) => (r.some((ch) => ch !== '.') ? y : -1)));
      c.forEach((row, y) => row.forEach((ch, x) => { if (ch !== base[y][x]) expect(y, `${f} ${x},${y}`).toBeGreaterThanOrEqual(bottom - 4); }));
    }
  });

  it('Helm- und Steigeisen-Namen aus der Nachschlagetabelle sind die alten Namen', () => {
    for (const f of KRAXEL_FRAMES) {
      expect(helmName(f)).toBe(f + 'Helm');
      expect(crampName(f)).toBe(f + 'HelmCramp');
      expect(S[helmName(f)], f).toBeDefined();
      expect(S[crampName(f)], f).toBeDefined();
    }
    expect(helmName('crate')).toBe('crateHelm'); // Fallback für Bilder außerhalb der Tabelle
  });

  it('Gipfelkreuz ist 5 Kacheln hoch', () => {
    expect(S.cross.length).toBe(80);
  });

  it('KRAXEL_FRAMES enthält genau alle kraxel*-Bilder ohne Helm', () => {
    const all = Object.keys(S).filter((n) => n.startsWith('kraxel') && !n.endsWith('Helm') && !n.endsWith('HelmCramp'));
    expect([...KRAXEL_FRAMES].sort()).toEqual(all.sort());
    expect(helmName('kraxelJ')).toBe('kraxelJHelm');
  });

  it('kraxel steht genau wie im Entwurf', () => {
    expect(text('kraxel')).toEqual([
      '......oo........',
      '.....oPPo.......',
      '.....oPPoooo....',
      '.....oHhhHHo....',
      '....oHhHHHHHo...',
      '...oSSSSSSSSSo..',
      '...ossssssssso..',
      '.oooBBBBWWBWWo..',
      '.oKoBBBBWEBWEo..',
      '.oKoBBBBWEBWEo..',
      '.oKoBBBRBBEBRo..',
      '.okoBBBBBBBBBo..',
      '.okobBBBBBBBbo..',
      '.oooobbbbbbbo...',
      '...oFFFoooFFFo..',
      '...ooooo.ooooo..',
    ]);
    expect(text('kraxelB').slice(14)).toEqual(['....oFFFoFFFo...', '....ooooooooo...']);
    expect(text('kraxelJ').slice(14)).toEqual(['..oFFFo..oFFFo..', '..ooooo..ooooo..']);
  });

  it('Helm-Varianten tragen den Helm statt der Mütze', () => {
    for (const f of KRAXEL_FRAMES) {
      const helm = S[helmName(f)].flat();
      expect(helm.some((c) => c === 'P' || c === 'H' || c === 'h'), f).toBe(false);
      expect(helm.includes('Q'), f).toBe(true);
      expect(S[f].flat().includes('H'), f).toBe(true);
    }
  });

  it('cairnFlag ist das Steinmännchen mit Fahne', () => {
    expect([S.cairn.length, S.cairn[0].length]).toEqual([16, 16]);
    S.cairn.forEach((row, y) =>
      row.forEach((c, x) => {
        if (c !== '.' && c !== 'o') expect(S.cairnFlag[y][x], `${x},${y}`).toBe(c);
      }),
    );
    expect([S.debris.length, S.debris[0].length]).toEqual([8, 8]);
  });

  it('Kiesel, Blätterpolster und Schleuder-Symbol haben die richtige Größe', () => {
    const dim = (n: string) => [S[n].length, S[n][0].length];
    expect(dim('pebble')).toEqual([4, 4]); // wie PEBBLE_SIZE im Kern
    expect(dim('leafPad')).toEqual([16, 16]);
    expect(dim('iSling')).toEqual([7, 7]);
    expect(dim('sling')).toEqual([16, 16]);
    expect(dim('enzian')).toEqual([16, 16]);
  });

  it('Items sehen verschieden aus: Helm, Schleuder und Enzian', () => {
    const t = (n: string) => text(n).join('\n');
    expect(new Set([t('helm'), t('sling'), t('enzian')]).size).toBe(3);
  });

  it('Blätterpolster füllt die Zelle bis auf die Ecken und hat keine Bodenfarben', () => {
    const rows = text('leafPad');
    for (let i = 1; i < 15; i++) {
      expect(rows[0][i], `oben ${i}`).toBe('o');
      expect(rows[15][i], `unten ${i}`).toBe('o');
      expect(rows[i][0], `links ${i}`).toBe('o');
      expect(rows[i][15], `rechts ${i}`).toBe('o');
    }
    expect(rows.join('')).not.toMatch(/[Dd]/); // Erde gehört dem Boden
  });
});

describe('Plattformen und Wasser', () => {
  const dim = (n: string) => [S[n].length, S[n][0].length];
  it('Stämme und Steinplatten sind 16 hoch und 2, 3 oder 4 Kacheln breit', () => {
    expect([dim('log'), dim('log3'), dim('log4')]).toEqual([[16, 32], [16, 48], [16, 64]]);
    expect([dim('stoneSlab'), dim('stoneSlab3'), dim('stoneSlab4')]).toEqual([[16, 32], [16, 48], [16, 64]]);
    for (const [art, w] of [['stamm', 2], ['stamm', 3], ['stamm', 4], ['stein', 2], ['stein', 3], ['stein', 4]] as const) {
      expect(S[platformSprite(art, w)][0].length).toBe(w * 16);
    }
  });
  it('die Oberkante trägt: oben eine durchgehende Umrandung', () => {
    for (const n of ['log', 'log4', 'stoneSlab', 'stoneSlab4']) {
      const top = text(n)[0];
      expect(top.slice(3, -3), n).toBe('o'.repeat(top.length - 6));
    }
  });
  it('Wasserkacheln sind 16×16, die Oberfläche hat zwei verschiedene Bilder und liegt an der Oberkante', () => {
    for (const n of ['waterTop1', 'waterTop2', 'water']) expect(dim(n)).toEqual([16, 16]);
    expect(text('waterTop1').join()).not.toBe(text('waterTop2').join());
    expect(text('waterTop1')[0]).toContain('Z'); // Schaumkamm in der obersten Reihe
    expect(text('water').join('')).not.toContain('.'); // Tiefe ist undurchsichtig
  });
});

describe('Murmelkönig und Arena', () => {
  const dim = (n: string) => [S[n].length, S[n][0].length];
  it('alle Bossbilder sind 32×32, verschieden und tragen die Kronenfarbe oder liegen am Boden', () => {
    expect([...BOSS_FRAMES].sort()).toEqual(['bossDig1', 'bossDig2', 'bossDown', 'bossPop', 'bossStand', 'bossStun', 'bossThrow']);
    for (const f of BOSS_FRAMES) expect(dim(f), f).toEqual([32, 32]);
    expect(new Set(BOSS_FRAMES.map((f) => text(f).join('\n'))).size).toBe(BOSS_FRAMES.length);
    expect(text('bossStand').join('')).toMatch(/Y/); // Krone
  });
  it('die Bossbilder stehen mit der Unterkante am Boden (unterste Farbzeile ist Reihe 30)', () => {
    for (const f of BOSS_FRAMES) {
      const rows = text(f);
      const last = rows.map((r) => /[^.o]/.test(r)).lastIndexOf(true);
      expect(last, f).toBe(30);
    }
  });
  it('Frostbock-Bilder: 32×32, nur Palettenzeichen, verschieden, Unterkante in Reihe 30, Eishorn-Farbe', () => {
    expect([...FROST_FRAMES].sort()).toEqual(['frostCharge1', 'frostCharge2', 'frostDazed', 'frostDown', 'frostPaw1', 'frostPaw2', 'frostTurn']);
    for (const f of FROST_FRAMES) {
      expect(dim(f), f).toEqual([32, 32]);
      const rows = text(f);
      expect(rows.map((r) => /[^.o]/.test(r)).lastIndexOf(true), f).toBe(30);
      for (const ch of rows.join('')) expect(ch === '.' || ch in BASE, `${f}: ${ch}`).toBe(true);
    }
    expect(new Set(FROST_FRAMES.map((f) => text(f).join('\n'))).size).toBe(FROST_FRAMES.length);
    for (const f of FROST_FRAMES) expect(text(f).join(''), f).toMatch(/X/); // Eiszapfen-Hörner
    for (const f of FROST_FRAMES) expect(text(f).join('\n'), f).not.toBe(text('bossStand').join('\n'));
  });
  it('Hügel, Stein, Sterne und Tür haben ihre Größen', () => {
    expect(dim('bossMound')).toEqual([10, 24]);
    expect(dim('bossStone')).toEqual([8, 8]);
    expect(dim('bossStars')).toEqual([8, 24]);
    expect(dim('arenaDoor')).toEqual([16, 16]);
    expect(dim('burgTop')).toEqual([16, 16]);
    expect(dim('burgFill')).toEqual([16, 16]);
  });
  it('die Tür ist undurchsichtig (eine feste Zelle)', () => {
    expect(text('arenaDoor').join('')).not.toContain('.');
  });
});

describe('Eiswelt-Gefahren', () => {
  it('Eiszapfen ist 16×16, schmal, dunkel umrandet und nur aus Palettenzeichen', () => {
    expect([S.icicle.length, S.icicle[0].length]).toEqual([16, 16]);
    for (const ch of S.icicle.flat()) expect(ch === '.' || ch in BASE).toBe(true);
    const widths = S.icicle.map((r) => r.filter((c) => c !== '.').length);
    expect(Math.max(...widths)).toBeLessThanOrEqual(10);
    expect(widths[15]).toBeLessThanOrEqual(2); // Spitze unten
    expect(S.icicle.flat().filter((c) => c === 'o').length).toBeGreaterThan(20); // Umriss
  });
  it('Eiswasser hat Oberflächenbilder und Tiefe wie das Bachwasser, mit anderen Farben', () => {
    for (const [ice, water] of [['iceWaterTop1', 'waterTop1'], ['iceWaterTop2', 'waterTop2'], ['iceWater', 'water']] as const) {
      expect([S[ice].length, S[ice][0].length]).toEqual([16, 16]);
      expect(text(ice)).not.toEqual(text(water));
    }
  });
  it('Eissplitter gibt es und sehen anders aus als Felssplitter', () => {
    expect(text('iceDebris')).not.toEqual(text('debris'));
  });
});

describe('Dünnes Eis', () => {
  const stages = ['thinIce0', 'thinIce1', 'thinIce2', 'thinIce3'];
  /** Risse sind dunkle Pixel im Inneren der Platte (Zeilen 1 bis 5, Spalten 1 bis 14), nicht der Umriss. */
  const cracks = (name: string) => S[name].slice(1, 6).flatMap((r) => r.slice(1, 15)).filter((c) => c === 'o').length;
  it('vier Stufen, 16×16, nur Palettenzeichen; die Platte ist dünn und lässt die Zelle darunter frei', () => {
    for (const n of stages) {
      expect([S[n].length, S[n][0].length], n).toEqual([16, 16]);
      for (const ch of S[n].flat()) expect(ch === '.' || ch in BASE, `${n}: ${ch}`).toBe(true);
      expect(S[n][0].every((c) => c === 'o'), n).toBe(true); // dunkle Oberkante
      expect(S[n][15].every((c) => c === '.'), n).toBe(true); // unten offen
      expect(S[n].filter((r) => r.some((c) => c !== '.')).length, n).toBeLessThanOrEqual(8);
    }
  });
  it('mit jeder Stufe kommen mehr Risse dazu; heil hat keine', () => {
    expect(cracks('thinIce0')).toBe(0);
    for (let i = 1; i < 4; i++) expect(cracks(stages[i]!)).toBeGreaterThan(cracks(stages[i - 1]!));
  });
  it('sieht anders aus als dickes Eis', () => {
    expect(text('thinIce0')).not.toEqual(text('iceTop'));
  });
});

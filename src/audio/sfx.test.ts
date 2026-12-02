import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../core/types.ts';
import { EVENT_SOUND, SOUND_DEFS, Sfx, soundsForEvents } from './sfx.ts';

function fakeContext(counter: { started: number; resumed?: number; state?: string }): AudioContext {
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const fake: Record<string, unknown> = {
    currentTime: 0, state: counter.state ?? 'running',
    resume: () => { counter.resumed = (counter.resumed ?? 0) + 1; fake.state = 'running'; return Promise.resolve(); }, destination: {},
    createOscillator: () => ({ type: '', frequency: param, connect: () => ({ connect() {} }), start: () => { counter.started++; }, stop() {} }),
    createGain: () => ({ gain: param, connect() {} }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
    createBufferSource: () => ({ connect() {}, start: () => { counter.started++; }, stop() {} }),
    sampleRate: 44100,
  };
  return fake as unknown as AudioContext;
}

describe('Sfx', () => {
  it('jedes zugeordnete Event hat einen Klang', () => {
    for (const n of Object.values(EVENT_SOUND)) expect(SOUND_DEFS[n!]).toBeDefined();
  });

  it('play vor unlock wirft nicht und erzeugt keinen Kontext', () => {
    let created = 0;
    const sfx = new Sfx(() => { created++; return null; });
    expect(() => sfx.play('jump')).not.toThrow();
    expect(created).toBe(0);
  });

  it('unlock ohne Audio-Unterstützung wirft nicht', () => {
    const sfx = new Sfx(() => null);
    expect(() => { sfx.unlock(); sfx.play('crystal'); }).not.toThrow();
  });

  it('stumm: keine Oszillatoren', () => {
    const c = { started: 0 };
    const sfx = new Sfx(() => fakeContext(c));
    sfx.unlock();
    sfx.setMuted(true);
    sfx.play('jump');
    expect(c.started).toBe(0);
    sfx.setMuted(false);
    sfx.play('jump');
    expect(c.started).toBeGreaterThan(0);
  });

  it('suspendiert: play startet nichts, nach unlock wieder', () => {
    const c: { started: number; resumed?: number } = { started: 0 };
    let ctx: AudioContext | null = null;
    const sfx = new Sfx(() => (ctx = fakeContext(c)));
    sfx.unlock();
    (ctx as unknown as { state: string }).state = 'suspended';
    sfx.play('jump');
    expect(c.started).toBe(0);
    sfx.unlock();
    expect(c.resumed).toBe(1);
    sfx.play('jump');
    expect(c.started).toBeGreaterThan(0);
  });

  it('mehrfaches unlock erzeugt genau einen Kontext', () => {
    const c = { started: 0 };
    let created = 0;
    const sfx = new Sfx(() => { created++; return fakeContext(c); });
    for (let i = 0; i < 10; i++) sfx.unlock();
    expect(created).toBe(1);
  });

  it('Rauschklang startet einen Puffer', () => {
    const c = { started: 0 };
    const sfx = new Sfx(() => fakeContext(c));
    sfx.unlock();
    sfx.play('rockBreak');
    expect(c.started).toBeGreaterThan(0);
  });

  it('Kristall ist kein Quartsprung aufwärts', () => {
    const n = SOUND_DEFS.crystal.notes;
    expect(n.length).toBeGreaterThanOrEqual(2);
    expect(n[1]!.f / n[0]!.f).not.toBeCloseTo(4 / 3, 1);
  });

  it('Tor-Fanfare ist kürzer als 1,5 s', () => {
    expect(SOUND_DEFS.goal.notes.reduce((s, x) => s + x.d, 0)).toBeLessThan(1.5);
  });
});

describe('soundsForEvents', () => {
  const ev = (...e: GameEvent[]) => soundsForEvents(e);
  it('doppelter Stomp-Klang wird nur einmal gespielt', () => {
    expect(ev({ type: 'stomp', x: 0, y: 0 }, { type: 'enemyDefeated', x: 0, y: 0 }, { type: 'enemyDefeated', x: 1, y: 0 })).toEqual(['stomp']);
  });
  it('mit goal entfällt extraLife', () => {
    expect(ev({ type: 'extraLife' }, { type: 'goal', bonusCrystals: 0, extraLife: true, exit: 'normal' })).toEqual(['goal']);
  });
  it('ohne goal bleibt extraLife; unbekannte Events schweigen', () => {
    expect(ev({ type: 'extraLife' }, { type: 'land' })).toEqual(['extraLife']);
  });
  it('Schleuder, Federn und Enzian haben je einen eigenen Klang', () => {
    expect(ev({ type: 'shoot' })).toEqual(['shoot']);
    expect(ev({ type: 'bounce', cx: 3, cy: 4 })).toEqual(['bounce']);
    expect(ev({ type: 'enzianStart' })).toEqual(['sparkle']);
    expect(new Set(['shoot', 'bounce', 'sparkle']).size).toBe(3);
    for (const n of ['shoot', 'bounce', 'sparkle'] as const) expect(SOUND_DEFS[n].notes.length).toBeGreaterThan(0);
  });
  it('Enzian aufnehmen: powerUp und enzianStart zusammen spielen nur den Funkelklang', () => {
    expect(ev({ type: 'powerUp', item: 'enzian' }, { type: 'enzianStart' })).toEqual(['sparkle']);
    expect(ev({ type: 'powerUp', item: 'helm' })).toEqual(['powerUp']);
  });
  it('Kiesel-Treffer spielt den Stomp-Klang einmal', () => {
    expect(ev({ type: 'enemyDefeated', x: 0, y: 0 }, { type: 'pebblePop', x: 0, y: 0 })).toEqual(['stomp']);
  });
  it('Schleuder-Klang und Enzian-Klang sind kurz', () => {
    const dur = (n: 'shoot' | 'sparkle' | 'bounce') => SOUND_DEFS[n].notes.reduce((s, x) => s + x.d, 0);
    expect(dur('shoot')).toBeLessThan(0.3);
    expect(dur('bounce')).toBeLessThan(0.4);
    expect(dur('sparkle')).toBeLessThan(0.6);
  });
});

describe('Boss-Klänge', () => {
  it('die Boss-Events haben je einen eigenen Klang', () => {
    const map = { arenaClose: 'doorSlam', bossDig: 'bossDig', bossPop: 'bossPop', bossHit: 'bossHit', bossDefeated: 'bossDefeated', bossThrow: 'bossThrow' } as const;
    for (const [ev, snd] of Object.entries(map)) expect(EVENT_SOUND[ev as GameEvent['type']], ev).toBe(snd);
    expect(new Set(Object.values(map)).size).toBe(6);
    for (const n of Object.values(map)) expect(SOUND_DEFS[n]).toBeDefined();
  });
  it('soundsForEvents bildet die Boss-Events ab', () => {
    expect(soundsForEvents([{ type: 'bossDig' }, { type: 'bossThrow' }])).toEqual(['bossDig', 'bossThrow']);
    expect(soundsForEvents([{ type: 'arenaClose' }])).toEqual(['doorSlam']);
  });
  it('beim Sieg klingt nur das Sieg-Motiv, nicht zusätzlich der Treffer', () => {
    expect(soundsForEvents([{ type: 'bossHit', hits: 3 }, { type: 'bossDefeated' }])).toEqual(['bossDefeated']);
    expect(soundsForEvents([{ type: 'bossHit', hits: 1 }])).toEqual(['bossHit']);
  });
});

describe('Frostbock-Klänge', () => {
  it('Ansturm und Aufprall haben je einen eigenen Klang, eingetragen in EVENT_SOUND', () => {
    expect(EVENT_SOUND.bossCharge).toBe('bossCharge');
    expect(EVENT_SOUND.bossBump).toBe('bossBump');
    expect(SOUND_DEFS.bossCharge).not.toEqual(SOUND_DEFS.bossBump);
    for (const n of ['bossCharge', 'bossBump'] as const) expect(SOUND_DEFS[n].notes.length).toBeGreaterThan(0);
    expect(soundsForEvents([{ type: 'bossCharge', dir: 1 }, { type: 'bossBump', dir: -1 }])).toEqual(['bossCharge', 'bossBump']);
  });
});

describe('soundsForEvents nach Welt', () => {
  const warn: GameEvent = { type: 'rockWarn', cx: 1, cy: 1 };
  const brk: GameEvent = { type: 'rockBreak', cx: 1, cy: 1 };
  it('Welt 2 klirrt und splittert statt zu grollen', () => {
    expect(soundsForEvents([warn], 2)).toEqual(['icicleWarn']);
    expect(soundsForEvents([brk], 2)).toEqual(['icicleBreak']);
  });
  it('Welt 1 und ohne Angabe bleiben beim bisherigen Klang', () => {
    expect(soundsForEvents([warn], 1)).toEqual(['rumble']);
    expect(soundsForEvents([warn])).toEqual(['rumble']);
    expect(soundsForEvents([brk], 1)).toEqual(['rockBreak']);
    expect(soundsForEvents([brk])).toEqual(['rockBreak']);
  });
  it('die Eis-Klänge sind definiert und unterscheiden sich von den Fels-Klängen', () => {
    for (const n of ['icicleWarn', 'icicleBreak'] as const) expect(SOUND_DEFS[n]).toBeDefined();
    expect(JSON.stringify(SOUND_DEFS.icicleWarn)).not.toBe(JSON.stringify(SOUND_DEFS.rumble));
    expect(JSON.stringify(SOUND_DEFS.icicleBreak)).not.toBe(JSON.stringify(SOUND_DEFS.rockBreak));
  });
});

describe('Dünnes Eis: Klänge', () => {
  const crack: GameEvent = { type: 'iceCrack', cx: 1, cy: 1, stage: 1 };
  const brk: GameEvent = { type: 'iceBreak', cx: 1, cy: 1 };
  it('Knacken und Bersten klingen in jeder Welt gleich und sind definiert', () => {
    for (const world of [1, 2]) {
      expect(soundsForEvents([crack], world)).toEqual(['iceCrack']);
      expect(soundsForEvents([brk], world)).toEqual(['iceBreak']);
    }
    expect(soundsForEvents([crack])).toEqual(['iceCrack']);
    for (const n of ['iceCrack', 'iceBreak'] as const) expect(SOUND_DEFS[n]).toBeDefined();
  });
  it('das Knacken ist leiser und kürzer als das Bersten, beide sind eigene Klänge', () => {
    const len = (n: 'iceCrack' | 'iceBreak') => SOUND_DEFS[n].notes.reduce((a, x) => a + x.d, 0);
    expect(SOUND_DEFS.iceCrack.vol).toBeLessThan(SOUND_DEFS.iceBreak.vol);
    expect(len('iceCrack')).toBeLessThan(len('iceBreak'));
    expect(JSON.stringify(SOUND_DEFS.iceBreak)).not.toBe(JSON.stringify(SOUND_DEFS.icicleBreak));
  });
});

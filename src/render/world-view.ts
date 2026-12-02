// Sprites zum Spielzustand: Kraxel, Felsblöcke, Kisten, Pickups und kleine Effekte.
// Liest den GameState nur, verändert ihn nie.
import Phaser from 'phaser';
import { TILE } from '../config.ts';
import { BOSS_LIE, summitSpawn } from '../core/boss.ts';
import type { EnemyState } from '../core/enemies.ts';
import type { GameState } from '../core/game.ts';
import { isWaterSurface } from '../core/grid.ts';
import type { TileGrid } from '../core/grid.ts';
import type { PickupState } from '../core/pickups.ts';
import type { PlatformState } from '../core/platforms.ts';
import { ROCK_WARN_TIME } from '../core/rockfall.ts';
import { platformSprite } from '../gfx/sprites.ts';
import { THIN_ICE_TEXTURES } from '../gfx/tiles.ts';
import { worldLook, type WorldLook } from '../gfx/world-keys.ts';
import { Cell } from '../core/types.ts';
import type { GameEvent } from '../core/types.ts';
import { playerFlipX, playerFrame } from './player-frame.ts';
import { frostbockFrame } from './boss-frame.ts';
import { syncLength } from './list-sync.ts';

export { playerFrame } from './player-frame.ts';

type Image = Phaser.GameObjects.Image;

const DEPTH = { marker: 1, water: 1.5, pickup: 2, enemy: 4, block: 3, platform: 3, door: 3.5, player: 5, stars: 5.5, fx: 6 } as const;
/** Wasseroberfläche: so oft pro Sekunde wechselt das Wellenbild. */
const WATER_FPS = 2.5;
const BUMP_TIME = 0.15, BUMP_PX = 4;
/** Kristall aus der Kiste: steigt 24 px auf und verschwindet dann mit Funkeln. */
const POP_TIME = 0.4, POP_PX = 24, POP_SPIN = 22;
const SPARKLE_TIME = 0.3;
const SPIN_RATE = 4; // rad/s, wie `drawCrystal` im Entwurf
const DEBRIS_GRAVITY = 700, DEBRIS_TIME = 1;
const DEBRIS_START: readonly (readonly [number, number, number, number])[] = [
  [4, 4, -60, -210], [12, 4, 60, -210], [4, 12, -40, -130], [12, 12, 40, -130],
];
/** Steinschlag-Warnung: alle DUST_EVERY s rieselt ein Staubkorn (DUST_LIFE s lang), der Brocken zittert, die Kamera rumpelt leicht. */
const DUST_EVERY = 0.025, DUST_LIFE = 0.5, DUST_GRAVITY = 160;
const DUST_COLORS = [0xe0d0b0, 0x8a7a62] as const;
/** Dünnes Eis rieselt und splittert in Eisfarben. */
const ICE_DUST_COLORS = [0xffffff, 0x8fd3f5] as const;
const RUMBLE_PX = 1;
/** Dünnes Eis: leicht durchscheinend; ein Riss lässt 3 Eiskörner rieseln, der Bruch 12 und vier Splitter. */
const THIN_ICE_ALPHA = 0.85, CRACK_GRAINS = 3, BREAK_GRAINS = 12;
/** Käfer: alle 0,15 s wird gespiegelt, das gibt zwei Laufbilder. */
const BEETLE_STEP_TIME = 0.15;
const PENGUIN_STEP_TIME = 0.2;
const SHAKE_MS = 120, SHAKE_PX = 2;
/** Murmelkönig: Eingraben wechselt nach DIG_SWITCH das Bild. Der weiße Blitz nach einem Treffer kommt aus dem Kern (`flash`), danach blinkt er bis zum Ende der Schonzeit. */
const DIG_SWITCH = 0.2;
/** Besiegt: so lange liegt er da (s), ab BOSS_BLINK blinkt er, dann ist er weg. */
const BOSS_BLINK = 0.8;
/** Die Arenatür fällt in DOOR_DROP s von oben herab. */
const DOOR_DROP = 0.25;
/** Erdstaub am Hügel: alle MOUND_DUST s (beim Beben alle TREMBLE_DUST s) ein Korn. */
const MOUND_DUST = 0.06, TREMBLE_DUST = 0.03;
/** Frostbock im Ansturm: alle CHARGE_DUST s ein Eiskorn hinter den Hufen. */
const CHARGE_DUST = 0.04;
/** Steine drehen sich (Spiegelungen) so oft pro Sekunde; Sternchen wechseln und wippen. */
const STONE_SPIN = 16, STAR_FLIP = 6, STAR_BOB = 8;
/** Enzian: Kraxel flackert golden (Takt in s), glitzert alle SPARK_EVERY s und blinkt in den letzten WARN s heller/normal. */
const ENZIAN_FLICKER = 0.07, ENZIAN_WARN = 2, SPARK_EVERY = 0.06;
const GOLD_A = 0xffe58a, GOLD_B = 0xfffbd8, GOLD_SPARK = 0xffe680;
/** Kiesel zerplatzt zu einem kleinen Kreuz (Armlänge 2). */
const POP_SPARK = 2;
/** Ausschnitt des Kristalls im 16×16-Sprite (wie `drawCrystal`: 8×9 ab 4,3). */
const CRYSTAL_FRAME = 'spin', CRYSTAL_X = 4, CRYSTAL_Y = 3, CRYSTAL_W = 8, CRYSTAL_H = 9;

interface Block { img: Image; bumpAt: number }
interface Pop { img: Image; x: number; y: number; start: number }
/** `max`: größte Armlänge des Kreuzes in px, `color`: Farbe (weiß beim Kristall, golden beim Enzian). */
interface Sparkle { x: number; y: number; start: number; max?: number; color?: number }
interface Dust { x: number; y: number; vx: number; vy: number; start: number; color: number }
interface Debris { img: Image; x: number; y: number; vx: number; vy: number; start: number }

function blockTexture(cell: Cell): string | null {
  if (cell === Cell.Rock) return 'stone';
  if (cell === Cell.Crate) return 'crate';
  if (cell === Cell.CrateUsed) return 'crateUsed';
  if (cell === Cell.LeafPad) return 'leafPad';
  return null;
}

const ITEM_TEXTURE = { sling: 'sling', crampons: 'crampon', enzian: 'enzian', helm: 'helm' } as const;

/** Edelweiß, Helm, Schleuder, Steigeisen oder Enzian. */
function pickupTexture(p: PickupState): string {
  return p.kind === 'edelweiss' ? 'edel' : ITEM_TEXTURE[p.item ?? 'helm'];
}

/** Breite des drehenden Kristalls: gerade, mindestens 2 px (wie `drawCrystal`). */
function crystalWidth(phase: number): number {
  return Math.max(2, Math.round((CRYSTAL_W * Math.abs(Math.cos(phase))) / 2) * 2);
}

export class WorldView {
  private readonly scene: Phaser.Scene;
  private readonly player: Image;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly blocks = new Map<number, Block>();
  private pickups: Image[] = [];
  /** Plattform-Bilder in der Reihenfolge von `GameState.platforms`; Lage und Bild kommen jeden Frame aus dem Zustand. */
  private platforms: Image[] = [];
  /** Oberflächen-Kacheln des Bachs (wechseln im Takt das Wellenbild) und das zuletzt gesetzte Bild. */
  private waterTops: Image[] = [];
  private waterImages: Image[] = [];
  private waterFrame = 0;
  /** Aussehen der Welt des Levels: Texturen für Wasser, Brocken und Splitter, Staubfarben, Versatz der Brocken. */
  private look: WorldLook = worldLook(1);
  private pebbles: Image[] = [];
  /** Zähler für die Glitzerpunkte um Kraxel (Enzian) und Zeit des letzten. */
  private sparkCount = 0;
  private sparkAt = -Infinity;
  private enemies: Image[] = [];
  /** Deckenbrocken in der Reihenfolge von `GameState.rocks`, Zeit des letzten Staubkorns je Brocken, Staubkörner und ihr Zähler. */
  private rocks: Image[] = [];
  private rockDustAt: number[] = [];
  /** Bilder der Zellen mit dünnem Eis (Schlüssel wie `TileGrid.index`); der Riss kommt aus `GameState.thinIce`. */
  private thinIce = new Map<number, Image>();
  private dust: Dust[] = [];
  private dustCount = 0;
  /** Steinmännchen nach Index; Kreuz am Ziel. */
  private cairns: Image[] = [];
  private crosses: Image[] = [];
  private pops: Pop[] = [];
  private sparkles: Sparkle[] = [];
  private debris: Debris[] = [];
  /** Murmelkönig mit Hügel, Sternen, Wurfsteinen, Arenatür (ein Bild je Zeile) und Gipfelkreuz nach dem Sieg. */
  private bossImg: Image | null = null;
  private moundImg: Image | null = null;
  private starsImg: Image | null = null;
  private summitImg: Image | null = null;
  private summitShown = false;
  private stoneImgs: Image[] = [];
  private doorImgs: Image[] = [];
  private doorAt = -Infinity;
  private moundDustAt = -Infinity;
  private chargeDustAt = -Infinity;
  private grid: TileGrid;
  private lastTime = -1;

  constructor(scene: Phaser.Scene, s: GameState) {
    this.scene = scene;
    const tex = scene.textures.get('crystal');
    if (!tex.has(CRYSTAL_FRAME)) tex.add(CRYSTAL_FRAME, 0, CRYSTAL_X, CRYSTAL_Y, CRYSTAL_W, CRYSTAL_H);
    this.player = scene.add.image(0, 0, 'kraxel').setOrigin(0.5, 1).setDepth(DEPTH.player);
    this.fx = scene.add.graphics().setDepth(DEPTH.fx);
    this.grid = s.grid;
    this.rebuild(s);
  }

  /** Baut alle Sprites neu auf, z. B. nach einem Neustart mit neuem GameState. */
  rebuild(s: GameState): void {
    this.grid = s.grid;
    this.look = worldLook(s.level.world);
    for (const b of this.blocks.values()) b.img.destroy();
    this.blocks.clear();
    for (const img of this.thinIce.values()) img.destroy();
    this.thinIce.clear();
    for (const img of this.pickups) img.destroy();
    this.pickups = [];
    for (const img of this.platforms) img.destroy();
    for (const img of this.waterImages) img.destroy();
    this.platforms = s.platforms.map((p) => this.scene.add.image(p.x, p.y, platformSprite(p.spec.art, p.spec.width)).setOrigin(0).setDepth(DEPTH.platform));
    this.waterImages = [];
    this.waterTops = [];
    this.waterFrame = 0;
    for (const img of this.enemies) img.destroy();
    this.enemies = [];
    for (const img of this.pebbles) img.destroy();
    this.pebbles = [];
    for (const img of this.rocks) img.destroy();
    this.rocks = s.rocks.map((r) => this.scene.add.image(r.body.x + this.look.rockDx, r.body.y, this.look.hazard.rock).setOrigin(0).setDepth(DEPTH.enemy));
    this.rockDustAt = s.rocks.map(() => -Infinity);
    this.dust = [];
    for (const p of this.pops) p.img.destroy();
    for (const d of this.debris) d.img.destroy();
    this.pops = [];
    this.debris = [];
    this.sparkles = [];
    for (const img of this.cairns) img.destroy();
    for (const img of this.crosses) img.destroy();
    this.crosses = [];
    this.cairns = [];
    this.rebuildBoss(s);
    for (const sp of s.level.spawns) {
      if (sp.kind === 'checkpoint') {
        this.cairns[sp.index] = this.scene.add.image(sp.cx * TILE, sp.cy * TILE, 'cairn').setOrigin(0).setDepth(DEPTH.marker);
      } else if (sp.kind === 'goal' || sp.kind === 'secretGoal') {
        const key = sp.kind === 'secretGoal' ? 'crossGold' : 'cross';
        this.crosses.push(this.scene.add.image(sp.cx * TILE, (sp.cy + 1) * TILE, key).setOrigin(0, 1).setDepth(DEPTH.marker));
      }
    }
    const g = s.grid;
    for (let cy = 0; cy < g.height; cy++) {
      for (let cx = 0; cx < g.width; cx++) {
        if (blockTexture(g.get(cx, cy))) this.addBlock(cx, cy);
        else if (g.get(cx, cy) === Cell.Water) this.addWater(cx, cy);
        else if (g.get(cx, cy) === Cell.ThinIce) this.addThinIce(cx, cy);
      }
    }
  }

  /** Bilder für Murmelkönig, Hügel, Sterne, Tür und Kreuz neu anlegen (nur in Leveln mit Arena). */
  private rebuildBoss(s: GameState): void {
    for (const img of [this.bossImg, this.moundImg, this.starsImg, this.summitImg, ...this.stoneImgs, ...this.doorImgs]) img?.destroy();
    this.bossImg = this.moundImg = this.starsImg = this.summitImg = null;
    this.stoneImgs = [];
    this.doorImgs = [];
    this.summitShown = false;
    this.doorAt = -Infinity;
    if (!s.arena) return;
    const floorRow = s.boss ? s.boss.floorY / TILE : s.grid.height - 1;
    for (let cy = 0; cy < floorRow; cy++) {
      this.doorImgs.push(this.scene.add.image((s.arena.x0 - 1) * TILE, cy * TILE, 'arenaDoor').setOrigin(0).setDepth(DEPTH.door).setVisible(false));
    }
    if (!s.boss) return;
    this.bossImg = this.scene.add.image(0, 0, s.boss.kind === 'frostbock' ? 'frostPaw1' : 'bossStand').setOrigin(0.5, 1).setDepth(DEPTH.enemy);
    this.moundImg = this.scene.add.image(0, 0, 'bossMound').setOrigin(0.5, 1).setDepth(DEPTH.enemy).setVisible(false);
    this.starsImg = this.scene.add.image(0, 0, 'bossStars').setOrigin(0.5, 1).setDepth(DEPTH.stars).setVisible(false);
    this.summitImg = this.scene.add.image(0, 0, 'cross').setOrigin(0, 1).setDepth(DEPTH.marker).setVisible(false);
  }

  /** Eine Handvoll Erdstaub aus einer Quelle (Eingraben, Herausspringen, Aufprall). */
  private burstDust(x: number, y: number, n: number, time: number, colors: readonly number[] = DUST_COLORS): void {
    for (let i = 0; i < n; i++) {
      const k = this.dustCount++;
      this.dust.push({
        x: Math.round(x) + ((k * 5) % 21) - 10, y: Math.round(y) - ((k * 3) % 4), vx: (((k * 7) % 9) - 4) * 14, vy: -30 - ((k * 5) % 6) * 12,
        start: time, color: colors[k % 2]!,
      });
    }
  }

  handle(events: GameEvent[]): void {
    const now = this.scene.time.now / 1000;
    for (const e of events) {
      switch (e.type) {
        case 'bump': this.bump(e.cx, e.cy, now); break;
        case 'crateOpen':
          // Versteckte Kisten haben noch kein Sprite.
          if (!this.blocks.has(this.grid.index(e.cx, e.cy))) this.addBlock(e.cx, e.cy);
          this.bump(e.cx, e.cy, now);
          break;
        case 'crystal':
          if (e.fromCrate) this.pop(e.x, e.y, now);
          else this.sparkles.push({ x: Math.round(e.x), y: Math.round(e.y), start: now });
          break;
        case 'rockBreak': this.breakRock(e.cx, e.cy, now, this.look.hazard.debris); break;
        case 'iceCrack': this.crackThinIce(e.cx, e.cy, e.stage); this.burstDust(e.cx * TILE + TILE / 2, e.cy * TILE + 4, CRACK_GRAINS, now, ICE_DUST_COLORS); break;
        case 'iceBreak':
          this.removeThinIce(e.cx, e.cy);
          this.breakRock(e.cx, e.cy, now, 'iceDebris');
          this.burstDust(e.cx * TILE + TILE / 2, e.cy * TILE + 4, BREAK_GRAINS, now, ICE_DUST_COLORS);
          break;
        case 'bounce': this.bump(e.cx, e.cy, now); break;
        case 'rockWarn': {
          const cam = this.scene.cameras.main;
          cam.shake(ROCK_WARN_TIME * 1000, new Phaser.Math.Vector2(RUMBLE_PX / cam.width, 0));
          break;
        }
        case 'arenaClose': {
          this.doorAt = now;
          const cam = this.scene.cameras.main;
          cam.shake(SHAKE_MS * 2, new Phaser.Math.Vector2(0, SHAKE_PX / cam.height));
          break;
        }
        case 'bossDig': this.burstDust(this.bossImg?.x ?? 0, this.bossImg?.y ?? 0, 10, now); break;
        case 'bossPop': {
          const cam = this.scene.cameras.main;
          cam.shake(SHAKE_MS, new Phaser.Math.Vector2(0, SHAKE_PX / cam.height));
          this.burstDust(this.moundImg?.x ?? 0, this.moundImg?.y ?? 0, 12, now);
          break;
        }
        case 'bossCharge': this.burstDust(this.bossImg?.x ?? 0, this.bossImg?.y ?? 0, 6, now, this.look.dust); break;
        case 'bossBump': {
          // Aufprall an der Wand: kurzes seitliches Wackeln und Eisstaub an der Stirn
          const cam = this.scene.cameras.main, b = this.bossImg;
          cam.shake(SHAKE_MS * 1.5, new Phaser.Math.Vector2(SHAKE_PX / cam.width, 0));
          if (b) this.burstDust(b.x + e.dir * 14, b.y - 6, 12, now, this.look.dust);
          break;
        }
        case 'bossHit': case 'bossDefeated': {
          const b = this.bossImg;
          if (!b) break;
          for (const [dx, dy] of [[-10, -22], [10, -22], [0, -30], [-14, -10], [14, -10]] as const) {
            this.sparkles.push({ x: Math.round(b.x) + dx, y: Math.round(b.y) + dy, start: now, max: e.type === 'bossDefeated' ? 5 : 3 });
          }
          break;
        }
        case 'pebblePop': this.sparkles.push({ x: Math.round(e.x), y: Math.round(e.y), start: now, max: POP_SPARK }); break;
        case 'poundLand': {
          const cam = this.scene.cameras.main;
          cam.shake(SHAKE_MS, new Phaser.Math.Vector2(0, SHAKE_PX / cam.height));
          break;
        }
        default: break;
      }
    }
  }

  /** `time` in Sekunden (Szenenzeit). */
  sync(s: GameState, time: number): void {
    const dt = this.lastTime < 0 ? 0 : Math.min(0.05, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.syncPlayer(s, time);
    this.cairns.forEach((img, i) => img.setTexture(i <= s.checkpoint ? 'cairnFlag' : 'cairn'));
    this.syncBlocks(time);
    this.syncPlatforms(s.platforms);
    this.syncWater(time);
    this.syncPickups(s.pickups, time);
    this.syncEnemies(s.enemies, time);
    this.syncPebbles(s.pebbles);
    this.syncRocks(s, time, dt);
    this.syncBoss(s, time);
    this.syncPops(time);
    this.syncDebris(time, dt);
    this.drawSparkles(time);
    this.drawDust(time, dt);
  }

  private syncPlayer(s: GameState, time: number): void {
    const p = s.player, b = p.body;
    this.syncEnzian(p, time);
    this.player
      .setTexture(playerFrame(p, p.animTime))
      .setFlipX(playerFlipX(p))
      .setPosition(Math.round(b.x + b.w / 2), Math.round(b.y + b.h))
      .setVisible(p.mode === 'dead' || p.invuln <= 0 || Math.floor(p.invuln * 15) % 2 === 0);
  }

  /** Enzian: goldenes Flackern und Glitzerpunkte um Kraxel; in den letzten Sekunden wechselt er zwischen golden und normal. */
  private syncEnzian(p: GameState['player'], now: number): void {
    if (p.enzian <= 0) {
      this.player.clearTint();
      return;
    }
    const warn = p.enzian < ENZIAN_WARN && Math.floor(p.enzian * 8) % 2 === 0;
    if (warn) this.player.clearTint();
    else this.player.setTint(Math.floor(now / ENZIAN_FLICKER) % 2 === 0 ? GOLD_A : GOLD_B);
    if (now - this.sparkAt < SPARK_EVERY) return;
    this.sparkAt = now;
    const b = p.body, n = this.sparkCount++;
    // Verteilung ohne Zufall: Folge aus Primzahl-Schritten, damit die Punkte rund um Kraxel wandern.
    const fx = ((n * 7) % 11) / 10, fy = ((n * 5) % 13) / 12;
    this.sparkles.push({ x: Math.round(b.x + fx * b.w), y: Math.round(b.y + fy * b.h), start: now, max: 3, color: GOLD_SPARK });
  }

  /** Kiesel als 4×4-Bilder an der Position ihres Körpers. */
  private syncPebbles(list: GameState['pebbles']): void {
    for (let i = 0; i < list.length; i++) {
      const img = (this.pebbles[i] ??= this.scene.add.image(0, 0, 'pebble').setOrigin(0).setDepth(DEPTH.fx));
      img.setVisible(true).setPosition(Math.round(list[i]!.body.x), Math.round(list[i]!.body.y));
    }
    for (let i = list.length; i < this.pebbles.length; i++) this.pebbles[i]!.setVisible(false);
  }

  /** Brocken: hängend, zitternd (Warnung, dazu Staub), fallend oder weg. */
  private syncRocks(s: GameState, time: number, dt: number): void {
    // Boss-Zapfen kommen erst im Kampf dazu (`addIcicle`): Bilder nachziehen, nur wenn die Liste länger wurde.
    if (this.rocks.length !== s.rocks.length) {
      syncLength(this.rocks, s.rocks.length, (i) => {
        const b = s.rocks[i]!.body;
        return this.scene.add.image(b.x + this.look.rockDx, b.y, this.look.hazard.rock).setOrigin(0).setDepth(DEPTH.enemy);
      }, (img) => img.destroy());
      syncLength(this.rockDustAt, s.rocks.length, () => -Infinity);
    }
    s.rocks.forEach((r, i) => {
      const img = this.rocks[i];
      if (!img) return;
      img.setVisible(r.state !== 'gone');
      const b = r.body;
      const shake = r.state === 'warn' ? [-1, 0, 1, 0][Math.floor(time * 40) % 4]! : 0;
      img.setPosition(Math.round(b.x) + shake + this.look.rockDx, Math.round(b.y));
      if (r.state !== 'warn' || time - this.rockDustAt[i]! < DUST_EVERY) return;
      this.rockDustAt[i] = time;
      // Deterministisch statt Zufall: Zähler mit Primzahl-Schritten verteilt die Körner über die Brockenbreite.
      const n = this.dustCount++;
      this.dust.push({
        x: Math.round(b.x) + ((n * 5) % b.w), y: Math.round(b.y + b.h), vx: (((n * 3) % 5) - 2) * 6, vy: 20 + ((n * 7) % 4) * 8,
        start: time, color: this.look.dust[n % 2]!,
      });
    });
  }

  /** Murmelkönig je Phase, Erdhügel mit Beben, Sternchen, Wurfsteine, Arenatür und Gipfelkreuz. */
  private syncBoss(s: GameState, time: number): void {
    const a = s.arena;
    const closed = !!a?.closed;
    const t = time - this.doorAt;
    const drop = closed ? Math.round(this.doorImgs.length * TILE * (1 - Math.min(1, Math.max(0, t / DOOR_DROP)) ** 2)) : 0;
    for (let cy = 0; cy < this.doorImgs.length; cy++) this.doorImgs[cy]!.setVisible(closed).setY(cy * TILE - drop);

    const b = s.boss, img = this.bossImg, mound = this.moundImg, stars = this.starsImg;
    if (!b || !img || !mound || !stars) return;
    const body = b.body, cx = Math.round(body.x + body.w / 2), feetY = Math.round(body.y + body.h);

    // Besiegt, dann Gipfelkreuz
    const summit = summitSpawn(s);
    if (this.summitImg) {
      this.summitImg.setVisible(summit !== null);
      if (summit) {
        this.summitImg.setPosition(summit.cx * TILE, (summit.cy + 1) * TILE);
        if (!this.summitShown) {
          this.summitShown = true;
          this.sparkles.push({ x: summit.cx * TILE + 8, y: (summit.cy + 1) * TILE - 70, start: time, max: 6, color: GOLD_SPARK });
        }
      }
    }

    // Hügel: wandert, wechselt die Spiegelung, bebt vor dem Herausspringen
    const underground = b.phase === 'mound' || b.phase === 'tremble';
    mound.setVisible(underground);
    if (underground) {
      const shake = b.phase === 'tremble' ? [-1, 1][Math.floor(time * 40) % 2]! : 0;
      mound.setPosition(Math.round(b.moundX) + shake, b.floorY).setFlipX(Math.floor(time * 10) % 2 === 1);
      const every = b.phase === 'tremble' ? TREMBLE_DUST : MOUND_DUST;
      if (time - this.moundDustAt >= every) {
        this.moundDustAt = time;
        this.burstDust(b.moundX, b.floorY, 1, time);
      }
    }

    // Murmelkönig selbst
    const frost = b.kind === 'frostbock';
    let frame = 'bossStand';
    if (frost) frame = frostbockFrame(b.phase, time);
    else if (b.phase === 'dig') frame = b.t < DIG_SWITCH ? 'bossDig1' : 'bossDig2';
    else if (b.phase === 'pop') frame = 'bossPop';
    else if (b.phase === 'stunned') frame = 'bossStun';
    else if (b.phase === 'throw') frame = 'bossThrow';
    else if (b.phase === 'defeated') frame = 'bossDown';
    let shown = !underground;
    const flash = b.phase !== 'defeated' && b.flash > 0;
    if (b.phase === 'defeated') shown = b.t < BOSS_LIE && (b.t < BOSS_BLINK || Math.floor(b.t * 14) % 2 === 0);
    else if (b.invuln > 0 && !flash) shown = shown && Math.floor(b.invuln * 15) % 2 === 0;
    img.setVisible(shown).setTexture(frame).setPosition(cx, feetY)
      .setFlipX(frost ? b.dir === -1 : b.phase === 'throw' && s.player.body.x + s.player.body.w / 2 < cx);
    // Ansturm: Eisstaub hinter den Hufen
    if (frost && b.phase === 'charge' && time - this.chargeDustAt >= CHARGE_DUST) {
      this.chargeDustAt = time;
      this.burstDust(cx - b.dir * 12, feetY, 1, time, this.look.dust);
    }
    if (flash) img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else img.clearTint();

    // Sternchen über dem Kopf, solange er benommen ist
    const dazed = b.phase === 'stunned' || b.phase === 'dazed';
    stars.setVisible(dazed);
    if (dazed) {
      // Murmelkönig: über der Mitte. Frostbock: über dem gesenkten Kopf (rechts im Bild, gespiegelt nach `dir`), oberhalb der Hörner.
      const sx = frost ? cx + b.dir * 6 : cx, sy = frost ? feetY - 24 : feetY - body.h + 5;
      stars.setPosition(sx, sy + Math.round(Math.sin(time * STAR_BOB))).setFlipX(Math.floor(time * STAR_FLIP) % 2 === 1);
    }

    // Wurfsteine
    for (let i = 0; i < b.rocks.length; i++) {
      const st = (this.stoneImgs[i] ??= this.scene.add.image(0, 0, 'bossStone').setOrigin(0).setDepth(DEPTH.enemy));
      const f = Math.floor(time * STONE_SPIN) % 4;
      st.setVisible(true).setPosition(Math.round(b.rocks[i]!.x), Math.round(b.rocks[i]!.y)).setFlipX((f & 1) === 1).setFlipY((f & 2) === 2);
    }
    for (let i = b.rocks.length; i < this.stoneImgs.length; i++) this.stoneImgs[i]!.setVisible(false);
  }

  /** Staubkörner als 1×1-Punkte (die hellen 2×2), die nach unten rieseln und verblassen. */
  private drawDust(time: number, dt: number): void {
    const g = this.fx;
    this.dust = this.dust.filter((d) => {
      const age = time - d.start;
      if (age >= DUST_LIFE) return false;
      d.vy += DUST_GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      g.fillStyle(d.color, 1 - 0.6 * age / DUST_LIFE);
      const size = d.color === DUST_COLORS[0] ? 2 : 1;
      g.fillRect(Math.round(d.x), Math.round(d.y), size, size);
      return true;
    });
  }

  private addBlock(cx: number, cy: number): void {
    const img = this.scene.add.image(cx * TILE, cy * TILE, 'crate').setOrigin(0).setDepth(DEPTH.block);
    this.blocks.set(this.grid.index(cx, cy), { img, bumpAt: -Infinity });
  }

  private addThinIce(cx: number, cy: number): void {
    // Die Platte ist dünn: darunter in derselben Zelle sieht man das Eiswasser statt der Grubenschattierung.
    // Der Wellenkamm gehört in diese Zelle (auch nach dem Bruch); das Wasser darunter ist dann Tiefe (`isWaterSurface`).
    if (this.grid.get(cx, cy + 1) === Cell.Water) {
      const water = this.scene.add.image(cx * TILE, cy * TILE, this.look.hazard.waterTop[this.waterFrame]!).setOrigin(0).setDepth(DEPTH.water);
      this.waterImages.push(water);
      this.waterTops.push(water);
    }
    const img = this.scene.add.image(cx * TILE, cy * TILE, THIN_ICE_TEXTURES[0]).setOrigin(0).setDepth(DEPTH.block).setAlpha(THIN_ICE_ALPHA);
    this.thinIce.set(this.grid.index(cx, cy), img);
  }

  /** Rissstufe aus dem Ereignis `iceCrack`. */
  private crackThinIce(cx: number, cy: number, stage: number): void {
    this.thinIce.get(this.grid.index(cx, cy))?.setTexture(THIN_ICE_TEXTURES[stage]!);
  }

  /** Gebrochene Zelle: das Bild verschwindet (die Splitter kommen aus demselben Ereignis). */
  private removeThinIce(cx: number, cy: number): void {
    const key = this.grid.index(cx, cy);
    this.thinIce.get(key)?.destroy();
    this.thinIce.delete(key);
  }

  /** Oberfläche, wenn darüber weder Wasser noch dünnes Eis liegt, sonst Tiefe. */
  private addWater(cx: number, cy: number): void {
    const top = isWaterSurface(this.grid, cx, cy);
    const img = this.scene.add.image(cx * TILE, cy * TILE, top ? this.look.hazard.waterTop[this.waterFrame]! : this.look.hazard.water).setOrigin(0).setDepth(DEPTH.water);
    this.waterImages.push(img);
    if (top) this.waterTops.push(img);
  }

  /** Alle Oberflächen wechseln gemeinsam das Wellenbild (ohne Versatz, damit die Wellen an den Kachelrändern passen). */
  private syncWater(time: number): void {
    const frame = Math.floor(time * WATER_FPS) % this.look.hazard.waterTop.length;
    if (frame === this.waterFrame) return;
    this.waterFrame = frame;
    for (const img of this.waterTops) img.setTexture(this.look.hazard.waterTop[frame]!);
  }

  private syncPlatforms(list: readonly PlatformState[]): void {
    for (let i = 0; i < list.length; i++) this.platforms[i]?.setPosition(Math.round(list[i]!.x), Math.round(list[i]!.y));
  }

  private bump(cx: number, cy: number, now: number): void {
    const b = this.blocks.get(this.grid.index(cx, cy));
    if (b) b.bumpAt = now;
  }

  private syncBlocks(time: number): void {
    for (const [key, b] of this.blocks) {
      const tex = blockTexture(this.grid.cells[key] as Cell);
      if (!tex) {
        b.img.destroy();
        this.blocks.delete(key);
        continue;
      }
      const t = time - b.bumpAt;
      const lift = t < BUMP_TIME ? Math.round(BUMP_PX * Math.sin((Math.PI * t) / BUMP_TIME)) : 0;
      const cy = Math.floor(key / this.grid.width);
      b.img.setTexture(tex).setY(cy * TILE - lift);
    }
  }

  private syncPickups(list: PickupState[], time: number): void {
    for (let i = 0; i < list.length; i++) {
      const p = list[i]!;
      const img = (this.pickups[i] ??= this.makePickup(p));
      img.setVisible(!p.taken);
      if (p.taken) continue;
      const b = p.body, cx = Math.round(b.x + b.w / 2);
      if (p.kind === 'crystal') this.placeCrystal(img, cx, Math.round(b.y + b.h / 2) - TILE / 2, time * SPIN_RATE + i * 0.7);
      else if (p.kind === 'edelweiss') img.setPosition(cx, Math.round(b.y + b.h / 2));
      else img.setPosition(cx, Math.round(b.y + b.h));
    }
  }

  /** Alle Sprites schauen nach links; besiegte Gegner stehen 0,5 s flach (Schnecke kopfüber). */
  private syncEnemies(list: EnemyState[], time: number): void {
    for (let i = 0; i < list.length; i++) {
      const e = list[i]!;
      const img = (this.enemies[i] ??= this.scene.add.image(0, 0, e.kind === 'penguin' ? 'penguin1' : e.kind).setOrigin(0.5, 1).setDepth(DEPTH.enemy));
      const shown = e.alive || e.defeatTimer > 0;
      img.setVisible(shown);
      if (!shown) continue;
      const b = e.body;
      img.setPosition(Math.round(b.x + b.w / 2), Math.round(b.y + b.h) + 1);
      if (!e.alive) {
        img.setTexture(e.kind === 'beetle' ? 'beetleFlat' : e.kind === 'penguin' ? 'penguinFlat' : 'snail').setFlipX(false).setFlipY(e.kind === 'snail');
      } else if (e.kind === 'penguin') {
        const tex = e.mode === 'slide' ? 'penguinSlide' : e.mode === 'windup' ? 'penguinWind' : Math.floor(time / PENGUIN_STEP_TIME) % 2 === 1 ? 'penguin2' : 'penguin1';
        img.setTexture(tex).setFlipY(false).setFlipX(e.dir > 0);
      } else {
        const step = e.kind === 'beetle' && e.active && Math.floor(time / BEETLE_STEP_TIME) % 2 === 1;
        img.setTexture(e.kind).setFlipY(false).setFlipX(e.dir > 0 !== step);
      }
    }
  }

  private makePickup(p: PickupState): Image {
    if (p.kind === 'crystal') return this.crystalImage(DEPTH.pickup);
    const img = this.scene.add.image(0, 0, pickupTexture(p)).setDepth(DEPTH.pickup);
    // Items tauchen hinter der Kiste auf (Blöcke liegen darüber).
    return p.kind === 'item' ? img.setOrigin(0.5, 1) : img;
  }

  private crystalImage(depth: number): Image {
    return this.scene.add.image(0, 0, 'crystal', CRYSTAL_FRAME).setOrigin(0.5, 0).setDepth(depth);
  }

  /** `top` ist die Oberkante des 16×16-Sprites, `cx` seine Mitte. */
  private placeCrystal(img: Image, cx: number, top: number, phase: number): void {
    img.setScale(crystalWidth(phase) / CRYSTAL_W, 1).setPosition(cx, top + CRYSTAL_Y);
  }

  private pop(x: number, y: number, now: number): void {
    this.pops.push({ img: this.crystalImage(DEPTH.fx), x: Math.round(x), y: Math.round(y), start: now });
  }

  private syncPops(time: number): void {
    this.pops = this.pops.filter((p) => {
      const t = time - p.start;
      if (t >= POP_TIME) {
        p.img.destroy();
        this.sparkles.push({ x: p.x, y: p.y - TILE - POP_PX + CRYSTAL_Y + 4, start: p.start + POP_TIME });
        return false;
      }
      const k = t / POP_TIME, rise = POP_PX * (1 - (1 - k) * (1 - k));
      this.placeCrystal(p.img, p.x, Math.round(p.y - TILE - rise), t * POP_SPIN);
      return true;
    });
  }

  /** Vier Splitter aus der Zelle (`key`: Fels- oder Eissplitter). */
  private breakRock(cx: number, cy: number, now: number, key: string): void {
    for (const [dx, dy, vx, vy] of DEBRIS_START) {
      const img = this.scene.add.image(0, 0, key).setDepth(DEPTH.fx).setFlipX(vx > 0);
      this.debris.push({ img, x: cx * TILE + dx, y: cy * TILE + dy, vx, vy, start: now });
    }
  }

  private syncDebris(time: number, dt: number): void {
    this.debris = this.debris.filter((d) => {
      if (time - d.start >= DEBRIS_TIME) {
        d.img.destroy();
        return false;
      }
      d.vy += DEBRIS_GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.img.setPosition(Math.round(d.x), Math.round(d.y));
      return true;
    });
  }

  /** Funkeln wie `sparkle` im Entwurf: ein wachsendes Kreuz, ab 30 % mit Eckpunkten. */
  private drawSparkles(time: number): void {
    const g = this.fx.clear();
    this.sparkles = this.sparkles.filter((sp) => {
      const p = (time - sp.start) / SPARKLE_TIME;
      if (p >= 1) return false;
      if (p < 0) return true;
      const r = Math.round(1 + p * ((sp.max ?? 5) - 1)), { x, y } = sp;
      g.fillStyle(sp.color ?? 0xffffff, 1 - p * 0.7);
      g.fillRect(x, y - r, 1, r * 2 + 1);
      g.fillRect(x - r, y, r * 2 + 1, 1);
      if (p > 0.3) {
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) g.fillRect(x + ox * (r - 1), y + oy * (r - 1), 1, 1);
      }
      return true;
    });
  }
}

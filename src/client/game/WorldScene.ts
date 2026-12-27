import Phaser from 'phaser';
import { CHARACTERS } from '../../shared/data/characters';
import { ITEM_LIST, ITEMS, RARITY_COLOR } from '../../shared/data/items';
import { lookOf } from '../../shared/data/npcs';
import { OBSTACLES } from '../../shared/data/obstacles';
import { TERRAIN } from '../../shared/data/terrain';
import type { VehicleId } from '../../shared/data/vehicles';
import { gridRow, poseAt, worldPos } from '../../shared/map/geometry';
import type { MapEdge } from '../../shared/map/types';
import { darkness } from '../../shared/sim/formulas';
import type { FeedEvent } from '../../shared/sim/types';
import type { View } from '../audio/race';
import { bakeCharacter, BANDIT_LOOKS, CELL_H, CELL_W, DIRS, FOOT, POSE_FRAMES, SPRITE_SCALE, type Pose } from '../art/character';
import { POSE_OF } from '../art/poses';
import { canvas } from '../art/baker';
import { iconImage } from '../art/icons';
import { bell, building, FLAT, lighthouse, obstacleProp, startArch, type Prop } from '../art/props';
import { shade } from '../art/baker';
import { bakeVehicle, RIDE, SEAT, V_DIRS, V_FOOT, V_SPRITE, vehicleScale } from '../art/vehicles';
import type { GameStore, RowView } from '../session/store';
import { settings } from '../settings';
import { input } from '../input';
import { leaning, routesOf, turnKeys } from '../ui/controls';
import { Director } from './director';
import { cadenceOf, gaitOf } from './gait';
import { Ground } from './ground';
import { Breeze, Dressing, FANS, Tracks, Wildlife } from './life';
import { FOLK, JourneyLayer } from './journey';
import { SkyOverlay } from './overlay';
import { PX, ROAD } from './terrain';
import { canvasTexture } from './tex';

type Img = Phaser.GameObjects.Image;
const TOP = 9e6;
const hex = (c: string) => parseInt(c.slice(1), 16);

const MOVING = new Set(['running', 'walking', 'sprinting', 'cycling', 'driving', 'riding']);
/** Movement that is obvious from the animation needs no icon. */
const QUIET = new Set([...MOVING, 'ready', 'climbing', 'swimming', 'stairs', 'finished']);
const FEED_GLYPH: Record<string, string> = { race: 'ready', combat: 'fighting', vehicle: 'driving', item: 'gift', attr: 'star', coop: 'handshake', world: 'storm', discovery: 'trail', story: 'story', finish: 'finished' };

interface Actor {
  body: Img; shadow: Img; cast: Img; carCast: Img; ring: Img; car: Img; tag: Img; tagKey: string; small: boolean; tagW: number; tagUp: number; tagGoal: number; bar: Phaser.GameObjects.Rectangle; barBg: Phaser.GameObjects.Rectangle; bubble: Img; bubbleBg: Img; task: Phaser.GameObjects.Graphics;
  frame: number; pose: Pose; dir: number; lastBalance: number; lastAct: string; hop: number; puff: number; home: number;
}
interface Floater { obj: Phaser.GameObjects.Container; born: number; x: number; y: number }
interface Sign { box: Phaser.GameObjects.Container; edge: number; bg: Img; }
/** Most crouch at the line, a few stand and stretch. */
const waitingPose = (id: number): Pose => (id % 3 ? 'set' : 'idle');
/** Whether a road is the one from the starting line. */
const r0 = (S: GameStore, edge: number): boolean => S.map.nodes[S.map.start].out[0] === edge;
interface Box { l: number; t: number; r: number; b: number }
/** Chimneys and fires, in pixels from the foot of the building. */
const SMOKE: Partial<Record<string, [number, number]>> = { campsite: [66, -40], diner: [43, -86], hotel: [32, -146], restaurant: [-34, -116], hall: [0, -150], house: [-30, -112] };

export interface WorldHooks { canvas: HTMLCanvasElement; store: GameStore; onCamera?: () => void }

export class WorldScene extends Phaser.Scene {
  private store: GameStore;
  private ground!: Ground;
  private sky: SkyOverlay;
  readonly director = new Director();
  private actors: Actor[] = [];
  private obs = new Map<number, Img>();
  private picks = new Map<number, { img: Img; glow: Img; phase: number }>();
  private vehs = new Map<number, { img: Img; cast: Img; fault: Img | null; bare: { type: VehicleId; dir: number } | null }>();
  private barriers = new Map<number, Img>();
  private fights = new Map<number, { burst: Img; wave: Img; npc: Img[]; dust: number; was: number }>();
  private dressing!: Dressing;
  private journey!: JourneyLayer;
  private wildlife!: Wildlife;
  private breeze!: Breeze;
  private tracks!: Tracks;
  private wakes: { img: Img; born: number }[] = [];
  private wakeAt = 0;
  private pointer!: Img;
  /** A short push of the camera after something heavy happened. */
  private punch = 0;
  private floaters: Floater[] = [];
  private signs: Sign[] = [];
  private signNode = -1;
  private signKey = '';
  private path!: Phaser.GameObjects.Graphics;
  private trails!: Phaser.GameObjects.Graphics;
  private debug!: Phaser.GameObjects.Graphics;
  private debugText: Phaser.GameObjects.Text[] = [];
  private pingFx!: Phaser.GameObjects.Graphics;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private splash!: Phaser.GameObjects.Particles.ParticleEmitter;
  private snow!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private rockets!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private ripples: Img[] = [];
  private birds: { img: Img; shade: Img; v: number; phase: number; y: number }[] = [];
  private clouds: Img[] = [];
  private zoomNow = 0.9;
  private cx = 0; private cy = 0;
  private drag: { x: number; y: number; moved: boolean; id: number } | null = null;
  private worldSeen: unknown = null;
  private lastPhase = '';
  private debugAt = 0;
  private off: (() => void)[] = [];
  private iconsReady = false;
  /** Rider positions are read by the page tests. */
  drawn = 0;
  /** True once the ground on screen is painted. The title screen fades the island in then. */
  get painted(): boolean { return this.drawn > 2 && this.ground.settled && !this.warm.length; }
  /** What the first seconds of a race will show, drawn while the countdown still waits. Otherwise fifteen racers would start in a stutter. */
  private warm: [number, Pose][] = [];
  private warmUp(): void {
    const t0 = performance.now();
    while (this.warm.length && performance.now() - t0 < 90) { const [who, pose] = this.warm.shift()!; this.sheet(who, pose, 0, true); }
  }

  constructor(hooks: WorldHooks) { super('world'); this.store = hooks.store; this.sky = new SkyOverlay(hooks.canvas); }

  // --- Textures -------------------------------------------------------------------------
  private propTex(key: string, p: Prop): Prop { if (!this.textures.exists(key)) canvasTexture(this, key, p.c); return p; }
  private prop(key: string, p: Prop, x: number, y: number, depth?: number): Img {
    this.propTex(key, p);
    return this.add.image(x * PX, y * PX, key).setOrigin(p.ax, p.ay).setScale(p.scale).setDepth(depth ?? y * PX);
  }
  /** Large things far from the start wait for their picture until the view comes near them, see `showNear`. */
  private waiting: { img: Img; key: string; make: () => Prop }[] = [];
  private later(key: string, make: () => Prop, x: number, y: number): void {
    this.waiting.push({ img: this.add.image(x * PX, y * PX, 'shadow').setVisible(false).setDepth(y * PX), key, make });
  }
  /** Strips of frames, one per racer, pose and direction, made when first needed and dropped when long unused. */
  private strips = new Map<string, number>();
  private bakeBudget = 0;
  private sheet(who: number, pose: Pose, dir: number, must = false): string | null {
    const key = `c${who}-${pose}-${dir}`, now = this.time.now;
    if (!this.strips.has(key)) {
      if (this.bakeBudget <= 0 && !must) return null;
      const t0 = performance.now(), look = who < 100 ? CHARACTERS[who].look : who < 200 ? BANDIT_LOOKS[(who - 100) % BANDIT_LOOKS.length] : who < FOLK ? FANS[(who - 200) % FANS.length] : lookOf(who - FOLK);
      const t = canvasTexture(this, key, bakeCharacter(look, pose, dir, who < 100 ? who + 1 : null));
      for (let f = 0; f < POSE_FRAMES[pose]; f++) t.add(f, 0, f * CELL_W, 0, CELL_W, CELL_H);
      this.bakeBudget -= performance.now() - t0;
      if (this.strips.size > 260) for (const [k, at] of this.strips) if (now - at > 20000 && !this.kept.has(k)) { this.strips.delete(k); this.textures.remove(k); if (this.strips.size < 220) break; }
    }
    this.strips.set(key, now);
    return key;
  }
  /** Pictures of the own racer in every direction, painted while nothing else is to be done, so that the first turn is as smooth as the tenth. */
  private kept = new Set<string>();
  private ready: [Pose, number][] | null = null;
  private prepare(): void {
    const me = this.store.me;
    if (me === null || this.warm.length || this.bakeBudget <= 2) return;
    if (!this.ready) {
      this.ready = [];
      const at = this.actors[me].dir;
      for (const pose of ['run', 'sprint', 'idle', 'walk'] as Pose[]) for (let k = 0; k < DIRS; k++) { const dir = (at + (k % 2 ? 1 : -1) * Math.ceil(k / 2) + DIRS) % DIRS; this.ready.push([pose, dir]); this.kept.add(`c${me}-${pose}-${dir}`); }
    }
    const next = this.ready.shift(); if (next) this.sheet(me, next[0], next[1]);
  }
  private carSheet(type: VehicleId, dir: number): string {
    const key = `v-${type}-${dir}`;
    if (!this.textures.exists(key)) canvasTexture(this, key, bakeVehicle(type, dir));
    return key;
  }
  /** Buildings and parked vehicles are painted when the view comes near them. All at once they would hold up the first frame for a second. */
  private showNear(v: Phaser.Geom.Rectangle): void {
    const t0 = performance.now(), near = (o: Img, m: number) => o.x > v.x - m && o.x < v.right + m && o.y > v.y - m && o.y < v.bottom + m + 300;
    for (let i = 0; i < this.waiting.length; i++) {
      const w = this.waiting[i]; if (!near(w.img, 520)) continue;
      const p = w.make(); this.propTex(w.key, p); w.img.setTexture(w.key).setOrigin(p.ax, p.ay).setScale(p.scale).setVisible(true); this.waiting.splice(i--, 1);
      if (performance.now() - t0 > 5) return;
    }
    for (const q of this.vehs.values()) {
      if (!q.bare || !near(q.img, 420)) continue;
      const tex = this.carSheet(q.bare.type, q.bare.dir); q.bare = null;
      q.img.setTexture(tex).setVisible(true); q.cast.setTexture(tex).setVisible(true);
      if (performance.now() - t0 > 5) return;
    }
  }
  private heading(ang: number, n: number): number { return ((Math.round(ang / (Math.PI * 2 / n)) % n) + n) % n; }
  private paintTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): string {
    if (this.textures.exists(key)) this.textures.remove(key);
    const [c, g] = canvas(w, h);
    draw(g); canvasTexture(this, key, c);
    return key;
  }
  private smallTextures(): void {
    this.paintTex('shadow', 64, 32, (g) => { const q = g.createRadialGradient(32, 16, 2, 32, 16, 30); q.addColorStop(0, 'rgba(16,20,34,.5)'); q.addColorStop(1, 'rgba(16,20,34,0)'); g.scale(1, 0.5); g.translate(0, 16); g.fillStyle = q; g.fillRect(0, -16, 64, 64); });
    this.paintTex('ring', 160, 104, (g) => { for (const [w, c] of [[11, 'rgba(12,18,34,.35)'], [6, '#ffffff']] as [number, string][]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.ellipse(80, 52, 68, 42, 0, 0, 7); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(80, 52, 64, 38, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.785, x = 80 + Math.cos(a) * 56, y = 52 + Math.sin(a) * 34; g.beginPath(); g.ellipse(x, y, 5, 3.4, 0, 0, 7); g.fill(); } });
    // A little cloud with a lit crown, not a grey ball
    this.paintTex('puff', 48, 48, (g) => { for (const [x, y, r] of [[18, 28, 12], [30, 27, 13], [24, 18, 12], [35, 21, 8], [13, 21, 8]]) { const q = g.createRadialGradient(x - 3, y - 4, 1, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(0.7, 'rgba(236,236,236,.5)'); q.addColorStop(1, 'rgba(220,220,220,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
    this.paintTex('leaf', 26, 16, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(2, 8); g.quadraticCurveTo(11, -2, 24, 8); g.quadraticCurveTo(11, 17, 2, 8); g.fill(); g.strokeStyle = 'rgba(40,30,20,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1, 8); g.lineTo(21, 8); g.stroke(); });
    this.paintTex('butterfly', 34, 26, (g) => { for (const m of [-1, 1]) { g.save(); g.translate(17, 13); g.scale(m, 1); g.fillStyle = '#2a2230'; g.beginPath(); g.ellipse(8, -5, 8.6, 6.4, -0.5, 0, 7); g.ellipse(6, 6, 6, 5, 0.5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8, -5, 6.6, 4.6, -0.5, 0, 7); g.ellipse(6, 6, 4.2, 3.4, 0.5, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#2a2230'; g.beginPath(); g.ellipse(17, 13, 1.8, 7, 0, 0, 7); g.fill(); });
    this.paintTex('seed', 14, 14, (g) => { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.1; for (let k = 0; k < 7; k++) { const a = k * 0.9; g.beginPath(); g.moveTo(7, 7); g.lineTo(7 + Math.cos(a) * 6, 7 + Math.sin(a) * 6); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(7, 7, 1.7, 0, 7); g.fill(); });
    this.paintTex('pointer', 44, 40, (g) => { g.lineJoin = 'round'; g.beginPath(); g.moveTo(8, 5); g.lineTo(38, 20); g.lineTo(8, 35); g.lineTo(15, 20); g.closePath(); g.strokeStyle = 'rgba(8,16,28,.6)'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#fff'; g.fill(); });
    this.paintTex('foot', 24, 14, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(15, 7, 7, 4.4, 0, 0, 7); g.ellipse(5, 7, 3.6, 3.2, 0, 0, 7); g.fill(); });
    this.paintTex('tyre', 20, 9, (g) => { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, 20, 9); g.fillStyle = '#fff'; for (let x = 0; x < 20; x += 5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 2.5, 0); g.lineTo(x + 4.5, 4.5); g.lineTo(x + 2.5, 9); g.lineTo(x, 9); g.lineTo(x + 2, 4.5); g.fill(); } });
    this.paintTex('wave', 200, 120, (g) => { for (const [w, a] of [[14, 0.16], [8, 0.4], [3.4, 0.95]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.beginPath(); g.ellipse(100, 60, 88, 50, 0, 0, 7); g.stroke(); } });
    this.paintTex('spark', 30, 8, (g) => { const q = g.createLinearGradient(0, 0, 30, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo(20, 0, 30, 4); g.quadraticCurveTo(20, 8, 0, 4); g.fill(); });
    this.paintTex('glow', 96, 96, (g) => { const q = g.createRadialGradient(48, 48, 2, 48, 48, 46); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 96, 96); });
    this.paintTex('bit', 10, 6, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 10, 6); });
    this.paintTex('drop', 10, 14, (g) => { const q = g.createLinearGradient(0, 1, 0, 13); q.addColorStop(0, 'rgba(232,248,255,.25)'); q.addColorStop(1, 'rgba(196,230,246,.95)'); g.fillStyle = q; g.beginPath(); g.moveTo(5, 0); g.quadraticCurveTo(9.4, 8, 5, 13); g.quadraticCurveTo(0.6, 8, 5, 0); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(3.9, 9.4, 0.9, 1.7, 0.3, 0, 7); g.fill(); });
    this.paintTex('ripple', 90, 26, (g) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(6, 14); g.quadraticCurveTo(24, 2, 44, 13); g.quadraticCurveTo(64, 24, 84, 12); g.stroke(); });
    this.paintTex('bubble', 60, 66, (g) => { g.fillStyle = '#1b1a26'; g.beginPath(); g.roundRect(2, 2, 56, 50, 16); g.fill(); g.beginPath(); g.moveTo(21, 49); g.lineTo(30, 64); g.lineTo(39, 49); g.fill(); g.fillStyle = '#fff4dc'; g.beginPath(); g.roundRect(6, 6, 48, 42, 12); g.fill(); g.beginPath(); g.moveTo(25, 46); g.lineTo(30, 57); g.lineTo(35, 46); g.fill(); });
    // Flash of a blow: long thin rays of light around a hot core
    this.paintTex('burst', 220, 220, (g) => {
      g.translate(110, 110); const glow = g.createRadialGradient(0, 0, 4, 0, 0, 100); glow.addColorStop(0, 'rgba(255,246,200,.95)'); glow.addColorStop(0.35, 'rgba(255,190,70,.5)'); glow.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = glow; g.fillRect(-110, -110, 220, 220);
      for (let i = 0; i < 18; i++) { const a = i * 0.349 + (i % 3) * 0.06, R = i % 2 ? 104 : 66, w = i % 2 ? 0.05 : 0.1; g.fillStyle = i % 2 ? '#fff8dc' : '#ffd25a'; g.beginPath(); g.moveTo(Math.cos(a - w) * 18, Math.sin(a - w) * 18); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(a + w) * 18, Math.sin(a + w) * 18); g.fill(); }
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill();
    });
    this.paintTex('bird', 60, 34, (g) => { const wing = (c: string, o: number) => { g.fillStyle = c; g.beginPath(); g.moveTo(30, 13 - o); g.quadraticCurveTo(16, -2 - o, 2 - o, 12); g.quadraticCurveTo(16, 8 + o, 30, 21 + o); g.quadraticCurveTo(44, 8 + o, 58 + o, 12); g.quadraticCurveTo(44, -2 - o, 30, 13 - o); g.fill(); g.beginPath(); g.ellipse(32, 17, 9 + o, 4.4 + o, 0.12, 0, 7); g.fill(); }; wing('#28304a', 1.6); wing('#ffffff', 0); g.fillStyle = '#8b98ad'; for (const x of [6, 54]) { g.beginPath(); g.ellipse(x, 11, 6, 2, x < 30 ? -0.5 : 0.5, 0, 7); g.fill(); } g.fillStyle = '#f2a03d'; g.beginPath(); g.moveTo(40, 17); g.lineTo(46, 19); g.lineTo(40, 20); g.fill(); });
    this.paintTex('cloud', 256, 160, (g) => { for (const [x, y, r] of [[62, 92, 46], [96, 70, 50], [138, 62, 52], [178, 78, 48], [206, 98, 36], [120, 104, 48], [160, 108, 42]]) { const q = g.createRadialGradient(x, y, 4, x, y, r); q.addColorStop(0, 'rgba(14,26,52,.34)'); q.addColorStop(0.55, 'rgba(14,26,52,.2)'); q.addColorStop(1, 'rgba(20,30,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 160); } });
  }
  private async loadIcons(): Promise<void> {
    const done: Promise<unknown>[] = [];
    for (const n of new Set(ITEM_LIST.map((i) => i.icon))) done.push(iconImage(n, 'item', 64).then((i) => { if (this.sys.isActive() && !this.textures.exists(`it-${n}`)) this.textures.addImage(`it-${n}`, i); }));
    const glyphs = new Set([...Object.keys(POSE_OF), 'choosing', 'shopping', 'negotiating', 'boarding', 'stranded', 'finished', 'ready', ...Object.values(FEED_GLYPH), 'risk']);
    for (const n of glyphs) done.push(iconImage(n, 'glyph', 56, '#1b1a26').then((i) => { if (this.sys.isActive() && !this.textures.exists(`gl-${n}`)) this.textures.addImage(`gl-${n}`, i); }));
    await Promise.allSettled(done);
    this.iconsReady = true;
    this.worldSeen = null;
  }

  // --- Setup --------------------------------------------------------------------------------
  create(): void {
    const S = this.store, M = S.map;
    this.smallTextures();
    void this.loadIcons();
    this.ground = new Ground(this, S);
    this.trails = this.add.graphics().setDepth(-7e6);
    this.path = this.add.graphics().setDepth(-6e6);
    for (const n of M.nodes) for (const b of n.buildings) this.later(`b-${b.type}`, () => building(b.type), b.x, b.y);
    const st = M.nodes[M.start], first = M.edges[st.out[0]], fin = M.nodes[M.finish];
    { const a = this.prop('arch', startArch(), st.x + 5, st.y - first.half - 0.7); a.setScale(a.scale * 0.8); }
    this.tracks = new Tracks(this);
    this.dressing = new Dressing(this, S, (w, p, d) => this.sheet(w, p, d), (k, p, x, y) => this.prop(k, p, x, y));
    this.journey = new JourneyLayer(this, S, (w, p, d) => this.sheet(w, p, d));
    this.wildlife = new Wildlife(this, S);
    this.breeze = new Breeze(this, S, settings.effects === 'reduced' ? 10 : 34);
    for (let i = 0; i < 40; i++) this.wakes.push({ img: this.add.image(-9999, 0, 'wave').setDepth(-6.2e6).setVisible(false), born: -1e9 });
    this.later('lighthouse', lighthouse, fin.x + 13, fin.y - 7);
    this.later('bell', bell, fin.x + 2, fin.y - 6);

    const P = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth: number) => this.add.particles(0, 0, tex, { emitting: false, ...cfg }).setDepth(depth);
    this.dust = P('puff', { lifespan: 620, speed: { min: 8, max: 40 }, scale: { start: 0.28, end: 0.95 }, alpha: { start: 0.62, end: 0 }, angle: { min: 180, max: 360 } }, -10);
    this.splash = P('drop', { lifespan: 520, speed: { min: 50, max: 150 }, angle: { min: 215, max: 325 }, gravityY: 330, scale: { min: 0.35, max: 0.95 }, alpha: { start: 0.9, end: 0 } }, TOP - 50);
    this.snow = P('puff', { lifespan: 560, speed: { min: 20, max: 70 }, angle: { min: 200, max: 340 }, gravityY: 160, scale: { start: 0.24, end: 0.5 }, alpha: { start: 0.95, end: 0 }, tint: 0xffffff }, -10);
    this.smoke = P('puff', { lifespan: 2100, speedY: { min: -46, max: -26 }, speedX: { min: -5, max: 18 }, scale: { start: 0.35, end: 1.5 }, alpha: { start: 0.42, end: 0 }, tint: 0x9aa3ad }, TOP - 60);
    this.sparks = P('spark', { lifespan: 340, speed: { min: 120, max: 340 }, scale: { start: 1, end: 0.2 }, alpha: { start: 1, end: 0 }, tint: [0xffffff, 0xffe07a, 0xffa63a], rotate: { onEmit: (q?: Phaser.GameObjects.Particles.Particle) => (q ? Phaser.Math.RadToDeg(Math.atan2(q.velocityY, q.velocityX)) : 0) } }, TOP - 9);
    this.confetti = P('bit', { lifespan: 2600, speed: { min: 160, max: 420 }, angle: { min: 225, max: 315 }, gravityY: 300, rotate: { start: 0, end: 720 }, scale: { min: 0.9, max: 1.7 }, tint: [0xff7a2f, 0xffc42e, 0x35c46a, 0x3b82c4, 0xc56ad1, 0xffffff] }, TOP - 40);

    this.rockets = P('spark', { lifespan: { min: 700, max: 1300 }, speed: { min: 90, max: 430 }, gravityY: 150, scale: { start: 1.7, end: 0.2 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD', rotate: { onEmit: (q?: Phaser.GameObjects.Particles.Particle) => (q ? Phaser.Math.RadToDeg(Math.atan2(q.velocityY, q.velocityX)) : 0) } }, TOP - 39);

    CHARACTERS.forEach((c) => this.actors.push(this.actor(c.id)));
    if (S.waiting) { for (const c of CHARACTERS) this.warm.push([c.id, waitingPose(c.id)], [c.id, 'sprint']); if (S.me !== null) this.warm.push([S.me, 'run']); }
    for (let i = 0; i < 46; i++) this.ripples.push(this.add.image(0, 0, 'ripple').setDepth(-7.5e6).setVisible(false));
    for (let i = 0; i < 6; i++) this.birds.push({ img: this.add.image(-9999, 0, 'bird').setDepth(TOP - 20), shade: this.add.image(-9999, 0, 'bird').setDepth(TOP - 90).setTint(0x101828).setTintFill(0x101828).setAlpha(0.16), v: 90 + i * 17, phase: i * 1.7, y: 0 });
    for (let i = 0; i < 4; i++) this.clouds.push(this.add.image(0, 0, 'cloud').setDepth(TOP - 80).setScale(5 + i).setAlpha(0.085));
    this.pointer = this.add.image(0, 0, 'pointer').setVisible(false).setScale(0.62);
    this.glow = this.add.graphics().setDepth(-6.5e6);
    this.debug = this.add.graphics().setDepth(TOP + 10);
    this.pingFx = this.add.graphics().setDepth(TOP + 5);

    const f = S.latest[S.follow ?? 0] ?? S.latest[0];
    this.cx = f ? f[0] * PX : st.x * PX; this.cy = f ? f[1] * PX : st.y * PX;
    this.zoomNow = settings.zoom;
    S.zoom = settings.zoom;
    this.cameras.main.setBackgroundColor(0x3f96bd);
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.drag = { x: p.x, y: p.y, moved: false, id: p.id }; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { this.setZoom(this.store.zoom * Math.exp(-dy * 0.0012)); });
    this.off.push(S.onFeed((e) => this.news(e)));
    this.sky.onThunder = () => this.onThunder?.();
    this.events.once(Phaser.Scenes.Events.DESTROY, () => { this.off.forEach((q) => q()); });
  }
  setZoom(z: number): void { const v = Phaser.Math.Clamp(z, this.store.watching ? 0.09 : 0.35, 2); this.store.zoom = v; }

  private actor(id: number): Actor {
    const c = CHARACTERS[id];
    const img = (k: string, depth = 0) => this.add.image(0, 0, k).setDepth(depth);
    return {
      shadow: img('shadow').setScale(0.95), cast: img('shadow').setOrigin(0.5, FOOT).setTintFill(0x0c1a30).setAlpha(0.3).setVisible(false), carCast: img('shadow').setOrigin(0.5, V_FOOT).setTintFill(0x0c1a30).setAlpha(0.3).setVisible(false), ring: img('ring').setTint(hex(c.color)).setVisible(false).setScale(0.62),
      car: this.add.image(0, 0, 'shadow').setVisible(false).setOrigin(0.5, V_FOOT).setScale(V_SPRITE), body: this.add.image(0, 0, 'shadow').setOrigin(0.5, FOOT).setScale(SPRITE_SCALE).setVisible(false), dir: -1,
      tag: img('bubble', TOP).setVisible(false), tagKey: '', small: true, tagW: 0, tagUp: 0, tagGoal: 0, barBg: this.add.rectangle(0, 0, 10, 4, 0x0a1214, 0.75).setOrigin(0, 0.5).setDepth(TOP + 1), bar: this.add.rectangle(0, 0, 10, 4, 0x35c46a).setOrigin(0, 0.5).setDepth(TOP + 2),
      bubbleBg: img('bubble', TOP + 3).setVisible(false).setOrigin(0.5, 1).setScale(0.8), bubble: img('bubble', TOP + 4).setVisible(false), task: this.add.graphics().setDepth(TOP + 4),
      frame: Math.random() * 4, pose: 'idle', lastBalance: 100, lastAct: '', hop: 0, puff: 0, home: 0,
    };
  }
  private tag(a: Actor, id: number): void {
    const d = this.store.detail[id], c = CHARACTERS[id], name = d?.name ?? c.name, me = id === this.store.me, key = `${name}|${me}|${d?.human ? 1 : 0}|${a.small}`;
    if (a.tagKey === key && a.tag.visible) return;
    a.tagKey = key;
    if (a.small) { // In a crowd only the number stays, like a pin on a map
      a.tagW = 40;
      if (!this.textures.exists(`pin${id}`)) this.paintTex(`pin${id}`, 46, 56, (g) => {
        const body = () => { g.beginPath(); g.roundRect(4, 4, 38, 38, 12); }, q = g.createLinearGradient(0, 4, 0, 42); q.addColorStop(0, shade(c.color, 0.28)); q.addColorStop(1, shade(c.color, -0.25));
        g.shadowColor = 'rgba(6,12,24,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = q; body(); g.fill(); g.shadowColor = 'transparent';
        g.fillStyle = shade(c.color, -0.25); g.beginPath(); g.moveTo(17, 41); g.lineTo(23, 50); g.lineTo(29, 41); g.fill();
        g.lineWidth = 1.8; g.strokeStyle = 'rgba(255,248,226,.7)'; body(); g.stroke();
        g.font = '22px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(20,18,30,.72)'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeText(String(id + 1), 23, 20.5); g.fillText(String(id + 1), 23, 20.5);
      });
      a.tag.setTexture(`pin${id}`).setVisible(true);
      return;
    }
    const font = '700 26px "Barlow Condensed", sans-serif';
    const m = document.createElement('canvas').getContext('2d')!; m.font = font;
    const w = Math.ceil(m.measureText(name).width) + 62;
    a.tagW = w;
    this.paintTex(`tag${id}`, w + 6, 56, (g) => {
      const body = () => { g.beginPath(); g.roundRect(4, 4, w - 2, 38, 11); }, q = g.createLinearGradient(0, 4, 0, 42);
      q.addColorStop(0, me ? '#fffaf0' : '#22383c'); q.addColorStop(1, me ? '#ffe3ae' : '#101d20');
      g.shadowColor = 'rgba(6,12,24,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = q; body(); g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = q; g.beginPath(); g.moveTo(w / 2 - 6, 41); g.lineTo(w / 2 + 2, 51); g.lineTo(w / 2 + 10, 41); g.fill();
      g.save(); body(); g.clip(); const n = g.createLinearGradient(0, 4, 0, 42); n.addColorStop(0, shade(c.color, 0.25)); n.addColorStop(1, shade(c.color, -0.22)); g.fillStyle = n; g.beginPath(); g.moveTo(4, 4); g.lineTo(42, 4); g.lineTo(33, 42); g.lineTo(4, 42); g.fill(); g.restore();
      g.lineWidth = d?.human ? 3 : 1.6; g.strokeStyle = d?.human ? '#ff7a2f' : 'rgba(255,244,214,.34)'; body(); g.stroke();
      g.font = '22px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(20,18,30,.7)'; g.lineWidth = 3.5; g.strokeText(String(id + 1), 20.5, 23); g.fillText(String(id + 1), 20.5, 23);
      g.font = font; g.textAlign = 'left'; g.fillStyle = me ? '#1b1a26' : '#fff4dc'; g.fillText(name, 45, 20.5);
    });
    a.tag.setTexture(`tag${id}`).setVisible(true);
  }

  // --- Input -----------------------------------------------------------------------------------
  private onMove(p: Phaser.Input.Pointer): void {
    const d = this.drag;
    if (!d || !p.isDown) { this.hover(p); return; }
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 7) return;
    if (!d.moved) { d.moved = true; this.store.ui({ follow: null, director: false, focus: null }); }
    this.cx -= (p.x - p.prevPosition.x) / this.zoomNow; this.cy -= (p.y - p.prevPosition.y) / this.zoomNow;
  }
  private hover(p: Phaser.Input.Pointer): void {
    const s = this.signAt(p);
    const e = s?.edge ?? null;
    if (e !== this.store.hoverEdge) this.store.ui({ hoverEdge: e });
    this.input.setDefaultCursor(s || this.racerAt(p) !== null ? 'pointer' : 'grab');
  }
  private signAt(p: Phaser.Input.Pointer): Sign | null {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return this.signs.find((s) => { const k = s.box.scale; return Math.abs(w.x - s.box.x) < s.bg.width * 0.5 * k && Math.abs(w.y - s.box.y) < s.bg.height * 0.5 * k; }) ?? null;
  }
  private racerAt(p: Phaser.Input.Pointer): number | null {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    let best: number | null = null, d = 46 / Math.min(1.2, this.zoomNow);
    this.store.rows.forEach((r, i) => { const q = Math.hypot(r.x * PX - w.x, r.y * PX - 28 - w.y); if (q < d) { d = q; best = i; } });
    return best;
  }
  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.drag; this.drag = null;
    if (!d || d.moved) return;
    const s = this.signAt(p);
    if (s && this.store.inControl && this.store.self?.junction?.routes.some((r) => r.edge === s.edge)) { this.store.send({ t: 'route', edge: s.edge }); return; }
    const r = this.racerAt(p);
    if (r !== null) this.store.select(r);
  }

  // --- News and effects ---------------------------------------------------------------------------
  private onScreen(x: number, y: number): boolean { const v = this.cameras.main.worldView; return x > v.x - 100 && x < v.right + 100 && y > v.y - 100 && y < v.bottom + 100; }
  private news(e: FeedEvent): void {
    const r = this.store.rows[e.racer];
    if (e.kind === 'finish' && e.racer >= 0) { const f = this.store.map.nodes[this.store.map.finish]; this.cannons(f.x, f.y, 5.5); }
    if (!r || !this.iconsReady || (this.store.session?.dev?.speed ?? 1) > 6) return;
    if (this.onScreen(r.x * PX, r.y * PX)) this.float(r.x, r.y - 5.4, FEED_GLYPH[e.kind], CHARACTERS[e.racer].color);
  }
  /** Lightning was drawn. Whoever makes the sounds decides how long the thunder takes. */
  onThunder: (() => void) | null = null;
  /** What the picture shows, for the ears: its middle and half its width in metres, and how a racer is being drawn. */
  view(): View | null {
    if (!this.drawn) return null;
    return { x: this.cx / PX, y: this.cy / PX, span: this.scale.width / 2 / this.zoomNow / PX, frame: (i) => { const a = this.actors[i]; return a?.body.visible && !this.store.session?.dev?.paused ? { pose: a.pose, frame: a.frame } : null; } };
  }
  /** A firework bursts over the lighthouse, at a place given in metres. */
  firework(x: number, y: number): void {
    const n = settings.effects === 'reduced' ? 16 : 52, tint = [0xffd45e, 0xff7a5c, 0x7fd8ff, 0xb8f28a, 0xf0a6ff][Math.floor(Math.random() * 5)];
    this.rockets.setParticleTint(tint); this.rockets.explode(n, x * PX, y * PX); this.rockets.setParticleTint(0xffffff); this.rockets.explode(Math.round(n / 3), x * PX, y * PX);
  }
  /** Paper streams from both sides, in three puffs, so that it fills the air instead of leaving one lump. */
  private cannons(x: number, y: number, half: number): void {
    for (let k = 0; k < 3; k++) this.time.delayedCall(k * 130, () => { for (const s of [-1, 1]) for (let q = 0; q < 14; q++) this.confetti.emitParticleAt((x + s * half + (Math.random() - 0.5) * 2.4) * PX, (y - 3 - Math.random() * 3) * PX, 1); });
  }
  private float(x: number, y: number, glyph: string, color: string, text?: string): void {
    if (this.floaters.length > 24) return;
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (text) parts.push(this.add.text(0, 0, text, { fontFamily: '"Lilita One", sans-serif', fontSize: '26px', color, stroke: '#1b1a26', strokeThickness: 6 }).setOrigin(0.5));
    else if (this.textures.exists(`gl-${glyph}`)) parts.push(this.add.circle(0, 0, 19, hex(color)).setStrokeStyle(3, 0x1b1a26), this.add.image(0, 0, `gl-${glyph}`).setScale(0.42));
    if (parts.length) this.floaters.push({ obj: this.add.container(x * PX, y * PX, parts).setDepth(TOP + 20), born: this.time.now, x, y });
  }

  private drawnAt = 0;
  // --- Frame ------------------------------------------------------------------------------------------
  update(time: number, ms: number): void {
    // On a computer that manages only a few pictures a second, places and camera go by the true time: fewer pictures, but nothing lags behind.
    const S = this.store, dt = Math.min(0.1, ms / 1000), gap = (time - this.drawnAt) / 1000, real = gap > 0.1 ? Math.min(0.5, gap) : dt; this.drawnAt = time;
    S.advance(real);
    if (!S.rows.length) return;
    this.director.update(S, time);
    this.camera(real);
    const cam = this.cameras.main;
    this.ground.update(cam.worldView, cam.zoom, time);
    if (S.world && S.world !== this.worldSeen) { this.worldSeen = S.world; this.syncWorld(); }
    this.showNear(cam.worldView);
    this.countdown();
    this.bakeBudget = 6;
    if (this.warm.length) this.warmUp();
    S.rows.forEach((r, i) => this.drawRacer(i, r, dt, time));
    this.dressing.update(cam.worldView, time, cam.zoom > 0.34);
    this.journey.update(cam.worldView, time, dt, this.iconsReady);
    this.wildlife.update(cam.worldView, S.session?.dev?.paused ? 0 : dt, cam.zoom > 0.34);
    this.arrangeTags(dt);
    this.tracks.update(time);
    this.pickupsAndObstacles(time);
    this.combats(time, dt);
    this.junction(time);
    this.ambient(time, dt);
    for (const f of [...this.floaters]) { const a = (time - f.born) / 1500; if (a >= 1) { f.obj.destroy(); this.floaters.splice(this.floaters.indexOf(f), 1); } else f.obj.setPosition(f.x * PX, (f.y - a * 3.4) * PX).setAlpha(a > 0.65 ? (1 - a) / 0.35 : 1).setScale((a < 0.12 ? 0.5 + a * 5 : 1.1 - Math.min(0.1, (a - 0.12))) / Math.max(0.55, Math.min(1.2, cam.zoom))); }
    this.marks(time);
    if (time - this.debugAt > 200) { this.debugAt = time; this.debugDraw(); }
    this.prepare();
    this.sky.draw(S, cam.worldView, cam.zoom, this.scale.width, this.scale.height, dt, time);
    this.drawn++;
  }

  /** Moves the followed racer up the screen while a decision card covers the lower part. */
  private lift = 0;
  private panX = 0; private panY = 0;
  private leadX = 0;
  private leadY = 0;
  private camera(dt: number): void {
    const S = this.store, cam = this.cameras.main;
    const card = S.inControl && S.follow === S.me && S.self && (S.self.junction || S.self.obstacle || S.self.building || S.self.combat !== null || S.self.j?.card?.talking);
    this.lift += ((card ? this.scale.height * 0.15 : 0) - this.lift) * (1 - Math.exp(-dt * 3));
    const v = S.follow !== null ? S.rows[S.follow] : null;
    let tx = this.cx, ty = this.cy, rate = 5, wide = 1;
    if (S.focus) { tx = S.focus.x * PX; ty = S.focus.y * PX; }
    else if (v) {
      // The view leans ahead of whoever is moving, and catches up gently when they stop or turn.
      const lead = Math.min(9, v.speed * 0.6), k = 1 - Math.exp(-dt * 1.7);
      const way = v.back ? -0.4 : 1;
      this.leadX += (Math.cos(v.head) * lead * way - this.leadX) * k; this.leadY += (Math.sin(v.head) * lead * 0.8 * way - this.leadY) * k;
      tx = (v.x + this.leadX) * PX; ty = (v.y + this.leadY) * PX - 18 + this.lift / this.zoomNow; rate = 7;
      const fin = S.map.nodes[S.map.finish];
      const st = S.map.nodes[S.map.start];
      if (S.renderT < 9 && r0(S, v.edge)) {
        // All fifteen on the line first, then over to the player. The view stays in the middle of the road until the field has stretched.
        const e = Phaser.Math.Clamp((-S.renderT - 0.2) / 1.7, 0, 1), q = e * e * (3 - 2 * e), m = Phaser.Math.Clamp((9 - S.renderT) / 5, 0, 1), mid = m * m * (3 - 2 * m);
        const H = this.scale.height, own = v.y * PX;
        tx += ((st.x + 7.5) * PX - tx) * q; ty += ((st.y - 1.5) * PX - ty) * mid;
        // Whoever starts in an outer lane must not end up under the messages at the top or the bar at the bottom.
        ty = Phaser.Math.Clamp(ty, own - H * 0.33 / this.zoomNow, own + H * 0.15 / this.zoomNow);
        wide = Math.min(1, (H * 0.54) / (24 * PX) / S.zoom) * mid + (1 - mid); if (S.phase === 'countdown') rate = 9;
      }
      else if (v.remaining < 130) { const q = 1 - v.remaining / 130; tx += (fin.x * PX - tx) * q * 0.4; ty += ((fin.y - 9) * PX - ty) * q * 0.5; wide = 1 - q * 0.16; }
    }
    if (S.watching && S.follow === null) {
      // An observer pushes the camera over the island, faster the further away it is.
      const go = 900 / this.zoomNow, q = 1 - Math.exp(-dt * 9), l = Math.hypot(S.pan.x, S.pan.y) || 1;
      this.panX += ((S.pan.x / l) * go - this.panX) * q; this.panY += ((-S.pan.y / l) * go - this.panY) * q;
      this.cx += this.panX * dt; this.cy += this.panY * dt; tx = this.cx; ty = this.cy;
    } else this.panX = this.panY = 0;
    // Long jumps are cuts, like on television, instead of a flight across the island.
    if ((v || S.focus) && Math.hypot(tx - this.cx, ty - this.cy) > 1500 / Math.min(1, this.zoomNow)) { this.cx = tx; this.cy = ty; this.sky.cut(); }
    if (!this.drag?.moved) { const k = 1 - Math.exp(-dt * rate); this.cx += (tx - this.cx) * k; this.cy += (ty - this.cy) * k; }
    // Fast vehicles get a wider view, a fight a closer one.
    const close = v && !S.focus && v.act === 'fighting' ? 1.12 : 1;
    const goal = S.zoom * wide * close * (v && !S.focus ? 1 - Math.min(0.22, Math.max(0, v.speed - 7) * 0.014) : 1);
    this.zoomNow += (goal - this.zoomNow) * (1 - Math.exp(-dt * (S.phase === 'countdown' ? 9 : close > 1 ? 2.6 : 4.4)));
    this.punch *= Math.exp(-dt * 7);
    this.cx = Phaser.Math.Clamp(this.cx, 0, S.map.width * PX); this.cy = Phaser.Math.Clamp(this.cy, 0, S.map.height * PX);
    cam.setZoom(this.zoomNow * (1 + this.punch * 0.05));
    cam.centerOn(this.cx, this.cy);
    cam.preRender();
  }

  private countdown(): void {
    const S = this.store;
    if (this.lastPhase === 'countdown' && S.phase === 'racing') { this.punch = 1; this.cameras.main.shake(180, 0.002); const st = S.map.nodes[S.map.start]; this.cannons(st.x + 5, st.y - 2, 9); }
    this.lastPhase = S.phase;
  }

  private drawRacer(i: number, r: RowView, dt: number, time: number): void {
    const S = this.store, a = this.actors[i], act = r.act;
    // Whoever has rung the bell steps aside: the finishers gather in a half circle in front of the lighthouse.
    const home = act === 'finished' ? Math.min(1, a.home + dt * 0.7) : 0, turn = 0.35 + ((r.rank * 5) % 15) * 0.17, far = home * home * (3 - 2 * home) * (r.rank === 1 ? 0 : 3 + (r.rank % 3) * 1.6); a.home = home;
    // At the start they stand in three rows, which close up over the first metres.
    const back = !r0(S, r.edge) || S.phase === 'finished' ? 0 : gridRow(i) * Math.max(0, 1 - r.s / 16);
    const x = (r.x - r.tx * back + Math.cos(turn) * far * 1.35) * PX, y = (r.y + Math.sin(turn) * far) * PX;
    const visible = this.onScreen(x, y);
    const speed = (S.session?.dev?.paused ? 0 : 1) * Math.min(3, S.session?.dev?.speed ?? 1);
    if (!visible) { if (i === S.me) this.pointer.setVisible(false); for (const o of [a.body, a.shadow, a.cast, a.carCast, a.car, a.ring, a.tag, a.bar, a.barBg, a.bubble, a.bubbleBg]) o.setVisible(false); a.task.clear(); a.lastBalance = r.balance; a.tagKey = ''; return; }
    const zoom = this.cameras.main.zoom, ui = 1 / Phaser.Math.Clamp(zoom, 0.32, 1.25), ang = r.head;
    const d = S.detail[i], veh = d?.vehicle && (d.vehicle.passengers.includes(i) || MOVING.has(act) || act === 'stranded' || act === 'repairing' || act === 'choosing' || act === 'ready') ? d.vehicle : null;
    const passenger = d?.ride != null;
    let pose: Pose = POSE_OF[act] ?? 'idle';
    const onCar = !!veh && act !== 'repairing' && act !== 'running' && act !== 'walking' && act !== 'sprinting';
    if (['run', 'walk', 'sprint'].includes(pose)) pose = gaitOf(r.speed, act); else if (pose === 'stairs' && r.speed < 0.25) pose = 'idle';
    // Somebody who only stopped for a moment stands there breathing, and does not scratch their head.
    const paused = act === 'choosing' && d?.label === 'Standing still'; if (paused) pose = 'idle';
    if (S.phase === 'countdown') pose = waitingPose(i);
    if (onCar && veh) pose = RIDE[veh.type] ?? 'sit'; else if (pose === 'ride') pose = gaitOf(r.speed, act);
    // Walking backwards is the same walk, played the other way round.
    a.frame = (a.frame + dt * cadenceOf(pose, r.speed) * speed * (r.back && !onCar ? -1 : 1) + 1000) % 1000; a.pose = pose;
    let dir = this.heading(ang, DIRS);
    // A small dead zone keeps racers from flickering between two directions on a bend.
    if (a.dir >= 0 && dir !== a.dir) { const off = Math.abs(Math.atan2(Math.sin(ang - (a.dir / DIRS) * Math.PI * 2), Math.cos(ang - (a.dir / DIRS) * Math.PI * 2))); if (off < 0.27) dir = a.dir; }
    if (act === 'finished') dir = 4;
    a.dir = dir;
    a.hop = this.journey.hop(i, act, dt);
    const bob = 0;

    let bx = x, by = y, depth = y, showBody = true, parked = false;
    const vd = this.heading(ang, V_DIRS);
    if (onCar && veh) {
      const seat = SEAT[veh.type], k = vehicleScale(veh.type);
      if (!passenger) {
        a.car.setVisible(true).setTexture(this.carSheet(veh.type, vd)).setPosition(x, y + (r.speed > 1 ? Math.sin(time * 0.03 + i) * 0.7 : 0)).setDepth(depth);
        if (veh.fault && time - a.puff > 260) { a.puff = time; this.smoke.emitParticleAt(x, y - 16); }
      } else a.car.setVisible(false);
      if (seat) { const f = passenger ? -7 : 0; bx = x + Math.cos(ang) * f * k; by = y + Math.sin(ang) * f * k * 0.62; depth = y + 0.5 - (passenger ? 0.8 : 0); } else showBody = false;
    } else {
      // Drivers who stop to rest, fight, shop or fix something leave their vehicle standing right behind them.
      const own = d && d.vehicle && !passenger && d.finish === null && !MOVING.has(act) && act !== 'swimming' && act !== 'climbing' ? d.vehicle : null;
      parked = !!own;
      if (own) { const px = x - r.tx * 64, py = y - r.ty * 52 - 6; a.car.setVisible(true).setTexture(this.carSheet(own.type, vd)).setPosition(px, py).setDepth(py); } else a.car.setVisible(false);
    }
    if (act === 'swimming') by += Math.sin(time * 0.004 + i) * 2;
    const key = this.sheet(i, pose, dir, a.body.texture.key === 'shadow'), frame = Math.floor(a.frame) % POSE_FRAMES[pose];
    if (key) a.body.setTexture(key, frame); else if (a.body.texture.key === 'shadow') showBody = false;
    a.body.setVisible(showBody).setPosition(bx + bob, by - a.hop).setDepth(depth + 0.6);
    // The low sun in the west lays everybody's own outline on the ground beside them.
    const sun = Math.max(0, 1 - darkness(S.t) * 1.3) * (S.weather.id === 'clear' || S.weather.id === 'heat' || S.weather.id === 'wind' ? 1 : 0.4), wet = act === 'swimming';
    a.shadow.setPosition(x + (showBody ? 0 : 4), y).setDepth(y - 1.5).setVisible(!wet).setScale(onCar ? (showBody ? 1.25 : 2.5) : 0.85, onCar && !showBody ? 1.7 : 0.9).setAlpha(0.75);
    a.cast.setVisible(showBody && !wet && sun > 0.05 && a.body.texture.key !== 'shadow').setTexture(a.body.texture.key, a.body.frame.name).setPosition(bx + 1, by - 1).setDepth(y - 1.4).setRotation(1.86).setScale(SPRITE_SCALE * 0.42, SPRITE_SCALE * 0.72).setAlpha(0.3 * sun);
    a.carCast.setVisible((a.car.visible && sun > 0.05) && (parked || onCar)); if (a.carCast.visible) a.carCast.setTexture(a.car.texture.key).setPosition(a.car.x + 13, a.car.y + 5).setDepth(a.car.y - 1.3).setScale(V_SPRITE * 1.02, V_SPRITE * 0.94).setAlpha(0.3 * sun);

    // Ground effects
    const terrain = S.map.edges[r.edge]?.terrain;
    if (r.speed > 2.5 && speed > 0 && time - a.puff > (onCar ? 70 : 170)) {
      a.puff = time;
      if (terrain === 'snow') this.snow.emitParticleAt(x - r.tx * 12, y - 2, 2);
      else if (terrain !== 'asphalt' && terrain !== 'cobble' && terrain !== 'cave' && act !== 'swimming') { this.dust.setParticleTint(hex(ROAD[terrain].fill)); this.dust.emitParticleAt(x - r.tx * (onCar ? 34 : 10), y - 1, onCar && !showBody ? 2 : 1); }
      else if (S.weather.id === 'rain' || S.weather.id === 'storm') this.splash.emitParticleAt(x - r.tx * 8, y, onCar ? 5 : 3);
    }
    if (wet && speed > 0 && time - a.puff > 260) { a.puff = time; this.splash.emitParticleAt(x + r.tx * 14, y - 4, 2); this.wake(x - r.tx * 8, y - r.ty * 6, time); }
    if (terrain && !wet && r.speed > 0.6 && act !== 'climbing' && speed > 0) this.tracks.step(i, x, y, ang, terrain, onCar, time);

    // Selection ring, name plate, energy and activity
    const sel = i === S.me || i === S.selected || i === S.follow;
    a.ring.setVisible(sel).setPosition(x, y).setDepth(y - 2).setScale((onCar ? (showBody ? 0.72 : 1.05) : 0.46) + Math.sin(time * 0.005) * 0.02).setAlpha(i === S.me ? 1 : 0.75);
    if (i === S.me) {
      // A small arrow at the feet shows which way the racer turns, gold while a direction is held.
      const { x: hx, y: hy } = input.direction, on = S.inControl && S.phase === 'racing' && !home && (hx !== 0 || hy !== 0 || r.speed > 0.5) && act !== 'fighting', far2 = onCar && !showBody ? 66 : onCar ? 46 : 31, to = r.back ? ang + Math.PI : ang;
      this.pointer.setVisible(on).setPosition(x + Math.cos(to) * far2, y + Math.sin(to) * far2 * 0.64).setRotation(Math.atan2(Math.sin(to) * 0.64, Math.cos(to))).setDepth(y - 1.9).setTint(hx || hy ? 0xffd24a : 0xffffff).setAlpha(hx || hy ? 1 : 0.6);
    }
    const top = by - (showBody ? (act === 'resting' || act === 'swimming' ? 52 : 78) : 66) - a.hop;
    const names = settings.names && (zoom > 0.3 || sel);
    if (names) { this.tag(a, i); a.tag.setPosition(x, top).setScale(0.62 * ui).setVisible(true).setDepth(TOP + (sel ? 0.5 : 0) + y * 1e-6); } else { a.tag.setVisible(false); a.tagKey = ''; }
    a.barBg.setVisible(false); a.bar.setVisible(false);
    const icon = !a.small && !paused && !QUIET.has(act) && this.textures.exists(`gl-${act}`);
    a.bubble.setVisible(icon); a.bubbleBg.setVisible(icon);
    a.task.clear();
    if (icon) {
      const h = top - (names ? 31 : 4) * ui - a.tagUp + Math.sin(time * 0.004 + i) * 2;
      a.bubbleBg.setPosition(x, h).setScale(0.72 * ui); a.bubble.setTexture(`gl-${act}`).setPosition(x, h - 28 * ui).setScale(0.44 * ui);
      if (r.task >= 0) { a.task.lineStyle(5 * ui, 0xff7a2f, 1); a.task.beginPath(); a.task.arc(x, h - 28 * ui, 24 * ui, -Math.PI / 2, -Math.PI / 2 + r.task * Math.PI * 2); a.task.strokePath(); }
    }

    // Hits taken in a fight
    const lost = a.lastBalance - r.balance;
    if (lost > 1.5 && act === 'fighting') { this.float(r.x + 2.6, r.y - 2.6, '', '#ff5a4a', `-${Math.round(lost)}`); this.sparks.explode(9, x + r.tx * 14, y - 40); if (sel) { this.punch = Math.max(this.punch, 0.8); if (i === S.me) this.cameras.main.shake(110, 0.003); } }
    a.lastBalance = r.balance;
  }

  private wake(x: number, y: number, time: number): void { const w = this.wakes[this.wakeAt]; this.wakeAt = (this.wakeAt + 1) % this.wakes.length; w.born = time; w.img.setPosition(x, y).setVisible(true); }
  /** Name plates of racers side by side are stacked instead of lying on top of each other; the least important ones give way. */
  private arrangeTags(dt: number): void {
    const S = this.store, zoom = this.cameras.main.zoom, ui = 1 / Phaser.Math.Clamp(zoom, 0.32, 1.25), H = 28 * ui, placed: { x: number; y: number; w: number }[] = [];
    const weight = (i: number) => (i === S.me ? 0 : i === S.follow ? 1 : i === S.selected ? 2 : 3 + S.rows[i].rank);
    const order = this.actors.map((_, i) => i).filter((i) => this.actors[i].tag.visible).sort((a, b) => weight(a) - weight(b));
    if (S.phase === 'countdown') for (const i of [...order]) if (weight(i) >= 3) { this.actors[i].tag.setVisible(false); this.actors[i].tagKey = ''; order.splice(order.indexOf(i), 1); }
    // Names stand on each other's heads in a pack, so there everybody but the chosen racers wears a number only.
    for (const i of order) { const a = this.actors[i], p = a.body, near = weight(i) < 3 ? 0 : order.reduce((n, j) => n + (j !== i && Math.abs(this.actors[j].body.x - p.x) < 74 * ui && Math.abs(this.actors[j].body.y - p.y) < 46 * ui ? 1 : 0), 0); a.small = near > (a.small ? 1 : 2); }
    for (const i of order) {
      const a = this.actors[i], w = a.tagW * 0.62 * ui, x = a.tag.x; let up = 0;
      for (let k = 0; k < 14; k++) { const y = a.tag.y - up, hit = placed.find((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && Math.abs(q.y - y) < H); if (!hit) break; up = a.tag.y - hit.y + H + 0.5; }
      placed.push({ x, y: a.tag.y - up, w }); a.tagGoal = up;
      a.tagUp += (a.tagGoal - a.tagUp) * (1 - Math.exp(-dt * 10));
      a.tag.setY(a.tag.y - a.tagUp);
      if (settings.bars) { const e = S.rows[i].energy, x0 = x - w / 2 + (a.small ? 4 : 27) * ui, L = w - (a.small ? 8 : 33) * ui, y = a.tag.y + 5 * ui; a.barBg.setDepth(a.tag.depth + 3e-7); a.bar.setDepth(a.tag.depth + 6e-7); a.barBg.setVisible(true).setPosition(x0, y).setSize(L, 3.4 * ui); a.bar.setVisible(true).setPosition(x0, y).setSize(Math.max(0.5, L * (e / 100)), 3.4 * ui).setFillStyle(e > 60 ? 0x4fd07a : e > 30 ? 0xffc42e : 0xff5a4a); }
    }
  }

  /** Create and remove the things that lie around the island. */
  private syncWorld(): void {
    const W = this.store.world!, M = this.store.map;
    this.journey.sync(W);
    const seen = new Set<number>();
    for (const o of W.obs) {
      if (o.cleared) continue;
      seen.add(o.id);
      if (this.obs.has(o.id)) continue;
      const p = poseAt(M.edges[o.edge], o.s), flat = FLAT.has(o.type);
      const img = this.prop(`o-${o.type}`, obstacleProp(o.type), p.x, p.y + (flat ? 0 : 1.4), flat ? -5e6 + p.y : undefined);
      const fit = Phaser.Math.Clamp((M.edges[o.edge].half * 2.5 * PX) / img.displayWidth, 0.85, 1.45);
      img.setScale(img.scale * fit);
      this.obs.set(o.id, img);
    }
    for (const [id, img] of this.obs) if (!seen.has(id)) { this.obs.delete(id); this.tweens.add({ targets: img, alpha: 0, scale: img.scale * 0.8, duration: 700, onComplete: () => img.destroy() }); if (this.onScreen(img.x, img.y)) this.dust.setParticleTint(0xd8c7a0).explode(16, img.x, img.y); }

    if (this.iconsReady) {
      const live = new Set<number>();
      for (const k of W.picks) {
        live.add(k.id);
        if (this.picks.has(k.id)) continue;
        const p = worldPos(M.edges[k.edge], k.s, k.lat), def = ITEMS[k.item];
        const glow = this.add.image(p.x * PX, p.y * PX, 'glow').setTint(hex(RARITY_COLOR[def.rarity])).setDepth(p.y * PX - 3).setScale(0.55, 0.36);
        const img = this.add.image(p.x * PX, p.y * PX, `it-${def.icon}`).setOrigin(0.5, 0.9).setScale(k.drop ? 0.78 : 0.56).setDepth(p.y * PX);
        this.picks.set(k.id, { img, glow, phase: k.id });
      }
      for (const [id, q] of this.picks) if (!live.has(id)) { this.picks.delete(id); q.glow.destroy(); this.tweens.add({ targets: q.img, y: q.img.y - 60, alpha: 0, duration: 420, onComplete: () => q.img.destroy() }); }
    }
    const cars = new Set<number>();
    for (const v of W.vehs) {
      cars.add(v.id);
      const n = v.node >= 0 ? M.nodes[v.node] : null, e = n ? M.edges[n.out[0] ?? n.in[0]] : M.edges[v.edge];
      let x: number, y: number;
      if (n) { const k = v.id % 6; x = n.x - 9 + (k % 3) * 7.4; y = n.y + 12 + Math.floor(k / 3) * 5.4; } else { const p = worldPos(e, v.s, v.lat || e.half - 1.4); x = p.x; y = p.y; }
      let q = this.vehs.get(v.id);
      if (!q) { const tex = 'shadow'; q = { bare: { type: v.type, dir: (v.id * 5) % V_DIRS }, img: this.add.image(0, 0, tex).setVisible(false).setOrigin(0.5, V_FOOT).setScale(V_SPRITE), cast: this.add.image(0, 0, tex).setVisible(false).setOrigin(0.5, V_FOOT).setScale(V_SPRITE * 1.02, V_SPRITE * 0.94).setTintFill(0x0c1a30).setAlpha(0.28), fault: null }; this.vehs.set(v.id, q); }
      q.img.setPosition(x * PX, y * PX).setDepth(y * PX - 4); q.cast.setPosition(x * PX + 11, y * PX + 4).setDepth(y * PX - 6);
      if (v.fault && !q.fault && this.iconsReady) q.fault = this.add.image(0, 0, 'gl-repairing').setDepth(TOP - 30).setScale(0.5).setTintFill(0xff5a4a);
      if (!v.fault && q.fault) { q.fault.destroy(); q.fault = null; }
      q.fault?.setPosition(x * PX, y * PX - 52);
    }
    for (const [id, q] of this.vehs) if (!cars.has(id)) { q.img.destroy(); q.cast.destroy(); q.fault?.destroy(); this.vehs.delete(id); }

    const closed = new Set(W.closed.map((c) => c.edge));
    for (const e of closed) if (!this.barriers.has(e)) { const p = poseAt(M.edges[e], Math.min(16, M.edges[e].length / 3)); this.barriers.set(e, this.prop('o-construction', obstacleProp('construction'), p.x, p.y)); }
    for (const [e, img] of this.barriers) if (!closed.has(e)) { img.destroy(); this.barriers.delete(e); }

    // Trails found by the player or opened for everybody
    this.trails.clear();
    const known = new Set([...(this.store.self?.known ?? []), ...W.trails.map((q) => q.edge)]);
    for (const id of known) this.dashes(this.trails, M.edges[id], 0, M.edges[id].length, 0xb08a4a, 0.85, 9);
  }
  private dashes(g: Phaser.GameObjects.Graphics, e: MapEdge, from: number, to: number, color: number, alpha: number, width: number): void {
    g.lineStyle(width, color, alpha);
    for (let s = from; s < to - 1; s += 3.4) { const a = poseAt(e, s), b = poseAt(e, Math.min(to, s + 1.9)); g.lineBetween(a.x * PX, a.y * PX, b.x * PX, b.y * PX); }
  }

  private pickupsAndObstacles(time: number): void {
    const v = this.cameras.main.worldView, S = this.store;
    // Whoever the camera follows must never disappear behind something big: it turns into glass.
    const who = S.follow ?? S.me, me = who !== null ? this.actors[who]?.body : null;
    for (const o of this.obs.values()) {
      if (o.x < v.x - 400 || o.x > v.right + 400) continue;
      const b = me?.visible && o.depth > me.depth ? o.getBounds() : null, hides = !!b && me!.x > b.x + 6 && me!.x < b.right - 6 && me!.y - 20 > b.y + b.height * 0.24 && me!.y - 44 < b.bottom; // the head and chest are covered, not just the feet
      o.alpha += ((hides ? 0.5 : 1) - o.alpha) * 0.16;
    }
    // Hundreds of things lie around the island. Only those in view are drawn and animated.
    for (const q of this.picks.values()) {
      const on = q.img.x > v.x - 80 && q.img.x < v.right + 80 && q.glow.y > v.y - 80 && q.glow.y < v.bottom + 80;
      if (q.img.visible !== on) { q.img.setVisible(on); q.glow.setVisible(on); }
      if (on) { q.img.y = q.glow.y - 5 - Math.abs(Math.sin(time * 0.003 + q.phase)) * 9; q.glow.alpha = 0.55 + Math.sin(time * 0.005 + q.phase) * 0.25; }
    }
  }

  private combats(time: number, dt: number): void {
    const live = new Set<number>();
    for (const c of this.store.combats) {
      live.add(c.id);
      let f = this.fights.get(c.id);
      if (!f) {
        f = { burst: this.add.image(0, 0, 'burst').setDepth(TOP - 10).setBlendMode(Phaser.BlendModes.ADD), wave: this.add.image(0, 0, 'wave').setDepth(-6.1e6).setTint(0xfff0c8), npc: [], dust: 0, was: 0 };
        for (let k = 0; k < Math.min(3, c.npc?.count ?? 0); k++) f.npc.push(this.add.image(0, 0, 'shadow').setOrigin(0.5, FOOT).setScale(SPRITE_SCALE));
        this.fights.set(c.id, f);
      }
      const x = c.x * PX, y = c.y * PX;
      // The clash flashes when a round is resolved, then a ring of dust runs outwards.
      const hit = Math.max(0, 1 - Math.abs(c.next < 0.35 ? c.next / 0.35 : 1)), ring = (time * 0.0014 + c.id) % 1;
      if (hit > 0.5 && f.was <= 0.5) { this.sparks.explode(12, x + 28, y - 38); this.dust.setParticleTint(0xe6d7b4).explode(7, x + 26, y + 2); if (this.onScreen(x, y)) this.punch = Math.max(this.punch, 0.5); }
      f.was = hit;
      f.burst.setPosition(x + 28, y - 40).setAlpha(hit).setScale(0.3 + hit * 0.42).setRotation(c.id + Math.floor(time / 90) * 0.7);
      f.wave.setPosition(x + 26, y).setScale(0.35 + ring * 0.65).setAlpha((1 - ring) * 0.5);
      f.npc.forEach((n, k) => { const key = this.sheet(100 + k, 'fight', 8); if (key) n.setTexture(key, Math.floor(time / 90 + k * 3) % POSE_FRAMES.fight); n.setPosition(x + 62 + k * 18, y - 14 + k * 24).setDepth(y - 14 + k * 24); });
      f.dust += dt;
      if (f.dust > 0.14) { f.dust = 0; this.dust.setParticleTint(0xe6d7b4); this.dust.emitParticleAt(x + 30 + Math.random() * 30 - 15, y + 4, 1); }
    }
    for (const [id, f] of this.fights) if (!live.has(id)) { f.burst.destroy(); f.wave.destroy(); f.npc.forEach((n) => n.destroy()); this.fights.delete(id); }
  }

  /** Signposts for every exit of the junction ahead of the racer the camera follows. */
  private junction(time: number): void {
    const S = this.store, M = S.map;
    const who = S.watching ? S.follow : S.me;
    let node = -1;
    if (who !== null && settings.signs && S.phase === 'racing') {
      const r = S.rows[who], d = S.detail[who], e = M.edges[r.edge];
      if (d && d.finish === null && e) {
        if (d.atNode !== null) node = d.atNode;
        // The first directional signs appear about twenty seconds into the race.
        else if (e.from === M.start ? S.t >= 20 : e.length - r.s < 120) node = e.to;
      }
    }
    const n = node >= 0 ? M.nodes[node] : null;
    const closed = new Set(S.world?.closed.map((c) => c.edge));
    const known = new Set([...(S.self?.known ?? []), ...(S.world?.trails.map((q) => q.edge) ?? [])]);
    const exits = n ? n.out.filter((e) => !M.edges[e].hidden || known.has(e)) : [];
    const chosen = who !== null ? S.detail[who]?.next ?? S.self?.junction?.chosen ?? null : null;
    // The road that the keys held right now stand for, and the directions on the signs. Only the player at the controls has them.
    const turns = who === S.me && S.inControl ? routesOf(S) : [], lean = chosen === null && turns.length ? leaning(S) : null;
    const keysAt = (e: number) => { const t = turns.find((q) => q.edge === e); return t && t.slot !== null ? turnKeys(S, t.slot) : null; };
    this.flash(who, node, chosen, time);
    const key = `${node}|${exits.map((e) => `${e}${closed.has(e) ? 'x' : ''}${keysAt(e)?.keys.join('') ?? ''}`).join()}|${chosen}|${S.hoverEdge}|${lean}`;
    if (key !== this.signKey) {
      const fresh = node !== this.signNode; if (fresh) this.signPull = 0;
      this.signKey = key; this.signNode = node;
      this.signs.forEach((s) => s.box.destroy());
      this.signs = exits.map((e, i) => this.sign(M.edges[e], i, closed.has(e), e === chosen, e === S.hoverEdge || e === lean, keysAt(e)));
      if (fresh) this.signs.forEach((s) => { s.box.setAlpha(0); this.tweens.add({ targets: s.box, alpha: 1, duration: 350 }); });
      this.path.clear();
      for (const e of exits) if (e === chosen || e === S.hoverEdge || e === lean) this.dashes(this.path, M.edges[e], 9, Math.min(M.edges[e].length, 80), e === chosen ? 0xff7a2f : e === lean ? 0xffd24a : 0xffffff, 0.85, 12);
    }
    if (!n) return;
    const cam = this.cameras.main, zoom = cam.zoom, ui = 1 / Phaser.Math.Clamp(zoom, 0.5, 1.2);
    const placed: { x: number; y: number }[] = [];
    const want = this.signs.map((s) => {
      const e = M.edges[s.edge];
      let at = 13 * ui, p = poseAt(e, at);
      for (let k = 0; k < 9 && placed.some((q) => Math.abs(q.x - p.x) * PX < 232 * ui && Math.abs(q.y - p.y) * PX < 62 * ui); k++) { at += 4 * ui; p = poseAt(e, Math.min(at, e.length - 2)); }
      placed.push({ x: p.x, y: p.y });
      return { s, x: p.x * PX + 60 * ui, y: p.y * PX };
    });
    // Once the junction is in view its signs move out from under the panels: a sign that is half covered says nothing.
    const v = cam.worldView, inView = n.x * PX > v.x - v.width * 0.1 && n.x * PX < v.right + v.width * 0.2 && n.y * PX > v.y && n.y * PX < v.bottom;
    const pull = inView ? 1 : 0; this.signPull += (pull - this.signPull) * (1 - Math.exp(-Math.min(100, this.game.loop.delta) * 0.004)); if (Math.abs(pull - this.signPull) < 0.02) this.signPull = pull;
    const free = this.freeScreen(time), k = Math.min(1, ((free.b - free.t) / want.length) / (70 * ui * zoom)), size = ui * 0.8 * (1 - (1 - Math.max(0.48, k)) * this.signPull), w = ((this.signs[0]?.bg.width ?? 300) - 8) * size * zoom / 2, h = 86 * size * zoom / 2;
    const spots = want.map((q) => ({ q, x: Phaser.Math.Clamp((q.x - v.x) * zoom, free.l + w, Math.max(free.l + w, free.r - w)), y: Phaser.Math.Clamp((q.y - v.y) * zoom, free.t + h, Math.max(free.t + h, free.b - h)) })).sort((a, b) => a.y - b.y);
    const stacked = (a: { x: number }, b: { x: number }) => Math.abs(a.x - b.x) < w * 2;
    for (let i = 1; i < spots.length; i++) for (let j = 0; j < i; j++) if (stacked(spots[i], spots[j])) spots[i].y = Math.max(spots[i].y, spots[j].y + h * 2);
    for (let i = spots.length - 1, floor = free.b - h; i >= 0; i--) { spots[i].y = Math.min(spots[i].y, floor); for (let j = i + 1; j < spots.length; j++) if (stacked(spots[i], spots[j])) spots[i].y = Math.min(spots[i].y, spots[j].y - h * 2); }
    for (const { q, x, y } of spots) { const p = this.signPull; q.s.box.setPosition(q.x + (v.x + x / zoom - q.x) * p, q.y + (v.y + y / zoom - q.y) * p + Math.sin(time * 0.003 + q.s.edge) * 2).setScale(size); }
  }
  private signPull = 0;
  private glow!: Phaser.GameObjects.Graphics;
  private lit: { edge: number; at: number } | null = null;
  private flashed = { edge: -1, chosen: -1 };
  /** The road just chosen lights up for a moment, whether it was chosen with keys, a number or a click. */
  private flash(who: number | null, node: number, chosen: number | null, time: number): void {
    const S = this.store, M = S.map, edge = who === null ? -1 : S.rows[who].edge, was = this.flashed;
    const taken = who === S.me && S.inControl ? (chosen !== null && chosen !== was.chosen ? chosen : edge !== was.edge && was.edge >= 0 && M.edges[edge]?.from === M.edges[was.edge].to && was.chosen !== edge ? edge : null) : null;
    if (taken !== null && M.nodes[M.edges[taken].from].out.length > 1) this.lit = { edge: taken, at: time };
    if (chosen !== null || node < 0 || edge !== was.edge) this.flashed = { edge, chosen: chosen ?? (edge !== was.edge ? -1 : was.chosen) };
    this.glow.clear();
    if (!this.lit) return;
    const a = (time - this.lit.at) / 900;
    if (a >= 1) { this.lit = null; return; }
    const e = M.edges[this.lit.edge], pts: Phaser.Math.Vector2[] = [], far = Math.min(e.length, 20 + a * 70);
    for (let s = 0; s <= far; s += 3) { const p = poseAt(e, s); pts.push(new Phaser.Math.Vector2(p.x * PX, p.y * PX)); }
    if (pts.length > 1) { this.glow.lineStyle(e.half * 2 * PX, 0xffd24a, 0.42 * (1 - a) ** 1.4); this.glow.strokePoints(pts); this.glow.lineStyle(e.half * PX, 0xfff3c0, 0.36 * (1 - a) ** 1.4); this.glow.strokePoints(pts); }
  }
  private free: Box = { l: 0, t: 0, r: 0, b: 0 };
  private freeAt = -1e9;
  /** The part of the screen that no panel covers. Each panel cuts off whichever side costs the least. */
  private freeScreen(time: number): Box {
    if (time - this.freeAt < 250) return this.free;
    this.freeAt = time;
    const host = this.game.canvas.getBoundingClientRect(), f: Box = { l: 8, t: 8, r: this.scale.width - 8, b: this.scale.height - 8 };
    const boxes = [...(this.game.canvas.closest('.race')?.querySelectorAll('.hud > :not(.sys) > *, .hud > .sys') ?? [])].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 20 && q.height > 20).sort((a, b) => b.width * b.height - a.width * a.height);
    for (const q of boxes) {
      const p: Box = { l: q.left - host.left - 8, t: q.top - host.top - 8, r: q.right - host.left + 8, b: q.bottom - host.top + 8 };
      if (p.l >= f.r || p.r <= f.l || p.t >= f.b || p.b <= f.t) continue;
      const cuts: Box[] = [{ ...f, l: p.r }, { ...f, r: p.l }, { ...f, t: p.b }, { ...f, b: p.t }], area = (c: Box) => Math.max(0, c.r - c.l) * Math.max(0, c.b - c.t);
      Object.assign(f, cuts.reduce((a, b) => (area(b) > area(a) ? b : a)));
    }
    return (this.free = f);
  }
  private sign(e: MapEdge, i: number, closed: boolean, chosen: boolean, hover: boolean, way: { keys: string[]; angle: number } | null): Sign {
    // Left of the board hangs a plate with the direction and the keys that take this road.
    const key = `sign${i}`, plate = way ? 58 : 0, W = 300, H = 92, name = e.name.replace(/^Route .: /, '');
    // A painted board in the colours of the race, with a picture of what the road is made of.
    this.paintTex(key, W + plate, H, (g) => {
      if (way) {
        const box = (o: number) => { g.beginPath(); g.roundRect(7 - o, 9 - o, 53 + o, 66 + o * 2, 9); };
        g.fillStyle = '#0a1418'; box(3); g.fill(); const q = g.createLinearGradient(0, 8, 0, 76); q.addColorStop(0, chosen || hover ? '#ffe48a' : '#4a5d69'); q.addColorStop(1, chosen || hover ? '#ef9a12' : '#1c2832'); g.fillStyle = q; box(0); g.fill();
        const ink = chosen || hover ? '#2a1702' : '#ffffff';
        g.save(); g.translate(33, 31); g.rotate((way.angle * Math.PI) / 180); g.fillStyle = ink; g.beginPath(); g.moveTo(0, -16); g.lineTo(14, 0); g.lineTo(6, 0); g.lineTo(6, 14); g.lineTo(-6, 14); g.lineTo(-6, 0); g.lineTo(-14, 0); g.closePath(); g.fill(); g.restore();
        g.fillStyle = ink; g.font = '700 17px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(way.keys.join('+'), 33, 63, 48);
        g.translate(plate, 0);
      }
      const tip = 30, base = closed ? '#7f868c' : chosen ? '#f2701f' : hover ? '#f4e2b8' : '#246b57', dark = hover && !chosen && !closed;
      const body = (o: number) => { g.beginPath(); g.moveTo(16 - o, 8 - o); g.lineTo(W - tip - 6, 8 - o); g.lineTo(W - 7 + o, 42); g.lineTo(W - tip - 6, 76 + o); g.lineTo(16 - o, 76 + o); g.quadraticCurveTo(8 - o, 76 + o, 8 - o, 68); g.lineTo(8 - o, 16); g.quadraticCurveTo(8 - o, 8 - o, 16 - o, 8 - o); g.closePath(); };
      g.lineJoin = 'round';
      g.fillStyle = 'rgba(8,22,30,.4)'; g.save(); g.translate(2, 9); body(2); g.filter = 'blur(3px)'; g.fill(); g.restore();
      g.fillStyle = shade(base, -0.55); g.save(); g.translate(0, 5); body(2); g.fill(); g.restore();
      g.fillStyle = '#12231f'; body(3); g.fill();
      const q = g.createLinearGradient(0, 8, 0, 76); q.addColorStop(0, shade(base, 0.22)); q.addColorStop(0.5, base); q.addColorStop(1, shade(base, -0.2)); g.fillStyle = q; body(0); g.fill();
      g.save(); body(0); g.clip(); g.strokeStyle = 'rgba(20,14,10,.14)'; g.lineWidth = 1.6; for (const y of [24, 41, 58]) { g.beginPath(); g.moveTo(8, y); g.bezierCurveTo(90, y + 3, 190, y - 4, W, y + 1); g.stroke(); } g.restore();
      g.strokeStyle = dark ? 'rgba(90,60,20,.5)' : 'rgba(255,246,220,.62)'; g.lineWidth = 2; body(-5); g.stroke();
      // Route letter on an enamel disc
      const st = ROAD[e.terrain]; g.fillStyle = '#12231f'; g.beginPath(); g.arc(43, 42, 25, 0, 7); g.fill(); const d = g.createLinearGradient(0, 18, 0, 66); d.addColorStop(0, '#fffaf0'); d.addColorStop(1, '#eed7a6'); g.fillStyle = d; g.beginPath(); g.arc(43, 42, 22.5, 0, 7); g.fill();
      g.strokeStyle = st.fill; g.lineWidth = 4; g.beginPath(); g.arc(43, 42, 18.6, 0, 7); g.stroke();
      g.fillStyle = '#1b1a26'; g.font = '25px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.route ?? String(i + 1), 43, 43.5);
      const ink = dark ? '#2a1a10' : '#fffaf0', print = (t: string, x: number, y: number, max: number) => { if (!dark) { g.fillStyle = 'rgba(10,24,20,.5)'; g.fillText(t, x, y + 1.8, max); } g.fillStyle = ink; g.fillText(t, x, y, max); };
      g.textAlign = 'left'; let size = 27; do { g.font = `700 ${size}px "Barlow Condensed", sans-serif`; size--; } while (g.measureText(name).width > W - 124 && size > 14);
      print(name, 78, 31, 400);
      g.font = '600 18px "Barlow Condensed", sans-serif'; g.globalAlpha = 0.95;
      const line = closed ? 'Road closed' : `${TERRAIN[e.terrain].name}, ${Math.round(e.length)} m`; print(line, 78, 57, W - 168); g.globalAlpha = 1;
      if (!closed) for (let k = 0; k < e.risk; k++) { const x = W - 42 - k * 12, y = 57; g.fillStyle = '#12231f'; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 7, y + 6); g.lineTo(x - 7, y + 6); g.fill(); g.fillStyle = chosen ? '#fff4dc' : e.risk > 3 ? '#ff6a5a' : '#ffc42e'; g.beginPath(); g.moveTo(x, y - 4.6); g.lineTo(x + 4.2, y + 4); g.lineTo(x - 4.2, y + 4); g.fill(); }
    });
    const bg = this.add.image(0, 0, key);
    return { box: this.add.container(0, 0, [bg]).setDepth(TOP + 30), edge: e.id, bg };
  }

  private ambient(time: number, dt: number): void {
    const v = this.cameras.main.worldView, M = this.store.map, near = this.cameras.main.zoom > 0.34;
    // River glints drift downstream
    let k = 0;
    if (near) for (const r of M.rivers) {
      const n = r.pts.length / 2;
      for (let i = 0; i < n - 1 && k < this.ripples.length; i++) {
        const x = r.pts[i * 2], y = r.pts[i * 2 + 1];
        if (x * PX < v.x - 700 || x * PX > v.right + 700 || y * PX < v.y - 200 || y * PX > v.bottom + 200) continue;
        for (let q = 0; q < 3 && k < this.ripples.length; q++) {
          const f = (time * 0.00022 + q / 3 + i * 0.37) % 1, wide = r.width * 0.36 * (0.3 + 0.7 * Math.min(1, i / (n * 0.16)));
          const dx = r.pts[i * 2 + 2] - x, dy = r.pts[i * 2 + 3] - y;
          this.ripples[k++].setVisible(true).setPosition((x + dx * f + Math.sin(i * 7.3 + q * 2.1) * wide) * PX, (y + dy * f) * PX).setAlpha(Math.sin(f * Math.PI) * 0.8);
        }
      }
    }
    for (; k < this.ripples.length; k++) this.ripples[k].setVisible(false);
    const calm = !['storm', 'snow', 'sand', 'fog'].includes(this.store.weather.id);
    this.breeze.update(v, dt, time, near, calm);
    for (const w of this.wakes) if (w.img.visible) { const f = (time - w.born) / 1700; if (f >= 1) w.img.setVisible(false); else w.img.setScale(0.12 + f * 0.5).setAlpha((1 - f) * 0.7); }
    for (const [i, b] of this.birds.entries()) {
      b.img.x += b.v * dt;
      if (b.img.x > v.right + 300 || b.img.x < v.x - 900) { b.img.x = v.x - 200 - i * 90; b.y = v.y + ((i * 0.37 + time * 0.00013) % 1) * v.height; }
      b.img.setVisible(near && calm).setPosition(b.img.x, b.y + Math.sin(time * 0.001 + b.phase) * 30).setScale(0.9, 0.5 + Math.abs(Math.sin(time * 0.009 + b.phase)) * 0.75);
      b.shade.setVisible(near && calm).setPosition(b.img.x + 60, b.img.y + 170).setScale(b.img.scaleX, b.img.scaleY);
    }
    for (const [i, c] of this.clouds.entries()) { const span = v.width + 3200; c.setPosition(v.x - 1600 + ((((time * (0.018 + i * 0.004) + i * 2300 - v.x) % span) + span) % span), v.y + ((((i * 1130 - v.y * 1) % (v.height + 1600)) + v.height + 1600) % (v.height + 1600)) - 800).setVisible(near); }
    // Campfires and chimneys
    if (near && Math.random() < dt * 6) for (const n of M.nodes) for (const b of n.buildings) { const o = SMOKE[b.type]; if (o && this.onScreen(b.x * PX, b.y * PX) && Math.random() < 0.6) this.smoke.emitParticleAt(b.x * PX + o[0], b.y * PX + o[1]); }
  }

  private marks(time: number): void {
    const g = this.pingFx, p = this.store.ping;
    g.clear();
    if (!p) return;
    const a = (performance.now() - p.at) / 6000;
    if (a > 1) { this.store.ui({ ping: null }); return; }
    for (const o of [0, 0.5]) { const f = (time * 0.0011 + o) % 1; g.lineStyle(6, 0xffc42e, (1 - f) * (1 - a)); g.strokeEllipse(p.x * PX, p.y * PX, 60 + f * 260, 38 + f * 160); }
  }

  private debugDraw(): void {
    const S = this.store, g = this.debug, M = S.map;
    g.clear(); this.debugText.forEach((t) => t.destroy()); this.debugText = [];
    if (!S.showGraph && !S.showCollision) return;
    const w = 3 / this.cameras.main.zoom;
    if (S.showGraph) {
      for (const e of M.edges) { const a = M.nodes[e.from], b = M.nodes[e.to]; g.lineStyle(w, e.hidden ? 0xff5ad1 : e.crossing ? 0x35d0ff : 0xffe14d, 0.9); g.lineBetween(a.x * PX, a.y * PX, b.x * PX, b.y * PX); }
      for (const n of M.nodes) { g.fillStyle(n.checkpoint ? 0xff7a2f : 0xffffff, 1); g.fillCircle(n.x * PX, n.y * PX, 7 / this.cameras.main.zoom); if (this.onScreen(n.x * PX, n.y * PX)) this.debugText.push(this.add.text(n.x * PX, n.y * PX - 14 / this.cameras.main.zoom, `#${n.id} L${n.layer}`, { fontFamily: 'monospace', fontSize: '15px', color: '#fff', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5, 1).setScale(1 / this.cameras.main.zoom).setDepth(TOP + 11)); }
    }
    if (S.showCollision) {
      const v = this.cameras.main.worldView;
      for (const e of M.edges) {
        if (!e.pts.some((_, i) => i % 2 === 0 && e.pts[i] * PX > v.x - 600 && e.pts[i] * PX < v.right + 600 && e.pts[i + 1] * PX > v.y - 600 && e.pts[i + 1] * PX < v.bottom + 600)) continue;
        g.lineStyle(w, 0xff3b6b, 0.95);
        for (const side of [-1, 1]) { g.beginPath(); for (let s = 0; s <= e.length; s += 4) { const p = worldPos(e, s, side * e.half); if (s) g.lineTo(p.x * PX, p.y * PX); else g.moveTo(p.x * PX, p.y * PX); } g.strokePath(); }
      }
      for (const o of S.world?.obs ?? []) if (!o.cleared) { const p = poseAt(M.edges[o.edge], o.s); if (this.onScreen(p.x * PX, p.y * PX)) { const a = worldPos(M.edges[o.edge], o.s, -M.edges[o.edge].half), b = worldPos(M.edges[o.edge], o.s, M.edges[o.edge].half); g.lineStyle(w * 2, 0xffc42e, 1); g.lineBetween(a.x * PX, a.y * PX, b.x * PX, b.y * PX); this.debugText.push(this.add.text(p.x * PX, p.y * PX, `${OBSTACLES[o.type].name} ${o.diff}`, { fontFamily: 'monospace', fontSize: '14px', color: '#ffe14d', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(TOP + 11)); } }
      for (const r of S.rows) { g.lineStyle(w, 0x35d0ff, 1); g.strokeCircle(r.x * PX, r.y * PX, 0.8 * PX); }
    }
  }
}

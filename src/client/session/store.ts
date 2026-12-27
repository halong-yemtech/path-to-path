import { CHARACTERS } from '../../shared/data/characters';
import type { GameMap } from '../../shared/map/types';
import type { Combat, Command, FeedEvent, Phase, Weather } from '../../shared/sim/types';
import type { Tale } from '../../shared/sim/journey/chronicle';
import { ACTS, type CombatView, type FastRow, type Frame, type RacerDetail, type SelfView, type WorldView } from '../../shared/sim/view';
import { patchWorld } from '../../shared/sim/worldsync';
import type { WorldEventId } from '../../shared/sim/types';
import type { RaceSim } from '../../shared/sim/race';
import { generateMap } from '../../shared/map/generate';
import { wrap } from '../../shared/sim/motion';
import { Terrain } from '../game/terrain';
import { settings } from '../settings';
import { Forecast } from './forecast';

export type Mode = 'single' | 'observe' | 'multi';
export type Panel = 'status' | 'inventory' | 'character' | 'journal' | 'compare' | 'results' | 'pause' | 'help' | null;
export type Channel = 'fast' | 'detail' | 'world' | 'self' | 'feed' | 'ui';

/** Smoothed state of one racer for drawing. */
export interface RowView {
  x: number; y: number; tx: number; ty: number; speed: number; edge: number; s: number; act: string;
  energy: number; wind: number; balance: number; rank: number; progress: number; remaining: number; task: number;
  /** Direction on the map in which the body looks, in radians. `tx` and `ty` stay the direction of the road. */
  head: number;
  /** Walks backwards, with the eyes ahead. */
  back: boolean;
}
export interface DevTools {
  speed: number; paused: boolean;
  /** The countdown waits until the island is painted. */
  held: boolean; setHeld(v: boolean): void;
  setSpeed(v: number): void; setPaused(v: boolean): void; step(): void; /** Simulate ahead without drawing. */ skip(seconds: number): void;
  force(id: WorldEventId): boolean;
  /** The running simulation, so that developers and browser tests can arrange a situation. */
  readonly sim: RaceSim;
}
export interface Session { command(c: Command): void; dispose(): void; /** Tells the server that the island is painted and the race can begin. */ here?(): void; dev?: DevTools; ping?: number; status?: 'online' | 'reconnecting' }

const COMMAND_SOUND = new Set(['route', 'option', 'buy', 'take', 'do', 'use', 'combat', 'challenge', 'choose', 'search', 'join', 'exchange', 'talk', 'offer', 'pace', 'ally', 'aid', 'assist', 'ride', 'swap', 'guide', 'trade', 'repair', 'refuel', 'ability', 'coop', 'rest', 'exit', 'sell', 'buyveh', 'enhance', 'visit']);

/** Client-side copy of the race. Local and online sessions fill it with the same frames. */
let stores = 0;
export class GameStore {
  readonly uid = ++stores;
  readonly map: GameMap;
  readonly terrain: Terrain;
  session: Session | null = null;
  t = 0;
  phase: Phase = 'countdown';
  private began: number | null = null;
  /** True until the countdown moves for the first time. */
  get waiting(): boolean { return this.phase === 'countdown' && (this.began === null || this.t <= this.began); }
  renderT = 0;
  rows: RowView[] = [];
  latest: FastRow[] = [];
  detail: RacerDetail[] = [];
  world: WorldView | null = null;
  self: SelfView | null = null;
  combats: CombatView[] = [];
  weather: Weather = { id: 'clear', until: 0, intensity: 0 };
  feed: FeedEvent[] = [];
  /** Racers in finishing or running order. */
  order: number[] = CHARACTERS.map((c) => c.id);

  // Interface state. None of it can influence the race.
  selected: number | null = null;
  follow: number | null;
  director = false;
  compare: number[] = [];
  panel: Panel = null;
  fullMap = false;
  /** Leaderboard unfolded. */
  board = true;
  zoom = 1;
  /** Camera of an observer: direction it is pushed in, x to the right and y up the screen. */
  pan = { x: 0, y: 0 };
  /** The racer follows the road by themselves while the player steers. Starts as the settings say. */
  autoRun = settings.autoRun;
  devOpen = false;
  /** What this race will be remembered for, once somebody has arrived. */
  tales: Tale[] = [];
  /** Racer the minimap stays on instead of its usual one, and when that was last asked for. */
  mapFollow: number | null = null;
  mapAt = 0;
  showGraph = false;
  showCollision = false;
  /** Place on the map to highlight, set from the event feed. */
  ping: { x: number; y: number; at: number } | null = null;
  focus: { x: number; y: number } | null = null;
  hoverEdge: number | null = null;

  /** Shows the racer of this player without waiting for the race to answer. */
  readonly forecast: Forecast;
  /** What the player last asked for, valid until the race had time to answer. */
  private wish: { ai: boolean; at: number } | null = null;
  private frames: { t: number; rows: FastRow[] }[] = [];
  private subs = new Map<Channel, Set<() => void>>();
  private versions: Record<Channel, number> = { fast: 0, detail: 0, world: 0, self: 0, feed: 0, ui: 0 };
  private lastFast = 0;
  private appliedAt = 0;
  private listeners = new Set<(e: FeedEvent) => void>();
  onCommand: ((c: Command) => void) | null = null;

  constructor(readonly mode: Mode, readonly seed: number, readonly me: number | null, private delay: number, map?: GameMap) {
    this.map = map ?? generateMap(seed);
    this.terrain = new Terrain(this.map);
    this.forecast = new Forecast(this.map);
    this.follow = me ?? 0;
    if (me === null) this.director = true;
  }

  // --- Subscriptions ------------------------------------------------------------
  subscribe(ch: Channel, f: () => void): () => void {
    let s = this.subs.get(ch);
    if (!s) this.subs.set(ch, (s = new Set()));
    s.add(f);
    return () => { s.delete(f); };
  }
  version(ch: Channel): number { return this.versions[ch]; }
  bump(ch: Channel): void { this.versions[ch]++; this.subs.get(ch)?.forEach((f) => f()); }
  onFeed(f: (e: FeedEvent) => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }

  // --- Incoming state -------------------------------------------------------------
  apply(f: Frame): void {
    this.began ??= f.t;
    this.t = f.t; this.appliedAt = performance.now();
    const turned = this.phase !== f.phase;
    if (turned) { this.phase = f.phase; this.bump('ui'); }
    this.latest = f.fast;
    this.combats = f.combats;
    this.frames.push({ t: f.t, rows: f.fast });
    if (this.frames.length > 40) this.frames.splice(0, this.frames.length - 40);
    if (f.weather) this.weather = f.weather;
    if (f.own !== undefined) this.forecast.take(f.own, f.t);
    if (f.tales) this.tales = f.tales;
    if (f.detail) { this.detail = f.detail; this.bump('detail'); }
    if (f.world) { this.world = f.world; this.bump('world'); } else if (f.patch && this.world) { this.world = patchWorld(this.world, f.patch); this.bump('world'); }
    if (f.self !== undefined) { this.self = f.self; this.bump('self'); }
    if (f.feed?.length) {
      const last = this.feed.at(-1)?.id ?? 0;
      const fresh = f.feed.filter((e) => e.id > last);
      if (fresh.length) { this.feed = [...this.feed, ...fresh].slice(-240); for (const e of fresh) this.listeners.forEach((l) => l(e)); this.bump('feed'); }
    }
    const now = performance.now();
    // The last frame of a race is never followed by another, so it must not be skipped.
    if (turned || f.phase === 'finished' || now - this.lastFast > 180) {
      this.lastFast = now;
      this.order = f.fast.map((_, i) => i).sort((a, b) => f.fast[a][11] - f.fast[b][11]);
      this.bump('fast');
    }
  }

  /** Race time at this very moment, estimated between two frames. Skill challenges are drawn and judged by it. */
  now(): number {
    const d = this.session?.dev, k = this.phase !== 'racing' || d?.paused ? 0 : d?.speed ?? 1;
    return this.t + Math.min(0.4, (performance.now() - this.appliedAt) / 1000) * k;
  }
  /** Advance the drawing clock. Positions are interpolated a moment behind the newest frame. */
  advance(dt: number): void {
    const newest = this.frames.at(-1);
    if (!newest) return;
    const speed = this.session?.dev ? (this.session.dev.paused ? 0 : this.session.dev.speed) : 1;
    const goal = newest.t - this.delay * Math.max(1, speed);
    this.renderT += dt * speed;
    const err = goal - this.renderT;
    if (Math.abs(err) > 1.2 * Math.max(1, speed)) this.renderT = goal; else this.renderT += err * Math.min(1, dt * 4);
    this.renderT = Math.min(this.renderT, newest.t);
    let i = this.frames.length - 1;
    while (i > 0 && this.frames[i - 1].t > this.renderT) i--;
    const b = this.frames[i], a = this.frames[Math.max(0, i - 1)];
    const k = b.t > a.t ? Math.max(0, Math.min(1, (this.renderT - a.t) / (b.t - a.t))) : 1;
    for (let r = 0; r < b.rows.length; r++) {
      const p = a.rows[r], q = b.rows[r];
      const jump = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 40 * Math.max(1, speed / 4);
      const m = jump ? 1 : k;
      const L = (n: number) => (p[n] as number) + ((q[n] as number) - (p[n] as number)) * m;
      const o = (this.rows[r] ??= {} as RowView);
      o.x = L(0); o.y = L(1); o.tx = L(2); o.ty = L(3); o.speed = L(4); o.edge = q[5]; o.s = q[6]; o.act = ACTS[q[7]]; o.energy = L(8); o.wind = L(9); o.balance = L(10); o.rank = q[11]; o.progress = q[12]; o.remaining = q[13]; o.task = q[14];
      const from = Math.atan2(p[3], p[2]) + p[15], to = Math.atan2(q[3], q[2]) + q[15];
      o.head = from + wrap(to - from) * m; o.back = q[16] === 1;
    }
    if (this.me !== null) this.ahead(this.rows[this.me], dt, speed);
  }

  /** The own racer is shown at the present moment, everybody else a blink behind it. */
  private ahead(o: RowView, dt: number, speed: number): void {
    const ping = Math.min(0.25, (this.session?.ping ?? 0) / 1000), p = this.forecast.draw(dt * speed, this.now() + ping * speed, this.phase === 'racing' && speed > 0 && speed <= 2 && !this.driven, o);
    if (!p) return;
    o.x = p.x; o.y = p.y; o.tx = p.tx; o.ty = p.ty; o.speed = p.speed; o.edge = p.edge; o.s = p.s; o.head = p.head; o.back = p.back;
    // Nobody stands there puzzled who has only let go of the keys.
    if (o.act === 'choosing') o.act = 'running';
  }

  // --- Actions ----------------------------------------------------------------------
  /** Observers have no racer, so their commands are dropped here as well as on the server. */
  send(c: Command): void {
    if (this.me === null) return;
    if (c.t === 'autopilot') this.wish = { ai: c.on, at: performance.now() };
    this.session?.command(c);
    if (c.t === 'autopilot') { this.bump('detail'); this.bump('self'); }
    if (COMMAND_SOUND.has(c.t)) this.onCommand?.(c);
  }
  /**
   * Directions the player holds, x to the right and y forward. Every key, button, finger and mouse ends up here, and
   * nothing else moves the racer. A direction takes the wheel back from the AI at once.
   */
  steer(x: number, y: number): void {
    if (this.me === null || this.watching) return;
    if (this.driven) { if (!x && !y) return; this.send({ t: 'autopilot', on: false }); }
    const road = settings.steer === 'road', up = road ? y : -y;
    this.send({ t: 'move', x, y: up, road, n: this.forecast.hold(x, up, road) });
  }
  setAutoRun(on: boolean): void { this.autoRun = on; this.send({ t: 'automove', on }); this.bump('ui'); }
  /** The AI has the wheel. A change shows at once, even when the server still has to hear of it. */
  get driven(): boolean {
    const d = this.me === null ? null : this.detail[this.me], w = this.wish;
    if (w && (w.ai === d?.ai || performance.now() - w.at > 1500)) this.wish = null;
    return this.wish?.ai ?? d?.ai ?? false;
  }
  /** Whether the player currently steers their racer. */
  get inControl(): boolean { return this.canAct && !this.driven; }
  /** Abilities and things from the pack can be used even while the AI has the wheel. */
  get canAct(): boolean { const d = this.me === null ? null : this.detail[this.me]; return !!d && d.finish === null; }
  /** Watching without a racer, or after finishing. */
  get watching(): boolean { return this.me === null || this.detail[this.me]?.finish != null; }

  ui(p: Partial<Pick<GameStore, 'selected' | 'follow' | 'director' | 'compare' | 'panel' | 'fullMap' | 'board' | 'devOpen' | 'showGraph' | 'showCollision' | 'ping' | 'focus' | 'zoom' | 'hoverEdge' | 'mapFollow' | 'mapAt'>>): void { Object.assign(this, p); this.bump('ui'); }
  /** Open the status screen of a racer. The race keeps running and the camera only moves for observers. */
  select(id: number): void {
    const watch = this.watching;
    this.ui({ selected: id, panel: 'status', ...(watch ? { follow: id, director: false, focus: null } : {}) });
  }
  /** Centre the map on a racer and stay with them. Observers take the camera along. */
  trackOnMap(id: number | null): void { const own = id === this.me && !this.watching; this.ui({ mapFollow: this.watching || own ? null : id, mapAt: performance.now(), ...(this.watching && id !== null ? { follow: id, director: false, focus: null } : {}) }); }
  followRacer(id: number): void { this.ui({ follow: id, director: false, focus: null }); }
  toggleCompare(id: number): void { this.ui({ compare: this.compare.includes(id) ? this.compare.filter((c) => c !== id) : [...this.compare, id].slice(-4) }); }
  dispose(): void { this.session?.dispose(); this.session = null; this.subs.clear(); this.listeners.clear(); }
}
export type { Combat };

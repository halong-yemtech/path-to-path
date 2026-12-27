import { BUILDINGS, type BuildingId } from '../../shared/data/buildings';
import { ITEMS } from '../../shared/data/items';
import { JOURNEY } from '../../shared/data/encounters';
import { OBSTACLES } from '../../shared/data/obstacles';
import { TERRAIN, type RegionId, type TerrainId } from '../../shared/data/terrain';
import { VEHICLES, type VehicleId } from '../../shared/data/vehicles';
import { worldPos } from '../../shared/map/geometry';
import { darkness } from '../../shared/sim/formulas';
import type { FeedEvent, LogEntry } from '../../shared/sim/types';
import type { CombatView, RacerDetail } from '../../shared/sim/view';
import type { Pose } from '../art/character';
import { beatOf, cadenceOf, gaitOf } from '../game/gait';
import type { GameStore, RowView } from '../session/store';
import type { AudioManager, Options, Place } from './engine';
import { BURSTS, LENGTH } from './finale';
import type { Cue, Every, Rule, Scape, Scatter, SoundId } from './types';

/** What the picture shows: the middle of it, half its width in metres, and the animation of a racer that is being drawn. */
export interface View { x: number; y: number; span: number; frame(i: number): { pose: Pose; frame: number } | null }

interface Runner {
  frame: number; beat: number; steps: number; act: string; speed: number; pull: number; wet: number;
  car: { id: number; type: VehicleId; fault: string | null; gear: number; at: number } | null;
  inside: BuildingId | null; log: string; logT: number; breath: number; effort: number; work: number; also: number; swing: number; balance: number; task: number;
}
interface Focus { who: number; energy: number; money: number; xp: number; mods: Set<string>; ready: boolean; rank: number; ranks: number[]; got: number; warn: number; needs: number; heart: number; low: boolean; gait: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ON_FOOT = new Set(['running', 'walking', 'sprinting', 'crossing', 'helping', 'clearing', 'exploring', 'searching', 'boarding']);
const WHEELS = new Set(['cycling', 'driving', 'riding']);
const ASLEEP = new Set(['resting', 'recovering', 'sleeping']);
const TIERS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'] as const;
const DOWNFALL = new Set(['rain', 'storm']);
/** Everything the ear is with moves through these moments: seconds, x and y of a firework relative to the lighthouse. */
const FIREWORKS: [t: number, x: number, y: number][] = [[3.4, -9, -26], [4.1, 8, -32], [4.9, -3, -38], [6, 12, -27]];

/**
 * Listens to one race. It reads the same state that is drawn, never changes it, and turns it into sounds:
 * loops are held in every frame, single sounds are played when something changes. What belongs to what is written
 * in the manifest; this file only knows when to look there.
 */
export class RaceSound {
  /** Called when a firework bursts, so that the picture can show it. */
  onFirework: ((x: number, y: number) => void) | null = null;
  /** Counts what each rule did, for the tests and the developer mode. */
  readonly heard = new Map<string, number>();
  private S: GameStore; private a: AudioManager;
  private runners: Runner[] = [];
  private f: Focus = { who: -1, energy: 100, money: 0, xp: 0, mods: new Set(), ready: true, rank: 0, ranks: [], got: 0, warn: 0, needs: 0, heart: 0, low: false, gait: 0 };
  private rules = new Map<string, { r: Rule; re: RegExp }[]>();
  private notes: { re: RegExp; play: Cue[] }[];
  private scapes = new Map<string, number>(); private sky = new Map<string, number>();
  private timers = new Map<string, number>();
  private queue: { at: number; run: () => void }[] = [];
  private holds: { until: number; run: () => void }[] = [];
  private fights = new Map<number, { t: number; next: number; log: string[] }>();
  private fightsOver: { id: number; at: number }[] = [];
  private offers = new Set<number>(); private junction = -1; private hazard = -1; private dip = 0;
  private obs = new Set<number>(); private world: unknown = null; private detail = -1;
  private panel: { panel: string | null; map: boolean; who: number | null; ping: unknown } = { panel: null, map: false, who: null, ping: null };
  private water: Place[]; private shore: Place[]; private towns: Place[];
  private near = { river: null as Place | null, sea: null as Place | null, town: null as Place | null, at: 0 };
  private phase = ''; private count = 9; private indoors = 0; private rung = 0; /** When the winner's scene is over. */ private scene = 0; private t = 0; private off: (() => void)[] = [];
  private byName = new Map<string, string>();

  constructor(store: GameStore, audio: AudioManager, private view: () => View | null = () => null, private random: () => number = Math.random) {
    this.S = store; this.a = audio;
    const T = audio.m.triggers;
    for (const r of T.rules) { const k = `${r.from}:${r.kind}`; this.rules.set(k, [...(this.rules.get(k) ?? []), { r, re: new RegExp(r.match, 'i') }]); }
    this.notes = T.notes.map((n) => ({ re: new RegExp(n.match), play: n.play }));
    for (const k in OBSTACLES) this.byName.set(OBSTACLES[k].name.toLowerCase(), k);
    const along = (pts: number[], step: number) => { const o: Place[] = []; for (let i = 0; i + 3 < pts.length; i += 2) { const d = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]), n = Math.max(1, Math.round(d / step)); for (let k = 0; k < n; k++) o.push({ x: pts[i] + ((pts[i + 2] - pts[i]) * k) / n, y: pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * k) / n }); } return o; };
    this.water = store.map.rivers.flatMap((r) => along(r.pts, 12)); this.shore = along(store.map.coast, 24); this.towns = store.map.nodes.filter((n) => n.buildings.length > 1);
    this.phase = store.phase; this.panel = { panel: store.panel, map: store.fullMap, who: store.selected, ping: store.ping };
    this.off.push(store.onFeed((e) => this.news(e)));
  }
  /** Nobody draws the race while its tab is hidden, so somebody else has to move the clock on. */
  behind(): void { this.S.advance(0.2); }
  dispose(): void { this.off.forEach((f) => f()); this.off = []; this.queue = []; this.holds = []; this.a.silence(0.5); }

  // --- Once per frame ---------------------------------------------------------------------------------------
  update(dt: number): void {
    const S = this.S, a = this.a; this.t += dt;
    if (!S.rows.length || !S.detail.length) return;
    const dev = S.session?.dev, pace = dev ? (dev.paused ? 0 : dev.speed) : 1, v = this.view(), who = S.focus ? -1 : S.follow ?? -1;
    if (who !== this.f.who) this.turn(who);
    const row = who >= 0 ? S.rows[who] : null, x = v?.x ?? row?.x ?? a.ear.x, y = v?.y ?? row?.y ?? a.ear.y;
    // A cut of the camera is a cut for the ears too: what belonged to the old place fades quickly, the new one swells up.
    if (Math.hypot(x - a.ear.x, y - a.ear.y) > 70) a.hush(0.45);
    a.ear.x = x; a.ear.y = y; a.ear.span = v ? clamp(v.span, 14, 120) : 34;
    const wide = S.fullMap ? a.m.mix.overview : clamp(38 / a.ear.span, 0.45, 1); a.overview += (wide - a.overview) * (1 - Math.exp(-dt * 5));
    if (S.world !== this.world) { this.world = S.world; this.changes(); }
    this.surroundings(dt, row, pace); this.begin(dt); this.controls();
    const near = S.rows.map((r, i) => ({ i, d: Math.hypot(r.x - x, r.y - y) })).filter((q) => q.d < a.m.mix.hearing || q.i === who).sort((p, q) => p.d - q.d);
    if (pace > 0) {
      if (S.version('detail') !== this.detail) { this.detail = S.version('detail'); this.diaries(new Set(near.map((q) => q.i))); this.body(); }
      const busy = pace <= 2.5;
      const drivers = new Set<number>();
      for (const { i, d } of near) this.racer(i, d, dt * Math.min(3, pace), busy, drivers);
      if (busy) { this.combat(); this.places(near.map((q) => q.i)); this.danger(dt); }
      this.finale(row, busy);
    }
    this.preview(row);
    for (const q of [...this.queue]) if (q.at <= this.t) { this.queue.splice(this.queue.indexOf(q), 1); q.run(); }
    this.holds = this.holds.filter((h) => { if (h.until > this.t) h.run(); return h.until > this.t; });
  }

  // --- Small helpers ------------------------------------------------------------------------------------------
  private later(sec: number, run: () => void): void { if (sec <= 0) run(); else this.queue.push({ at: this.t + sec, run }); }
  private play(id: SoundId, o?: Options): boolean { return this.a.play(id, o); }
  private voice(id: string, who: number): { id: string; rate: number } { const v = this.a.m.triggers.voices[who] ?? ['a', 1]; return id.endsWith('-*') ? { id: `${id.slice(0, -1)}${v[0]}`, rate: v[1] } : { id, rate: 1 }; }
  /** A voice of a racer: `characters/effort`, in the pitch of that person. */
  private say(id: string, who: number, o: Options = {}): boolean { const v = this.voice(`${id}-*`, who); return this.a.start(v.id, { ...o, rate: (o.rate ?? 1) * v.rate }); }
  /** Plays what the manifest names, for somebody at some place. */
  private cue(list: Cue[], who: number, o: Options = {}): void {
    for (const c of list) {
      const q = typeof c === 'string' ? { id: c } : c, v = this.voice(q.id, who), def = this.a.def(v.id), opt = { ...o, volume: (o.volume ?? 1) * (q.volume ?? 1), rate: (q.rate ?? 1) * v.rate };
      if (def.loop) this.later(q.after ?? 0, () => { this.holds.push({ until: this.t + (q.for ?? 3), run: () => this.a.hold('cue', v.id, opt) }); });
      else this.later(q.after ?? 0, () => { this.a.start(v.id, opt); });
    }
  }
  private due(key: string, every: Every): boolean { const at = this.timers.get(key), next = () => this.timers.set(key, this.t + every[0] + this.random() * (every[1] - every[0])); if (at === undefined || at < this.t - every[1] * 2) { this.timers.set(key, this.t + this.random() * every[1]); return false; } if (this.t < at) return false; next(); return true; }
  private around(min: number, max: number): Place { const w = this.random() * Math.PI * 2, d = min + this.random() * (max - min); return { x: this.a.ear.x + Math.cos(w) * d, y: this.a.ear.y + Math.sin(w) * d }; }
  private mine(i: number): boolean { return i === this.f.who; }
  private runner(i: number): Runner {
    return (this.runners[i] ??= { frame: this.random() * 10, beat: -1, steps: 0, act: this.S.rows[i].act, speed: this.S.rows[i].speed, pull: 0, wet: 0, car: null, inside: null, log: '', logT: -1, breath: 0, effort: 0, work: 0, also: 0, swing: 0, balance: this.S.rows[i].balance, task: -1 });
  }
  /** The camera goes to somebody else. Their past is not news, so all comparisons start over. */
  private turn(who: number): void {
    const S = this.S, d = S.detail[who], r = S.rows[who], first = this.f.who < 0;
    if (!first && who >= 0 && this.phase === 'racing') this.play('ui/camera');
    this.f = { who, energy: r?.energy ?? 100, money: d?.money ?? 0, xp: d?.xp ?? 0, mods: new Set(d?.mods.map((m) => m.key + m.label)), ready: (d?.ability.left ?? 0) <= 0, rank: r?.rank ?? 0, ranks: [], got: d?.j.recent.at(-1)?.t ?? 0, warn: this.t + 4, needs: this.t + 6, heart: this.t, low: false, gait: 0 };
  }

  /** Loops of the country around, as they play now. */
  private land = new Set<string>();
  // --- Where we are ----------------------------------------------------------------------------------------------
  private surroundings(dt: number, row: RowView | null, pace: number): void {
    const S = this.S, a = this.a, T = a.m.triggers, edge = row ? S.map.edges[row.edge] : null, terrain: TerrainId | null = edge?.terrain ?? null, region: RegionId = edge && row ? this.regionOf(row) : S.terrain.regionAt(a.ear.x, a.ear.y), dark = darkness(S.t);
    const inside = this.f.who >= 0 ? this.runner(this.f.who).inside : null; this.indoors += ((inside ? 1 : 0) - this.indoors) * (1 - Math.exp(-dt * 3));
    const out = 1 - this.indoors * 0.82, still = pace ? 1 : 0.5, cave = terrain === 'cave';
    // Regions melt into each other within a few seconds.
    const here = cave ? 'cave' : terrain === 'river' ? 'river' : terrain === 'steps' ? 'steps' : terrain === 'climb' ? 'climb' : region, goal = new Map([[here, 1]]);
    if (this.t > this.near.at) { this.near.at = this.t + 0.4; const close = (l: Place[], max: number) => { let b: Place | null = null, m = max; for (const p of l) { const d = Math.hypot(p.x - a.ear.x, p.y - a.ear.y); if (d < m) { m = d; b = p; } } return b; }; this.near.river = close(this.water, 60); this.near.sea = close(this.shore, 130); this.near.town = close(this.towns, 95); }
    if (this.near.town && !cave) goal.set('settlement', clamp(1.15 - Math.hypot(this.near.town.x - a.ear.x, this.near.town.y - a.ear.y) / 95, 0, 1));
    for (const k of new Set([...goal.keys(), ...this.scapes.keys()])) { const to = goal.get(k) ?? 0, now = this.scapes.get(k) ?? 0, v = this.scapes.size ? now + (to - now) * (1 - Math.exp(-dt * 0.9)) : to; if (v < 0.015 && !to) this.scapes.delete(k); else this.scapes.set(k, v); }
    const echo = Math.max(0, ...[...this.scapes].map(([k, w]) => (this.scape(k).echo ?? 0) * w)) * (1 - this.indoors);
    a.surround(Math.round(echo * 20) / 20, this.dip > this.t);
    // The volumes of a bed that two regions share add up instead of starting it twice.
    const beds = new Map<string, number>(), add = (id: string, v: number) => beds.set(id, (beds.get(id) ?? 0) + v);
    for (const [k, w] of this.scapes) { const s = this.scape(k); for (const b of s.day) add(b.loop, b.volume * w * (s.night ? 1 - dark : 1 - dark * 0.35)); if (dark > 0) for (const b of s.night ?? (cave ? [] : [{ loop: 'environment/night', volume: 0.55 }])) add(b.loop, b.volume * w * dark); }
    this.land = new Set(beds.keys());
    for (const [id, v] of beds) a.hold('land', id, { volume: Math.min(1, v) * out * still });
    if (this.near.river && !beds.has('environment/river')) a.hold('river', 'environment/river', { at: this.near.river, volume: 0.8 * out * still });
    if (this.near.sea && !cave && !beds.has('environment/coast')) a.hold('sea', 'environment/coast', { at: this.near.sea, volume: 0.75 * out * still });
    if (pace) for (const [k, w] of this.scapes) if (w > 0.5) this.scatter(k, this.scape(k).scatter, w * out, dark, k === 'settlement' ? this.near.town : null);
    // Weather gets louder with its intensity, and a roof changes everything.
    const W = S.weather, def = T.weather[W.id], cover = cave ? 0.12 : 1 - this.indoors * 0.6, roof = row && this.f.who >= 0 && S.detail[this.f.who]?.vehicle && WHEELS.has(row.act) ? T.vehicles[S.detail[this.f.who].vehicle!.type].closed : false, wet = new Map<string, number>();
    for (const b of def.beds) if (W.intensity >= (b.from ?? 0)) wet.set(b.loop, b.volume * (0.35 + 0.65 * W.intensity));
    if (DOWNFALL.has(W.id) && (roof || this.indoors > 0.5)) wet.set('weather/rain-roof', 0.5 * (0.4 + 0.6 * W.intensity));
    for (const k of new Set([...wet.keys(), ...this.sky.keys()])) { const to = wet.get(k) ?? 0, now = this.sky.get(k) ?? 0, v = now + (to - now) * (1 - Math.exp(-dt * 0.45)); if (v < 0.008 && !to) this.sky.delete(k); else { this.sky.set(k, v); a.hold('sky', k, { volume: v * (roof && k !== 'weather/rain-roof' ? 0.55 : 1) * cover * still }); } }
    if (pace) this.scatter(`w:${W.id}`, def.scatter, cover * (0.4 + 0.6 * W.intensity), dark, null);
  }
  private regionOf(r: RowView): RegionId { const e = this.S.map.edges[r.edge], n = this.S.map.nodes[e.from]; return r.s < 18 && n.region !== e.region && r.s < e.length / 2 ? n.region : e.region; }
  private scape(k: string): Scape { const T = this.a.m.triggers; return (T.places as Record<string, Scape>)[k] ?? T.regions[k as RegionId]; }
  private scatter(key: string, list: Scatter[], volume: number, dark: number, at: Place | null): void {
    for (const q of list) { if (q.when === 'day' && dark > 0.6) continue; if (q.when === 'night' && dark < 0.4) continue; const d = this.a.def(q.id); if (this.due(`${key}/${q.id}`, q.every)) this.a.start(q.id, { at: at ? { x: at.x + (this.random() - 0.5) * 30, y: at.y + (this.random() - 0.5) * 20 } : this.around(8, Math.max(14, d.distance * 0.6)), volume: (q.volume ?? 1) * volume }); }
  }
  /** The flash in the sky was drawn: a crack when it is close, and the roll that follows. */
  thunder(): void { const near = this.random() < 0.4, wait = near ? 0.12 + this.random() * 0.3 : 0.9 + this.random() * 1.8, at = this.around(20, 60); if (near) this.play('weather/lightning', { at }); this.later(wait, () => { this.play(near ? 'weather/thunder' : 'weather/thunder-far', { at }); }); }
  /** Every road of the junction ahead already sounds a little of where it leads. */
  private preview(row: RowView | null): void {
    const S = this.S, T = this.a.m.triggers; if (!row || S.phase !== 'racing') return;
    const e = S.map.edges[row.edge], left = e.length - row.s, reach = 130; if (left > reach || row.speed > 14) return;
    // Two roads into the same kind of country are one sound, and what is around already needs no preview.
    const seen = new Set<string>([...this.scapes.keys()].flatMap((k) => this.scape(k).day.map((b) => b.loop)));
    for (const id of S.map.nodes[e.to].out) {
      const q = S.map.edges[id]; if (q.hidden) continue;
      const bed = q.terrain === 'cave' ? T.places.cave.day[0] : q.terrain === 'river' ? T.places.river.day[0] : T.regions[q.region].day[0]; if (!bed || seen.has(bed.loop)) continue; seen.add(bed.loop);
      this.a.hold(`road${id}`, bed.loop, { at: worldPos(q, Math.min(q.length, 32), 0), volume: bed.volume * 1.1 * (1 - left / reach) ** 0.7 });
    }
  }

  // --- The start -----------------------------------------------------------------------------------------------------
  private begin(dt: number): void {
    void dt;
    const S = this.S, st = S.map.nodes[S.map.start], at = { x: st.x, y: st.y };
    if (S.phase === 'countdown') {
      this.a.hold('start', 'events/crowd-wait', { at, volume: 1 }); this.a.hold('start', 'environment/flags', { at, volume: 0.8 });
      if (this.due('camera', [0.35, 1.3])) this.play('events/camera', { at: this.around(6, 18) });
      const who = Math.floor(this.random() * 15), p = S.rows[who], rank = this.mine(who) ? 0 : -1;
      if (this.due('stretch', [0.9, 2.2])) this.play('footsteps/stretch', { at: p, rank });
      if (this.due('scrape', [0.5, 1.4])) this.play('footsteps/shoe-scrape', { at: p, rank });
      if (this.due('ready', [0.8, 1.8])) this.say('characters/breath-easy', who, { at: p, volume: 1.4 });
      const n = Math.ceil(-S.t);
      if (n !== this.count && n > 0 && n <= 3) this.play(n === 3 ? 'events/count-3' : n === 2 ? 'events/count-2' : 'events/count-1');
      this.count = n;
    }
    if (this.phase === 'countdown' && S.phase === 'racing' && S.t < 3) {
      this.play('events/go'); this.play('victory/confetti', { at, volume: 0.6 });
      for (const [k, t] of [0.25, 1.1, 2.4].entries()) this.later(t, () => { this.play('victory/crowd-cheer', { at, volume: 1 - k * 0.2 }); });
      for (let i = 0; i < 15; i += 2) this.later(0.05 + this.random() * 0.35, () => { this.play('footsteps/push-off', { at: S.rows[i], rank: this.mine(i) ? 0 : -1 }); });
      this.later(1.6, () => { this.play('victory/applause', { at }); });
    }
    // The crowd stays behind: it is a place, and the runners leave it.
    if (S.phase === 'racing' && S.t < 40) { this.a.hold('start', 'victory/crowd-roar', { at, volume: clamp(1 - S.t / 24, 0, 1) * 0.8 }); this.a.hold('start', 'events/crowd-wait', { at, volume: 0.7 * clamp(1 - S.t / 40, 0, 1) }); }
    if (this.phase !== S.phase) { if (S.phase === 'finished' && this.phase === 'racing') this.later(0.6, () => { this.play('victory/applause', {}); }); this.phase = S.phase; }
  }

  // --- One racer --------------------------------------------------------------------------------------------------------
  private racer(i: number, far: number, dt: number, busy: boolean, drivers: Set<number>): void {
    const S = this.S, a = this.a, T = a.m.triggers, r = S.rows[i], d = S.detail[i], q = this.runner(i), own = this.mine(i), rank = own ? 0 : -1, early = S.t < 30 ? 1.3 : 1, vol = own ? 1 : 0.62 * early, at = r;
    const edge = S.map.edges[r.edge], was = q.act, act = r.act, gained = dt > 0 ? (r.speed - q.speed) / dt : 0; q.pull += (gained - q.pull) * Math.min(1, dt * 5);
    const onWheels = this.engine(i, r, d, q, dt, own, busy, drivers);
    if (busy && act !== was) this.shift(i, r, q, was, act, own, vol);
    q.act = act;
    if (busy && !onWheels && act !== 'finished') {
      let pose: Pose = act === 'swimming' ? 'swim' : act === 'climbing' ? 'climb' : act === 'stairs' ? (r.speed < 0.25 ? 'idle' : 'stairs') : ON_FOOT.has(act) ? gaitOf(r.speed, act) : 'idle';
      const drawn = this.view()?.frame(i); if (drawn && (drawn.pose === pose || pose === 'idle')) { q.frame = drawn.frame; } else q.frame = (q.frame + dt * cadenceOf(pose, r.speed)) % 1000;
      if (S.phase === 'countdown') pose = 'idle';
      const beat = beatOf(pose, q.frame);
      if (pose !== 'idle' && beat !== q.beat && q.beat >= 0) { q.steps++; this.step(i, r, d, q, pose, vol, rank, own); }
      q.beat = pose === 'idle' ? -1 : beat;
      if (own) {
        // Setting off with a jerk and stopping dead can be heard; easing in and out cannot.
        if (this.f.gait === 0 && r.speed > 3.4 && q.pull > 1.5 && S.t > 3) { this.f.gait = 1; this.play('footsteps/push-off', { at }); } else if (this.f.gait === 1 && r.speed < 0.8) { this.f.gait = 0; if (was !== 'finished' && !ASLEEP.has(act) && q.pull < -1.5) this.play('footsteps/stop-short', { at }); }
      }
    }
    q.speed = r.speed;
    if (!busy || S.phase === 'countdown') return;
    this.breathe(i, r, q, far, own, onWheels);
    // Whatever keeps somebody's hands busy
    const w = act === 'crossing' || act === 'clearing' || act === 'exploring' || act === 'repairing' || act === 'puzzle' ? this.obstacleAt(r)?.work ?? T.acts[act as 'crossing'] : q.inside ? undefined : T.acts[act as 'crossing'];
    if (w && this.t > q.work) { if (q.work) this.a.start(this.voice(w.id, i).id, { at, volume: vol, rank }); q.work = this.t + w.every[0] + this.random() * (w.every[1] - w.every[0]); } else if (!w) q.work = 0;
    const also = q.inside ? undefined : T.acts[act as 'crossing']?.also; if (also && this.t > q.also) { if (q.also) this.a.start(this.voice(also.id, i).id, { at, volume: vol, rank }); q.also = this.t + also.every[0] + this.random() * (also.every[1] - also.every[0]); } else if (!also) q.also = 0;
    if (act === 'swimming') { const tough = r.energy < 25 || this.obstacleAt(r) !== null; if (tough) a.hold(`cur${i}`, 'interactions/current', { at, volume: vol * 0.8, rank }); }
    if (q.wet > this.t && !own ? false : q.wet > this.t && this.due(`drip${i}`, [0.5, 1.2])) this.play('interactions/drip', { at, volume: vol });
    if (act === 'fighting' && this.t > q.swing) { q.swing = this.t + 0.7 + this.random() * 1.1; this.play('combat/footwork', { at, volume: vol, rank }); }
    const lost = q.balance - r.balance; if (lost > 14 && act === 'fighting') { this.play('combat/stagger', { at, volume: vol, rank }); this.say('characters/oof', i, { at, volume: vol, rank }); } q.balance = r.balance;
  }
  /** Beginning and end of an activity. */
  private shift(i: number, r: RowView, q: Runner, was: string, act: string, own: boolean, volume: number): void {
    const o = { at: r, volume, rank: own ? 0 : -1 }, foot = ON_FOOT.has(act) || act === 'stairs';
    if (act === 'jumping') { this.play('footsteps/jump', o); if (this.random() < 0.5) this.say('characters/effort', i, { ...o, volume: volume * 0.7 }); }
    if (was === 'jumping') this.play('footsteps/land', o);
    if (act === 'swimming') { this.play('interactions/water-enter', o); this.say('characters/gasp', i, { ...o, delay: 0.35 }); }
    if (was === 'swimming') { this.play('interactions/surface', o); this.play('interactions/water-exit', { ...o, delay: 0.3 }); q.wet = this.t + 7; }
    if (was === 'climbing' && act !== 'recovering' && act !== 'resting') this.play('interactions/climb-ledge', o);
    if (act === 'staggered') { this.play('footsteps/stumble', o); this.say(r.energy < 20 ? 'characters/cramp' : 'characters/oof', i, { ...o, delay: 0.12 }); }
    if (act === 'recovering' && was !== 'resting') this.say('characters/gasp', i, o);
    if (ASLEEP.has(was) && foot) { this.play('footsteps/get-up', o); if (r.energy > 55) this.say('characters/relief', i, { ...o, delay: 0.4 }); }
    if (act === 'dancing') this.say('characters/laugh', i, { ...o, delay: 0.5 });
    if (was === 'sheltering' && foot) this.say('characters/relief', i, o);
  }

  // --- Feet, hands and arms ------------------------------------------------------------------------------------------------
  private step(i: number, r: RowView, d: RacerDetail | undefined, q: Runner, pose: Pose, volume: number, rank: number, own: boolean): void {
    const o = { at: r, volume, rank };
    if (pose === 'swim') { this.play(q.steps % 3 === 2 ? 'interactions/swim-kick' : 'interactions/swim-stroke', o); if (q.steps % 6 === 4) this.play('interactions/swim-breath', { ...o, volume: volume * 0.8 }); return; }
    if (pose === 'climb') {
      this.play(q.steps % 2 ? 'interactions/climb-grip' : 'interactions/climb-scrape', o);
      if (q.steps % 7 === 3) this.play('interactions/climb-stones', { ...o, volume: volume * 0.8 });
      if (q.steps % 9 === 5) this.play('interactions/rope', { ...o, volume: volume * 0.7 });
      if (q.steps % 11 === 7) this.play('interactions/carabiner', { ...o, volume: volume * 0.7 });
      if (q.steps % 13 === 9) this.say('characters/effort', i, { ...o, volume: volume * 0.7 }); return;
    }
    const run = pose === 'run' || pose === 'sprint', id = this.ground(r, run), heavy = d ? clamp((d.weight / Math.max(1, d.carry)) * 0.12, 0, 0.14) : 0, loud = (pose === 'walk' ? 0.62 : pose === 'run' ? 0.86 : 1) * (1 + heavy);
    this.a.start(id, { ...o, volume: volume * loud, rate: (q.steps % 2 ? 1.015 : 0.985) * (1 - heavy * 0.5) });
    if (!own || !run) return;
    if (q.steps % 4 === 1) this.play('footsteps/cloth', o);
    if (d && d.inv.length > 2 && q.steps % 6 === 3) this.play('footsteps/backpack', o);
    if (d && Object.keys(d.equip).length > 2 && q.steps % 10 === 7) this.play('footsteps/rattle', o);
  }
  /** What is under somebody's feet right now, with rain, streams and bridges. */
  private ground(r: RowView, run: boolean): string {
    const S = this.S, e = S.map.edges[r.edge], g = this.a.m.triggers.ground[e.terrain], ob = this.obstacleAt(r)?.ground;
    if (ob) return ob;
    if (DOWNFALL.has(S.weather.id) && S.weather.intensity > 0.45 && g.wet && e.terrain !== 'cave') return g.wet;
    if (S.weather.id === 'snow' && S.weather.intensity > 0.5 && TERRAIN[e.terrain].mode === 'run' && e.terrain !== 'cave') return 'footsteps/snow';
    // Roads cross rivers on wooden bridges.
    if (this.near.river && e.terrain !== 'river' && TERRAIN[e.terrain].mode === 'run' && S.terrain.wet(r.x, r.y, 0)) return 'footsteps/wood';
    return g.in?.[e.region] ?? (run ? g.run : g.walk);
  }
  private obstacleAt(r: RowView): { bed?: unknown; work?: { id: string; every: Every }; ground?: string } | null { const o = this.S.world?.obs.find((x) => !x.cleared && x.edge === r.edge && Math.abs(x.s - r.s) < 14); return o ? this.a.m.triggers.obstacles[o.type] ?? null : null; }

  // --- Breath and heart ------------------------------------------------------------------------------------------------------
  private breathe(i: number, r: RowView, q: Runner, far: number, own: boolean, onWheels: boolean): void {
    if (!own && far > 13) return;
    const T = this.a.m.triggers, act = r.act, calm = this.a.settings.calm ? 1.7 : 1, still = ASLEEP.has(act), W = this.S.weather, hot = W.id === 'heat' && W.intensity > 0.3, last = this.finalStretch(r);
    let k = T.stages.length - 1; while (k > 0 && r.energy >= T.stages[k].below) k--;
    // Climbing, swimming and the last steps take more breath than the bar shows.
    const hard = act === 'climbing' || act === 'swimming' || act === 'stairs' || act === 'fighting' ? 1 : 0, s = T.stages[Math.min(T.stages.length - 1, still || onWheels ? k : Math.max(k, hard + (last > 0.6 ? 1 : 0)))];
    if (this.t > q.breath && act !== 'swimming') {
      const quiet = (act === 'finished' || onWheels || r.speed < 0.4) && !still && r.energy > 40;
      if (q.breath && !quiet) this.say(act === 'sleeping' ? 'characters/snore' : still && r.energy < 60 ? 'characters/breath-recover' : hot && r.energy < 75 ? 'characters/breath-heat' : s.breath, i, { at: r, volume: s.volume * (own ? 1 : 0.55), rank: own ? 0 : -1 });
      const e = act === 'sleeping' ? [3, 3.8] : still ? [2.5, 3.1] : s.every, faster = last > 0 ? 1 - last * 0.25 : 1; q.breath = this.t + (e[0] + this.random() * (e[1] - e[0])) * calm * faster;
    }
    if (s.effort && !still && !onWheels && r.speed > 1 && this.t > q.effort) { if (q.effort) this.say(r.energy < 25 ? 'characters/effort-big' : 'characters/effort', i, { at: r, volume: own ? 0.8 : 0.45, rank: own ? 0 : -1 }); q.effort = this.t + (s.effort[0] + this.random() * (s.effort[1] - s.effort[0])) * calm; }
    if (!own) return;
    const heart = s.heart && r.energy < 25 ? s.heart : last > 0.25 && act !== 'finished' ? { id: 'characters/heartbeat', every: 1.05 - last * 0.4, volume: 0.35 + last * 0.4 } : null;
    if (heart && this.t > this.f.heart) { this.f.heart = this.t + heart.every; this.a.start(heart.id, { volume: heart.volume }); }
  }
  /** Hunger, thirst, cold and good news of the body, for the racer the camera is with. */
  private body(): void {
    const S = this.S, i = this.f.who, d = S.detail[i], r = S.rows[i], f = this.f, T = this.a.m.triggers; if (!d || !r || S.phase !== 'racing') return;
    if (d.finish === null && this.t > f.needs) {
      const N = T.needs, W = S.weather, terrain = S.map.edges[r.edge].terrain, cold = (W.id === 'snow' && W.intensity > 0.3) || (terrain === 'snow' && this.random() < 0.5), l = [...(d.hunger < N.hunger ? ['h'] : []), ...(d.hydration < N.thirst ? ['t'] : []), ...(cold && !d.equip.body ? ['c'] : [])], w = l[Math.floor(this.random() * l.length)];
      f.needs = this.t + N.every[0] + this.random() * (N.every[1] - N.every[0]);
      if (w === 'h') this.play('characters/stomach', { at: r }); else if (w === 't') this.play('characters/swallow', { at: r }); else if (w === 'c') this.say('characters/shiver', i, { at: r });
    }
    const urgent = d.finish !== null ? '' : r.energy < 10 && !ASLEEP.has(r.act) ? 'Energy almost gone' : d.hydration < 6 ? 'Drink something soon' : d.hunger < 6 ? 'Eat something soon' : '';
    if (urgent && this.t > f.warn && i === S.me) { f.warn = this.t + 24; this.play('events/critical', { caption: urgent }); }
    if (r.energy >= 99.5 && f.low) { f.low = false; this.play('abilities/energy-full'); } else if (r.energy < 70) f.low = true;
    if (r.energy - f.energy > 14 && d.finish === null) this.later(0.7, () => { this.say('characters/relief', i, { at: r }); }); f.energy = r.energy;
    const got = d.money - f.money; f.money = d.money; if (got >= 3 && !this.a.recent('items/sell', 1.5)) this.play('items/coins');
    if (d.xp !== f.xp) { if (d.xp - f.xp >= 4) this.play('abilities/experience'); f.xp = d.xp; }
    const mods = new Set(d.mods.map((m) => m.key + m.label)), fresh = d.mods.filter((m) => !f.mods.has(m.key + m.label)); f.mods = mods;
    if (fresh.length) this.later(0.35, () => { this.play(fresh.some((m) => !m.good) ? 'abilities/debuff' : 'abilities/buff'); });
    const ready = d.ability.left <= 0; if (ready && !f.ready && d.finish === null) this.play('abilities/ability-ready'); f.ready = ready;
    const top = d.j.recent.at(-1); if (top && top.t > f.got) { f.got = top.t; const tier = TIERS.indexOf(ITEMS[top.item]?.rarity ?? 'common'); this.play(`items/find-${TIERS[Math.max(0, tier)]}`, {}); }
    this.ranking(i, r);
  }
  /** Overtaking and being overtaken. Only what changes for the racer in question, never the whole table. */
  private ranking(i: number, r: RowView): void {
    const S = this.S, f = this.f, was = f.rank, ranks = S.latest.map((q) => q[11]), old = f.ranks; f.rank = r.rank; f.ranks = ranks;
    if (!old.length || S.t < 8 || r.act === 'finished' || S.rows[i].rank === was) return;
    if (r.rank === 1) this.play('events/first-place'); else if (r.rank <= 3 && was > 3) this.play('events/top-three'); else this.play(r.rank < was ? 'events/overtake' : 'events/overtaken');
  }

  // --- Everything on wheels ---------------------------------------------------------------------------------------------------
  /** Returns whether the racer sits in or on something. Passengers hear the engine of the driver. */
  private engine(i: number, r: RowView, d: RacerDetail | undefined, q: Runner, dt: number, own: boolean, busy: boolean, drivers: Set<number>): boolean {
    const a = this.a, S = this.S, T = a.m.triggers, v = d?.vehicle ?? null, passenger = d?.ride != null, at = r, rank = own ? 0 : -1, vol = own ? 1 : 0.8;
    if (!v || !d) { if (q.car) { if (busy && r.act !== 'finished') this.a.start(T.vehicles[q.car.type].stop, { at, volume: vol, rank }); q.car = null; } return false; }
    const D = T.vehicles[v.type], def = VEHICLES[v.type], rolling = WHEELS.has(r.act), sits = rolling || r.act === 'stranded' || r.act === 'choosing' || r.act === 'ready';
    if (!q.car || q.car.id !== v.id) { const known = q.car !== null || q.logT >= 0; q.car = { id: v.id, type: v.type, fault: v.fault, gear: 0, at: this.t }; if (known && busy) this.a.start(D.start, { at, volume: vol, rank }); }
    const c = q.car;
    if (v.fault !== c.fault) { c.fault = v.fault; if (v.fault && T.faults[v.fault]) { const F = T.faults[v.fault], cap = own ? F.caption : undefined; this.a.start(F.hit, { at, volume: vol, rank: own ? 1 : -1, caption: cap, quiet: !own }); if (F.then) this.later(0.9, () => { this.a.start(F.then!, { at, volume: vol * 0.9, rank }); }); } }
    if (!sits) return false;
    if (passenger && (drivers.has(v.id) || !own)) return true; drivers.add(v.id);
    const k = clamp(r.speed / Math.max(1, def.maxSpeed), 0, 1.15), edge = S.map.edges[r.edge], soft = edge.terrain, ill = 1 - v.dur / Math.max(1, v.maxDur), dry = def.energy !== 'none' && v.fuel < 0.14, load = clamp(q.pull / 4, -0.4, 1), broken = !!v.fault && v.fault !== 'flat';
    // The gearbox: within a gear the engine climbs, and falls back when the next one is in.
    const G = D.gears, g = G > 1 ? Math.min(G - 1, Math.floor(clamp(k, 0, 0.999) * G)) : 0, into = G > 1 ? clamp(k * G - g, 0, 1) : k;
    if (g !== c.gear) { if (busy && rolling && this.t - c.at > 0.5) { if (D.shift) this.a.start(D.shift, { at, volume: vol * 0.8, rank }); if (D.boost && g > c.gear) this.later(0.05, () => { this.a.start(D.boost!, { at, volume: vol, rank }); }); } c.gear = g; c.at = this.t; }
    const [lo, hi] = D.rate, high = lo + (hi - lo) * (G > 1 ? 0.45 * (g / G) + 0.55 * (0.35 + 0.65 * into) * Math.min(1, 0.45 + g * 0.22) : k), key = `car${v.id}`;
    if (!broken) {
      const wobble = ill > 0.55 || dry ? 1 - 0.05 * Math.max(0, Math.sin(this.t * 7.3) * Math.sin(this.t * 2.9)) * (1 + ill) : 1;
      if (D.idle) a.hold(key, D.idle, { at, volume: vol * D.volume * clamp(1 - k * 5, 0, 1) * 0.8, rate: 0.96 + k, rank });
      if (rolling || D.idle) { const push = D.idle ? clamp(k * 5, 0, 1) : clamp(k * 3, 0, 1); if (D.coast && q.pull < -0.35 && k > 0.12) a.hold(key, D.coast, { at, volume: vol * D.volume * push * 0.7, rate: 0.5 + k, rank }); else a.hold(key, D.run, { at, volume: vol * D.volume * push * (0.62 + 0.3 * load + 0.2 * k), rate: high * wobble, rank }); }
    }
    if (!rolling || r.speed < 1.2) return true;
    const rough = soft === 'swamp' || (DOWNFALL.has(S.weather.id) && (soft === 'dirt' || soft === 'grass' || soft === 'forest')) ? 'vehicles/tyre-mud' : soft === 'asphalt' || soft === 'cobble' ? 'vehicles/tyre-road' : 'vehicles/tyre-gravel';
    if (def.kind !== 'board') a.hold(key, rough, { at, volume: vol * (def.kind === 'cycle' ? 0.35 : 0.6) * clamp(k * 1.2, 0, 1), rate: 0.75 + k * 0.45, rank });
    if (own && r.speed > 7) a.hold(key, 'vehicles/wind-rush', { volume: clamp((r.speed - 7) / 14, 0, 1) * (D.closed ? 0.4 : 0.85), rate: 0.85 + k * 0.3 });
    if (ill > 0.45 && def.kind !== 'board') a.hold(key, 'vehicles/rattle', { at, volume: vol * clamp((ill - 0.45) * 1.7, 0, 0.9) * (0.4 + 0.6 * k), rate: 0.8 + k * 0.4, rank });
    if (v.fault === 'flat') a.hold(key, 'vehicles/flat-flap', { at, volume: vol * 0.9, rate: 0.6 + k, rank });
    if (!busy) return true;
    // Trouble announces itself before it stops the journey.
    if (def.energy === 'fuel' && (dry || ill > 0.62) && !v.fault && this.due(`cough${v.id}`, dry && v.fuel < 0.06 ? [2, 4] : [5, 10])) this.play('vehicles/sputter', { at, volume: vol, rank: own ? 1 : -1, quiet: !own, caption: dry ? 'Fuel is running out' : 'The engine is failing' });
    if (def.energy === 'battery' && dry && !v.fault && own && this.due(`amp${v.id}`, [6, 9])) this.play('vehicles/battery-warning', { caption: 'Battery almost empty' });
    if (q.pull < -2.2 && r.speed > 2.5) this.a.start(D.brake, { at, volume: vol, rank });
    if (D.boost && q.pull > 4 && r.speed < 9 && soft === 'asphalt') this.play('vehicles/tyre-squeal', { at, volume: vol * 0.7, rank });
    if (D.rough && soft !== 'asphalt' && soft !== 'cobble' && this.due(`susp${v.id}`, [1.4, 3.4])) this.a.start(D.rough, { at, volume: vol * (0.4 + 0.6 * k), rank });
    if (rough === 'vehicles/tyre-mud' && q.pull > 1.6 && def.kind === 'motor' && this.due(`spin${v.id}`, [2, 5])) this.play('vehicles/mud-spin', { at, volume: vol, rank });
    if (D.horn && !own && this.f.who >= 0 && this.due(`horn${v.id}`, [9, 26])) { const p = S.rows[this.f.who]; if (p.speed < r.speed - 2 && Math.hypot(p.x - r.x, p.y - r.y) < 26) this.a.start(D.horn, { at, volume: 0.8, rank }); }
    return true;
  }

  // --- Contests --------------------------------------------------------------------------------------------------------------------
  private combat(): void {
    const S = this.S, live = new Set<number>();
    for (const c of S.combats) {
      live.add(c.id); const was = this.fights.get(c.id), own = c.a.includes(this.f.who) || c.b.includes(this.f.who), o = { at: { x: c.x, y: c.y }, volume: own ? 1 : 0.65, rank: own ? 0 : -1 };
      if (!was) { this.fights.set(c.id, { t: c.t, next: c.next + c.t, log: [...c.log] }); if (c.t < 2) this.play('combat/start', o); continue; }
      const round = c.next + c.t > was.next + 0.5; was.next = c.next + c.t; was.t = c.t;
      let k = Math.min(was.log.length, c.log.length); while (k > 0 && was.log.slice(-k).join('\n') !== c.log.slice(0, k).join('\n')) k--;
      const fresh = c.log.slice(k); was.log = [...c.log];
      if (round) this.round(c, fresh, o);
      for (const line of fresh) for (const n of this.notes) if (n.re.test(line)) { const who = S.detail.findIndex((d) => line.startsWith(d.name)); this.count_(`note ${n.re.source}`); this.cue(n.play, Math.max(0, who), o); break; }
    }
    for (const id of this.fights.keys()) if (!live.has(id)) this.fights.delete(id);
  }
  /** One exchange: everybody shows what they chose, and what met what decides how it sounds. */
  private round(c: CombatView, notes: string[], o: Options): void {
    const T = this.a.m.triggers, side = (id: string) => (id === 'npc' ? 1 : c.a.includes(Number(id)) ? 0 : 1), all = Object.entries(c.last), slipped = notes.some((n) => /dodged/.test(n));
    for (const [id, act] of all) {
      const def = T.combat[act]; if (!def) continue;
      const who = id === 'npc' ? 2 : Number(id), foes = all.filter(([q]) => side(q) !== side(id)).map(([, x]) => x), wait = 0.05 + this.random() * 0.22 + (side(id) ? 0.3 : 0), hits = act === 'attack' || act === 'heavy' || act === 'special';
      const list = hits && slipped && foes.includes('dodge') ? [def.act[0]] : act === 'defend' && !foes.some((x) => x === 'attack' || x === 'heavy' || x === 'special') ? [] : def.act;
      this.count_(`combat ${act}`); this.later(wait, () => { this.cue(list, who, { ...o, rank: this.mine(who) ? 1 : o.rank }); });
    }
  }

  // --- Obstacles, houses and dangers ---------------------------------------------------------------------------------------------------
  private changes(): void {
    const S = this.S, T = this.a.m.triggers, first = this.obs.size === 0;
    for (const o of S.world?.obs ?? []) {
      if (this.obs.has(o.id)) continue; this.obs.add(o.id);
      if (first || !o.dyn) continue;
      const p = worldPos(S.map.edges[o.edge], o.s, 0), d = T.obstacles[o.type]; if (d?.near?.length) this.a.start(d.near[0].id, { at: p });
      const falls = ({ fallentree: 'interactions/tree-fall', rockfall: 'interactions/rockslide', brokenbridge: 'interactions/bridge-collapse', tunnel: 'interactions/tunnel-collapse', mudslide: 'weather/landslide' } as Record<string, SoundId>)[o.type]; if (falls) this.play(falls, { at: p });
    }
  }
  private places(near: number[]): void {
    const S = this.S, a = this.a, T = a.m.triggers, reach = 75;
    for (const o of S.world?.obs ?? []) {
      if (o.cleared) continue; const d = T.obstacles[o.type]; if (!d || (!d.bed && !d.near)) continue;
      const p = worldPos(S.map.edges[o.edge], o.s, 0); if (Math.hypot(p.x - a.ear.x, p.y - a.ear.y) > reach) continue;
      // A swamp hole in the middle of a swamp does not start the swamp a second time.
      if (d.bed && !this.land.has(d.bed.loop)) a.hold(`ob${o.id}`, d.bed.loop, { at: p, volume: d.bed.volume });
      for (const q of d.near ?? []) if (this.due(`ob${o.id}/${q.id}`, q.every)) this.a.start(q.id, { at: p, volume: q.volume });
    }
    // Inside a house: its own room, and the work that is done there
    for (const i of near) {
      const q = this.runner(i), r = S.rows[i], own = this.mine(i); if (!q.inside) continue;
      const B = T.buildings[q.inside], o = { at: r, volume: own ? 1 : 0.5, rank: own ? 0 : -1 };
      // The last moment of a meal, a treatment or a lesson
      if (r.task < 0 && q.task > 0.8 && B.done) { this.count_(`done ${q.inside}`); this.a.start(B.done, o); }
      q.task = r.task;
      if (S.detail[i].atNode === null) { if (own) this.play('environment/door', o); q.inside = null; q.task = -1; continue; } if (own && B.bed) a.hold('house', B.bed.loop, { volume: B.bed.volume });
      if (r.task >= 0) for (const w of B.work) if (this.due(`in${i}/${w.id}`, w.every)) this.a.start(this.voice(w.id, i).id, o);
    }
  }
  /** The hazards of the player: heard before they can be seen, louder until they are here. */
  private danger(dt: number): void {
    void dt;
    const S = this.S, k = S.inControl ? S.self?.j?.test ?? null : null, me = S.me !== null ? S.rows[S.me] : null; if (!me) return;
    if (k && k.hazard) {
      const H = this.a.m.triggers.hazards[k.hazard]; if (!H) return; const hit = k.beats[0]?.[0] ?? (k.from + k.end) / 2, near = clamp(1 - (hit - S.now()) / Math.max(0.6, hit - k.from), 0, 1), gone = k.beats.length && S.now() > (k.beats.at(-1)![0] + 0.8);
      const at = { x: me.x + me.tx * (30 - near * 28), y: me.y + me.ty * (30 - near * 28) - (1 - near) * 5 };
      if (this.hazard !== k.from) { this.hazard = k.from; this.count_(`hazard ${k.hazard}`); this.a.start(H.start, { at, caption: H.caption }); this.play('events/alert'); }
      if (H.loop && !gone) this.a.hold('hazard', H.loop, { at, volume: 0.35 + near * 0.65, rank: 1 });
      if (k.id === 'current' && Math.abs(k.tilt) > 0.72) this.under(me);
    }
    if (this.dip > this.t) this.a.hold('dip', 'interactions/underwater', { volume: 1 });
  }
  /** The water closes over somebody's head for a moment. */
  private under(at: Place): void { if (this.dip > this.t - 3) return; this.dip = this.t + 1.7; this.play('interactions/dive', { at }); this.later(1.8, () => { this.play('interactions/surface', { at }); if (this.f.who >= 0) this.say('characters/gasp', this.f.who, { at }); }); }

  // --- Diaries and news ---------------------------------------------------------------------------------------------------------------------
  private diaries(near: Set<number>): void {
    for (let i = 0; i < this.S.detail.length; i++) {
      const d = this.S.detail[i], q = this.runner(i), key = (e: LogEntry) => `${e.t}|${e.text}`, last = d.log.at(-1);
      if (q.logT < 0) { q.logT = last?.t ?? 0; q.log = last ? key(last) : ''; q.inside = this.house(d); continue; }
      if (!last || key(last) === q.log) continue;
      const at = d.log.findLastIndex((e) => key(e) === q.log), fresh = at >= 0 ? d.log.slice(at + 1) : d.log.filter((e) => e.t > q.logT); q.log = key(last); q.logT = last.t;
      for (const e of fresh) { if (e.kind === 'place' && /^Entered the /.test(e.text)) q.inside = this.house(d); if (near.has(i) || i === this.S.me) this.entry(i, e); }
    }
  }
  private house(d: RacerDetail): BuildingId | null { const n = d.atNode === null ? undefined : this.S.map.nodes[d.atNode], e = d.log.findLast((q) => q.kind === 'place' && /^Entered the /.test(q.text)); return n && e ? n.buildings.find((b) => e.text.startsWith(`Entered the ${BUILDINGS[b.type].name.toLowerCase()} in`))?.type ?? null : null; }
  /** Something was written into a racer's diary. The first rule that fits decides. */
  private entry(i: number, e: LogEntry): void {
    const own = this.mine(i), me = i === this.S.me && this.S.inControl, r = this.S.rows[i], o: Options = { at: own || me ? null : r, volume: own || me ? 1 : 0.6, rank: own || me ? 1 : -1, quiet: !own }, slow = (this.S.session?.dev?.speed ?? 1) <= 2.5, T = this.a.m.triggers;
    if (!slow && !own) return;
    if (e.kind === 'obstacle') {
      const w = /^(Beat the|Failed at the|Got past the|Second chance on the) ([^:(]+?)(?::| the slow| \(|$)/.exec(e.text), id = w && this.byName.get(w[2].trim().toLowerCase()), d = id ? T.obstacles[id] : null;
      if (w && d) { const good = w[1] !== 'Failed at the'; this.count_(`obstacle ${good ? 'beat' : 'fail'} ${id}`); this.cue(good ? d.beat : d.fail, i, { ...o, at: r }); if (!good) this.say('characters/oof', i, { at: r, volume: o.volume, delay: 0.25 }); return; }
    }
    if (e.kind === 'place' && /^Entered the /.test(e.text)) { const b = this.runner(i).inside; if (b) { this.count_(`enter ${b}`); this.a.start(T.buildings[b].enter, { ...o, at: r }); return; } }
    if (/Swallowed half the river/.test(e.text)) { if (own) this.under(r); else this.play('interactions/dive', { at: r }); }
    for (const { r: q, re } of this.rules.get(`log:${e.kind}`) ?? []) {
      if (!re.test(e.text)) continue;
      if (q.hear === 'near' || own || (q.hear === 'player' && me) || (q.hear === 'own' && me)) { this.count_(`log:${e.kind} ${q.match}`); this.cue(q.play, i, q.hear === 'near' ? { ...o, at: r } : o); }
      return;
    }
  }
  private news(e: FeedEvent): void {
    if (e.t < this.S.t - 6) return;
    const at = e.x !== undefined && e.y !== undefined ? { x: e.x, y: e.y } : this.S.rows[e.racer] ?? null;
    if (e.kind === 'finish' && e.racer >= 0) { this.arrive(e.racer); return; }
    for (const { r, re } of this.rules.get(`feed:${e.kind}`) ?? []) {
      if (!re.test(e.text)) continue;
      const own = e.racer >= 0 && this.mine(e.racer); if ((r.hear === 'own' && !own) || (r.hear === 'player' && e.racer !== this.S.me)) return;
      // What happens on the other side of the island stays there, even when the sound itself has no place.
      if (r.hear === 'near' && !own && at && Math.hypot(at.x - this.a.ear.x, at.y - this.a.ear.y) > 90) return;
      this.count_(`feed:${e.kind} ${r.match}`); this.cue(r.play, Math.max(0, e.racer), r.hear === 'near' ? { at, rank: -1 } : { rank: 0 }); return;
    }
  }
  private count_(k: string): void { this.heard.set(k, (this.heard.get(k) ?? 0) + 1); }

  // --- Questions, offers and windows -----------------------------------------------------------------------------------------------------------
  private controls(): void {
    const S = this.S, s = S.self, p = this.panel;
    if (S.panel !== p.panel) {
      const was = p.panel, now = S.panel; p.panel = now;
      if (now) this.play(now === 'inventory' ? 'items/inventory-open' : 'ui/panel-open'); else this.play(was === 'inventory' ? 'items/inventory-close' : 'ui/panel-close');
    }
    if (S.selected !== p.who) { p.who = S.selected; if (S.panel === 'status') this.play('ui/racer-select'); }
    if (S.ping !== p.ping) { p.ping = S.ping; if (S.ping) this.play('ui/map-select'); }
    if (S.fullMap !== p.map) { p.map = S.fullMap; this.play(S.fullMap ? 'ui/map-open' : 'ui/map-close'); }
    if (!s || !S.inControl) return;
    const node = s.junction?.node ?? -1; if (node !== this.junction) { this.junction = node; if (node >= 0 && s.junction!.routes.length > 1) this.play('events/junction'); }
    for (const o of s.offers) { if (this.offers.has(o.id)) continue; this.offers.add(o.id); if (o.to === S.me) this.play(o.kind === 'challenge' ? 'events/danger' : 'interactions/coop-ask', { caption: o.kind === 'challenge' ? `${S.detail[o.from]?.name} challenges you` : `${S.detail[o.from]?.name} has an offer` }); }
  }
  /** Somebody at the roadside calls out. */
  meet(enc: string): void { const e = JOURNEY[enc]; if (!e) return; const k = e.sound ?? (e.sudden ? 'danger' : 'talk'); this.count_(`meet ${k}`); this.cue(this.a.m.triggers.encounters[k], this.random() < 0.5 ? 0 : 1); }

  // --- The last steps and the bell ----------------------------------------------------------------------------------------------------------------
  /** 0 at the first of the 999 steps, 1 at the top. */
  private finalStretch(r: RowView): number { const e = this.S.map.edges[r.edge]; return e.terrain === 'steps' && r.act !== 'finished' ? clamp(r.s / e.length, 0.001, 1) : 0; }
  private finale(row: RowView | null, busy: boolean): void {
    const S = this.S, a = this.a, f = S.map.nodes[S.map.finish], at = { x: f.x, y: f.y }, k = row ? this.finalStretch(row) : 0, last = k > 0.9;
    const party = this.rung > 0 ? clamp(1 - (this.t - this.rung) / 26, 0, 1) : 0;
    // The winner's scene brings its own crowd. This one falls silent when the rope is pulled, and takes over as that one gets tired.
    const hush = clamp(1 - (this.scene - this.t) / 6, 0, 1);
    if (k > 0 || party > 0 || Math.hypot(f.x - a.ear.x, f.y - a.ear.y) < 150) a.hold('top', 'victory/crowd-roar', { at, volume: Math.max(0.12 + 0.6 * k * k + (last ? 0.25 : 0), party) * hush });
    if (!busy || k <= 0) return;
    if (k > 0.35 && this.due('shout', last ? [2.5, 4.5] : [7, 13])) this.play('victory/crowd-cheer', { at, volume: 0.35 + k * 0.5 });
    if (last && this.due('clap', [3, 5])) this.play('victory/applause', { at, volume: 0.8 });
  }
  /** A racer rings the golden bell. */
  private arrive(who: number): void {
    const S = this.S, a = this.a, F = a.m.triggers.finish, node = S.map.nodes[S.map.finish], at = { x: node.x, y: node.y }, place = S.latest[who]?.[11] ?? 15, own = this.mine(who) || who === S.me, close = Math.hypot(node.x - a.ear.x, node.y - a.ear.y) < 170;
    this.count_(own ? 'finish own' : close ? 'finish near' : 'finish far');
    if (!own && !close) { this.cue(F.far, who); return; }
    this.rung = this.t; const o: Options = own ? { rank: 1 } : { at, volume: 0.7 };
    if (place === 1) {
      this.scene = this.t + LENGTH; this.cue(F.triumph, who, own ? o : { at, volume: 0.85 });
      for (const [t, x, y] of BURSTS) this.later(t, () => { this.onFirework?.(at.x + x, at.y + y); });
      return;
    }
    this.cue(F.bell, who, o);
    if (own || place <= 3) this.later(own ? 2.6 : 1.4, () => { this.cue(F.places[place - 2] ?? F.rest, who, own ? { rank: 1 } : { at, volume: 0.55 }); });
    if (own || place <= 3) for (const [t, x, y] of FIREWORKS.slice(0, place <= 3 ? 4 : 2)) { this.later(t - 0.95, () => { this.play('victory/firework-rise', { at: { x: at.x + x, y: at.y } }); }); this.later(t, () => { this.play('victory/firework', { at: { x: at.x + x, y: at.y } }); this.onFirework?.(at.x + x, at.y + y); }); }
  }
  /** The player's own best result so far. */
  record(): void { this.later(6.2, () => { this.later(this.scene - this.t, () => { this.cue(this.a.m.triggers.finish.record, this.S.me ?? 0, { rank: 1 }); }); }); }
}

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AudioManager, type Output, type Playing, type SoundSettings, type Start } from '../src/client/audio/engine';
import { RaceSound, type View } from '../src/client/audio/race';
import type { Channel, Manifest } from '../src/client/audio/types';
import { GameStore } from '../src/client/session/store';
import { RaceSim } from '../src/shared/sim/race';
import type { Command } from '../src/shared/sim/types';
import { combatViews, detailOf, fastRows, selfView, talesOf, worldView } from '../src/shared/sim/view';

export const FOLDER = path.resolve('public/assets/audio');
export const manifest = JSON.parse(readFileSync(path.join(FOLDER, 'manifest.json'), 'utf8')) as Manifest;
export const SOUND: SoundSettings = { master: 1, muted: false, sliders: { ambience: 1, character: 1, vehicle: 1, combat: 1, interface: 1, notification: 1, weather: 1 }, spatial: true, calm: false, heartbeat: true, soft: false, background: false, captions: true };

// The terrain paints a small picture of the island when it is created. Nobody looks at it here, so a mute canvas is enough.
const page = globalThis as unknown as { ImageData?: unknown; document?: unknown };
page.ImageData ??= class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } };
page.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => undefined, set: () => true }) }) };

const RATES = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]], RATE = [44100, 48000, 32000];
const lengths = new Map<string, number>();
/** Seconds of an MP3 file, counted frame by frame. */
export function seconds(url: string): number {
  let s = lengths.get(url); if (s !== undefined) return s;
  const b = readFileSync(path.join(FOLDER, url)); s = 0;
  for (let i = 0; i < b.length - 4;) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2) { i++; continue; }
    const old = (b[i + 1] >> 3) & 1 ? 0 : 1, rate = RATE[(b[i + 2] >> 2) & 3] / (old + 1), bits = RATES[old][b[i + 2] >> 4] * 1000; if (!bits || !rate) { i++; continue; }
    s += (old ? 576 : 1152) / rate; i += Math.floor(((old ? 72 : 144) * bits) / rate) + ((b[i + 2] >> 1) & 1);
  }
  lengths.set(url, s); return s;
}
export interface Heard { t: number; id: string; url: string; gain: number; pan: number; cut: number; rate: number; delay: number; loop: boolean; end: number }
/** Writes down what would be played instead of playing it. Sounds take as long as their files. */
export class Notebook implements Output {
  t = 0; heard: Heard[] = []; levels = new Map<Channel, number>(); volume = 1; echo = 0; under = false; private active: Heard[] = [];
  play(s: Start): Playing {
    const h: Heard = { t: this.t, id: s.id, url: s.url, gain: s.gain, pan: s.pan, cut: s.cut, rate: s.rate, delay: s.delay, loop: !!s.def.loop, end: s.def.loop ? Infinity : this.t + s.delay + seconds(s.url) / s.rate }, out = this;
    this.heard.push(h); this.active.push(h);
    return { get over() { return h.end <= out.t; }, set: (p) => { if (p.gain !== undefined) h.gain = p.gain; if (p.pan !== undefined) h.pan = p.pan; if (p.rate !== undefined) h.rate = p.rate; }, stop: (fade) => { h.end = Math.min(h.end, out.t + fade); } };
  }
  get live(): Heard[] { return (this.active = this.active.filter((h) => h.end > this.t)); }
  level(c: Channel, gain: number): void { this.levels.set(c, gain); }
  master(gain: number): void { this.volume = gain; }
  space(echo: number, under: boolean): void { this.echo = echo; this.under = under; }
}
/** Random numbers that are the same in every run. */
export function dice(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A race with sound, without a browser and without waiting. `frame` seconds pass between two pictures. */
export class Listening {
  readonly sim: RaceSim; readonly store: GameStore; readonly notes = new Notebook(); readonly audio: AudioManager; readonly race: RaceSound;
  private rev = -1; private fed = 0; private n = 0; private dt: number; sent: Command[] = [];
  constructor(o: { seed: number; racer?: number; settings?: Partial<SoundSettings>; view?: () => View | null; countdown?: number; /** Seconds between two pictures. */ dt?: number; /** Another race than the usual one. */ sim?: RaceSim }) {
    const me = o.racer ?? null; this.dt = o.dt ?? 0.05;
    this.sim = o.sim ?? new RaceSim({ seed: o.seed, raceSeed: o.seed, countdown: o.countdown ?? 4, humans: me === null ? [] : [{ racer: me, name: 'Tester' }] });
    this.store = new GameStore(me === null ? 'observe' : 'single', o.seed, me, 0.07, this.sim.map); this.store.director = false;
    this.store.session = { command: (c) => { this.sent.push(c); if (me !== null) this.sim.command(me, c); }, dispose: () => undefined };
    this.publish(true); this.store.advance(0);
    this.audio = new AudioManager(manifest, this.notes, { ...SOUND, ...o.settings }, dice(o.seed)); this.race = new RaceSound(this.store, this.audio, o.view, dice(o.seed + 1));
  }
  publish(full: boolean): void {
    const s = this.sim, S = this.store, news = s.feed.filter((q) => q.id > this.fed); if (news.length) this.fed = news.at(-1)!.id;
    const world = full && s.worldRev !== this.rev; if (world) this.rev = s.worldRev;
    S.apply({ t: s.t, phase: s.phase, fast: fastRows(s), combats: combatViews(s), feed: news, ...(full ? { detail: s.racers.map((r) => detailOf(s, r, true)), weather: s.weather, tales: talesOf(s) } : {}), ...(world ? { world: worldView(s) } : {}), ...(full && S.me !== null ? { self: selfView(s, S.me) } : {}) });
  }
  /** One picture. */
  step(sound = true): void {
    const dt = this.dt; if (this.sim.phase !== 'finished') this.sim.step(dt);
    this.publish(this.n++ % Math.max(1, Math.round(0.25 / dt)) === 0 || this.sim.phase === 'finished'); this.store.advance(dt);
    if (sound) this.listen(dt);
  }
  listen(dt: number): void { this.race.update(dt); this.audio.tick(dt); this.notes.t += dt; }
  run(secs: number, each?: () => void): void { for (let t = 0; t < secs; t += this.dt) { this.step(); each?.(); } }
}

/** Listens to whole races from the first second to the last, once beside one racer and once with a camera that keeps moving. */
export function listen(seed: number, follow: number, every: number) {
  const L = new Listening({ seed, dt: 0.1 }); L.store.follow = follow; let most = 0, loops = 0, loud = 0, frames = 0, sum = 0, cut = every;
  const minute: number[] = [], ends = new Set<string>();
  while (L.sim.phase !== 'finished' && L.sim.t < 2600) {
    const n = L.notes.heard.length; L.step(); frames++;
    if (every && L.sim.t > cut) { cut += every; L.store.followRacer((L.store.follow! + 4) % 15); }
    const live = L.audio.count, l = L.audio.loops; sum += live; most = Math.max(most, live - l.length); loops = Math.max(loops, l.length); const m = Math.floor(L.notes.t / 60); minute[m] = (minute[m] ?? 0) + L.notes.heard.length - n;
    if (frames % 20 === 0) loud = Math.max(loud, L.notes.live.reduce((q, h) => q + h.gain, 0));
    if (new Set(l).size < l.length && l.some((id, i) => l.indexOf(id) !== i && !/^vehicles|^weather\/flood|^environment\/river|quicksand|current/.test(id))) ends.add(l.join());
  }
  L.run(4); return { L, most, loops, loud, minute, ends: [...ends], mean: sum / frames, by: L.notes.heard.reduce((q, h) => q.set(h.id, (q.get(h.id) ?? 0) + 1), new Map<string, number>()) };
}

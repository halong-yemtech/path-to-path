import type { Caption } from './captions';
import { CHANNELS, type Channel, type Manifest, type SliderId, type SoundDef, type SoundId } from './types';

/** What the engine needs from the outside. The browser gives it Web Audio, the tests a notebook. */
export interface Playing {
  set(p: { gain?: number; pan?: number; rate?: number; cut?: number }, secs: number): void;
  stop(fade: number): void;
  readonly over: boolean;
}
export interface Start { id: string; url: string; def: SoundDef; gain: number; pan: number; rate: number; /** Low-pass in hertz. */ cut: number; delay: number; /** Seconds a sound may come late because its file is still being loaded. */ patience: number }
export interface Output {
  play(s: Start): Playing | null;
  /** Volume of a channel, reached within `secs`. */
  level(c: Channel, gain: number, secs: number): void;
  master(gain: number): void;
  /** Echo from 0 to 1 (caves and canyons), and whether the ears are under water. */
  space(echo: number, under: boolean): void;
}
export interface SoundSettings {
  sliders: Record<SliderId, number>; master: number; muted: boolean; spatial: boolean; calm: boolean; heartbeat: boolean; soft: boolean; background: boolean; captions: boolean;
}
export interface Place { x: number; y: number }
export interface Options {
  at?: Place | null; volume?: number; rate?: number; delay?: number; /** Added to the priority: 1 for the own racer, -1 for somebody else. */ rank?: number;
  /** No caption, although the sound has one. */ quiet?: boolean; caption?: string;
}
interface Voice { id: string; key: string; def: SoundDef; p: Playing; prio: number; gain: number; local: boolean; seen: number; born: number; /** Seconds to full volume, for loops. */ rise: number; set: number }

/** Before the first touch of the page, and in browsers without sound. Warnings can still be read. */
export const SILENT: Output = { play: () => null, level: () => undefined, master: () => undefined, space: () => undefined };
const LOCAL = new Set<Channel>(['movement', 'voice', 'ambience', 'vehicles', 'combat', 'weather']);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How much of a sound is left at a distance. The first metres do not matter, the last ones fade to nothing. */
export const falloff = (d: number, reach: number): number => (d <= 5 ? 1 : d >= reach ? 0 : (1 - (d - 5) / (reach - 5)) ** 1.8);

/**
 * The audio manager. It decides what may be heard: volumes, distance, how often and how many at once, and who has to
 * make room. Loops are not started and stopped but held: whoever wants to hear one says so in every frame, and a loop
 * that nobody mentions any more fades out. That way no loop can be forgotten.
 */
export class AudioManager {
  readonly ear = { x: 0, y: 0, span: 34 };
  /** 1 in the middle of things, less while the whole map is open. */
  overview = 1;
  time = 0;
  onCaption: ((c: Caption) => void) | null = null;
  private voices: Voice[] = [];
  private last = new Map<string, number>();
  private take = new Map<string, number>();
  private frame = 0;
  private duckUntil = 0; private duckNow = 1;
  private levels = new Map<Channel, number>();
  private echo = 0; private under = false;
  stats = { played: 0, dropped: 0, far: 0, peak: 0 };

  constructor(readonly m: Manifest, public out: Output, public settings: SoundSettings, private random: () => number = Math.random) { this.apply(settings); }

  /** Goes on with another output. Loops start again there by themselves. */
  connect(out: Output): void { this.silence(0); this.out = out; this.apply(this.settings); out.space(this.echo, this.under); }
  def(id: string): SoundDef { const d = this.m.sounds[id]; if (!d) throw new Error(`There is no sound called ${id}`); return d; }
  get count(): number { return this.voices.length; }
  get loops(): string[] { return this.voices.filter((v) => v.key).map((v) => v.id); }
  apply(s: SoundSettings): void { this.settings = s; this.out.master(s.muted ? 0 : clamp(s.master, 0, 1) ** 1.6); this.level(0.08, true); }

  /** Plays a sound once. Returns whether it was started. */
  play(id: SoundId, o: Options = {}): boolean { return this.start(id, o); }
  /** The same for ids that come out of the manifest itself. */
  start(id: string, o: Options = {}): boolean {
    const d = this.def(id), s = this.settings;
    if (d.loop) return false;
    if (id.startsWith('characters/heartbeat') && !s.heartbeat) return false;
    const w = this.where(d, o.at); if (!w) { this.stats.far++; return false; }
    const was = this.last.get(id) ?? -1e9, wait = d.cooldown * (s.calm && d.often ? 1.8 : 1);
    if (this.time - was < wait) return false;
    if (d.caption && !o.quiet && s.captions) this.onCaption?.({ text: o.caption ?? d.caption, side: this.side(o.at) });
    const gain = this.loud(d, o.volume ?? 1) * w.gain, prio = clamp(d.priority + (o.rank ?? 0), 1, 4);
    if (gain < 0.004) return false;
    if (!this.room(id, d, prio, gain)) { this.stats.dropped++; return false; }
    this.last.set(id, this.time);
    if (d.duck) this.duckUntil = Math.max(this.duckUntil, this.time + (o.delay ?? 0) + d.duck);
    const p = this.out.play({ id, url: this.file(id, d), def: d, gain, pan: w.pan, rate: (o.rate ?? 1) * (1 + (this.random() * 2 - 1) * d.pitch), cut: s.soft && d.impact ? Math.min(w.cut, 2600) : w.cut, delay: o.delay ?? 0, patience: prio === 4 ? 2.5 : 0.3 });
    if (!p) return false;
    this.voices.push({ id, key: '', def: d, p, prio, gain, local: LOCAL.has(d.channel), seen: 0, born: this.time, rise: 0, set: 0 }); this.stats.played++; this.stats.peak = Math.max(this.stats.peak, this.voices.length);
    return true;
  }
  /** Keeps a loop running for one more frame. `key` tells two loops of the same sound apart. */
  hold(key: string, id: string, o: Options = {}): void {
    const d = this.def(id), k = `${key}:${id}`, w = this.where(d, o.at), gain = w ? this.loud(d, o.volume ?? 1) * w.gain : 0, v = this.voices.find((q) => q.key === k);
    if (!w || gain < 0.004) return;
    const rate = o.rate ?? 1;
    if (v) {
      v.seen = this.frame; v.gain = gain; if (this.time - v.set < 0.05) return;
      v.set = this.time; v.p.set({ gain: gain * Math.min(1, (this.time - v.born) / v.rise), pan: w.pan, rate, cut: w.cut }, 0.14); return;
    }
    const prio = clamp(d.priority + (o.rank ?? 0), 1, 4), loops = this.voices.filter((q) => q.key);
    if (loops.length >= this.m.mix.loops || loops.filter((q) => q.id === id).length >= d.max) { const weak = loops.filter((q) => q.prio < prio || (q.prio === prio && q.gain < gain * 0.6)).sort((a, b) => a.prio - b.prio || a.gain - b.gain)[0]; if (!weak) return; this.drop(weak, 0.3); }
    const p = this.out.play({ id, url: this.file(id, d), def: d, gain: 0, pan: w.pan, rate, cut: w.cut, delay: 0, patience: 1e9 });
    if (p) { this.voices.push({ id, key: k, def: d, p, prio, gain, local: LOCAL.has(d.channel), seen: this.frame, born: this.time, rise: d.channel === 'ambience' || d.channel === 'weather' ? 1.6 : 0.2, set: -1 }); this.stats.peak = Math.max(this.stats.peak, this.voices.length); }
  }
  /** Call once per frame, after everything that wants to be heard has said so. */
  tick(dt: number): void {
    this.time += dt;
    for (const v of [...this.voices]) if (v.key && v.seen !== this.frame) this.drop(v, v.def.channel === 'ambience' || v.def.channel === 'weather' ? 1.8 : 0.35);
    this.voices = this.voices.filter((v) => !v.p.over);
    this.frame++;
    const goal = this.time < this.duckUntil ? this.m.mix.duck : 1; this.duckNow += (goal - this.duckNow) * (1 - Math.exp(-dt * (goal < this.duckNow ? 9 : 1.6)));
    this.level(0.1);
  }
  /** Ends every sound of the world, for a cut to another place. Loops that are still wanted come back by themselves. */
  hush(fade: number): void { for (const v of [...this.voices]) if (v.local) this.drop(v, fade); }
  /** Ends everything. Buttons may finish: the press that closed the race still belongs to the player. */
  silence(fade = 0.2): void { for (const v of [...this.voices]) if (fade <= 0 || v.def.channel !== 'ui') this.drop(v, fade); this.surround(0, false); this.overview = 1; this.duckUntil = 0; }
  surround(echo: number, under: boolean): void { if (Math.abs(echo - this.echo) < 0.02 && under === this.under) return; this.echo = echo; this.under = under; this.out.space(echo, under); }
  /** Whether the sound was started within the last seconds. */
  recent(id: SoundId, secs: number): boolean { return this.time - (this.last.get(id) ?? -1e9) < secs; }

  private drop(v: Voice, fade: number): void { v.p.stop(fade); const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); }
  private loud(d: SoundDef, volume: number): number { const s = this.settings; return d.volume * volume * (s.soft && d.impact ? this.m.mix.impact : 1) * (s.calm && d.often ? 0.6 : 1); }
  /** A different take each time, never the same twice in a row. */
  private file(id: string, d: SoundDef): string {
    if (d.takes < 2) return d.file.replace('{n}', '1');
    const was = this.take.get(id) ?? -1, n = was < 0 ? Math.floor(this.random() * d.takes) : (was + 1 + Math.floor(this.random() * (d.takes - 1))) % d.takes;
    this.take.set(id, n); return d.file.replace('{n}', String(n + 1));
  }
  private side(at?: Place | null): number { return at ? clamp((at.x - this.ear.x) / this.ear.span, -1, 1) : 0; }
  private where(d: SoundDef, at?: Place | null): { gain: number; pan: number; cut: number } | null {
    if (!d.distance || !at) return { gain: 1, pan: 0, cut: 20000 };
    const dx = at.x - this.ear.x, far = Math.hypot(dx, at.y - this.ear.y), gain = falloff(far, d.distance);
    if (gain <= 0) return null;
    // Air swallows the high notes first.
    return { gain, pan: this.settings.spatial ? clamp(dx / (this.ear.span * 1.15), -0.85, 0.85) : 0, cut: 1100 + 18900 * (1 - far / d.distance) ** 1.5 };
  }
  /** Makes room for a new sound, or says that there is none. */
  private room(id: string, d: SoundDef, prio: number, gain: number): boolean {
    const once = this.voices.filter((v) => !v.key), same = once.filter((v) => v.id === id), weakest = (l: Voice[]) => [...l].sort((a, b) => a.prio - b.prio || a.gain - b.gain || a.born - b.born)[0];
    if (same.length >= d.max) { const w = weakest(same); if (w.prio > prio || (w.prio === prio && w.gain > gain)) return false; this.drop(w, 0.05); }
    const { total, priority } = this.m.mix.voices, level = this.voices.filter((v) => !v.key && v.prio === prio);
    if (level.length >= priority[String(prio) as '1']) { const w = weakest(level); if (w.gain > gain) return false; this.drop(w, 0.05); }
    if (this.voices.filter((v) => !v.key).length >= total) { const w = weakest(this.voices.filter((v) => !v.key)); if (w.prio > prio || (w.prio === prio && w.gain > gain)) return false; this.drop(w, 0.05); }
    return true;
  }
  private level(secs: number, force = false): void {
    const s = this.settings, mix = this.m.mix;
    for (const c of CHANNELS) {
      const slider = (Object.keys(mix.sliders) as SliderId[]).find((k) => mix.sliders[k].includes(c));
      const g = mix.channels[c] * (slider ? clamp(s.sliders[slider], 0, 1) ** 1.5 : 1) * (LOCAL.has(c) ? this.overview : 1) * (c === 'ambience' || c === 'weather' || c === 'vehicles' ? this.duckNow : c === 'movement' || c === 'voice' ? 0.5 + this.duckNow * 0.5 : 1);
      if (force || Math.abs(g - (this.levels.get(c) ?? -1)) > 0.004) { this.levels.set(c, g); this.out.level(c, g, secs); }
    }
  }
}

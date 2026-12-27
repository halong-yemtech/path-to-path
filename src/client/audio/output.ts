import type { Output, Playing, Start } from './engine';
import { CHANNELS, type Channel } from './types';

/** Loops have more of themselves on both sides, because MP3 adds a little silence at the ends. Repeating starts this far in. */
const LOOP_FROM = 0.1;
interface Chain { cut: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; channel: Channel | null }
interface Sample { buffer: AudioBuffer; lead: number; bytes: number; used: number }
const WORLD = new Set<Channel>(['movement', 'voice', 'ambience', 'vehicles', 'combat', 'weather']);

/**
 * Plays sounds with Web Audio. The way of a sound: file, low-pass (distance), volume, stereo place, channel, then the
 * world (echo, water) or straight on, a limiter, and the master volume. Filters, volumes and panners are reused.
 */
export class WebOutput implements Output {
  readonly ctx: AudioContext;
  private main: GainNode; private sum: GainNode; private world: GainNode; private water: BiquadFilterNode; private wet: GainNode; private hall: ConvolverNode | null = null;
  private meter: AnalyserNode; private scope: Float32Array<ArrayBuffer>;
  private channels = new Map<Channel, GainNode>();
  private pool: Chain[] = [];
  private raw = new Map<string, Promise<ArrayBuffer | null>>();
  private samples = new Map<string, Sample>(); private opening = new Map<string, Promise<Sample | null>>();
  private queue: string[] = []; private busy = 0; private bytes = 0;
  readonly missing = new Set<string>();
  /** Sources that are sounding and chains that were built, for the leak check. */
  live = 0; built = 0;

  constructor(private base: string, private memory: number) {
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.main = new GainNode(c); this.sum = new GainNode(c, { gain: 1.4 }); this.world = new GainNode(c); this.wet = new GainNode(c, { gain: 0 });
    this.water = new BiquadFilterNode(c, { type: 'lowpass', frequency: 20000, Q: 0.4 });
    // The gains in front of the compressor and behind it bring a race to about -24 dB on average, as loud as other games.
    // The last curve is a safety net against clipping.
    const limit = new DynamicsCompressorNode(c, { threshold: -14, knee: 10, ratio: 8, attack: 0.004, release: 0.22 }), even = new GainNode(c, { gain: 1.2 }), net = new WaveShaperNode(c, { oversample: 'none' });
    const curve = new Float32Array(2049); for (let i = 0; i < curve.length; i++) { const x = (i / 1024 - 1) * 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.22 * Math.tanh((a - 0.75) / 0.22)); } net.curve = curve;
    this.meter = new AnalyserNode(c, { fftSize: 2048 }); this.scope = new Float32Array(2048);
    this.world.connect(this.water).connect(this.sum); this.wet.connect(this.sum);
    this.sum.connect(limit).connect(even).connect(net).connect(this.main).connect(this.meter).connect(c.destination);
    for (const k of CHANNELS) { const g = new GainNode(c); g.connect(WORLD.has(k) ? this.world : this.sum); this.channels.set(k, g); }
  }
  /** Loudest value of the last moments, 1 is the limit of the device. */
  get peak(): number { this.meter.getFloatTimeDomainData(this.scope); let m = 0; for (const x of this.scope) m = Math.max(m, Math.abs(x)); return m; }
  get memoryUsed(): number { return this.bytes; }

  level(c: Channel, gain: number, secs: number): void { this.ramp(this.channels.get(c)!.gain, gain, secs); }
  master(gain: number): void { this.ramp(this.main.gain, gain, 0.06); }
  space(echo: number, under: boolean): void {
    this.ramp(this.water.frequency, under ? 420 : 20000, 0.12);
    if (echo > 0 && !this.hall) { this.hall = new ConvolverNode(this.ctx, { buffer: this.cave() }); this.world.connect(this.hall); this.hall.connect(this.wet); }
    this.ramp(this.wet.gain, echo, 0.6);
    // A convolver costs time even when nobody hears it.
    if (echo <= 0 && this.hall) { const h = this.hall; this.hall = null; setTimeout(() => { this.world.disconnect(h); h.disconnect(); }, 1500); }
  }
  play(s: Start): Playing | null {
    const c = this.ctx, asked = c.currentTime, out = this, ready = this.samples.get(s.url); let src: AudioBufferSourceNode | null = null, chain: Chain | null = null, over = false, now = { gain: s.gain, pan: s.pan, rate: s.rate, cut: s.cut };
    const end = () => { if (over) return; over = true; if (src) { src.onended = null; src.disconnect(); out.live--; } if (chain) out.back(chain); };
    const go = (q: Sample | null) => {
      if (over) return;
      const late = c.currentTime - asked;
      if (!q || late > s.patience + s.delay) { end(); return; }
      q.used = performance.now(); src = new AudioBufferSourceNode(c, { buffer: q.buffer, playbackRate: now.rate }); chain = out.chain(s.def.channel); out.live++;
      const t = c.currentTime + Math.max(0, s.delay - late), g = chain.gain.gain; chain.cut.frequency.value = now.cut; chain.pan.pan.value = now.pan;
      g.value = s.def.loop ? 0 : now.gain; if (s.def.loop && now.gain) out.ramp(g, now.gain, 0.2);
      src.connect(chain.cut);
      if (s.def.loop) { src.loop = true; const from = s.def.loop === true ? 0 : LOOP_FROM, len = s.def.loop === true ? q.buffer.duration : s.def.loop; src.loopStart = from; src.loopEnd = from + len; src.start(t, from + Math.random() * len); }
      else { src.onended = end; src.start(t, q.lead); }
    };
    if (ready) go(ready); else void this.open(s.url).then(go);
    return {
      get over() { return over; },
      set: (p, secs) => { now = { ...now, ...p }; if (!chain || !src) return; const t = c.currentTime; if (p.gain !== undefined) out.ramp(chain.gain.gain, p.gain, secs); if (p.pan !== undefined) out.ramp(chain.pan.pan, p.pan, secs); if (p.cut !== undefined) out.ramp(chain.cut.frequency, p.cut, secs); if (p.rate !== undefined) src.playbackRate.setTargetAtTime(p.rate, t, secs / 2); },
      stop: (fade) => { if (over) return; if (!src || !chain) { over = true; return; } const t = c.currentTime, q = src; out.ramp(chain.gain.gain, 0, fade); q.onended = end; try { q.stop(t + fade + 0.05); } catch { end(); } },
    };
  }
  /** Moves a value without a click. Browsers do not work on a part that is silent, and would only begin once it is heard again; the fixed end makes sure that the new value counts by then. */
  private ramp(p: AudioParam, to: number, secs: number): void { const t = this.ctx.currentTime, k = Math.max(0.004, secs / 3); p.cancelScheduledValues(t); p.setTargetAtTime(to, t, k); p.setValueAtTime(to, t + k * 6); }
  private chain(channel: Channel): Chain {
    let k = this.pool.pop();
    if (!k) { const c = this.ctx; k = { cut: new BiquadFilterNode(c, { type: 'lowpass', Q: 0.3 }), gain: new GainNode(c), pan: new StereoPannerNode(c), channel: null }; k.cut.connect(k.gain).connect(k.pan); this.built++; }
    const t = this.ctx.currentTime; for (const p of [k.cut.frequency, k.gain.gain, k.pan.pan]) p.cancelScheduledValues(t);
    if (k.channel !== channel) { k.pan.disconnect(); k.pan.connect(this.channels.get(channel)!); k.channel = channel; }
    return k;
  }
  private back(k: Chain): void { if (this.pool.length < 48) this.pool.push(k); else { k.cut.disconnect(); k.gain.disconnect(); k.pan.disconnect(); } }

  // --- Files ------------------------------------------------------------------------------------------
  /** Loads files ahead of time, a few at once and in the given order. They are unpacked when they are first heard. */
  prefetch(urls: string[]): void { this.queue.push(...urls.filter((u) => !this.raw.has(u) && !this.queue.includes(u))); this.pump(); }
  get waiting(): number { return this.queue.length + this.busy; }
  private pump(): void { while (this.busy < 4 && this.queue.length) { const u = this.queue.shift()!; if (this.raw.has(u)) continue; this.busy++; void this.fetch(u).finally(() => { this.busy--; this.pump(); }); } }
  private fetch(url: string): Promise<ArrayBuffer | null> {
    let p = this.raw.get(url);
    if (!p) { p = fetch(this.base + url).then((r) => { if (!r.ok || /text\/html/.test(r.headers.get('content-type') ?? '')) throw new Error(String(r.status)); return r.arrayBuffer(); }).catch(() => { this.missing.add(url); return null; }); this.raw.set(url, p); }
    return p;
  }
  private open(url: string): Promise<Sample | null> {
    let p = this.opening.get(url);
    if (!p) {
      p = this.fetch(url).then(async (b) => {
        if (!b) return null;
        try {
          const buffer = await this.ctx.decodeAudioData(b.slice(0)), s: Sample = { buffer, lead: this.lead(buffer), bytes: buffer.length * buffer.numberOfChannels * 4, used: performance.now() };
          this.samples.set(url, s); this.bytes += s.bytes; this.tidy(); return s;
        } catch { this.missing.add(url); return null; }
      }).finally(() => { this.opening.delete(url); });
      this.opening.set(url, p);
    }
    return p;
  }
  /** Where the sound begins: MP3 puts some silence in front of it, which would make every step late. */
  private lead(b: AudioBuffer): number { const d = b.getChannelData(0), n = Math.min(d.length, Math.round(b.sampleRate * 0.12)); for (let i = 0; i < n; i++) if (Math.abs(d[i]) > 0.003) return Math.max(0, i / b.sampleRate - 0.0006); return 0; }
  /** Forgets the unpacked form of whatever has not been heard for the longest time. */
  private tidy(): void { const max = this.memory * 1048576; if (this.bytes <= max) return; for (const [u, s] of [...this.samples].sort((a, b) => a[1].used - b[1].used)) { if (this.bytes <= max * 0.8) break; this.samples.delete(u); this.bytes -= s.bytes; } }
  /** The answer of a stone hall: noise that dies away and gets duller. */
  private cave(): AudioBuffer {
    const c = this.ctx, n = Math.round(c.sampleRate * 2.3), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n, w = (Math.random() * 2 - 1) * (1 - t) ** 3.4; l += (w - l) * (0.5 - 0.42 * t); d[i] = i < c.sampleRate * 0.012 ? 0 : l; } }
    return b;
  }
}

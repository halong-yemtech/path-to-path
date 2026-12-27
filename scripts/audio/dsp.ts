/**
 * Building blocks for sounds that are made in code. Everything works on mono buffers with SR samples per second.
 * A sound is a small recipe in one of the other files of this folder; `render.ts` turns recipes into audio files.
 */
export const SR = 44100;
export type Buf = Float32Array;
/** A number, or a number that changes over time (in seconds). */
export type Fn = number | ((t: number) => number);
export type Recipe = (take: number) => Buf | [Buf, Buf];

const TAU = Math.PI * 2;
const at = (f: Fn, t: number): number => (typeof f === 'number' ? f : f(t));
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const buf = (sec: number): Buf => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const secs = (b: Buf): number => b.length / SR;
/** 1 per octave up, in semitones. */
export const semi = (n: number): number => 2 ** (n / 12);
const NOTES: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
/** Frequency of a note such as G4 or F#5. */
export const note = (n: string): number => 440 * semi(NOTES[n[0]] + (n.includes('#') ? 1 : n.includes('b') ? -1 : 0) + (Number(n.at(-1)) - 4) * 12);

// --- Chance ------------------------------------------------------------------------------
/** Every take has its own seed, so a sound comes out the same each time it is rendered. */
let state = 1;
export const seed = (s: string): void => { state = 2166136261; for (let i = 0; i < s.length; i++) state = Math.imul(state ^ s.charCodeAt(i), 16777619) >>> 0; for (let i = 0; i < 8; i++) rnd(); };
export const rnd = (): number => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const between = (a: number, b: number): number => a + rnd() * (b - a);
export const near = (v: number, part = 0.1): number => v * between(1 - part, 1 + part);
export const pick = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
const gauss = (): number => (rnd() + rnd() + rnd() + rnd() - 2) * 1.2;

// --- Envelopes ----------------------------------------------------------------------------
/** A quick rise and a natural decay. `d` is the time until it can no longer be heard. */
export const perc = (a: number, d: number, power = 1) => (t: number): number => (t < 0 ? 0 : t < a ? t / a : Math.exp((-6.9 * (t - a)) / d) ** power);
/** Straight lines between points in time. */
export const line = (...p: [number, number][]) => (t: number): number => { if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t < p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return x + ((y - x) * (t - a)) / (b - a); } return p[p.length - 1][1]; };
/** From one value to another along a curve, good for pitch. */
export const glide = (from: number, to: number, dur: number) => (t: number): number => from * (to / from) ** clamp(t / dur, 0, 1);
/** Swells and falls like a sine, once. */
export const hump = (dur: number, power = 1) => (t: number): number => (t < 0 || t > dur ? 0 : Math.sin((Math.PI * t) / dur) ** power);
/** Slow and irregular wandering between 0 and 1 that closes after `loop` seconds. */
export const drift = (loop: number, rate: number) => { const n = Math.max(2, Math.round(loop * rate)), v = Array.from({ length: n }, rnd); return (t: number): number => { const x = (((t / loop) % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return v[i % n] * (1 - k) + v[(i + 1) % n] * k; }; };

// --- Sources -------------------------------------------------------------------------------
export function sine(dur: number, f: Fn, a: Fn = 1, phase = 0): Buf { const b = buf(dur); let p = phase; for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = Math.sin(p) * at(a, t); p += (TAU * at(f, t)) / SR; } return b; }
/** Frequency modulation: `ratio` and `depth` decide between a flute, a bell and a growl. */
export function fm(dur: number, f: Fn, ratio: number, depth: Fn, a: Fn = 1): Buf { const b = buf(dur); let p = 0, m = 0; for (let i = 0; i < b.length; i++) { const t = i / SR, w = at(f, t); b[i] = Math.sin(p + Math.sin(m) * at(depth, t)) * at(a, t); p += (TAU * w) / SR; m += (TAU * w * ratio) / SR; } return b; }
const blep = (t: number, d: number): number => { if (t < d) { const x = t / d; return x + x - x * x - 1; } if (t > 1 - d) { const x = (t - 1) / d; return x * x + x + x + 1; } return 0; };
export function saw(dur: number, f: Fn, a: Fn = 1, detune = 0): Buf { const b = buf(dur); for (const k of detune ? [1 - detune, 1, 1 + detune] : [1]) { let p = rnd(); for (let i = 0; i < b.length; i++) { const t = i / SR, d = (at(f, t) * k) / SR; b[i] += (2 * p - 1 - blep(p, d)) * at(a, t) * (detune ? 0.45 : 1); p += d; if (p >= 1) p -= 1; } } return b; }
export function pulse(dur: number, f: Fn, a: Fn = 1, wide = 0.5): Buf { const b = buf(dur); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / SR, d = at(f, t) / SR, q = (p + wide) % 1; b[i] = ((2 * p - 1 - blep(p, d)) - (2 * q - 1 - blep(q, d))) * 0.7 * at(a, t); p += d; if (p >= 1) p -= 1; } return b; }
export function white(dur: number, a: Fn = 1): Buf { const b = buf(dur); for (let i = 0; i < b.length; i++) b[i] = (rnd() * 2 - 1) * at(a, i / SR); return b; }
/** Noise with as much energy in low as in high octaves, the raw material of wind, water and distance. */
export function pink(dur: number, a: Fn = 1): Buf { const b = buf(dur); let p = 0, q = 0, r = 0; for (let i = 0; i < b.length; i++) { const w = rnd() * 2 - 1; p = 0.99765 * p + w * 0.099046; q = 0.963 * q + w * 0.2965164; r = 0.57 * r + w * 1.0526913; b[i] = (p + q + r + w * 0.1848) * 0.24 * at(a, i / SR); } return b; }
export function brown(dur: number, a: Fn = 1): Buf { const b = buf(dur); let p = 0; for (let i = 0; i < b.length; i++) { p = (p + (rnd() * 2 - 1) * 0.06) * 0.996; b[i] = p * 2.4 * at(a, i / SR); } return b; }

/** Something solid that was struck: every mode is [pitch ratio, loudness, seconds until silent]. */
export type Mode = [ratio: number, amp: number, decay: number];
export function strike(dur: number, f0: number, modes: Mode[], hard = 1): Buf {
  const b = buf(dur);
  for (const [r, a, d] of modes) {
    const w = (TAU * f0 * r) / SR; if (w > 2.9) continue;
    const k = Math.exp(-6.9 / (d * SR)), c = 2 * Math.cos(w) * k, e = k * k; let y1 = 0, y2 = -Math.sin(w) * a * (r > 2 ? hard : 1) / k;
    // A damped oscillator, one multiplication cheaper than a sine for every sample.
    for (let i = 0; i < b.length; i++) { const y = c * y1 - e * y2; b[i] += y; y2 = y1; y1 = y; }
  }
  return b;
}
/** Struck materials with their typical modes. */
export const WOOD: Mode[] = [[1, 1, 0.16], [2.57, 0.5, 0.08], [4.4, 0.25, 0.05], [6.8, 0.12, 0.03]];
export const MARIMBA: Mode[] = [[1, 1, 0.75], [3.95, 0.22, 0.2], [9.6, 0.06, 0.07]];
export const KALIMBA: Mode[] = [[1, 1, 1.1], [2, 0.12, 0.6], [5.42, 0.16, 0.16], [8.9, 0.07, 0.06]];
export const GLASS: Mode[] = [[1, 1, 1.6], [2.32, 0.4, 0.9], [4.25, 0.25, 0.5], [6.63, 0.12, 0.3]];
export const METAL: Mode[] = [[1, 0.8, 0.7], [1.48, 0.7, 0.6], [2.09, 0.6, 0.5], [2.83, 0.5, 0.4], [3.71, 0.4, 0.3], [5.2, 0.3, 0.2], [7.1, 0.2, 0.12]];
export const STONE: Mode[] = [[1, 1, 0.05], [1.71, 0.7, 0.035], [2.63, 0.45, 0.025], [4.1, 0.25, 0.015]];

// --- Filters ------------------------------------------------------------------------------------
/** One filter for all kinds. Its frequency may move while it runs. */
function svf(b: Buf, f: Fn, q: number, kind: 0 | 1 | 2): Buf {
  const o = new Float32Array(b.length); let s1 = 0, s2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0; const k = 1 / q, move = typeof f !== 'number';
  const set = (hz: number) => { g = Math.tan(Math.PI * clamp(hz, 12, SR * 0.46) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
  set(at(f, 0));
  for (let i = 0; i < b.length; i++) {
    if (move && (i & 15) === 0) set(at(f, i / SR));
    const v3 = b[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
    o[i] = kind === 0 ? v2 : kind === 1 ? v1 * k : b[i] - k * v1 - v2;
  }
  return o;
}
export const lp = (b: Buf, f: Fn, q = 0.707): Buf => svf(b, f, q, 0);
export const bp = (b: Buf, f: Fn, q = 1): Buf => svf(b, f, q, 1);
export const hp = (b: Buf, f: Fn, q = 0.707): Buf => svf(b, f, q, 2);
/** Lifts (or lowers) a band around f. */
export const eq = (b: Buf, f: number, q: number, gain: number): Buf => { const k = bp(b, f, q), o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b[i] + k[i] * (gain - 1); return o; };
/** A pipe or a hollow space: the sound runs back and forth in it. */
export function pipe(b: Buf, f: number, back = 0.6, dull = 0.4): Buf { const n = Math.max(1, Math.round(SR / f)), o = new Float32Array(b.length); let l = 0; for (let i = 0; i < b.length; i++) { const y = i >= n ? o[i - n] : 0; l += (y - l) * (1 - dull); o[i] = b[i] + l * back; } return o; }

// --- Shaping ---------------------------------------------------------------------------------------
export const gain = (b: Buf, a: Fn): Buf => { const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b[i] * at(a, i / SR); return o; };
export const times = (b: Buf, m: Buf): Buf => { const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b[i] * m[i % m.length]; return o; };
export const sat = (b: Buf, drive: number): Buf => { const o = new Float32Array(b.length), k = 1 / Math.tanh(Math.max(0.2, drive)); for (let i = 0; i < b.length; i++) o[i] = Math.tanh(b[i] * drive) * k; return o; };
export const cut = (b: Buf, sec: number): Buf => { const o = buf(sec); o.set(b.subarray(0, Math.min(o.length, b.length))); return o; };
export const back = (b: Buf): Buf => Float32Array.from(b).reverse();
/** Faster and higher, or slower and lower. */
export function bend(b: Buf, rate: Fn): Buf { const o: number[] = []; let p = 0; while (p < b.length - 1) { const i = Math.floor(p), f = p - i; o.push(b[i] * (1 - f) + b[i + 1] * f); p += Math.max(0.02, at(rate, o.length / SR)); } return Float32Array.from(o); }
export function fade(b: Buf, a = 0.004, z = 0.02): Buf { const o = Float32Array.from(b), n = Math.min(o.length, Math.round(a * SR)), m = Math.min(o.length, Math.round(z * SR)); for (let i = 0; i < n; i++) o[i] *= i / n; for (let i = 0; i < m; i++) o[o.length - 1 - i] *= i / m; return o; }
/** Brings a sound to a peak of `to`, so that recipes can mix parts without knowing how loud their filters made them. */
export function peak(b: Buf, to = 1): Buf { let m = 0; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); return m > 1e-9 ? gain(b, to / m) : b; }

export type Part = [b: Buf, gain?: number, start?: number];
/** Layers, each at its own time. As long as the longest of them. */
export function mix(...parts: Part[]): Buf {
  const o = new Float32Array(Math.max(1, ...parts.map(([b, , s = 0]) => b.length + Math.round(s * SR))));
  for (const [b, g = 1, s = 0] of parts) { const k = Math.round(s * SR); for (let i = 0; i < b.length; i++) if (i + k >= 0) o[i + k] += b[i] * g; }
  return o;
}
/** Many small sounds spread over a time. `make` returns when, what and how loud. */
export function many(dur: number, n: number, make: (i: number) => [t: number, b: Buf, g?: number]): Buf {
  const o = buf(dur); for (let q = 0; q < n; q++) { const [t, b, g = 1] = make(q), k = Math.round(t * SR); for (let i = Math.max(0, -k); i < b.length && i + k < o.length; i++) o[i + k] += b[i] * g; } return o;
}

// --- Loops that close without a seam --------------------------------------------------------------------
/** Runs a loop through filters twice and keeps the second round, whose beginning already knows its end. */
export const around = (b: Buf, f: (b: Buf) => Buf): Buf => { const d = new Float32Array(b.length * 2); d.set(b); d.set(b, b.length); return f(d).slice(b.length, b.length * 2); };
/** Like `many`, but what sticks out at the end continues at the beginning. */
export function manyAround(dur: number, n: number, make: (i: number) => [t: number, b: Buf, g?: number]): Buf {
  const o = buf(dur), L = o.length; for (let q = 0; q < n; q++) { const [t, b, g = 1] = make(q), k = Math.round(t * SR); for (let i = 0; i < b.length; i++) o[(((i + k) % L) + L) % L] += b[i] * g; } return o;
}
/** Two loops of the same noise that differ enough to surround the listener. */
export const wide = (make: () => Buf): [Buf, Buf] => { const m = make(), l = make(), r = make(), mixed = (s: Buf) => { const o = new Float32Array(m.length); for (let i = 0; i < o.length; i++) o[i] = m[i] * 0.62 + s[i % s.length] * 0.78; return o; }; return [mixed(l), mixed(r)]; };

// --- Space ------------------------------------------------------------------------------------------------
/** A room, a cave or a valley: eight echoes that feed each other. */
export function room(b: Buf, tail: number, wet = 0.3, dull = 0.35, pre = 0.01): Buf {
  const n = b.length + Math.round(tail * SR), o = new Float32Array(n), base = [1117, 1361, 1543, 1777, 1999, 2281, 2539, 2801], size = clamp(tail / 1.4, 0.35, 2.2);
  const d = base.map((x) => { const len = Math.round(x * size); return { b: new Float32Array(len), i: 0, l: 0, g: 10 ** ((-3 * len) / (SR * tail)) }; }), late = Math.round(pre * SR), y = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    const x = i >= late && i - late < b.length ? b[i - late] : 0; let sum = 0;
    for (let k = 0; k < 8; k++) { const q = d[k], v = q.b[q.i]; q.l += (v - q.l) * (1 - dull); y[k] = q.l * q.g; sum += y[k]; }
    let out = 0; for (let k = 0; k < 8; k++) { const q = d[k]; q.b[q.i] = x + y[k] - sum * 0.25; q.i = (q.i + 1) % q.b.length; out += k % 2 ? y[k] : -y[k]; }
    o[i] = (i < b.length ? b[i] * (1 - wet * 0.4) : 0) + out * wet * 0.5;
  }
  return fade(o, 0, tail * 0.3);
}
export const echo = (b: Buf, time: number, n = 3, back = 0.45, dull = 2400): Buf => { const p: Part[] = [[b]]; let q = b; for (let i = 1; i <= n; i++) { q = lp(q, dull); p.push([q, back ** i, time * i]); } return mix(...p); };

// --- Voices -----------------------------------------------------------------------------------------------
const VOWEL = { a: [730, 1090, 2440], ae: [660, 1720, 2410], e: [530, 1840, 2480], i: [280, 2250, 2950], o: [520, 850, 2410], u: [320, 870, 2240], uh: [620, 1200, 2500], er: [490, 1350, 1700], m: [240, 950, 2100], n: [250, 1500, 2300] } as const;
export type Vowel = keyof typeof VOWEL;
export interface Speech {
  dur: number; pitch: Fn; amp: Fn;
  /** What the mouth does, from vowel to vowel. */
  vowels: [t: number, v: Vowel][];
  /** Breath in the voice: 0 is singing, 1 is whispering. */
  air?: Fn;
  /** 0 is smooth, 1 is a growl. */
  rough?: number;
  /** Size of the head: 1 for a man, about 1.17 for a woman, 1.35 for a child. */
  size?: number;
}
/** A person without words: a vibrating source sent through the resonances of a mouth. */
export function speak(o: Speech): Buf {
  const src = buf(o.dur), size = o.size ?? 1, rough = o.rough ?? 0; let p = 0, jit = 1, shim = 1, was = 0;
  const flow = (x: number) => (x < 0.42 ? 0.5 * (1 - Math.cos((Math.PI * x) / 0.42)) : x < 0.6 ? Math.cos(((Math.PI / 2) * (x - 0.42)) / 0.18) : 0);
  for (let i = 0; i < src.length; i++) {
    const t = i / SR, f = at(o.pitch, t) * jit, air = at(o.air ?? 0.08, t); p += f / SR;
    if (p >= 1) { p -= 1; jit = 1 + gauss() * 0.007 * (1 + rough * 6); shim = 1 + gauss() * 0.05 * (1 + rough * 6); }
    const g = flow(p) * shim, d = ((g - was) * SR) / Math.max(40, f) / 9; was = g;
    src[i] = (d * (1 - air) + (rnd() * 2 - 1) * air * (0.35 + g * 0.65) * 0.5) * at(o.amp, t);
  }
  const path = (k: number) => line(...o.vowels.map(([t, v]) => [t, VOWEL[v][k] * size] as [number, number]));
  let y: Buf = src; const F: Fn[] = [path(0), path(1), path(2), 3400 * size, 4300 * size], W = [80, 100, 150, 260, 340];
  for (let k = 0; k < F.length; k++) {
    const q = new Float32Array(y.length); let a = 0, b = 0, c = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) { if ((i & 31) === 0) { const f = at(F[k], i / SR), r = Math.exp((-Math.PI * W[k]) / SR); c = -r * r; b = 2 * r * Math.cos((TAU * f) / SR); a = 1 - b - c; } const v = a * y[i] + b * y1 + c * y2; q[i] = v; y2 = y1; y1 = v; }
    y = q;
  }
  return y;
}
/** Air through an open mouth. Breathing in is brighter than breathing out. */
export function breath(dur: number, into: boolean, loud: Fn, size = 1, tone = 0): Buf {
  const b = white(dur), f = into ? [900, 1900, 3300] : [560, 1300, 2600], sweep = (x: number) => (into ? glide(x * 0.86, x * 1.12, dur) : glide(x * 1.08, x * 0.88, dur));
  const y = mix(...f.map((x, i) => [bp(b, (t) => sweep(x * size)(t), 2.2 + i * 0.4), [1, 0.7, 0.35][i]] as Part), [hp(b, 4200), 0.05]);
  return mix([gain(y, loud)], ...(tone ? [[speak({ dur, pitch: glide(150 * size, 118 * size, dur), amp: (t) => at(loud, t) * tone, vowels: [[0, 'uh'], [dur, 'er']], air: 0.55, size })] as Part] : []));
}
/** Somebody talking far enough away that no word can be understood. */
export function babble(dur: number, size: number, pitch: number, pace = 5): Buf {
  const v: [number, Vowel][] = [], syl: [number, number, number][] = []; let t = 0;
  while (t < dur) { const d = near(1 / pace, 0.4), pause = rnd() < 0.13 ? between(0.15, 0.5) : 0; v.push([t, pick(['a', 'e', 'i', 'o', 'u', 'uh', 'er', 'ae'] as const)], [t + d * 0.7, pick(['m', 'n', 'uh', 'er'] as const)]); syl.push([t, d, pause ? 0 : between(0.45, 1)]); t += d + pause; }
  const wave = drift(dur, 1.3), amp = (x: number) => { let i = syl.length - 1; while (i > 0 && syl[i][0] > x) i--; const [s, d, a] = syl[i]; return x < s + d ? a * Math.sin((Math.PI * (x - s)) / d) ** 0.6 : 0; };
  return speak({ dur, pitch: (x) => pitch * (0.86 + wave(x) * 0.4), amp, vowels: v, air: 0.16, size });
}

// --- Machines -----------------------------------------------------------------------------------------------
export interface Motor {
  /** Length of the loop. The speed is adjusted a little, so that whole turns fit into it. */
  secs: number; rpm: number; cyl: number;
  /** Resonances of the exhaust: [hertz, sharpness, loudness]. */
  body: [f: number, q: number, g: number][];
  /** How uneven it runs, how much it growls, how bright it is and how much valve gear can be heard. */
  uneven: number; drive: number; bright: number; mech: number;
  /** Share of firings that fail. */
  miss?: number; pipe?: number;
}
/** A combustion engine: one small explosion after the other, sent through its exhaust. */
export function motor(m: Motor): Buf {
  const turns = Math.max(2, Math.round((m.secs * m.rpm) / 120)), fires = turns * m.cyl, L = Math.round(m.secs * SR), step = L / fires, cyl = Array.from({ length: m.cyl }, () => [1 + gauss() * m.uneven, gauss() * m.uneven * 0.22]);
  const x = new Float32Array(L), wide_ = Math.max(16, Math.min(step * 0.34, SR * 0.007));
  for (let i = 0; i < fires; i++) {
    if (m.miss && rnd() < m.miss) continue;
    const [a, o] = cyl[i % m.cyl], k = Math.round((i + o) * step), g = a * (1 + gauss() * m.uneven * 0.5);
    for (let j = 0; j < wide_ * 3; j++) { const e = Math.exp((-j / wide_) * 2.2) * (1 - Math.exp(-j / 6)); x[(((k + j) % L) + L) % L] += (Math.sin((Math.PI * j) / wide_) * 0.7 + (rnd() * 2 - 1) * 0.42 * m.bright) * e * g; }
  }
  const valves = white(m.secs), tick = step / 2; for (let i = 0; i < L; i++) valves[i] *= Math.exp(-((i % tick) / tick) * 7) * 0.5;
  return around(x, (d) => {
    const tuned = m.pipe ? pipe(d, m.pipe, 0.55, 0.5) : d, parts: Part[] = m.body.map(([f, q, g]) => [bp(tuned, f, q), g]);
    const noise = new Float32Array(d.length); for (let i = 0; i < noise.length; i++) noise[i] = valves[i % L];
    return mix([sat(mix([lp(tuned, 240 + m.bright * 900), 0.8], ...parts), m.drive)], [bp(noise, 3100, 0.8), m.mech]);
  });
}
/** Something that turns: bumps once per tooth, with one tooth a little different. */
export function wheel(dur: number, hz: number, tooth: () => Buf, odd = 0): Buf { const n = Math.max(1, Math.round(dur * hz)); return manyAround(dur, n, (i) => [(i / n) * dur + gauss() * 0.0006, tooth(), odd && i % odd === 0 ? 1.5 : between(0.75, 1)]); }

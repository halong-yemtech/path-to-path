/**
 * The moment the race is won, as one scene in stereo: a thick rope is pulled, iron takes hold, an enormous bronze bell is
 * struck, and the crowd breaks loose under it while fireworks go off along the coast. No music and no words.
 *
 * It is one recording instead of many single sounds, because the bell has to stay above everything else until it has rung
 * out: the crowd makes room for it in pitch (`carve`) and in loudness (`yield_`), which only works when both are known.
 */
import { bend, between, bp, buf, clamp, cut, drift, eq, fm, gain, glide, hp, hump, line, lp, METAL, mix, near, perc, pick, pink, rnd, sat, SR, strike, white, type Buf, type Mode, type Part } from './dsp';
import { BURSTS, LENGTH, STRIKE } from '../../src/client/audio/finale';
import { cheerer, clank, creak, puff, thump, voice, whistle, whoosh } from './parts';

export type Pair = [Buf, Buf];

// --- Stereo ------------------------------------------------------------------------------------------------
const pair = (sec: number): Pair => [buf(sec), buf(sec)];
/** Puts a sound at a place between -1 (left) and 1 (right). The far ear hears it a little later, as ears do. */
function put(o: Pair, b: Buf, t: number, g = 1, pan = 0): void {
  const w = ((pan + 1) * Math.PI) / 4, late = Math.round(Math.abs(pan) * 0.0005 * SR), at = Math.round(t * SR);
  for (const [c, k, d] of [[0, Math.cos(w) * 1.414 * g, pan > 0 ? late : 0], [1, Math.sin(w) * 1.414 * g, pan < 0 ? late : 0]] as const) { const q = o[c], s = at + d; for (let i = Math.max(0, -s); i < b.length && i + s < q.length; i++) q[i + s] += b[i] * k; }
}
const each = (p: Pair, f: (b: Buf, side: number) => Buf): Pair => [f(p[0], 0), f(p[1], 1)];
export const sum = (...l: [Pair, number][]): Pair => [mix(...l.map(([p, g]) => [p[0], g] as Part)), mix(...l.map(([p, g]) => [p[1], g] as Part))];
/** An open landscape: eight echoes that feed each other, heard by two ears that never get the same mixture of them. */
function open(p: Pair, tail: number, wet: number, dull = 0.45, pre = 0.02): Pair {
  const n = p[0].length, len = [1423, 1789, 2137, 2503, 2939, 3407, 3911, 4441], d = len.map((x) => ({ b: new Float32Array(x), i: 0, l: 0, g: 10 ** ((-3 * x) / (SR * tail)) })), y = new Float32Array(8), o: Pair = [new Float32Array(n), new Float32Array(n)], late = Math.round(pre * SR);
  const L = [1, -1, 1, 1, -1, 1, -1, -1], R = [1, 1, -1, 1, 1, -1, -1, 1];
  for (let i = 0; i < n; i++) {
    const a = i >= late ? p[0][i - late] : 0, b = i >= late ? p[1][i - late] : 0; let all = 0, l = 0, r = 0;
    for (let k = 0; k < 8; k++) { const q = d[k], v = q.b[q.i]; q.l += (v - q.l) * (1 - dull); y[k] = q.l * q.g; all += y[k]; }
    for (let k = 0; k < 8; k++) { const q = d[k]; q.b[q.i] = (k % 2 ? a : b) + y[k] - all * 0.25; q.i = (q.i + 1) % q.b.length; l += y[k] * L[k]; r += y[k] * R[k]; }
    o[0][i] = p[0][i] + l * wet * 0.35; o[1][i] = p[1][i] + r * wet * 0.35;
  }
  return o;
}
/** Quick peaks are held down before they come, everything else stays as it is. */
export function limit(p: Pair, ceiling: number, release = 0.12): Pair {
  const n = p[0].length, ahead = Math.round(0.004 * SR), need = new Float32Array(n + ahead).fill(1), o: Pair = [new Float32Array(n), new Float32Array(n)], k = Math.exp(-1 / (release * SR));
  for (let i = 0; i < n; i++) need[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(p[0][i]), Math.abs(p[1][i])));
  let g = 1; const q: number[] = [];
  for (let i = 0; i < n + ahead; i++) {
    while (q.length && need[q[q.length - 1]] >= need[i]) q.pop(); q.push(i); if (q[0] <= i - ahead) q.shift();
    const goal = need[q[0]]; g = goal < g ? goal + (g - goal) * 0.96 : goal + (g - goal) * k; const j = i - ahead + 1;
    if (j >= 0 && j < n) { const s = Math.min(g, need[j]); o[0][j] = p[0][j] * s; o[1][j] = p[1][j] * s; }
  }
  return o;
}

// --- The rope and the iron ----------------------------------------------------------------------------------------
/** A hand-thick rope under load: fibres that rub, and knots of them that slip one after the other. */
function rope(dur: number, load: number): Buf {
  const grip = drift(dur, 16), pull = hump(dur, 0.7), slip = Array.from({ length: Math.round(dur * 34 * load) }, () => [rnd() * dur, between(0.3, 1)]).sort((a, b) => a[0] - b[0]);
  const fibre = bp(pink(dur, (t) => pull(t) * (0.35 + 0.65 * grip(t) ** 2)), (t) => 620 + 500 * grip(t), 0.8), knots = buf(dur + 0.2);
  for (const [t, a] of slip) { const b = strike(0.09, near(230, 0.3), [[1, 1, 0.07], [1.63, 0.7, 0.05], [2.7, 0.5, 0.03], [4.4, 0.25, 0.02]]), k = Math.round(t * SR), e = a * pull(t); for (let i = 0; i < b.length && i + k < knots.length; i++) knots[i + k] += b[i] * e; }
  return mix([fibre, 1.5], [lp(knots, 1500), 0.42 * load], [lp(bend(creak(dur * 0.62, 34, 62), 0.62), 1300), 0.5 * load]);
}
/** One tooth of the wheel that turns the clapper: iron on iron, with the weight of a bell behind it. */
const tooth = (f: number, d: number): Buf => mix([lp(clank(f, d, 0.12), 3600), 0.6], [thump(74, 0.16, 0.7), 0.7], [puff(1500, 0.01, 0.9), 0.3]);
export function machinery(): Pair {
  const o = pair(LENGTH);
  put(o, rope(0.72, 0.7), 0.06, 0.8, -0.32); put(o, rope(0.86, 1), 0.72, 1, -0.22);
  put(o, bp(sat(fm(0.95, line([0, 74], [0.4, 92], [0.95, 118]), 1.41, 3.2, hump(0.95, 0.8)), 1.8), 430, 0.9), 0.5, 0.2, 0.18);
  for (const [i, t] of [0.62, 0.84, 1.01, 1.14, 1.24].entries()) put(o, tooth(near(300 + i * 16, 0.02), 0.2 + i * 0.02), t, 0.32 + i * 0.06, 0.24);
  // The catch lets go, and the clapper swings.
  put(o, mix([thump(56, 0.4, 0.9), 1], [lp(clank(172, 0.7, 0.2), 2400), 0.55], [strike(0.3, 410, METAL.slice(0, 4).map(([r, a, d]): Mode => [r, a, d * 0.4])), 0.3]), 1.32, 0.62, 0.1);
  put(o, whoosh(0.46, 150, 620, 0.9, 1.4), STRIKE - 0.34, 0.7, 0);
  return open(o, 1.4, 0.5);
}

// --- The bell ---------------------------------------------------------------------------------------------------------
/** [Ratio to the strike note, loudness, seconds until silent]: hum, prime, minor third, fifth, nominal and what lies above. */
const BRONZE: Mode[] = [[0.5, 0.62, 58], [1, 0.68, 44], [1.19, 0.6, 38], [1.5, 0.27, 24], [2, 1, 40], [2.51, 0.3, 17], [2.66, 0.38, 19], [3, 0.74, 30], [4.03, 0.62, 21], [5.12, 0.5, 14], [6.3, 0.4, 10], [7.56, 0.32, 7.5], [8.9, 0.26, 5.6], [10.3, 0.21, 4.2], [11.8, 0.17, 3.2], [13.4, 0.13, 2.5], [15.1, 0.11, 1.9], [17, 0.09, 1.4], [19.6, 0.07, 1]];
/**
 * A bell of about fifteen tonnes. Every partial is a pair that drifts apart by a fraction of a turn per second, which makes
 * it sing, and each ear hears another half of the pair a little louder, which makes it large. `hard` is the force of the blow.
 */
export function bronze(dur: number, f = 146.83, hard = 1): Pair {
  const high: Mode[] = Array.from({ length: 22 }, (_, i) => [22 + i * 1.5 + between(-0.5, 0.5), 0.05 * (1 - i / 34) * hard, between(0.22, 0.6)]);
  const all: Mode[] = [...BRONZE.map(([r, a, d], i): Mode => [r, a * (i > 8 ? hard : 1), d]), ...high], blow = mix([thump(58, 0.6, 0.9), 0.95], [strike(0.4, 1130, METAL.map(([r, a, d]): Mode => [r, a, d * 0.4])), 0.16 * hard], [puff(2700, 0.014, 0.7, 0.0004), 0.75 * hard], [hp(white(0.006, perc(0.0002, 0.005)), 3600), 0.4 * hard]);
  const side = (k: number): Buf => mix([strike(dur, f, all.flatMap(([r, a, d], i): Mode[] => { const apart = (0.22 + 0.09 * Math.min(i, 12)) / (f * r); return [[r, a * (k ? 0.6 : 1), d], [r * (1 + apart), a * (k ? 1 : 0.6), d * 0.94]]; })), 0.5], [blow, 1]);
  return [side(0), side(1)];
}
/** The rope and the catch alone, for everybody who arrives after the winner. */
export function pulled(): Pair {
  const o = pair(0.95); put(o, rope(0.6, 1), 0.02, 0.9, -0.25); for (const t of [0.28, 0.42, 0.52]) put(o, tooth(near(310, 0.03), 0.16), t, 0.34, 0.2); put(o, mix([thump(56, 0.3, 0.9), 1], [lp(clank(172, 0.4, 0.2), 2400), 0.5]), 0.58, 0.5, 0.1);
  return open(o, 0.9, 0.3);
}
/** Cliffs and sea send it back: single echoes, each later one duller, and a wide tail. */
export function rung(p: Pair, dur: number): Pair {
  const o = pair(dur); for (const c of [0, 1] as const) o[c].set(p[c].subarray(0, o[c].length));
  const dry: Pair = [Float32Array.from(o[0]), Float32Array.from(o[1])], mid = mix([dry[0], 0.5], [dry[1], 0.5]);
  for (const [t, g, hz, x] of [[0.43, 0.15, 2000, -0.8], [0.74, 0.11, 1400, 0.85], [1.19, 0.07, 900, -0.3]]) put(o, lp(cut(mid, Math.max(0.5, dur - t)), hz), t, g, x);
  return open(o, 5, 0.34, 0.5, 0.03);
}

// --- The crowd -----------------------------------------------------------------------------------------------------------
/** How loud the crowd is, in seconds after the blow: a breath of awe, the outbreak, waves, and the slow way back to the sea. */
const joy = line([0.3, 0], [0.75, 0.3], [1.7, 1], [3.4, 0.94], [5.4, 0.74], [7, 0.9], [9.2, 0.66], [11, 0.7], [13.4, 0.4], [16.2, 0.12], [17.8, 0]);
/** A moment by chance, more likely where the crowd is loud. */
const when = (from = 0): number => { for (;;) { const t = from + rnd() * (17 - from); if (rnd() < joy(t)) return t; } };
export function crowd(): Pair {
  const near_ = pair(LENGTH), far = pair(LENGTH), hands = pair(LENGTH);
  const long = (): Buf => { const s = pick([1, 1.04, 1.16, 1.2, 1.3]), f = (s > 1.1 ? between(290, 440) : between(170, 280)), d = between(1.5, 2.9); return voice(d, f, f * between(0.86, 1.12), s, pick([[[0, 'e'], [0.18, 'ae'], [0.6, 'a'], [1, 'a']], [[0, 'a'], [0.4, 'o'], [1, 'o']], [[0, 'u'], [0.15, 'o'], [1, 'u']]] as Parameters<typeof voice>[4][]), 0.2, between(0.2, 0.5), 0.09); };
  // A bank of throats. Each is heard several times, but never at the same pitch, distance and place.
  const bank = [...Array.from({ length: 54 }, cheerer), ...Array.from({ length: 34 }, long)], heads = bank.flatMap((b) => [b, bend(b, between(0.86, 0.95)), bend(b, between(1.06, 1.17))]), dull = heads.map((b) => lp(b, between(1300, 2300)));
  for (let i = 0; i < 210; i++) { const t = when(); put(near_, pick(heads), STRIKE + t, between(0.25, 0.8) * (0.4 + 0.6 * joy(t)), between(-0.95, 0.95)); }
  for (let i = 0; i < 950; i++) { const t = when(); put(far, pick(dull), STRIKE + t, between(0.2, 0.7) * (0.35 + 0.65 * joy(t)), between(-1, 1)); }
  // Fingers in the mouth, somewhere at the back.
  for (let i = 0; i < 9; i++) { const f = between(1900, 2700), d = between(0.35, 0.8), rise = rnd() < 0.6; put(far, whistle(d, rise ? line([0, f * 0.7], [d * 0.45, f * 1.15], [d, f * 0.9]) : line([0, f], [d * 0.3, f * 1.1], [d, f * 0.72]), hump(d, 0.5), 0.2), STRIKE + when(1), 0.09, between(-0.9, 0.9)); }
  // Every pair of hands keeps its own beat.
  for (let i = 0; i < 95; i++) {
    const x = between(-1, 1), g = between(0.12, 0.6) ** 1.3, f = between(850, 1900), clap = [0, 1, 2].map(() => mix([puff(f * near(1, 0.12), 0.034, 1.3, 0.0006), 1], [puff(f * 2.3, 0.012, 1, 0.0003), 0.35])), beat = 1 / between(3.3, 5.4), from = 0.9 + rnd() * 1.6, to = between(8, 17.4);
    for (let t = from; t < to; t += beat * near(1, 0.09)) put(hands, pick(clap), STRIKE + t, g * (0.3 + 0.7 * joy(t)), x);
  }
  // The thousands behind them have no single voices any more.
  const sea = (): Buf => { const w = drift(LENGTH, 0.7), a = (t: number): number => joy(t - STRIKE) ** 1.2 * (0.7 + 0.5 * w(t)); return mix([bp(pink(LENGTH, a), 640, 0.7), 1], [bp(pink(LENGTH, a), 1250, 0.8), 0.6], [bp(white(LENGTH, a), 3300, 0.6), 0.05]); };
  return open(sum([near_, 0.5], [far, 0.34], [hands, 0.75], [[sea(), sea()], 1.5]), 1.7, 0.42, 0.5);
}

// --- Fireworks and the coast ---------------------------------------------------------------------------------------------------
/** Seen from the coast they are far away: more push than bang, then the crackle, then the hills. */
export function fireworks(): Pair {
  const o = pair(LENGTH);
  for (const [t, x] of BURSTS) {
    const p = x / 17, f = near(43, 0.12), g = between(0.7, 1);
    const boom = mix([thump(f, 0.95, 0.5), 1], [lp(sat(white(0.8, perc(0.003, 0.7)), 1.4), glide(2100, 380, 0.6)), 1.3]);
    put(o, boom, t, g, p); put(o, lp(boom, 260), t + near(0.52, 0.15), g * 0.4, -p * 0.8);
    put(o, whistle(0.9, (q) => glide(700, 1700, 0.9)(q), line([0, 0], [0.2, 0.5], [0.9, 0]), 0.5), t - 0.98, 0.035, p);
    const spark = buf(1.7); for (let i = 0; i < 70; i++) { const s = 0.16 + rnd() ** 1.3 * 1.4, b = puff(between(1700, 4300), between(0.004, 0.012), 1.5), k = Math.round(s * SR), e = (1.7 - s) * between(0.15, 0.8); for (let j = 0; j < b.length && j + k < spark.length; j++) spark[j + k] += b[j] * e; }
    put(o, lp(spark, 3800), t, 0.62 * g, p * 1.1);
  }
  return open(o, 3, 0.7, 0.55, 0.04);
}
/** Surf below the cliff, wind above it, and gulls that the bell has woken. */
export function coast(): Pair {
  const surf = (late: number): Buf => { const o = buf(LENGTH); for (let t = -3 + late; t < LENGTH; t += near(5.4, 0.12)) { const w = mix([bp(pink(5.6, line([0, 0], [1.9, 0.6], [2.5, 1], [5.6, 0])), line([0, 380], [2.3, 1200], [5.6, 2600]), 0.6), 1], [lp(pink(4.5, line([0, 0], [2.2, 1], [4.5, 0])), 260), 0.8]), k = Math.round(t * SR); for (let i = Math.max(0, -k); i < w.length && i + k < o.length; i++) o[i + k] += w[i]; } return o; };
  const air = (): Buf => { const w = drift(LENGTH, 0.5); return bp(pink(LENGTH, (t) => 0.4 + 0.6 * w(t)), (t) => 330 + 260 * w(t), 0.9); }, o: Pair = [mix([surf(0), 1], [air(), 0.5]), mix([surf(0.5), 1], [air(), 0.5])];
  const gull = (n: number, f: number): Buf => mix(...Array.from({ length: n }, (_, i) => [bp(sat(fm(0.34, line([0, f * 0.64], [0.08, f], [0.34, f * 0.7]), 1, 1.6, hump(0.34, 0.6)), 1.5), 2300, 0.9), 1 - i * 0.13, i * near(0.37, 0.1)] as Part));
  for (const [t, n, x] of [[3.1, 3, 0.75], [3.7, 4, 0.5], [9.6, 2, -0.8], [16.2, 3, -0.6], [17.4, 2, 0.4]]) put(o, lp(gull(n, near(1400, 0.08)), 3000), t, 0.16, x);
  return open(o, 2, 0.3);
}

// --- All of it ----------------------------------------------------------------------------------------------------------------------
/** Opens the pitches of the bell in the sound of the crowd. */
const carve = (b: Buf): Buf => [293.7, 349.5, 440.5, 591.7, 751.8].reduce((q, f) => eq(q, f, 3.2, 0.42), hp(hp(b, 190, 0.6), 150));
/** What is left of the crowd while the bell is loud. It swells as the bell fades. */
const yield_ = (t: number): number => 1 - 0.45 * Math.exp(-Math.max(0, t - STRIKE) / 5);
export interface Layers { rope: Pair; bell: Pair; crowd: Pair; fireworks: Pair; coast: Pair }
export function layers(): Layers {
  const bell = pair(LENGTH), ring = rung(bronze(LENGTH - STRIKE), LENGTH - STRIKE); put(bell, ring[0], STRIKE, 1, -1); put(bell, ring[1], STRIKE, 1, 1);
  const scale = (p: Pair, g: number): Pair => each(p, (b) => gain(b, g));
  return { rope: scale(machinery(), 0.13), bell: scale(bell, 0.3), crowd: scale(each(crowd(), (b) => gain(carve(b), yield_)), 0.046), fireworks: scale(fireworks(), 0.1), coast: scale(coast(), 0.03) };
}
export function triumph(): Pair {
  const l = layers(), end = (t: number): number => clamp((LENGTH - t) / 2.6, 0, 1) ** 1.5;
  return each(limit(sum([l.rope, 1], [l.bell, 1], [l.crowd, 1], [l.fireworks, 1], [l.coast, 1]), 0.9), (b) => gain(b, end));
}

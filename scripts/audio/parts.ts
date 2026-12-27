/** Small sounds that many recipes are built from, and the form of a recipe. */
import { SR, between, bp, buf, fade, fm, glide, hp, hump, KALIMBA, line, lp, many, manyAround, MARIMBA, mix, near, note, peak, perc, pick, pink, rnd, room, sine, speak, strike, white, type Buf, type Fn, type Mode, type Part, type Vowel } from './dsp';

export interface Sound { /** How many different takes there are. */ n: number; loop: boolean; /** 0 is the best MP3, 9 the smallest. */ quality?: number; make: (take: number) => Buf | [Buf, Buf] }
export type Folder = Record<string, Sound>;
export const one = (make: Sound['make']): Sound => ({ n: 1, loop: false, make });
export const takes = (n: number, make: Sound['make']): Sound => ({ n, loop: false, make });
export const loop = (make: () => Buf | [Buf, Buf]): Sound => ({ n: 1, loop: true, make });

/** A dull body: something heavy meets something soft. */
export const thump = (f: number, d: number, dirt = 0.5): Buf => mix([sine(d, glide(f * 1.9, f, d * 0.25), perc(0.002, d)), 1], [lp(white(d, perc(0.001, d * 0.5)), f * 5), dirt * 2]);
/** One short noise of a certain colour. */
export const puff = (f: number, d: number, q = 1, a = 0.002): Buf => bp(white(d, perc(a, d)), f, q);
/** Air that is pushed aside. */
export const whoosh = (dur: number, from: number, to: number, q = 1.4, power = 1.6): Buf => bp(white(dur, hump(dur, power)), glide(from, to, dur), q);
/** Many tiny grains: gravel, crystals of snow, dry leaves. `env` shapes how many can be heard when. */
export const grit = (dur: number, n: number, lo: number, hi: number, len: number, env: (t: number) => number = () => 1, q = 2.5): Buf => many(dur, n, () => { const t = rnd() * dur; return [t, bp(white(len * 2, perc(0.0003, len)), between(lo, hi), q), env(t) * between(0.25, 1)]; });
export const tap = (f: number, d = 0.05, hard = 1): Buf => mix([strike(d * 3, f, [[1, 1, d], [2.6, 0.5, d * 0.6], [5.1, 0.25, d * 0.35]], hard)], [hp(white(0.004, perc(0.0002, 0.004)), 2500), 0.25 * hard]);
/** The instrument of the game: a kalimba with a wooden body. */
export const pluck = (n: string | number, d = 1, hard = 0.8): Buf => { const f = typeof n === 'number' ? n : note(n); return mix([strike(d * 1.4, f, KALIMBA.map(([r, a, t]) => [r, a, t * d]), hard)], [strike(d * 1.4, f * 1.0025, KALIMBA.slice(0, 1).map(([r, a, t]) => [r, a, t * d])), 0.35], [puff(f * 0.5, 0.03, 1), 0.25]); };
export const mallet = (n: string | number, d = 1, hard = 0.7): Buf => strike(d, typeof n === 'number' ? n : note(n), MARIMBA.map(([r, a, t]) => [r, a, t * d]), hard);
/** Notes one after the other. */
export const tune = (notes: (string | number)[], gap: number, d = 1, play = pluck, fall = 1): Buf => mix(...notes.map((n, i) => [play(n, d), fall ** i, i * gap] as Part));
/** Tiny bells that rise into the air. */
export const sparkle = (dur: number, n: number, lo = 2200, hi = 6400): Buf => many(dur, n, (i) => { const t = (i / n) * dur * 0.8 + rnd() * 0.04, f = lo * (hi / lo) ** ((i / n) * 0.7 + rnd() * 0.3); return [t, strike(0.5, f, [[1, 1, 0.45], [2.76, 0.25, 0.16]]), 0.6 * (1 - t / dur) + 0.12]; });
export const hiss = (dur: number, f: number, a: Fn, q = 0.8): Buf => bp(white(dur, a), f, q);
/** Something metal that was hit, with a pitch and a size. */
export const clank = (f: number, d: number, noise = 0.2): Buf => mix([strike(d * 1.2, f, [[1, 0.7, d], [1.47, 0.8, d * 0.8], [2.11, 0.6, d * 0.7], [2.9, 0.5, d * 0.5], [4.13, 0.4, d * 0.35], [5.9, 0.25, d * 0.2]].map(([r, a, t]) => [r * near(1, 0.02), a, t] as Mode))], [hp(white(0.012, perc(0.0003, 0.012)), 1800), noise]);
export const knock = (f: number, d = 0.1): Buf => mix([strike(d * 2, f, [[1, 1, d], [2.3, 0.6, d * 0.6], [3.7, 0.35, d * 0.4], [5.4, 0.2, d * 0.25]])], [puff(f * 3, 0.01, 0.8), 0.6]);
/** Coins and other small round metal. */
export const coin = (f = between(3400, 4600)): Buf => strike(0.28, f, [[1, 1, 0.22], [1.36, 0.7, 0.16], [1.83, 0.5, 0.12], [2.41, 0.3, 0.07]]);
/** Water: bubbles with a rising pitch. */
export const drop = (f = between(700, 1500), d = between(0.03, 0.07)): Buf => sine(d * 1.5, glide(f, f * between(1.4, 2.1), d), perc(0.002, d));
export const splash = (dur: number, big = 1): Buf => mix([bp(white(dur, perc(0.006, dur * 0.8)), glide(2600, 900 / big, dur), 0.7)], [lp(white(dur, perc(0.004, dur * 0.4)), 500 / big), 0.9], [many(dur, Math.round(26 * dur + 8), () => { const t = rnd() ** 1.4 * dur * 0.9; return [t, drop(between(420, 1700) / big), 0.32 * (1 - t / dur)]; }), 0.8]);
export const bubbles = (dur: number, n: number, lo = 220, hi = 800): Buf => many(dur, n, () => [rnd() * dur * 0.94, drop(between(lo, hi), between(0.03, 0.09)), between(0.2, 1)]);
/** Loops of the same. */
export const patter = (dur: number, n: number, make: () => Buf, lo = 0.2): Buf => manyAround(dur, n, () => [rnd() * dur, make(), between(lo, 1)]);
/** A short sound of effort, surprise or joy. `size` 1 is a deep voice, 1.2 a high one. */
export const voice = (dur: number, from: number, to: number, size: number, vowels: [number, Vowel][], air = 0.2, rough = 0.15, attack = 0.05): Buf => speak({ dur, pitch: line([0, from * 0.92], [dur * 0.2, from], [dur, to]), amp: (t) => Math.min(1, t / attack) * Math.max(0, 1 - (t / dur) ** 2.2), vowels: vowels.map(([t, v]) => [t * dur, v]), air: (t) => air + 0.35 * (t / dur) ** 2, rough, size });
export const crack = (f: number, d = 0.06): Buf => mix([hp(white(d, perc(0.0002, d * 0.4)), f)], [strike(d * 2, f * 0.8, [[1, 1, d], [2.4, 0.6, d * 0.5], [4.3, 0.4, d * 0.3]]), 0.7], [thump(f * 0.12, d * 1.4), 0.5]);
/** Wood under tension: it sticks and slips. */
export const creak = (dur: number, from: number, to: number): Buf => { const n = Math.round(dur * (from + to) * 0.5), g = between(0.7, 1.4), f = between(520, 900); let t = 0; return many(dur, n, (i) => { t += 1 / (from + (to - from) * (i / n) ** g) * between(0.75, 1.25); return [t, strike(0.07, f * near(1, 0.03), [[1, 1, 0.05], [1.9, 0.6, 0.035], [3.3, 0.4, 0.02]]), Math.sin(Math.PI * Math.min(1, t / dur)) * between(0.5, 1)]; }); };
export const rubble = (dur: number, n: number, size = 1, env: (t: number) => number = (t) => Math.exp((-2.4 * t) / dur)): Buf => many(dur, n, () => { const t = rnd() ** 1.3 * dur * 0.95, big = rnd() ** 3; return [t, mix([knock(between(260, 1300) / size / (1 + big), between(0.02, 0.06))], [thump(90 / size, 0.12 + 0.1 * big), big * 1.4]), env(t) * between(0.25, 1)]; });
export const rumble = (dur: number, f: number, env: Fn): Buf => lp(pink(dur, env), f);
export const whistle = (dur: number, f: Fn, a: Fn, air = 0.15): Buf => mix([sine(dur, f, a)], [bp(white(dur, a), f, 14), air * 3]);
export const horn = (dur: number, f: number, env: Fn, n = 5): Buf => { const p: Part[] = []; for (const k of [1, 1.004, 1.5, 2.003].slice(0, n)) p.push([fm(dur, f * k, 1, (t) => 1.6 + Math.min(1, t * 8) * 1.4, env), k > 1.4 ? 0.45 : 0.7]); return lp(mix(...p), f * 9); };
export const claps = (dur: number, n: number, env: (t: number) => number = () => 1): Buf => many(dur, n, () => { const t = rnd() * dur; return [t, puff(between(900, 2100), 0.035, 1.4, 0.0006), env(t) * between(0.2, 1)]; });
export const cheerer = (): Buf => { const size = pick([1, 1.05, 1.15, 1.2, 1.32]), base = size > 1.1 ? between(260, 420) : between(150, 260), dur = between(0.6, 1.5), kind = rnd(); return kind < 0.4 ? voice(dur, base, base * 1.5, size, [[0, 'u'], [0.2, 'u'], [1, 'u']], 0.15, 0.2) : kind < 0.75 ? voice(dur, base * 1.25, base * 0.85, size, [[0, 'e'], [0.3, 'ae'], [1, 'a']], 0.15, 0.35) : voice(dur, base * 1.1, base, size, [[0, 'o'], [1, 'o']], 0.2, 0.3); };
export const silence = (d: number): Buf => buf(d);
export const inRoom = (b: Buf, tail = 0.7, wet = 0.3): Buf => room(b, tail, wet);
export const clean = (b: Buf): Buf => fade(peak(b), 0.001, 0.02);
export { SR };

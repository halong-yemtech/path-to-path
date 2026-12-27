/** The lighthouse. Nothing else in the game may sound like the golden bell. */
import { around, between, bp, breath, gain, glide, hump, line, lp, many, manyAround, mix, near, note, perc, pink, rnd, room, sat, sine, strike, white, wide, type Buf, type Mode, type Part } from './dsp';
import { bronze, pulled, rung, triumph } from './triumph';
import { cheerer, claps, creak, horn, inRoom, loop, mallet, one, pluck, puff, sparkle, takes, thump, tune, whoosh, type Folder } from './parts';

const cheers = (dur: number, n: number, wrap: boolean): Buf => { const make = (): [number, Buf, number] => [rnd() * dur * (wrap ? 1 : 0.6), cheerer(), between(0.3, 1)]; const b = (wrap ? manyAround : many)(dur, n, make); return wrap ? around(b, (d) => lp(room(d, 0.7, 0.3), 4200)) : lp(room(b, 0.7, 0.3), 4200); };
const hands = (dur: number, perSec: number, env?: (t: number) => number): Buf => claps(dur, Math.round(dur * perSec), env);
const brass = (n: string, d: number): Buf => horn(d, note(n), line([0, 0], [0.03, 1], [d * 0.75, 0.8], [d, 0]), 2);
const chord = (n: string[], d: number): Buf => mix(...n.map((x) => [brass(x, d), 0.5] as Part));

export const victory: Folder = {
  triumph: { ...one(triumph), quality: 1.5 },
  'golden-bell': { ...one(() => { const [l, r] = rung(bronze(10), 10), end = line([6.5, 1], [10, 0]); return [gain(l, end), gain(r, end)]; }), quality: 3 },
  'bell-far': one(() => { const [l, r] = bronze(7, 146.83, 0.4), end = line([3, 1], [7, 0]); return lp(room(gain(mix([l, 0.5], [r, 0.5]), end), 3.4, 0.55), 1500); }),
  'bell-rope': one(pulled),
  'final-step': one(() => room(mix([thump(62, 0.3, 1), 1.2], [strike(0.4, 230, [[1, 1, 0.16], [2.4, 0.5, 0.09]]), 0.6], [bp(white(0.06, perc(0.001, 0.05)), 1700, 1), 0.7], [breath(0.7, false, hump(0.7), 1.08), 0.35, 0.18]), 2, 0.5)),
  'finish-second': one(() => room(mix([brass('D4', 0.2), 0.5], [brass('F#4', 0.2), 0.5, 0.22], [chord(['D4', 'F#4', 'A4'], 1.3), 0.9, 0.46], [tune(['D5', 'A5', 'D6'], 0.1, 1.2), 0.7, 0.56], [sparkle(1.1, 18), 0.3, 0.6]), 1.4, 0.3)),
  'finish-third': one(() => room(mix([brass('A3', 0.2), 0.5], [chord(['D4', 'A4'], 1.1), 0.8, 0.24], [tune(['A4', 'D5', 'F#5'], 0.1, 1.1), 0.75, 0.32], [sparkle(0.7, 8), 0.25, 0.4]), 1.2, 0.3)),
  finish: one(() => inRoom(mix([tune(['D4', 'A4', 'D5', 'F#5'], 0.12, 1.2), 0.9], [mallet('D3', 1.1), 0.5, 0.36], [mallet('A3', 1.1), 0.4, 0.36]), 1, 0.3)),
  'personal-best': one(() => room(mix([tune(['A4', 'B4', 'D5', 'F#5', 'A5', 'B5', 'D6'], 0.07, 1.1), 0.9], [sparkle(1, 18), 0.4, 0.4], [pluck('D4', 1.3), 0.5, 0.42]), 1.2, 0.32)),
  confetti: takes(3, () => mix([puff(700, 0.07, 0.7, 0.0005), 1.1], [thump(90, 0.12, 0.9), 0.7], [many(1.4, 90, () => { const t = 0.05 + rnd() ** 1.3 * 1.3; return [t, puff(between(3200, 7800), 0.012, 2), (1.4 - t) * between(0.1, 0.5)]; }), 0.7])),
  'firework-rise': takes(3, () => { const d = near(1); return mix([sine(d, (t) => glide(620, 1900, d)(t) * (1 + 0.02 * Math.sin(t * 90)), line([0, 0], [0.1, 0.7], [d, 0])), 0.35], [bp(white(d, line([0, 0], [0.05, 1], [d, 0.1])), glide(900, 3600, d), 1.6), 0.7]); }),
  firework: takes(5, () => room(mix([thump(near(56), 0.45, 1), 0.7], [lp(sat(white(0.5, perc(0.001, 0.45)), 1.5), glide(4200, 700, 0.4)), 1], [many(1.5, 90, () => { const t = 0.12 + rnd() ** 1.2 * 1.3; return [t, puff(between(2300, 7200), between(0.004, 0.014), 1.6), (1.5 - t) * between(0.2, 1)]; }), 1.2]), 1.7, 0.4)),
  'crowd-cheer': takes(3, () => { const d = 3.2, e = line([0, 0], [0.25, 1], [1.6, 0.8], [d, 0]); return mix([cheers(d, 44, false).map((x, i) => x * e(i / 44100)), 1], [hands(d, 90, e), 0.5], [bp(pink(d, e), 1200, 0.6), 0.5]); }),
  'crowd-roar': loop(() => wide(() => mix([cheers(10, 60, true), 1], [patterClaps(10, 70), 0.4], [around(pink(10), (d) => bp(d, 1100, 0.6)), 0.35]))),
  applause: takes(2, () => { const d = 2.8, e = line([0, 0], [0.3, 1], [1.4, 0.8], [d, 0]); return inRoom(hands(d, 130, e), 0.6, 0.25); }),
};
function patterClaps(dur: number, perSec: number): Buf { return manyAround(dur, dur * perSec, () => [rnd() * dur, puff(between(900, 2100), 0.035, 1.4, 0.0006), between(0.2, 1)]); }

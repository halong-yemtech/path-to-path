/** Contests between racers: firm and athletic, never brutal. */
import { bp, fm, glide, hp, hump, line, lp, mix, near, note, perc, pink, sine, strike, white, type Buf, type Part } from './dsp';
import { clank, grit, inRoom, knock, mallet, one, pluck, puff, sparkle, takes, tap, thump, tune, voice, whoosh, type Folder } from './parts';

const glove = (f: number, d: number, snap: number): Buf => mix([thump(f, d, 0.9), 1], [puff(near(1300), 0.04, 0.8, 0.0006), snap], [bp(pink(0.1, perc(0.002, 0.09)), 520, 0.9), 0.8]);
const pad = (notes: string[], d: number, a: (t: number) => number): Buf => lp(mix(...notes.flatMap((n) => [[fm(d, note(n), 1, 0.7, a), 0.5], [fm(d, note(n) * 1.004, 1, 0.7, a), 0.4]] as Part[])), 2600);
export const combat: Folder = {
  start: one(() => mix([thump(58, 0.5, 0.8), 1], [thump(58, 0.5, 0.8), 0.9, 0.2], [whoosh(0.5, 400, 2200, 1), 0.5, 0.05], [strike(1.1, 196, [[1, 0.7, 0.8], [1.5, 0.5, 0.6], [2.8, 0.3, 0.3]]), 0.5, 0.2])),
  swing: takes(5, () => mix([whoosh(near(0.2), 700, 2300, 1.7, 2), 1], [bp(pink(0.14, hump(0.14)), 1300, 0.8), 0.3])),
  'hit-light': takes(5, () => glove(near(118), 0.11, 0.8)),
  'hit-heavy': takes(5, () => mix([glove(near(74), 0.26, 1), 1.2], [thump(50, 0.3, 0.5), 0.9], [grit(0.2, 14, 900, 3000, 0.008, (t) => Math.exp(-t * 12)), 0.3, 0.03])),
  block: takes(4, () => mix([lp(thump(near(150), 0.12, 1), 900), 1], [knock(near(360), 0.05), 0.35], [bp(pink(0.12, perc(0.002, 0.11)), 420, 1), 0.8])),
  dodge: takes(4, () => mix([whoosh(near(0.26), 1200, 4200, 1, 1.4), 1], [bp(white(0.12, hump(0.12)), 2100, 1.2), 0.35, 0.14])),
  counter: takes(3, () => mix([tap(near(1050), 0.05, 1), 0.7], [clank(near(1500), 0.18, 0.4), 0.3], [glove(96, 0.16, 1.2), 1, 0.045], [hp(white(0.05, perc(0.0004, 0.05)), 3200), 0.35, 0.045])),
  footwork: takes(5, () => mix([bp(white(0.09, hump(0.09)), glide(1500, 2500, 0.09), 1), 0.8], [thump(near(100), 0.06), 0.5, 0.02], [bp(white(0.08, hump(0.08)), 1900, 1), 0.6, near(0.12)], [thump(near(108), 0.05), 0.4, near(0.13)])),
  stagger: takes(3, () => mix([thump(82, 0.12, 0.9), 0.8], [bp(white(0.2, hump(0.2)), glide(2200, 1200, 0.2), 1), 0.8, 0.08], [thump(88, 0.12, 0.9), 0.7, 0.24], [bp(white(0.2, hump(0.2)), glide(1900, 1100, 0.2), 1), 0.6, 0.34], [thump(94, 0.1), 0.5, 0.48])),
  intimidate: takes(2, () => mix([voice(0.7, 105, 82, 0.92, [[0, 'o'], [0.4, 'a'], [1, 'uh']], 0.2, 0.9), 1], [sine(0.8, glide(62, 40, 0.8), hump(0.8)), 0.7], [bp(pink(0.7, hump(0.7)), 240, 1), 0.5])),
  special: takes(2, () => mix([whoosh(0.42, 300, 5200, 1.1, 2), 0.8], [pad(['D3', 'A3', 'F#4'], 0.7, line([0, 0], [0.35, 1], [0.7, 0])), 0.35], [thump(46, 0.5, 1), 1.3, 0.38], [glove(70, 0.3, 1.2), 1, 0.38], [sparkle(0.7, 14), 0.3, 0.4], [strike(1, 293.7, [[1, 1, 0.8], [1.5, 0.5, 0.6], [3, 0.2, 0.3]]), 0.4, 0.38])),
  unbalance: takes(2, () => mix([sine(0.7, (t) => 520 * (1 - 0.55 * (t / 0.7)) * (1 + 0.06 * Math.sin(t * 46)), hump(0.7, 0.7)), 0.4], [whoosh(0.5, 2200, 500, 1), 0.6], [thump(58, 0.3, 1), 1, 0.5], [thump(72, 0.2, 1), 0.6, 0.62])),
  surrender: one(() => mix([tune(['A4', 'F#4', 'D4'], 0.16, 0.7, mallet), 0.8], [bp(pink(0.5, hump(0.5)), 900, 0.7), 0.3])),
  win: one(() => inRoom(mix([thump(72, 0.3), 0.5], [tune(['D4', 'F#4', 'A4', 'D5'], 0.09, 1.1), 1], [pluck('F#5', 1.4), 0.7, 0.42], [pluck('A4', 1.4), 0.5, 0.42], [strike(1.2, 1174.7, [[1, 0.6, 0.9], [2.76, 0.2, 0.3]]), 0.4, 0.42]), 0.8, 0.25)),
  lose: one(() => inRoom(mix([tune(['A4', 'G4', 'E4', 'D4'], 0.17, 0.8, mallet, 0.92), 1], [thump(60, 0.35), 0.4, 0.51]), 0.7, 0.25)),
  recover: one(() => mix([whoosh(0.4, 500, 1700, 0.9), 0.5], [tune(['A4', 'D5'], 0.12, 0.8), 0.7, 0.12], [bp(white(0.12, hump(0.12)), 1700, 1), 0.4, 0.05])),
};

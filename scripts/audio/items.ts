/** Backpack, things and money. The rarer a find, the longer and richer it rings. */
import { between, bp, fm, glide, hp, hump, line, lp, many, mix, near, note, perc, pink, rnd, room, sine, strike, white, type Buf, type Part } from './dsp';
import { bubbles, clank, coin, creak, drop, grit, hiss, inRoom, knock, mallet, one, pluck, puff, sparkle, takes, tap, thump, tune, whoosh, type Folder } from './parts';

const zip = (dur: number, up: boolean): Buf => { const n = Math.round(dur * 210), f = up ? glide(1500, 3300, dur) : glide(3100, 1400, dur); return many(dur, n, (i) => { const t = (i / n) * dur; return [t, puff(f(t), 0.006, 3), 0.6 + rnd() * 0.4]; }); };
const cloth = (d: number, f = 1200): Buf => bp(pink(d, hump(d, 1.1)), glide(f, f * 1.5, d), 0.7);
const pad = (notes: string[], d: number, a: (t: number) => number, warm = 2200): Buf => lp(mix(...notes.flatMap((n) => [[fm(d, note(n), 1, 0.8, a), 0.5], [fm(d, note(n) * 1.005, 1, 0.8, a), 0.4]] as Part[])), warm);
const handful = (n: number, gap: number): Buf => mix(...Array.from({ length: n }, (_, i) => [coin(), between(0.45, 1), i * near(gap, 0.35)] as Part));
const paper = (d: number): Buf => mix([bp(white(d, (t) => hump(d, 0.8)(t) * (0.4 + 0.6 * Math.abs(Math.sin(t * 37)))), glide(2400, 4300, d), 0.8), 1], [grit(d, 20, 2600, 6200, 0.006, hump(d)), 0.6]);

export const items: Folder = {
  'inventory-open': one(() => mix([zip(0.2, true), 0.6], [cloth(0.28), 0.8, 0.12], [mallet('A4', 0.4), 0.18, 0.18])),
  'inventory-close': one(() => mix([cloth(0.2, 1500), 0.8], [zip(0.18, false), 0.6, 0.07], [thump(150, 0.06), 0.35, 0.24])),
  'backpack-open': takes(3, () => mix([knock(900, 0.03), 0.4], [cloth(0.34, 900), 1, 0.03], [zip(0.16, true), 0.35, 0.16])),
  'container-open': takes(2, () => inRoom(mix([knock(520, 0.05), 0.7], [clank(700, 0.12, 0.4), 0.35, 0.05], [creak(0.5, 34, 80), 0.55, 0.12], [thump(82, 0.18, 0.9), 0.9, 0.62], [tune(['D5', 'A5'], 0.08, 0.7), 0.4, 0.62]), 0.5, 0.25)),
  pickup: takes(4, () => mix([cloth(0.12, 1700), 0.6], [tap(near(620), 0.06), 0.6, 0.04], [pluck('D5', 0.45, 0.5), 0.5, 0.05])),
  drop: takes(3, () => mix([whoosh(0.16, 1500, 700, 1), 0.4], [thump(110, 0.11, 0.9), 1, 0.13], [knock(560, 0.04), 0.4, 0.13], [knock(610, 0.03), 0.22, 0.25])),
  equip: takes(3, () => mix([cloth(0.18, 1500), 0.8], [clank(near(1150), 0.09, 0.5), 0.45, 0.13], [tap(780, 0.04), 0.6, 0.13], [mallet('D5', 0.4), 0.35, 0.16])),
  unequip: takes(2, () => mix([tap(620, 0.04), 0.6], [clank(900, 0.07, 0.3), 0.25], [cloth(0.22, 1100), 0.8, 0.04], [mallet('A4', 0.35), 0.25, 0.1])),
  'slot-move': takes(3, () => mix([bp(white(0.07, hump(0.07)), 2400, 1), 0.5], [tap(near(540), 0.04), 0.9, 0.05])),
  'repair-kit': takes(2, () => mix([clank(880, 0.1, 0.4), 0.5], [clank(1250, 0.08, 0.3), 0.35, 0.13], [mix(...Array.from({ length: 7 }, (_, i) => [tap(2300, 0.012, 1), 0.8, i * 0.04] as Part)), 0.6, 0.26], [mallet('D5', 0.5), 0.4, 0.58])),
  'fill-tank': takes(2, () => mix([knock(420, 0.06), 0.6], [bp(white(1.5, line([0, 0], [0.12, 1], [1.2, 0.8], [1.5, 0])), glide(480, 1150, 1.4), 1.4), 0.7, 0.1], [bubbles(1.4, 50, 200, 680), 0.6, 0.12], [clank(640, 0.09, 0.4), 0.45, 1.56])),
  drink: takes(3, () => mix([hiss(0.12, 3300, perc(0.002, 0.1)), 0.25], ...[0.16, 0.42, 0.68].map((t, i) => [mix([drop(near(260), 0.08), 1], [thump(190, 0.06, 0.3), 0.5], [bubbles(0.16, 4, 300, 640), 0.4]), 1 - i * 0.1, t] as Part), [bp(white(0.3, hump(0.3)), glide(1300, 800, 0.3), 1), 0.18, 0.95])),
  'energy-drink': takes(2, () => mix([knock(1500, 0.03), 0.6], [hiss(0.34, 5200, perc(0.003, 0.32)), 0.7, 0.03], [drop(280, 0.08), 0.8, 0.4], [drop(300, 0.08), 0.8, 0.6], [tune(['D5', 'F#5', 'A5'], 0.06, 0.6), 0.55, 0.78], [whoosh(0.4, 900, 3600, 1), 0.3, 0.74])),
  eat: takes(4, () => mix(...[0, 0.24, 0.47].map((t, i) => [mix([grit(0.11, 16, 900, 3600, 0.007, hump(0.11, 0.6), 2), 1], [puff(700, 0.05, 1), 0.7]), 1 - i * 0.18, near(t, 0.06)] as Part))),
  medicine: takes(2, () => mix([mix(...Array.from({ length: 5 }, (_, i) => [tap(near(2300, 0.08), 0.02), 0.7, i * near(0.045, 0.3)] as Part)), 0.5], [knock(1100, 0.03), 0.5, 0.26], [drop(300, 0.07), 0.5, 0.42], [tune(['A4', 'D5', 'E5'], 0.1, 0.9), 0.5, 0.5])),
  'skill-book': takes(2, () => mix([thump(170, 0.07, 0.8), 0.6], [paper(0.24), 0.7, 0.07], [paper(0.2), 0.6, 0.3], [paper(0.18), 0.5, 0.5], [tune(['D5', 'E5', 'A5', 'B5'], 0.08, 0.9), 0.4, 0.6])),
  coins: takes(4, () => handful(6, 0.045)),
  purchase: takes(2, () => mix([handful(3, 0.06), 0.7], [thump(120, 0.08), 0.5, 0.2], [strike(1, 2093, [[1, 1, 0.8], [2.7, 0.3, 0.3]]), 0.5, 0.22], [tap(700, 0.05), 0.5, 0.2])),
  sell: takes(2, () => mix([tap(480, 0.06), 0.7], [handful(8, 0.05), 0.9, 0.08], [strike(0.8, 1568, [[1, 1, 0.6], [2.7, 0.3, 0.2]]), 0.35, 0.5])),
  'no-money': one(() => mix([knock(250, 0.08), 0.8], [coin(2500), 0.2, 0.03], [mallet('E4', 0.4), 0.5, 0.02], [mallet('D#4', 0.5), 0.5, 0.17])),
  'pack-full': one(() => mix([cloth(0.2, 700), 1], [thump(120, 0.1, 0.8), 0.9, 0.08], [thump(110, 0.1, 0.8), 0.7, 0.25], [creak(0.14, 60, 90), 0.2, 0.12], [mallet('D4', 0.35), 0.4, 0.25])),
  // Finds, from common to mythical
  'find-common': one(() => mix([pluck('D5', 0.5, 0.6), 0.9], [pluck('A5', 0.5, 0.5), 0.5, 0.07])),
  'find-uncommon': one(() => mix([tune(['D5', 'F#5', 'A5'], 0.07, 0.8), 1], [hp(white(0.2, hump(0.2)), 6200), 0.05, 0.1])),
  'find-rare': one(() => inRoom(mix([tune(['D5', 'F#5', 'A5', 'D6'], 0.075, 1), 1], [sparkle(0.9, 14), 0.4, 0.22]), 0.9, 0.3)),
  'find-epic': one(() => room(mix([whoosh(0.5, 500, 4200, 1), 0.35], [pad(['D3', 'A3', 'D4', 'F#4'], 1.7, line([0, 0], [0.35, 1], [1, 0.7], [1.7, 0])), 0.4], [tune(['A4', 'D5', 'F#5', 'A5', 'D6'], 0.085, 1.2), 0.9, 0.2], [sparkle(1.3, 22, 2400, 7600), 0.4, 0.5]), 1.5, 0.35)),
  'find-legendary': one(() => room(mix([sine(0.9, glide(55, 73.4, 0.5), hump(0.9)), 0.6], [whoosh(0.55, 300, 5600, 1, 2), 0.45], [pad(['D3', 'A3', 'D4', 'F#4', 'A4'], 2.4, line([0, 0], [0.45, 1], [1.4, 0.8], [2.4, 0]), 3000), 0.5], [tune(['D4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6'], 0.09, 1.4), 0.9, 0.42], [strike(2.4, 587.3, [[0.5, 0.5, 2], [1, 1, 1.8], [1.5, 0.4, 1.2], [2, 0.5, 1], [3.01, 0.25, 0.7]]), 0.45, 1.02], [sparkle(2.2, 44, 2000, 8800), 0.45, 0.9]), 2.2, 0.4)),
  'find-mythical': one(() => room(mix([sine(1.5, glide(41, 73.4, 1.1), hump(1.5)), 0.8], [back_(), 0.4], [pad(['D3', 'A3', 'D4', 'E4', 'A4'], 1.6, line([0, 0], [0.9, 1], [1.6, 0]), 1800), 0.5], [pad(['D3', 'D4', 'F#4', 'A4', 'C#5'], 2.6, line([0, 0], [0.12, 1], [1.4, 0.8], [2.6, 0]), 3600), 0.55, 1.1], [strike(3, 293.7, [[0.5, 0.7, 2.6], [1, 1, 2.4], [1.2, 0.3, 1.6], [1.5, 0.5, 1.6], [2, 0.6, 1.3], [3.01, 0.3, 0.8]]), 0.55, 1.1], [tune(['D5', 'A5', 'C#6', 'D6', 'F#6', 'A6'], 0.1, 1.5), 0.7, 1.15], [sparkle(3, 80, 1900, 9400), 0.5, 1.2]), 2.8, 0.45)),
};
function back_(): Buf { return Float32Array.from(sparkle(1.2, 30, 1800, 7200)).reverse(); }

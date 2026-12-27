/** What everybody notices: the start, the state of the race and news from the island. */
import { around, bp, drift, fm, glide, hump, line, lp, many, manyAround, mix, near, note, perc, pick, pink, pulse, rnd, room, sine, strike, white, wide, babble, between, type Buf, type Part } from './dsp';
import { clank, creak, crack, horn, inRoom, knock, loop, mallet, one, pluck, puff, sparkle, takes, tap, thump, tune, whoosh, type Folder } from './parts';

const beep = (f: number, d: number): Buf => mix([sine(d, f, line([0, 0], [0.008, 1], [d * 0.6, 0.8], [d, 0])), 0.8], [sine(d, f * 2, line([0, 0], [0.008, 0.6], [d, 0])), 0.25], [sine(d, f * 3, line([0, 0], [0.008, 0.4], [d * 0.7, 0])), 0.12], [thump(f / 4, 0.12, 0.4), 0.35]);
/** Two notes that belong to every warning. Each danger adds its own voice. */
const warn = (own: Buf, g = 1): Buf => mix([mix([mallet('A4', 0.5), 0.9], [mallet('E4', 0.7), 1, 0.17], [mallet('A4', 0.5), 0.8, 0.44], [mallet('E4', 0.8), 0.9, 0.61]), 0.75], [own, g, 0.1]);
const wail = (d: number, a: number, b: number, n: number): Buf => sine(d, (t) => a + (b - a) * (0.5 - 0.5 * Math.cos((2 * Math.PI * n * t) / d)), hump(d, 0.4));
const brass = (n: string, d: number): Buf => horn(d, note(n), line([0, 0], [0.03, 1], [d * 0.75, 0.8], [d, 0]), 2);

export const events: Folder = {
  // The start
  'crowd-wait': loop(() => wide(() => around(manyAround(12, 26, () => { const s = pick([1, 1.05, 1.17, 1.24, 1.34]); return [rnd() * 12, babble(between(1.4, 3.8), s, s > 1.1 ? between(180, 260) : between(95, 145), between(4, 6.5)), between(0.3, 1)]; }), (d) => lp(room(d, 0.5, 0.3), 2700)))),
  camera: takes(4, () => mix([tap(2700, 0.012, 1), 0.7], [bp(white(0.03, perc(0.001, 0.03)), 3600, 1), 0.8], [tap(2200, 0.012, 1), 0.6, near(0.055)], [bp(white(0.03, perc(0.001, 0.03)), 2900, 1), 0.5, 0.055])),
  'count-3': one(() => inRoom(beep(293.7, 0.34), 0.5, 0.25)), 'count-2': one(() => inRoom(beep(370, 0.34), 0.5, 0.25)), 'count-1': one(() => inRoom(mix([beep(440, 0.16), 1], [beep(440, 0.3), 1, 0.17]), 0.5, 0.25)),
  go: one(() => room(mix([thump(42, 0.6, 1), 1.2], [lp(white(0.25, perc(0.001, 0.24)), 2600), 0.8], [horn(1.5, 293.7, line([0, 0], [0.03, 1], [1.2, 0.9], [1.5, 0]), 4), 1], [horn(1.5, 440, line([0, 0], [0.05, 1], [1.2, 0.8], [1.5, 0]), 2), 0.6], [horn(1.5, 587.3, line([0, 0], [0.07, 1], [1.2, 0.7], [1.5, 0]), 1), 0.4]), 1.6, 0.35)),
  // The state of the race
  overtake: takes(3, () => mix([whoosh(0.34, 800, 3600, 1, 1.4), 0.7], [tune(['A4', 'D5'], 0.07, 0.6), 0.8, 0.1])),
  overtaken: takes(2, () => mix([whoosh(0.42, 2800, 600, 1, 1.4), 0.7], [mallet('A4', 0.4), 0.6, 0.12], [mallet('E4', 0.5), 0.6, 0.2])),
  'first-place': one(() => room(mix([whoosh(0.4, 600, 4200, 1), 0.4], [brass('D4', 0.22), 0.5, 0.1], [brass('F#4', 0.22), 0.5, 0.27], [brass('A4', 0.75), 0.6, 0.44], [brass('D5', 0.75), 0.4, 0.44], [sparkle(0.8, 10), 0.3, 0.5], [thump(60, 0.3), 0.5, 0.44]), 1.1, 0.3)),
  'top-three': one(() => inRoom(mix([whoosh(0.35, 700, 3400, 1), 0.4], [tune(['A4', 'D5', 'F#5'], 0.085, 1), 0.9, 0.08], [pluck('A5', 1), 0.5, 0.36]), 0.8, 0.28)),
  checkpoint: one(() => inRoom(mix([strike(1.4, 783.99, [[1, 1, 1.1], [2, 0.3, 0.6], [2.76, 0.25, 0.4]]), 0.6], [strike(1.6, 1174.7, [[1, 1, 1.3], [2, 0.3, 0.6], [2.76, 0.25, 0.4]]), 0.6, 0.16], [thump(110, 0.1), 0.3]), 0.9, 0.28)),
  arrive: one(() => mix([mallet('D4', 0.6), 0.7], [mallet('A4', 0.7), 0.7, 0.11], [bp(pink(0.4, hump(0.4)), 1400, 0.8), 0.2])),
  junction: one(() => mix([mallet('A4', 0.4), 0.8], [mallet('D5', 0.5), 0.8, 0.13], [mallet('A4', 0.4), 0.5, 0.26], [mallet('E5', 0.6), 0.7, 0.39])),
  shortcut: one(() => room(mix([whoosh(0.7, 400, 3600, 0.9), 0.5], [tune(['D5', 'G#5', 'A5', 'E6'], 0.11, 1.2), 0.8, 0.15], [sparkle(1, 15, 2600, 7600), 0.35, 0.4]), 1.4, 0.38)),
  alert: takes(2, () => mix([mallet('E5', 0.3), 1], [mallet('E5', 0.35), 1, 0.14], [thump(88, 0.12), 0.5])),
  danger: takes(2, () => mix([fm(0.9, glide(98, 82, 0.9), 1.01, 2.6, line([0, 0], [0.06, 1], [0.9, 0])), 0.7], [mallet('D#5', 0.3), 0.8, 0.05], [mallet('D#5', 0.35), 0.8, 0.2], [thump(52, 0.35, 0.9), 0.7])),
  critical: one(() => mix(...[0, 0.2, 0.4].map((t, i) => [mix([lp(pulse(0.13, 659, hump(0.13, 0.3)), 2400), 0.4], [mallet('E5', 0.3), 0.7], [thump(74, 0.1), 0.5]), 1 - i * 0.08, t] as Part))),
  mystery: one(() => room(mix([tune(['D4', 'F4', 'G#4', 'B4'], 0.19, 1.3), 0.8], [bp(pink(1.4, hump(1.4)), glide(500, 1500, 1.4), 3), 0.5]), 1.8, 0.45)),
  meet: takes(2, (i) => mix([mallet(['D4', 'E4'][i], 0.4), 0.8], [mallet(['F#4', 'G4'][i], 0.4), 0.8, 0.11], [mallet(['A4', 'B4'][i], 0.5), 0.8, 0.22])),
  good: one(() => tune(['D5', 'F#5', 'A5'], 0.09, 0.8, mallet)), bad: one(() => mix([mallet('F4', 0.5), 0.9], [mallet('D4', 0.7), 0.9, 0.17], [thump(74, 0.16), 0.4, 0.17])),
  sad: one(() => inRoom(tune(['A4', 'F4', 'E4', 'D4'], 0.24, 1.1, mallet, 0.94), 1, 0.35)),
  'story-done': one(() => room(mix([tune(['D4', 'A4', 'B4', 'F#5', 'A5'], 0.16, 1.4), 0.9], [sparkle(1, 12), 0.25, 0.7], [mallet('D3', 1.2), 0.5, 0.64]), 1.4, 0.35)),
  // The island
  'warn-storm': one(() => warn(room(lp(pink(1.6, perc(0.08, 1.5)), 210), 1.4, 0.4), 2.2)),
  'warn-flood': one(() => warn(mix([wail(1.7, 330, 520, 2), 0.35], [bp(pink(1.7, hump(1.7)), glide(300, 900, 1.7), 0.7), 0.9]))),
  'warn-bridge': one(() => warn(mix([creak(1.3, 24, 60), 1.1], [crack(1400, 0.07), 0.8, 1.05]))),
  'warn-snow': one(() => warn(bp(pink(1.8, hump(1.8)), line([0, 600], [0.8, 2300], [1.8, 700]), 5), 2)),
  'warn-sand': one(() => warn(mix([bp(white(1.8, hump(1.8)), 5200, 0.7), 0.5], [bp(pink(1.8, hump(1.8)), 700, 1), 0.9]))),
  'warn-landslide': one(() => warn(mix([lp(pink(1.7, hump(1.7)), 150), 2.2], [many(1.6, 16, () => [rnd() * 1.4, knock(between(260, 900), 0.05), between(0.3, 0.8)]), 0.7]))),
  'warn-bandits': one(() => warn(mix([horn(0.42, 155.6, hump(0.42, 0.4), 2), 0.6], [horn(0.8, 146.8, hump(0.8, 0.4), 2), 0.6, 0.45]))),
  'warn-closure': one(() => warn(mix(...[0, 0.24, 0.48, 0.72].map((t) => [mix([knock(320, 0.07), 1], [clank(900, 0.05, 0.3), 0.3]), 0.8, t] as Part)))),
  'warn-fuel': one(() => warn(mix(...[0, 0.3, 0.62].map((t) => [mix([bubbles_(), 0.8], [knock(240, 0.08), 0.6]), 0.8, t] as Part)))),
  'warn-breakdown': one(() => warn(mix([clank(320, 0.4, 0.7), 0.6, 0.1], [puff(420, 0.14, 0.8), 0.9, 0.3], [puff(380, 0.12, 0.8), 0.7, 0.55], [bp(white(0.8, hump(0.8)), 3300, 0.8), 0.3, 0.6]))),
  'warn-heat': one(() => warn(bp(white(1.6, (t) => hump(1.6)(t) * (0.6 + 0.4 * Math.sin(t * 480))), 5100, 7), 1.4)),
  'warn-fog': one(() => warn(horn(1.7, 82.4, line([0, 0], [0.2, 1], [1.3, 1], [1.7, 0]), 3), 0.6)),
  'warn-over': one(() => tune(['E4', 'A4', 'D5'], 0.14, 0.9, mallet)),
  merchant: one(() => mix(...[0, 0.22, 0.44, 0.75].map((t, i) => [strike(1, near(1480, 0.01), [[1, 1, 0.7], [2.1, 0.4, 0.4], [3.4, 0.3, 0.2]]), 0.9 - i * 0.12, t] as Part))),
  treasure: one(() => room(mix([tune(['A4', 'C#5', 'E5', 'G#5', 'B5'], 0.1, 1.1), 0.8], [sparkle(1.2, 22, 2300, 8200), 0.5, 0.25]), 1.3, 0.35)),
  helicopter: loop(() => { const n = 11, d = 2; return mix([manyAround(d, n, (i) => [(i / n) * d, mix([thump(64, 0.13, 1), 1], [bp(pink(0.12, hump(0.12)), 420, 0.8), 1.2]), 0.9 + 0.1 * (i % 2)]), 1], [around(pink(d), (x) => bp(x, 900, 0.8)), 0.25], [sine(d, 205, 0.3), 0.12]); }),
  'crate-fall': one(() => { const w = drift(2.2, 4); return mix([bp(pink(2.2, line([0, 0], [1.6, 1], [2.2, 0.4])), (t) => 500 + 700 * w(t) + 400 * (t / 2.2), 1.6), 1], [manyAround(2.2, 9, () => [rnd() * 2, lp(white(0.09, perc(0.004, 0.09)), 1100), 0.6]), 0.5]); }),
  'crate-land': takes(2, () => inRoom(mix([thump(46, 0.45, 1), 1.4], [knock(210, 0.14), 0.9], [creak(0.2, 60, 100), 0.35, 0.06], [knock(330, 0.08), 0.5, 0.16], [bp(pink(0.7, perc(0.01, 0.7)), 900, 0.6), 0.6]), 0.7, 0.25)),
  passage: one(() => room(mix([bp(pink(1.3, line([0, 0], [0.2, 1], [1, 0.8], [1.3, 0])), 240, 0.8), 1.5], [thump(50, 0.35, 1), 0.9, 1.2], [tune(['D5', 'F#5', 'G#5', 'C#6'], 0.12, 1.2), 0.6, 0.75]), 1.8, 0.42)),
};
function bubbles_(): Buf { return bp(pink(0.2, hump(0.2)), glide(280, 640, 0.2), 4); }

/** Growth: experience, attributes, talents and what goes on in the laboratory. */
import { fm, glide, hump, line, lp, mix, note, pulse, room, sine, strike, white, bp, type Buf, type Part } from './dsp';
import { inRoom, mallet, one, pluck, puff, sparkle, takes, tap, thump, tune, whoosh, type Folder } from './parts';

const pad = (notes: string[], d: number, a: (t: number) => number, warm = 2400): Buf => lp(mix(...notes.flatMap((n) => [[fm(d, note(n), 1, 0.8, a), 0.5], [fm(d, note(n) * 1.005, 1, 0.8, a), 0.4]] as Part[])), warm);
/** Energy that gathers, from one pitch to another. */
const charge = (d: number, a: number, b: number): Buf => mix([fm(d, glide(a, b, d), 2, (t) => 0.4 + 2 * (t / d), line([0, 0], [d * 0.85, 1], [d, 0])), 0.5], [bp(white(d, line([0, 0], [d * 0.9, 1], [d, 0])), glide(a * 4, b * 5, d), 2.4), 0.5]);
export const abilities: Folder = {
  experience: takes(3, (i) => mix([pluck(['A5', 'B5', 'D6'][i], 0.4, 0.5), 0.8], [strike(0.3, note(['A6', 'B6', 'D7'][i]), [[1, 1, 0.25]]), 0.2, 0.05])),
  'level-up': one(() => room(mix([whoosh(0.4, 500, 3600, 1), 0.35], [tune(['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'], 0.075, 1.1), 0.9, 0.05], [pad(['D4', 'F#4', 'A4'], 1.4, line([0, 0], [0.2, 1], [1.4, 0])), 0.4, 0.4], [strike(1.6, 1174.7, [[1, 1, 1.3], [1.5, 0.4, 0.9], [2.76, 0.2, 0.4]]), 0.5, 0.5], [sparkle(1, 16), 0.3, 0.55]), 1.2, 0.3)),
  'attribute-up': takes(3, (i) => mix([mallet(['D5', 'E5', 'F#5'][i], 0.5), 0.8], [mallet(['A5', 'B5', 'D6'][i], 0.7), 0.9, 0.085], [whoosh(0.25, 900, 2800, 1), 0.2])),
  'attribute-down': takes(2, (i) => mix([mallet(['A4', 'G4'][i], 0.4), 0.8], [mallet(['F4', 'D#4'][i], 0.6), 0.9, 0.11], [whoosh(0.28, 1700, 600, 1), 0.2])),
  'ability-new': one(() => room(mix([pad(['D4', 'A4', 'E5'], 1.5, line([0, 0], [0.4, 1], [1.5, 0])), 0.4], [tune(['A4', 'E5', 'A5', 'C#6'], 0.13, 1.2), 0.8, 0.1], [sparkle(1.1, 18), 0.4, 0.4]), 1.4, 0.35)),
  'ability-use': takes(2, (i) => inRoom(mix([charge(0.32, 180 + i * 30, 740 + i * 90), 0.6], [thump(58, 0.35, 0.8), 0.9, 0.3], [whoosh(0.6, 900, 4600, 0.9), 0.6, 0.26], [strike(1.2, 587.3 + i * 73, [[1, 1, 0.9], [1.5, 0.6, 0.7], [2, 0.4, 0.5]]), 0.5, 0.3], [sparkle(0.6, 9), 0.25, 0.35]), 0.8, 0.3)),
  'ability-ready': one(() => mix([sine(0.3, glide(520, 880, 0.2), hump(0.3)), 0.25], [strike(0.9, 880, [[1, 1, 0.7], [2, 0.25, 0.4]]), 0.6, 0.12], [strike(0.9, 1318.5, [[1, 1, 0.6]]), 0.35, 0.2])),
  'enhance-ok': one(() => inRoom(mix([charge(0.6, 160, 900), 0.6], [tap(1400, 0.04), 0.5, 0.58], [tune(['D5', 'A5', 'D6'], 0.08, 1), 0.9, 0.6], [sparkle(0.6, 9), 0.3, 0.7]), 0.7, 0.3)),
  'enhance-great': one(() => room(mix([charge(0.7, 140, 1250), 0.6], [thump(52, 0.5, 0.8), 1, 0.68], [pad(['D4', 'F#4', 'A4', 'D5'], 1.5, line([0, 0], [0.05, 1], [1.5, 0]), 3400), 0.45, 0.68], [tune(['D5', 'F#5', 'A5', 'D6', 'F#6'], 0.065, 1.2), 0.9, 0.7], [sparkle(1.4, 30, 2200, 8800), 0.45, 0.8]), 1.6, 0.35)),
  'enhance-fail': one(() => inRoom(mix([charge(0.55, 160, 620), 0.6], [puff(520, 0.18, 0.7), 1, 0.54], [sine(0.7, (t) => 420 * 0.35 ** (t / 0.7) * (1 + 0.07 * Math.sin(t * 60)), hump(0.7, 0.6)), 0.5, 0.56], [bp(white(0.7, (t) => hump(0.7)(t)), glide(2400, 700, 0.7), 1), 0.35, 0.58], [mallet('D#4', 0.6), 0.5, 1.02]), 0.6, 0.25)),
  'equip-upgraded': one(() => inRoom(mix([strike(0.9, 830, [[1, 0.8, 0.5], [1.5, 0.7, 0.4], [2.7, 0.5, 0.3], [4.1, 0.3, 0.2]]), 0.5], [thump(110, 0.1), 0.5], [strike(0.9, 830, [[1, 0.8, 0.5], [1.5, 0.7, 0.4], [2.7, 0.5, 0.3]]), 0.45, 0.2], [tune(['D5', 'F#5', 'A5'], 0.08, 1), 0.8, 0.36], [sparkle(0.6, 8), 0.3, 0.45]), 0.7, 0.3)),
  buff: takes(2, () => mix([sine(0.5, glide(300, 900, 0.45), hump(0.5)), 0.25], [whoosh(0.45, 700, 3000, 1), 0.35], [tune(['E5', 'B5'], 0.08, 0.7), 0.6, 0.2])),
  debuff: takes(2, () => mix([sine(0.55, glide(560, 190, 0.5), hump(0.55)), 0.35], [whoosh(0.5, 2200, 500, 1), 0.35], [lp(pulse(0.4, 116, hump(0.4)), 500), 0.3, 0.1], [mallet('C4', 0.5), 0.5, 0.2])),
  'energy-full': one(() => inRoom(mix([whoosh(0.7, 300, 2600, 0.8), 0.45], [sine(0.8, glide(196, 587, 0.6), hump(0.8)), 0.3], [tune(['D4', 'A4', 'D5', 'A5'], 0.1, 1), 0.75, 0.25], [sparkle(0.6, 8), 0.25, 0.5]), 0.8, 0.28)),
};

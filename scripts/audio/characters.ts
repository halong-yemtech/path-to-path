/** Breath, effort and moods without words, in a deep (a) and a high (b) voice. */
import { breath, drift, glide, hump, line, lp, mix, near, perc, sine, speak, type Buf, type Part, type Vowel } from './dsp';
import { bubbles, puff, takes, thump, voice, type Folder, type Sound } from './parts';

type Make = (size: number, pitch: number, take: number) => Buf;
const both = (id: string, n: number, make: Make): [string, Sound][] => [[`${id}-a`, takes(n, (i) => make(1, 118, i))], [`${id}-b`, takes(n, (i) => make(1.17, 205, i))]];
/** One breath in and one breath out. */
const breaths = (into: number, out: number, gap: number, loud: number, tone: number): Make => (s) => { const a = near(into, 0.08), b = near(out, 0.08), g = near(gap, 0.2); return mix([breath(a, true, (t) => loud * 0.8 * hump(a, 0.8)(t), s)], [breath(b, false, (t) => loud * line([0, 0], [b * 0.12, 1], [b * 0.5, 0.5], [b, 0])(t), s, tone), 1, a + g]); };
const say = (dur: number, from: number, to: number, vowels: [number, Vowel][], air = 0.2, rough = 0.15): Make => (s, p) => { const k = near(1, 0.09); return voice(near(dur, 0.12), p * from * k, p * to * k, s * near(1, 0.03), vowels, air, rough); };
const beat = (strong: number): Buf => mix([sine(0.2, glide(74, 44, 0.09), perc(0.008, 0.17)), 1], [lp(puff(120, 0.1), 260), 0.8 * strong], [sine(0.18, glide(62, 40, 0.08), perc(0.008, 0.15)), 0.72, 0.21], [lp(puff(100, 0.08), 220), 0.5 * strong, 0.21]);

export const characters: Folder = Object.fromEntries([
  ...both('breath-easy', 5, breaths(0.5, 0.62, 0.1, 0.4, 0)),
  ...both('breath-moderate', 5, breaths(0.42, 0.52, 0.05, 0.7, 0.05)),
  ...both('breath-heavy', 5, breaths(0.34, 0.44, 0.03, 1, 0.16)),
  ...both('breath-exhausted', 5, (s, p, i) => { const w = breaths(0.42, 0.62, 0.02, 1, 0.34)(s, p, i); const d = drift(2, 9); return w.map((x, k) => x * (0.72 + d(k / 44100) * 0.4)); }),
  ...both('breath-recover', 4, breaths(0.95, 1.25, 0.12, 0.95, 0.1)),
  ...both('breath-heat', 4, (s, p, i) => mix([breaths(0.2, 0.24, 0.01, 1, 0.08)(s, p, i)], [breaths(0.2, 0.26, 0.01, 0.9, 0.1)(s, p, i), 0.9, 0.52])),
  ...both('gasp', 3, (s) => breath(near(0.36), true, (t) => line([0, 0], [0.05, 1], [0.36, 0])(t), s)),
  ...both('effort', 5, (s, p, i) => say(0.24, 1.35, 1.0, i % 2 ? [[0, 'uh'], [1, 'er']] : [[0, 'uh'], [0.5, 'a'], [1, 'uh']], 0.3, 0.35)(s, p, i)),
  ...both('effort-big', 4, say(0.42, 1.75, 1.1, [[0, 'uh'], [0.4, 'a'], [1, 'uh']], 0.22, 0.5)),
  ...both('oof', 4, say(0.24, 1.5, 0.8, [[0, 'u'], [0.4, 'u'], [1, 'uh']], 0.4, 0.3)),
  ...both('cramp', 3, (s, p) => mix([breath(0.22, true, hump(0.22), s), 0.7], [voice(near(0.34), p * 1.55, p * 1.15, s, [[0, 'a'], [0.5, 'e'], [1, 'm']], 0.2, 0.3), 0.9, 0.22])),
  ...both('shiver', 3, (s, p) => { const d = near(0.95); return speak({ dur: d, pitch: (t) => p * 1.25 * (1 + 0.04 * Math.sin(t * 82)), amp: (t) => hump(d)(t) * Math.max(0, Math.sin(t * 2 * Math.PI * 8.5)) ** 0.5, vowels: [[0, 'u'], [d, 'er']], air: 0.6, size: s, rough: 0.2 }); }),
  ...both('relief', 3, (s, p) => mix([breath(0.4, true, hump(0.4), s), 0.7], [breath(1.1, false, line([0, 0], [0.1, 1], [0.6, 0.45], [1.1, 0]), s), 0.9, 0.46], [voice(0.7, p * 1.12, p * 0.8, s, [[0, 'a'], [1, 'm']], 0.5, 0.05, 0.1), 0.5, 0.5])),
  ...both('cheer', 4, (s, p, i) => (i % 2 ? voice(near(0.62), p * 1.9, p * 2.9, s, [[0, 'u'], [1, 'u']], 0.12, 0.1) : voice(near(0.55), p * 2.2, p * 1.6, s, [[0, 'i'], [0.25, 'e'], [1, 'ae']], 0.12, 0.25))),
  ...both('sad', 2, (s, p) => voice(near(0.8), p * 1.25, p * 0.78, s, [[0, 'a'], [0.5, 'o'], [1, 'm']], 0.35, 0.05, 0.12)),
  ...both('laugh', 3, (s, p) => mix(...Array.from({ length: 5 }, (_, i) => [voice(0.13, p * (1.75 - i * 0.1), p * (1.5 - i * 0.1), s, [[0, 'a'], [1, 'uh']], 0.35, 0.15, 0.015), 1 - i * 0.13, i * near(0.165, 0.05)] as Part))),
  ...both('hum', 3, (s, p, i) => { const q = [[1.2, 1.5], [1.5, 1.2], [1.3, 1.62]][i % 3]; return mix([voice(0.16, p * q[0], p * q[0], s, [[0, 'm'], [1, 'm']], 0.1, 0)], [voice(0.3, p * q[1], p * q[1] * 0.96, s, [[0, 'm'], [1, 'm']], 0.1, 0), 1, 0.17]); }),
  ...both('snore', 2, (s) => mix([breath(1.1, true, (t) => hump(1.1)(t) * (0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 27)), s * 0.72)], [breath(1.2, false, hump(1.2), s * 0.85), 0.45, 1.3])),
  ['heartbeat', takes(2, () => beat(0.4))], ['heartbeat-strong', takes(2, () => beat(1))],
  ['stomach', takes(4, () => { const d = near(1.1), w = drift(d, 6); return mix([bubbles(d, 34, 90, 260), 1], [speak({ dur: d, pitch: (t) => 52 + w(t) * 46, amp: (t) => hump(d, 0.8)(t) * (0.3 + 0.7 * w(t * 1.7)), vowels: [[0, 'u'], [d * 0.5, 'o'], [d, 'u']], air: 0.2, rough: 0.9, size: 0.62 }), 0.9]); })],
  ['swallow', takes(3, () => mix([puff(1900, 0.02, 3), 0.3], [thump(170, 0.07, 0.4), 0.8, 0.05], [sine(0.09, glide(260, 520, 0.08), perc(0.01, 0.08)), 0.5, 0.09], [breath(0.35, false, hump(0.35), 1), 0.3, 0.2]))],
] as [string, Sound][]);

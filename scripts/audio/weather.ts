/** What falls, blows and floods. */
import { around, between, bp, drift, glide, hp, hump, line, lp, many, mix, near, perc, pink, rnd, room, white, wide, type Buf, type Part } from './dsp';
import { wind } from './environment';
import { drop, loop, patter, puff, rubble, takes, thump, type Folder } from './parts';

const L = 10;
const rain = (n: number, wash: number, low: number): Buf => { const a = drift(L, 0.6); return mix([around(white(L), (d) => bp(d, 3300, 0.45)).map((x, i) => x * (0.8 + 0.3 * a(i / 44100))), wash], [patter(L, n * L, () => puff(between(1900, 6500), between(0.004, 0.012), 2), 0.08), 0.8], [patter(L, n * 0.25 * L, () => drop(between(700, 2000), 0.03), 0.1), 0.35], [around(pink(L), (d) => lp(d, 420)), low]); };
/** The bolt tears the air, then the valley answers. */
const thunder = (close: boolean): Buf => {
  const d = close ? 5.2 : 6.2, w = drift(d, 5), rolls: Part[] = Array.from({ length: 6 }, (_, i) => [lp(pink(2.6, perc(0.05, 2.5, 0.8)), between(110, 330) / (1 + i * 0.12)), between(0.5, 1) * 0.86 ** i, i * between(0.25, 0.62)]);
  const roll = mix(...rolls).map((x, i) => x * (0.6 + 0.7 * w(i / 44100)));
  return room(close ? mix([many(0.5, 34, () => { const t = rnd() ** 1.6 * 0.45; return [t, puff(between(1200, 5200), between(0.006, 0.03), 1), (1 - t) * between(0.3, 1)]; }), 0.9], [lp(white(1.1, perc(0.002, 1)), glide(5200, 300, 0.7)), 0.9], [thump(38, 0.9, 1), 1.2, 0.02], [roll, 1.5, 0.1]) : mix([lp(roll, 300), 1.6]), 2.4, 0.35);
};
export const weather: Folder = {
  'rain-light': loop(() => wide(() => rain(40, 0.1, 0.05))),
  'rain-heavy': loop(() => wide(() => rain(150, 0.42, 0.3))),
  'rain-roof': loop(() => mix([patter(L, 90 * L, () => mix([puff(between(500, 1500), 0.02, 2.4), 1], [thump(between(150, 260), 0.03, 0.4), 0.5]), 0.06), 1], [around(pink(L), (d) => bp(d, 700, 0.6)), 0.4])),
  thunder: takes(4, () => thunder(true)), 'thunder-far': takes(4, () => thunder(false)),
  lightning: takes(3, () => mix([many(0.28, 26, () => { const t = rnd() ** 1.5 * 0.25; return [t, puff(between(2600, 8200), between(0.003, 0.012), 1.4), 1 - t * 2.5]; }), 1], [hp(white(0.16, perc(0.001, 0.15)), 2600), 0.6])),
  'wind-strong': loop(() => wide(() => mix([wind(L, 300, 1400, 1.1, 0.75, 0.6), 1], [wind(L, 700, 1900, 5, 0.9, 0.7), 0.25], [around(pink(L), (d) => lp(d, 200)), 0.6]))),
  gust: takes(4, () => { const d = near(1.9); return mix([bp(pink(d, hump(d, 1.4)), line([0, 300], [d * 0.4, 1900], [d, 380]), 1), 1], [lp(pink(d, hump(d, 1.6)), 240), 0.8]); }),
  blizzard: loop(() => wide(() => { const a = drift(L, 0.8); return mix([wind(L, 480, 1900, 2.2, 0.7, 0.7), 1], [wind(L, 1300, 3100, 8, 0.9, 0.7), 0.3], [around(white(L), (d) => bp(d, 6200, 0.6)).map((x, i) => x * (0.1 + a(i / 44100) ** 2)), 0.3], [around(pink(L), (d) => lp(d, 230)), 0.6]); })),
  sandstorm: loop(() => wide(() => { const a = drift(L, 1); return mix([wind(L, 340, 1300, 1, 0.65, 0.7), 0.9], [around(white(L), (d) => bp(d, 5200, 0.5)).map((x, i) => x * (0.25 + 0.8 * a(i / 44100))), 0.45], [patter(L, 1100, () => puff(between(3200, 7400), 0.004, 2), 0.05), 0.4], [around(pink(L), (d) => lp(d, 260)), 0.7]); })),
  heat: loop(() => wide(() => { const a = drift(L, 0.4); return mix([around(white(L), (d) => bp(d, 5100, 12)).map((x, i) => x * (0.4 + 0.6 * a(i / 44100)) * (0.55 + 0.45 * Math.sin((2 * Math.PI * 880 * (i / 44100)) / L))), 1], [wind(L, 220, 480, 1, 0.8), 0.3]); })),
  flood: loop(() => wide(() => { const a = drift(L, 1.4); return mix([around(pink(L), (d) => bp(d, (t) => 340 + 420 * a(t), 0.6)), 1], [around(pink(L), (d) => lp(d, 150)), 1.1], [patter(L, 190, () => drop(between(200, 700), 0.08), 0.1), 0.5]); })),
  landslide: takes(2, () => room(mix([lp(pink(3.8, line([0, 0], [0.7, 1], [2.2, 0.8], [3.8, 0])), 190), 2], [rubble(3.6, 90, 1.7, hump(3.6, 0.7)), 1], [bp(pink(3.8, hump(3.8)), 700, 0.6), 0.5]), 1.6, 0.35)),
};

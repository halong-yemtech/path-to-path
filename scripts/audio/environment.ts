/** The soundscapes of the island: loops that lie underneath, and single voices that are scattered over them. */
import { around, babble, between, bp, drift, fm, glide, hp, hump, line, lp, many, manyAround, mix, near, perc, pick, pink, rnd, room, sat, sine, speak, strike, white, wide, type Buf, type Part } from './dsp';
import { bubbles, clank, coin, crack, creak, drop, grit, horn, inRoom, knock, loop, patter, puff, rubble, splash, takes, thump, voice, whistle, whoosh, type Folder } from './parts';

const L = 12;
/** Moving air. `lo` and `hi` are its colours, `gusts` how much it swells. */
export function wind(dur: number, lo: number, hi: number, q: number, gusts: number, rate = 0.35): Buf {
  const a = drift(dur, rate), b = drift(dur, rate * 2.7), f = (t: number) => lo * (hi / lo) ** (a(t) * 0.75 + b(t) * 0.25);
  return around(pink(dur), (d) => mix([bp(d, f, q), 1], [lp(d, (t) => f(t) * 0.6), 0.35])).map((x, i) => x * (1 - gusts + gusts * 1.5 * a(i / 44100) ** 1.5));
}
/** Leaves that whisper whenever the wind rises. */
const leaves = (dur: number, f: number): Buf => { const a = drift(dur, 0.5), b = drift(dur, 5); return around(white(dur), (d) => bp(d, f, 0.7)).map((x, i) => x * (0.15 + a(i / 44100) ** 2) * (0.55 + 0.6 * b(i / 44100))); };
const water = (dur: number, f: number, n: number): Buf => { const a = drift(dur, 1.1); return mix([around(pink(dur), (d) => bp(d, (t) => f * (0.8 + a(t) * 0.5), 0.6)), 1], [patter(dur, n * dur, () => drop(between(380, 1500), between(0.02, 0.06))), 0.5]); };
/** Crickets and cicadas: very fast trains of pulses. */
const cricket = (f: number, rate: number, chirps: number, gap: number): Buf => { const d = chirps / rate, p = d + gap; return mix([sine(p, near(f, 0.01), (t) => (t < d ? Math.max(0, Math.sin(Math.PI * 2 * rate * t)) ** 1.6 * hump(d, 0.4)(t) : 0)), 1], [sine(p, near(f * 1.99, 0.01), (t) => (t < d ? Math.max(0, Math.sin(Math.PI * 2 * rate * t)) ** 2 * 0.16 : 0)), 1]); };
const crickets = (dur: number, kinds: [f: number, rate: number, chirps: number, gap: number, g: number][]): Buf => mix(...kinds.map(([f, r, c, gap, g]) => { const one_ = cricket(f, r, c, gap), n = Math.max(1, Math.round((dur * 44100) / one_.length)); return [manyAround(dur, n, (i) => [(i / n) * dur + between(0, gap * 0.15), one_, between(0.8, 1)]), g] as Part; }));
const cicada = (dur: number, f: number): Buf => { const a = drift(dur, 0.3); return around(white(dur), (d) => bp(d, f, 9)).map((x, i) => { const t = i / 44100; return x * (0.3 + a(t)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * Math.round(92 * dur) / dur * t)); }); };

// --- Birds and other animals -----------------------------------------------------------------------------
type Syl = [from: number, to: number, dur: number, gap: number, trill?: number];
const song = (s: Syl[], soft = 1): Buf => { let t = 0; return mix(...s.map(([a, b, d, gap, tr]) => { const p: Part = [whistle(d, (x) => a * (b / a) ** (x / d) * (tr ? 1 + 0.09 * Math.sin(2 * Math.PI * tr * x) : 1), hump(d, 0.7), 0.06 * soft), between(0.7, 1), t]; t += d + gap; return p; })); };
const SONGS: (() => Syl[])[] = [
  () => { const f = between(3100, 3900); return Array.from({ length: pick([3, 4, 5]) }, (_, i) => [f * (i % 2 ? 0.82 : 1.12), f * (i % 2 ? 0.86 : 0.98), 0.11, 0.07] as Syl); },
  () => { const f = between(2300, 2900); return [[f, f * 1.5, 0.14, 0.05], [f * 1.6, f * 1.1, 0.18, 0.09], [f * 1.2, f * 1.9, 0.1, 0.03], [f * 1.9, f * 1.35, 0.26, 0, 24]]; },
  () => { const f = between(4200, 5400); return Array.from({ length: 9 }, () => [f * 1.1, f * 0.8, 0.035, 0.045] as Syl); },
  () => { const f = between(1900, 2300); return [[f, f * 1.04, 0.3, 0.12], [f * 1.33, f * 1.26, 0.22, 0.06], [f * 1.33, f * 1.5, 0.12, 0.04], [f, f * 0.94, 0.42, 0, 9]]; },
  () => { const f = between(3400, 4100); return [[f, f, 0.4, 0.05, 32], [f * 1.25, f * 0.7, 0.13, 0.05], [f * 1.25, f * 0.7, 0.13, 0.05], [f * 1.25, f * 0.7, 0.13, 0]]; },
  () => { const f = between(2600, 3200); return [[f * 1.3, f, 0.07, 0.03], [f * 1.3, f, 0.07, 0.16], [f * 1.5, f * 1.15, 0.08, 0.04], [f, f * 1.45, 0.16, 0]]; },
];
const owl = (): Buf => { const f = near(395, 0.06), h = (d: number, g: number, t: number): Part => [whistle(d, (x) => f * (1.03 - 0.05 * x / d), hump(d, 0.7), 0.35), g, t]; return room(mix(h(0.24, 0.7, 0), h(0.14, 0.45, 0.62), h(0.16, 0.6, 0.82), h(0.62, 1, 1.06)), 1.2, 0.45); };
const frog = (): Buf => { const f = near(290, 0.3), n = pick([1, 2, 2, 3]); return mix(...Array.from({ length: n }, (_, i) => [bp(sat(fm(0.17, glide(f, f * 1.5, 0.17), 0.5, 2.6, (t) => hump(0.17, 0.7)(t) * Math.max(0, Math.sin(2 * Math.PI * 52 * t)) ** 0.5), 2.4), f * 3.2, 1.6), 1 - i * 0.12, i * 0.27] as Part)); };
const eagle = (): Buf => room(mix(...[0, 0.42, 0.72, 0.96].map((t, i) => [whistle(0.42 - i * 0.05, line([0, 2500], [0.07, 3500], [0.4, 2100 - i * 90]), line([0, 0], [0.04, 1], [0.4 - i * 0.05, 0]), 0.45), 1 - i * 0.18, t] as Part)), 1.9, 0.5);
const gull = (): Buf => mix(...Array.from({ length: pick([2, 3, 4]) }, (_, i) => [bp(sat(fm(0.36, line([0, 880], [0.08, 1420], [0.36, 960]), 1, 1.7, hump(0.36, 0.6)), 1.6), 2300, 0.9), 1 - i * 0.14, i * near(0.4, 0.1)] as Part));
const parrot = (): Buf => mix(...Array.from({ length: pick([1, 2, 2]) }, (_, i) => [bp(sat(fm(0.34, line([0, 900], [0.07, 1750], [0.34, 800]), 0.27, 3.6, hump(0.34, 0.5)), 2.6), 2500, 0.8), 0.9, i * 0.45] as Part));
const monkey = (): Buf => { let t = 0; return room(mix(...Array.from({ length: 7 }, (_, i) => { const d = 0.17 - i * 0.008, p: Part = [voice(d, 430 + i * 42, 620 + i * 55, 1.3, [[0, 'u'], [1, 'u']], 0.25, 0.1, 0.02), 0.5 + i * 0.07, t]; t += d + 0.1 - i * 0.009; return p; })), 0.9, 0.35); };
const dog = (): Buf => { const p = near(330, 0.25), n = pick([1, 2, 2, 3]); return room(mix(...Array.from({ length: n }, (_, i) => [speak({ dur: 0.17, pitch: line([0, p * 0.8], [0.04, p * 1.3], [0.17, p * 0.7]), amp: perc(0.008, 0.2, 0.7), vowels: [[0, 'u'], [0.04, 'ae'], [0.17, 'u']], air: 0.35, rough: 0.8, size: 0.9 }), between(0.75, 1), i * near(0.33, 0.15)] as Part)), 0.7, 0.25); };
const cow = (): Buf => { const d = near(1.7); return speak({ dur: d, pitch: line([0, 118], [0.3, 150], [d, 104]), amp: line([0, 0], [0.18, 1], [d * 0.75, 0.8], [d, 0]), vowels: [[0, 'm'], [0.28, 'u'], [d * 0.6, 'o'], [d, 'u']], air: 0.12, rough: 0.35, size: 0.68 }); };
const sheep = (): Buf => { const d = near(0.85); return speak({ dur: d, pitch: (t) => near(265, 0.004) * (1 + 0.05 * Math.sin(2 * Math.PI * 11 * t)), amp: (t) => hump(d, 0.6)(t) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 11 * t)), vowels: [[0, 'm'], [0.07, 'ae'], [d, 'e']], air: 0.18, rough: 0.4, size: 0.95 }); };
const rooster = (): Buf => { const w = (d: number, a: number, b: number, t: number): Part => [voice(d, a, b, 1.15, [[0, 'er'], [0.4, 'u'], [1, 'u']], 0.12, 0.45, 0.02), 1, t]; return room(mix(w(0.16, 540, 700, 0), w(0.13, 720, 760, 0.22), w(0.2, 800, 940, 0.4), w(0.85, 960, 620, 0.66)), 0.9, 0.25); };
const growl = (): Buf => { const d = near(1.3), w = drift(d, 5); return speak({ dur: d, pitch: (t) => 58 + w(t) * 20, amp: (t) => hump(d, 0.7)(t) * (0.6 + 0.4 * w(t * 1.3)), vowels: [[0, 'u'], [d * 0.5, 'o'], [d, 'u']], air: 0.35, rough: 1, size: 0.72 }); };

// --- People and their machines ------------------------------------------------------------------------------
const crowd = (dur: number, n: number, far: number): Buf => around(manyAround(dur, n, () => { const s = pick([1, 1.04, 1.15, 1.2, 1.3]); return [rnd() * dur, babble(between(1.6, 4), s, s > 1.1 ? between(180, 245) : between(95, 140), between(4, 6)), between(0.35, 1)]; }), (d) => lp(room(d, 0.6, 0.35), far));
/** A vehicle that drives by: louder and brighter, then lower and duller. */
const pass = (dur: number, f: number, heavy: number): Buf => { const m = dur * 0.46, e = (t: number) => 1 / (1 + ((t - m) / (dur * 0.1)) ** 2), dop = (t: number) => 1.055 - 0.11 / (1 + Math.exp(-(t - m) * 5)); return mix([lp(pink(dur, e), (t) => 500 + 3600 * e(t)), 1], [bp(white(dur, e), (t) => 900 * dop(t) + 700 * e(t), 0.8), 0.5], [lp(sat(mix([sine(dur, (t) => f * dop(t), e)], [sine(dur, (t) => f * 2 * dop(t), e), 0.6], [sine(dur, (t) => f * 3.02 * dop(t), e), 0.35]), 2), 700), 0.28 + heavy * 0.5]); };
const shopBell = (): Buf => mix([strike(1.2, near(2350, 0.04), [[1, 1, 0.9], [2.7, 0.5, 0.4], [5.2, 0.2, 0.2]])], [strike(1.2, near(2760, 0.04), [[1, 1, 0.8], [2.7, 0.5, 0.35]]), 0.6, 0.11], [strike(1, 2350, [[1, 1, 0.7], [2.7, 0.4, 0.3]]), 0.4, 0.24]);

export const environment: Folder = {
  // Beds
  forest: loop(() => wide(() => mix([wind(L, 240, 900, 0.7, 0.7), 0.7], [leaves(L, 4200), 0.55], [leaves(L, 6800), 0.22]))),
  jungle: loop(() => wide(() => mix([leaves(L, 3600), 0.4], [wind(L, 180, 500, 0.8, 0.5), 0.45], [cicada(L, 4700), 0.42], [crickets(L, [[5200, 34, 7, 0.4, 0.05], [3900, 21, 5, 0.7, 0.05]]), 1], [patter(L, 26, () => drop(between(900, 1900))), 0.1]))),
  highway: loop(() => wide(() => { const a = drift(L, 0.5); return mix([around(pink(L), (d) => lp(d, (t) => 420 + 700 * a(t))), 1], [around(pink(L), (d) => bp(d, 1250, 0.6)).map((x, i) => x * (0.2 + a(i / 44100) ** 2)), 0.5], [wind(L, 260, 700, 0.7, 0.6), 0.35], [manyAround(L, 3, (i) => [i * 4 + rnd() * 2, lp(pass(5, between(70, 110), 0.4), 1500), between(0.3, 0.6)]), 0.6]); })),
  village: loop(() => wide(() => mix([crowd(L, 10, 1500), 0.9], [wind(L, 220, 600, 0.6, 0.5), 0.25], [manyAround(L, 7, () => [rnd() * L, inRoom(knock(between(300, 900), 0.05), 0.7, 0.5), between(0.2, 0.6)]), 0.3], [manyAround(L, 3, () => [rnd() * L, lp(inRoom(coin(), 0.5, 0.5), 3400), 0.5]), 0.22]))),
  mountain: loop(() => wide(() => mix([wind(L, 260, 1300, 1.6, 0.85), 1], [wind(L, 700, 2400, 4.5, 0.9, 0.5), 0.35], [around(pink(L), (d) => lp(d, 170)), 0.5]))),
  canyon: loop(() => wide(() => mix([wind(L, 180, 760, 2.6, 0.85), 1], [around(wind(L, 380, 900, 5, 0.9, 0.4), (d) => room(d, 2.2, 0.8)), 0.5], [around(pink(L), (d) => lp(d, 140)), 0.5]))),
  river: loop(() => wide(() => mix([water(L, 760, 46), 1], [around(pink(L), (d) => lp(d, 320)), 0.5], [water(L, 2300, 20), 0.35]))),
  waterfall: loop(() => wide(() => { const a = drift(L, 2); return mix([around(white(L), (d) => bp(d, 1100, 0.35)).map((x, i) => x * (0.75 + 0.35 * a(i / 44100))), 1], [around(pink(L), (d) => lp(d, 240)), 1.5], [around(white(L), (d) => hp(d, 4200)), 0.12]); })),
  desert: loop(() => wide(() => { const a = drift(L, 0.6); return mix([wind(L, 320, 1100, 1.1, 0.9), 0.8], [around(white(L), (d) => bp(d, 5600, 0.8)).map((x, i) => x * a(i / 44100) ** 2.6), 0.4], [wind(L, 900, 1700, 6, 0.95), 0.18]); })),
  snow: loop(() => wide(() => mix([wind(L, 420, 1500, 2.4, 0.8), 0.8], [wind(L, 1100, 2700, 7, 0.95, 0.5), 0.25], [around(pink(L), (d) => lp(d, 260)), 0.4]))),
  cave: loop(() => wide(() => { const a = drift(L, 0.3); return mix([around(pink(L), (d) => bp(d, (t) => 95 + 60 * a(t), 2.4)), 1.6], [around(pink(L), (d) => bp(d, (t) => 260 + 120 * a(t), 7)), 0.8], [around(manyAround(L, 9, () => [rnd() * L, drop(between(900, 2100), 0.05), between(0.2, 0.9)]), (d) => room(d, 3, 0.9)), 0.45]); })),
  city: loop(() => wide(() => mix([sine(L, 100, 0.3), 0.3], [sine(L, 200, 0.22), 0.25], [sine(L, 50, 0.4), 0.35], [around(pink(L), (d) => lp(d, 380)), 0.9], [around(wheel(L, 1.5, () => inRoom(thump(64, 0.3, 0.9), 0.6, 0.5)), (d) => lp(d, 700)), 0.5], [around(pink(L), (d) => bp(d, 1500, 0.8)), 0.16], [manyAround(L, 5, () => [rnd() * L, lp(inRoom(clank(between(260, 700), 0.5), 1.2, 0.6), 1900), between(0.2, 0.6)]), 0.3]))),
  coast: loop(() => wide(() => { const n = 2, len = L / n, swell = manyAround(L, n, (i) => [i * len + between(-0.4, 0.4), mix([bp(pink(5.6, line([0, 0], [1.9, 0.6], [2.5, 1], [5.6, 0])), line([0, 380], [2.3, 1300], [5.6, 2900]), 0.6), 1], [lp(pink(4.5, line([0, 0], [2.2, 1], [4.5, 0])), 230), 0.9], [hp(white(4.6, line([0, 0], [2.4, 0], [2.9, 0.4], [4.6, 0])), 3600), 0.16]), between(0.75, 1)]); return mix([swell, 1], [wind(L, 260, 800, 0.8, 0.6), 0.3], [around(pink(L), (d) => lp(d, 420)), 0.25]); })),
  swamp: loop(() => wide(() => mix([crickets(L, [[4300, 44, 16, 0.32, 0.06], [3350, 18, 4, 0.55, 0.05]]), 1], [manyAround(L, 11, () => [rnd() * L, frog(), between(0.1, 0.45)]), 0.55], [manyAround(L, 7, () => [rnd() * L, bubbles(0.7, 7, 160, 480), 0.5]), 0.5], [wind(L, 160, 480, 0.7, 0.6), 0.3]))),
  meadow: loop(() => wide(() => mix([wind(L, 260, 1000, 0.7, 0.75), 0.7], [leaves(L, 5200), 0.35], [cricket1(), 0.05]))),
  farmland: loop(() => wide(() => mix([wind(L, 240, 850, 0.7, 0.7), 0.6], [leaves(L, 4600), 0.4], [patter(L, 5, () => whistle(0.5, (t) => between(238, 239) * (1 + 0.004 * Math.sin(t * 260)), hump(0.5)), 0.4), 0.05]))),
  night: loop(() => wide(() => mix([crickets(L, [[4100, 28, 4, 0.52, 0.5], [4650, 31, 3, 0.66, 0.35], [3600, 52, 40, 0.6, 0.12]]), 0.5], [wind(L, 150, 520, 0.8, 0.8), 0.6]))),
  menu: loop(() => wide(() => mix([wind(L, 220, 760, 0.7, 0.7), 0.75], [leaves(L, 4300), 0.4], [manyAround(L, 4, () => [rnd() * L, lp(room(song(pick(SONGS)()), 1.2, 0.6), 4200), between(0.1, 0.3)]), 0.16]))),
  // Single voices
  bird: takes(12, (i) => inRoom(song(SONGS[i % SONGS.length]()), 0.8, 0.3)),
  woodpecker: takes(2, () => room(mix(...Array.from({ length: 13 }, (_, i) => [knock(near(920, 0.03), 0.03), 0.6 + 0.4 * Math.sin((i / 13) * Math.PI), i * 0.052] as Part)), 1, 0.4)),
  'branch-crack': takes(3, () => inRoom(mix([crack(near(1500), 0.06)], [crack(near(2100), 0.04), 0.5, near(0.07, 0.4)]), 0.6, 0.3)),
  rustle: takes(4, () => mix([grit(0.9, 150, 2200, 7600, 0.008, (t) => hump(0.9)(t) * (0.4 + 0.6 * Math.sin(t * 17) ** 2), 1.6), 1], [whoosh(0.8, 2600, 4600, 0.7), 0.4])),
  critter: takes(3, () => mix(...Array.from({ length: pick([5, 7, 9]) }, (_, i) => [grit(0.07, 9, 2400, 6400, 0.006), between(0.5, 1), i * near(0.085, 0.2)] as Part))),
  insect: takes(3, () => { const d = near(1.6), w = drift(d, 3); return bp(fm(d, (t) => 172 + 40 * w(t), 1, 3, (t) => hump(d, 1.4)(t)), (t) => 1500 + 900 * w(t), 1.4); }),
  owl: takes(3, owl), frog: takes(5, frog), eagle: takes(3, eagle), gull: takes(4, gull), parrot: takes(3, parrot), monkey: takes(2, monkey), dog: takes(4, dog), cow: takes(3, cow), sheep: takes(3, sheep), rooster: takes(2, rooster), growl: takes(3, growl),
  bats: takes(3, () => room(mix([many(0.9, 22, () => [rnd() * 0.8, whistle(0.03, glide(7800, 5200, 0.03), hump(0.03)), between(0.1, 0.5)]), 0.5], [many(0.9, 15, (i) => [i * 0.055 + rnd() * 0.01, bp(white(0.05, hump(0.05)), 900, 1), between(0.4, 1)]), 0.6]), 1.8, 0.5)),
  drip: takes(5, () => room(mix([drop(between(900, 1900), 0.06), 1], [drop(between(500, 900), 0.05), 0.4, 0.05]), 2.4, 0.6)),
  pebble: takes(4, () => { let t = 0; return room(mix(...Array.from({ length: 5 }, (_, i) => { const p: Part = [knock(between(1300, 2600), 0.022), 0.85 ** i, t]; t += between(0.22, 0.3) * 0.72 ** i; return p; })), 1.7, 0.45); }),
  rockfall: takes(3, () => room(rubble(2.2, 34, 1.3), 1.8, 0.5)),
  gust: takes(4, () => { const d = near(2.6); return mix([bp(pink(d, hump(d, 1.7)), line([0, 260], [d * 0.45, 1300], [d, 320]), 1.3), 1], [bp(white(d, hump(d, 3)), 2300, 0.9), 0.2]); }),
  'sand-gust': takes(3, () => { const d = near(2.4); return mix([bp(pink(d, hump(d, 1.7)), line([0, 420], [d * 0.45, 1500], [d, 420]), 1.2), 0.8], [bp(white(d, hump(d, 2.4)), 5600, 0.8), 0.6]); }),
  'fish-splash': takes(3, () => mix([splash(0.6, 0.8), 1], [splash(0.35, 0.6), 0.5, 0.3])),
  'snow-fall': takes(3, () => mix([bp(white(0.9, line([0, 0], [0.12, 0.7], [0.3, 1], [0.9, 0])), 1700, 0.6), 0.6], [thump(66, 0.2, 0.9), 0.8, 0.28], [grit(0.7, 70, 1400, 4200, 0.008, hump(0.7)), 0.5, 0.2], [creak(0.2, 40, 70), 0.2])),
  'ice-crack': takes(3, () => room(mix([crack(2600, 0.05), 0.9], [sine(0.5, glide(2900, 500, 0.35), perc(0.002, 0.42)), 0.45, 0.01], [sine(0.4, glide(1900, 380, 0.3), perc(0.002, 0.34)), 0.3, 0.06], [crack(1800, 0.04), 0.5, near(0.16)]), 1.6, 0.4)),
  'car-pass': takes(4, () => pass(near(3), between(82, 120), 0.1)), 'truck-pass': takes(2, () => pass(4.2, 52, 1)),
  'car-horn': takes(3, () => lp(horn(near(0.45), pick([392, 415, 440]), line([0, 0], [0.02, 1], [0.38, 1], [0.44, 0]), 3), 2600)),
  door: takes(3, () => inRoom(mix([creak(0.32, 70, 40), 0.3], [thump(96, 0.16, 1), 1, 0.36], [clank(900, 0.05), 0.25, 0.37]), 0.4, 0.3)),
  'shop-bell': takes(2, shopBell),
  market: takes(4, () => { const s = pick([1, 1.17]), p = s > 1.1 ? 270 : 170; return inRoom(mix([voice(0.24, p, p * 1.25, s, [[0, 'a'], [1, 'o']], 0.12, 0.3)], [voice(0.2, p * 1.15, p * 1.1, s, [[0, 'e'], [1, 'i']], 0.12, 0.3), 0.9, 0.27], [voice(0.5, p * 1.4, p * 0.95, s, [[0, 'a'], [0.7, 'e'], [1, 'i']], 0.12, 0.3), 1, 0.52]), 0.6, 0.35); }),
  cooking: takes(3, () => mix([bp(white(1.4, (t) => hump(1.4, 0.5)(t)), 5200, 0.6), 0.35], [many(1.4, 60, () => [rnd() * 1.3, puff(between(2600, 6000), 0.01, 3), between(0.2, 1)]), 0.6], [clank(1250, 0.2, 0.1), 0.25, near(0.4)], [clank(1650, 0.16, 0.1), 0.2, near(0.62)])),
  hammer: takes(3, () => room(mix(...Array.from({ length: 4 }, (_, i) => [clank(near(840, 0.02), 0.3, 0.3), between(0.7, 1), i * near(0.42, 0.03)] as Part)), 1.2, 0.4)),
  steam: takes(3, () => { const d = near(1.4); return mix([hp(white(d, line([0, 0], [0.04, 1], [d * 0.5, 0.6], [d, 0])), 2400), 0.8], [bp(white(d, line([0, 0], [0.04, 1], [d, 0])), 1200, 0.8), 0.4]); }),
  factory: takes(3, () => room(mix([thump(52, 0.4, 1), 1.1], [clank(280, 0.7, 0.2), 0.5, 0.02], [whoosh(0.5, 900, 300, 1), 0.5, 0.3], [clank(420, 0.4, 0.1), 0.25, 0.62]), 1.4, 0.4)),
  grinder: takes(2, () => { const d = 1.5; return bp(mix([fm(d, (t) => 420 - 60 * Math.sin((t / d) * Math.PI), 2.51, 4, hump(d, 0.5)), 0.5], [white(d, hump(d, 0.6)), 0.6]), 4200, 0.6); }),
  'ship-horn': takes(2, () => room(horn(2.4, near(98, 0.05), line([0, 0], [0.25, 1], [2, 1], [2.4, 0]), 4), 2.4, 0.4)),
  flags: loop(() => patter(8, 46, () => { const d = between(0.06, 0.16); return mix([lp(white(d, perc(0.004, d)), 900), 1], [puff(2400, 0.02, 1), 0.3]); }, 0.15)),
  campfire: loop(() => mix([around(pink(8), (d) => lp(d, 420)), 0.5], [patter(8, 90, () => mix([crack(between(1500, 4200), 0.014), 1]), 0.05), 0.7], [around(white(8), (d) => bp(d, 5200, 0.6)), 0.05])),
  'summit-wind': loop(() => wide(() => mix([wind(L, 320, 1200, 1.2, 0.8), 0.9], [wind(L, 620, 1500, 6, 0.9, 0.5), 0.3], [around(pink(L), (d) => lp(d, 180)), 0.4]))),
};
/** One lonely cricket in a field. */
function cricket1(): Buf { return crickets(L, [[4500, 30, 4, 0.9, 1]]); }
function wheel(dur: number, hz: number, make: () => Buf): Buf { const n = Math.round(dur * hz); return manyAround(dur, n, (i) => [(i / n) * dur, make(), i % 2 ? 0.6 : 1]); }

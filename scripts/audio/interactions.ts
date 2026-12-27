/** Obstacles, water, rock faces, houses and helping hands. */
import { around, babble, between, bp, breath, drift, fm, glide, hump, line, lp, many, manyAround, mix, near, perc, pick, pink, pulse, rnd, room, saw, sine, strike, white, type Buf, type Part } from './dsp';
import { bubbles, clank, coin, crack, creak, drop, grit, hiss, inRoom, knock, loop, mallet, one, patter, puff, rubble, sparkle, splash, takes, tap, thump, tune, voice, whoosh, type Folder } from './parts';

const cloth = (d: number, f = 1200): Buf => bp(pink(d, hump(d, 1.1)), glide(f, f * 1.5, d), 0.7);
const servo = (d: number, f: number): Buf => mix([lp(saw(d, line([0, f * 0.4], [0.2, f], [d - 0.2, f], [d, f * 0.5]), line([0, 0], [0.08, 1], [d - 0.12, 1], [d, 0]), 0.006), 900), 0.4], [bp(white(d, line([0, 0], [0.1, 1], [d, 0])), 2100, 0.9), 0.12], [many(d, Math.round(d * 13), (i) => [i / 13, tap(1300, 0.012), 0.5]), 0.5]);
const chatter = (dur: number, n: number, far: number): Buf => around(manyAround(dur, n, () => { const s = pick([1, 1.05, 1.17, 1.22]); return [rnd() * dur, babble(between(1.4, 3.4), s, s > 1.1 ? between(180, 240) : between(95, 140), between(4, 6)), between(0.4, 1)]; }), (d) => lp(room(d, 0.5, 0.35), far));
const R = 10;
const bed = (f: number, g: number): Part => [around(pink(R), (d) => lp(d, f)), g];

export const interactions: Folder = {
  // Obstacles
  'tree-fall': takes(2, () => inRoom(mix([crack(1300, 0.09), 1], [creak(1.1, 20, 70), 0.8, 0.05], [crack(1700, 0.07), 0.7, 0.55], [whoosh(1, 700, 3200, 0.7), 0.7, 0.7], [thump(42, 0.6, 1), 1.5, 1.6], [grit(1, 190, 1500, 6200, 0.011, (t) => Math.exp(-3 * t)), 0.9, 1.55], [thump(56, 0.3, 1), 0.6, 1.85]), 0.9, 0.3)),
  'boulder-roll': loop(() => mix([wheel_(4, 3.5, () => thump(near(50), 0.26, 1)), 1], [around(pink(4), (d) => lp(d, 180)), 1.3], [patter(4, 40, () => knock(between(300, 1200), 0.03), 0.1), 0.6])),
  rockslide: takes(3, () => inRoom(mix([rubble(2.4, 70, 1.4, hump(2.4, 0.6)), 1], [lp(pink(2.4, hump(2.4)), 240), 1.1]), 1.2, 0.35)),
  'branch-snap': takes(4, () => mix([crack(near(1900), 0.05), 1], [crack(near(2500), 0.03), 0.45, near(0.05)], [grit(0.3, 24, 2400, 6400, 0.008, (t) => Math.exp(-9 * t)), 0.5, 0.03])),
  'bridge-creak': takes(4, () => mix([creak(near(0.9), 26, 58), 1], [creak(near(0.6), 44, 30), 0.6, 0.35], [thump(90, 0.09), 0.25, 0.2])),
  'bridge-collapse': one(() => room(mix([creak(0.8, 30, 90), 0.8], [crack(1500, 0.08), 1, 0.6], [crack(1100, 0.08), 0.9, 0.85], [many(1.6, 22, () => [rnd() * 1.5, knock(between(180, 700), 0.09), between(0.3, 1)]), 1, 0.8], [thump(44, 0.6, 1), 1.3, 1.1], [splash(1.3, 1.6), 0.7, 1.9]), 1.4, 0.35)),
  'mud-suck': takes(4, () => mix([bp(white(0.4, line([0, 0], [0.05, 0.4], [0.3, 1], [0.4, 0])), glide(260, 1300, 0.38), 3.4), 1.3], [drop(320, 0.07), 0.9, 0.33], [bubbles(0.4, 8, 140, 420), 0.7])),
  quicksand: loop(() => mix([around(pink(6), (d) => bp(d, 420, 0.9)), 0.6], [patter(6, 20, () => bubbles(0.4, 5, 110, 360), 0.3), 1], [patter(6, 240, () => puff(between(1700, 4200), 0.006, 2), 0.05), 0.4])),
  current: loop(() => { const a = drift(6, 1.6); return mix([around(pink(6), (d) => bp(d, (t) => 480 + 620 * a(t), 0.6)), 1], [around(pink(6), (d) => lp(d, 190)), 0.9], [patter(6, 130, () => drop(between(260, 1000), 0.05), 0.1), 0.5]); }),
  'ice-break': takes(3, () => inRoom(mix([crack(2900, 0.06), 1], [strike(0.6, 1700, [[1, 0.5, 0.2], [1.7, 0.6, 0.25], [2.9, 0.5, 0.18], [4.3, 0.3, 0.12]]), 0.6], [sine(0.4, glide(2600, 420, 0.3), perc(0.002, 0.35)), 0.35], [many(0.8, 26, () => { const t = 0.04 + rnd() ** 1.5 * 0.7; return [t, strike(0.12, between(2400, 6200), [[1, 1, 0.09], [1.6, 0.5, 0.05]]), (0.8 - t) * between(0.3, 1)]; }), 0.8], [thump(68, 0.2, 1), 0.6]), 0.8, 0.3)),
  'gate-locked': takes(2, () => mix([clank(520, 0.2, 0.5), 0.8], [clank(560, 0.16, 0.4), 0.7, 0.13], [clank(500, 0.18, 0.4), 0.6, 0.27], [knock(230, 0.06), 0.5, 0.13])),
  'gate-open': takes(2, () => inRoom(mix([clank(820, 0.1, 0.6), 0.6], [thump(100, 0.1, 1), 0.7, 0.05], [bp(creak(1.3, 60, 105), 1500, 0.5), 1.4, 0.2], [fm(1.2, (t) => 690 + 90 * Math.sin(t * 5), 1.41, 1.6, hump(1.2)), 0.1, 0.25], [clank(300, 0.6, 0.5), 0.7, 1.5], [thump(64, 0.3, 1), 0.9, 1.5]), 0.9, 0.3)),
  'tunnel-collapse': one(() => room(mix([crack(900, 0.1), 0.7], [lp(pink(2.6, line([0, 0], [0.4, 1], [2.6, 0])), 170), 2], [rubble(2.6, 74, 1.8, hump(2.6, 0.5)), 1.1, 0.1], [bp(white(2, hump(2)), 1500, 0.4), 0.3, 0.9]), 2.4, 0.45)),
  'push-heavy': loop(() => mix([wheel_(4, 1.5, () => bp(pink(0.6, line([0, 0], [0.12, 1], [0.6, 0])), 320, 0.8)), 1.3], [wheel_(4, 1.5, () => grit(0.5, 34, 500, 1900, 0.014, hump(0.5))), 0.9], [around(pink(4), (d) => lp(d, 130)), 0.5])),
  'wood-break': takes(3, () => mix([crack(1200, 0.08), 1], [thump(88, 0.18, 1), 0.9], [many(0.6, 12, () => { const t = 0.03 + rnd() * 0.5; return [t, knock(between(420, 1500), 0.04), 0.8 - t]; }), 0.8], [creak(0.2, 80, 120), 0.3, 0.02])),
  'machine-start': one(() => inRoom(mix([clank(360, 0.2, 0.7), 0.7], [thump(70, 0.2, 1), 0.7], [lp(saw(1.6, glide(28, 92, 1.3), line([0, 0], [0.3, 1], [1.4, 0.8], [1.6, 0]), 0.01), 620), 0.6, 0.15], [hiss(0.5, 3000, perc(0.02, 0.45)), 0.4, 0.5], [clank(520, 0.1, 0.3), 0.3, 1]), 0.9, 0.3)),
  'puzzle-click': takes(4, () => mix([tap(near(900), 0.03, 1), 0.8], [clank(near(1500), 0.07, 0.4), 0.3, 0.02], [knock(310, 0.05), 0.5, 0.02])),
  'puzzle-solve': one(() => inRoom(mix(...[0, 0.12, 0.24].map((t) => [mix([tap(1100, 0.03, 1), 0.7], [knock(330, 0.05), 0.5]), 0.8, t] as Part), [clank(420, 0.35, 0.4), 0.5, 0.38], [tune(['A4', 'D5', 'F#5', 'A5'], 0.08, 1), 0.7, 0.42]), 0.9, 0.3)),
  elevator: loop(() => mix([sine(4, 65, 0.5), 0.5], [sine(4, 130, 0.35), 0.35], [around(pink(4), (d) => lp(d, 300)), 0.7], [wheel_(4, 3, () => clank(420, 0.08, 0.2)), 0.18])),
  'elevator-arrive': one(() => inRoom(mix([strike(1.4, 1046.5, [[1, 1, 1.1], [2.7, 0.2, 0.3]]), 0.7], [thump(60, 0.3, 1), 0.7, 0.1], [servo(0.7, 210), 0.5, 0.3]), 0.8, 0.3)),
  'hidden-door': one(() => room(mix([knock(240, 0.08), 0.6], [bp(pink(1.5, line([0, 0], [0.25, 1], [1.2, 0.8], [1.5, 0])), 260, 0.8), 1.5, 0.1], [grit(1.4, 90, 700, 2600, 0.012, hump(1.4)), 0.7, 0.12], [thump(50, 0.4, 1), 1, 1.5], [tune(['D5', 'F5', 'G#5', 'B5'], 0.14, 1.1), 0.35, 0.9]), 1.8, 0.45)),
  thorns: takes(3, () => mix([grit(0.5, 60, 1700, 5400, 0.012, hump(0.5), 3), 1], [cloth(0.4, 1900), 0.8], [crack(2700, 0.03), 0.3, near(0.2)])),
  'clear-debris': takes(4, () => mix([knock(near(330), 0.09), 0.9], [thump(84, 0.12, 1), 0.8], [grit(0.4, 40, 900, 3200, 0.01, (t) => Math.exp(-7 * t)), 0.7, 0.03], [knock(near(620), 0.05), 0.4, near(0.18)])),
  geese: takes(3, () => mix(...Array.from({ length: 4 }, (_, i) => [bp(fm(0.17, line([0, 430], [0.05, 620], [0.17, 470]), 1, 3.2, hump(0.17, 0.6)), 1600, 0.8), between(0.6, 1), i * near(0.21, 0.25)] as Part))),
  // In the water
  'water-enter': takes(3, () => mix([splash(0.9, 1.4), 1], [thump(64, 0.25, 0.8), 0.7], [bubbles(0.7, 20, 200, 700), 0.6, 0.15])),
  dive: takes(2, () => mix([splash(0.6, 1.6), 1], [lp(pink(1.4, hump(1.4)), 320), 1.2, 0.2], [bubbles(1.4, 46, 160, 620), 0.9, 0.25])),
  'swim-stroke': takes(5, () => { const d = near(0.46); return mix([bp(white(d, line([0, 0], [0.05, 1], [0.2, 0.5], [d, 0])), glide(1300, 620, d), 0.8), 0.8], [bubbles(d, 13, 300, 980), 0.7, 0.05], [thump(96, 0.09, 0.5), 0.35]); }),
  'swim-kick': takes(4, () => mix([splash(0.2, 1.1), 0.7], [thump(110, 0.07, 0.5), 0.5], [bubbles(0.2, 5, 260, 700), 0.5])),
  'swim-breath': takes(4, () => mix([breath(0.3, true, hump(0.3), 1.08), 1], [bubbles(0.3, 9, 340, 900), 0.45, 0.3], [splash(0.2, 0.6), 0.2])),
  underwater: loop(() => { const a = drift(8, 0.5); return mix([around(pink(8), (d) => lp(d, (t) => 160 + 160 * a(t))), 1.5], [patter(8, 26, () => bubbles(0.5, 7, 180, 620), 0.1), 0.6], [sine(8, 62, 0.2), 0.3]); }),
  surface: takes(3, () => mix([splash(0.6, 0.9), 0.9], [breath(0.42, true, hump(0.42, 0.7), 1.08), 0.7, 0.12], [bubbles(0.5, 12, 380, 1200), 0.4, 0.1])),
  'water-exit': takes(3, () => mix([bp(white(0.8, line([0, 0], [0.1, 1], [0.8, 0])), glide(1800, 900, 0.8), 0.7), 0.7], [many(1.4, 24, () => { const t = 0.1 + rnd() ** 1.4 * 1.2; return [t, drop(between(700, 2100), 0.04), (1.4 - t) * between(0.2, 0.8)]; }), 0.9], [cloth(0.5, 700), 0.6, 0.1])),
  drip: takes(4, () => many(0.5, 4, () => [rnd() * 0.4, drop(between(900, 2200), 0.04), between(0.4, 1)])),
  // On the rock
  'climb-grip': takes(5, () => mix([bp(white(0.09, perc(0.003, 0.09)), near(1700), 1), 0.7], [thump(near(150), 0.05, 0.6), 0.6], [grit(0.16, 12, 1700, 4600, 0.007, (t) => Math.exp(-14 * t)), 0.6, 0.02])),
  'climb-scrape': takes(5, () => mix([bp(white(0.2, hump(0.2)), glide(near(1900), 1300, 0.2), 1.1), 0.9], [grit(0.24, 26, 1500, 4400, 0.008, hump(0.24)), 0.7])),
  'climb-stones': takes(4, () => rubble(1, 9, 0.7)),
  rope: takes(4, () => mix([creak(near(0.5), 90, 150), 0.8], [bp(pink(0.4, hump(0.4)), 1300, 1), 0.5])),
  carabiner: takes(4, () => mix([strike(0.3, near(3100, 0.06), [[1, 0.7, 0.16], [1.52, 0.8, 0.2], [2.4, 0.5, 0.1]]), 0.7], [tap(2100, 0.015, 1), 0.6], [strike(0.3, near(3500, 0.06), [[1, 0.7, 0.14], [1.6, 0.6, 0.12]]), 0.5, 0.07])),
  'climb-slip': takes(3, () => mix([bp(white(0.36, line([0, 0], [0.03, 1], [0.36, 0])), glide(2500, 1200, 0.36), 1), 1], [rubble(0.9, 12, 0.7), 0.7, 0.1], [thump(92, 0.12, 0.9), 0.6, 0.3])),
  'climb-regain': takes(2, () => mix([thump(120, 0.09, 0.8), 0.9], [bp(white(0.14, hump(0.14)), 1700, 1), 0.7, 0.04], [creak(0.25, 100, 70), 0.4, 0.06], [tap(700, 0.05), 0.4, 0.14])),
  'climb-ledge': takes(2, () => mix([cloth(0.4, 1000), 0.8], [thump(80, 0.14, 0.9), 0.9, 0.32], [grit(0.4, 26, 1200, 3700, 0.008, hump(0.4)), 0.6, 0.15], [tune(['A4', 'D5'], 0.1, 0.8), 0.35, 0.42])),
  'climb-summit': one(() => room(mix([whoosh(1.6, 300, 1500, 0.8), 0.7], [tune(['D4', 'A4', 'D5', 'F#5'], 0.14, 1.4), 0.8, 0.25], [mallet('D3', 1.2), 0.5, 0.25]), 1.9, 0.4)),
  // Helping each other
  'coop-ask': one(() => mix([mallet('A4', 0.4), 0.8], [mallet('B4', 0.4), 0.8, 0.12], [mallet('E5', 0.6), 0.9, 0.24])),
  'coop-yes': one(() => inRoom(mix([claphand(), 0.7], [tune(['D5', 'F#5', 'A5'], 0.09, 0.9), 0.8, 0.06], [mallet('D4', 0.8), 0.5, 0.06]), 0.6, 0.25)),
  'coop-no': one(() => mix([mallet('E5', 0.35), 0.6], [mallet('C5', 0.5), 0.6, 0.15])),
  'coop-end': one(() => mix([tune(['A4', 'F#4', 'E4'], 0.15, 0.7, mallet), 0.8], [cloth(0.3, 1200), 0.4])),
  trade: takes(2, () => mix([cloth(0.18, 1500), 0.7], [knock(700, 0.04), 0.5, 0.12], [cloth(0.18, 1900), 0.7, 0.2], [knock(560, 0.04), 0.5, 0.32], [tune(['D5', 'A5'], 0.09, 0.7), 0.5, 0.36])),
  'share-food': takes(2, () => mix([grit(0.24, 26, 2400, 6000, 0.008, hump(0.24)), 0.6], [voice(0.24, 190, 250, 1.1, [[0, 'm'], [1, 'm']], 0.1, 0), 0.6, 0.26], [tune(['F#5', 'A5'], 0.09, 0.6), 0.4, 0.4])),
  'give-money': takes(2, () => mix([coin(), 0.8], [coin(), 0.7, 0.07], [coin(), 0.6, 0.13], [claphand(), 0.3, 0.17], [tune(['D5', 'E5'], 0.09, 0.6), 0.4, 0.22])),
  'push-together': takes(2, () => mix([voice(0.34, 150, 118, 1, [[0, 'uh'], [1, 'a']], 0.25, 0.4), 0.6], [voice(0.34, 235, 190, 1.18, [[0, 'uh'], [1, 'a']], 0.25, 0.4), 0.5, 0.03], [bp(pink(0.8, hump(0.8)), 300, 0.8), 1.3, 0.1], [grit(0.8, 60, 600, 2100, 0.013, hump(0.8)), 0.8, 0.12], [thump(56, 0.25, 1), 0.8, 0.82])),
  'repair-together': takes(2, () => mix(...Array.from({ length: 4 }, (_, i) => [clank(i % 2 ? 1250 : 940, 0.16, 0.5), i % 2 ? 0.55 : 0.7, i * 0.17] as Part), [tune(['D5', 'A5'], 0.08, 0.7), 0.4, 0.7])),
  'pull-rope': takes(2, () => mix([creak(0.7, 60, 120), 0.8], [cloth(0.5, 900), 0.7, 0.1], [voice(0.3, 160, 125, 1.02, [[0, 'uh'], [1, 'a']], 0.3, 0.4), 0.5, 0.15], [thump(84, 0.12), 0.5, 0.55])),
  rescue: one(() => inRoom(mix([cloth(0.4, 1000), 0.6], [breath(0.5, true, hump(0.5), 1.08), 0.4, 0.15], [tune(['D4', 'A4', 'D5', 'F#5'], 0.13, 1.1), 0.8, 0.3], [mallet('D3', 1), 0.5, 0.3]), 0.9, 0.28)),
  help: takes(2, () => mix([claphand(), 0.5], [tune(['A4', 'D5'], 0.1, 0.8), 0.8, 0.06])),
  'coop-done': one(() => inRoom(mix([claphand(), 0.7], [claphand(), 0.6, 0.12], [tune(['D5', 'F#5', 'A5', 'D6'], 0.08, 1), 0.9, 0.18], [mallet('D4', 0.9), 0.5, 0.18]), 0.7, 0.28)),
  // Behind the doors
  restaurant: loop(() => mix([chatter(R, 7, 2300), 0.8], bed(260, 0.25), [manyAround(R, 14, () => [rnd() * R, clank(between(1700, 3300), 0.12, 0.05), between(0.1, 0.4)]), 0.4], [patter(R, 700, () => puff(between(3000, 6800), 0.008, 3), 0.05), 0.12])),
  sizzle: takes(2, () => mix([hiss(1.6, 5400, line([0, 0], [0.05, 1], [0.5, 0.6], [1.6, 0]), 0.5), 0.6], [many(1.6, 90, () => { const t = rnd() * 1.5; return [t, puff(between(2400, 7000), 0.008, 3), (1.6 - t) * between(0.2, 0.8)]; }), 0.8])),
  plates: takes(3, () => inRoom(mix([strike(0.4, near(1900), [[1, 0.8, 0.14], [1.6, 0.6, 0.12], [2.7, 0.5, 0.08], [4.1, 0.3, 0.05]]), 0.8], [strike(0.4, near(2150), [[1, 0.8, 0.12], [1.6, 0.6, 0.1], [2.7, 0.5, 0.06]]), 0.6, near(0.09)], [coin(3900), 0.2, near(0.2)]), 0.4, 0.2)),
  pour: takes(2, () => mix([bp(white(1, line([0, 0], [0.08, 1], [0.85, 0.8], [1, 0])), glide(800, 1900, 0.95), 2.4), 0.6], [bubbles(1, 32, 420, 1300), 0.7])),
  register: takes(2, () => mix([tap(900, 0.03, 1), 0.5], [tap(1050, 0.03, 1), 0.5, 0.08], [strike(1.1, 2349, [[1, 1, 0.9], [2.7, 0.35, 0.4], [5.1, 0.15, 0.2]]), 0.7, 0.18], [thump(120, 0.12, 1), 0.6, 0.22], [coin(), 0.4, 0.3], [coin(), 0.3, 0.36])),
  garage: loop(() => mix(bed(200, 0.4), [sine(R, 100, 0.2), 0.12], [manyAround(R, 5, () => [rnd() * R, inRoom(clank(between(600, 1500), 0.2, 0.3), 0.8, 0.4), between(0.2, 0.6)]), 0.5], [manyAround(R, 2, () => [rnd() * R, inRoom(ratchet(6), 0.8, 0.4), 0.4]), 0.4], [around(pink(R), (d) => bp(d, 1900, 0.8)), 0.06])),
  wrench: takes(4, () => mix([clank(near(980), 0.18, 0.5), 0.9], [creak(0.16, 130, 90), 0.35, 0.05], [clank(near(1300), 0.1, 0.3), 0.4, near(0.2)])),
  ratchet: takes(3, () => ratchet(9)),
  inflate: takes(2, () => mix(...[0, 0.42, 0.84].map((t) => [mix([hiss(0.3, 3100, hump(0.3, 0.7)), 0.8], [thump(82, 0.1, 0.8), 0.6], [bp(pink(0.3, hump(0.3)), 620, 1.4), 0.6]), 1, t] as Part), [hiss(0.1, 4600, perc(0.002, 0.09)), 0.5, 1.2])),
  weld: takes(2, () => { const d = 1.5, w = drift(d, 22); return mix([bp(white(d, (t) => hump(d, 0.4)(t) * (w(t) > 0.35 ? 1 : 0.1)), 4200, 0.5), 0.8], [bp(pulse(d, 100, (t) => hump(d, 0.4)(t) * (w(t) > 0.35 ? 1 : 0.2)), 900, 0.6), 0.5]); }),
  'repair-ok': one(() => inRoom(mix([ratchet(4), 0.5], [clank(880, 0.3, 0.4), 0.5, 0.28], [tune(['D5', 'A5', 'D6'], 0.08, 0.9), 0.8, 0.36], [thump(110, 0.1), 0.4, 0.28]), 0.6, 0.25)),
  'repair-fail': one(() => mix([clank(420, 0.3, 0.6), 0.8], [clank(700, 0.1, 0.3), 0.4, 0.14], [coin(2600), 0.25, 0.24], [mallet('D#4', 0.5), 0.6, 0.3], [mallet('D4', 0.6), 0.6, 0.46])),
  hospital: loop(() => mix(bed(300, 0.35), [sine(R, 120, 0.12), 0.1], [manyAround(R, 10, (i) => [i, mix([sine(0.09, 990, hump(0.09, 0.4)), 1]), 1]), 0.07], [chatter(R, 1, 1100), 0.2], [manyAround(R, 2, () => [rnd() * R, lp(inRoom(bp(white(0.8, hump(0.8)), 900, 1), 0.8, 0.5), 1400), 0.5]), 0.2])),
  treat: takes(2, () => mix([cloth(0.3, 2100), 0.6], [hiss(0.2, 4200, hump(0.2)), 0.35, 0.28], [tune(['A4', 'E5'], 0.14, 0.9), 0.6, 0.42])),
  healed: one(() => inRoom(mix([sine(0.09, 990, hump(0.09, 0.4)), 0.2], [tune(['D4', 'F#4', 'A4', 'D5', 'F#5'], 0.1, 1.1), 0.8, 0.12], [breath(0.8, false, hump(0.8), 1.08), 0.25, 0.4], [sparkle(0.6, 7), 0.25, 0.5]), 0.9, 0.3)),
  training: loop(() => mix(bed(240, 0.35), [manyAround(R, 12, (i) => [(i / 12) * R + rnd() * 0.3, inRoom(thump(near(84), 0.18, 1), 0.7, 0.4), between(0.3, 0.9)]), 0.8], [manyAround(R, 5, () => [rnd() * R, inRoom(clank(between(420, 900), 0.25, 0.3), 0.8, 0.4), between(0.2, 0.6)]), 0.35], [manyAround(R, 4, () => { const s = pick([1, 1.17]); return [rnd() * R, inRoom(voice(0.22, 118 * s * 1.6, 118 * s * 1.2, s, [[0, 'uh'], [1, 'a']], 0.35, 0.4), 0.7, 0.4), 0.5]; }), 0.4])),
  bag: takes(4, () => mix([thump(near(92), 0.16, 1), 1], [bp(pink(0.1, perc(0.002, 0.1)), 700, 0.8), 0.8], [clank(1500, 0.08, 0.05), 0.08, 0.04])),
  'training-done': one(() => inRoom(mix([strike(1.3, 932, [[1, 1, 1], [1.5, 0.5, 0.7], [2.6, 0.4, 0.4]]), 0.6], [strike(1.3, 932, [[1, 1, 1], [1.5, 0.5, 0.7], [2.6, 0.4, 0.4]]), 0.55, 0.2], [tune(['D5', 'F#5', 'A5'], 0.09, 0.9), 0.7, 0.42]), 0.7, 0.28)),
  'market-hall': loop(() => mix([chatter(R, 12, 2700), 1], bed(300, 0.2), [manyAround(R, 9, () => [rnd() * R, coin(), between(0.1, 0.4)]), 0.25], [manyAround(R, 8, () => [rnd() * R, inRoom(knock(between(260, 700), 0.07), 0.5, 0.3), between(0.2, 0.6)]), 0.4])),
  lab: loop(() => mix([sine(R, 60, 0.4), 0.12], [sine(R, 180, 0.2), 0.15], [sine(R, 241, 0.1), 0.12], [around(pink(R), (d) => bp(d, 700, 0.8)), 0.25], [manyAround(R, 16, () => [rnd() * R, sine(0.07, pick([1175, 1480, 1760, 2349]), hump(0.07)), between(0.2, 0.7)]), 0.08], [manyAround(R, 5, () => [rnd() * R, bubbles(0.9, 9, 300, 800), 0.4]), 0.25])),
  'lab-charge': one(() => mix([fm(1.8, glide(80, 720, 1.7), 2.01, (t) => 0.6 + 2.2 * (t / 1.8), line([0, 0], [1.6, 1], [1.8, 0])), 0.6], [bp(white(1.8, line([0, 0], [1.7, 1], [1.8, 0])), glide(500, 5200, 1.7), 2.4), 0.4], [many(1.8, 22, (i) => [1.8 * (1 - (1 - i / 22) ** 1.6), tap(1900, 0.012), 0.3 + i / 40]), 0.5])),
  house: loop(() => mix([around(pink(R), (d) => lp(d, 420)), 0.4], [patter(R, 60, () => crack(between(1500, 4200), 0.012), 0.05), 0.5], [manyAround(R, 20, (i) => [i / 2, tap(i % 2 ? 1500 : 1250, 0.015), 0.5]), 0.12])),
};
function ratchet(n: number): Buf { return mix(...Array.from({ length: n }, (_, i) => [mix([tap(2500, 0.012, 1), 0.8], [clank(1700, 0.03, 0.3), 0.4]), 0.85 + 0.15 * (i % 2), i * 0.034] as Part)); }
function claphand(): Buf { return mix([puff(near(1300), 0.05, 1, 0.0006), 1], [thump(180, 0.06, 0.8), 0.6]); }
function wheel_(dur: number, hz: number, make: () => Buf): Buf { const n = Math.round(dur * hz); return manyAround(dur, n, (i) => [(i / n) * dur, make(), between(0.75, 1)]); }

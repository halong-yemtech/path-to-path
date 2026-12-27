/** Feet on every ground of the island, and what bodies and backpacks do on the way. */
import { between, bp, glide, hp, hump, line, lp, many, mix, near, perc, pink, rnd, strike, white, type Buf, type Part } from './dsp';
import { clank, creak, drop, grit, knock, puff, splash, takes, thump, whoosh, type Folder } from './parts';

/** Heel, sole and toe. Running lands harder and closer together than walking. */
function foot(o: { low: number; lowGain: number; sole: number; q: number; hard: number; roll: number; run: boolean }): Buf {
  const gap = (o.run ? 0.034 : 0.075) * near(1, 0.18), d = o.run ? 0.07 : 0.09;
  return mix([thump(near(o.low, 0.08), d, 0.35), o.lowGain], [puff(near(o.sole, 0.12), d * 0.9, o.q), o.hard], [puff(near(o.sole * 1.5, 0.14), 0.05, o.q), o.roll, gap], [thump(near(o.low * 1.3, 0.08), 0.05, 0.4), o.lowGain * 0.35, gap]);
}
/** The two moments in which a foot presses its surface together. */
const press = (run: boolean) => { const g = run ? 0.05 : 0.11, w = run ? 0.028 : 0.042; return (t: number): number => Math.exp(-((t - 0.012) ** 2) / (2 * (w * 0.6) ** 2)) + 0.6 * Math.exp(-((t - g) ** 2) / (2 * w ** 2)); };
const ground = { low: 88, lowGain: 0.7, sole: 900, q: 0.8, hard: 0.6, roll: 0.35 };

const grass = (run: boolean): Buf => mix([foot({ ...ground, low: 78, lowGain: 0.6, sole: 620, run }), 0.8], [grit(0.24, run ? 70 : 54, 2600, 7600, 0.007, press(run), 1.4), 0.75], [bp(white(0.24, (t) => press(run)(t)), 4300, 0.7), 0.16]);
const dirt = (run: boolean): Buf => mix([foot({ ...ground, low: 92, lowGain: 0.9, sole: 760, run }), 1], [grit(0.2, run ? 34 : 24, 1100, 3600, 0.006, press(run)), 0.6]);
const gravel = (): Buf => mix([foot({ ...ground, lowGain: 0.45, run: true }), 0.6], [grit(0.26, 46, 1300, 5200, 0.012, press(false), 4), 1], [many(0.26, 9, () => { const t = rnd() * 0.18; return [t, knock(between(1500, 3200), 0.014), 0.5]; }), 0.6]);
const hard = (f: number, bright: number): Buf => mix([foot({ low: 118, lowGain: 0.5, sole: f, q: 1.1, hard: 1, roll: 0.5, run: true }), 1], [hp(white(0.012, perc(0.0004, 0.01)), 3000), bright], [grit(0.09, 9, 2400, 6000, 0.004, press(true)), 0.25]);
const wood = (): Buf => { const f = near(158, 0.12); return mix([strike(0.3, f, [[1, 1, 0.13], [1.72, 0.7, 0.09], [2.9, 0.4, 0.05], [4.6, 0.2, 0.03]])], [knock(near(420, 0.1), 0.05), 0.4], [strike(0.2, f * 1.12, [[1, 1, 0.09], [2.2, 0.5, 0.05]]), 0.35, near(0.05)], ...(rnd() < 0.5 ? [[creak(0.16, 60, 110), 0.12, 0.06] as Part] : [])); };
const metal = (): Buf => mix([clank(near(310, 0.1), 0.26, 0.15), 0.55], [thump(120, 0.08), 0.8], [clank(near(520, 0.1), 0.14, 0.05), 0.2, near(0.045)], [grit(0.1, 8, 3000, 7000, 0.004), 0.15]);
const mud = (): Buf => mix([thump(70, 0.13, 0.9), 0.8], [bp(white(0.3, line([0, 0], [0.01, 1], [0.09, 0.25], [0.16, 0.7], [0.3, 0])), (t) => (t < 0.1 ? 700 - t * 3800 : 380 + (t - 0.1) * 4200), 3.2), 1.6], [many(0.3, 9, () => { const t = 0.05 + rnd() * 0.2; return [t, drop(between(240, 620), 0.03), 0.5]; }), 0.6]);
const water = (): Buf => mix([splash(near(0.34), 0.85), 0.9], [thump(82, 0.09), 0.45], [grit(0.3, 24, 2200, 6000, 0.012, (t) => Math.exp(-t * 9), 5), 0.35, 0.02]);
const sand = (): Buf => mix([thump(74, 0.1, 0.7), 0.5], [bp(white(0.26, press(false)), glide(1900, 1100, 0.24), 0.8), 0.9], [grit(0.26, 60, 2600, 6800, 0.004, press(false), 1.2), 0.5]);
const snow = (): Buf => mix([thump(76, 0.12, 0.6), 0.55], [grit(0.28, 120, 1100, 3400, 0.009, press(false), 3.5), 1], [bp(white(0.28, press(false)), glide(1300, 2100, 0.26), 2.4), 0.5]);
const rock = (): Buf => mix([hard(1500, 0.3), 0.8], [knock(near(900, 0.2), 0.03), 0.5], [bp(white(0.1, hump(0.1)), glide(2400, 1500, 0.1), 1.2), 0.22, 0.05], [many(0.32, 4, () => [between(0.09, 0.28), knock(between(1300, 2800), 0.016), between(0.1, 0.4)]), 0.5]);
const stairs = (): Buf => mix([hard(1050, 0.32), 1], [strike(0.18, near(240, 0.08), [[1, 1, 0.07], [2.4, 0.5, 0.04]]), 0.4], [bp(white(0.08, hump(0.08)), 2600, 1), 0.16, 0.06]);
const leaves = (): Buf => mix([dirt(true), 0.5], [grit(0.36, 90, 2200, 8200, 0.011, (t) => hump(0.36, 0.7)(t), 2), 0.9], [grit(0.3, 6, 900, 2400, 0.012, press(false), 4), 0.7], [whoosh(0.34, 3200, 5200, 0.8), 0.28]);
const cloth = (d: number, f = 1500): Buf => bp(pink(d, (t) => hump(d, 1.2)(t) * (0.6 + 0.4 * Math.sin(t * 55))), glide(f, f * 1.6, d), 0.7);

export const footsteps: Folder = {
  'grass-walk': takes(5, () => grass(false)), 'grass-run': takes(5, () => grass(true)),
  'dirt-walk': takes(5, () => dirt(false)), 'dirt-run': takes(5, () => dirt(true)),
  gravel: takes(5, gravel),
  asphalt: takes(5, () => hard(1250, 0.22)),
  concrete: takes(5, () => mix([hard(1700, 0.4), 1], [strike(0.1, near(340), [[1, 1, 0.04], [2.8, 0.4, 0.02]]), 0.25])),
  wood: takes(5, wood), metal: takes(5, metal), mud: takes(5, mud), water: takes(5, water), sand: takes(5, sand), snow: takes(5, snow), rock: takes(5, rock), stairs: takes(5, stairs), vegetation: takes(5, leaves),
  // Whole bodies
  jump: takes(4, () => mix([foot({ ...ground, low: 96, sole: 800, run: true }), 0.7], [cloth(0.26, 1300), 0.8, 0.02], [whoosh(0.3, 500, 1500, 1.1), 0.5, 0.03])),
  land: takes(4, () => mix([thump(72, 0.16, 0.8), 1], [thump(80, 0.12, 0.7), 0.6, near(0.035)], [grit(0.2, 26, 1200, 4200, 0.007, (t) => Math.exp(-t * 14)), 0.45], [cloth(0.18), 0.4])),
  'land-hard': takes(3, () => mix([thump(56, 0.26, 1), 1.2], [thump(68, 0.2, 0.9), 0.8, 0.05], [grit(0.4, 50, 900, 3800, 0.009, (t) => Math.exp(-t * 9)), 0.5, 0.02], [cloth(0.3, 1100), 0.5])),
  slide: takes(3, () => mix([bp(white(0.75, line([0, 0], [0.05, 1], [0.4, 0.7], [0.75, 0])), glide(1700, 800, 0.75), 0.9), 0.9], [grit(0.75, 130, 1200, 4600, 0.008, line([0, 0.3], [0.1, 1], [0.75, 0.1])), 0.8], [lp(pink(0.75, hump(0.75)), 260), 0.7])),
  stumble: takes(4, () => mix([hard(1000, 0.2), 0.7], [bp(white(0.16, hump(0.16)), glide(1500, 2400, 0.16), 1), 0.7, 0.05], [hard(900, 0.2), 0.9, near(0.2)], [thump(84, 0.12), 0.8, near(0.2)], [hard(1100, 0.2), 0.5, near(0.33)], [cloth(0.3), 0.5, 0.06])),
  fall: takes(3, () => mix([thump(60, 0.28, 1), 1.2], [thump(74, 0.2, 0.9), 0.9, 0.09], [cloth(0.45, 1000), 0.9], [grit(0.5, 60, 900, 3600, 0.009, (t) => Math.exp(-t * 6)), 0.6, 0.04], [knock(520, 0.04), 0.3, 0.12])),
  'get-up': takes(3, () => mix([cloth(0.3, 1100), 0.9], [cloth(0.34, 1500), 0.8, 0.28], [grit(0.5, 24, 1200, 3600, 0.007, hump(0.5)), 0.5], [foot({ ...ground, run: false }), 0.7, near(0.42)])),
  crawl: takes(4, () => mix([bp(white(0.32, hump(0.32, 1.3)), glide(900, 1400, 0.32), 0.9), 0.9], [thump(82, 0.09), 0.5, 0.04], [grit(0.34, 26, 1300, 4000, 0.007, hump(0.34)), 0.6], [thump(92, 0.07), 0.35, near(0.24)])),
  'push-off': takes(4, () => mix([bp(white(0.12, perc(0.004, 0.11)), glide(1200, 2600, 0.11), 1), 0.9], [thump(86, 0.1, 0.8), 0.8], [grit(0.22, 30, 1200, 4400, 0.007, (t) => Math.exp(-t * 14)), 0.7, 0.01], [cloth(0.2), 0.4])),
  'stop-short': takes(4, () => mix([bp(white(0.3, line([0, 0], [0.02, 1], [0.12, 0.6], [0.3, 0])), glide(2300, 1300, 0.3), 1.2), 0.9], [grit(0.36, 60, 1200, 4600, 0.008, (t) => Math.exp(-t * 8)), 0.7], [foot({ ...ground, run: true }), 0.6, near(0.2)])),
  cloth: takes(5, () => cloth(near(0.16), near(1500))),
  backpack: takes(5, () => mix([thump(near(130), 0.07, 0.8), 0.6], [cloth(0.13, 900), 0.8], [creak(0.1, 70, 120), 0.1, 0.02])),
  rattle: takes(5, () => mix(...Array.from({ length: 3 }, (_, i) => [clank(between(1500, 3000), 0.07, 0.05), between(0.3, 0.8), i * near(0.035, 0.4)] as Part), [cloth(0.1, 900), 0.5])),
  'shoe-scrape': takes(4, () => mix([bp(white(0.26, hump(0.26, 1.2)), glide(1500, 2700, 0.26), 1), 1], [grit(0.26, 22, 1800, 5200, 0.005, hump(0.26)), 0.6])),
  stretch: takes(3, () => mix([cloth(0.7, 900), 1], [cloth(0.4, 1500), 0.6, 0.5], [foot({ ...ground, run: false }), 0.35, 0.75])),
};

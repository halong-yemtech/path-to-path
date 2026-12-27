/** Everything on wheels: engines that react to speed, and the many ways in which they fail. */
import { around, between, bp, drift, fm, glide, hp, hump, line, lp, many, METAL, mix, motor, near, perc, pick, pink, pulse, rnd, sat, saw, sine, strike, wheel, white, type Buf, type Motor, type Part } from './dsp';
import { bubbles, clank, coin, creak, grit, hiss, horn, inRoom, knock, loop, one, patter, puff, rubble, takes, tap, thump, type Folder } from './parts';

type Kind = 'motorcycle' | 'sports' | 'car' | 'offroad' | 'truck';
/** Every engine has its own exhaust. Loops are made at one speed; the game bends their pitch while driving. */
const ENGINE: Record<Kind, { idle: Motor; run: Motor }> = {
  motorcycle: { idle: { secs: 3, rpm: 1250, cyl: 2, body: [[120, 2, 1], [340, 2.5, 0.6], [900, 2, 0.25]], uneven: 0.22, drive: 2.4, bright: 0.55, mech: 0.5 }, run: { secs: 3, rpm: 4300, cyl: 2, body: [[190, 1.2, 1], [520, 1.4, 0.9], [1400, 1.2, 0.6]], uneven: 0.24, drive: 2.4, bright: 0.9, mech: 0.35 } },
  sports: { idle: { secs: 3, rpm: 950, cyl: 8, body: [[90, 2, 1.1], [230, 2, 0.7], [620, 2, 0.3]], uneven: 0.16, drive: 2.6, bright: 0.5, mech: 0.2, pipe: 88 }, run: { secs: 3, rpm: 3300, cyl: 8, body: [[150, 1, 0.9], [420, 1.1, 1], [980, 1.2, 0.9], [2300, 1.1, 0.6]], uneven: 0.3, drive: 2.1, bright: 0.95, mech: 0.16, pipe: 118 } },
  car: { idle: { secs: 3, rpm: 820, cyl: 4, body: [[78, 2, 1], [190, 2, 0.5], [480, 2, 0.16]], uneven: 0.12, drive: 1.5, bright: 0.3, mech: 0.35 }, run: { secs: 3, rpm: 2700, cyl: 4, body: [[130, 1.2, 1], [310, 1.4, 0.7], [820, 1.3, 0.34]], uneven: 0.2, drive: 1.8, bright: 0.42, mech: 0.25 } },
  offroad: { idle: { secs: 3, rpm: 720, cyl: 6, body: [[64, 2, 1.2], [160, 2, 0.8], [420, 2, 0.24]], uneven: 0.2, drive: 2.4, bright: 0.45, mech: 0.6 }, run: { secs: 3, rpm: 2100, cyl: 6, body: [[105, 1.2, 1.2], [260, 1.4, 0.9], [700, 1.3, 0.45]], uneven: 0.26, drive: 2.8, bright: 0.6, mech: 0.45 } },
  truck: { idle: { secs: 3, rpm: 560, cyl: 6, body: [[48, 2, 1.3], [118, 2, 1], [330, 2, 0.3]], uneven: 0.24, drive: 2.6, bright: 0.5, mech: 1.2 }, run: { secs: 3, rpm: 1500, cyl: 6, body: [[76, 1.2, 1.3], [190, 1.4, 1], [520, 1.3, 0.5]], uneven: 0.26, drive: 3, bright: 0.6, mech: 0.9 } },
};
/** One long revving through a loop, for starting and failing engines. */
const rev = (m: Motor, dur: number, speed: (t: number) => number, a: (t: number) => number): Buf => { const src = motor(m), n = Math.round(dur * 44100), o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / 44100, k = Math.floor(p), f = p - k; o[i] = (src[k % src.length] * (1 - f) + src[(k + 1) % src.length] * f) * a(t); p += Math.max(0.05, speed(t)); } return o; };
/** The starter motor turns the engine over. */
const crank = (dur: number, hz: number, f: number): Buf => mix([saw(dur, (t) => f * (1 + 0.16 * Math.sin(2 * Math.PI * hz * t)), (t) => 0.5 + 0.5 * Math.max(0, Math.sin(2 * Math.PI * hz * t))), 0.5], [lp(pulse(dur, hz * 6, 0.7), 420), 0.6], [bp(white(dur), 1900, 1), 0.16]);
const start = (k: Kind, turn: number, hz: number, whine: number): Buf => { const e = ENGINE[k]; return mix([knock(1500, 0.03), 0.25], [bp(crank(turn, hz, whine), 900, 0.5), 0.55, 0.06], [rev(e.idle, 1.7, line([0, 0.7], [0.22, 2.1], [0.7, 1.5], [1.7, 1]), line([0, 0], [0.05, 1.1], [0.8, 0.8], [1.35, 0.6], [1.7, 0])), 1.1, turn]); };
const stop = (k: Kind): Buf => mix([rev(ENGINE[k].idle, 1.1, line([0, 1], [0.35, 0.8], [1.1, 0.15]), line([0, 0], [0.04, 0.9], [0.5, 0.5], [1.05, 0])), 1], [thump(70, 0.16, 1), 0.7, 0.78], [clank(420, 0.12, 0.1), 0.16, 0.82], [coin(3100), 0.05, 1.25]);
const shift = (f: number, air = 0): Buf => mix([clank(f, 0.09, 0.4), 0.5], [thump(110, 0.08, 1), 0.9], [clank(f * 1.3, 0.07, 0.3), 0.4, 0.085], ...(air ? [[hiss(0.3, 3400, perc(0.005, 0.28)), air, 0.1] as Part] : []));
const squeal = (d: number, f: number, dur: number): Buf => { const w = drift(d, 9); return mix([bp(saw(dur, (t) => f * (1 + 0.05 * w(t) - 0.08 * (t / dur)), line([0, 0], [0.04, 1], [dur * 0.7, 0.8], [dur, 0]), 0.012), f * 1.6, 1.4), 0.6], [bp(white(dur, line([0, 0], [0.04, 1], [dur, 0])), f * 2.4, 1.6), 0.5]); };
const road = (f: number, low: number, rough: number): Buf => { const a = drift(4, 3); return mix([around(pink(4), (d) => bp(d, f, 0.6)).map((x, i) => x * (0.75 + 0.4 * a(i / 44100))), 1], [around(pink(4), (d) => lp(d, 220)), low], ...(rough ? [[patter(4, rough, () => knock(between(700, 2400), 0.014), 0.05), 0.9] as Part] : [])); };
const rattle = (dur: number, n: number, lo: number, hi: number): Buf => patter(dur, n, () => clank(between(lo, hi), 0.06, 0.2), 0.15);
const buzz = (dur: number, f: number, a: (t: number) => number): Buf => bp(pulse(dur, f, a, 0.32), f * 3, 0.6);

export const vehicles: Folder = {
  // Bicycles and boards
  'bike-pedal': loop(() => mix([wheel(4, 11, () => mix([tap(3300, 0.012, 1), 0.5], [knock(1700, 0.012), 0.5]), 11), 0.8], [around(pink(4), (d) => bp(d, 2600, 1.2)), 0.35], [wheel(4, 2.5, () => bp(white(0.16, hump(0.16)), 1100, 1)), 0.35])),
  'bike-freewheel': loop(() => wheel(3, 26, () => mix([tap(4300, 0.008, 1), 1], [knock(2500, 0.01), 0.4]))),
  'bike-gear': takes(3, () => mix([clank(2300, 0.05, 0.5), 0.6], [tap(1500, 0.03), 0.6, 0.05], [clank(2900, 0.05, 0.3), 0.5, 0.1], [grit(0.12, 8, 2600, 5200, 0.006), 0.4, 0.05])),
  'bike-brake': takes(3, () => mix([squeal(1, 1750, near(0.5)), 0.4], [bp(white(0.5, line([0, 0], [0.03, 1], [0.5, 0])), 2600, 0.9), 0.9])),
  'bike-bell': takes(2, () => mix(...[0, 0.13].map((t, i) => [strike(1.3, 2093, [[1, 1, 1], [2.02, 0.35, 0.6], [2.74, 0.4, 0.5], [5.3, 0.16, 0.2]]), 1 - i * 0.25, t] as Part))),
  'chain-break': takes(2, () => mix([clank(1900, 0.12, 0.9), 1], [crack_(), 0.8], [mix(...Array.from({ length: 9 }, (_, i) => [clank(between(1700, 3300), 0.05, 0.3), 0.9 - i * 0.08, 0.06 + i * 0.045] as Part)), 0.6], [bp(white(0.5, perc(0.01, 0.5)), 2600, 1), 0.3, 0.1])),
  'skate-roll': loop(() => mix([road(880, 0.5, 14), 1], [wheel(4, 1.5, () => mix([knock(420, 0.04), 1], [knock(460, 0.04), 0.8, 0.07])), 0.55])),
  // Tyres and air
  'tyre-road': loop(() => road(900, 0.7, 0)), 'tyre-gravel': loop(() => road(1500, 0.6, 260)),
  'tyre-mud': loop(() => mix([road(420, 1, 0), 0.8], [patter(4, 90, () => bubbles(0.1, 2, 160, 520), 0.2), 0.8])),
  'wind-rush': loop(() => { const a = drift(6, 1.2); return mix([around(pink(6), (d) => bp(d, (t) => 700 + 700 * a(t), 0.7)), 1], [around(white(6), (d) => bp(d, 3400, 0.6)), 0.18]); }),
  'tyre-squeal': takes(3, () => squeal(1, near(980), near(0.8))),
  'mud-spin': takes(2, () => mix([bp(white(1.1, (t) => hump(1.1)(t) * (0.6 + 0.4 * Math.sin(t * 90))), 520, 1.1), 1], [bubbles(1.1, 26, 140, 520), 0.8], [grit(1.1, 40, 700, 2400, 0.012), 0.4])),
  suspension: takes(4, () => mix([thump(62, 0.2, 1), 1], [creak(0.22, 90, 150), 0.35, 0.04], [clank(560, 0.1, 0.2), 0.2, 0.03], [thump(74, 0.14, 0.8), 0.5, 0.14])),
  // Engines
  ...Object.fromEntries((Object.keys(ENGINE) as Kind[]).flatMap((k) => [[`${k}-idle`, loop(() => motor(ENGINE[k].idle))], [`${k}-run`, loop(() => motor(ENGINE[k].run))], [`${k}-stop`, one(() => stop(k))]])),
  'motorcycle-start': one(() => start('motorcycle', 0.34, 11, 520)), 'sports-start': one(() => start('sports', 0.5, 7.5, 440)), 'car-start': one(() => start('car', 0.72, 6, 380)), 'offroad-start': one(() => start('offroad', 0.86, 5, 310)), 'truck-start': one(() => start('truck', 1.05, 4, 240)),
  'gear-light': takes(3, () => shift(near(1250))), 'gear-heavy': takes(3, () => shift(near(680), 0.5)),
  turbo: takes(3, () => mix([bp(white(0.5, (t) => perc(0.004, 0.46)(t) * (0.55 + 0.45 * Math.sin(2 * Math.PI * (34 - 30 * t) * t))), glide(4200, 1900, 0.45), 1.6), 1], [sine(0.34, glide(5200, 2100, 0.32), perc(0.005, 0.32)), 0.12])),
  brake: takes(3, () => mix([bp(white(0.6, line([0, 0], [0.05, 0.8], [0.45, 0.5], [0.6, 0])), 1500, 0.8), 0.8], [squeal(1, 1500, 0.55), 0.22], [thump(80, 0.12), 0.35, 0.42])),
  'air-brake': takes(3, () => mix([hiss(0.85, 3300, line([0, 0], [0.012, 1], [0.2, 0.5], [0.85, 0])), 1], [hp(white(0.3, perc(0.002, 0.28)), 5200), 0.3], [thump(76, 0.12, 1), 0.6], [clank(320, 0.16, 0.2), 0.15, 0.03])),
  horn: takes(2, () => lp(horn(0.5, 349, line([0, 0], [0.02, 1], [0.42, 1], [0.5, 0]), 3), 2800)),
  'car-door': takes(3, () => mix([knock(700, 0.03), 0.4], [thump(88, 0.17, 1), 1, 0.05], [clank(520, 0.09, 0.3), 0.22, 0.06])),
  mount: takes(3, () => mix([bp(pink(0.2, hump(0.2)), 1300, 0.8), 0.8], [thump(104, 0.09), 0.8, 0.13], [clank(1500, 0.06, 0.2), 0.25, 0.15])),
  // Electric
  'ev-run': loop(() => { const w = 3, f = Math.round(310 * w) / w; return mix([sine(w, f, 0.6), 0.6], [sine(w, f * 2, 0.4), 0.4], [sine(w, f * 7, 0.2), 0.32], [sine(w, Math.round(f * 7.02 * w) / w, 0.2), 0.2], [around(pink(w), (d) => bp(d, 900, 0.8)), 0.4]); }),
  'ev-start': one(() => mix([sine(0.5, glide(392, 587, 0.2), hump(0.5)), 0.4], [strike(1.1, 587.3, [[1, 1, 0.8], [2, 0.2, 0.4]]), 0.6, 0.12], [strike(1.1, 880, [[1, 1, 0.8], [2, 0.2, 0.4]]), 0.6, 0.3], [fm(1.1, glide(90, 300, 1), 2, 0.6, hump(1.1)), 0.25])),
  'ev-stop': one(() => mix([strike(0.7, 880, [[1, 1, 0.5]]), 0.5], [strike(0.9, 587.3, [[1, 1, 0.7]]), 0.6, 0.15], [sine(0.9, glide(300, 70, 0.8), hump(0.9)), 0.3])),
  'ev-regen': takes(2, () => mix([sine(0.9, glide(1250, 260, 0.85), hump(0.9)), 0.5], [sine(0.9, glide(2500, 520, 0.85), hump(0.9)), 0.25], [bp(white(0.9, hump(0.9)), glide(1700, 500, 0.9), 1.4), 0.2])),
  'battery-warning': one(() => mix(...[0, 0.17, 0.34].map((t, i) => [mix([sine(0.12, 1320 - i * 150, hump(0.12, 0.4)), 0.7], [sine(0.12, 2640 - i * 300, hump(0.12, 0.4)), 0.16]), 1, t] as Part))),
  // Trouble
  'flat-tyre': takes(2, () => mix([puff(900, 0.09, 0.6, 0.0004), 1.2], [thump(66, 0.22, 1), 1], [hiss(1.1, 3700, perc(0.01, 1)), 0.6, 0.03], [mix(...Array.from({ length: 5 }, (_, i) => [thump(110 - i * 5, 0.07, 1), 0.9 - i * 0.12, i * (0.13 + i * 0.012)] as Part)), 0.7, 0.3])),
  'flat-flap': loop(() => wheel(3, 7, () => mix([puff(620, 0.05, 1), 1], [thump(120, 0.05, 1), 0.7]))),
  sputter: takes(4, () => { const e = ENGINE.car.run; return mix([rev({ ...e, miss: 0.45, uneven: 0.4 }, 1, (t) => 0.75 + 0.35 * Math.sin(t * 19), (t) => hump(1, 0.5)(t) * (Math.sin(t * 31) > -0.2 ? 1 : 0.15)), 1], [thump(74, 0.1, 1), 0.8, near(0.28)], [puff(480, 0.09, 0.8), 0.9, near(0.62)]); }),
  overheat: takes(2, () => mix([hiss(1.7, 4300, line([0, 0], [0.3, 0.5], [0.6, 1], [1.7, 0]), 0.6), 0.8], [bubbles(1.7, 46, 180, 560), 0.7], [sine(1.4, glide(2100, 2900, 0.8), (t) => hump(1.4, 2)(t) * 0.5), 0.14, 0.15])),
  rattle: loop(() => mix([rattle(4, 64, 480, 2300), 1], [wheel(4, 8, () => clank(near(640, 0.03), 0.05, 0.3)), 0.5], [patter(4, 16, () => coin(between(2300, 3600)), 0.1), 0.25])),
  'empty-tank': one(() => { const e = ENGINE.car.run; return mix([rev({ ...e, miss: 0.35, uneven: 0.4 }, 1.9, line([0, 0.9], [0.5, 0.6], [0.7, 0.85], [1.2, 0.45], [1.9, 0.15]), (t) => line([0, 0], [0.05, 1], [1.2, 0.7], [1.9, 0])(t) * (Math.sin(t * 23) > -0.35 ? 1 : 0.1)), 1], [hiss(0.8, 1400, hump(0.8)), 0.2, 1.3], [knock(300, 0.05), 0.4, 1.9]); }),
  'battery-dead': one(() => mix([sine(1.5, glide(620, 60, 1.4), line([0, 0], [0.04, 1], [1.5, 0])), 0.5], [sine(1.5, glide(1250, 120, 1.4), line([0, 0], [0.04, 0.6], [1.5, 0])), 0.4], [buzz(0.12, 220, hump(0.12, 0.3)), 0.4, 1.35], [buzz(0.2, 165, hump(0.2, 0.3)), 0.4, 1.55])),
  'engine-fail': one(() => mix([clank(210, 0.5, 1), 1], [thump(48, 0.4, 1), 1.1], [rev({ ...ENGINE.offroad.idle, miss: 0.4, uneven: 0.5 }, 1.3, line([0, 1.4], [1.3, 0.2]), line([0, 0], [0.03, 1], [1.3, 0])), 0.9, 0.05], [mix(...Array.from({ length: 7 }, (_, i) => [clank(between(420, 1500), 0.12, 0.4), 0.7 - i * 0.07, 0.15 + i * near(0.13, 0.3)] as Part)), 0.6], [hiss(1.4, 3300, line([0, 0], [0.4, 1], [1.4, 0])), 0.35, 0.7])),
  crash: takes(3, () => mix([thump(44, 0.45, 1), 1.3], [lp(white(0.35, perc(0.001, 0.32)), 2600), 1], [strike(1, 270, METAL), 0.4], [many(1.1, 26, () => { const t = 0.03 + rnd() ** 1.6; return [t, pick([() => clank(between(500, 2300), 0.12, 0.3), () => coin(between(2800, 5200))])(), (1.05 - t) * between(0.2, 0.9)]; }), 0.7], [rubble(0.8, 8, 1), 0.35, 0.1])),
  'engine-test': one(() => inRoom(mix([rev(ENGINE.car.run, 2.3, line([0, 0.35], [0.4, 1.1], [0.8, 0.6], [1.3, 1.4], [2.3, 0.4]), line([0, 0], [0.15, 0.8], [1.3, 1], [2.3, 0])), 1]), 0.7, 0.3)),
};
function crack_(): Buf { return sat(puff(2600, 0.03, 0.7, 0.0003), 2); }

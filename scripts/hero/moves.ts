/** What Alex can do: stand at ease, run, sprint, cheer and get his breath back. Every movement is a formula over time, written down thirty times a second. */
import { add, clamp, cross, dot, lerp, len, mad, mul, noise, smooth, sub, unit, type V } from './core';
import type { Clip } from './glb';
import { ANKLE, B, BONES, ELBOW, HAND, HIP, KNEE, SHOULDER, TOE, WRIST } from './rig';

// --- Turns -------------------------------------------------------------------------------------------------------------------
type Q = [number, number, number, number];
const ONE: Q = [0, 0, 0, 1], X: V = [1, 0, 0], Y: V = [0, 1, 0], Z: V = [0, 0, 1], RAD = Math.PI / 180, TAU = Math.PI * 2;
/** A turn about an axis, in degrees. */
const by = (a: V, deg: number): Q => { const s = Math.sin((deg * RAD) / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos((deg * RAD) / 2)]; };
/** First the last one, then the one before it, as with matrices. */
const then = (...l: Q[]): Q => l.reduce((a, b): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]);
const back = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const spin = (q: Q, v: V): V => { const u: V = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const xyz = (x: number, y: number, z: number): Q => then(by(Y, y), by(X, x), by(Z, z));
/** The turn that takes the direction a to b, and the side of a to the side of b. */
function carry(a: V, as: V, b: V, bs: V): Q {
  const f = (d: V, s: V): V[] => { const x = unit(d), z = unit(cross(x, s)); return [x, cross(z, x), z]; }, p = f(a, as), q = f(b, bs), m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => q[0][i] * p[0][j] + q[1][i] * p[1][j] + q[2][i] * p[2][j]));
  const t = m[0][0] + m[1][1] + m[2][2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
  const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2, r: Q = [0, 0, 0, (m[k][j] - m[j][k]) / s]; r[i] = s / 4; r[j] = (m[j][i] + m[i][j]) / s; r[k] = (m[k][i] + m[i][k]) / s; return r;
}
const flip = (p: V): V => [-p[0], p[1], p[2]];
/** A smooth, closed curve through points of a cycle: [when, how much]. */
const cycle = (l: [number, number][]) => (t: number): number => {
  const n = l.length, p = ((t % 1) + 1) % 1; let i = n - 1; for (let k = 0; k < n; k++) if (l[k][0] <= p) i = k; if (p < l[0][0]) i = n - 1;
  const at = (k: number): [number, number] => { const q = ((k % n) + n) % n; return [l[q][0] + Math.floor(k / n), l[q][1]]; }, now = p < l[0][0] ? p + 1 : p, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), w = c[0] - b[0], k = (now - b[0]) / w, m0 = ((c[1] - a[1]) / (c[0] - a[0])) * w, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * w;
  return (2 * k ** 3 - 3 * k * k + 1) * b[1] + (k ** 3 - 2 * k * k + k) * m0 + (3 * k * k - 2 * k ** 3) * c[1] + (k ** 3 - k * k) * m1;
};

// --- A pose ------------------------------------------------------------------------------------------------------------------------
type Side = 'Left' | 'Right';
/** Degrees. Forward and up are positive. */
interface Arm { swing: number; out: number; twist: number; elbow: number; hand?: number; fist: number; lift?: number }
interface Leg { hip: number; knee: number; foot: number; toe: number; out?: number }
class Pose {
  q: Q[] = BONES.map(() => ONE); hips: V = [...BONES[0].at] as V;
  set(name: string, q: Q): this { this.q[B[name]] = q; return this; }
  /** Turn and place of a bone in the world. */
  world(i: number): { q: Q; p: V } { const b = BONES[i]; if (b.parent < 0) return { q: this.q[i], p: this.hips }; const w = this.world(b.parent); return { q: then(w.q, this.q[i]), p: add(w.p, spin(w.q, sub(b.at, BONES[b.parent].at))) }; }
  trunk(lean: number, twist: number, tilt: number): this { for (const [n, k] of [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]] as const) this.set(n, xyz(lean * k, twist * k, tilt * k)); return this; }
  arm(s: Side, a: Arm): this {
    const m = s === 'Left' ? 1 : -1, f = (v: V): V => (m > 0 ? v : flip(v)), up = f(unit(sub(ELBOW, SHOULDER))), low = f(unit(sub(WRIST, ELBOW))), hang = Math.atan2(Math.abs(up[0]), -up[1]) / RAD, lift = a.lift ?? 0;
    this.set(`${s}Shoulder`, then(by(Z, m * lift), by(Y, -m * clamp(a.swing, -30, 60) * 0.12)));
    this.set(`${s}Arm`, then(by(X, -a.swing), by(Z, m * (a.out - hang)), by(up, m * a.twist)));
    this.set(`${s}ForeArm`, by(unit(cross(low, Z)), a.elbow)); const hy = f(HAND.y), palm = mul(f(HAND.back), -1), curl = mul(unit(cross(hy, palm)), 1), th = f(HAND.thumb);
    this.set(`${s}Hand`, by(curl, a.hand ?? 0));
    for (const [n, k, wide] of [['Index', 0.9, 3], ['Middle', 1, 0], ['Ring', 1.06, -2], ['Pinky', 1.1, -5]] as const) for (const j of [1, 2, 3]) this.set(`${s}Hand${n}${j}`, then(by(curl, a.fist * k * [74, 96, 62][j - 1]), j === 1 ? by(palm, m * wide * (1 - a.fist)) : ONE));
    this.set(`${s}HandThumb1`, then(by(hy, m * -a.fist * 52), by(curl, a.fist * 20))).set(`${s}HandThumb2`, by(unit(cross(th, palm)), a.fist * -4)).set(`${s}HandThumb3`, by(unit(add(curl, mul(palm, m * -0.9))), a.fist * 38)); return this;
  }
  leg(s: Side, l: Leg): this { const m = s === 'Left' ? 1 : -1; return this.set(`${s}UpLeg`, then(by(X, -l.hip), by(Z, m * (l.out ?? 0)))).set(`${s}Leg`, by(X, l.knee)).set(`${s}Foot`, by(X, -l.foot)).set(`${s}ToeBase`, by(X, -l.toe)); }
  /** Puts a foot on a place: the leg bends as it must, with the knee over the foot. */
  stand(s: Side, at: V, turnOut: number, heel = 0): this {
    const m = s === 'Left' ? 1 : -1, f = (v: V): V => (m > 0 ? v : flip(v)), h = this.world(B[`${s}UpLeg`]).p, a1 = f(sub(KNEE, HIP)), a2 = f(sub(ANKLE, KNEE)), L1 = len(a1), L2 = len(a2), way = sub(at, h), d = Math.min(len(way), (L1 + L2) * 0.9995), u = unit(way), fwd = spin(by(Y, m * turnOut * 0.7), Z), pole = unit(mad(fwd, u, -dot(fwd, u))), c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), k = add(h, add(mul(u, c * L1), mul(pole, Math.sqrt(Math.max(0, 1 - c * c)) * L1))), end = add(h, mul(u, d));
    const thigh = carry(a1, Z, sub(k, h), pole), shin = carry(a2, Z, sub(end, k), pole), foot = then(by(Y, m * turnOut), by(X, heel)), hip = this.world(0).q;
    return this.set(`${s}UpLeg`, then(back(hip), thigh)).set(`${s}Leg`, then(back(thigh), shin)).set(`${s}Foot`, then(back(shin), foot)).set(`${s}ToeBase`, by(X, -heel));
  }
  /** Puts a wrist on a place. `elbow` is where the elbow points to. */
  reach(s: Side, at: V, elbow: V): this {
    const m = s === 'Left' ? 1 : -1, f = (v: V): V => (m > 0 ? v : flip(v)), h = this.world(B[`${s}Arm`]).p, a1 = f(sub(ELBOW, SHOULDER)), a2 = f(sub(WRIST, ELBOW)), L1 = len(a1), L2 = len(a2), way = sub(at, h), d = Math.min(len(way), (L1 + L2) * 0.999), u = unit(way), e = f(elbow), pole = unit(mad(e, u, -dot(e, u))), c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), k = add(h, add(mul(u, c * L1), mul(pole, Math.sqrt(Math.max(0, 1 - c * c)) * L1))), end = add(h, mul(u, d)), minus: V = mul(pole, -1);
    const up = carry(a1, Z, sub(k, h), minus), low = carry(a2, Z, sub(end, k), minus); return this.set(`${s}Arm`, then(back(this.world(B[`${s}Shoulder`]).q), up)).set(`${s}ForeArm`, then(back(up), low));
  }
  /** The two ends of the headband. `droop` lets them hang, `beat` is how hard the wind pulls at them. */
  tails(t: number, droop: number, beat: number, speed: number): this { for (const [n, o] of [['A', 0], ['B', 1.9]] as const) for (const j of [1, 2, 3]) this.set(`Band${n}${j}`, then(by(X, -droop * [0.5, 0.3, 0.2][j - 1] * (n === 'A' ? 1 : 0.7) + Math.sin(TAU * speed * t + o - j * 1.15) * beat * (0.5 + j * 0.3)), by(Y, Math.cos(TAU * speed * t + o * 1.7 - j * 0.95) * beat * 0.8))); return this; }
  /** Where the sole of a foot touches the ground, at its lowest. */
  sole(): number { let y = 9; for (const s of ['Left', 'Right'] as const) { const m = s === 'Left' ? 1 : -1, a = this.world(B[`${s}Foot`]), t = this.world(B[`${s}ToeBase`]), f = (v: V): V => (m > 0 ? v : flip(v)); for (const p of [[0.104, 0, -0.075], [0.115, 0, 0.09]] as V[]) y = Math.min(y, add(a.p, spin(a.q, f(sub(p, ANKLE))))[1]); y = Math.min(y, add(t.p, spin(t.q, f(sub([0.122, 0.012, 0.18], TOE))))[1]); } return y; }
}

// --- The movements ----------------------------------------------------------------------------------------------------------------------
type Moods = Record<string, number>;
function clip(name: string, secs: number, moods: string[], at: (t: number) => { pose: Pose; mood: Moods }): Clip {
  const n = Math.round(secs * 30), t = Array.from({ length: n + 1 }, (_, i) => (i / n) * secs), l = t.map((x) => at(x)), turns: Clip['turns'] = {};
  BONES.forEach((_, i) => { const q = l.map((o) => o.pose.q[i]); for (let k = 1; k < q.length; k++) if (q[k].reduce((s, v, j) => s + v * q[k - 1][j], 0) < 0) q[k] = q[k].map((v) => -v) as Q; const still = q.every((v) => v.every((w, j) => Math.abs(w - q[0][j]) < 1e-6)); turns[i] = still ? { t: [0], q: [q[0]] } : { t, q }; });
  return { name, secs, loop: true, turns, hips: { t, p: l.map((o) => o.pose.hips) }, mood: { t, w: l.map((o) => moods.map((m) => o.mood[m] ?? 0)) } };
}
/** Closed for a tenth of a second at each of these times. */
const blink = (t: number, at: number[]): number => Math.max(0, ...at.map((a) => (t < a ? smooth(a - 0.06, a, t) : 1 - smooth(a + 0.03, a + 0.15, t))));

/** At ease, but awake: the weight on the right leg, the left foot a little ahead, breathing. `k` runs once through the loop. */
export function atEase(k: number, secs: number, still = false): Pose {
  const p = new Pose(), breath = still ? 0 : Math.sin(k * TAU * 2), sway = still ? 0 : Math.sin(k * TAU), t = k * secs;
  p.hips = [-0.021 + sway * 0.006, 0.93 + breath * 0.0012, -0.002]; p.set('Hips', xyz(-1, 5, 3.2 + sway * 0.6));
  p.trunk(1.2 - breath * 0.9, -3.5 + sway * 0.8, -4.4 - sway * 0.8).set('Neck', xyz(1.5 + breath * 0.3, 1.5, 0.8)).set('Head', xyz(-1.4 + breath * 0.3 + sway * 0.4, -3 - sway * 2.2, 1.6 - sway * 0.5));
  p.arm('Left', { swing: -1 + sway * 0.8, out: 12.5 + breath * 0.8, twist: -10, elbow: 17 + breath, hand: 4, fist: 0.34, lift: -3 + breath * 0.9 }).arm('Right', { swing: -4 - sway * 0.8, out: 12 + breath * 0.8, twist: -10, elbow: 21 + breath, hand: 5, fist: 0.38, lift: -4 + breath * 0.9 });
  p.stand('Left', [0.128, 0.0885, 0.038], 13).stand('Right', [-0.102, 0.0885, -0.03], 9); return p.tails(t, 16, still ? 3 : 6, 5 / secs);
}
interface Gait { secs: number; hip: [number, number][]; knee: [number, number][]; foot: [number, number][]; toe: [number, number][]; off: number; lean: number; swing: [number, number]; elbow: [number, number]; twist: number; fist: number; beat: number; rise: number }
function gait(g: Gait): (t: number) => Pose {
  const hip = cycle(g.hip), knee = cycle(g.knee), foot = cycle(g.foot), toe = cycle(g.toe);
  const at = (f: number): Pose => {
    const p = new Pose(), c = Math.cos(TAU * (f - 0.82)), roll = Math.sin(TAU * 2 * (f - 0.02)); void roll;
    // f = 0: the left foot comes down. The left thigh is furthest ahead at 0.8, and with it the right arm.
    p.set('Hips', xyz(g.lean * 0.35, -c * g.twist * 0.55, Math.sin(TAU * (f - 0.1)) * -2.4)).trunk(g.lean * 0.65, c * g.twist * 1.6, Math.sin(TAU * (f - 0.1)) * 3.2).set('Neck', xyz(-g.lean * 0.42, -c * g.twist * 0.5, 0)).set('Head', xyz(-g.lean * 0.42, -c * g.twist * 0.5, 0));
    for (const [s, m, o] of [['Left', 1, 0], ['Right', -1, 0.5]] as const) {
      const q = f + o, front = -Math.cos(TAU * (q - 0.8)), sw = front > 0 ? front * g.swing[0] : front * g.swing[1];
      p.leg(s, { hip: hip(q) + g.lean * 0.35, knee: knee(q), foot: foot(q), toe: toe(q), out: -2.5 });
      p.arm(s, { swing: sw + 4, out: 11 + (front < 0 ? -front * 7 : 0), twist: lerp(-12, -34, clamp(front)), elbow: lerp(g.elbow[1], g.elbow[0], 0.5 + front * 0.5), hand: 6, fist: g.fist, lift: front * 3 }); void m;
    }
    return p.tails(f * g.secs, -4, g.beat, 2 / g.secs);
  };
  // The hips are as high as the leg on the ground carries them; between two steps they fly in a flat arc.
  const need = (f: number): number => { const p = at(f); p.hips = [0, 0, 0]; return -p.sole(); };
  const from = need(g.off), to = need(0.5);
  return (t) => { const f = ((t / g.secs) % 1 + 1) % 1, h = f % 0.5, p = at(f), k = (h - g.off) / (0.5 - g.off), y = k <= 0 ? need(f) : lerp(from, to, k) + 4 * k * (1 - k) * g.rise; p.hips = [Math.cos(TAU * (f - 0.12)) * 0.009, y + 0.002, 0]; return p; };
}
const RUN: Gait = { secs: 0.7, off: 0.31, lean: 8, swing: [30, 40], elbow: [98, 78], twist: 7, fist: 0.72, beat: 8, rise: 0.022,
  hip: [[0, 27], [0.15, 10], [0.31, -15], [0.42, -13], [0.56, 16], [0.7, 42], [0.82, 46], [0.92, 37]], knee: [[0, 14], [0.13, 35], [0.31, 15], [0.42, 46], [0.56, 94], [0.7, 82], [0.84, 38], [0.94, 15]], foot: [[0, 4], [0.14, 13], [0.31, -26], [0.42, -26], [0.58, -8], [0.78, 5], [0.92, 6]], toe: [[0, 4], [0.14, 0], [0.24, 18], [0.31, 22], [0.42, 2], [0.7, 0]] };
const SPRINT: Gait = { secs: 0.5, off: 0.26, lean: 13, swing: [40, 54], elbow: [102, 80], twist: 9, fist: 0.16, beat: 7, rise: 0.028,
  hip: [[0, 32], [0.12, 12], [0.26, -20], [0.36, -20], [0.5, 14], [0.64, 62], [0.76, 74], [0.9, 50]], knee: [[0, 20], [0.1, 34], [0.26, 12], [0.36, 50], [0.5, 120], [0.62, 116], [0.76, 78], [0.9, 28]], foot: [[0, -4], [0.12, 14], [0.26, -30], [0.36, -34], [0.52, -12], [0.72, 6], [0.9, 2]], toe: [[0, 2], [0.12, 4], [0.2, 20], [0.26, 24], [0.36, 2], [0.7, 0]] };
/** Three jumps for joy with both fists in the air. */
function cheer(t: number, secs: number): Pose {
  const p = new Pose(), f = ((t / secs) * 3) % 1, up = f > 0.3 && f < 0.72 ? Math.sin(((f - 0.3) / 0.42) * Math.PI) : 0, crouch = f < 0.3 ? Math.sin((f / 0.3) * Math.PI) * 0.6 + 0.12 * (1 - f / 0.3) : f > 0.72 ? Math.sin(((f - 0.72) / 0.28) * Math.PI) * 0.75 + 0.12 * ((f - 0.72) / 0.28) : 0, side = Math.sin((t / secs) * TAU), pump = Math.sin(f * TAU + 0.5), high = up * 0.135;
  p.hips = [side * 0.012, 0.922 - crouch * 0.085 + high, -crouch * 0.03]; p.set('Hips', xyz(crouch * 9 - up * 4, side * 7, -side * 2)).trunk(crouch * 10 - 9 - up * 4, side * 5, side * 4).set('Neck', xyz(-3 - crouch * 4, 0, 0)).set('Head', xyz(-7 - up * 4 - crouch * 3, side * 6, -side * 4));
  for (const [s, m] of [['Left', 1], ['Right', -1]] as const) p.arm(s, { swing: 14 + pump * 5, out: 118 + pump * 8 + m * side * 5, twist: 18, elbow: 46 - pump * 26, hand: -4, fist: 1, lift: 30 + pump * 3 });
  const tuck = up * 0.06; p.stand('Left', [0.15, 0.0885 + high + tuck * 1.6, 0.02 - tuck * 1.5], 12, up * 34).stand('Right', [-0.15, 0.0885 + high + tuck * 0.5, -0.02 - tuck * 0.5], 12, up * 30); return p.tails(t, 10 - up * 30 + crouch * 10, 9, 6 / secs);
}
/** Out of breath: bent over, the hands on the thighs above the knees, the shoulders going up and down. */
function spent(t: number, secs: number): Pose {
  const p = new Pose(), b = Math.sin((t / secs) * TAU * 2), s_ = Math.sin((t / secs) * TAU); p.hips = [s_ * 0.004, 0.842 + b * 0.004, -0.135]; p.set('Hips', xyz(33 - b * 0.8, 0, s_ * 0.5)).trunk(27 - b * 3.4, 0, 0).set('Neck', xyz(-6 + b * 2, s_ * 2, 0)).set('Head', xyz(-17 + b * 3, s_ * 3, 2));
  for (const s of ['Left', 'Right'] as const) p.arm(s, { swing: 0, out: 0, twist: 0, elbow: 0, hand: 14, fist: 0.3, lift: 6 + b * 3 });
  p.stand('Left', [0.155, 0.0885, 0.02], 14).stand('Right', [-0.155, 0.0885, -0.02], 14);
  for (const [s, m] of [['Left', 1], ['Right', -1]] as const) p.reach(s, add(p.world(B[`${s}Leg`]).p, [m * 0.014, 0.118, -0.004]), [0.75, 0.15, -0.6]); return p.tails(t, 48, 4, 5 / secs);
}
export function moves(moods: string[]): Clip[] {
  const run = gait(RUN), sprint = gait(SPRINT), lively = (t: number): number => noise(t * 1.3, 4);
  return [
    clip('Idle', 6, moods, (t) => ({ pose: atEase(t / 6, 6), mood: { confident: 0.5 + 0.35 * Math.sin((t / 6) * TAU - 1), blink: blink(t, [1.4, 4.1, 4.42]) } })),
    clip('Run', RUN.secs * 2, moods, (t) => ({ pose: run(t), mood: { confident: 0.75, determined: 0.12, blink: blink(t, [0.7]) } })),
    clip('Sprint', SPRINT.secs * 2, moods, (t) => ({ pose: sprint(t), mood: { determined: 1 } })),
    clip('Cheer', 2.1, moods, (t) => ({ pose: cheer(t, 2.1), mood: { happy: 0.94 + 0.06 * lively(0) } })),
    clip('OutOfBreath', 3.2, moods, (t) => ({ pose: spent(t, 3.2), mood: { exhausted: 0.85 + 0.15 * Math.sin((t / 3.2) * TAU * 2), blink: blink(t, [1.1]) * 0.6 } })),
  ];
}

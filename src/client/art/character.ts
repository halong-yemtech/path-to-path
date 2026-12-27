import type { Look } from '../../shared/data/characters';
import { Baker, canvas, shade, type V3 } from './baker';

/**
 * The racers. A small skeleton (hips, knees, shoulders, elbows) is posed with real gait curves, dressed with
 * lofted clothes, hair and gear, and baked into one strip of frames per direction the first time it is seen.
 */
export type Pose = 'walk' | 'run' | 'sprint' | 'stairs' | 'idle' | 'set' | 'think' | 'swim' | 'climb' | 'ride' | 'sit' | 'skate' | 'fight' | 'work' | 'rest' | 'cheer' | 'hurt' | 'fish';
export const POSE_FRAMES: Record<Pose, number> = { walk: 10, run: 12, sprint: 10, stairs: 10, idle: 8, set: 4, think: 8, swim: 10, climb: 8, ride: 8, sit: 2, skate: 8, fight: 10, work: 8, rest: 4, cheer: 8, hurt: 4, fish: 4 };
export const DIRS = 16;
export const CELL_W = 136, CELL_H = 168;
/** Baked larger than shown, so that racers stay sharp when the camera moves in. */
const BAKE = 2.95;
export const SPRITE_SCALE = 0.64;
/** Size of one body unit on screen; vehicles use it to put the rider's hands on the handlebars. */
export const BODY = BAKE * SPRITE_SCALE;
const FOOT_Y = 142;

export const BANDIT_LOOKS: Look[] = [
  { skin: '#c98f62', hair: '#2a2320', hairStyle: 'cap', top: '#5b4a3d', top2: '#a03a2c', legs: '#3a3430', shoes: '#1f1a17', accessory: 'belt', build: 1.12, beard: '#2a2320' },
  { skin: '#e2b48c', hair: '#6b3b20', hairStyle: 'buzz', top: '#6e3b34', top2: '#d9b26a', legs: '#2d3138', shoes: '#1f1a17', accessory: 'wraps', build: 1.05 },
  { skin: '#8d5a3b', hair: '#1c1512', hairStyle: 'tied', top: '#3f4a3a', top2: '#c9b27a', legs: '#33302c', shoes: '#1f1a17', accessory: 'belt', build: 1 },
];

type Cut = { legs: 'shorts' | 'tights' | 'long'; sleeve: 'none' | 'short' | 'long'; trim?: 'stripe' | 'yoke' | 'vest' | 'hood' | 'sash' | 'apron' };
/** Clothes follow from what somebody carries, because that is what tells the characters apart. */
const CUT: Record<Look['accessory'], Cut> = {
  headband: { legs: 'shorts', sleeve: 'none', trim: 'stripe' }, glasses: { legs: 'long', sleeve: 'long', trim: 'hood' }, belt: { legs: 'long', sleeve: 'none', trim: 'sash' }, goggles: { legs: 'tights', sleeve: 'none', trim: 'stripe' },
  visor: { legs: 'long', sleeve: 'long', trim: 'yoke' }, rope: { legs: 'long', sleeve: 'short', trim: 'vest' }, wrench: { legs: 'long', sleeve: 'short', trim: 'apron' }, pack: { legs: 'shorts', sleeve: 'short', trim: 'vest' },
  shades: { legs: 'tights', sleeve: 'short', trim: 'stripe' }, ribbon: { legs: 'tights', sleeve: 'none', trim: 'sash' }, wraps: { legs: 'long', sleeve: 'none', trim: 'sash' }, case: { legs: 'long', sleeve: 'long', trim: 'yoke' },
  dice: { legs: 'long', sleeve: 'short', trim: 'vest' }, cross: { legs: 'long', sleeve: 'short', trim: 'yoke' }, medal: { legs: 'shorts', sleeve: 'short', trim: 'stripe' },
};

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const THIGH = 8.3, SHANK = 8.5, UPPER = 6.5, FORE = 6.3, SOLE = 1.5;
/** Middle joint of a two-part limb reaching from a to b, bent towards `pole`. */
function bend(a: V3, b: V3, l1: number, l2: number, pole: V3): V3 {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.max(0.01, Math.hypot(...d)), r = Math.min(n, (l1 + l2) * 0.999), m = (r * r + l1 * l1 - l2 * l2) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - m * m));
  const e: V3 = [d[0] / n, d[1] / n, d[2] / n], k = pole[0] * e[0] + pole[1] * e[1] + pole[2] * e[2], q: V3 = [pole[0] - e[0] * k, pole[1] - e[1] * k, pole[2] - e[2] * k], w = Math.hypot(...q) || 1;
  return [a[0] + e[0] * m + (q[0] / w) * h, a[1] + e[1] * m + (q[1] / w) * h, a[2] + e[2] * m + (q[2] / w) * h];
}

interface Leg { hip: V3; knee: V3; foot: V3; toe: number }
interface Arm { shoulder: V3; elbow: V3; hand: V3 }
interface Skeleton { hip: V3; chest: V3; head: V3; legs: Leg[]; arms: Arm[]; twist: number; sway: number; mouth: 'calm' | 'open' | 'smile' | 'grit'; eyes: 'open' | 'shut'; look: number }

/** Gait curves: how far the thigh swings, how much the knee folds, how high the body flies. */
const GAIT: Partial<Record<Pose, { swing: number; ahead: number; knee: number; fold: number; fly: number; arm: number; elbow: number; lean: number; twist: number }>> = {
  walk: { swing: 0.46, ahead: 0.06, knee: 0.1, fold: 0.78, fly: 0, arm: 0.42, elbow: 0.4, lean: 0.04, twist: 0.1 },
  run: { swing: 0.72, ahead: 0.14, knee: 0.28, fold: 1.42, fly: 1.7, arm: 0.72, elbow: 1.62, lean: 0.17, twist: 0.2 },
  sprint: { swing: 0.98, ahead: 0.2, knee: 0.26, fold: 1.86, fly: 2.6, arm: 1.02, elbow: 1.5, lean: 0.32, twist: 0.27 },
  stairs: { swing: 0.6, ahead: 0.46, knee: 0.46, fold: 1.2, fly: 0.4, arm: 0.62, elbow: 1.3, lean: 0.2, twist: 0.15 },
};

function skeleton(pose: Pose, f: number, w: number): Skeleton {
  const n = POSE_FRAMES[pose], ph = (f / n) * Math.PI * 2, S = Math.sin(ph), C = Math.cos(ph), hw = 2.5 * w, sw = 5.3 * w, sides = [-1, 1];
  const legs: Leg[] = [], arms: Arm[] = [];
  let hip: V3 = [0, 0, SOLE + THIGH + SHANK - 0.3], lean = 0.02, twist = 0, mouth: Skeleton['mouth'] = 'calm', eyes: Skeleton['eyes'] = 'open', look = 0, side = 0;
  const torso = (up: number): V3 => [hip[0] + Math.sin(lean) * up, hip[1] + side * up * 0.1, hip[2] + Math.cos(lean) * up];
  const shoulder = (s: number): V3 => add(torso(10.7), [Math.sin(-twist) * s * sw * -1, s * sw * Math.cos(twist), 0]);
  const stand = (s: number, x: number, y: number, z = SOLE): void => { const h = add(hip, [0, s * hw, 0]), t: V3 = [x, y, z]; legs.push({ hip: h, knee: bend(h, t, THIGH, SHANK, [1, s * 0.25, 0.1]), foot: t, toe: 0 }); };
  const reach = (s: number, t: V3, pole: V3 = [-0.4, s * 0.8, -0.7]): void => { const a = shoulder(s); arms.push({ shoulder: a, elbow: bend(a, t, UPPER, FORE, pole), hand: t }); };
  const G = GAIT[pose];

  if (G) {
    // Phase 0 is the moment the right foot lands ahead of the body.
    const leg = (s: number) => { const p = ph + (s > 0 ? 0 : Math.PI), th = G.ahead + G.swing * Math.cos(p), sw2 = Math.max(0, -Math.sin(p - 0.3)), kn = G.knee + G.fold * sw2 ** 1.25 + 0.16 * Math.max(0, Math.sin(p * 2)) , sh = th - kn; return { s, th, sh }; };
    const both = sides.map(leg), low = Math.min(...both.map((q) => -Math.cos(q.th) * THIGH - Math.cos(q.sh) * SHANK - Math.max(0, -Math.sin(q.sh)) * 1.2));
    lean = G.lean; twist = G.twist * C; hip = [-Math.sin(lean) * 3, 0, SOLE - low + G.fly * Math.max(0, Math.sin(ph * 2 - 1.1))];
    for (const { s, th, sh } of both) { const h = add(hip, [Math.sin(twist) * s * hw, s * hw * 0.92, 0]), k: V3 = [h[0] + Math.sin(th) * THIGH, h[1], h[2] - Math.cos(th) * THIGH], t: V3 = [k[0] + Math.sin(sh) * SHANK, k[1] - s * 0.35, k[2] - Math.cos(sh) * SHANK]; legs.push({ hip: h, knee: k, foot: t, toe: Math.max(-1.2, Math.min(0.35, sh * 0.85)) }); }
    for (const s of sides) { const a = shoulder(s), q = -s * C * G.arm - 0.12 + lean * 0.4, e: V3 = [a[0] + Math.sin(q) * UPPER, a[1] + s * 1.3, a[2] - Math.cos(q) * UPPER], b = q + G.elbow * (1 + 0.16 * Math.sin(q)); arms.push({ shoulder: a, elbow: e, hand: [e[0] + Math.sin(b) * FORE, e[1] - s * (pose === 'walk' ? 0.4 : 2.2), e[2] - Math.cos(b) * FORE] }); }
    if (pose === 'sprint') mouth = 'grit'; else if (pose === 'run') mouth = f % 6 < 3 ? 'open' : 'calm';
  } else if (pose === 'climb') {
    hip = [1.4, 0, 15.6 + Math.abs(S) * 1.2]; lean = 0.2; twist = 0.16 * S;
    for (const s of sides) { const a = s * S; stand(s, 5.6, s * (hw + 1.5), 5.2 + a * 3.4); reach(s, [8, s * (sw - 0.6), 37.5 - a * 4], [-0.2, s, -0.6]); }
    mouth = 'grit';
  } else if (pose === 'swim') {
    hip = [-9.5, 0, -1.2]; lean = 1.3; twist = 0.42 * S;
    for (const s of sides) { const k = Math.sin(ph * 3 + (s > 0 ? 0 : 3.14)) * 1.2, h = add(hip, [0, s * hw * 0.8, 0]); legs.push({ hip: h, knee: add(h, [-7.6, 0, k * 0.5]), foot: add(h, [-15.6, 0, -k]), toe: -1.4 }); const p = ph + (s > 0 ? 0 : Math.PI), a = shoulder(s), q: V3 = [a[0] + 1.5 + Math.cos(p) * 9.6, a[1] + s * (1 + Math.max(0, Math.sin(p)) * 1.8), a[2] - 0.6 + Math.sin(p) * 7.6]; arms.push({ shoulder: a, elbow: bend(a, q, UPPER, FORE, [0, s * 0.7, 1]), hand: q }); }
    look = 0.24 * S; mouth = S > 0.3 ? 'open' : 'calm';
  } else if (pose === 'ride') {
    // The numbers are the pedals, saddle and handlebar of the bicycle in body units.
    hip = [-4.4, 0, 18.4]; lean = 0.62;
    for (const s of sides) { const p = ph + (s > 0 ? 0 : Math.PI), t: V3 = [-0.4 + Math.cos(p) * 3.4, s * 2.6, 6.7 + Math.sin(p) * 3.4 + 0.8], h = add(hip, [0, s * hw * 0.8, 0]); legs.push({ hip: h, knee: bend(h, t, THIGH, SHANK, [1, s * 0.12, 0.6]), foot: t, toe: -0.12 }); reach(s, [7, s * 4.2, 18.8], [-0.5, s * 0.7, -0.4]); }
  } else if (pose === 'sit') {
    hip = [-5, 0, 14.4 + S * 0.15]; lean = 0.26;
    for (const s of sides) { const t: V3 = [1.6, s * 4.4, 5.4], h = add(hip, [0, s * hw, 0]); legs.push({ hip: h, knee: bend(h, t, THIGH, SHANK, [1, s * 0.4, 0.5]), foot: t, toe: 0 }); reach(s, [7, s * 4.8, 18.6], [-0.6, s, -0.4]); }
  } else if (pose === 'skate') {
    const push = Math.max(0, S); hip = [-0.6, 0, 18.2 - push * 1.3]; lean = 0.2; twist = 0.5;
    stand(1, 3.4, 1, 4.6); stand(-1, -2.4 - push * 8 + Math.max(0, C) * 3 * push, -2.4 - push * 1.4, 4.6 - push * 3); for (const s of sides) reach(s, add(shoulder(s), [s * 3 * C, s * 6.4, -5.2 + push * 2]), [-0.2, s * 0.2, -1]);
  } else if (pose === 'fight') {
    // Two jabs, a straight and a step back
    const jab = [0, 0.6, 1, 0.35, 0, 0, 0, 0, 0, 0][f] ?? 0, cross = [0, 0, 0, 0, 0.3, 1, 0.8, 0.2, 0, 0][f] ?? 0, step = Math.sin(ph * 2) * 0.5;
    hip = [cross * 1.6 + jab * 0.8, 0, 15.6 + step * 0.6]; lean = 0.1 + cross * 0.14; twist = 0.34 - cross * 0.8 + jab * 0.12; mouth = 'grit';
    stand(-1, 4.6 + jab, -3.4); stand(1, -4.8 + cross * 1.4, 3.6, SOLE + cross * 0.4);
    const c = torso(9); reach(-1, [c[0] + 5.2 + jab * 6.4, -2.4 + jab * 1.6, c[2] + 2.4 + jab * 0.6]); reach(1, [c[0] + 4 + cross * 8.4, 3 - cross * 2.6, c[2] + 1.6 + cross * 1.2]);
  } else if (pose === 'work') {
    const hit = Math.max(0, S); hip = [-1, 0, 11.4]; lean = 0.62; mouth = hit > 0.7 ? 'grit' : 'calm';
    stand(1, 3.8, 3.4); const h = add(hip, [0, -hw, 0]), t: V3 = [-6.4, -2.6, SOLE + 0.8]; legs.push({ hip: h, knee: [1.4, -2.8, SOLE + 0.6], foot: t, toe: -1.1 });
    reach(-1, [9.4, -2.4, 7.6]); reach(1, [9 - hit * 3.4, 3, 10.4 + hit * 9.4]);
  } else if (pose === 'rest') {
    hip = [-2.4, 0, 3.6]; lean = -0.1 + S * 0.02; eyes = f < 2 ? 'open' : 'shut'; look = -0.1;
    for (const s of sides) { const t: V3 = [8.4 + s * 0.8, s * (hw + 1.4), SOLE], h = add(hip, [0, s * hw, 0]); legs.push({ hip: h, knee: bend(h, t, THIGH, SHANK, [0.1, s * 0.3, 1]), foot: t, toe: 0.2 }); reach(s, [4.6, s * (hw + 0.6), 8.8 + S * 0.2], [-0.5, s, -0.6]); }
  } else if (pose === 'cheer') {
    const up = Math.max(0, S); hip = [0, 0, SOLE + THIGH + SHANK - 1.4 + up * 5]; mouth = 'smile'; eyes = up > 0.5 ? 'shut' : 'open';
    for (const s of sides) { stand(s, -up * 2.4, s * (hw + 0.8), SOLE + up * 5.6); const a = shoulder(s); reach(s, [a[0] + 1, a[1] + s * (6.2 + C * 1.6), a[2] + 10.6], [0, s, -0.4]); }
  } else if (pose === 'hurt') {
    side = S * 2.4; hip = [-0.6, S * 0.8, 15.2]; lean = -0.16 + C * 0.05; mouth = 'open'; eyes = 'shut';
    for (const s of sides) { stand(s, s * 2, s * (hw + 1.8)); reach(s, add(shoulder(s), [2.4, s * 3.6, -8.4 + S * s])); }
  } else if (pose === 'set') {
    // On your marks: weight on the front foot, one arm ahead
    const b = Math.sin(ph) * 0.35; hip = [-0.4, 0, 14 + b]; lean = 0.52; twist = 0.3; look = 0.1;
    stand(-1, 5.4, -hw * 0.9); const h = add(hip, [0, hw * 0.9, 0]), t: V3 = [-9.4, hw * 0.9, SOLE + 1.7]; legs.push({ hip: h, knee: bend(h, t, THIGH, SHANK, [1, 0, 0.2]), foot: t, toe: -0.9 });
    reach(1, add(shoulder(1), [6.6, -1.4, -6 + b])); reach(-1, add(shoulder(-1), [-6.6, -1, -4 + b]));
  } else {
    const br = S * 0.28; hip = [0, br * 0.5, SOLE + THIGH + SHANK - 0.5 + br * 0.2]; lean = 0.03; look = pose === 'idle' ? [0, 0, 0.3, 0.42, 0.3, 0, -0.26, -0.2][f] : -0.06; eyes = f === 5 ? 'shut' : 'open';
    for (const s of sides) stand(s, s * 0.7, s * (hw + 0.7));
    if (pose === 'think') { const c = torso(8.4); reach(-1, [c[0] + 4.4, 1.6, c[2] - 1.4]); reach(1, [c[0] + 4.7, 0.9, c[2] + 6.2 + br * 0.4], [0.2, 0.9, -1]); }
    else if (pose === 'fish') { const c = torso(6); reach(-1, [c[0] + 6.2, -1.6, c[2] + br]); reach(1, [c[0] + 4.2, 1.4, c[2] - 1.4 + br]); }
    else for (const s of sides) reach(s, add(shoulder(s), [0.8, s * 2, -11.8 + br]), [-1, s * 0.6, 0]);
  }
  const chest = torso(11.6), up = lean * 0.45, head: V3 = pose === 'swim' ? add(chest, [5.6, -S * 0.8, 3.4]) : [chest[0] + Math.sin(up) * 6.6, chest[1], chest[2] + Math.cos(up) * 6.9];
  return { hip, chest, head, legs, arms, twist, sway: -S, mouth, eyes, look };
}

function legsOf(b: Baker, L: Look, K: Skeleton, wear: Cut): void {
  const w = Math.sqrt(L.build), long = wear.legs !== 'shorts', tight = wear.legs === 'tights', cloth = long ? L.legs : L.skin;
  for (const q of K.legs) {
    b.limb(q.hip, q.knee, 2.75 * w, (tight ? 1.8 : 2.05) * w, long ? L.legs : L.skin);
    if (!long) { const m = 0.62; b.limb(q.hip, [q.hip[0] + (q.knee[0] - q.hip[0]) * m, q.hip[1] + (q.knee[1] - q.hip[1]) * m, q.hip[2] + (q.knee[2] - q.hip[2]) * m], 2.95 * w, 2.85 * w, L.legs, 0.12); }
    b.limb(q.knee, q.foot, (tight ? 1.75 : long ? 2 : 1.75) * w, long && !tight ? 1.75 : 1.2, cloth);
    if (!long) b.limb([q.foot[0] + (q.knee[0] - q.foot[0]) * 0.34, q.foot[1] + (q.knee[1] - q.foot[1]) * 0.34, q.foot[2] + (q.knee[2] - q.foot[2]) * 0.34], q.foot, 1.42, 1.35, '#f6f2e6', 0.1);
    // Shoe: a coloured upper on a white sole that bends with the step
    const c = Math.cos(q.toe), s = Math.sin(q.toe), at = (x: number, z: number): V3 => [q.foot[0] + x * c + z * -s * -1, q.foot[1], q.foot[2] + x * s + z * c];
    b.limb(at(-0.9, -0.95), at(3.1, -1), 1.05, 0.85, '#efe9da', -0.05); b.limb(at(-0.7, -0.1), at(2.5, -0.35), 1.6, 1.15, L.shoes, 0.05);
  }
}

function torsoOf(b: Baker, L: Look, K: Skeleton, wear: Cut, num: number | null, prone: boolean): void {
  const w = L.build, slim = w < 0.98, at = (t: number, dx = 0): V3 => [K.hip[0] + (K.chest[0] - K.hip[0]) * t + dx, K.hip[1] + (K.chest[1] - K.hip[1]) * t, K.hip[2] + (K.chest[2] - K.hip[2]) * t];
  if (prone) { b.limb(at(0), at(0.55), 3.4 * w, 3.6 * w, L.legs).limb(at(0.4), at(1), 3.7 * w, 4 * w, L.top, 0.2); return; }
  // Shorts or trousers, then the shirt from hem to collar
  b.loft([{ at: at(-0.13), rx: 2.6 * w, ry: 3.7 * w }, { at: at(0.02), rx: 3.35 * w, ry: 4.35 * w }, { at: at(0.2), rx: 3.05 * w, ry: 3.85 * w }], L.legs, -0.35);
  b.loft([{ at: at(0.1), rx: 3.2 * w, ry: (slim ? 3.8 : 4.1) * w }, { at: at(0.36), rx: 3 * w, ry: (slim ? 3.6 : 4.2) * w }, { at: at(0.72, 0.35), rx: 3.7 * w, ry: 4.9 * w }, { at: at(0.98), rx: 3 * w, ry: 5.1 * w }, { at: at(1.12), rx: 1.9, ry: 2.5 }], L.top);
  b.limb(at(1.04), [K.head[0] - 0.4, K.head[1], K.head[2] - 4.4], 1.75, 1.7, shadeHex(L.skin, -0.14), 0.4);
  const lean: V3 = [(K.chest[0] - K.hip[0]) / 11.6, 0, (K.chest[2] - K.hip[2]) / 11.6], down: V3 = [-lean[0], 0, -lean[2]], ct = Math.cos(K.twist), st = Math.sin(K.twist);
  const right: V3 = [st, -ct, 0], left: V3 = [-st, ct, 0], front = (t: number, k = 3.75): V3 => at(t, k * w * ct), rear = (t: number, k = -3.75): V3 => at(t, k * w * ct), sideAt = (s: number, t: number): V3 => { const p = at(t); return [p[0] + st * s * 4.6 * w, p[1] + s * 4.7 * w, p[2]]; };
  const line = (g: CanvasRenderingContext2D, c: string, lw: number, p: number[]) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i], p[i + 1]); else g.moveTo(p[i], p[i + 1]); g.stroke(); };
  const each = (draw: (g: CanvasRenderingContext2D, face: number) => void, bias: number) => { b.decal(front(0.62), right, down, (g) => draw(g, 1), bias + 3); b.decal(rear(0.62), left, down, (g) => draw(g, -1), bias + 3); };
  if (wear.trim === 'stripe') { for (const s of [-1, 1]) b.decal(sideAt(s, 0.62), [s, 0, 0], down, (g) => { g.fillStyle = L.top2; g.beginPath(); g.moveTo(-0.9, -4.2); g.lineTo(0.9, -4.2); g.lineTo(0.55, 5.4); g.lineTo(-0.55, 5.4); g.fill(); }, 3.4); }
  if (wear.trim === 'yoke') each((g) => { g.fillStyle = L.top2; g.beginPath(); g.moveTo(-4.4 * w, -4.9); g.lineTo(4.4 * w, -4.9); g.lineTo(4.4 * w, -2.7); g.quadraticCurveTo(0, -1.2, -4.4 * w, -2.7); g.fill(); }, 0.1);
  if (wear.trim === 'vest') each((g, f) => { if (f > 0) { for (const s of [-1, 1]) { g.fillStyle = L.top2; g.beginPath(); g.moveTo(s * 4.5 * w, -4.8); g.lineTo(s * 1.9, -4.8); g.lineTo(s * 1.1, 5.2); g.lineTo(s * 3.9 * w, 5.2); g.fill(); } line(g, 'rgba(30,24,30,.45)', 0.3, [-1.9, -4.8, -1.1, 5.2]); line(g, 'rgba(30,24,30,.45)', 0.3, [1.9, -4.8, 1.1, 5.2]); } else { g.fillStyle = L.top2; g.beginPath(); g.roundRect(-4 * w, -4.8, 8 * w, 10, 1.4); g.fill(); } }, 0.1);
  if (wear.trim === 'apron') each((g, f) => { g.fillStyle = L.legs; if (f > 0) { g.beginPath(); g.roundRect(-2.7, -2.6, 5.4, 8, 0.8); g.fill(); g.fillStyle = L.top2; g.beginPath(); g.arc(-2, -2, 0.55, 0, 7); g.arc(2, -2, 0.55, 0, 7); g.fill(); } line(g, L.legs, 1.2, [-2.4, -2.4, -3, -5]); line(g, L.legs, 1.2, [2.4, -2.4, 3, -5]); }, 0.1);
  if (wear.trim === 'sash') b.loft([{ at: at(0.1), rx: 3.5 * w, ry: 4.4 * w }, { at: at(0.24), rx: 3.25 * w, ry: 4.15 * w }], L.top2, 0.5);
  if (wear.trim === 'hood') b.loft([{ at: at(0.96, -1.6), rx: 2.4, ry: 3.6 }, { at: at(1.12, -1.2), rx: 2.6, ry: 3.4 }], L.top2, 0.2);
  // Race number, pinned on chest and back
  if (num !== null) each((g, f) => { if (f < 0 && L.accessory === 'pack') return; g.fillStyle = 'rgba(30,24,34,.4)'; g.beginPath(); g.roundRect(-3.1, -2.4, 6.3, 5.5, 0.5); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(-3.1, -2.6, 6.2, 5.4, 0.5); g.fill(); g.fillStyle = shadeHex(L.top, -0.1); g.fillRect(-3.1, -2.6, 6.2, 1.1); g.fillStyle = '#1b1a26'; g.font = '700 4.4px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 0, 0.85); }, 0.4);
}

function armsOf(b: Baker, L: Look, K: Skeleton, wear: Cut, pose: Pose): void {
  const w = Math.sqrt(L.build), glove = L.accessory === 'wraps' || L.accessory === 'visor' ? (L.accessory === 'wraps' ? L.top2 : '#26262e') : L.skin;
  for (const [i, q] of K.arms.entries()) {
    const sleeve = wear.sleeve;
    b.limb(q.shoulder, q.elbow, 2.15 * w, 1.6 * w, sleeve === 'none' ? L.skin : L.top, 0.2);
    if (sleeve === 'short') b.limb([q.shoulder[0] + (q.elbow[0] - q.shoulder[0]) * 0.72, q.shoulder[1] + (q.elbow[1] - q.shoulder[1]) * 0.72, q.shoulder[2] + (q.elbow[2] - q.shoulder[2]) * 0.72], q.elbow, 1.55 * w, 1.5 * w, L.skin, 0.25);
    b.limb(q.elbow, q.hand, 1.55 * w, 1.15, sleeve === 'long' ? L.top : L.accessory === 'wraps' ? '#f2efe6' : L.skin, 0.3);
    b.ball(q.hand, 1.6, glove, 0.6);
    const cuff = (t: number): V3 => [q.hand[0] * t + q.elbow[0] * (1 - t), q.hand[1] * t + q.elbow[1] * (1 - t), q.hand[2] * t + q.elbow[2] * (1 - t)];
    if (L.wrists) { b.limb(cuff(0.56), cuff(0.8), 1.62, 1.5, L.wrists, 0.5); if (i === 0) b.ball(add(cuff(0.46), [0.3, -0.9, 0.5]), 0.85, '#3b4658', 0.8); }
    else if (i === 0 && pose !== 'swim' && L.accessory !== 'wraps' && L.accessory !== 'case') { const m: V3 = [q.hand[0] * 0.78 + q.elbow[0] * 0.22, q.hand[1] * 0.78 + q.elbow[1] * 0.22, q.hand[2] * 0.78 + q.elbow[2] * 0.22]; b.ball(m, 1.42, '#262a36', 0.5); }
  }
}

function headOf(b: Baker, L: Look, K: Skeleton, pose: Pose): void {
  const H = K.head, R = 6.1, c = Math.cos(K.look), s = Math.sin(K.look), on = (az: number, el: number): V3 => { const a = az + K.look; return [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)]; };
  const at = (x: number, y: number, z: number): V3 => [H[0] + x * c - y * s, H[1] + x * s + y * c, H[2] + z];
  b.ball(H, R, L.skin);
  // A chin makes it a head instead of a ball
  b.limb(at(1.2, 0, -2.2), at(2.1, 0, -3.5), 4.3, 2.9, L.skin, 0.05);
  for (const q of [-1, 1]) if (!['helmet', 'long', 'bob'].includes(L.hairStyle)) b.ball(at(-0.4, q * 5.9, -0.6), 1.35, shadeHex(L.skin, -0.06), 0.1);
  if (L.beard) b.cap(at(1.5, 0, -1.9), 5.1, on(0, -0.75), (a) => 0.98 + Math.sin(a * 5) * 0.03, L.beard, 0.35);
  const brow = L.hairStyle === 'bald' || L.hairStyle === 'swim' ? '#4a3527' : shadeHex(L.hair, -0.3), strain = K.mouth === 'grit';
  if (pose !== 'climb') {
    for (const q of [-1, 1]) {
      b.feature(H, R, on(q * 0.44, -0.06), 1.3, (g) => {
        if (K.eyes === 'shut') { g.strokeStyle = '#231d2a'; g.lineWidth = 0.55; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1.2, 0); g.quadraticCurveTo(0, 0.9, 1.2, 0); g.stroke(); return; }
        g.fillStyle = '#fffdf6'; g.beginPath(); g.ellipse(0, 0, 1.3, strain ? 1.25 : 1.6, 0, 0, 7); g.fill(); g.fillStyle = '#1f1826'; g.beginPath(); g.ellipse(-q * 0.18, 0.12, 0.84, strain ? 0.95 : 1.12, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-0.34, -0.34, 0.3, 0, 7); g.fill();
        g.strokeStyle = '#231d2a'; g.lineWidth = 0.42; g.beginPath(); g.ellipse(0, 0, 1.36, strain ? 1.3 : 1.66, 0, 3.3, 6.12); g.stroke();
      });
      b.feature(H, R, on(q * 0.46, strain ? 0.24 : 0.32), 1.35, (g) => { g.strokeStyle = brow; g.lineWidth = 0.72; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1.45, q * (strain ? -0.55 : 0.12)); g.quadraticCurveTo(0, -0.45, 1.45, q * (strain ? 0.55 : -0.12)); g.stroke(); });
      b.feature(H, R, on(q * 0.72, -0.42), 1.25, (g) => { g.fillStyle = 'rgba(255,96,84,.2)'; g.beginPath(); g.ellipse(0, 0, 1.3, 0.85, 0, 0, 7); g.fill(); });
    }
    b.feature(at(0.8, 0, -0.9), R, on(0, -0.62), 1.4, (g) => {
      g.lineCap = 'round'; g.strokeStyle = '#4b1f26'; g.lineWidth = 0.5;
      if (K.mouth === 'open') { g.fillStyle = '#6e2230'; g.beginPath(); g.ellipse(0, 0, 1.05, 0.95, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(-0.7, -0.8, 1.4, 0.4); }
      else if (K.mouth === 'smile') { g.fillStyle = '#6e2230'; g.beginPath(); g.moveTo(-1.8, -0.5); g.quadraticCurveTo(0, 2.4, 1.8, -0.5); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(-1.3, -0.5, 2.6, 0.55); }
      else if (K.mouth === 'grit') { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-1.3, -0.45, 2.6, 0.95, 0.35); g.fill(); g.lineWidth = 0.34; g.stroke(); g.beginPath(); g.moveTo(-1.2, 0); g.lineTo(1.2, 0); g.stroke(); }
      else { g.beginPath(); g.moveTo(-1.15, -0.1); g.quadraticCurveTo(0.1, 0.65, 1.2, -0.25); g.stroke(); }
    });
    b.ball(at(R + 0.15, 0, -1.3), 0.95, shadeHex(L.skin, -0.05), 1.3);
  }
  hairOf(b, L, K, H, at, on);
}

function hairOf(b: Baker, L: Look, K: Skeleton, H: V3, at: (x: number, y: number, z: number) => V3, on: (az: number, el: number) => V3): void {
  const h = L.hair, back = on(3.14, 0.62), crown = on(3.14, 1.15), q = K.sway;
  /** Hair as a shell over the skull with an uneven hair line in front. */
  const shell = (r = 6.75, open = 1.5, wave = 0.07) => { b.cap(H, r, back, (a) => open + Math.sin(a * 7) * wave, h, -0.6, true); b.cap(H, r, crown, (a) => open - 0.28 + Math.sin(a * 6 + 1) * wave, h, 0.9); };
  const shine = (el = 0.95, az = 2.2) => b.feature(H, 6.8, on(az, el), 1.6, (g) => { g.strokeStyle = 'rgba(255,250,230,.34)'; g.lineWidth = 0.8; g.lineCap = 'round'; g.beginPath(); g.arc(0, 1, 2.4, 3.6, 5.6); g.stroke(); });
  const lock = (a: V3, c: V3, ra: number, rb: number, bias = 0) => b.limb(a, c, ra, rb, h, bias);
  switch (L.hairStyle) {
    case 'bald': b.feature(H, 6.2, on(2.6, 1.1), 1.4, (g) => { g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(0, 0, 1.6, 1, 0, 0, 7); g.fill(); }); break;
    case 'short': shell(6.75, 1.46, 0.09); for (const y of [-3, -0.6, 2]) lock(at(1, y, 5.8), at(4.6, y * 1.1 + 0.8, 4.6), 1.5, 0.5, 1.2); shine(); break;
    case 'buzz': shell(6.35, 1.4, 0.02); break;
    case 'bob': shell(6.95, 1.52, 0.03); for (const y of [-1, 1]) lock(at(0.2, y * 5.6, 2), at(1, y * 5.5, -4.2), 2.4, 1.8, 0.5); lock(at(-4, 0, 0), at(-4.4, 0, -4.4), 4.8, 4, -0.5); lock(at(3.4, -3, 5.2), at(5, 2.8, 3.9), 1.6, 1.1, 1.5); shine(); break;
    case 'swim': b.cap(H, 6.7, on(3.14, 1.25), 1.5, h, 0.8, true); b.feature(H, 6.8, on(1.57, 1.2), 1.4, (g) => { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-3, 0.6); g.quadraticCurveTo(0, -0.8, 3, 0.6); g.stroke(); }); break;
    case 'pony': { shell(6.75, 1.46, 0.04); const r = at(-6.8, 0, 3), m = at(-9.6, q * 1.4, 0.4 + Math.abs(q)), t = at(-10.4, q * 3, -4.4 + Math.abs(q) * 1.6); b.ball(r, 1.5, L.top2, 0.2); lock(r, m, 1.7, 2.2, -0.2); lock(m, t, 2.2, 0.7, -0.3); lock(at(3, -2.6, 5.4), at(5.2, 1.4, 4), 1.4, 0.7, 1.4); shine(); break; }
    case 'bun': shell(6.7, 1.46, 0.02); b.ball(at(-3.4, 0, 7.4), 3.1, h, 0.4); shine(); break;
    case 'long': shell(6.95, 1.5, 0.04); for (const y of [-1, 1]) lock(at(-1.6, y * 5.2, 1.4), at(-3.4 - Math.abs(q), y * 4.9 + q, -9.4), 2.7, 1.6, -0.2); lock(at(-4.4, 0, 1), at(-5.6 - Math.abs(q), q * 1.4, -10), 4.4, 3, -0.6); shine(); break;
    case 'curly': shell(6.5, 1.46, 0.08); for (const [x, y, z] of [[-1.6, 0, 7], [0.6, -3.6, 6], [0.6, 3.6, 6], [-4.6, -3, 4.6], [-4.6, 3, 4.6], [3, 0, 6.4], [-6, 0, 1.6], [-2.4, -6, 2], [-2.4, 6, 2], [3.6, -3, 5], [3.6, 3, 5], [-5, -3, -1.6], [-5, 3, -1.6]]) b.ball(at(x, y, z), 2.5, h, 0.5); break;
    case 'tied': shell(6.75, 1.46, 0.03); b.ball(at(-7, 0, 1.4), 2.5, h); b.ball(at(-5.6, 0, 1.8), 1.7, L.top2, 0.2); shine(); break;
    case 'wavy': shell(6.9, 1.48, 0.12); lock(at(-2.6, 3.4, 5.6), at(3.6, 0.4, 5.9), 2.2, 1.5, 1.2); lock(at(1.6, 2.4, 6), at(5, -2.8, 4.2), 2, 0.8, 1.45); lock(at(-3, -1.4, 6), at(2.4, -3.4, 5.4), 2, 0.9, 1.2); shine(); break;
    // Long locks that the wind blows back and to one side, each row over the next
    case 'windswept': {
      shell(6.55, 1.44, 0.06); for (const y of [-1, 1]) { lock(at(-2.6, y * 4.9, 2.4), at(-7.7, y * 5.2 + 0.7, 2.6 + q * 0.4), 1.5, 0.15, -0.2); lock(at(-3.8, y * 3.2, -1), at(-6.9, y * 3.9 + 0.4, -4), 1.6, 0.15, -0.4); lock(at(1.4, y * 5.7, 1.4), at(0.8, y * 5.9, -1.9), 0.9, 0.2, 0.6); }
      lock(at(-4.6, 0, -0.8), at(-6.8, 0.5, -4.8), 1.8, 0.15, -0.5); for (const y of [-2.6, 1.4]) lock(at(-3.4, y, 4.6), at(-8.8, y * 1.2 + 1.2, 4.9 + q * 0.5), 1.9, 0.1, 0.2);
      for (const [y, up, end] of [[-4.2, 5.6, -4.6], [-1.6, 7.2, -6], [1.2, 7.7, -5.2], [3.8, 6.4, -4]]) { const m = at(1.9, y * 1.02 + 0.4, up); lock(at(4.7 - Math.abs(y) * 0.36, y, 3.8), m, 1.35, 1.75, 1.3); lock(m, at(end, y * 1.1 + 2.1, up + 1.1 + q * 0.4), 1.75, 0.1, 1.1); }
      shine(1.15, 2.6); break;
    }
    case 'cap': shell(6.4, 1.3, 0.02); b.cap(H, 6.95, on(3.14, 1.42), 1.32, L.top2, 1.2, true); b.loft([{ at: at(6.2, 0, 2.7), rx: 3.4, ry: 4.4 }, { at: at(6, 0, 3.3), rx: 3.2, ry: 4.2 }], shadeHex(L.top2, -0.12), 1.7); b.ball(at(0, 0, 7), 0.8, shadeHex(L.top2, -0.2), 1.6); break;
    case 'explorer': shell(6.4, 1.3, 0.02); b.loft([{ at: at(0, 0, 3.2), rx: 9.4, ry: 9.8 }, { at: at(0, 0, 3.8), rx: 9.2, ry: 9.6 }], L.top2, 0.9).loft([{ at: at(-0.2, 0, 3.9), rx: 6.2, ry: 6.4 }, { at: at(-0.2, 0, 5), rx: 6.1, ry: 6.3 }], L.shoes, 1.5).loft([{ at: at(-0.2, 0, 5), rx: 6, ry: 6.2 }, { at: at(-0.2, 0, 8), rx: 4.8, ry: 5 }, { at: at(-0.2, 0, 9), rx: 2.8, ry: 3 }], L.top2, 2); break;
    case 'helmet': b.cap(H, 7.7, on(3.14, 0.5), 1.56, L.top, -1.4, true); b.cap(H, 7.5, on(3.14, 1.2), 1.42, L.top, 1.1, true); b.feature(H, 7.5, on(3.14, 1.3), 1.6, (g) => { g.fillStyle = L.top2; g.beginPath(); g.roundRect(-3.4, -0.9, 6.8, 1.8, 0.6); g.fill(); }); b.cap(at(0.4, 0, 0.4), 7.3, on(0, 0.42), (a) => 1 / Math.hypot(Math.cos(a) / 1.02, Math.sin(a) / 0.46), '#33476b', 1.6, true); b.feature(H, 7.4, on(0.35, 0.5), 1.9, (g) => { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 0.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-1.4, 0); g.lineTo(1.4, -0.3); g.stroke(); }); break;
    case 'cycle': shell(6.4, 1.35, 0.02); b.cap(at(-0.3, 0, 0.6), 7.4, on(3.14, 1.32), 1.3, L.top2, 1.2, true); for (const y of [-3, 0, 3]) b.limb(at(-6, y * 0.8, 4.8), at(3, y, 7), 0.75, 0.6, L.top, 2.2); break;
  }
}

function gearOf(b: Baker, L: Look, K: Skeleton, pose: Pose): void {
  const H = K.head, w = L.build, c = Math.cos(K.look), s = Math.sin(K.look), at = (x: number, y: number, z: number): V3 => [H[0] + x * c - y * s, H[1] + x * s + y * c, H[2] + z], on = (az: number, el: number): V3 => [Math.cos(az + K.look) * Math.cos(el), Math.sin(az + K.look) * Math.cos(el), Math.sin(el)];
  const T = (t: number, x: number, y: number): V3 => [K.hip[0] + (K.chest[0] - K.hip[0]) * t + x, K.hip[1] + (K.chest[1] - K.hip[1]) * t + y, K.hip[2] + (K.chest[2] - K.hip[2]) * t];
  const dry = pose !== 'swim';
  switch (L.accessory) {
    case 'headband': b.band(H, Array.from({ length: 33 }, (_, i): V3 => at(Math.cos(i * 0.1964 + 3.14) * 6.7, Math.sin(i * 0.1964 + 3.14) * 6.7, 2.9 - Math.cos(i * 0.1964) * 0.5)), 1.9, L.band ?? L.top2, 1.5);
      if (L.band) { const fast = pose === 'sprint' || pose === 'run' || pose === 'ride' || pose === 'skate' ? 1 : 0.35, z = (k: number): number => 2.8 - k * (1 - fast) * 1.1; for (const [y, d] of [[0.9, 0], [-0.7, 1.4]]) { const m1 = at(-8.8, y * 1.6 + K.sway * 0.9, z(2.6) + 0.7 - d), m2 = at(-11.2 - fast * 1.4, y * 2 - K.sway, z(5) - 0.5 - d * 1.2), m3 = at(-13 - fast * 2.6, y * 2.2 + K.sway * 1.1, z(7) + 0.6 - d * 1.5); b.limb(at(-6.2, y, 2.8), m1, 0.5, 0.62, L.band, 0.1).limb(m1, m2, 0.62, 0.68, L.band, 0.1).limb(m2, m3, 0.68, 0.6, L.band, 0.1); } break; }
      b.limb(at(-6, 1, 2.8), at(-9.6, 2 + K.sway, 0.4), 0.9, 0.6, L.top2).limb(at(-6, -1, 2.8), at(-9, -1.6 + K.sway, -1), 0.9, 0.6, L.top2); break;
    case 'glasses': for (const y of [-1, 1]) b.feature(H, 6.5, on(y * 0.44, -0.04), 1.7, (g) => { g.strokeStyle = '#3a2f6b'; g.lineWidth = 0.5; g.fillStyle = 'rgba(214,238,255,.22)'; g.beginPath(); g.roundRect(-2, -1.9, 4, 3.8, 1.3); g.fill(); g.stroke(); }); break;
    case 'goggles': for (const y of [-1, 1]) b.feature(H, 6.9, on(y * 0.46, 0.52), 1.7, (g) => { g.fillStyle = '#ffd34d'; g.strokeStyle = '#1f2330'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0, 0, 2, 1.35, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-0.6, -0.4, 0.7, 0.35, 0, 0, 7); g.fill(); }); break;
    case 'shades': b.cap(H, 6.5, on(0, -0.02), (a) => 1 / Math.hypot(Math.cos(a) / 0.9, Math.sin(a) / 0.25), '#232838', 1.75, true); for (const y of [-1, 1]) b.feature(H, 6.6, on(y * 0.42, 0.04), 1.8, (g) => { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 0.45; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.9, 0); g.lineTo(0.7, -0.3); g.stroke(); }); break;
    case 'belt': b.loft([{ at: T(0.06, 0, 0), rx: 3.7 * w, ry: 4.6 * w }, { at: T(0.2, 0, 0), rx: 3.6 * w, ry: 4.5 * w }], shadeHex(L.shoes, 0.18), 0.9); b.ball(T(0.13, 3.7 * w, 0), 1, L.top2, 2); break;
    case 'rope': if (dry) b.limb(T(0.98, 1.4, -4.4), T(0.5, 4 * w, 0), 0.75, 0.75, '#e9c06a', 3.6).limb(T(0.5, 4 * w, 0), T(0.12, 2.4, 4.4), 0.75, 0.75, '#e9c06a', 3.6).limb(T(0.98, -1.4, -4.4), T(0.5, -3.8 * w, 0), 0.75, 0.75, '#d6ab55', 0.6).limb(T(0.5, -3.8 * w, 0), T(0.12, -1.8, 4.4), 0.75, 0.75, '#d6ab55', 0.6); break;
    case 'wrench': b.limb(T(-0.06, -1.4, 4.7 * w), T(0.26, -0.6, 5.1 * w), 0.65, 0.65, '#c9d2dc', 0.6); b.ball(T(0.28, -0.5, 5.1 * w), 1.2, '#c9d2dc', 0.6); break;
    case 'pack': if (dry) { b.loft([{ at: T(0.12, -6, 0), rx: 2.6, ry: 4.2 }, { at: T(0.5, -6.6, 0), rx: 3.2, ry: 4.6 }, { at: T(0.94, -5.8, 0), rx: 2.6, ry: 4 }], L.shoes, -0.2); b.limb(T(1.06, -5.8, -4.2), T(1.06, -5.8, 4.2), 1.7, 1.7, L.top2, -0.1); b.limb(T(0.4, -9.2, -1.8), T(0.4, -9.2, 1.8), 1.3, 1.3, shadeHex(L.shoes, 0.16), 0.1); for (const y of [-1, 1]) b.limb(T(1.04, 0.4, y * 3.2), T(0.5, 3.4, y * 3.2), 0.6, 0.6, shadeHex(L.shoes, -0.1), 3.4); } break;
    case 'ribbon': b.limb(at(-6, 0, 5.4), at(-7, 3, 6), 0.5, 1.15, L.top2, 0.5).limb(at(-6, 0, 5.4), at(-7, -3, 6), 0.5, 1.15, L.top2, 0.5).limb(at(-6.2, 0.4, 5), at(-8.6, 1.6 + K.sway, 1.4), 0.7, 0.5, L.top2, 0.2); break;
    case 'case': if (dry && !['ride', 'sit', 'climb'].includes(pose)) { const h = K.arms[1].hand; b.box([h[0], h[1] + 0.4, h[2] - 6.4], [7.4, 2.4, 5.2], '#7a4b23', { bias: 0.4 }); } break;
    case 'dice': b.box(T(-0.1, -1, 4.9 * w), [2.6, 2.6, 2.6], '#ffffff', { bias: 0.6 }); break;
    case 'cross': if (dry) b.decal(T(0.78, 3.8 * w, 2.6), [0, -1, 0], [0, 0, -1], (g) => { g.fillStyle = '#e5383b'; g.fillRect(-0.45, -1.4, 0.9, 2.8); g.fillRect(-1.4, -0.45, 2.8, 0.9); }, 4); break;
    case 'medal': if (dry) { b.limb(T(1, 2, -1.8), T(0.7, 4 * w, 0), 0.4, 0.4, '#d8434e', 3.5).limb(T(1, 2, 1.8), T(0.7, 4 * w, 0), 0.4, 0.4, '#d8434e', 3.5); b.ball(T(0.64, 4.2 * w, 0), 1.15, '#ffd25a', 3.8); } break;
    default:
  }
  const hand = K.arms[1]?.hand;
  if (pose === 'work') b.limb(add(hand, [-1, 0, -1]), add(hand, [3.6, 0, 3.4]), 0.65, 0.65, '#8b6b45', 0.7).limb(add(hand, [2.4, 0, 4.8]), add(hand, [4.9, 0, 2.2]), 1.25, 1.25, '#9aa3ad', 0.9);
  if (pose === 'fish') b.limb(add(hand, [-2, 0, -1]), add(hand, [20, 0, 15]), 0.55, 0.22, '#5b3b22', 0.8);
}

/** One strip of frames for one direction. */
export function bakeCharacter(L: Look, pose: Pose, dir: number, num: number | null): HTMLCanvasElement {
  const n = POSE_FRAMES[pose], [c, g] = canvas(CELL_W * n, CELL_H), yaw = (dir / DIRS) * Math.PI * 2, wear = CUT[L.accessory];
  for (let f = 0; f < n; f++) {
    g.save();
    g.beginPath(); g.rect(f * CELL_W, 0, CELL_W, CELL_H); g.clip();
    const K = skeleton(pose, f, L.build), baker = () => new Baker(g, f * CELL_W + CELL_W / 2, FOOT_Y, BAKE, yaw);
    if (pose === 'swim') {
      // What is under water first, washed over with the colour of the lake; head and arms above it
      const under = baker(); legsOf(under, L, K, { ...wear, legs: 'shorts' }); torsoOf(under, L, K, wear, null, true); under.render(1.4);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(58,146,184,.6)'; g.fillRect(f * CELL_W, 0, CELL_W, CELL_H); g.globalCompositeOperation = 'source-over';
      const over = baker(); armsOf(over, L, K, { ...wear, sleeve: 'none' }, pose); headOf(over, L, K, pose); gearOf(over, L, K, pose); over.render(2.1);
      const [hx, hy] = over.project([K.head[0], K.head[1], K.head[2] - 5.4]); g.strokeStyle = 'rgba(240,252,255,.8)'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(hx, hy + 2, 21, 7, 0, 0.15, 2.9); g.stroke();
    } else {
      const b = baker(); legsOf(b, L, K, wear); torsoOf(b, L, K, wear, num, false); armsOf(b, L, K, wear, pose); headOf(b, L, K, pose); gearOf(b, L, K, pose); b.render(2.1);
      if (pose === 'hurt') for (let k = 0; k < 3; k++) { const a = (k / 3 + f / n / 3) * 6.283, [x, y] = b.project([K.head[0], K.head[1], K.head[2] + 9.4]); g.save(); g.translate(x + Math.cos(a) * 22, y + Math.sin(a) * 7); g.fillStyle = '#ffd34d'; g.strokeStyle = '#7a4b12'; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.2 : 5.2; g.lineTo(Math.sin(i * 0.6283) * r, -Math.cos(i * 0.6283) * r); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
    }
    g.restore();
  }
  return c;
}
const cached = new Map<string, string>();
/** Darker or lighter version of a colour, again as a hex value. */
function shadeHex(h: string, k: number): string {
  const key = h + k; let v = cached.get(key);
  if (!v) { const m = shade(h, k).match(/\d+/g)!.map(Number); cached.set(key, (v = `#${((1 << 24) | (m[0] << 16) | (m[1] << 8) | m[2]).toString(16).slice(1)}`)); }
  return v;
}
/** Vertical anchor of the feet inside a cell, 0..1. */
export const FOOT = FOOT_Y / CELL_H;

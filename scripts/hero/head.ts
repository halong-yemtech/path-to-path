/** The head: a sculpted face whose eyelids and lips are laid in rings around their openings, so that they can move. */
import { add, ball, bell, box, carve, clamp, cross, dot, egg, eggOn, fbm, frames, grad, inward, lerp, limb, mad, melt, mirror, mixV, mul, noise, normals, outward, part, pose, sheet, smooth, sub, tube, unit, way, type Dab, type Field, type Part, type Spot, type V } from './core';
import { B } from './rig';

/** What a face can do. Everything is 0 at rest. Lengths are metres, the rest are shares. */
export interface Mood {
  smile: number; /** Extra on the left side of the face. */ smirk: number; open: number; wide: number; jaw: number; round: number; press: number; sneer: number;
  browIn: number; browMid: number; browOut: number; pinch: number; lid: number; low: number; cheek: number; frown: number; puff: number;
}
const REST: Mood = { smile: 0.12, smirk: 0.1, open: 0, wide: 0, jaw: 0, round: 0, press: 0, sneer: 0, browIn: 0, browMid: 0, browOut: 0, pinch: 0, lid: 1, low: 0, cheek: 0, frown: 0, puff: 0 };
export const MOODS: Record<string, Partial<Mood>> = {
  confident: { smile: 0.66, smirk: 0.3, open: 0.0068, wide: 0.0036, browOut: 0.0015, browIn: -0.0008, browMid: 0.001, lid: 0.9, low: 0.16, cheek: 0.42 },
  happy: { smile: 1, smirk: 0, open: 0.0135, wide: 0.0075, jaw: 0.009, browIn: 0.003, browMid: 0.0045, browOut: 0.003, lid: 0.86, low: 0.42, cheek: 1 },
  determined: { smile: -0.18, smirk: 0, press: 0.55, wide: 0.0015, browIn: -0.0075, browMid: -0.0035, browOut: 0.002, pinch: 0.0045, lid: 0.72, low: 0.26, frown: 0.6 },
  exhausted: { smile: -0.42, smirk: 0, open: 0.0105, jaw: 0.013, wide: -0.003, round: 0.4, browIn: 0.0075, browMid: 0.001, browOut: -0.0045, pinch: 0.002, lid: 0.5, low: 0.05, frown: 0.22 },
  angry: { smile: -0.62, smirk: 0, open: 0.0085, jaw: 0.004, wide: 0.0045, sneer: 1, browIn: -0.0105, browMid: -0.004, browOut: 0.005, pinch: 0.0065, lid: 0.84, low: 0.3, frown: 1, cheek: 0.22 },
  surprised: { smile: -0.02, smirk: 0, open: 0.0165, jaw: 0.017, wide: -0.009, round: 1, browIn: 0.0115, browMid: 0.014, browOut: 0.0095, lid: 1.32, low: -0.12 },
  blink: { lid: 0, low: 0.1 },
};
const moodOf = (m: Partial<Mood>): Mood => ({ ...REST, ...m });

// --- Bones of the face ----------------------------------------------------------------------------------------------
export const EYE: V = [0.0437, 1.6315, 0.0716], ER = 0.0355;
const MOUTH_Y = 1.54;
/** The skull alone, which hair and headband lie on. */
export const skull: Field = (p) => melt(egg(p, [0, 1.683, -0.016], [0.1065, 0.1045, 0.1225]), egg(p, [0, 1.654, 0.02], [0.1, 0.096, 0.0985]), 0.05);
function face(E: Mood): Field {
  const j = E.jaw, up = E.cheek * 0.0042;
  return (q) => {
    const s = q[0] >= 0 ? 1 : -1, p: V = [Math.abs(q[0]), q[1], q[2]], smile = clamp(E.smile + (s > 0 ? E.smirk : 0), 0, 1.3);
    let d = skull(p);
    d = melt(d, egg(p, [0, 1.596, 0.026], [0.085, 0.096, 0.0845]), 0.045);
    // Jaw: from the angle under the ear to a square chin with a hint of a cleft
    d = melt(d, limb(p, [0.059, 1.5495 - j * 0.35, 0.002], [0.0215, 1.5045 - j, 0.0675], 0.0238, 0.0222), 0.042);
    d = melt(d, egg(p, [0.009, 1.5015 - j, 0.0845 - j * 0.3], [0.0205, 0.0185, 0.0195]), 0.028);
    d += 0.0006 * (1 - smooth(0, 0.007, way(p, [0, 1.505 - j, 0.105], [0, 1.492 - j, 0.105])));
    // Cheekbones, a slight hollow under them, and the soft front of the cheeks
    d = melt(d, eggOn(p, [0.0655, 1.603 + up, 0.0585], [0.62, 0.42, -0.62], [0.0185, 0.031, 0.021]), 0.036);
    d = carve(d, eggOn(p, [0.1015, 1.556, 0.072], [0.5, 0.85, -0.2], [0.0055, 0.024, 0.014]), 0.046);
    d = melt(d, egg(p, [0.0485, 1.579 + up * 1.7, 0.0795], [0.0245 + 0.003 * E.cheek, 0.0225, 0.0185 + 0.004 * E.cheek + E.puff * 0.004]), 0.027);
    // Brow ridge and the orbits below it
    d = melt(d, limb(p, [0.016, 1.6675 + E.browIn * 0.35, 0.1025], [0.068, 1.6735 + E.browOut * 0.35, 0.0725], 0.0125, 0.012), 0.024);
    d = carve(d, egg(p, [0.0455, 1.6325, 0.1265], [0.0365, 0.0245, 0.0235]), 0.022);
    d = carve(d, egg(p, [0.0185, 1.636, 0.1275], [0.0095, 0.014, 0.0135]), 0.015);
    // Nose: a straight bridge, a round tip, and wings
    d = melt(d, limb(p, [0, 1.6565, 0.0985], [0, 1.6015, 0.1262], 0.0083, 0.0098), 0.015);
    d = melt(d, egg(p, [0, 1.5935, 0.1298], [0.0109, 0.0106, 0.0118]), 0.012);
    d = melt(d, egg(p, [0.0128 + E.sneer * 0.0016, 1.5882 + E.sneer * 0.0014, 0.1162], [0.0079, 0.008, 0.0102]), 0.0085);
    d = carve(d, eggOn(p, [0.0068, 1.5795, 0.1265], [0.3, 0.55, -0.55], [0.0036, 0.0078, 0.0046]), 0.0036);
    d += 0.0011 * (1 - smooth(0, 0.0062, way(p, [0.0225, 1.5945, 0.1075], [0.0212, 1.5795, 0.1095])));
    // Around the mouth
    d = melt(d, egg(p, [0, 1.543 - j * 0.3, 0.0855], [0.0385, 0.029, 0.0265]), 0.028);
    d += 0.0016 * (1 - smooth(0, 0.0062, way(p, [0, 1.5765, 0.1225], [0, 1.557, 0.1205])));
    d += 0.0026 * (1 - smooth(0, 0.014, way(p, [0, 1.5165 - j * 0.8, 0.112], [0.0125, 1.5175 - j * 0.8, 0.1075])));
    // Folds that only a moving face shows
    if (smile > 0.1) d += (0.0002 + 0.0019 * (smile - 0.1)) * (1 - smooth(0.0005, 0.0125, way(p, [0.0255, 1.587, 0.1055], [0.053 + E.wide, 1.557, 0.0905])));
    if (E.sneer > 0) d += 0.0022 * E.sneer * (1 - smooth(0.0005, 0.01, way(p, [0.0215, 1.594, 0.108], [0.0395, 1.5555, 0.099])));
    if (E.frown > 0) { d += 0.0022 * E.frown * (1 - smooth(0.0004, 0.0062, way(p, [0.0068, 1.6655, 0.115], [0.0078, 1.683, 0.114]))); d = melt(d, egg(p, [0.0145, 1.671, 0.1045], [0.007, 0.006, 0.005 * E.frown + 0.001]), 0.011); }
    return d;
  };
}
const NECK: V[] = [[0, 1.33, -0.028], [0, 1.4, -0.028], [0, 1.47, -0.026], [0, 1.585, -0.026]];
const throat: Field = (q) => {
  const p: V = [Math.abs(q[0]), q[1], q[2]];
  let d = limb(p, NECK[0], [0, 1.56, -0.02], 0.0565, 0.0545);
  d = melt(d, limb(p, [0.066, 1.565, -0.022], [0.0125, 1.374, 0.0315], 0.0135, 0.0105), 0.017);
  d = melt(d, egg(p, [0, 1.452, 0.0365], [0.0105, 0.0145, 0.0085]), 0.014);
  d = melt(d, limb(p, [0.018, 1.59, -0.066], [0.026, 1.46, -0.056], 0.026, 0.025), 0.04); d = melt(d, limb(p, [0.032, 1.465, -0.052], [0.1, 1.35, -0.046], 0.018, 0.026), 0.04);
  return d;
};
export { throat };

// --- Openings ------------------------------------------------------------------------------------------------------------
/** The line of the lids, seen from the middle of the eye: angles to the side and up. t = -1 is the corner at the nose. */
function lidLine(a: number, E: Mood): [number, number] {
  const c = Math.cos(a), s = Math.sin(a), t = c, x = t * (t > 0 ? 0.765 : 0.63), base = -0.055 + 0.085 * t;
  const up = 0.465 * E.lid * Math.max(0, 1 - Math.abs(t + 0.06) ** 2.5 * 0.94) ** 0.86, low = 0.31 * (1 - E.low) * Math.max(0, 1 - Math.abs(t - 0.1) ** 2.6 * 0.86) ** 0.95;
  const k = Math.abs(s) < 0.0001 ? 0 : 1, edge = Math.min(1, Math.abs(s) * 2.6) * k, slant = E.browIn < 0 ? E.browIn * 9 * (1 - t) : 0;
  const shut = Math.min(0, E.lid - 0.25) * 0.5;
  return [x, base + (s >= 0 ? edge * Math.max(0.006 + shut * 0.4 - (E.lid < 0.05 ? 0.2 * (1 - t * t) : 0), up + slant * (1 - t * t)) : -edge * low)];
}
const outAxis: V = unit([0.1, -0.015, 1]);
const eyeDir = (x: number, y: number): V => { const f = outAxis, r = unit(cross([0, 1, 0], f)), u = cross(f, r); return unit(add(add(mul(r, Math.sin(x) * Math.cos(y)), mul(u, Math.sin(y))), mul(f, Math.cos(x) * Math.cos(y)))); };
/** Reach of the lids: towards the temple, towards the nose, up and down. */
const RIM = { out: 1.07, nose: 0.75, up: 0.86 };
/** How far the lids reach over the face: 0 at the rim, 1 at the middle. */
const inEye = (p: V): number => { const d = unit(sub([Math.abs(p[0]), p[1], p[2]], EYE)), f = outAxis, r = unit(cross([0, 1, 0], f)), u = cross(f, r); if (dot(d, f) < 0) return 9; const y = Math.asin(clamp(dot(d, u), -1, 1)), x = Math.atan2(dot(d, r), dot(d, f)); return Math.hypot(x / (x > 0 ? RIM.out : RIM.nose), y / RIM.up); };
const NE = 80, ME = 32;
function lids(E: Mood, F: Field) {
  const at = (u: number, v: number): V => {
    const a = u * Math.PI * 2, [x0, y0] = lidLine(a, E), x1 = Math.cos(a) * (Math.cos(a) > 0 ? RIM.out : RIM.nose), y1 = Math.sin(a) * RIM.up, roll = clamp(v / 0.16), k = clamp((v - 0.16) / 0.84);
    const e = k ** 1.15, d = eyeDir(lerp(x0, x1, e), lerp(y0, y1, e)), top = Math.sin(a) > 0 ? 1 : 0.55;
    const lid = ER + 0.0002 + 0.0021 * Math.sin((roll * Math.PI) / 2) + 0.0009 * top * Math.sin(Math.min(1, k * 3) * Math.PI), far = outward(F, EYE, d, 0.09);
    // The fold above the eye, deeper when the brow comes down on it
    const fold = Math.sin(a) > 0 ? bell(k, 0.4, 0.17) * 0.0024 * Math.sin(a) ** 0.5 : bell(k, 0.42, 0.2) * 0.0007;
    const r = lerp(lid, Math.max(far, lid + 0.0004 * k), smooth(0.2, 0.86, k)) + 0.0009 * smooth(0.3, 0.7, k) - 0.0012 * smooth(0.92, 1, k) - fold * (1 - smooth(0.7, 1, k));
    if (k > 0.78) { const p = mad(EYE, d, r), n = grad(F, p), e = 0.0007 * (1 - smooth(0.86, 1, k)) - 0.0004 * smooth(0.9, 1, k); return mad(p, n, (e - F(p)) * smooth(0.78, 0.9, k)); }
    return mad(EYE, d, roll < 1 ? lerp(ER - 0.0016, lid, Math.sin((roll * Math.PI) / 2)) : Math.max(r, ER + 0.0019));
  };
  return at;
}
/** The line of the lips. Returns the edge, x and y, of the upper or lower lip where they meet. */
function lipLine(a: number, E: Mood): [number, number] {
  const c = Math.cos(a), s = Math.sin(a), smile = E.smile + (c > 0 ? E.smirk : 0), w = 0.0332 + E.wide + 0.0042 * clamp(smile, 0, 1) - 0.0035 * E.round, x = c * w, t = Math.abs(c);
  const corner = (0.0112 * smile + (E.smirk > 0.2 && c > 0 ? 0.0006 : 0)) * t ** 2.1 - 0.0012 * clamp(smile, 0, 1) * (1 - t), bow = 0.0011 * bell(t, 0.3, 0.32) - 0.0007 * bell(t, 0, 0.18), gap = Math.sqrt(Math.max(0, 1 - t ** (2.2 + E.round * 0.2)));
  const up = E.open * 0.36 * gap + E.sneer * 0.0042 * bell(t, 0.52, 0.5), low = E.open * 0.64 * gap + E.jaw * 0.55 * gap;
  return [x, MOUTH_Y + corner + (s >= 0 ? up - (E.open ? 0 : 0) - bow * (1 - clamp(E.open * 150)) * 0.8 : -low - bow * (1 - clamp(E.open * 150)) * 0.8)];
}
const LIPS: [number, number] = [0.0545, 0.0285];
const inLips = (p: V, E: Mood): number => (p[2] < 0.05 ? 9 : Math.hypot(p[0] / (LIPS[0] + E.wide), (p[1] - MOUTH_Y + E.jaw * 0.35) / (LIPS[1] + E.jaw * 0.45)));
const NM = 72, MM = 24;
function lips(E: Mood, F: Field) {
  const front = (x: number, y: number): number => 0.18 - inward(F, [x, y, 0.18], [0, 0, -1], 0.17);
  return (u: number, v: number): V => {
    const a = u * Math.PI * 2, [x0, y0] = lipLine(a, E), c = Math.cos(a), s = Math.sin(a), upper = s >= 0;
    const X = c * (LIPS[0] + E.wide), Y = MOUTH_Y - E.jaw * 0.35 + s * (LIPS[1] + E.jaw * 0.45);
    if (v < 0.2) { const k = 1 - v / 0.2, q = Math.sin((k * Math.PI) / 2), z = front(x0, y0); return [x0 * (1 - 0.1 * q), y0 + (upper ? 1 : -1) * 0.0034 * q * Math.sqrt(Math.max(0, 1 - c * c)), z - 0.0012 - 0.0105 * k ** 1.3 + lipBody(0.0, upper, c, E)]; }
    const k = (v - 0.2) / 0.8, e = k ** 1.3, x = lerp(x0, X, e), y = lerp(y0, Y, e), z = front(x, y);
    return [x, y, z + 0.0008 * smooth(0.5, 0.8, k) - 0.0011 * smooth(0.93, 1, k) - 0.0012 * (1 - smooth(0, 0.12, k)) + lipBody(k, upper, c, E)];
  };
}
/** Where the red of the lips ends, on the way from the opening (0) to the rim (1). */
const redEnd = (upper: boolean, c: number): number => (upper ? 0.375 + 0.035 * bell(Math.abs(c), 0.27, 0.25) - 0.03 * bell(c, 0, 0.12) : 0.44) * (1 - 0.72 * Math.abs(c) ** 3.2);
function lipBody(k: number, upper: boolean, c: number, E: Mood): number {
  const end = redEnd(upper, c), t = clamp(k / end), full = Math.sqrt(Math.max(0, 1 - Math.abs(c) ** 2.6)), thick = (upper ? 0.0037 : 0.0056) * (1 - 0.45 * E.press) + E.round * 0.0022;
  const b = Math.sin(Math.min(1, t ** 0.8) * Math.PI * 0.94) ** 0.8 * thick * full, ridge = bell(k, end, 0.07) * 0.0006 * full;
  return (k >= end * 1.06 ? 0 : b) + ridge;
}

// --- The parts ----------------------------------------------------------------------------------------------------------------
const NU = 136, NV = 116, MIDDLE: V = [0, 1.622, 0.008];
/** `far` notes for every point how far it is from the middle of the mouth: 1 is where the ring of the lips ends. */
const headAt = (E: Mood, F: Field, far?: number[], edge?: number[]) => (u: number, v: number): V => {
  const x = u * 2 - 1, th = Math.PI * (0.44 * x + 0.56 * x ** 3), el = lerp(1.54, -1.27, 0.62 * v + 0.38 * (0.5 - 0.5 * Math.cos(Math.PI * clamp(v)))), d: V = [Math.sin(th) * Math.cos(el), Math.sin(el), Math.cos(th) * Math.cos(el)], t = outward(F, MIDDLE, d, 0.24), p = mad(MIDDLE, d, t), eye = inEye(p), lip = inLips(p, E); far?.push(lip); edge?.push(eye);
  // Under the lids and the lips the skin steps back: a little where they begin, and out of the way behind the openings
  const q = mad(MIDDLE, d, t - 0.0014 * smooth(1.01, 0.93, eye) - 0.0009 * smooth(1, 0.92, lip) - 0.03 * smooth(0.86, 0.69, eye)); return [q[0], q[1], q[2] - 0.09 * smooth(0.78, 0.69, lip)];
};
const REDS: V = [0.62, 0.275, 0.225];
export const SKIN: V = [0.79, 0.525, 0.365];
/** Colour of the skin at a place. Everything is measured in linear light later, these are the colours a painter would pick. */
export function skinTone(p: V, n: V, ao: number, warm = 0): Dab {
  const f = fbm(p[0] * 55, p[1] * 55, p[2] * 55, 3) - 0.5, fine = noise(p[0] * 900, p[1] * 900, p[2] * 900) - 0.5, k = 1 + f * 0.075 + fine * 0.016;
  let c: V = mul(SKIN, k); c = mixV(c, [0.73, 0.36, 0.25], clamp(warm)); c = mixV(c, mul([0.62, 0.32, 0.22], 1), (1 - smooth(0.12, 0.72, ao)) * 0.42);
  const under = clamp(-n[1]) * 0.07; c = mixV(c, [0.6, 0.38, 0.28], under);
  return { c, rough: 0.55 + f * 0.1 + fine * 0.05, h: fine * 0.00006 };
}
/** The skin that lies behind the lips belongs to the mouth. */
const headPaint = (far: number[]) => (s: Spot): Dab => {
  const o = facePaint(s), x = s.u * NU, y = s.v * NV, i = Math.min(NU - 1, Math.floor(x)), j = Math.min(NV - 1, Math.floor(y)), a = j * (NU + 1) + i, q = lerp(lerp(far[a], far[a + 1], x - i), lerp(far[a + NU + 1], far[a + NU + 2], x - i), y - j);
  o.c = mixV(o.c, [0.075, 0.02, 0.018], smooth(0.76, 0.7, q)); return o;
};
function facePaint(s: Spot): Dab {
  const x = Math.abs(s.p[0]), [, y, z] = s.p, front = smooth(0.03, 0.08, z);
  let warm = 0.36 * Math.exp(-(((x - 0.054) / 0.023) ** 2) - ((y - 1.588) / 0.017) ** 2) * front + 0.4 * Math.exp(-((x / 0.015) ** 2) - ((y - 1.59) / 0.012) ** 2) * front + 0.2 * Math.exp(-((x / 0.03) ** 2) - ((y - 1.496) / 0.014) ** 2) * front;
  if (y > 1.6 && x > 0.09) warm += 0.12;
  const o = skinTone(s.p, s.n, s.ao, warm), beard = smooth(1.575, 1.552, y) * smooth(1.468, 1.49, y) * smooth(-0.005, 0.03, z) * (1 - bell(x, 0, 0.017) * bell(y, 1.565, 0.016) * 0.6), dots = noise(x * 1500, y * 1500, z * 1500);
  o.c = mixV(o.c, [0.42, 0.33, 0.3], beard * (0.13 + 0.1 * smooth(0.5, 0.9, dots)));
  o.c = mixV(o.c, [0.87, 0.62, 0.45], 0.25 * Math.exp(-((x / 0.05) ** 2) - ((y - 1.69) / 0.018) ** 2) * front); o.rough -= 0.07 * Math.exp(-((x / 0.012) ** 2) - ((y - 1.6) / 0.03) ** 2) * front; return o;
}
function lidPaint(s: Spot): Dab {
  const o = facePaint(s), k = clamp((s.v - 0.16) / 0.84), top = Math.sin(s.u * Math.PI * 2);
  if (s.v < 0.13) return { c: mixV([0.72, 0.4, 0.33], [0.2, 0.09, 0.07], top > 0.1 ? 0.75 : 0.2), rough: 0.34 };
  o.c = mixV(o.c, [0.6, 0.34, 0.26], (1 - smooth(0, 0.55, k)) * (top > 0 ? 0.36 : 0.26)); o.c = mixV(o.c, [0.3, 0.15, 0.11], (1 - smooth(0, 0.08, k)) * (top > 0 ? 0.65 : 0.22)); return o;
}
function lipPaint(s: Spot): Dab {
  const o = facePaint(s), c = Math.cos(s.u * Math.PI * 2), upper = Math.sin(s.u * Math.PI * 2) >= 0, k = (s.v - 0.2) / 0.8, end = redEnd(upper, c), red = 1 - smooth(end * 0.86, end * 1.1, k), lines = noise(c * 46, 3, upper ? 1 : 7) - 0.5;
  if (s.v < 0.17) return { c: [0.33, 0.1, 0.09], rough: 0.4 };
  o.c = mixV(o.c, mul(upper ? mul(REDS, 0.9) : [0.69, 0.335, 0.275], 1 + lines * 0.12), red * 0.8); o.c = mixV(o.c, [0.35, 0.12, 0.1], (1 - smooth(0, 0.09, k)) * 0.75);
  o.rough = lerp(o.rough, 0.34, red); o.h = (o.h ?? 0) + lines * 0.00016 * red * smooth(0.05, 0.2, k); return o;
}
/** An ear: a bowl with a rolled rim, and a lobe. */
const earAxis = { o: [0.1015, 1.625, -0.017] as V, out: unit([0.9, 0.06, 0.3]) as V, up: unit([0.04, 0.97, -0.17]) as V };
const ear: Field = (p) => {
  const f = unit(cross(earAxis.up, earAxis.out)), u = cross(earAxis.out, f), d = sub(p, earAxis.o), x = -dot(d, f), y = dot(d, u), z = dot(d, earAxis.out), wide = 0.0205 + 0.0045 * smooth(-0.025, 0.02, y);
  // x runs towards the back of the head
  let q = egg([x, y, z], [0.001, 0.003, 0], [wide, 0.034, 0.0095]);
  q = carve(q, egg([x, y, z], [-0.002, 0.006, 0.0118], [wide * 0.72, 0.0225, 0.0098]), 0.004);
  q = melt(q, limb([x, y, z], [-0.006, 0.0165, 0.0028], [0.0085, 0.0025, 0.0036], 0.0026, 0.0028), 0.005); q = melt(q, limb([x, y, z], [0.0085, 0.0025, 0.0036], [0.003, -0.0135, 0.0036], 0.0028, 0.0026), 0.005);
  q = melt(q, egg([x, y, z], [-0.0155, -0.0045, 0.0055], [0.0042, 0.0072, 0.0036]), 0.005);
  return melt(q, egg([x, y, z], [-0.0035, -0.0295, 0.0022], [0.0095, 0.0095, 0.0052]), 0.009);
};
const browAt = (E: Mood, F: Field) => {
  const inn: V = [0.0162 - E.pinch, 1.6655 + E.browIn, 0], mid: V = [0.0485 - E.pinch * 0.6, 1.677 + E.browMid * 0.85 + E.browIn * 0.1, 0], out: V = [0.0785, 1.6695 + E.browOut, 0], ctl = (a: number, b: number, c: number, t: number): number => { const m = 2 * b - (a + c) / 2; return a * (1 - t) ** 2 + 2 * m * t * (1 - t) + c * t * t; };
  return (u: number, v: number): V => {
    const a = u * Math.PI * 2, t = v, x = ctl(inn[0], mid[0], out[0], t), y = ctl(inn[1], mid[1], out[1], t), e = 0.01, dy = (ctl(inn[1], mid[1], out[1], t + e) - ctl(inn[1], mid[1], out[1], t - e)) / (2 * e), dx = (ctl(inn[0], mid[0], out[0], t + e) - ctl(inn[0], mid[0], out[0], t - e)) / (2 * e), l = Math.hypot(dx, dy), end = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** (t < 0.5 ? 7 : 2.6)));
    const h = lerp(0.0071, 0.0036, smooth(0.35, 1, t)) * end, q = Math.sin(a) * h * (1 + 0.05 * Math.sin(t * 27 + u * 5)), X = x - (dy / l) * q, Y = y + (dx / l) * q, dir = unit([X * 0.75, 0, 1] as V), from: V = [X + dir[0] * 0.06, Y, 0.09 + dir[2] * 0.06 + 0.02], hit = mad(from, mul(dir, -1), inward(F, from, mul(dir, -1), 0.14));
    return mad(hit, dir, 0.0008 + Math.max(-0.0012, Math.cos(a)) * 0.0033 * end);
  };
};
const browPaint = (s: Spot): Dab => { const strand = noise(s.v * 26 + Math.sin(s.u * 6.28) * 5, s.u * 30), k = 0.75 + strand * 0.6; return { c: mul([0.06, 0.042, 0.038], k), rough: 0.78, h: strand * 0.0003 }; };

const headBone = (o: Part): Part => { o.skin = o.pos.map(() => [[B.Head, 1]]); return o; };
export function head(rest: Partial<Mood> = {}, moods: Record<string, Partial<Mood>> = MOODS): Part[] {
  const E = moodOf(rest), F = face(E), list = Object.entries(moods).map(([k, m]) => { const e = moodOf(m); return { k, e, F: face(e) }; }), out: Part[] = [];
  const steady = (f: Field) => (p: V): V => grad(f, p);
  // Skin of the head
  const far: number[] = [], edge: number[] = [], skin = sheet('head', 'skin', NU, NV, headAt(E, F, far, edge), steady(F)), fars = list.map((): number[] => []); skin.paint = headPaint(far);
  list.forEach((m, i) => pose(skin, m.k, NU, NV, headAt(m.e, m.F, fars[i]), steady(m.F)));
  // Real openings: what lies well inside the lids and the lips, in any expression, is left out
  const gone = skin.pos.map((_, i) => { const l = [far[i], ...fars.map((f) => f[i])]; return edge[i] < 0.9 || (Math.max(...l) < 0.9 && Math.min(...l) < 0.7); }), tri = skin.tri; skin.tri = []; for (let i = 0; i < tri.length; i += 3) if (!(gone[tri[i]] && gone[tri[i + 1]] && gone[tri[i + 2]])) skin.tri.push(tri[i], tri[i + 1], tri[i + 2]);
  const least = (p: V, q: number): number => Math.max(0.86 * bell(q, 0.95, 0.3) ** 0.4, 0.82 * bell(inEye(p), 0.95, 0.22) ** 0.4); skin.least = skin.pos.map((p, i) => least(p, far[i]));
  // The jaw and the throat follow the neck a little
  skin.skin = skin.pos.map((p) => { const w = smooth(1.5, 1.44, p[1]) * 0.6; return w > 0.01 ? [[B.Head, 1 - w], [B.Neck, w]] : [[B.Head, 1]]; }); out.push(skin);
  const ringN = (f: Field, from: number) => (p: V, _u: number, v: number): V | null => (v > from ? grad(f, p) : null);
  // Lids, one side and its mirror image
  const lid = sheet('lidL', 'skin', NE, ME, lids(E, F), undefined, (p) => sub(p, EYE)); blendRim(lid, F); lid.paint = lidPaint; for (const m of list) { pose(lid, m.k, NE, ME, lids(m.e, m.F)); blendRim(lid, m.F, m.k); } headBone(lid); lid.least = lid.pos.map((p) => least(p, 9)); void ringN;
  const swap = (b: number) => (b === B.LeftEye ? B.RightEye : b);
  out.push(lid, mirror(lid, 'lidR', swap));
  const mouth = sheet('lips', 'skin', NM, MM, lips(E, F), undefined, () => [0, 0, 1]); blendRim(mouth, F); mouth.paint = lipPaint; for (const m of list) { pose(mouth, m.k, NM, MM, lips(m.e, m.F)); blendRim(mouth, m.F, m.k); } mouth.least = mouth.pos.map((p) => least(p, inLips(p, E))); out.push(headBone(mouth));
  // Ears
  const e = sheet('earL', 'skin', 44, 28, (u, v) => { const a = u * 2 * Math.PI, b = lerp(-1.45, 1.52, v), f = unit(cross(earAxis.up, earAxis.out)), t = cross(earAxis.out, f), d = unit(add(add(mul(f, Math.cos(a) * Math.cos(b)), mul(t, Math.sin(a) * Math.cos(b))), mul(earAxis.out, Math.sin(b)))), o = mad(earAxis.o, earAxis.out, 0.001); return mad(o, d, outward(ear, o, d, 0.06)); }, steady(ear));
  e.paint = (s) => { const o = skinTone(s.p, s.n, s.ao, 0.24); return o; }; headBone(e); out.push(e, mirror(e, 'earR', swap));
  // Neck
  const nk = sheet('neck', 'skin', 48, 22, (u, v) => { const o = mixV(NECK[0], NECK[3], v), a = u * 2 * Math.PI, d: V = [Math.sin(a), 0, Math.cos(a)]; return mad(o, d, outward((p) => melt(throat(p), F(p), 0.022), o, d, lerp(0.085, 0.045, smooth(1.505, 1.54, o[1])))); }, steady((p) => melt(throat(p), F(p), 0.022)));
  nk.paint = (s) => skinTone(s.p, s.n, s.ao); nk.skin = nk.pos.map((p) => { const a = smooth(1.36, 1.43, p[1]), b = smooth(1.46, 1.53, p[1]); return ([[B.Spine2, 1 - a], [B.Neck, a * (1 - b)], [B.Head, a * b]] as [number, number][]).filter((q) => q[1] > 0.004); }); out.push(nk);
  // Eyebrows
  const brow = sheet('browL', 'hair', 16, 30, browAt(E, F), undefined, (_p, u) => [0, Math.sin(u * Math.PI * 2), Math.cos(u * Math.PI * 2)]); brow.paint = browPaint; for (const m of list) pose(brow, m.k, 16, 30, browAt(m.e, m.F)); headBone(brow); brow.loose = true; out.push(brow, mirror(brow, 'browR', swap));
  out.push(...eyes(list, E), ...inside(list, E, F)); return out;
}
/** At its rim a ring lies in the face, so it takes the direction of the face there and the seam cannot be seen. */
function blendRim(o: Part, F: Field, mood?: string): void { const t = mood ? o.morphs[mood] : o; t.nrm = t.pos.map((p, i) => { const k = smooth(0.6, 0.84, o.uv[i][1]); return k > 0 ? unit(mixV(t.nrm[i], grad(F, p), k)) : t.nrm[i]; }); }

function eyes(list: { k: string; e: Mood }[], E: Mood): Part[] {
  const f = outAxis, r = unit(cross([0, 1, 0], f)), u_ = cross(f, r);
  const ball_ = sheet('eyeL', 'eye', 48, 36, (u, v) => { const a = u * 2 * Math.PI, b = v * Math.PI * 0.62, d = add(add(mul(r, Math.cos(a) * Math.sin(b)), mul(u_, Math.sin(a) * Math.sin(b))), mul(f, Math.cos(b))); return mad(EYE, d, ER + 0.0011 * (1 - smooth(0.25, 0.5, b))); }, (p) => unit(sub(p, EYE)));
  // Painted flat: u is the direction, v the way from the pupil to the back.
  ball_.paint = (s) => {
    const b = s.v * Math.PI * 0.62, a = s.u * 2 * Math.PI, R = 0.47, t = b / R, up = Math.sin(a) * Math.sin(b);
    if (t < 1) {
      const fibre = noise(a * 19.1 + 40, t * 3, 1) * 0.6 + noise(Math.cos(a) * 7, Math.sin(a) * 7, t * 9) * 0.5, ring = bell(t, 0.52, 0.16);
      let c: V = mixV([0.105, 0.045, 0.02], [0.36, 0.17, 0.07], clamp(fibre * 0.95 + ring * 0.25 - 0.18) * (0.65 + 0.55 * clamp(0.4 - up * 1.6)));
      c = mixV(c, [0.035, 0.018, 0.012], smooth(0.74, 0.98, t)); c = mixV(c, [0.008, 0.006, 0.006], 1 - smooth(0.4, 0.46, t)); c = mul(c, 1 - 0.45 * smooth(0.02, 0.3, up)); return { c, rough: 0.06 };
    }
    const vein = smooth(0.62, 0.8, noise(a * 6, b * 13, 4)) * smooth(0.6, 1.1, b) * 0.1, white: V = mixV([0.93, 0.905, 0.885], [0.83, 0.6, 0.53], smooth(0.62, 1.1, b) * 0.42 + vein);
    return { c: mul(mixV([0.05, 0.03, 0.025], white, smooth(1, 1.13, t)), 1 - 0.42 * smooth(0.12, 0.42, up)), rough: 0.1 };
  };
  ball_.skin = ball_.pos.map(() => [[B.LeftEye, 1]]);
  // Lashes: a dark, thickening line on the edge of the upper lid
  const lash = (e: Mood) => (u: number, v: number): V => { const a = lerp(0.16, Math.PI - 0.1, v), [x, y] = lidLine(a, e), out = Math.sin(v * Math.PI) ** 0.5, thick = 0.0011 + 0.0013 * (1 - v) , w = u * Math.PI * 2, d = eyeDir(x * 1.01, y + Math.sin(w) * 0.03 * out + 0.012), p = mad(EYE, d, ER + 0.0019 + Math.cos(w) * thick * out); return p; };
  const l = sheet('lashL', 'hair', 8, 26, lash(E), undefined, (_p, u) => [0, Math.sin(u * Math.PI * 2), Math.cos(u * Math.PI * 2)]); for (const m of list) pose(l, m.k, 8, 26, lash(m.e)); l.paint = () => ({ c: [0.035, 0.025, 0.022], rough: 0.6 }); headBone(l); l.loose = true;
  const swap = (b: number) => (b === B.LeftEye ? B.RightEye : b); return [ball_, mirror(ball_, 'eyeR', swap), l, mirror(l, 'lashR', swap)];
}
/** Teeth, tongue and the dark behind them. */
function inside(list: { k: string; e: Mood }[], E: Mood, F: Field): Part[] {
  void F; const arch = (a: number): V => [Math.sin(a) * 0.0335, 0, 0.1072 + (Math.cos(a) - 1) * 0.036];
  const row = (upper: boolean) => (e: Mood) => (u: number, v: number): V => {
    const wide = upper ? 1.08 : 0.84, a = lerp(-wide, wide, u), p = arch(a), n: V = unit([Math.sin(a) * 1.15, 0, Math.cos(a)]), x = Math.abs(p[0]), gap = Math.abs(((u * 12) % 1) - 0.5), body = 1 - smooth(0.36, 0.5, gap) * 0.3, long = upper ? 0.0172 - 0.0036 * smooth(0.004, 0.032, x) : 0.0085, y = upper ? MOUTH_Y + 0.0142 : MOUTH_Y - 0.0142 - e.jaw * 0.8;
    const k = v * 2 - 1, q = Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 5)); return add(mad(p, n, 0.0026 * q * body), [upper ? 0 : p[0] * -0.14, y + (upper ? -1 : 1) * (v * long) + (upper ? 0.0008 * e.smile : 0), upper ? 0 : -0.0062]);
  };
  const o: Part[] = [];
  for (const up of [true, false]) { const f = row(up), t = sheet(up ? 'teethUp' : 'teethLow', 'eye', 84, 10, f(E), undefined, (p) => [p[0] * 30, 0, 1]); for (const m of list) pose(t, m.k, 84, 10, f(m.e)); t.paint = (s) => { const g = Math.abs(((s.u * 12) % 1) - 0.5), gum = smooth(up ? 0.4 : 0.2, up ? 0.3 : 0.05, s.v); return { c: mul(mixV(mul([0.95, 0.925, 0.875], 1 - 0.16 * smooth(0.43, 0.5, g)), [0.62, 0.27, 0.25], gum), (1 - 0.72 * smooth(0.014, 0.028, Math.abs(s.p[0]))) * (up ? 1 : 0.8)), rough: 0.32 }; }; o.push(headBone(t)); }
  const cave = (e: Mood) => (u: number, v: number): V => { const a = u * 2 * Math.PI, r = Math.cos((v * Math.PI) / 2), drop = e.jaw * 0.45; return [Math.cos(a) * (0.04 + e.wide) * r, MOUTH_Y - 0.001 - drop + Math.sin(a) * (0.0125 + e.jaw * 0.3 + e.open * 0.3) * r, 0.104 - Math.sin((v * Math.PI) / 2) * 0.05 - 0.02 * (Math.cos(a) * r) ** 2]; };
  const c = sheet('mouth', 'eye', 28, 8, cave(E), undefined, (p) => [-p[0], MOUTH_Y - p[1], 0.09 - p[2]]); for (const m of list) pose(c, m.k, 28, 8, cave(m.e)); c.paint = (s) => ({ c: mixV([0.13, 0.034, 0.03], [0.035, 0.01, 0.01], s.v), rough: 0.7 }); o.push(headBone(c));
  const tongue = (e: Mood) => (u: number, v: number): V => { const a = u * 2 * Math.PI, b = v * Math.PI, y = MOUTH_Y - 0.0125 - e.jaw * 0.78; return [Math.sin(b) * Math.cos(a) * 0.0185, y + Math.sin(b) * Math.sin(a) * 0.0055 + 0.001, 0.074 + Math.cos(b) * 0.0205]; };
  const t = sheet('tongue', 'eye', 18, 12, tongue(E), undefined, (p) => [p[0], p[1] - MOUTH_Y + 0.0115, p[2] - 0.074]); for (const m of list) pose(t, m.k, 18, 12, tongue(m.e)); t.paint = (s) => ({ c: mul([0.66, 0.27, 0.26], 1 - 0.25 * bell(s.p[0], 0, 0.003)), rough: 0.35 }); o.push(headBone(t));
  return o;
}

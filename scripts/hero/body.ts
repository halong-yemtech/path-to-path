/** Body, hands and everything Alex wears. Skin and cloth are laid in rings around bones and spine. */
import { add, along, ball, bell, box, calm, carve, clamp, cross, dot, egg, eggOn, even, fbm, frames, grad, lerp, limb, mad, melt, mirror, mixV, mul, noise, outward, sheet, smooth, sub, trim, tube, unit, way, type Dab, type Field, type Part, type Spot, type V } from './core';
import { skinTone, throat } from './head';
import { ANKLE, B, ELBOW, FINGERS, HAND, HIP, inHand, KNEE, SHOULDER, swapSide, TOE, WRIST } from './rig';

const TAU = Math.PI * 2, A1 = unit(sub(ELBOW, SHOULDER)), A2 = unit(sub(WRIST, ELBOW)), FRONT: V = [0, 0, 1];
export const RED: V = [0.8, 0.075, 0.07], WHITE: V = [0.93, 0.93, 0.92], NAVY: V = [0.07, 0.1, 0.235], BLACK: V = [0.045, 0.047, 0.055];
const on = (a: V, b: V, t: number, off: V = [0, 0, 0]): V => add(mixV(a, b, t), off);
const abs = (q: V): V => [Math.abs(q[0]), q[1], q[2]];

// --- Muscles and bones, left side ---------------------------------------------------------------------------------
const trunk: Field = (q) => {
  const p = abs(q);
  let d = egg(p, [0, 1.238, -0.014], [0.153, 0.15, 0.097]);
  d = melt(d, egg(p, [0, 1.11, -0.008], [0.124, 0.13, 0.085]), 0.05); d = melt(d, egg(p, [0, 1.0, -0.002], [0.112, 0.12, 0.08]), 0.05); d = melt(d, egg(p, [0, 0.925, -0.004], [0.141, 0.095, 0.097]), 0.05);
  d = melt(d, eggOn(p, [0.066, 1.268, 0.052], [0.93, 0.34, 0], [0.046, 0.07, 0.034]), 0.03);
  d = melt(d, eggOn(p, [0.101, 1.205, -0.046], [0.12, 1, 0.1], [0.049, 0.115, 0.05]), 0.045);
  d = melt(d, limb(p, [0.034, 1.436, -0.05], [0.15, 1.366, -0.034], 0.017, 0.029), 0.04); d = melt(d, limb(p, [0.05, 1.3, -0.085], [0.12, 1.26, -0.075], 0.026, 0.03), 0.04);
  d = melt(d, limb(p, [0.017, 1.3805, 0.034], [0.15, 1.3945, -0.01], 0.0078, 0.008), 0.014); d = melt(d, egg(p, [0.152, 1.352, -0.018], [0.062, 0.05, 0.056]), 0.04);
  d = melt(d, egg(p, [0.06, 0.898, -0.054], [0.072, 0.076, 0.066]), 0.04); return melt(d, throat(p), 0.03);
};
const arm: Field = (p) => {
  const up = cross(A1, unit(cross(A1, FRONT))), front = unit(mad(FRONT, A1, -dot(FRONT, A1))); void up;
  let d = limb(p, SHOULDER, ELBOW, 0.0385, 0.0305);
  d = melt(d, eggOn(p, on(SHOULDER, ELBOW, 0.13, [0.014, 0.008, 0]), A1, [0.0465, 0.081, 0.051], front), 0.024);
  d = melt(d, eggOn(p, on(SHOULDER, ELBOW, 0.6, mul(front, 0.016)), A1, [0.029, 0.072, 0.0295], front), 0.018);
  d = melt(d, eggOn(p, on(SHOULDER, ELBOW, 0.48, add(mul(front, -0.019), [0.006, 0.004, 0])), A1, [0.03, 0.084, 0.0295], front), 0.02);
  d = melt(d, limb(p, ELBOW, WRIST, 0.0305, 0.0205), 0.03);
  d = melt(d, eggOn(p, on(ELBOW, WRIST, 0.2, [0.007, 0.004, 0.011]), A2, [0.025, 0.074, 0.028], front), 0.028); d = melt(d, eggOn(p, on(ELBOW, WRIST, 0.28, [-0.01, -0.006, -0.008]), A2, [0.021, 0.078, 0.024], front), 0.028);
  d = melt(d, ball(p, add(ELBOW, [0.008, 0.002, -0.019]), 0.0145), 0.02); d = melt(d, ball(p, add(WRIST, mad(mul(HAND.back, 0.011), HAND.thumb, -0.013)), 0.0095), 0.013); return d;
};
const thigh = (p: V): number => {
  let d = limb(p, HIP, KNEE, 0.0745, 0.0415);
  d = melt(d, eggOn(p, on(HIP, KNEE, 0.46, [0.026, 0, 0.022]), sub(HIP, KNEE), [0.042, 0.155, 0.044]), 0.028); d = melt(d, eggOn(p, on(HIP, KNEE, 0.5, [-0.004, 0, 0.036]), sub(HIP, KNEE), [0.032, 0.14, 0.03]), 0.03);
  d = melt(d, eggOn(p, on(HIP, KNEE, 0.83, [-0.024, 0, 0.016]), [0.25, 1, 0], [0.0245, 0.047, 0.028]), 0.017); d = melt(d, eggOn(p, on(HIP, KNEE, 0.8, [0.026, 0, 0.018]), [-0.15, 1, 0], [0.0215, 0.052, 0.026]), 0.018);
  d = melt(d, eggOn(p, on(HIP, KNEE, 0.52, [0.004, 0, -0.031]), sub(HIP, KNEE), [0.045, 0.145, 0.037]), 0.035); return d;
};
const leg: Field = (p) => {
  let d = thigh(p); d = melt(d, limb(p, KNEE, ANKLE, 0.0355, 0.0232), 0.03);
  d = melt(d, egg(p, add(KNEE, [0, 0.004, 0.031]), [0.0245, 0.03, 0.0175]), 0.02); d = melt(d, limb(p, add(KNEE, [0, -0.04, 0.028]), add(KNEE, [0, -0.075, 0.024]), 0.011), 0.02);
  d = melt(d, eggOn(p, on(KNEE, ANKLE, 0.29, [-0.0165, 0, -0.026]), sub(KNEE, ANKLE), [0.0325, 0.078, 0.0365]), 0.02); d = melt(d, eggOn(p, on(KNEE, ANKLE, 0.25, [0.0185, 0, -0.022]), sub(KNEE, ANKLE), [0.029, 0.073, 0.0335]), 0.02);
  d = melt(d, limb(p, on(KNEE, ANKLE, 0.45, [0, 0, -0.03]), add(ANKLE, [0, 0.0, -0.022]), 0.016, 0.0105), 0.028); d = melt(d, limb(p, on(KNEE, ANKLE, 0.14, [-0.004, 0, 0.022]), on(KNEE, ANKLE, 0.9, [0, 0, 0.014]), 0.0125, 0.01), 0.022);
  d = melt(d, ball(p, add(ANKLE, [0.0245, 0.004, -0.002]), 0.0105), 0.014); d = melt(d, ball(p, add(ANKLE, [-0.024, 0.009, 0.003]), 0.0105), 0.014); return d;
};
const palm: Field = (p) => {
  const d0 = sub(p, WRIST), q: V = [dot(d0, HAND.thumb), dot(d0, HAND.y), dot(d0, HAND.back)];
  let d = limb(q, [0.002, 0.004, 0], [0.001, 0.03, 0], 0.0205, 0.021); d = melt(d, box(q, [-0.0005, 0.052, 0.0005], [0.0375 - 0.004 * smooth(0.06, 0.02, q[1]), 0.0365, 0.0125], 0.0118), 0.02);
  d = melt(d, eggOn(q, [0.0215, 0.034, -0.0095], [0.45, 1, 0], [0.0165, 0.0285, 0.0125]), 0.014); d = melt(d, eggOn(q, [-0.0225, 0.038, -0.0085], [0, 1, 0], [0.0125, 0.03, 0.0105]), 0.014); d = carve(d, eggOn(q, [0.0005, 0.052, -0.021], [0.1, 1, 0], [0.013, 0.024, 0.0095]), 0.014);
  for (const x of [0.0262, 0.0078, -0.0102, -0.0265]) { d = melt(d, limb(q, [x * 0.5, 0.02, 0.0085], [x, 0.083, 0.0065], 0.003, 0.0055), 0.0085); }
  return d;
};
const finger = (f: (typeof FINGERS)[number]): Field => { const j = f.joints.map((q) => inHand(...q)); return (p) => { let d = limb(p, j[0], j[1], f.r[0], f.r[1]); for (let i = 1; i < 3; i++) d = melt(d, limb(p, j[i], j[i + 1], f.r[i], f.r[i + 1]), 0.003); for (const i of [1, 2]) d = melt(d, ball(p, mad(j[i], HAND.back, f.r[i] * 0.16), f.r[i] * 0.98), 0.005); return d; }; };

// --- Who follows which bone ---------------------------------------------------------------------------------------------
type W = [number, number][];
const tidy = (l: W): W => l.filter((q) => q[1] > 0.004);
const armW = (p: V): W => { const a = smooth(-0.05, 0.05, dot(sub(p, SHOULDER), A1)), b = smooth(-0.042, 0.042, dot(sub(p, ELBOW), unit(add(A1, A2)))), c = smooth(-0.024, 0.022, dot(sub(p, WRIST), HAND.y)); return tidy([[B.LeftShoulder, 1 - a], [B.LeftArm, a * (1 - b)], [B.LeftForeArm, a * b * (1 - c)], [B.LeftHand, a * b * c]]); };
const legW = (p: V): W => { const a = smooth(0.055, -0.06, p[1] - HIP[1] + 0.012), b = smooth(0.05, -0.05, p[1] - KNEE[1]), c = smooth(0.03, -0.03, p[1] - ANKLE[1] - 0.012); return tidy([[B.Hips, 1 - a], [B.LeftUpLeg, a * (1 - b)], [B.LeftLeg, a * b * (1 - c)], [B.LeftFoot, a * b * c]]); };
export const trunkW = (p: V): W => {
  const s = p[0] >= 0 ? 'Left' : 'Right', q = abs(p), a = smooth(0.965, 1.055, q[1]), b = smooth(1.07, 1.17, q[1]), c = smooth(1.175, 1.285, q[1]), n = smooth(1.375, 1.445, q[1]) * smooth(0.11, 0.05, q[0]), sh = smooth(0.06, 0.15, q[0]) * smooth(1.2, 1.31, q[1]), along_ = dot(sub(q, SHOULDER), A1), up = smooth(-0.05, 0.05, along_) * smooth(0.08, 0.045, Math.hypot(...sub(sub(q, SHOULDER), mul(A1, along_)))) * smooth(0.115, 0.17, q[0]) * 0.28, hang = smooth(0.985, 0.9, q[1]) * 0.35;
  const side = smooth(-0.05, 0.05, p[0]); let o: W = [[B.Hips, (1 - a) * (1 - hang)], [B.LeftUpLeg, (1 - a) * hang * side], [B.RightUpLeg, (1 - a) * hang * (1 - side)], [B.Spine, a * (1 - b)], [B.Spine1, b * (1 - c)], [B.Spine2, c * (1 - n)], [B.Neck, c * n]];
  o = o.map(([k, w]) => [k, w * (1 - sh * 0.75) * (1 - up)]); o.push([B[`${s}Shoulder`], sh * 0.75 * (1 - up)], [B[`${s}Arm`], up]); return tidy(o);
};
const shortsW = (p: V): W => { const a = smooth(0.05, -0.07, p[1] - HIP[1] + 0.005) * 0.96, s = smooth(-0.045, 0.045, p[0]); return tidy([[B.Hips, 1 - a], [B.LeftUpLeg, a * s], [B.RightUpLeg, a * (1 - s)]]); };

/** Rings around a line of points, pressed onto a shape. */
function rings(name: string, mat: string, line: V[], nu: number, nv: number, f: Field, o: { max?: number; from?: V; cap?: boolean; even?: (v: number) => number } = {}): Part {
  const cap = o.cap ? 0.16 : 0, axis = Array.from({ length: 65 }, (_, i) => along(line, i / 64)), fr = frames(axis, o.from ?? FRONT);
  return sheet(name, mat, nu, nv, (u, v) => {
    const w = o.even ? o.even(v) : v, k = clamp(w / (1 - cap)) * 64, i = Math.min(63, Math.floor(k)), c = mixV(axis[i], axis[i + 1], k - i), q = fr[Math.min(64, Math.round(k))], a = u * TAU, b = cap ? (clamp((w - 1 + cap) / cap) * Math.PI) / 2 : 0, d = unit(add(mul(add(mul(q.x, Math.cos(a)), mul(q.y, Math.sin(a))), Math.cos(b)), mul(q.t, Math.sin(b))));
    return mad(c, d, outward(f, c, d, o.max ?? 0.2));
  }, (p) => grad(f, p), (p, _u, v) => { const k = Math.round(clamp((o.even ? o.even(v) : v) / (1 - cap)) * 64); return sub(p, axis[k]); });
}
const skinPaint = (s: Spot): Dab => { const veins = 0; const o = skinTone(s.p, s.n, s.ao, veins); return o; };
const both = (o: Part): Part[] => [o, mirror(o, o.name.replace(/L(\d?)$/, 'R$1'), swapSide)];

// --- Cloth ------------------------------------------------------------------------------------------------------------------------
/** The weave: tiny holes in rows, as in running clothes. x and y in metres. */
const mesh = (x: number, y: number): number => { const a = Math.sin(x * 2600) * Math.sin(y * 2600 + (Math.floor(x * 413) % 2) * 0.5); return a * 0.00009; };
/** A row of stitches along a line at the distance d from it, with the run s along it. */
const stitch = (d: number, s: number): number => bell(d, 0, 0.0011) * smooth(0.25, 0.4, Math.abs(((s / 0.0052) % 1) - 0.5) + 0.12 > 0.5 ? 0 : 1);
const cloth = (c: V, s: Spot, rough = 0.78, h = 0): Dab => { const wear = 0.97 + 0.06 * fbm(s.p[0] * 30, s.p[1] * 30, s.p[2] * 30, 2), deep = 1 - (1 - smooth(0.1, 0.8, s.ao)) * 0.35; return { c: mul(c, wear * deep), rough, h }; };
const fold = (p: V): number => {
  const a = Math.atan2(p[0], p[2] + 0.01), y = p[1], low = smooth(1.12, 0.94, y), n = fbm(Math.sin(a) * 1.5 + 4, y * 5, Math.cos(a) * 1.5 + 2, 2) - 0.5;
  // Long pleats that hang from the chest, and short ones where the waist turns
  return low * 0.0042 * Math.sin(Math.abs(a) * 9 + n * 7 + y * 5) + bell(y, 1.055, 0.075) * 0.0034 * Math.sin(y * 105 + Math.abs(a) * 2.6 + n * 9) * (0.4 + 0.6 * Math.abs(Math.sin(a))) + bell(y, 1.2, 0.06) * smooth(0.08, 0.14, Math.abs(p[0])) * 0.003 * Math.sin(y * 120 + a * 6);
};
const shirt: Field = (p) => { const q = abs(p); let d = trunk(p); d = melt(d, egg(q, [0, 1.13, 0.004], [0.13, 0.19, 0.09]), 0.05); d = melt(d, eggOn(q, on(SHOULDER, ELBOW, 0.05, [0, 0, 0]), A1, [0.045, 0.07, 0.05]), 0.04); d = melt(d, limb(q, [0, 1.02, -0.002], [0, 0.88, -0.002], 0.121, 0.158) * 0.8, 0.05); return d - 0.0075 - fold(p); };
const neckLine = (p: V): number => { const f = smooth(-0.045, 0.03, p[2]), x = p[0] / lerp(0.079, 0.083, f), y = (p[1] - 1.42) / lerp(0.044, 0.083, f); return (Math.hypot(x, Math.min(0, y)) - 1) * 0.07; };
const armLine = (p: V): number => { const x = Math.abs(p[0]), y = p[1], f = smooth(-0.06, 0.03, p[2]), e = lerp(0.205, lerp(0.116, 0.13, f), smooth(1.205, 1.335, y) ** 0.75); return y < 1.2 ? 0.05 : Math.min(0.05, (e - x) * 0.9); };
function jersey(): Part[] {
  const NU = 144, NV = 96, bottom = 0.893, at = (u: number, v: number): V => {
    const a = (u - 0.5) * TAU, roll = clamp(1 - v / 0.035); if (v < 0.035) { const d: V = [Math.sin(a), 0, Math.cos(a)], o: V = [0, bottom + (roll < 0.5 ? 0 : 0.012 * (roll - 0.5)), -0.004]; return mad(o, d, outward(shirt, [0, bottom, -0.004], d, 0.3) - 0.0055 * smooth(0, 0.7, roll)); }
    const w = (v - 0.035) / 0.965, level = w < 0.66, y = lerp(bottom, 1.27, w / 0.66), b = level ? 0 : ((w - 0.66) / 0.34) * 1.45, o: V = [0, level ? y : 1.27, lerp(-0.004, -0.018, clamp((y - 0.95) / 0.3))], d: V = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; return mad(o, d, outward(shirt, o, d, 0.225));
  };
  const all = sheet('jersey', 'cloth', NU, NV, at, (p, _u, v) => (v < 0.04 ? null : grad(shirt, p, 0.0012)), (p) => [p[0], 0, p[2]]), { part: o, edge } = trim(all, (p) => Math.min(neckLine(p), armLine(p)));
  o.skin = o.pos.map(trunkW);
  o.paint = (s) => {
    const x = s.p[0], ax = Math.abs(x), [, y, z] = s.p, a = Math.atan2(x, z + 0.006), arc = (Math.abs(a) - 1.52) * 0.125;
    // White panels at the sides that sweep towards the back, a white band over the chest with a thin red line in it
    const seam = arc - 0.022 * Math.sin((y - 0.9) * 7) + 0.004, panel = 0.031 + 0.012 * smooth(1.2, 0.92, y), inPanel = panel - Math.abs(seam), band = y - 1.2 - 0.34 * Math.max(0, ax - 0.012) * (z > 0 ? 1 : 0.4), inBand = 0.0185 - Math.abs(band - 0.0), line = 0.003 - Math.abs(band + 0.027);
    let c = RED, h = mesh(a * 0.13, y); const e = 0.0006; c = mixV(c, WHITE, smooth(-e, e, inBand)); c = mixV(c, WHITE, smooth(-e, e, line)); c = mixV(c, WHITE, smooth(-e, e, inPanel));
    // Flat seams with two rows of stitches, and the double hem
    const run = y + ax * 0.2, ridge = bell(Math.abs(inPanel), 0, 0.0022) * 0.0004, st = stitch(Math.abs(inPanel) - 0.0036, run), hem = y - bottom, st2 = stitch(hem - 0.017, 9 + a * 0.14) + stitch(hem - 0.0205, 9 + a * 0.14), edgeD = Math.min(neckLine(s.p), armLine(s.p)), st3 = stitch(edgeD - 0.0085, 9 + y * 1.2 + a * 0.06);
    h += ridge - bell(hem, 0.0225, 0.0015) * 0.0003; const all_ = clamp(st + st2 + st3); c = mixV(c, inPanel > 0 ? [0.78, 0.12, 0.11] : [0.97, 0.88, 0.86], all_ * 0.75); h += all_ * 0.0005; return cloth(c, s, 0.72, h);
  };
  const out = [o];
  edge.filter((l) => l.length > 20).forEach((l, i) => {
    const line = calm(even(l, 72, true), true, 6), f = frames([...line.slice(0, -1), line[0]], [0, 1, 0]), t = sheet(`piping${i}`, 'cloth', 10, 72, (u, v) => {
      const j = Math.round(v * 72) % 72, p = line[j], n = grad(shirt, p), side = unit(cross(f[Math.max(1, j)].t, n)), a = u * TAU; return add(p, add(mul(n, Math.sin(a) * 0.0021 + 0.0004), mul(side, Math.cos(a) * 0.0052)));
    }, undefined, (p, _u, v) => sub(p, line[Math.round(v * 72) % 72]));
    t.paint = (s) => cloth(WHITE, s, 0.8, Math.sin(s.u * TAU * 7) * 0.00012 + stitch((s.u - 0.25) * 0.02, s.v * 0.5) * 0.0004); t.skin = t.pos.map(trunkW); out.push(t);
  });
  return out;
}
const HEM = 0.672;
const pants: Field = (p) => {
  const q = abs(p); let d = limb(q, [0.079, 0.93, -0.002], [0.106, HEM - 0.02, 0.004], 0.0865, 0.0985); d = melt(d, egg(q, [0, 0.93, -0.006], [0.146, 0.1, 0.106]), 0.04); d = melt(d, egg(q, [0.062, 0.89, -0.056], [0.077, 0.08, 0.071]), 0.03);
  const a = Math.atan2(q[0] - 0.09, q[2]), y = q[1], n = noise(a * 2 + 9, y * 9) - 0.5, low = smooth(0.86, 0.7, y); return d - 0.003 - low * 0.0042 * Math.sin(a * 7 + n * 5) - bell(y, 0.845, 0.06) * 0.0034 * Math.sin(y * 95 + Math.abs(a) * 7 + n * 6);
};
function shorts(): Part[] {
  const paint = (s: Spot): Dab => {
    const x = Math.abs(s.p[0]), [, y, z] = s.p, a = Math.atan2(x - 0.088, z), side = (a - 1.57 - (y < 0.76 ? 0.55 * smooth(0.76, HEM, y) : 0)) * 0.1, stripe = 0.0125 - Math.abs(side), hem = y - HEM, st = stitch(hem - 0.014, 9 + a * 0.1) + stitch(hem - 0.0175, 9 + a * 0.1) + stitch(Math.abs(stripe) - 0.003, y);
    let c = NAVY, h = mesh(a * 0.1, y) * 0.8 - bell(hem, 0.0195, 0.0015) * 0.0003 + bell(Math.abs(stripe), 0, 0.002) * 0.0004; if (y < 0.955) c = mixV(c, RED, smooth(-0.0006, 0.0006, stripe)); c = mixV(c, WHITE, smooth(-0.0005, 0.0005, 0.0016 - Math.abs(stripe - 0.0002))); c = mixV(c, [0.5, 0.56, 0.7], clamp(st) * 0.7); h += clamp(st) * 0.0005; return cloth(c, s, 0.66, h);
  };
  const waist = sheet('waist', 'cloth', 96, 26, (u, v) => { const a = (u - 0.5) * TAU, d: V = [Math.sin(a), 0, Math.cos(a)], o: V = [0, lerp(0.884, 1.0, v), -0.004]; return mad(o, d, Math.min(outward(pants, o, d, 0.3), outward(shirt, o, d, 0.3) - 0.007) - 0.004 * smooth(0.12, 0, v)); }, (p) => grad(pants, p, 0.0012));
  waist.paint = paint; waist.skin = waist.pos.map(shortsW);
  const at = (u: number, v: number): V => { const a = (u - 0.5) * TAU, d: V = [Math.sin(a), 0, Math.cos(a)], roll = clamp(1 - v / 0.07), y = v < 0.07 ? HEM + 0.016 * Math.max(0, roll - 0.35) : lerp(HEM, 0.9, (v - 0.07) / 0.93), o: V = [lerp(0.1035, 0.082, clamp((y - HEM) / 0.23)), y, 0], t = outward(pants, o, d, d[0] < -1e-3 ? Math.min(0.3, (o[0] - 0.0005) / -d[0]) : 0.3); return mad(o, d, t - (v < 0.07 ? 0.005 * smooth(0, 0.5, roll) : 0)); };
  const l = sheet('shortsL', 'cloth', 72, 44, at, (p, _u, v) => (v < 0.08 ? null : grad(pants, p, 0.0012)), (p) => [p[0] - 0.09, 0, p[2]]); l.paint = paint; l.skin = l.pos.map(shortsW); return [waist, ...both(l)];
}
// --- Feet -------------------------------------------------------------------------------------------------------------------------------------
/** The shoe has its own frame: x to the little toe, y up, z to the tip, origin on the ground under the ankle. */
const YAW = 0.105, footIn = (q: V): V => { const x = q[0], z = q[2], c = Math.cos(YAW), s = Math.sin(YAW); return [ANKLE[0] - 0.001 + x * c + z * s, q[1], -0.026 - x * s + z * c]; };
const footOut = (p: V): V => { const x = p[0] - ANKLE[0] + 0.001, z = p[2] + 0.026, c = Math.cos(YAW), s = Math.sin(YAW); return [x * c - z * s, p[1], x * s + z * c]; };
const toeUp = (z: number): number => 0.017 * smooth(0.095, 0.21, z) ** 1.4 + 0.006 * smooth(-0.04, -0.085, z);
const upper: Field = (w) => {
  const p: V = [w[0], w[1] - toeUp(w[2]) * 0.8, w[2]]; let d = egg(p, [0, 0.062, -0.036], [0.0385, 0.052, 0.0465]);
  d = melt(d, limb(p, [0.0, 0.068, -0.01], [0.002, 0.05, 0.085], 0.0395, 0.0355), 0.03); d = melt(d, egg(p, [0.0045, 0.043, 0.125], [0.0465, 0.034, 0.081]), 0.035); d = melt(d, limb(p, [0, 0.07, -0.022], [0, 0.128, -0.03], 0.039, 0.0385), 0.03); return melt(d, limb(p, [0.001, 0.09, 0.02], [0.002, 0.066, 0.085], 0.0215, 0.02), 0.03);
};
/** Half the width of the sole, to the outside and to the inside. */
const soleWide = (z: number, out: boolean): number => { const t = clamp((z + 0.092) / 0.306), body = Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** 3.4)); return body * (0.0405 + (out ? 0.0125 : 0.0115) * smooth(0.35, 0.72, t) - (out ? 0.002 : 0.0065) * bell(t, 0.42, 0.26)); };
const soleTop = (z: number): number => 0.03 - 0.0065 * smooth(-0.02, 0.12, z) + toeUp(z);
function shoes(): Part[] {
  const fit = (o: Part, bone?: (p: V) => W): Part => { o.pos = o.pos.map(footIn); o.nrm = o.nrm.map((n) => { const c = Math.cos(YAW), s = Math.sin(YAW); return [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c]; }); o.skin = o.pos.map(bone ?? ((p) => { const t = smooth(0.06, 0.115, footOut(p)[2]); return tidy([[B.LeftFoot, 1 - t], [B.LeftToeBase, t]]); })); return o; };
  const edgeAt = (u: number): { x: number; z: number } => { const a = u * TAU, z = 0.061 - Math.cos(a) * 0.153 * (Math.abs(Math.cos(a)) ** 0.02), s = Math.sin(a); return { x: soleWide(z, s > 0) * (s > 0 ? 1 : -1), z }; };
  const wall: [number, number][] = [[-0.004, 0.0], [0.0004, 0.0035], [0.0036, 0.3], [0.0026, 0.62], [0.0034, 0.86], [0.0012, 1], [-0.007, 1.02]];
  const sole = sheet('soleL', 'gear', 84, 20, (u, v) => {
    const { x, z } = edgeAt(u), low = toeUp(z), top = soleTop(z), c: V = [0, 0, clamp(z, -0.05, 0.16)], dir = unit([x - c[0], 0, z - c[2]] as V), t = v < 0.3 ? 0 : (v - 0.3) / 0.7; if (v < 0.3) { const k = v / 0.3; return [x * k + dir[0] * -0.004 * k, low + 0.0005 + (1 - k) * 0.0015, lerp(0.05, z, k) + dir[2] * -0.004 * k]; }
    const j = t * (wall.length - 1), i = Math.min(wall.length - 2, Math.floor(j)), q = j - i, off = lerp(wall[i][0], wall[i + 1][0], q), h = lerp(wall[i][1], wall[i + 1][1], q); return [x + dir[0] * off, lerp(low, top, h), z + dir[2] * off];
  }, undefined, (p) => [p[0], (p[1] - 0.015) * 4, p[2] - 0.06]);
  sole.paint = (s) => {
    const p = footOut(s.p), h = (p[1] - toeUp(p[2])) / (soleTop(p[2]) - toeUp(p[2])), under = s.n[1] < -0.55; if (under) { const lug = smooth(0.35, 0.5, Math.abs(((p[2] * 62 + Math.abs(p[0]) * 26) % 1 + 1) % 1 - 0.5)); return { c: mul(BLACK, 1.3), rough: 0.85, h: -lug * 0.002 }; }
    let c: V = mul(WHITE, 0.98); c = mixV(c, RED, smooth(0.015, 0.03, 0.09 - Math.abs(h - 0.4 - 0.3 * smooth(0.02, -0.08, p[2])) * smooth(0.21, -0.05, p[2]) - 0.05 * smooth(-0.02, 0.12, p[2]) - 0.09 * smooth(0.05, 0.12, p[2]))); c = mixV(c, mul(BLACK, 1.4), 1 - smooth(0.1, 0.13, h)); const groove = bell((((p[2] * 70) % 1) + 1) % 1, 0.5, 0.16) * smooth(0.55, 0.7, h) * smooth(0.97, 0.9, h); return { c: mul(c, 1 - groove * 0.12), rough: 0.55, h: -groove * 0.0008 + noise(p[0] * 900, p[1] * 900, p[2] * 900) * 0.00006 };
  };
  const collar = (p: V): number => { const z = p[2]; return 0.1055 + 0.019 * smooth(-0.035, -0.075, z) + 0.004 * smooth(-0.02, 0.03, z) - p[1]; };
  const body = sheet('shoeL', 'gear', 72, 64, (u, v) => { const a = u * TAU, cap = 0.12, k = clamp((v - cap) / (1 - 2 * cap)), z = lerp(-0.042, 0.155, k), b = v < cap ? -(1 - v / cap) * 1.5 : v > 1 - cap ? ((v - 1 + cap) / cap) * 1.5 : 0, o: V = [0.001, 0.05 + 0.008 * (1 - k) + toeUp(z) * 0.6, z], d: V = [-Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), Math.sin(b)]; return mad(o, d, outward(upper, o, d, 0.12)); }, (p) => grad(upper, p, 0.001));
  const { part: up, edge } = trim(body, (p) => collar(p));
  const upPaint = (s: Spot): Dab => {
    const p = footOut(s.p), x = p[0], ax = Math.abs(x), y = p[1] - toeUp(p[2]), z = p[2], sideOn = smooth(0.35, 0.6, Math.abs(s.n[0]));
    // Red knit, white bars at the side, a cap over the toes, a stiff heel, a strip for the laces
    const e = 0.0007, run = clamp((z + 0.05) / 0.17), rise = 0.05 + 0.02 * Math.sin(run * Math.PI * 1.15 - 0.55), bars = (0.0025 + 0.0125 * run * (1 - run ** 3)) - Math.abs(y - rise), core = 0.0011 - Math.abs(y - rise - 0.0012), bar = smooth(-e, e, Math.min(bars, z + 0.056, 0.118 - z)) * sideOn * (1 - smooth(-e, e, core) * smooth(0.12, 0.3, run)), toe = smooth(-e, e, z - 0.148 + 7 * x * x + 0.25 * (y - 0.03)), heel = smooth(-e, e, -0.052 - z + 0.42 * (y - 0.03) + 0.012 * Math.sin(y * 60)), eye = smooth(-e, e, 0.0225 - ax) * smooth(-e, e, z - 0.018) * smooth(-e, e, 0.098 - z), tab = smooth(-e, e, -0.066 - z) * smooth(-e, e, 0.0115 - ax);
    const knit = Math.sin((z * 1.0 + ax * 0.4) * 1500) * Math.sin((y - ax * 0.4) * 1500) * 0.00016; let c = RED, h = knit; c = mixV(c, mul(RED, 0.62), smooth(0.2, 0.8, noise(z * 260, y * 260, x * 260)) * 0.22);
    c = mixV(c, mul(RED, 0.72), toe); h = lerp(h, 0.0007, toe); c = mixV(c, WHITE, bar); h = lerp(h, 0.0009, bar); c = mixV(c, mul(BLACK, 1.5), heel); h = lerp(h, 0.0009, heel); c = mixV(c, WHITE, tab); c = mixV(c, mul(RED, 0.8), eye); h += eye * 0.0006;
    const st = stitch(Math.abs(z - 0.148 + 7 * x * x + 0.25 * (y - 0.03) - 0.004), x * 1.3) * toe + stitch(Math.abs(bars - 0.0016), y) * bar + stitch(Math.abs(ax - 0.0205), z) * eye; c = mixV(c, bar > 0.5 ? [0.8, 0.2, 0.18] : [0.95, 0.8, 0.78], clamp(st) * 0.6); return { c: mul(c, 1 - (1 - smooth(0.1, 0.8, s.ao)) * 0.35), rough: lerp(0.72, 0.42, Math.max(bar, toe, heel)), h: h + clamp(st) * 0.0004 };
  };
  up.paint = upPaint; const parts: Part[] = [sole, up];
  const rim = edge.filter((l) => l.length > 20)[0], ring = calm(even(rim, 56, true), true, 5), mid = mul(ring.slice(1).reduce((a, b) => add(a, b), [0, 0, 0] as V), 1 / 56);
  const pad = sheet('collarL', 'gear', 12, 56, (u, v) => { const j = Math.round(v * 56) % 56, p = ring[j], n = unit([p[0] - mid[0], 0, p[2] - mid[2]] as V), a = u * TAU; return add(p, [n[0] * (Math.cos(a) * 0.0046 - 0.0028), Math.sin(a) * 0.0068 - 0.001, n[2] * (Math.cos(a) * 0.0046 - 0.0028)]); }, undefined, (p, _u, v) => sub(p, ring[Math.round(v * 56) % 56])); pad.paint = (s) => ({ c: mul(BLACK, 1.5), rough: 0.88, h: noise(s.p[0] * 1500, s.p[1] * 1500, s.p[2] * 1500) * 0.0002 }); parts.push(pad);
  // The tongue, and laces that cross it
  const top = (z: number, x = 0): V => { const o: V = [x, 0.055, z], d: V = [0, 1, 0]; return mad(o, d, outward(upper, o, d, 0.12)); };
  const tl: V[] = [[0.002, 0.066, 0.088], [0.002, 0.0905, 0.055], [0.001, 0.109, 0.024], [0, 0.1235, 0.0135], [0, 0.139, 0.0125]]; const tongue = sheet('tongueL', 'gear', 14, 18, (u, v) => { const p = along(tl, v), a = u * TAU, w = 0.0185 + 0.004 * v, end = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)); const n: V = unit([0, 0.55, 0.85] as V); return [p[0] + Math.sin(a) * w * lerp(0.6, 1, end) * (v > 0.99 ? 0.6 : 1), p[1] + n[1] * Math.cos(a) * 0.0036 * end - (1 - Math.cos(Math.sin(a) * 1.2)) * 0.006, p[2] + n[2] * Math.cos(a) * 0.0036 * end - Math.abs(Math.sin(a)) ** 2 * 0.007]; }, undefined, (p, _u, v) => sub(p, along(tl, v)));
  tongue.paint = (s) => { const p = footOut(s.p), badge = smooth(0, 0.001, 0.008 - Math.abs(p[1] - 0.126)) * smooth(0, 0.001, 0.0105 - Math.abs(p[0])); return { c: mixV(mul(RED, 0.85), WHITE, badge), rough: 0.7, h: badge * 0.0008 + mesh(p[0], p[1]) }; }; parts.push(tongue);
  const lace: V[][] = [0.03, 0.044, 0.058, 0.072, 0.086].flatMap((z, i) => [[-1, 1].map((s) => s)].flatMap(() => { const w = 0.0195 - i * 0.0006; return [Array.from({ length: 7 }, (_, k): V => { const t = k / 6, q = top(lerp(z, z - (i % 2 ? 0.009 : -0.0), Math.abs(t - 0.5)), lerp(-w, w, t)); return add(q, [0, k === 0 || k === 6 ? -0.001 : 0.0026, 0]); })]; }));
  const knot = add(top(0.026), [0, 0.0045, 0]); lace.push(...[-1, 1].flatMap((s): V[][] => [[knot, add(knot, [s * 0.014, 0.0085, 0.003]), add(knot, [s * 0.029, 0.003, 0.004]), add(knot, [s * 0.027, -0.0055, 0.0075]), add(knot, [s * 0.012, -0.0005, 0.0045]), knot], [knot, add(knot, [s * 0.009, 0.0025, 0.011]), add(knot, [s * 0.02, -0.0045, 0.0215]), add(knot, [s * 0.024, -0.0125, 0.0305])]]));
  lace.forEach((l, i) => { const t = tube(`lace${i}L`.replace('L', '') + 'L', 'gear', l, 7, l.length * 3, (v) => 0.0021 * (v < 0.02 || v > 0.98 ? 0.6 : 1), [0, 1, 0.1], 0.7); t.paint = (s) => ({ c: mul(WHITE, 0.95), rough: 0.75, h: Math.sin(s.v * 240 + s.u * 12) * 0.0002 }); parts.push(t); });
  const k0 = tube('knotL', 'gear', [add(knot, [-0.005, 0, 0]), knot, add(knot, [0.005, 0, 0])], 10, 6, (v) => 0.0044 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 4)), [0, 1, 0]); k0.paint = () => ({ c: mul(WHITE, 0.92), rough: 0.75 }); parts.push(k0);
  const o = parts.flatMap((p) => both(fit(p)));
  // Socks
  const sock: Field = (p) => leg(p) - 0.0036 - 0.0011 * bell(p[1], 0.2085, 0.011) - bell(p[1], 0.128, 0.03) * 0.0011 * Math.sin(p[1] * 520 + Math.atan2(p[0] - ANKLE[0], p[2]) * 1.2), line: V[] = [[ANKLE[0], 0.062, -0.026], [ANKLE[0], 0.1, -0.022], on(KNEE, ANKLE, 0.86), on(KNEE, ANKLE, 0.685)];
  const s = rings('sockL', 'cloth', line, 48, 40, sock); const lastRow = s.pos.length - 49; for (let i = 0; i <= 48; i++) { const q = s.pos[lastRow + i], c = line[3]; s.pos[lastRow + i] = add(mixV(q, [c[0], q[1], c[2]], 0.09), [0, -0.001, 0]); }
  s.paint = (q) => { const y = q.p[1], a = Math.atan2(q.p[0] - ANKLE[0], q.p[2] + 0.02), cuff = smooth(0.17, 0.174, y), rib = Math.sin(a * 46) * 0.00035 * lerp(0.35, 1, cuff), band = smooth(-0.0006, 0.0006, 0.0042 - Math.abs(y - 0.197)); return cloth(mixV(mul(WHITE, 0.98), RED, band), q, 0.86, rib); }; s.skin = s.pos.map(legW); o.push(...both(s)); return o;
}
// --- Wrists -----------------------------------------------------------------------------------------------------------------------------------------
function wrists(): Part[] {
  const cuff = (name: string, a: number, b: number, thick: number, paint: (s: Spot) => Dab): Part => { const n = 14, o = sheet(name, 'cloth', 40, n, (u, v) => { const t = lerp(a, b, v), c = mixV(ELBOW, WRIST, t), x = unit(mad(FRONT, A2, -dot(FRONT, A2))), y = cross(A2, x), w = u * TAU, d = add(mul(x, Math.cos(w)), mul(y, Math.sin(w))), r = outward(arm, c, d, 0.06); return mad(c, d, r + thick * Math.sin(Math.PI * v) ** 0.35 - 0.0006); }, undefined, (p, _u, v) => sub(p, mixV(ELBOW, WRIST, lerp(a, b, v)))); o.paint = paint; o.skin = o.pos.map(armW); return o; };
  const black = cuff('bandL', 0.745, 0.945, 0.0033, (s) => cloth(mixV(mul(BLACK, 1.15), [0.62, 0.06, 0.06], smooth(0.02, 0.03, 0.05 - Math.abs(s.v - 0.12))), s, 0.8, Math.sin(s.u * TAU * 60) * 0.0002 + bell(s.v, 0.5, 0.05) * -0.0003)), out = both(black);
  // The watch sits above the band on the left arm
  const at = mixV(ELBOW, WRIST, 0.675), strap = cuff('strap', 0.638, 0.712, 0.0036, (s) => ({ c: mul(BLACK, 1.1), rough: 0.55, h: Math.sin(s.u * TAU * 34) * 0.0003 })); out.push(strap);
  const face = unit(add(mad(HAND.back, A2, -dot(HAND.back, A2)), [0, 0, 0.25])), wide = unit(cross(A2, face)), r = outward(arm, at, face, 0.06), c = mad(at, face, r + 0.0045);
  const block = (name: string, a: number, b: number, h: number, lift: number): Part => sheet(name, 'gear', 28, 10, (u, v) => { const t = u * TAU, k = v * Math.PI, sq = (x: number, p: number) => Math.sign(x) * Math.abs(x) ** p, q = sq(Math.sin(k), 0.45), z = sq(Math.cos(k), 0.45); return add(c, add(add(mul(wide, sq(Math.cos(t), 0.55) * a * q), mul(A2, sq(Math.sin(t), 0.55) * b * q)), mul(face, z * h + lift))); }, undefined, (p) => sub(p, mad(c, face, lift)));
  const kase = block('watch', 0.0172, 0.0192, 0.0062, 0), glass = sheet('screen', 'gear', 12, 12, (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, k = 1 - 0.13 * a * a * b * b; return add(c, add(add(mul(A2, a * k * 0.0166), mul(wide, b * k * 0.0146)), mul(face, 0.0068 - 0.0014 * Math.max(Math.abs(a), Math.abs(b)) ** 6))); }, undefined, () => face), knob = block('button', 0.0195, 0.0035, 0.0022, 0.0002); kase.paint = () => ({ c: [0.13, 0.135, 0.15], rough: 0.34, metal: 0.75 }); knob.paint = () => ({ c: RED, rough: 0.4 });
  const DIGIT: Record<string, string> = { 1: '010110010010111', 0: '111101101101111', 2: '111001111100111', 5: '111100111001111', 8: '111101111101111', 9: '111101111001111', ':': '000010000010000' };
  glass.paint = (s) => { const d = sub(s.p, c), x = dot(d, A2) / 0.0162, y = -dot(d, wide) / 0.0142, on_ = (t: string, x0: number, y0: number, k: number): number => { const i = Math.floor((x - x0) / (k * 4)), q = (x - x0) / k - i * 4, w = (y0 - y) / k; if (i < 0 || i >= t.length || q < 0 || q >= 3 || w < 0 || w >= 5) return 0; return DIGIT[t[i]]?.[Math.floor(w) * 3 + Math.floor(q)] === '1' ? 1 : 0; }; const lit = on_('9:58', -0.72, 0.42, 0.095), bar = Math.abs(y + 0.4) < 0.05 && Math.abs(x) < 0.7 ? (x < 0.25 ? 1 : 0.25) : 0; return { c: lit ? [0.75, 0.98, 0.95] : bar ? mul([0.95, 0.3, 0.2], bar) : [0.02, 0.03, 0.04], rough: 0.12 }; };
  for (const p of [kase, glass, knob]) { p.skin = p.pos.map(() => [[B.LeftForeArm, 1]]); out.push(p); } return out;
}
// --- Skin -------------------------------------------------------------------------------------------------------------------------------------------------
function hands(): Part[] {
  const out: Part[] = [], all = FINGERS.map((f) => ({ f, d: finger(f) })), palmAll: Field = (p) => { let d = melt(palm(p), arm(p), 0.012); for (const q of all) d = melt(d, q.d(p), q.f.name === 'Thumb' ? 0.014 : 0.0055); return d; };
  const base = rings('palmL', 'skin', [mad(WRIST, HAND.y, -0.02), WRIST, inHand(0.03, 0, 0), inHand(0.055, 0, 0), inHand(0.08, 0, 0)], 48, 30, palmAll, { max: 0.046, from: HAND.back, cap: true });
  base.paint = (s) => { const d = sub(s.p, WRIST), inner = smooth(0.2, -0.6, dot(s.n, HAND.back)), o = skinTone(s.p, s.n, s.ao, 0.05), y = dot(d, HAND.y), x = dot(d, HAND.thumb); o.c = mixV(o.c, [0.86, 0.56, 0.44], inner * 0.5); const l = Math.max(bell(y, 0.066 + x * 0.35, 0.0022), bell(y, 0.052 + x * 0.55, 0.002), bell(Math.hypot(x - 0.034, y - 0.018), 0.036, 0.002)) * inner; o.c = mixV(o.c, [0.62, 0.32, 0.25], l * 0.45); o.h = (o.h ?? 0) - l * 0.0006; return o; }; base.skin = base.pos.map(armW); out.push(base);
  for (const { f, d } of all) {
    const j = f.joints.map((q) => inHand(...q)), F: Field = (p) => melt(d(p), palm(p), f.name === 'Thumb' ? 0.014 : 0.0055), start = mixV(j[0], inHand(f.joints[0][0] - 0.02, f.joints[0][1] * 0.8, f.joints[0][2]), f.name === 'Thumb' ? 0.1 : 0.5);
    const o = rings(`${f.name.toLowerCase()}L`, 'skin', [start, j[0], mixV(j[0], j[1], 0.5), j[1], mixV(j[1], j[2], 0.5), j[2], mixV(j[2], j[3], 0.55), j[3]], 20, 34, F, { max: f.r[0] * 1.9, from: HAND.back, cap: true });
    const end = unit(sub(j[3], j[2])), back = unit(mad(f.name === 'Thumb' ? unit(add(HAND.back, mul(HAND.thumb, 0.55))) : HAND.back, end, -dot(HAND.back, end))), side = cross(end, back);
    o.paint = (s) => { const p = skinTone(s.p, s.n, s.ao, 0.08), q = sub(s.p, j[3]), a = dot(q, end), b = dot(q, side), up = dot(s.n, back), tip = smooth(-0.012, 0.006, a); p.c = mixV(p.c, [0.8, 0.45, 0.35], tip * 0.35); const w = f.r[3] * 0.72, nail = smooth(0.0006, -0.0006, Math.max(Math.abs(b) - w, Math.abs(a + 0.0012) - f.r[3] * 0.95, (Math.abs(b) / w) ** 2 * 0.004 - (a + f.r[3] + 0.0018))) * smooth(0.25, 0.4, up); p.c = mixV(p.c, a > f.r[3] * 0.62 ? [0.93, 0.82, 0.76] : [0.9, 0.62, 0.53], nail * 0.85); p.rough = lerp(p.rough, 0.28, nail); p.h = (p.h ?? 0) + nail * 0.00045; for (const k of [1, 2]) { const m = sub(s.p, j[k]), t = Math.abs(dot(m, unit(sub(j[k + 1], j[k - 1])))); p.h -= bell(t, 0, 0.0018) * 0.00035 + bell(t, 0.0034, 0.0014) * 0.0002; p.c = mixV(p.c, [0.66, 0.36, 0.27], bell(t, 0, 0.004) * 0.22); } return p; };
    o.skin = o.pos.map((p) => { const at = [0, 1, 2].map((k) => smooth(-0.0065, 0.0065, dot(sub(p, j[k]), unit(k ? sub(j[k + 1], j[k - 1]) : sub(j[1], j[0]))))), n = `LeftHand${f.name}`; return tidy([[B.LeftHand, 1 - at[0]], [B[`${n}1`], at[0] * (1 - at[1])], [B[`${n}2`], at[0] * at[1] * (1 - at[2])], [B[`${n}3`], at[0] * at[1] * at[2]]]); }); out.push(o);
  }
  for (const p of out) p.least = p.pos.map(() => 0.62); return out.flatMap(both);
}
export function body(): Part[] {
  const all: Field = (p) => melt(trunk(p), arm(p), 0.034);
  // The arm takes only a narrow web of the armpit with it when it goes up
  const sleeve: Field = (p) => Math.max(all(p), arm(p) - 0.01), a = rings('armL', 'skin', [[0.09, 1.335, -0.018], SHOULDER, mixV(SHOULDER, ELBOW, 0.5), ELBOW, mixV(ELBOW, WRIST, 0.5), WRIST], 48, 70, sleeve, { max: 0.075 }); a.paint = skinPaint; a.skin = a.pos.map((p) => { const w = armW(p), k = smooth(0.13, 0.17, p[0]); return tidy([...w.map(([b, q]): [number, number] => [b, b === B.LeftShoulder ? q * k : q]), [B.Spine2, (w.find((q) => q[0] === B.LeftShoulder)?.[1] ?? 0) * (1 - k)]]); });
  const chest = sheet('chest', 'skin', 96, 44, (u, v) => { const t = (u - 0.5) * TAU, level = v < 0.4, b = level ? 0 : ((v - 0.4) / 0.6) * 1.5, o: V = [0, level ? lerp(1.16, 1.27, v / 0.4) : 1.27, -0.018], d: V = [Math.sin(t) * Math.cos(b), Math.sin(b), Math.cos(t) * Math.cos(b)]; return mad(o, d, outward(all, o, d, 0.19)); }, (p) => grad(all, p)); chest.paint = skinPaint; chest.skin = chest.pos.map(trunkW);
  const l = rings('legL', 'skin', [[HIP[0], 0.86, HIP[2]], mixV(HIP, KNEE, 0.5), KNEE, mixV(KNEE, ANKLE, 0.5), add(ANKLE, [0, 0.02, 0.002])], 48, 84, leg, { max: 0.11 }); l.paint = skinPaint; l.skin = l.pos.map(legW);
  return [chest, ...both(a), ...both(l), ...hands(), ...jersey(), ...shorts(), ...shoes(), ...wrists()];
}

/** Windswept hair, sculpted lock by lock, and the red headband with its two loose ends. */
import { add, along, bell, between, clamp, cross, dot, frames, grad, lerp, mad, melt, mixV, mul, noise, outward, seed, sheet, smooth, sub, trim, turn, unit, type Dab, type Field, type Part, type Spot, type V } from './core';
import { RED, WHITE } from './body';
import { skull, throat } from './head';
import { B, TAILS } from './rig';

const TAU = Math.PI * 2, UP: V = [0, 1, 0];
/** Height of the middle of the band at an angle: 0 is the forehead, a half turn the back of the head. */
const bandY = (a: number): number => 1.6925 + 0.0215 * Math.cos(a), WIDE = 0.0168;
const lift = (a: number): number => lerp(0.0036, 0.0125, smooth(0.45, 1.25, Math.abs(a)));
const onSkull = (a: number, y: number, off: number): V => { const o: V = [0, y, -0.012], d: V = [Math.sin(a), 0, Math.cos(a)]; return mad(o, d, outward(skull, o, d, 0.2) + off); };
/** Where hair begins: free over the forehead, down to the ear in front of it, around it, and to the nape. */
const hairline = (a: number): number => { const q = Math.abs(a); return q < 1.1 ? 1.716 : q < 1.36 ? lerp(1.716, 1.612, smooth(1.1, 1.36, q)) : q < 1.6 ? lerp(1.612, 1.668, smooth(1.42, 1.58, q)) : lerp(1.668, 1.545, smooth(1.72, 2.25, q)); };

interface Lock { at: V; /** Where the wind takes it. */ flow: V; long: number; wide: number; thick: number; /** Height over the head on the way, and how far the tip leaves it. */ rise: number; flick: number; /** Bend to the side along the way. */ sway: number; /** Share of the way that stays on the head. */ hold: number }
const scalp: Field = (p) => melt(skull(p), throat(p), 0.03);
const NL = 10, ML = 12;
/** One lock: it comes out from under the hair in front of it, follows the head, and leaves it in a pointed, bent tip. */
function lock(name: string, l: Lock): Part {
  const step = l.long / NL, base: V[] = [l.at], ups: V[] = [grad(scalp, l.at)]; let d = unit(l.flow);
  for (let i = 1; i <= NL; i++) {
    const t = i / NL, p = base[i - 1], up = ups[i - 1], aim = turn(l.flow, up, l.sway * (t - 0.25)); d = unit(add(d, mul(aim, 0.5)));
    const flat = unit(mad(d, up, -dot(d, up))), on = 1 - smooth(l.hold, l.hold + 0.3, t); let q = mad(p, unit(mixV(d, flat, 0.35 + 0.65 * on)), step), h = scalp(q); const u = grad(scalp, q);
    if (h < 0 || on > 0) { q = mad(q, u, -h * (h < 0 ? 1 : on)); h = 0; } d = unit(sub(q, p)); base.push(q); ups.push(unit(mixV(up, u, 0.5)));
  }
  const pts = base.map((p, i) => mad(p, ups[i], -0.004 + (l.rise + 0.004) * smooth(0, 0.42, i / NL) + l.flick * (i / NL) ** 2.4)), side = pts.map((_, i) => unit(cross(unit(sub(pts[Math.min(NL, i + 1)], pts[Math.max(0, i - 1)])), ups[i]))), tops = pts.map((_, i) => unit(cross(side[i], unit(sub(pts[Math.min(NL, i + 1)], pts[Math.max(0, i - 1)]))))), phase = between(0, 6);
  const o = sheet(name, 'hair', ML, NL, (u, v) => {
    const i = Math.round(v * NL), a = u * TAU, c = Math.cos(a), s = Math.sin(a), body = (0.6 + 0.4 * smooth(0, 0.3, v)) * Math.max(0, 1 - v ** 2.5) ** 0.85, w = l.wide * body, comb = 1 + (s > 0 ? 0.17 * Math.cos(c * 6.5 + phase) + 0.05 * Math.cos(c * 13 + phase * 2) : 0) * smooth(0.02, 0.3, v);
    return add(pts[i], add(mul(side[i], c * w), mul(tops[i], (s > 0 ? s ** 0.75 * comb : s * 0.5) * l.thick * body ** 0.8)));
  }, undefined, (p, _u, v) => sub(p, pts[Math.round(v * NL)]));
  o.tile = 'locks'; o.paint = strands; o.skin = o.pos.map(() => [[B.Head, 1]]); return o;
}
const strands = (s: Spot): Dab => {
  const a = s.u * 60, w = Math.sin(s.v * 4) * 1.1 + Math.sin(s.v * 11) * 0.3, f = noise(a + w, s.v * 1.6, 3) * 0.55 + noise(a * 2.6 + w * 2, s.v * 2.4, 8) * 0.45, shine = bell(s.v, 0.4, 0.34), c = mixV([0.036, 0.031, 0.034], [0.125, 0.104, 0.104], clamp((f - 0.36) * 1.7) * (0.35 + 0.65 * shine));
  return { c, rough: 0.5 + 0.22 * (1 - f), h: f * 0.0006 };
};
export function hair(): Part[] {
  seed(20); const out: Part[] = [];
  /** A lock with one or two thinner ones at its sides, so that no two edges look alike. */
  const put = (l: Lock, more = 2): void => {
    out.push(lock(`strand${out.length}`, l)); const up = grad(scalp, l.at), x = unit(cross(l.flow, up));
    for (let i = 0; i < more; i++) { const s = i ? -1 : 1, at0 = mad(l.at, x, s * l.wide * between(0.55, 0.85)), at = mad(at0, grad(scalp, at0), -scalp(at0)); out.push(lock(`strand${out.length}`, { ...l, at, long: l.long * between(0.66, 0.94), wide: l.wide * between(0.42, 0.62), thick: l.thick * 0.85, rise: l.rise * between(0.75, 1.12), flick: l.flick * between(0.8, 1.7), sway: l.sway + s * between(0.1, 0.5) })); }
  };
  const on = (a: number, y: number): V => { const o: V = [0, y, -0.014], d: V = [Math.sin(a), 0, Math.cos(a)]; return mad(o, d, outward(scalp, o, d, 0.2)); }, over = (a: number, el: number): V => { const o: V = [0, 1.69, -0.014], d: V = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)]; return mad(o, d, outward(scalp, o, d, 0.2)); };
  const row = (n: number, a0: number, a1: number, at: (a: number, k: number) => V, make: (a: number, k: number) => Omit<Lock, 'at'>, more = 2): void => { for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, a = lerp(a0, a1, k) + (between(-0.22, 0.22) * (a1 - a0)) / n; put({ at: at(a, k), ...make(a, k) }, more); } };
  const cap = sheet('hairCap', 'hair', 64, 40, (u, v) => { const a = (u - 0.5) * TAU, b = lerp(-1.02, 1.55, v), o: V = [0, 1.665, -0.014], d: V = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]; return mad(o, d, outward(scalp, o, d, 0.2) + 0.0036 + 0.017 * smooth(1.722, 1.765, o[1] + d[1] * 0.11) * smooth(-0.9, 0.3, Math.cos(a))); }), { part: base } = trim(cap, (p) => p[1] - hairline(Math.atan2(p[0], p[2] + 0.012))); base.paint = (s) => { const k = strands({ ...s, u: s.u * 6, v: 0.7 }); k.c = mul(k.c, 0.6); return k; }; base.skin = base.pos.map(() => [[B.Head, 1]]); out.push(base);
  // Under the band, from the nape up to it
  const down = (a: number, back: number): V => unit([Math.sin(a) * 0.18, -1, -back + Math.cos(a) * 0.25]);
  row(6, 2.42, TAU - 2.42, (a) => on(a, 1.588), (a) => ({ flow: down(a, 0.12), long: between(0.055, 0.07), wide: 0.0165, thick: 0.0062, rise: 0.0045, flick: 0.006, sway: between(-0.5, 0.5), hold: 0.9 }));
  row(8, 2.05, TAU - 2.05, (a) => on(a, 1.628), (a) => ({ flow: down(a, 0.3), long: between(0.066, 0.086), wide: 0.0185, thick: 0.0075, rise: 0.0085, flick: 0.012, sway: between(-0.5, 0.5), hold: 0.75 }));
  row(9, 1.78, TAU - 1.78, (a) => on(a, 1.664), (a) => ({ flow: down(a, 0.55), long: between(0.074, 0.1), wide: 0.02, thick: 0.0085, rise: 0.0125, flick: 0.02, sway: between(-0.6, 0.4), hold: 0.6 }));
  for (const s of [-1, 1]) {
    for (const [a, long, wide] of [[1.2, 0.05, 0.0105], [1.31, 0.066, 0.012], [1.41, 0.06, 0.011]] as const) put({ at: on(a * s, 1.69), flow: unit([0, -1, -0.1]), long, wide, thick: 0.0045, rise: 0.0032, flick: 0.002, sway: s * -0.2, hold: 1 }, 1);
    for (const [a, long] of [[1.5, 0.074], [1.64, 0.08], [1.76, 0.082]] as const) put({ at: on(a * s, 1.688), flow: unit([s * 0.1, -0.52, -0.85]), long, wide: 0.0135, thick: 0.0066, rise: 0.0125, flick: 0.012, sway: s * 0.3, hold: 0.8 }, 1);
  }
  // Over the band. The wind comes from the front and from Alex's right: everything runs back and to the left, each row under the one before it.
  row(9, 1.95, TAU - 1.95, (a) => on(a, 1.694), (a) => ({ flow: unit([Math.sin(a) * 0.25 + 0.12, 0.02, -1]), long: between(0.062, 0.084), wide: 0.019, thick: 0.0088, rise: 0.0155, flick: 0.014, sway: between(-0.3, 0.6), hold: 0.4 }));
  row(8, 2.1, TAU - 2.1, (a) => over(a, 0.42), (a) => ({ flow: unit([Math.sin(a) * 0.25 + 0.2, 0.02, -1]), long: between(0.08, 0.108), wide: 0.0215, thick: 0.0098, rise: 0.018, flick: 0.018, sway: between(-0.3, 0.7), hold: 0.4 }));
  row(6, 2.0, TAU - 2.0, (a) => over(a, 0.86), (a) => ({ flow: unit([Math.sin(a) * 0.2 + 0.28, 0, -1]), long: between(0.1, 0.13), wide: 0.0235, thick: 0.0105, rise: 0.022, flick: 0.022, sway: between(-0.2, 0.7), hold: 0.42 }));
  for (const s of [-1, 1]) { row(4, 1.28 * s, 2.0 * s, (a) => on(a, 1.704), () => ({ flow: unit([0.08 + s * 0.04, 0.24, -1]), long: between(0.105, 0.135), wide: 0.0195, thick: 0.0095, rise: 0.0155, flick: 0.016, sway: -s * 0.25, hold: 0.55 })); row(3, 1.1 * s, 1.75 * s, (a) => over(a, 0.55), () => ({ flow: unit([0.2, 0.26, -1]), long: between(0.13, 0.155), wide: 0.0225, thick: 0.0108, rise: 0.0225, flick: 0.02, sway: 0.1, hold: 0.55 })); }
  row(5, -1.5, 1.5, (a) => over(a, 1.18), () => ({ flow: unit([0.36, 0.1, -1]), long: between(0.135, 0.165), wide: 0.026, thick: 0.0122, rise: 0.031, flick: 0.024, sway: between(-0.1, 0.5), hold: 0.5 }));
  row(6, -1.15, 1.15, (a) => over(a, 0.72), (a) => ({ flow: unit([Math.sin(a) * 0.12 + 0.36, 0.3, -1]), long: between(0.15, 0.18), wide: 0.0255, thick: 0.0128, rise: 0.0385, flick: 0.018, sway: between(0, 0.5), hold: 0.6 }));
  row(8, -1.22, 1.22, (a) => on(a, 1.722), (a, k) => ({ flow: unit([Math.sin(a) * 0.3 + 0.34, 0.6, -0.9]), long: lerp(0.15, 0.185, bell(k, 0.42, 0.6)) * between(0.92, 1.08), wide: 0.0235, thick: 0.0125, rise: lerp(0.02, 0.047, bell(k, 0.42, 0.62)), flick: 0.008, sway: between(0, 0.45), hold: 0.8 }));
  return out;
}
export function band(): Part[] {
  const bone = (o: Part): Part => { o.skin = o.pos.map(() => [[B.Head, 1]]); return o; }, out: Part[] = [];
  const ring = bone(sheet('band', 'cloth', 96, 16, (u, v) => { const a = (u - 0.5) * TAU, w = v * TAU, k = Math.cos(w), s = Math.sin(w), y = bandY(a) + Math.sign(s) * Math.abs(s) ** 0.75 * WIDE, crease = Math.sin(a * 9 + Math.sin(a * 4)) * 0.0004; return onSkull(a, y, lift(a) + (k > 0 ? 0.0032 * k ** 0.35 : 0.003 * k) + crease); }, undefined, (p, _u, v) => mul(unit([p[0], 0, p[2] + 0.012]), Math.cos(v * TAU)))); ring.paint = weave(0.56); out.push(ring);
  const knotAt: V = onSkull(Math.PI, bandY(Math.PI), lift(Math.PI) + 0.006), knot = bone(sheet('knot', 'cloth', 24, 16, (u, v) => { const a = u * TAU, b = v * Math.PI, r = 1 + 0.12 * Math.sin(a * 3 + b * 2) * Math.sin(b); return add(knotAt, [Math.sin(b) * Math.cos(a) * 0.0135 * r, Math.cos(b) * 0.0175 * r, Math.sin(b) * Math.sin(a) * 0.0105 * r]); }, undefined, (p) => sub(p, knotAt))); knot.paint = weave(0.05); out.push(knot);
  TAILS.forEach((line, i) => {
    const pts = Array.from({ length: 31 }, (_, k) => along(line, k / 30)), f = frames(pts, UP);
    const t = sheet(`tail${'AB'[i]}`, 'cloth', 12, 30, (u, v) => { const j = Math.round(v * 30), a = u * TAU, s = Math.sin(v * 6 + i * 2) * 0.5 * v, q = f[j], x = add(mul(q.x, Math.cos(s)), mul(q.y, Math.sin(s))), y = cross(q.t, x), w = lerp(0.0085, 0.0178, smooth(0, 0.35, v)) * (v > 0.999 ? 0.985 : 1), c = Math.cos(a), e = Math.sign(c) * Math.abs(c) ** 0.6, slant = v > 0.9 ? e * 0.011 * (v - 0.9) * 10 : 0; return add(mad(pts[j], q.t, slant), add(mul(x, e * w), mul(y, Math.sin(a) * 0.0016 + Math.sin(e * 2.2 + v * 9) * 0.0016))); }, undefined, (p, _u, v) => sub(p, pts[Math.round(v * 30)]));
    t.paint = weave(0.3, true); const n = 'AB'[i], ends = [0.12, 0.36, 0.62]; t.skin = t.pos.map((_, k) => { const v = t.uv[k][1], a = ends.map((e) => smooth(e - 0.13, e + 0.13, v)); return ([[B.Head, 1 - a[0]], [B[`Band${n}1`], a[0] * (1 - a[1])], [B[`Band${n}2`], a[1] * (1 - a[2])], [B[`Band${n}3`], a[2]]] as [number, number][]).filter((q) => q[1] > 0.004); }); out.push(t);
  });
  return out;
}
/** Red terry cloth with two white lines and stitched edges. */
const weave = (long: number, tail = false) => (s: Spot): Dab => {
  const across = tail ? Math.abs(Math.cos(s.u * TAU)) ** 0.6 : Math.abs(Math.sin(s.v * TAU)) ** 0.75, loops = noise(s.p[0] * 1300, s.p[1] * 1300, s.p[2] * 1300) - 0.5, line = smooth(0.05, 0.02, Math.abs(across - 0.62)), dash = Math.abs(((((tail ? s.v : s.u) * long) / 0.0052) % 1) - 0.5) < 0.3 ? 1 : 0, st = smooth(0.03, 0.01, Math.abs(across - 0.88)) * dash;
  let c: V = mul(RED, 0.92 + loops * 0.16); c = mixV(c, WHITE, line); c = mixV(c, [0.95, 0.7, 0.68], st * 0.6); return { c: mul(c, 1 - (1 - smooth(0.1, 0.8, s.ao)) * 0.35), rough: 0.86, h: loops * 0.00028 + st * 0.0003 };
};

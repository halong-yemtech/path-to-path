import { hash2 } from '../../shared/rng';
import { canvas } from './baker';

/**
 * The painter's kit behind all scenery. One sun stands in the upper left, light is warm and shade is cool,
 * and nature gets an outline in its own dark colour, so that only racers and man-made things carry black ink.
 */
export type G = CanvasRenderingContext2D;
/** A painted prop: `ax, ay` is the ground contact point inside the canvas, 0..1. */
export interface Prop { c: HTMLCanvasElement; ax: number; ay: number; scale: number }
export const INK = '#1b1a26';
/** Where the shadow of something one unit tall on screen falls: right and a little towards the viewer. */
export const SUN = { x: 0.62, y: 0.2 };
/** Props are painted larger than shown, so they stay crisp when zoomed in. */
const RES = 1.6;

const rgb = (h: string): [number, number, number] => {
  if (h[0] === '#') { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const m = h.match(/[\d.]+/g)!; return [+m[0], +m[1], +m[2]];
};
export function mix(a: string, b: string, t: number): string {
  const p = rgb(a), q = rgb(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const alpha = (c: string, a: number): string => `rgba(${rgb(c).join()},${a})`;
/** Warm light and cool shade of a colour. `k` runs from -1 (deep shade) to 1 (full sun). */
export const lit = (c: string, k: number): string => (k >= 0 ? mix(c, '#fff6b8', k * 0.62) : mix(c, '#122b46', -k * 0.78));
export const inkOf = (c: string): string => mix(c, '#141b2c', 0.74);
/** A repeatable stream of random numbers for one painting. */
export const stream = (seed: number) => { let i = 0; return (a = 0, b = 1) => a + hash2(++i, seed, 907) * (b - a); };

export function prop(w: number, h: number, ax: number, ay: number, draw: (g: G) => void, scale = 1): Prop {
  const [c, g] = canvas(Math.round(w * RES), Math.round(h * RES));
  g.scale(RES, RES);
  g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  return { c, ax: ax / w, ay: ay / h, scale: scale / RES };
}
/** Soft contact shade under an object. The long cast shadow is painted separately, see `castOf`. */
export function shadow(g: G, x: number, y: number, rx: number, ry: number, a = 0.34): void {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const q = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx); q.addColorStop(0, `rgba(14,22,40,${a})`); q.addColorStop(0.6, `rgba(14,22,40,${a * 0.7})`); q.addColorStop(1, 'rgba(14,22,40,0)');
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
}
export function blob(g: G, x: number, y: number, rx: number, ry: number, seed: number, rough = 0.22, n = 14): void {
  g.beginPath();
  const at = (k: number): [number, number] => { const i = ((k % n) + n) % n, a = (i / n) * 6.2832, q = 1 - rough / 2 + hash2(i, seed, 77) * rough; return [x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q]; };
  const m = (k: number): [number, number] => { const a = at(k), b = at(k + 1); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  g.moveTo(...m(-1)); for (let k = 0; k < n; k++) g.quadraticCurveTo(...at(k), ...m(k));
  g.closePath();
}

type Clump = [number, number, number];
export interface LeafStyle { leaf?: number; shape?: 'round' | 'long'; accent?: string; accents?: number; dense?: number }
/** Foliage: a ragged silhouette filled with hundreds of leaf dabs, dark ones first and sunlit ones last. */
export function foliage(g: G, clumps: Clump[], color: string, seed: number, o: LeafStyle = {}): void {
  const L = o.leaf ?? 4.6, r = stream(seed + 31), long = o.shape === 'long' ? 2.1 : 1.35;
  const dab = (x: number, y: number, s: number, a = r(0, 3.14)) => { g.beginPath(); g.ellipse(x, y, s * long, s, a, 0, 7); g.fill(); };
  const edge = clumps.flatMap(([x, y, R]) => { const n = Math.round(R * 0.95); return Array.from({ length: n }, (_, k) => { const a = (k / n) * 6.283 + r(-0.12, 0.12), q = R * r(0.93, 1.08); return [x + Math.cos(a) * q, y + Math.sin(a) * q, L * r(0.75, 1.25), a + 1.57 + r(-0.6, 0.6)] as const; }); });
  for (const [c, d] of [[inkOf(color), 1.7], [lit(color, -0.62), 0]] as [string, number][]) {
    g.fillStyle = c;
    for (const [x, y, R] of clumps) { g.beginPath(); g.arc(x, y, R + d * 0.6, 0, 7); g.fill(); }
    for (const [x, y, s, a] of edge) dab(x, y, s + d, a);
  }
  const top = Math.min(...clumps.map((c) => c[1] - c[2])), low = Math.max(...clumps.map((c) => c[1] + c[2]));
  const dabs: [number, number, number, number][] = [];
  clumps.forEach(([x, y, R], i) => {
    const n = Math.round(((R * R) / (L * L)) * 1.9 * (o.dense ?? 1));
    for (let k = 0; k < n; k++) {
      const a = r(0, 6.283), q = Math.sqrt(r()) * R * 0.98, dx = Math.cos(a) * q, dy = Math.sin(a) * q;
      const sun = (-dx * 0.5 - dy * 0.86) / R, high = 1 - (y + dy - top) / (low - top);
      dabs.push([x + dx, y + dy, sun * 0.62 + (high - 0.5) * 0.75 + r(-0.24, 0.24) + (i % 3) * 0.02, r(0.75, 1.25)]);
    }
  });
  dabs.sort((a, b) => a[2] - b[2]);
  const ramp = [-0.6, -0.42, -0.24, -0.08, 0.08, 0.26, 0.44, 0.66].map((k) => lit(color, k));
  for (const [x, y, s, z] of dabs) { g.fillStyle = ramp[Math.max(0, Math.min(7, Math.floor((s + 0.72) * 5.2)))]; dab(x, y, L * z * (s > 0.5 ? 0.78 : 1)); }
  if (o.accent) for (let k = 0; k < (o.accents ?? 10); k++) { const [x, y, R] = clumps[Math.floor(r(0, clumps.length))], a = r(0, 6.28), q = Math.sqrt(r()) * R * 0.9, px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; g.fillStyle = inkOf(o.accent); g.beginPath(); g.arc(px, py, 3.4, 0, 7); g.fill(); g.fillStyle = o.accent; g.beginPath(); g.arc(px, py, 2.6, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(px - 0.8, py - 0.9, 0.8, 0, 7); g.fill(); }
}

/** Tapered trunk with flared roots, bark and a sunlit side. `lean` moves the top sideways. */
export function trunk(g: G, x: number, y0: number, y1: number, w: number, color = '#7a5232', lean = 0, boughs: [number, number, number][] = []): void {
  const side = (o: number) => { g.beginPath(); g.moveTo(x - w * 1.05 - o, y0 + 2 + o * 0.6); g.quadraticCurveTo(x - w * 0.5 - o, y0 - 8, x - w * 0.42 - o + lean, y1); g.lineTo(x + w * 0.42 + o + lean, y1); g.quadraticCurveTo(x + w * 0.5 + o, y0 - 8, x + w * 1.05 + o, y0 + 2 + o * 0.6); g.quadraticCurveTo(x, y0 - 3 + o * 1.4, x - w * 1.05 - o, y0 + 2 + o * 0.6); };
  const branch = (o: number) => boughs.forEach(([bx, by, bw]) => { g.lineWidth = bw + o * 2; g.beginPath(); g.moveTo(x + lean * 0.7, y1 + 14); g.quadraticCurveTo(x + (bx - x) * 0.4 + lean, by + 14, bx, by); g.stroke(); });
  g.fillStyle = g.strokeStyle = inkOf(color); side(1.6); g.fill(); branch(1.6);
  g.fillStyle = g.strokeStyle = lit(color, -0.3); side(0); g.fill(); branch(0);
  g.save(); side(0); g.clip();
  g.fillStyle = color; g.fillRect(x - w * 2, y1, w * 2 + lean * 0.5, y0 - y1 + 6);
  g.fillStyle = lit(color, 0.45); g.fillRect(x - w * 2, y1, w * 1.72 + lean * 0.4, y0 - y1 + 6);
  const r = stream(Math.round(x * 13 + y1)); g.strokeStyle = alpha(inkOf(color), 0.5); g.lineWidth = 1;
  for (let k = 0; k < (y0 - y1) / 4; k++) { const px = x + r(-w * 0.8, w * 0.8), py = r(y1, y0); g.beginPath(); g.moveTo(px, py); g.lineTo(px + r(-1, 1) + 0.5, py + r(4, 10)); g.stroke(); }
  g.restore();
}

/** A boulder with a bright crown, a shaded flank, cracks and, if wanted, moss or snow on top. */
export function rock(g: G, x: number, y: number, r: number, color: string, seed: number, cover?: string): void {
  // Pebbles in the ground are painted in metres, boulders in pixels: every detail scales with the stone.
  if (r < 6) { const k = r / 20; g.save(); g.translate(x, y); g.scale(k, k); rock(g, 0, 0, 20, color, seed, cover); g.restore(); return; }
  const n = 9, R = stream(seed * 17 + 5), P: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R(-0.16, 0.16), q = r * R(0.84, 1.1); P.push([x + Math.cos(a) * q, y + Math.sin(a) * q * (Math.sin(a) > 0 ? 0.62 : 0.84)]); }
  const path = () => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
  path(); g.lineJoin = 'round'; g.strokeStyle = inkOf(color); g.lineWidth = Math.max(2.4, r * 0.09); g.stroke(); g.fillStyle = lit(color, -0.5); g.fill();
  g.save(); path(); g.clip();
  // The ridge separates crown, sunny flank and shaded flank.
  const ridge: [number, number] = [x + r * R(0.02, 0.2), y - r * R(0.02, 0.16)], peak: [number, number] = [x + r * R(0.05, 0.3), y - r * 0.95];
  const facet = (pts: [number, number][], c: string) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.fill(); };
  facet([[x - r * 1.3, y - r * 0.28], ridge, [x + r * 0.02, y + r], [x - r * 1.3, y + r]], lit(color, -0.12));
  facet([[x - r * 1.3, y - r * 0.28], [x - r * 0.4, y - r * 0.02], ridge, [x + r * 1.2, y - r * 0.34], peak, [x - r, y - r * 1.1]], lit(color, 0.34));
  facet([[x - r * 1.3, y - r * 0.4], [x - r * 0.5, y - r * 0.3], [x + r * 0.1, y - r * 0.5], peak, [x - r, y - r * 1.1]], lit(color, 0.62));
  for (let k = 0; k < r * 1.1; k++) { const px = x + R(-r, r), py = y + R(-r, r * 0.7); g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.16)' : alpha(inkOf(color), 0.2); g.beginPath(); g.ellipse(px, py, R(0.8, r * 0.09 + 1), R(0.6, 1.8), R(0, 3), 0, 7); g.fill(); }
  g.strokeStyle = alpha(inkOf(color), 0.6); g.lineWidth = Math.max(1, r * 0.035);
  for (let k = 0; k < 2 + (r > 30 ? 2 : 0); k++) { let px = x + R(-r * 0.6, r * 0.6), py = y + R(-r * 0.7, 0); g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 3; j++) { px += R(-r * 0.2, r * 0.2); py += R(r * 0.1, r * 0.26); g.lineTo(px, py); } g.stroke(); }
  if (cover) for (let k = 0; k < r * 2.4; k++) { const a = R(3.3, 6.1), q = r * R(0.45, 1.02), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q * 0.86; g.fillStyle = lit(cover, R(-0.35, 0.5)); g.beginPath(); g.ellipse(px, py, R(1.6, 3.6), R(1.2, 2.6), R(0, 3), 0, 7); g.fill(); }
  g.restore();
}

/** A few blades of grass, for the foot of things so they sit in the ground instead of on it. */
export function tuft(g: G, x: number, y: number, h: number, color: string, seed: number, n = 6): void {
  const r = stream(seed + 400);
  for (let k = 0; k < n; k++) { const px = x + r(-h * 0.6, h * 0.6), bend = r(-h * 0.5, h * 0.5), H = h * r(0.6, 1.1); g.strokeStyle = lit(color, r(-0.5, 0.45)); g.lineWidth = Math.max(0.12, h * 0.11); g.beginPath(); g.moveTo(px, y); g.quadraticCurveTo(px + bend * 0.2, y - H * 0.6, px + bend, y - H); g.stroke(); }
}

const casts = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** Blurred silhouette of a painted prop, used for the shadow it throws on the ground. */
export function castOf(p: Prop): HTMLCanvasElement {
  let c = casts.get(p.c);
  if (!c) {
    const k = 0.4; let g: G;
    [c, g] = canvas(p.c.width * k, p.c.height * k);
    g.filter = 'blur(1.6px)'; g.drawImage(p.c, 0, 0, c.width, c.height); g.filter = 'none';
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0c1a30'; g.fillRect(0, 0, c.width, c.height);
    casts.set(p.c, c);
  }
  return c;
}
/** Lay the shadow of a prop standing at x, y on the ground. `k` is the prop's size in ground units per canvas pixel. */
export function cast(g: G, p: Prop, x: number, y: number, k: number, tall = 1): void {
  const c = castOf(p), w = p.c.width * k, h = p.c.height * k;
  g.save(); g.transform(1, 0, -SUN.x * tall, -SUN.y * tall, x, y); g.drawImage(c, -p.ax * w, -p.ay * h, w, h); g.restore();
}

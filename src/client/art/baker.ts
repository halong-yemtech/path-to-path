/**
 * A tiny software renderer. Characters, vehicles and buildings are described with 3D primitives and
 * baked into sprites from any angle, so everything shares one light, one outline and one camera pitch.
 * Object space: x forward, y right, z up. The camera looks north and down.
 */
export type V3 = readonly [number, number, number];
type Ctx = CanvasRenderingContext2D;

const SIN = 0.62, COS = 0.785;
const LIGHT: V3 = [-0.45, -0.25, 0.86];
const INK = '#1b1a26';

/** One rule for light everywhere: sunlit sides turn a little warmer, shaded sides a little cooler. */
const shades = new Map<string, string>();
export function shade(hex: string, k: number): string {
  const key = `${hex}${k.toFixed(3)}`, known = shades.get(key); if (known) return known;
  if (shades.size > 20000) shades.clear();
  const n = parseInt(hex.slice(1, 7), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const v = k >= 0 ? `rgb(${f(r + (255 - r) * k)},${f(g + (250 - g) * k)},${f(b + (232 - b) * k * 0.94)})` : `rgb(${f(r * (1 + k * 1.06))},${f(g * (1 + k))},${f(b * (1 + k * 0.78))})`;
  shades.set(key, v);
  return v;
}
type P2 = readonly [number, number];
/** Convex outline around a set of points on the picture. */
function wrap(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q: P2[]) => { const o: P2[] = []; for (const c of q) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); } o.push(c); } o.pop(); return o; };
  return [...half(p), ...half(p.reverse())];
}
const RING = Array.from({ length: 14 }, (_, i): P2 => [Math.cos((i / 14) * 6.28319), Math.sin((i / 14) * 6.28319)]);
export interface Slice { at: V3; rx: number; ry: number }

interface Prim { depth: number; outline: (o: number) => void; paint: () => void }

export class Baker {
  private prims: Prim[] = [];
  private c: number;
  private s: number;
  constructor(readonly ctx: Ctx, readonly cx: number, readonly cy: number, readonly scale: number, yaw: number) {
    this.c = Math.cos(yaw); this.s = Math.sin(yaw);
  }
  private world(v: V3): V3 { return [v[0] * this.c - v[1] * this.s, v[0] * this.s + v[1] * this.c, v[2]]; }
  project(v: V3): [number, number, number] {
    const w = this.world(v);
    return [this.cx + w[0] * this.scale, this.cy + (w[1] * SIN - w[2] * COS) * this.scale, w[1] * COS + w[2] * SIN];
  }
  private add(depth: number, outline: Prim['outline'], paint: Prim['paint']): this { this.prims.push({ depth, outline, paint }); return this; }

  ball(at: V3, r: number, color: string, bias = 0): this {
    const [x, y, d] = this.project(at);
    const R = r * this.scale, g = this.ctx;
    return this.add(d + bias, (o) => { g.beginPath(); g.arc(x, y, R + o, 0, 7); g.fill(); }, () => {
      const q = g.createRadialGradient(x - R * 0.4, y - R * 0.45, R * 0.1, x, y, R * 1.05);
      q.addColorStop(0, shade(color, 0.28)); q.addColorStop(0.45, color); q.addColorStop(1, shade(color, -0.3));
      g.fillStyle = q; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
    });
  }
  rod(a: V3, b: V3, r: number, color: string, bias = 0): this {
    const p = this.project(a), q = this.project(b);
    const R = r * this.scale, g = this.ctx;
    const line = (w: number, dx = 0, dy = 0) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0] + dx, p[1] + dy); g.lineTo(q[0] + dx + 0.01, q[1] + dy); g.stroke(); };
    return this.add((p[2] + q[2]) / 2 + bias, (o) => { g.strokeStyle = INK; line(R * 2 + o * 2); }, () => {
      g.strokeStyle = shade(color, -0.24); line(R * 2);
      g.strokeStyle = color; line(R * 1.5, -R * 0.2, -R * 0.2);
      if (R > 2.4) { g.strokeStyle = shade(color, 0.22); line(R * 0.5, -R * 0.42, -R * 0.4); }
    });
  }
  /** How much a direction in object space faces the camera, -1..1. */
  facing(v: V3): number { const w = this.world(v); return (w[1] * COS + w[2] * SIN) / (Math.hypot(...v) || 1); }
  /** Tapered limb, rounded at both ends and lit from the upper left. */
  limb(a: V3, b: V3, ra: number, rb: number, color: string, bias = 0): this {
    const p = this.project(a), q = this.project(b), A = ra * this.scale, B = rb * this.scale, g = this.ctx;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.atan2(q[1] - p[1], q[0] - p[0]), one = L <= Math.abs(A - B) + 0.01, u = one ? 0 : Math.acos((A - B) / L);
    const shape = (o: number) => { g.beginPath(); if (one) { const m = A > B ? p : q; g.arc(m[0], m[1], Math.max(A, B) + o, 0, 7); } else { g.arc(p[0], p[1], A + o, t + u, t - u + 6.28319); g.arc(q[0], q[1], B + o, t - u, t + u); g.closePath(); } };
    return this.add((p[2] + q[2]) / 2 + bias, (o) => { shape(o); g.fill(); }, () => {
      let nx = -(q[1] - p[1]), ny = q[0] - p[0]; const l = Math.hypot(nx, ny);
      if (l < 1) { nx = 0.7; ny = 0.7; } else { nx /= l; ny /= l; if (nx * 0.7 + ny * 0.6 < 0) { nx = -nx; ny = -ny; } }
      const R = Math.max(A, B), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, f = g.createLinearGradient(mx - nx * R, my - ny * R, mx + nx * R, my + ny * R);
      f.addColorStop(0, shade(color, 0.2)); f.addColorStop(0.42, color); f.addColorStop(1, shade(color, -0.34));
      shape(0.7); g.fillStyle = shade(color, -0.62); g.fill(); shape(0); g.fillStyle = f; g.fill();
    });
  }
  /** Smooth solid through a stack of oval slices: bodies, hats, helmets, bags. */
  loft(slices: Slice[], color: string, bias = 0): this {
    const g = this.ctx, rings = slices.map((q) => RING.map(([c, s]): P2 => { const v = this.project([q.at[0] + c * q.rx, q.at[1] + s * q.ry, q.at[2]]); return [v[0], v[1]]; }));
    const hulls = rings.slice(1).map((r, i) => wrap([...rings[i], ...r])), all = hulls.flat(), d = slices.reduce((n, q) => n + this.project(q.at)[2], 0) / slices.length;
    const shape = () => { g.beginPath(); for (const h of hulls) { h.forEach((v, i) => (i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1]))); g.closePath(); } };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return this.add(d + bias, (o) => { shape(); g.lineJoin = 'round'; g.lineWidth = o * 2; g.strokeStyle = INK; g.stroke(); }, () => {
      const f = g.createLinearGradient(x0, y0 + (y1 - y0) * 0.1, x1, y0 + (y1 - y0) * 0.75); f.addColorStop(0, shade(color, 0.2)); f.addColorStop(0.4, color); f.addColorStop(1, shade(color, -0.36));
      shape(); g.lineJoin = 'round'; g.lineWidth = 1.4; g.strokeStyle = shade(color, -0.62); g.stroke(); g.fillStyle = f; g.fill();
    });
  }
  /** Part of a ball's surface around `axis`, up to `open` radians wide (at most a half ball): faces, hair lines, caps. */
  cap(at: V3, r: number, axis: V3, open: number | ((a: number) => number), color: string, bias = 0, line = false): this {
    const n = Math.hypot(...axis), ax: V3 = [axis[0] / n, axis[1] / n, axis[2] / n], [cx, cy, d] = this.project(at), R = r * this.scale, g = this.ctx;
    const h = Math.hypot(ax[0], ax[1]) || 1, u: V3 = [-ax[1] / h, ax[0] / h, 0], v: V3 = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]], pts: P2[] = [];
    let seen = 0;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 6.28319, t = Math.min(1.57, typeof open === 'number' ? open : open(a)), c = Math.cos(t), s = Math.sin(t), ca = Math.cos(a) * s, sa = Math.sin(a) * s;
      const w = this.world([ax[0] * c + u[0] * ca + v[0] * sa, ax[1] * c + u[1] * ca + v[1] * sa, ax[2] * c + u[2] * ca + v[2] * sa]);
      let x = w[0], y = w[1] * SIN - w[2] * COS; if (w[1] * COS + w[2] * SIN < 0) { const l = Math.hypot(x, y) || 1; x /= l; y /= l; } else seen++;
      pts.push([cx + x * R, cy + y * R]);
    }
    if (!seen && this.facing(ax) < 0) return this;
    const path = () => { g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); };
    return this.add(d + bias, (o) => { if (line) { path(); g.lineJoin = 'round'; g.lineWidth = o * 2; g.strokeStyle = INK; g.stroke(); } }, () => {
      const q = g.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.1, cx, cy, R * 1.05); q.addColorStop(0, shade(color, 0.24)); q.addColorStop(0.5, color); q.addColorStop(1, shade(color, -0.3));
      path(); g.lineJoin = 'round'; g.lineWidth = 1.3; g.strokeStyle = shade(color, -0.55); if (line) g.stroke(); g.fillStyle = q; g.fill();
    });
  }
  /** Ribbon around a round body: only the part on the near side of `centre` is drawn. */
  band(centre: V3, pts: V3[], width: number, color: string, bias = 0): this {
    const g = this.ctx, W = width * this.scale, runs: P2[][] = [[]];
    for (const p of pts) { if (this.facing([p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]]) > -0.05) { const q = this.project(p); runs[runs.length - 1].push([q[0], q[1]]); } else if (runs[runs.length - 1].length) runs.push([]); }
    const go = (w: number, c: string, dy = 0) => { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'butt'; g.lineJoin = 'round'; for (const r of runs) if (r.length > 1) { g.beginPath(); r.forEach((q, i) => (i ? g.lineTo(q[0], q[1] + dy) : g.moveTo(q[0], q[1] + dy))); g.stroke(); } };
    return this.add(this.project(centre)[2] + bias, () => {}, () => { go(W + 1.6, shade(color, -0.6)); go(W, shade(color, -0.12)); go(W * 0.5, shade(color, 0.16), -W * 0.2); });
  }
  /** Something flat on a ball's surface: eyes, brows, a mouth. Drawn in object units, squeezed towards the rim. */
  feature(at: V3, r: number, dir: V3, bias: number, draw: (g: Ctx, facing: number) => void): this {
    const f = this.facing(dir); if (f < 0.1) return this;
    const n = Math.hypot(...dir), c = this.project(at), q = this.project([at[0] + (dir[0] / n) * r, at[1] + (dir[1] / n) * r, at[2] + (dir[2] / n) * r]), g = this.ctx, a = Math.atan2(q[1] - c[1], q[0] - c[0]);
    return this.add(c[2] + bias, () => {}, () => { g.save(); g.translate(q[0], q[1]); g.scale(this.scale, this.scale); g.rotate(a); g.scale(Math.max(0.3, f), 1); g.rotate(-a); draw(g, f); g.restore(); });
  }
  /** Flat picture on a surface through `at`, with x along `u` and y along `v`, in object units. Hidden when it faces away. */
  decal(at: V3, u: V3, v: V3, draw: (g: Ctx) => void, bias = 0): this {
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (this.facing(n) < 0.08) return this;
    const o = this.project(at), a = this.project([at[0] + u[0], at[1] + u[1], at[2] + u[2]]), b = this.project([at[0] + v[0], at[1] + v[1], at[2] + v[2]]), g = this.ctx;
    return this.add(o[2] + bias, () => {}, () => { g.save(); g.transform(a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]); draw(g); g.restore(); });
  }
  /**
   * Smooth hull through rings of points, for car bodies. Every small face is lit on its own and may choose its own
   * colour, so windows, pillars and stripes are part of the body instead of boxes stuck onto it.
   */
  mesh(rings: V3[][], paint: (ring: number, k: number, n: V3) => string, o: { bias?: number; gloss?: number; caps?: boolean } = {}): this {
    const g = this.ctx, P = rings.map((r) => r.map((v) => this.project(v))), m = rings[0].length, faces: { p: number[][]; d: number; c: string }[] = [], gloss = o.gloss ?? 0.5;
    const face = (v: V3[], p: number[][], ring: number, k: number) => {
      const a: V3 = [v[1][0] - v[0][0] + v[2][0] - v[3][0], v[1][1] - v[0][1] + v[2][1] - v[3][1], v[1][2] - v[0][2] + v[2][2] - v[3][2]], b: V3 = [v[3][0] - v[0][0] + v[2][0] - v[1][0], v[3][1] - v[0][1] + v[2][1] - v[1][1], v[3][2] - v[0][2] + v[2][2] - v[1][2]];
      const n: V3 = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = Math.hypot(...n); if (l < 1e-6 || this.facing(n) < 0.01) return;
      const w = this.world([n[0] / l, n[1] / l, n[2] / l]), q = w[0] * -0.52 + w[1] * -0.2 + w[2] * 0.83, h = Math.max(0, w[0] * -0.3 + w[1] * 0.32 + w[2] * 0.9), t = q * 0.62 - 0.36 + gloss * h ** 18 * 0.8, c = paint(ring, k, [n[0] / l, n[1] / l, n[2] / l]);
      faces.push({ p, d: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4, c: c.startsWith('#') ? shade(c, Math.max(-0.6, Math.min(0.75, t))) : c });
    };
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < m; k++) { const j = (k + 1) % m; face([rings[i][k], rings[i + 1][k], rings[i + 1][j], rings[i][j]], [P[i][k], P[i + 1][k], P[i + 1][j], P[i][j]], i, k); }
    faces.sort((a, b) => a.d - b.d);
    const mid = P.flat().reduce((n, q) => n + q[2], 0) / (P.length * m);
    return this.add(mid + (o.bias ?? 0), (w) => { g.beginPath(); for (const f of faces) { f.p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); } g.lineJoin = 'round'; g.lineWidth = w * 2; g.strokeStyle = INK; g.stroke(); }, () => {
      g.lineJoin = 'round'; g.lineWidth = 0.9; for (const f of faces) { g.beginPath(); f.p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fillStyle = g.strokeStyle = f.c; g.fill(); g.stroke(); }
    });
  }
  /** Flat polygon, visible from both sides. */
  poly(pts: V3[], color: string, bias = 0, light = 0): this {
    const P = pts.map((v) => this.project(v));
    const g = this.ctx;
    const path = () => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    return this.add(P.reduce((s, p) => s + p[2], 0) / P.length + bias, (o) => { path(); g.lineWidth = o * 2; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); }, () => {
      path(); g.fillStyle = light ? shade(color, light) : color; g.fill();
      g.lineWidth = 0.7; g.strokeStyle = 'rgba(20,18,30,.35)'; g.stroke();
    });
  }
  disc(at: V3, r: number, color: string, bias = 0): this {
    return this.poly(Array.from({ length: 18 }, (_, i) => [at[0] + Math.cos((i / 18) * 6.2832) * r, at[1] + Math.sin((i / 18) * 6.2832) * r, at[2]] as V3), color, bias);
  }
  /** Upright wheel rolling along x. */
  wheel(at: V3, r: number, w: number, tyre: string, hub: string): this {
    const ring = (y: number, R: number): V3[] => Array.from({ length: 18 }, (_, i) => [at[0] + Math.cos((i / 18) * 6.2832) * R, at[1] + y, at[2] + Math.sin((i / 18) * 6.2832) * R]);
    const near = this.project([at[0], at[1] + 1, at[2]])[2] > this.project([at[0], at[1] - 1, at[2]])[2] ? 1 : -1;
    this.poly(ring((-near * w) / 2, r), shade2(tyre, -0.2));
    this.poly(ring((near * w) / 2, r), tyre, 0.05);
    return this.poly(ring((near * w) / 2, r * 0.55), hub, 0.1);
  }
  /** Thin spoked wheel for bicycles. */
  ring(at: V3, r: number, color: string, width = 0.7): this {
    const g = this.ctx;
    const P = Array.from({ length: 20 }, (_, i) => this.project([at[0] + Math.cos((i / 20) * 6.2832) * r, at[1], at[2] + Math.sin((i / 20) * 6.2832) * r]));
    const c = this.project(at);
    const path = () => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    return this.add(c[2], (o) => { path(); g.lineWidth = width * this.scale * 2 + o * 1.4; g.strokeStyle = INK; g.stroke(); }, () => {
      g.strokeStyle = 'rgba(230,235,240,.55)'; g.lineWidth = 0.6;
      for (let i = 0; i < 20; i += 4) { g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(P[i][0], P[i][1]); g.stroke(); }
      path(); g.lineWidth = width * this.scale * 2; g.strokeStyle = color; g.stroke();
    });
  }
  /** Box resting at z, with optional taper of the top. `deco` paints on visible side faces. */
  box(at: V3, size: V3, color: string, opt: { taper?: [number, number]; shift?: number; bias?: number; top?: string; tex?: Texture; deco?: (f: Face) => void } = {}): this {
    const [x, y, z] = at, [l, w, h] = size;
    const tx = opt.taper?.[0] ?? 1, ty = opt.taper?.[1] ?? 1, sh = opt.shift ?? 0;
    const B: V3[] = [[x - l / 2, y - w / 2, z], [x + l / 2, y - w / 2, z], [x + l / 2, y + w / 2, z], [x - l / 2, y + w / 2, z]];
    const T: V3[] = [[x + sh - (l * tx) / 2, y - (w * ty) / 2, z + h], [x + sh + (l * tx) / 2, y - (w * ty) / 2, z + h], [x + sh + (l * tx) / 2, y + (w * ty) / 2, z + h], [x + sh - (l * tx) / 2, y + (w * ty) / 2, z + h]];
    const mid = this.project([x, y, z + h / 2])[2] + (opt.bias ?? 0);
    const normals: V3[] = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]];
    const g = this.ctx;
    const faces: { p: [number, number, number][]; k: number; i: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const n = this.world(normals[i]);
      if (n[1] <= 0.02) continue;
      const k = n[0] * LIGHT[0] + n[1] * LIGHT[1];
      const j = (i + 1) % 4;
      faces.push({ p: [B[i], B[j], T[j], T[i]].map((v) => this.project(v)), k: k * 0.32 - 0.1, i });
    }
    const top = T.map((v) => this.project(v));
    const path = (P: number[][]) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    return this.add(mid, (o) => { g.lineJoin = 'round'; g.lineWidth = o * 2; g.strokeStyle = INK; for (const f of faces) { path(f.p); g.stroke(); } path(top); g.stroke(); }, () => {
      for (const f of faces) {
        path(f.p); g.fillStyle = shade(color, f.k); g.fill();
        const face = new Face(g, f.p, f.i, f.k, l, w, h);
        if (opt.tex) face.texture(opt.tex, this.scale);
        // Walls are brighter under the sky and darker where they meet the ground.
        const y0 = Math.min(f.p[2][1], f.p[3][1]), y1 = Math.max(f.p[0][1], f.p[1][1]);
        if (y1 - y0 > 12) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, 'rgba(255,250,224,.13)'); q.addColorStop(0.5, 'rgba(255,250,224,0)'); q.addColorStop(1, 'rgba(16,20,48,.24)'); path(f.p); g.fillStyle = q; g.fill(); }
        if (opt.deco) opt.deco(face);
      }
      path(top); g.fillStyle = opt.top ?? shade(color, 0.16); g.fill();
      g.lineWidth = 0.8; g.strokeStyle = 'rgba(20,18,30,.3)'; for (const f of faces) { path(f.p); g.stroke(); } path(top); g.stroke();
    });
  }
  /** Gabled roof with the ridge along x. */
  gable(at: V3, size: V3, color: string, wall: string, bias = 0): this {
    const [x, y, z] = at, [l, w, h] = size;
    const a: V3 = [x - l / 2, y - w / 2, z], b: V3 = [x + l / 2, y - w / 2, z], c: V3 = [x + l / 2, y + w / 2, z], d: V3 = [x - l / 2, y + w / 2, z];
    const r1: V3 = [x - l / 2 + l * 0.04, y, z + h], r2: V3 = [x + l / 2 - l * 0.04, y, z + h];
    const right = this.world([0, 1, 0]), fwd = this.world([1, 0, 0]);
    const mid = this.project([x, y, z + h / 2])[2] + bias;
    const lit = (n: V3) => (n[0] * LIGHT[0] + n[1] * LIGHT[1]) * 0.28 + 0.06;
    const g = this.ctx;
    const face = (pts: V3[], col: string, tiles: boolean) => {
      const P = pts.map((v) => this.project(v));
      const path = () => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
      return { path, paint: () => {
        path(); g.fillStyle = col; g.fill();
        if (tiles) {
          // Overlapping rows of rounded tiles, each a little different, with a bright ridge.
          g.save(); path(); g.clip();
          const at = (u: number, v: number): [number, number] => { const x0 = P[0][0] + (P[1][0] - P[0][0]) * u, y0 = P[0][1] + (P[1][1] - P[0][1]) * u, x1 = P[3][0] + (P[2][0] - P[3][0]) * u, y1 = P[3][1] + (P[2][1] - P[3][1]) * u; return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v]; };
          const slope = Math.hypot(P[3][0] - P[0][0], P[3][1] - P[0][1]), wide = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), rows = Math.max(3, Math.round(slope / 6.5)), cols = Math.max(4, Math.round(wide / 6.5));
          for (let j = rows - 1; j >= 0; j--) for (let i = -1; i <= cols; i++) {
            const u = (i + (j % 2 ? 0.5 : 0)) / cols, v = j / rows, a = at(u, v + 1.1 / rows), b = at(u + 1 / cols, v + 1.1 / rows), c1 = at(u + 1 / cols, v), d1 = at(u, v), m = at(u + 0.5 / cols, v - 0.34 / rows), k = Math.sin(i * 12.9 + j * 78.2) * 0.5;
            g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c1[0], c1[1]); g.quadraticCurveTo(m[0], m[1], d1[0], d1[1]); g.closePath();
            g.fillStyle = k > 0 ? `rgba(255,244,214,${k * 0.24})` : `rgba(20,16,40,${-k * 0.26})`; g.fill(); g.strokeStyle = 'rgba(20,16,36,.3)'; g.lineWidth = 0.7; g.stroke();
          }
          const e0 = at(0, 0.98), e1 = at(1, 0.98), f0 = at(0, 0.05), f1 = at(1, 0.05); g.lineWidth = 3; g.strokeStyle = 'rgba(255,246,220,.4)'; g.beginPath(); g.moveTo(...e0); g.lineTo(...e1); g.stroke(); g.lineWidth = 2; g.strokeStyle = 'rgba(20,16,40,.28)'; g.beginPath(); g.moveTo(...f0); g.lineTo(...f1); g.stroke();
          g.restore();
        }
        path(); g.lineWidth = 0.9; g.strokeStyle = 'rgba(20,18,30,.35)'; g.stroke();
      } };
    };
    const near = right[1] > 0 ? 1 : -1;
    const ends = [face([b, c, r2], shade(wall, lit(fwd) - 0.1), false), face([d, a, r1], shade(wall, lit([-fwd[0], -fwd[1], 0]) - 0.1), false)];
    const slopeA = face([a, b, r2, r1], shade(color, lit([-right[0], -right[1], 0])), true);
    const slopeB = face([d, c, r2, r1], shade(color, lit(right)), true);
    const order = [near > 0 ? slopeA : slopeB, fwd[1] > 0 ? ends[1] : ends[0], fwd[1] > 0 ? ends[0] : ends[1], near > 0 ? slopeB : slopeA];
    return this.add(mid, (o) => { g.lineJoin = 'round'; g.lineWidth = o * 2; g.strokeStyle = INK; for (const f of order) { f.path(); g.stroke(); } }, () => order.forEach((f) => f.paint()));
  }
  /** Arbitrary drawing at a depth, for signs and details. */
  custom(at: V3, draw: (g: Ctx, x: number, y: number, k: number) => void, bias = 0): this {
    const [x, y, d] = this.project(at);
    return this.add(d + bias, () => {}, () => draw(this.ctx, x, y, this.scale));
  }
  /** Draw a soft contact shadow, then outlines, then everything back to front. */
  render(outline = 1.5): void {
    const g = this.ctx;
    this.prims.sort((a, b) => a.depth - b.depth);
    if (outline > 0) { g.fillStyle = INK; for (const p of this.prims) { g.fillStyle = INK; p.outline(outline); } }
    for (const p of this.prims) p.paint();
    this.prims = [];
  }
}
const shade2 = (hex: string, k: number) => { const m = shade(hex, k).match(/\d+/g)!.map(Number); return `#${((m[0] << 16) | (m[1] << 8) | m[2]).toString(16).padStart(6, '0')}`; };

export type Texture = 'brick' | 'plank' | 'stone' | 'plaster' | 'panel';
/** Helper for painting windows and doors on a projected side face. */
export class Face {
  constructor(private g: Ctx, private p: [number, number, number][], readonly index: number, readonly light: number, readonly l: number, readonly w: number, readonly h: number) {}
  /** u along the wall 0..1, v up the wall 0..1. */
  at(u: number, v: number): [number, number] {
    const [a, b, c, d] = this.p;
    const x0 = a[0] + (b[0] - a[0]) * u, y0 = a[1] + (b[1] - a[1]) * u, x1 = d[0] + (c[0] - d[0]) * u, y1 = d[1] + (c[1] - d[1]) * u;
    return [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v];
  }
  private seam(u0: number, v0: number, u1: number, v1: number): void { const a = this.at(u0, v0), b = this.at(u1, v1); this.g.beginPath(); this.g.moveTo(a[0], a[1]); this.g.lineTo(b[0], b[1]); this.g.stroke(); }
  /** Surface of a wall. `scale` is pixels per unit, so bricks keep their size on every building. */
  texture(kind: Texture, scale: number): void {
    const g = this.g, L = this.index % 2 ? this.w : this.l, rnd = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + this.index * 17) * 43758.5; return v - Math.floor(v); };
    g.lineWidth = 0.7;
    if (kind === 'brick' || kind === 'stone') {
      const h = kind === 'brick' ? 2.1 : 3.6, rows = Math.max(2, Math.round(this.h / h)), cols = Math.max(2, Math.round(L / (h * 1.9)));
      for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const o = j % 2 ? 0.5 : 0, u0 = Math.max(0, (i + o) / cols), u1 = Math.min(1, (i + 1 + o) / cols), k = rnd(i, j); if (u1 <= u0) continue; this.rect(u0, j / rows, u1, (j + 1) / rows, k > 0.5 ? `rgba(255,240,214,${(k - 0.5) * 0.36})` : `rgba(30,16,30,${(0.5 - k) * 0.34})`, false); }
      g.strokeStyle = kind === 'brick' ? 'rgba(255,238,214,.24)' : 'rgba(36,30,44,.24)'; for (let j = 1; j < rows; j++) this.seam(0, j / rows, 1, j / rows);
    } else if (kind === 'plank') {
      const n = Math.max(3, Math.round(L / 3)); for (let i = 0; i < n; i++) { const k = rnd(i, 3); this.rect(i / n, 0, (i + 1) / n, 1, k > 0.5 ? `rgba(255,240,210,${(k - 0.5) * 0.3})` : `rgba(30,18,24,${(0.5 - k) * 0.34})`, false); g.strokeStyle = 'rgba(30,20,28,.34)'; this.seam(i / n, 0, i / n, 1); }
    } else if (kind === 'panel') {
      const n = Math.max(2, Math.round(L / 7)); g.strokeStyle = 'rgba(30,36,56,.2)'; for (let i = 1; i < n; i++) this.seam(i / n, 0, i / n, 1); this.seam(0, 0.5, 1, 0.5);
    } else for (let k = 0; k < 7; k++) { const p = this.at(rnd(k, 1), rnd(k, 2)); g.fillStyle = k % 2 ? 'rgba(255,252,236,.16)' : 'rgba(80,60,50,.1)'; g.beginPath(); g.ellipse(p[0], p[1], 3 + rnd(k, 5) * 5 * (scale / 2), 1.6 + rnd(k, 6) * 2, 0, 0, 7); g.fill(); }
  }
  /** Window with frame, sill and a reflection of the sky. `shut` adds shutters in that colour. */
  window(u0: number, v0: number, u1: number, v1: number, glass = '#7fb6d2', frame = '#f7f0de', shut?: string): void {
    const du = (u1 - u0) * 0.12, dv = (v1 - v0) * 0.1, m = (u0 + u1) / 2;
    if (shut) for (const [a, b] of [[u0 - (u1 - u0) * 0.42, u0], [u1, u1 + (u1 - u0) * 0.42]]) this.rect(Math.max(0.01, a), v0, Math.min(0.99, b), v1, shut);
    this.rect(u0 - du, v0 - dv, u1 + du, v1 + dv, frame); this.rect(u0, v0, u1, v1, glass, false);
    const g = this.g, a = this.at(u0, v1), b = this.at(u0 + (u1 - u0) * 0.6, v1), c = this.at(u0, v0 + (v1 - v0) * 0.3); g.fillStyle = 'rgba(255,255,255,.38)'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.fill();
    g.strokeStyle = frame; g.lineWidth = 1; this.seam(m, v0, m, v1); this.rect(u0 - du * 1.6, v0 - dv * 1.9, u1 + du * 1.6, v0 - dv * 0.7, frame);
  }
  rect(u0: number, v0: number, u1: number, v1: number, color: string, stroke = true): void {
    const g = this.g;
    g.beginPath();
    [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].forEach(([u, v], i) => { const q = this.at(u, v); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
    g.closePath(); g.fillStyle = color; g.fill();
    if (stroke) { g.lineWidth = 0.8; g.strokeStyle = 'rgba(20,18,30,.45)'; g.stroke(); }
  }
}

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}

const held: HTMLCanvasElement[] = [];
/**
 * A picture made from raw pixels, to be drawn into other canvases. The browser carries drawings out later than they are
 * called, while raw pixels are written at once. A canvas that is drawn, then overwritten or thrown away, can therefore
 * show up with its new content or with that of another picture. So every picture gets its own canvas, which nobody
 * changes, and the latest ones are kept until their drawings are surely done.
 */
export function pixels(img: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d', { willReadFrequently: true })!.putImageData(img, 0, 0);
  held.push(c); if (held.length > 60) held.shift();
  return c;
}

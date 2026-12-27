/**
 * Tools for sculpting a character in code: vectors, soft shapes that melt into each other, and meshes that are laid over
 * them in rings. A shape is a function that says how far a point is from its surface (negative inside).
 */
import { Worker } from 'node:worker_threads';

export type V = [number, number, number];
export type Field = (p: V) => number;

export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const mixV = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A soft bump: 1 in the middle, 0 at the distance `w`. */
export const bell = (v: number, mid: number, w: number): number => { const t = clamp(1 - Math.abs(v - mid) / w); return t * t * (3 - 2 * t); };
export const turn = (p: V, axis: V, a: number): V => { const c = Math.cos(a), s = Math.sin(a), d = dot(axis, p) * (1 - c), x = cross(axis, p); return [p[0] * c + x[0] * s + axis[0] * d, p[1] * c + x[1] * s + axis[1] * d, p[2] * c + x[2] * s + axis[2] * d]; };

let state = 7;
export const seed = (n: number): void => { state = n >>> 0; };
export const rnd = (): number => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const between = (a: number, b: number): number => a + rnd() * (b - a);
const hash = (x: number, y: number, z: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise between 0 and 1. */
export function noise(x: number, y: number, z = 0): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const l = (q: number) => lerp(lerp(hash(i, j, k + q), hash(i + 1, j, k + q), u), lerp(hash(i, j + 1, k + q), hash(i + 1, j + 1, k + q), u), v);
  return lerp(l(0), l(1), w);
}
export const fbm = (x: number, y: number, z = 0, n = 4): number => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y, z) * a; t += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z = z * 2.03 + 3.1; } return s / t; };

// --- Shapes ----------------------------------------------------------------------------------------------------
export const ball = (p: V, c: V, r: number): number => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
export const egg = (p: V, c: V, r: V): number => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], a = Math.hypot(x / r[0], y / r[1], z / r[2]), b = Math.hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return b < 1e-9 ? -Math.min(...r) : (a * (a - 1)) / b; };
/** An egg that is turned: `axis` is where its y points to. */
export const eggOn = (p: V, c: V, axis: V, r: V, front: V = [0, 0, 1]): number => { const y = unit(axis), x = unit(cross(y, front)), z = cross(x, y), d = sub(p, c); return egg([dot(d, x), dot(d, y), dot(d, z)], [0, 0, 0], r); };
/** A limb: from a to b, with a radius at each end. */
export const limb = (p: V, a: V, b: V, ra: number, rb = ra): number => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], q = p[0] - a[0], r = p[1] - a[1], s = p[2] - a[2], h = clamp((q * x + r * y + s * z) / (x * x + y * y + z * z)); return Math.hypot(q - x * h, r - y * h, s - z * h) - (ra + (rb - ra) * h); };
export const box = (p: V, c: V, h: V, r: number): number => { const x = Math.abs(p[0] - c[0]) - h[0] + r, y = Math.abs(p[1] - c[1]) - h[1] + r, z = Math.abs(p[2] - c[2]) - h[2] + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; };
/** Together, with a soft seam of the width k. */
export const melt = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** a without b, with a soft edge. */
export const carve = (a: number, b: number, k: number): number => -melt(-a, b, k);
/** How far p is from the way between a and b, in radii that change along it. */
export const way = (p: V, a: V, b: V): number => limb(p, a, b, 0, 0);
export const grad = (f: Field, p: V, e = 0.0006): V => unit([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
/** From a point inside, along d, to the surface. `max` is the longest way. */
export function outward(f: Field, o: V, d: V, max = 1): number {
  let t = 0, last = 0; const p: V = [0, 0, 0], at = (k: number): number => { p[0] = o[0] + d[0] * k; p[1] = o[1] + d[1] * k; p[2] = o[2] + d[2] * k; return f(p); };
  for (let i = 0; i < 90; i++) { const v = at(t); if (v > -1e-5) { let a = last, b = t; for (let q = 0; q < 14; q++) { const m = (a + b) / 2; if (at(m) > 0) b = m; else a = m; } return Math.min(max, (a + b) / 2); } last = t; t += Math.max(-v * 0.85, 0.0004); if (t >= max) return max; }
  return Math.min(t, max);
}
/** From a point outside, along d, to the surface. */
export function inward(f: Field, o: V, d: V, max = 1): number { let t = 0; for (let i = 0; i < 120 && t < max; i++) { const v = f(mad(o, d, t)); if (v < 1e-5) break; t += Math.max(v * 0.8, 0.00005); } return Math.min(t, max); }

// --- Meshes ------------------------------------------------------------------------------------------------------
export type Rect = [x: number, y: number, w: number, h: number];
export interface Spot { p: V; n: V; u: number; v: number; ao: number }
export interface Dab { c: V; rough: number; metal?: number; /** Height in metres, for the relief. */ h?: number }
export interface Part {
  name: string; mat: string; pos: V[]; nrm: V[]; uv: [number, number][]; tri: number[];
  /** Bones and their shares, at most four. */
  skin: [number, number][][];
  /** The same points in other expressions. */
  morphs: Record<string, { pos: V[]; nrm: V[] }>;
  ao: number[]; paint?: (s: Spot) => Dab; rect?: Rect;
  /** Parts with the same tile share one place in the texture. The dark in their corners is then kept in the points. */
  tile?: string;
  /** Moves too much to leave a lasting shade on what lies under it. */
  loose?: boolean;
  /** The least light each point gets: skin that only another expression uncovers must not be dark. */
  least?: number[];
  /** Pixels of its texture that one unit of u and v deserve, in metres. */
  size: [number, number];
  /** Fields across and along, as long as nothing has been cut away. */
  grid?: [number, number];
}
export const part = (name: string, mat: string): Part => ({ name, mat, pos: [], nrm: [], uv: [], tri: [], skin: [], morphs: {}, ao: [], size: [0.1, 0.1] });
/** Normals from the triangles around each point. Points at the same place share theirs. */
export function normals(pos: V[], tri: number[]): V[] {
  const n: V[] = pos.map(() => [0, 0, 0]), key = (p: V) => `${Math.round(p[0] * 2e5)},${Math.round(p[1] * 2e5)},${Math.round(p[2] * 2e5)}`, same = new Map<string, V>();
  for (let i = 0; i < tri.length; i += 3) { const a = pos[tri[i]], b = pos[tri[i + 1]], c = pos[tri[i + 2]], x = cross(sub(b, a), sub(c, a)); for (let k = 0; k < 3; k++) { const q = n[tri[i + k]]; q[0] += x[0]; q[1] += x[1]; q[2] += x[2]; } }
  pos.forEach((p, i) => { const k = key(p), s = same.get(k); if (s) { s[0] += n[i][0]; s[1] += n[i][1]; s[2] += n[i][2]; } else same.set(k, [...n[i]]); });
  return pos.map((p) => unit(same.get(key(p))!));
}
/**
 * A sheet of nu by nv fields. `at(u, v)` gives its points, u and v run from 0 to 1. A closed sheet meets itself at u = 1.
 * `n` gives the direction of the surface; without it the triangles decide. `out` says roughly where outside is, so that every
 * triangle can be turned the right way.
 */
export function sheet(name: string, mat: string, nu: number, nv: number, at: (u: number, v: number) => V, n?: (p: V, u: number, v: number) => V | null, out?: (p: V, u: number, v: number) => V): Part {
  const o = part(name, mat);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { o.pos.push(at(i / nu, j / nv)); o.uv.push([i / nu, j / nv]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; for (const t of [[a, b, c], [b, d, c]]) if (len(sub(o.pos[t[0]], o.pos[t[1]])) > 1e-7 && len(sub(o.pos[t[1]], o.pos[t[2]])) > 1e-7 && len(sub(o.pos[t[0]], o.pos[t[2]])) > 1e-7) o.tri.push(...t); }
  if (n || out) { let sum = 0; for (let i = 0; i < o.tri.length; i += 3) { const [a, b, c] = [o.tri[i], o.tri[i + 1], o.tri[i + 2]], x = cross(sub(o.pos[b], o.pos[a]), sub(o.pos[c], o.pos[a])), w = out ? out(o.pos[a], ...o.uv[a]) : n!(o.pos[a], ...o.uv[a]); if (w) sum += dot(x, w); } if (sum < 0) for (let i = 0; i < o.tri.length; i += 3) [o.tri[i + 1], o.tri[i + 2]] = [o.tri[i + 2], o.tri[i + 1]]; }
  o.nrm = normals(o.pos, o.tri); if (n) o.nrm = o.pos.map((p, i) => n(p, o.uv[i][0], o.uv[i][1]) ?? o.nrm[i]);
  let w = 0, h = 0; for (let j = 0; j <= nv; j += Math.max(1, nv >> 3)) { let s = 0; for (let i = 0; i < nu; i++) s += len(sub(o.pos[j * (nu + 1) + i], o.pos[j * (nu + 1) + i + 1])); w = Math.max(w, s); }
  for (let i = 0; i < nu; i += Math.max(1, nu >> 3)) { let s = 0; for (let j = 0; j < nv; j++) s += len(sub(o.pos[j * (nu + 1) + i], o.pos[(j + 1) * (nu + 1) + i])); h = Math.max(h, s); }
  o.size = [w, h]; o.grid = [nu, nv]; return o;
}
/** The same part with half the fields each way, for the lighter model. Parts that were cut to shape stay as they are. */
export function halve(o: Part): Part {
  if (!o.grid || o.grid.some((n) => n % 2 || n < 6) || o.tri.length < o.grid[0] * o.grid[1] * 5) return o;
  const [nu, nv] = o.grid, keep: number[] = []; for (let j = 0; j <= nv; j += 2) for (let i = 0; i <= nu; i += 2) keep.push(j * (nu + 1) + i);
  const l = <T>(a: T[]): T[] => keep.map((i) => a[i]), q: Part = { ...o, pos: l(o.pos), nrm: l(o.nrm), uv: l(o.uv), skin: l(o.skin), ao: l(o.ao), tri: [], grid: [nu / 2, nv / 2], morphs: Object.fromEntries(Object.entries(o.morphs).map(([k, m]) => [k, { pos: l(m.pos), nrm: l(m.nrm) }])) }, w = nu / 2 + 1;
  const add3 = (a: number, b: number, c: number): void => { const x = cross(sub(q.pos[b], q.pos[a]), sub(q.pos[c], q.pos[a])); if (len(x) < 1e-12) return; q.tri.push(...(dot(x, add(add(q.nrm[a], q.nrm[b]), q.nrm[c])) < 0 ? [a, c, b] : [a, b, c])); };
  for (let j = 0; j < nv / 2; j++) for (let i = 0; i < nu / 2; i++) { const a = j * w + i; add3(a, a + 1, a + w); add3(a + 1, a + w + 1, a + w); }
  return q;
}
/** Adds an expression to a sheet: the same points, moved. */
export function pose(o: Part, name: string, nu: number, nv: number, at: (u: number, v: number) => V, n?: (p: V, u: number, v: number) => V | null): void {
  const pos: V[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(at(i / nu, j / nv));
  let nrm = normals(pos, o.tri); if (n) nrm = pos.map((p, i) => n(p, o.uv[i][0], o.uv[i][1]) ?? nrm[i]);
  o.morphs[name] = { pos, nrm };
}
/** A frame that follows a line without twisting. */
export function frames(line: V[], up: V): { t: V; x: V; y: V }[] {
  const o: { t: V; x: V; y: V }[] = []; let x: V = up;
  for (let i = 0; i < line.length; i++) { const t = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])); x = unit(mad(x, t, -dot(x, t))); o.push({ t, x, y: cross(t, x) }); }
  return o;
}
/** A point on a smooth line through others. */
export function along(l: V[], t: number): V {
  const n = l.length - 1, i = Math.min(n - 1, Math.floor(clamp(t) * n)), k = clamp(t) * n - i, a = l[Math.max(0, i - 1)], b = l[i], c = l[i + 1], d = l[Math.min(n, i + 2)];
  const f = (q: 0 | 1 | 2) => 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k ** 3); return [f(0), f(1), f(2)];
}
/** A rope along a line. `r(t, a)` is its radius at the angle a; the ends close when the radius goes to zero. */
export function tube(name: string, mat: string, line: V[], nu: number, nv: number, r: (t: number, a: number) => number, up: V = [0, 0, 1], flat = 1, spin: (t: number) => number = () => 0): Part {
  const pts = Array.from({ length: nv + 1 }, (_, j) => along(line, j / nv)), f = frames(pts, up);
  return sheet(name, mat, nu, nv, (u, v) => { const j = Math.round(v * nv), a = u * Math.PI * 2, q = f[j], s = spin(v), c = Math.cos(a), d = Math.sin(a) * flat, k = r(v, a), x = c * Math.cos(s) - d * Math.sin(s), y = c * Math.sin(s) + d * Math.cos(s); return mad(mad(pts[j], q.x, x * k), q.y, y * k); }, undefined, (p, _u, v) => sub(p, pts[Math.round(v * nv)]));
}
/** Several parts of the same material as one, each with its own place in the texture. */
export function mirror(o: Part, name: string, swap: (bone: number) => number): Part {
  const m = (p: V): V => [-p[0], p[1], p[2]], tri: number[] = []; for (let i = 0; i < o.tri.length; i += 3) tri.push(o.tri[i], o.tri[i + 2], o.tri[i + 1]);
  return { ...o, name, pos: o.pos.map(m), nrm: o.nrm.map(m), uv: o.uv.map((q) => [q[0], q[1]]), tri, skin: o.skin.map((l) => l.map(([b, w]) => [swap(b), w])), morphs: Object.fromEntries(Object.entries(o.morphs).map(([k, q]) => [k, { pos: q.pos.map(m), nrm: q.nrm.map(m) }])), ao: [...o.ao] };
}
/** Keeps what lies where g is positive. New points are set exactly on the edge, so a cut is a clean line. Also returns that line. */
export function trim(o: Part, g: (p: V, u: number, v: number) => number): { part: Part; edge: V[][] } {
  const q = part(o.name, o.mat), val = o.pos.map((p, i) => g(p, o.uv[i][0], o.uv[i][1])), map = new Map<string, number>(), segs: [number, number][] = [];
  const keep = (i: number): number => { const k = `${i}`; if (!map.has(k)) { map.set(k, q.pos.length); q.pos.push(o.pos[i]); q.nrm.push(o.nrm[i]); q.uv.push(o.uv[i]); } return map.get(k)!; };
  const between_ = (i: number, j: number): number => { if (i > j) [i, j] = [j, i]; const k = `${i}-${j}`; if (!map.has(k)) { const t = val[i] / (val[i] - val[j]); map.set(k, q.pos.length); q.pos.push(mixV(o.pos[i], o.pos[j], t)); q.nrm.push(unit(mixV(o.nrm[i], o.nrm[j], t))); q.uv.push([lerp(o.uv[i][0], o.uv[j][0], t), lerp(o.uv[i][1], o.uv[j][1], t)]); } return map.get(k)!; };
  for (let i = 0; i < o.tri.length; i += 3) {
    const t = [o.tri[i], o.tri[i + 1], o.tri[i + 2]], inn = t.filter((k) => val[k] > 0);
    if (inn.length === 3) q.tri.push(...t.map(keep));
    else if (inn.length) { const poly: number[] = [], cut: number[] = []; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (val[a] > 0) poly.push(keep(a)); if (val[a] > 0 !== val[b] > 0) { const m = between_(a, b); poly.push(m); cut.push(m); } } for (let k = 2; k < poly.length; k++) q.tri.push(poly[0], poly[k - 1], poly[k]); if (cut.length === 2) segs.push([cut[0], cut[1]]); }
  }
  // Join the pieces of the edge to lines.
  const at = (i: number) => q.pos[i].map((x) => Math.round(x * 2e4)).join(), next = new Map<string, number[]>(); segs.forEach(([a, b], i) => { for (const e of [a, b]) { const k = at(e); next.set(k, [...(next.get(k) ?? []), i]); } });
  const used = new Set<number>(), edge: V[][] = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue; used.add(i); const l = [segs[i][0], segs[i][1]];
    for (const end of [1, 0]) for (;;) { const tip = end ? l[l.length - 1] : l[0], k = (next.get(at(tip)) ?? []).find((s) => !used.has(s)); if (k === undefined) break; used.add(k); const o_ = at(segs[k][0]) === at(tip) ? segs[k][1] : segs[k][0]; if (end) l.push(o_); else l.unshift(o_); }
    edge.push(l.map((k) => q.pos[k]));
  }
  q.size = o.size; q.paint = o.paint; return { part: q, edge };
}
/** The same line with points at even distances. */
export function even(l: V[], n: number, closed: boolean): V[] {
  const p = closed ? [...l, l[0]] : l, d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + len(sub(p[i], p[i - 1])));
  const all = d[d.length - 1]; let k = 0; return Array.from({ length: n + 1 }, (_, i) => { const s = (i / n) * all; while (k < d.length - 2 && d[k + 1] < s) k++; return mixV(p[k], p[k + 1], clamp((s - d[k]) / (d[k + 1] - d[k] || 1))); });
}
export const calm = (l: V[], closed: boolean, n = 3): V[] => { let p = l; const m = l.length - (closed ? 1 : 0); for (let q = 0; q < n; q++) { const o = p; p = o.map((a, i) => (!closed && (i === 0 || i === o.length - 1) ? a : mul(add(add(o[closed ? (i - 1 + m) % m : i - 1], mul(a, 2)), o[closed ? (i + 1) % m : i + 1]), 0.25))); } return p; };

// --- Light that does not reach the corners --------------------------------------------------------------------------------
interface Scene { N: Float64Array; T: Float64Array; ids: Uint32Array; P: Float64Array; from: number; to: number; rays: number; reach: number }
/** The share of the sky that the points from..to see. Stands on its own, because it also runs in other threads. */
function sky(o_: Scene): Float32Array {
  const { N, T, ids, P, from, to, rays, reach } = o_, S = new Int32Array(256), res = new Float32Array(to - from);
  const hit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number => {
    let best = reach, top = 1; S[0] = 0; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
    while (top) {
      const o = S[--top] * 8, x0 = (N[o] - ox) * ix, x1 = (N[o + 3] - ox) * ix, y0 = (N[o + 1] - oy) * iy, y1 = (N[o + 4] - oy) * iy, z0 = (N[o + 2] - oz) * iz, z1 = (N[o + 5] - oz) * iz;
      if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best)) continue;
      const c = N[o + 7], f = N[o + 6]; if (!c) { S[top++] = f; S[top++] = f + 1; continue; }
      for (let i = f; i < f + c; i++) {
        const t = ids[i] * 9, ex = T[t + 3], ey = T[t + 4], ez = T[t + 5], fx = T[t + 6], fy = T[t + 7], fz = T[t + 8], hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz; if (det > -1e-14 && det < 1e-14) continue;
        const inv = 1 / det, sx = ox - T[t], sy = oy - T[t + 1], sz = oz - T[t + 2], u = (sx * hx + sy * hy + sz * hz) * inv; if (u < 0 || u > 1) continue;
        const gx = sy * ez - sz * ey, gy = sz * ex - sx * ez, gz = sx * ey - sy * ex, v = (dx * gx + dy * gy + dz * gz) * inv; if (v < 0 || u + v > 1) continue; const w = (fx * gx + fy * gy + fz * gz) * inv; if (w > 0.0006 && w < best) best = w;
      }
    }
    return best;
  };
  for (let i = from; i < to; i++) {
    // Two directions across the surface, then rays spread evenly over the half of the sky above it
    const o = i * 6, m0 = P[o + 3], m1 = P[o + 4], m2 = P[o + 5], up = Math.abs(m1) > 0.9; let x0 = up ? 0 : m2, x1 = up ? -m2 : 0, x2 = up ? m1 : -m0; const l = Math.hypot(x0, x1, x2) || 1; x0 /= l; x1 /= l; x2 /= l;
    const y0 = m1 * x2 - m2 * x1, y1 = m2 * x0 - m0 * x2, y2 = m0 * x1 - m1 * x0; let s = 0;
    for (let k = 0; k < rays; k++) { const c = Math.sqrt((k + 0.5) / rays), q = k * 2.39996, r = Math.sqrt(1 - c * c), a = Math.cos(q) * r, b = Math.sin(q) * r, t = hit(P[o] + m0 * 0.0014, P[o + 1] + m1 * 0.0014, P[o + 2] + m2 * 0.0014, x0 * a + y0 * b + m0 * c, x1 * a + y1 * b + m1 * c, x2 * a + y2 * b + m2 * c); s += t >= reach ? 1 : (t / reach) ** 0.6 * 0.85; }
    res[i - from] = s / rays;
  }
  return res;
}
/** Asks how much of the sky every point sees, against all parts together. The work is shared between a few threads. */
export async function shade(parts: Part[], rays = 40, reach = 0.22, threads = 4): Promise<void> {
  let n = 0, count = 0; const solid = parts.filter((p) => !p.loose); for (const p of solid) n += p.tri.length / 3; for (const p of parts) { count += p.pos.length; }
  const own = (k: number): Float64Array<SharedArrayBuffer> => new Float64Array(new SharedArrayBuffer(k * 8)), T = own(n * 9), mid = new Float64Array(n * 3), ids = new Uint32Array(new SharedArrayBuffer(n * 4)).map((_, i) => i), P = own(count * 6); let q = 0, c_ = 0;
  for (const p of parts) for (let i = 0; i < p.pos.length; i++, c_++) for (let k = 0; k < 3; k++) { P[c_ * 6 + k] = p.pos[i][k]; P[c_ * 6 + 3 + k] = p.nrm[i][k]; }
  for (const p of solid) for (let i = 0; i < p.tri.length; i += 3, q++) { const a = p.pos[p.tri[i]], b = p.pos[p.tri[i + 1]], c = p.pos[p.tri[i + 2]]; for (let k = 0; k < 3; k++) { T[q * 9 + k] = a[k]; T[q * 9 + 3 + k] = b[k] - a[k]; T[q * 9 + 6 + k] = c[k] - a[k]; mid[q * 3 + k] = (a[k] + b[k] + c[k]) / 3; } }
  // A tree of boxes: [low x y z, high x y z, first child or first triangle, number of triangles]
  const N = own(n * 16); let used = 1;
  const build = (at: number, from: number, to: number): void => {
    const o = at * 8; for (let k = 0; k < 3; k++) { N[o + k] = 1e9; N[o + 3 + k] = -1e9; }
    for (let i = from; i < to; i++) { const t = ids[i] * 9; for (let k = 0; k < 3; k++) { const a = T[t + k], b = a + T[t + 3 + k], c = a + T[t + 6 + k]; N[o + k] = Math.min(N[o + k], a, b, c); N[o + 3 + k] = Math.max(N[o + 3 + k], a, b, c); } }
    if (to - from <= 4) { N[o + 6] = from; N[o + 7] = to - from; return; }
    const dx = N[o + 3] - N[o], dy = N[o + 4] - N[o + 1], dz = N[o + 5] - N[o + 2], ax = dx > dy && dx > dz ? 0 : dy > dz ? 1 : 2; ids.subarray(from, to).sort((a, b) => mid[a * 3 + ax] - mid[b * 3 + ax]);
    const h = (from + to) >> 1, l = used; used += 2; N[o + 6] = l; N[o + 7] = 0; build(l, from, h); build(l + 1, h, to);
  };
  build(0, 0, n);
  const code = `const __name = (f) => f; const { workerData, parentPort } = require('node:worker_threads'); parentPort.postMessage((${sky.toString()})(workerData));`, each = Math.ceil(count / threads);
  const done = await Promise.all(Array.from({ length: threads }, (_, i) => new Promise<Float32Array>((ok, no) => { const w = new Worker(code, { eval: true, workerData: { N, T, ids, P, from: Math.min(count, i * each), to: Math.min(count, (i + 1) * each), rays, reach } satisfies Scene }); w.once('message', ok); w.once('error', no); })));
  let k = 0; for (const p of parts) p.ao = p.pos.map((_, i) => { const v = done[Math.floor(k / each)][k % each]; k++; return Math.max(v, p.least?.[i] ?? 0); });
}

import { GRID, GRID_STEP, gridLane, gridRow } from '../../shared/map/geometry';
import { REGIONS, type RegionId, type TerrainId } from '../../shared/data/terrain';
import type { MapEdge, MapNode } from '../../shared/map/types';
import { clamp, hash2, valueNoise } from '../../shared/rng';
import { canvas, pixels } from '../art/baker';
import { alpha, blob, cast, inkOf, lit, mix, rock, stream, tuft, type G } from '../art/paint';
import { building, lighthouse } from '../art/props';
import { DECOR } from '../art/scenery';
import { groundFill, groundTile, roadFill, waterFill } from './materials';
import { PX, ROAD, sceneryIn, type Terrain } from './terrain';

/**
 * Paints the island in rectangular pieces: land with relief and cliffs, water, roads that grow into each other
 * at junctions, building lots, roadside furniture and the shadows of everything that stands still.
 * It is a generator, so the caller can spread one piece over several frames.
 */
export interface PaintOptions { detail: boolean; hiddenTrails: boolean }

const GREEN: ReadonlySet<RegionId> = new Set(['start', 'forest', 'highway', 'village', 'valley', 'plains', 'swamp', 'coast', 'farmland', 'jungle']);
const SOFT: ReadonlySet<TerrainId> = new Set(['dirt', 'grass', 'forest', 'dense', 'sand']);
const N = (x: number, y: number, s: number) => valueNoise(x, y, s) - 0.5;

// --- Road shapes --------------------------------------------------------------------------
interface Line { n: number; x: Float32Array; y: Float32Array; tx: Float32Array; ty: Float32Array; box: [number, number, number, number]; shapes: Map<string, Path2D> }
const lines = new WeakMap<MapEdge, Line>();
/** A road resampled once per metre. */
function line(e: MapEdge): Line {
  let l = lines.get(e);
  if (l) return l;
  const n = Math.max(2, Math.ceil(e.length) + 1), x = new Float32Array(n), y = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n), box: Line['box'] = [1e9, 1e9, -1e9, -1e9];
  for (let k = 0, i = 1; k < n; k++) {
    const s = (k / (n - 1)) * e.length;
    while (i < e.cum.length - 1 && e.cum[i] < s) i++;
    const f = (s - e.cum[i - 1]) / (e.cum[i] - e.cum[i - 1] || 1);
    x[k] = e.pts[i * 2 - 2] + (e.pts[i * 2] - e.pts[i * 2 - 2]) * f; y[k] = e.pts[i * 2 - 1] + (e.pts[i * 2 + 1] - e.pts[i * 2 - 1]) * f;
    box[0] = Math.min(box[0], x[k]); box[1] = Math.min(box[1], y[k]); box[2] = Math.max(box[2], x[k]); box[3] = Math.max(box[3], y[k]);
  }
  for (let k = 0; k < n; k++) { const a = Math.max(0, k - 2), b = Math.min(n - 1, k + 2), dx = x[b] - x[a], dy = y[b] - y[a], q = Math.hypot(dx, dy) || 1; tx[k] = dx / q; ty[k] = dy / q; }
  lines.set(e, (l = { n, x, y, tx, ty, box, shapes: new Map() }));
  return l;
}
/** Outline of a road whose edges wander. `grow` widens it, `rough` is how far the edge strays. */
function ribbon(e: MapEdge, grow: number, rough: number, salt = 0): Path2D {
  const l = line(e), key = `${grow}|${rough}|${salt}`;
  let p = l.shapes.get(key);
  if (p) return p;
  p = new Path2D();
  const at = (k: number, side: number) => { const w = e.half + grow + (rough ? N(k * 0.16, side * 7 + salt, e.id) * rough * 1.7 + N(k * 0.7, side * 9 + salt, e.id + 50) * rough * 0.8 : 0); return [l.x[k] - l.ty[k] * w * side, l.y[k] + l.tx[k] * w * side] as const; };
  for (let k = 0; k < l.n; k++) { const q = at(k, 1); if (k) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }
  for (let k = l.n - 1; k >= 0; k--) { const q = at(k, -1); p.lineTo(q[0], q[1]); }
  p.closePath();
  l.shapes.set(key, p);
  return p;
}
/** A line that runs along the road at a distance from its middle, with a little wobble. */
function along(e: MapEdge, off: number, wobble = 0, from = 0, to = 1e9, drop = 0): Path2D {
  const l = line(e), key = `a${off}|${wobble}|${from}|${to}|${drop}`;
  let p = l.shapes.get(key);
  if (p) return p;
  p = new Path2D();
  for (let k = Math.max(0, Math.round(from)), first = true; k < Math.min(l.n, to); k++) { const o = off + (wobble ? N(k * 0.11, off, e.id + 9) * wobble : 0), x = l.x[k] - l.ty[k] * o, y = l.y[k] + l.tx[k] * o + drop; if (first) p.moveTo(x, y); else p.lineTo(x, y); first = false; }
  l.shapes.set(key, p);
  return p;
}

const runs = new Map<string, [number, number][]>();
/** Stretches where a line beside the road is not covered by another road, so kerbs and markings end where roads meet. */
function open(T: Terrain, e: MapEdge, off: number, room = 0.2): [number, number][] {
  const key = `${T.map.seed}|${e.id}|${off.toFixed(2)}`; let v = runs.get(key);
  if (v) return v;
  v = []; const l = line(e); let from = -1;
  for (let k = 0; k <= l.n; k++) { const ok = k > 10 && k < l.n - 10 && T.roadGap(l.x[k] - l.ty[k] * off, l.y[k] + l.tx[k] * off, e.id) > room && !(k < 17 || k > l.n - 18 ? T.yard(l.x[k] - l.ty[k] * off, l.y[k] + l.tx[k] * off, 2) : false); if (ok && from < 0) from = k; if (!ok && from >= 0) { if (k - from > 3) v.push([from, k]); from = -1; } }
  if (runs.size > 3000) runs.clear();
  runs.set(key, v);
  return v;
}

const PAVED: Record<TerrainId, number> = { asphalt: 9, cobble: 8, steps: 7, swamp: 3, rocky: 5, dirt: 6, climb: 0, sand: 4, snow: 5, forest: 5, grass: 4, dense: 3, cave: 2, river: 0 };
interface Joint { path: Path2D; wide: Path2D; terrain: TerrainId; reach: number; gaps: number[]; mixed: boolean }
const joints = new WeakMap<MapNode, Joint>();
/** The surface where roads meet: every pair of neighbours is joined by a curve, the way traffic wears a corner. */
export function joint(T: Terrain, n: MapNode): Joint {
  let j = joints.get(n);
  if (j) return j;
  const arms = [...n.in.map((id) => ({ e: T.map.edges[id], out: false })), ...n.out.map((id) => ({ e: T.map.edges[id], out: true }))].filter((a) => !a.e.hidden && a.e.terrain !== 'river');
  const reach = 19;
  const pts = arms.map(({ e, out }) => {
    const l = line(e), k = Math.min(l.n - 1, reach), i = out ? k : l.n - 1 - k, s = out ? 1 : -1, w = e.half + 0.1, tx = l.tx[i] * s, ty = l.ty[i] * s;
    return { a: Math.atan2(l.y[i] - n.y, l.x[i] - n.x), l: [l.x[i] + ty * w, l.y[i] - tx * w], r: [l.x[i] - ty * w, l.y[i] + tx * w], w };
  }).sort((p, q) => p.a - q.a);
  const kinds = arms.map((a) => a.e.terrain).sort((a, b) => PAVED[b] - PAVED[a]);
  const terrain = kinds.find((t) => t !== 'climb' && t !== 'cave' && t !== 'swamp') ?? 'dirt';
  const shape = (grow: number) => {
    const p = new Path2D();
    if (pts.length < 2) { p.arc(n.x, n.y, 9 + grow, 0, 7); return p; }
    pts.forEach((q, i) => {
      const m = pts[(i + 1) % pts.length]; let gap = m.a - q.a; if (gap <= 0) gap += Math.PI * 2;
      const mid = q.a + gap / 2, half = Math.max(q.w, m.w), d = gap > 2.6 ? half + 2.2 : clamp((half + 1.2) / Math.sin(gap / 2), half, reach * 0.92);
      const out = (v: number[]) => [v[0] + Math.cos(mid) * grow, v[1] + Math.sin(mid) * grow] as const, A = out(q.r), B = out(m.l);
      if (!i) p.moveTo(A[0], A[1]); else p.lineTo(A[0], A[1]);
      if (gap > 2.6) { for (const f of [0.3, 0.5, 0.7]) { const a = q.a + gap * f; p.lineTo(n.x + Math.cos(a) * (d + grow), n.y + Math.sin(a) * (d + grow)); } p.lineTo(B[0], B[1]); }
      else p.quadraticCurveTo(n.x + Math.cos(mid) * (d + grow), n.y + Math.sin(mid) * (d + grow), B[0], B[1]);
    });
    p.closePath();
    return p;
  };
  const gaps = pts.map((q, i) => { let gap = (pts[(i + 1) % pts.length]?.a ?? q.a) - q.a; if (gap <= 0) gap += Math.PI * 2; return [gap, q.a + gap / 2]; }).sort((a, b) => b[0] - a[0]).map((q) => q[1]);
  joints.set(n, (j = { path: shape(0), wide: shape(0.7), terrain, reach, gaps, mixed: new Set(kinds).size > 1 }));
  return j;
}

// --- Scratch canvases ---------------------------------------------------------------------
const pads = new Map<string, G>();
/** An empty canvas of the same size and transform as the target. */
function pad(like: G, name: string): G {
  const key = `${name}${like.canvas.width}x${like.canvas.height}`; let g = pads.get(key);
  if (!g) pads.set(key, (g = canvas(like.canvas.width, like.canvas.height)[1]));
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.setTransform(like.getTransform());
  g.lineJoin = 'round'; g.lineCap = 'round';
  return g;
}
function stamp(g: G, from: G, a = 1): void { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage(from.canvas, 0, 0); g.restore(); }

// --- Land ----------------------------------------------------------------------------------
const pals = new Map<RegionId, [number, number, number][]>();
const pal = (r: RegionId) => { let p = pals.get(r); if (!p) pals.set(r, (p = REGIONS[r].ground.map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }))); return p; };

/** Ground cells larger than this many metres belong to the picture of the whole island, which is only a stand-in until the real ground is painted. */
const SKETCH = 12;
function* land(g: G, T: Terrain, x0: number, y0: number, x1: number, y1: number, step: number, detail: boolean): Generator<void> {
  const w = Math.ceil((x1 - x0) / step) + 3, h = Math.ceil((y1 - y0) / step) + 3, ox = Math.floor(x0 / step) * step - step / 2, oy = Math.floor(y0 / step) * step - step / 2, seed = T.map.seed;
  const img = new ImageData(w, h), who = new Uint8Array(w * h), seen = new Set<number>();
  const water = T.riverNear(x0 - 30, y0 - 30, x1 + 30, y1 + 30);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = ox + (i + 0.5) * step, y = oy + (j + 0.5) * step;
    // Regions meet in ragged patches, not in an airbrushed line.
    const r = T.regionAt(x + N(x / 7, y / 7, seed + 71) * 17 + N(x / 2.4, y / 2.4, seed + 72) * 6, y + N(x / 7 + 40, y / 7, seed + 73) * 17 + N(x / 2.4, y / 2.4 + 40, seed + 74) * 6), id = T.regions.indexOf(r);
    who[j * w + i] = id; seen.add(id);
    const [a, b] = pal(r), n = clamp(valueNoise(x / 34, y / 34, seed + 9) * 0.65 + valueNoise(x / 9, y / 9, seed + 3) * 0.5 - 0.08, 0, 1);
    let light = (T.swell(x - 5, y - 6, r) - T.swell(x + 5, y + 6, r)) * -1;
    let R = a[0] + (b[0] - a[0]) * n, G2 = a[1] + (b[1] - a[1]) * n, B = a[2] + (b[2] - a[2]) * n;
    if (detail) {
      const gap = T.roadGap(x, y), worn = clamp(1 - (gap - 0.4 + N(x / 3, y / 3, 5) * 5) / 3.4, 0, 1) * 0.42;
      if (worn > 0 && r !== 'snow' && r !== 'city') { R += (168 - R) * worn; G2 += (136 - G2) * worn; B += (84 - B) * worn; }
      if (water) { const d = T.riverGap(x, y), wet = clamp(1 - (d - 4) / 16, 0, 1) * 0.3; if (wet > 0) { R *= 1 - wet * 0.8; G2 *= 1 - wet * 0.28; B *= 1 - wet * 0.5; } }
    }
    light = clamp(light, -0.34, 0.34);
    const t = light > 0 ? [255, 246, 196] : [18, 40, 78], k = Math.abs(light), p = (j * w + i) * 4;
    img.data[p] = R + (t[0] - R) * k; img.data[p + 1] = G2 + (t[1] - G2) * k; img.data[p + 2] = B + (t[2] - B) * k; img.data[p + 3] = 255;
  }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(pixels(img), ox, oy, w * step, h * step);
  if (step > SKETCH) return; // seen from this far away the ground has no grain
  yield;
  const names = new Map<string, number[]>();
  for (const id of seen) { const t = groundTile(T.regions[id]); names.set(t, [...(names.get(t) ?? []), id]); }
  for (const [name, ids] of names) {
    if (names.size === 1) { g.fillStyle = groundFill(g, name); g.fillRect(x0, y0, x1 - x0, y1 - y0); continue; }
    const s = pad(g, 'mask'); s.fillStyle = groundFill(s, name); s.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let k = 0; k < who.length; k++) img.data[k * 4 + 3] = ids.includes(who[k]) ? 255 : 0;
    s.globalCompositeOperation = 'destination-in'; s.imageSmoothingQuality = 'high'; s.drawImage(pixels(img), ox, oy, w * step, h * step);
    stamp(g, s);
  }
}

/** A snowdrift: a bright crest towards the sun, a blue lee side, and no edge where it runs out. */
function drift(g: G, x: number, y: number, w: number, h: number, seed: number): void {
  const lee = g.createLinearGradient(x - w * 0.3, y - h * 0.6, x + w * 0.6, y + h); lee.addColorStop(0.35, 'rgba(92,138,190,0)'); lee.addColorStop(0.72, 'rgba(92,138,190,.42)'); lee.addColorStop(1, 'rgba(92,138,190,0)');
  g.fillStyle = lee; blob(g, x + w * 0.1, y + h * 0.3, w * 1.08, h, seed); g.fill();
  const crest = g.createLinearGradient(x - w * 0.5, y - h, x + w * 0.35, y + h * 0.8); crest.addColorStop(0, 'rgba(255,255,255,.98)'); crest.addColorStop(0.5, 'rgba(250,253,255,.85)'); crest.addColorStop(1, 'rgba(236,246,255,0)');
  g.fillStyle = crest; blob(g, x, y, w, h * 0.82, seed); g.fill();
}

/** Cliffs: contour lines of the height field, raised into rock faces where they look towards the viewer. */
const CLIFF: Partial<Record<RegionId, [string, string]>> = { mountain: ['#8a8478', '#cfc8b4'], snow: ['#7f8ca0', '#ffffff'], canyon: ['#b3633a', '#f0bd84'], desert: ['#c99654', '#f8e2ac'], forest: ['#6b5a42', '#8fb060'], jungle: ['#5f5a44', '#7cbf68'], valley: ['#7d6a4a', '#a7d878'], coast: ['#a08c68', '#d6e29a'], highway: ['#8a744c', '#d2ca86'], swamp: ['#4e4a34', '#8a9a5c'] };
function ledges(g: G, T: Terrain, x0: number, y0: number, x1: number, y1: number): void {
  const S = 1.5, i0 = Math.floor(x0 / S) - 2, i1 = Math.ceil(x1 / S) + 2, j0 = Math.floor(y0 / S) - 5, j1 = Math.ceil(y1 / S) + 2, w = i1 - i0 + 1;
  const H = new Float32Array(w * (j1 - j0 + 1)); let any = false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = T.height(i * S, j * S); H[(j - j0) * w + i - i0] = v; if (v > 1) any = true; }
  if (!any) return;
  const segs: [number, number, number, number, number, number][] = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const k = (j - j0) * w + i - i0, a = H[k], b = H[k + 1], c = H[k + w + 1], d = H[k + w], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    for (let L = Math.floor(lo) + 1; L <= hi; L++) {
      const P: [number, number][] = [], x = i * S, y = j * S, cut = (u: number, v: number) => (L - u) / (v - u);
      if (a < L !== b < L) P.push([x + S * cut(a, b), y]);
      if (b < L !== c < L) P.push([x + S, y + S * cut(b, c)]);
      if (d < L !== c < L) P.push([x + S * cut(d, c), y + S]);
      if (a < L !== d < L) P.push([x, y + S * cut(a, d)]);
      for (let q = 0; q + 1 < P.length; q += 2) segs.push([P[q][0], P[q][1], P[q + 1][0], P[q + 1][1], (d + c - a - b) / (hi - lo || 1), (b + c - a - d) / (hi - lo || 1)]);
    }
  }
  const tall = (x: number, y: number) => 2.7 + N(x / 9, y / 9, 61) * 2.2 + N(x / 1.7, y / 3, 62) * 0.9;
  const at = new Map<string, [string, string]>(), look = (x: number, y: number) => { const k = `${Math.round(x / 6)}|${Math.round(y / 6)}`; let v = at.get(k); if (!v) at.set(k, (v = CLIFF[T.regionAt(x, y)] ?? CLIFF.valley!)); return v; };
  // Always from left to right, so that neighbouring pieces of wall overlap instead of leaving gaps
  const front = segs.filter((q) => q[4] < -0.16 && Math.abs(q[2] - q[0]) > 0.45 * Math.abs(q[3] - q[1])).map((q): typeof q => (q[0] <= q[2] ? q : [q[2], q[3], q[0], q[1], q[4], q[5]])).sort((a, b) => a[1] - b[1]);
  // The wall sinks into the slope where its edge turns away from the viewer.
  const sink = (dy: number) => clamp((-dy - 0.1) / 0.85, 0, 1) ** 0.8;
  // The shadow a terrace throws on the ground below it
  for (const [out, a2] of [[1.2, 0.11], [2.1, 0.09], [3, 0.07]]) {
    g.fillStyle = `rgba(14,24,50,${a2})`; g.beginPath();
    for (const [ax, ay, bx, by, dy] of front) { const z = sink(dy), h = tall(ax, ay) * z, H2 = tall(bx, by) * z, e = out * z; g.moveTo(ax, ay + h * 0.6); g.lineTo(bx, by + H2 * 0.6); g.lineTo(bx + e, by + H2 + e * 0.45); g.lineTo(ax + e, ay + h + e * 0.45); g.closePath(); }
    g.fill();
  }
  // The rock face: layers of jointed blocks. Every layer has its own tone, and its joints never line up with those of the next.
  const LAYER = [0.1, -0.06, 0.04, -0.14, -0.26];
  for (const [ax, ay, bx, by, dy, dx] of front) {
    const [body] = look(ax, ay), n = Math.max(1, Math.ceil((bx - ax) / 0.8)), z = sink(dy);
    for (let q = 0; q < n; q++) {
      const f = q / n, f2 = (q + 1) / n, x = ax + (bx - ax) * f, y = ay + (by - ay) * f, x2 = ax + (bx - ax) * f2, y2 = ay + (by - ay) * f2, h = tall(x, y) * z, h2 = tall(x2, y2) * z, sun = dx * 0.24 - 0.3, m = (x + x2) / 2, wave = N(m / 6, y / 14, 66) * 0.12;
      for (let v = 0; v < 5; v++) {
        const t0 = v ? v / 5 + wave : 0, t1 = v < 4 ? (v + 1) / 5 + wave : 1, wide = 1.5 + v * 0.35, cell = Math.floor(m / wide + v * 0.37 + N(y / 9, v, 67)), k = hash2(cell, v * 7 + Math.round(y / 9), 17);
        g.fillStyle = lit(body, clamp(sun + LAYER[v] + (k - 0.5) * 0.3, -0.76, 0.24)); g.beginPath(); g.moveTo(x - 0.05, y + h * t0 - 0.05); g.lineTo(x2 + 0.05, y2 + h2 * t0 - 0.05); g.lineTo(x2 + 0.05, y2 + h2 * t1 + 0.05); g.lineTo(x - 0.05, y + h * t1 + 0.05); g.closePath(); g.fill();
        if (v && k > 0.3) { g.strokeStyle = alpha(inkOf(body), 0.34); g.lineWidth = 0.09; g.beginPath(); g.moveTo(x, y + h * t0); g.lineTo(x2, y2 + h2 * t0); g.stroke(); g.strokeStyle = alpha(lit(body, 0.4), 0.42); g.lineWidth = 0.1; g.beginPath(); g.moveTo(x, y + h * t0 + 0.1); g.lineTo(x2, y2 + h2 * t0 + 0.1); g.stroke(); }
        if (cell !== Math.floor((m + x2 - x) / wide + v * 0.37 + N(y / 9, v, 67)) && k < 0.72) { g.strokeStyle = alpha(inkOf(body), 0.4); g.lineWidth = 0.1; g.beginPath(); g.moveTo(x2, y2 + h2 * t0); g.lineTo(x2 + (k - 0.4) * 0.6, y2 + h2 * t1); g.stroke(); }
      }
    }
  }
  // Stones that have broken off lie at the foot of the wall
  for (const [ax, ay, , , dy] of front) { const k = Math.round(ax * 7 + ay * 13); if (hash2(k, 11) < 0.3) rock(g, ax, ay + tall(ax, ay) * sink(dy) + 0.25, 0.35 + hash2(k, 12) ** 2 * 1.15, look(ax, ay)[0], k & 255); }
  // The lip is broken rimrock: slabs of uneven depth with gaps between them, never one line of even width.
  // It thins out where the edge turns away from the viewer, so that no bare line is left lying on the ground.
  const ragged = (x: number, y: number) => 0.55 + N(x / 2.1, y / 2.1, 63) * 0.75 + N(x / 7, y / 7, 64) * 0.45;
  for (const [w, c, d] of [[0.85, 0, 0.16], [0.62, 1, -0.02], [0.24, 2, -0.2]] as [number, number, number][]) for (const [ax, ay, bx, by, dy] of front) {
    const [body, rim] = look(ax, ay), k = sink(dy), q = ragged(ax, ay), bare = hash2(Math.round(ax / 1.1), Math.round(ay / 1.1), 65); if (k < 0.06 || q < 0.3 || (c === 2 && bare < 0.3)) continue;
    const stone = mix(body, rim, 0.52 + bare * 0.22);
    g.globalAlpha = Math.min(1, k * 1.6); g.lineWidth = w * q * (0.35 + k * 0.65); g.strokeStyle = c === 0 ? alpha(inkOf(body), 0.55) : c === 1 ? stone : lit(stone, 0.42); g.beginPath(); g.moveTo(ax, ay + d); g.lineTo(bx, by + d); g.stroke();
  }
  g.globalAlpha = 1;
  // Seen from behind, a terrace is only a soft crease. One stroke per colour, so that overlaps do not add up.
  const creases = new Map<string, Path2D>(), all = new Path2D();
  for (const [ax, ay, bx, by, dy] of segs) if (dy >= -0.16) { const c = look(ax, ay)[1]; let q = creases.get(c); if (!q) creases.set(c, (q = new Path2D())); q.moveTo(ax, ay + 0.2); q.lineTo(bx, by + 0.2); all.moveTo(ax, ay - 0.5); all.lineTo(bx, by - 0.5); }
  for (const [w, a2] of [[3.4, 0.05], [1.8, 0.06]]) { g.lineWidth = w; g.strokeStyle = `rgba(18,28,52,${a2})`; g.stroke(all); }
  g.lineWidth = 1.1; for (const [c, q] of creases) { g.strokeStyle = alpha(c, 0.1); g.stroke(q); }
}

// --- Water ----------------------------------------------------------------------------------
type Pts = { pts: number[]; width: number };
function river(g: G, T: Terrain, r: Pts, extra: number, rough = 0): void {
  const n = r.pts.length / 2, L: number[] = [], R: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.pts[b * 2] - r.pts[a * 2], dy = r.pts[b * 2 + 1] - r.pts[a * 2 + 1], l = Math.hypot(dx, dy) || 1;
    const base = (r.width * (0.22 + 0.78 * Math.min(1, i / (n * 0.16))) + extra) / 2, w = (s: number) => base + (rough ? N(i * 0.6, s * 5, 88) * rough : 0);
    L.push(r.pts[i * 2] - (dy / l) * w(1), r.pts[i * 2 + 1] + (dx / l) * w(1)); R.unshift(r.pts[i * 2] + (dy / l) * w(-1), r.pts[i * 2 + 1] - (dx / l) * w(-1));
  }
  const P = L.concat(R), m = P.length / 2, mid = (i: number): [number, number] => { const a = ((i % m) + m) % m, b = (a + 1) % m; return [(P[a * 2] + P[b * 2]) / 2, (P[a * 2 + 1] + P[b * 2 + 1]) / 2]; };
  g.beginPath(); g.moveTo(...mid(-1)); for (let i = 0; i < m; i++) g.quadraticCurveTo(P[i * 2], P[i * 2 + 1], ...mid(i)); g.closePath(); g.fill();
  const ex = r.pts[n * 2 - 2], ey = r.pts[n * 2 - 1];
  if (T.shore(ex, ey) < 0.9) { g.beginPath(); g.ellipse(ex, ey - r.width * 0.2, r.width * 0.92 + extra / 2, r.width * 0.62 + extra / 2, 0.1, 0, 7); g.fill(); }
}
function rivers(g: G, T: Terrain, x0: number, y0: number, x1: number, y1: number, detail: boolean): void {
  for (const r of T.map.rivers) {
    if (!T.riverNear(x0 - 60, y0 - 60, x1 + 60, y1 + 60, r)) continue;
    const s = pad(g, 'mask'), w = r.width;
    for (const [e, c] of [[15, 'rgba(120,96,58,.3)'], [11, 'rgba(150,122,76,.55)'], [6.5, '#cdb786'], [2.6, '#a58f62']] as [number, string][]) { s.fillStyle = c; river(s, T, r, e, 5); }
    s.fillStyle = '#93d3cc'; river(s, T, r, 1.4, 3); s.fillStyle = '#63b9c9'; river(s, T, r, -0.6, 3);
    // The bed falls away smoothly from the banks to the channel.
    const px = s.getTransform().a; s.globalCompositeOperation = 'source-atop';
    for (const [e, c, b] of [[-w * 0.16, 'rgba(58,150,190,.75)', 0.055], [-w * 0.42, 'rgba(44,124,172,.7)', 0.09], [-w * 0.7, 'rgba(36,104,156,.55)', 0.1]] as [number, string, number][]) { s.filter = `blur(${Math.max(1, w * b * px).toFixed(1)}px)`; s.fillStyle = c; river(s, T, r, e, 4); }
    s.filter = 'none'; s.globalCompositeOperation = 'source-over';
    if (detail) {
      s.globalCompositeOperation = 'source-atop'; s.fillStyle = waterFill(s); river(s, T, r, 0, 3);
      s.globalCompositeOperation = 'source-over';
    }
    stamp(g, s);
  }
}
/** The coast is drawn as a smooth curve through the midpoints of its outline. */
export function coast(g: G, c: number[]): void {
  const n = c.length / 2, m = (i: number): [number, number] => { const a = i % n, b = (i + 1) % n; return [(c[a * 2] + c[b * 2]) / 2, (c[a * 2 + 1] + c[b * 2 + 1]) / 2]; };
  g.beginPath(); g.moveTo(...m(0));
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(c[(i % n) * 2], c[(i % n) * 2 + 1], ...m(i));
  g.closePath();
}

// --- Roads -----------------------------------------------------------------------------------
/** Something low and long beside a road: rails, walls and hedges are extruded upwards from their line on the ground. */
type Rail = 'rail' | 'fence' | 'wall' | 'hedge' | 'rope' | 'kerb' | 'stones';
const RAILS: Partial<Record<RegionId, [Rail, number][]>> = {
  highway: [['rail', 0.5]], farmland: [['fence', 0.55], ['hedge', 0.15]], village: [['wall', 0.34], ['hedge', 0.26], ['fence', 0.2]], city: [['hedge', 0.3]], plains: [['fence', 0.32]], coast: [['rope', 0.42]], mountain: [['wall', 0.3], ['stones', 0.4]], snow: [['rope', 0.4]], canyon: [['stones', 0.5]], valley: [['fence', 0.22], ['wall', 0.1]], start: [['hedge', 0.2]], forest: [['fence', 0.12], ['stones', 0.14]], desert: [['stones', 0.3]], jungle: [['rope', 0.18]],
};
function rail(g: G, e: MapEdge, side: number, kind: Rail, from: number, to: number): void {
  const off = side * (e.half + (kind === 'hedge' ? 2.5 : 1.9)), l = line(e), up = (z: number) => along(e, off, 0, from, to, -z);
  const at = (k: number): [number, number] => [l.x[k] - l.ty[k] * off, l.y[k] + l.tx[k] * off];
  const post = (every: number, h: number, w: number, c: string) => { for (let k = Math.ceil(from); k < Math.min(l.n, to); k += every) { const [x, y] = at(k); g.strokeStyle = inkOf(c); g.lineWidth = w + 0.16; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); g.strokeStyle = lit(c, 0.5); g.lineWidth = w * 0.35; g.beginPath(); g.moveTo(x - w * 0.2, y - 0.1); g.lineTo(x - w * 0.2, y - h); g.stroke(); } };
  const bar = (z: number, w: number, c: string) => { g.strokeStyle = inkOf(c); g.lineWidth = w + 0.16; g.stroke(up(z)); g.strokeStyle = c; g.lineWidth = w; g.stroke(up(z)); g.strokeStyle = lit(c, 0.45); g.lineWidth = w * 0.34; g.stroke(up(z + w * 0.24)); };
  g.lineCap = 'round'; g.strokeStyle = 'rgba(14,26,48,.24)'; g.lineWidth = kind === 'hedge' ? 1.8 : kind === 'wall' ? 1.2 : 0.5; g.save(); g.translate(0.7, 0.34); g.stroke(along(e, off, 0, from, to)); g.restore();
  if (kind === 'rail') { post(4, 1.1, 0.24, '#7d8590'); bar(0.95, 0.5, '#c3cad2'); }
  else if (kind === 'fence') { bar(0.5, 0.18, '#a07a50'); bar(1.05, 0.18, '#a9845a'); post(4, 1.4, 0.3, '#8d6741'); }
  else if (kind === 'rope') { post(6, 1.3, 0.3, '#94714a'); g.strokeStyle = inkOf('#e0c48c'); g.lineWidth = 0.3; g.stroke(up(1.05)); g.strokeStyle = '#ecd7a6'; g.lineWidth = 0.17; g.stroke(up(1.05)); }
  else if (kind === 'wall') {
    for (let z = 0; z <= 1; z += 0.12) { g.strokeStyle = z < 0.08 ? inkOf('#8d8878') : lit('#8d8878', -0.34 + z * 0.3); g.lineWidth = 0.95; g.stroke(up(z)); }
    for (let k = Math.ceil(from); k < Math.min(l.n, to); k++) { const [x, y] = at(k), q = hash2(k, e.id, 7); g.fillStyle = lit('#a7a08c', q * 0.6 - 0.12); g.strokeStyle = 'rgba(40,36,40,.4)'; g.lineWidth = 0.08; g.beginPath(); g.ellipse(x, y - 1.02, 0.56, 0.4 + q * 0.12, q * 2, 0, 7); g.fill(); g.stroke(); }
  } else if (kind === 'hedge') {
    g.strokeStyle = inkOf('#4f8c44'); g.lineWidth = 1.75; g.stroke(up(0.2)); g.stroke(up(1.1));
    for (let z = 0.2; z <= 1.1; z += 0.18) { g.strokeStyle = lit('#4f8c44', -0.5 + z * 0.5); g.lineWidth = 1.55; g.stroke(up(z)); }
    for (let k = Math.ceil(from) * 5; k < Math.min(l.n - 1, to) * 5; k++) { const [x, y] = at(Math.floor(k / 5)), q = hash2(k, e.id, 2), p = hash2(k, e.id, 3); g.fillStyle = lit('#5d9c4c', p * 1.1 - 0.4 - q * 0.2); g.beginPath(); g.ellipse(x + (hash2(k, 1, e.id) - 0.5) * 1.5, y - 1.5 + q * 1.3, 0.26, 0.17, p * 3, 0, 7); g.fill(); }
  } else if (kind === 'stones') for (let k = Math.ceil(from); k < Math.min(l.n, to); k += 2) { const [x, y] = at(k), q = hash2(k, e.id, 7); if (q > 0.25) rock(g, x + (q - 0.6) * 1.4, y, 0.4 + q * 0.6, ROAD[e.terrain].edge, k & 255); }
}

const inside = (l: Line, k: number, x0: number, y0: number, x1: number, y1: number, m = 9) => l.x[k] > x0 - m && l.x[k] < x1 + m && l.y[k] > y0 - m && l.y[k] < y1 + m;

function body(g: G, e: MapEdge, detail: boolean): void {
  const t = e.terrain, st = ROAD[t], soft = SOFT.has(t), rough = t === 'asphalt' || t === 'cobble' || t === 'steps' || t === 'swamp' ? 0.12 : soft ? 1.1 : 0.7;
  g.fillStyle = st.fill; g.fill(ribbon(e, 0, detail ? rough : 0));
  if (!detail) return;
  g.fillStyle = roadFill(g, t); g.fill(ribbon(e, 0, rough));
  // The crown of the road is lighter than its edges.
  g.save(); g.clip(ribbon(e, 0, rough));
  // Both fade out before a junction, where traffic goes every way.
  g.lineCap = 'butt'; const ends = [9, 12, 15, 18, 21], n = line(e).n;
  for (const k of ends) for (const w of [1.5, 1, 0.5]) { g.strokeStyle = 'rgba(255,248,220,.0125)'; g.lineWidth = e.half * w; g.stroke(along(e, 0, 0, k, n - k)); }
  g.strokeStyle = alpha(inkOf(st.fill), 0.028); for (const k of ends) for (const s of [-1, 1]) for (const [o, w] of [[0.2, 1.5], [0, 0.8]]) { g.lineWidth = w; g.stroke(along(e, s * (e.half - o), 0, k, n - k)); }
  if (t === 'dirt' || t === 'forest' || t === 'sand' || t === 'grass') {
    // Two worn tracks, darker in the bottom, with a bright lip.
    for (const s of [-1, 1]) for (const [d, w, c] of [[0, 1.5, 'rgba(92,60,28,.13)'], [0, 0.85, 'rgba(84,54,26,.2)'], [-0.5, 0.18, 'rgba(255,240,200,.3)']] as [number, number, string][]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(along(e, s * 1.55 + d, 1.2)); }
  }
  g.restore();
}

function markings(g: G, T: Terrain, e: MapEdge, x0: number, y0: number, x1: number, y1: number): void {
  const l = line(e), t = e.terrain, h = e.half;
  g.lineCap = 'butt';
  if (t === 'asphalt') {
    const city = e.region === 'city' || e.region === 'start';
    for (const s of [-1, 1]) for (const [a, b] of open(T, e, s * (h + 0.35))) {
      if (city) { for (const [w, c, d] of [[1.3, 'rgba(20,24,36,.4)', 0.16], [1, '#b0a898', 0], [0.62, '#e2dbca', -0.12]] as [number, string, number][]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(along(e, s * (h + 0.35), 0, a, b, d)); } g.strokeStyle = 'rgba(60,56,56,.42)'; g.lineWidth = 0.9; g.setLineDash([0.1, 1.9]); g.stroke(along(e, s * (h + 0.35), 0, a, b, -0.1)); g.setLineDash([]); }
      else { g.strokeStyle = 'rgba(246,238,212,.5)'; g.lineWidth = 0.26; g.setLineDash([9, 0.9, 4, 1.6]); g.stroke(along(e, s * (h - 0.75), 0, a, b)); g.setLineDash([]); }
    }
    const mid = open(T, e, 0, -2);
    // Paint that has been driven over for years
    const lane = (o: number, w: number, on: number, off: number) => { for (let k = 18; k < l.n - 20; k += on + off) { if (!inside(l, k, x0, y0, x1, y1) || !mid.some(([a, b]) => k >= a && k + on <= b)) continue; g.strokeStyle = `rgba(250,240,208,${0.5 + hash2(k, e.id, 4) * 0.4})`; g.lineWidth = w; g.stroke(along(e, o, 0, k, k + on + 1)); } };
    lane(0, 0.34, 3, 5); if (h > 9) { lane(-h * 0.5, 0.26, 2, 6); lane(h * 0.5, 0.26, 2, 6); }
    return;
  }
  if (t === 'cobble') { for (const s of [-1, 1]) for (const [a, b] of open(T, e, s * (h + 0.1))) { g.strokeStyle = 'rgba(60,48,40,.5)'; g.lineWidth = 1.1; g.stroke(along(e, s * (h - 0.1), 0, a, b)); for (let k = a; k < b; k++) { if (!inside(l, k, x0, y0, x1, y1)) continue; g.save(); g.translate(l.x[k] - l.ty[k] * s * (h - 0.1), l.y[k] + l.tx[k] * s * (h - 0.1)); g.rotate(Math.atan2(l.ty[k], l.tx[k])); g.fillStyle = lit('#b7a88c', hash2(k, e.id, s) * 0.5 - 0.2); g.beginPath(); g.roundRect(-0.46, -0.36, 0.9, 0.72, 0.16); g.fill(); g.fillStyle = 'rgba(255,250,230,.25)'; g.fillRect(-0.34, -0.32, 0.66, 0.12); g.restore(); } } return; }
  if (t === 'steps' || t === 'climb') {
    // Stairs: treads laid from single stones, worn pale in the middle, each throwing its shade on the next one down.
    const rough = t === 'climb', c = rough ? '#a0958a' : '#e3d3ae', every = rough ? 1.7 : 1.35;
    for (let s = 5; s < l.n - 5; s += every) {
      const k = Math.floor(s); if (!inside(l, k, x0, y0, x1, y1)) continue;
      const id = Math.round(s * 10), q = hash2(id, e.id, 5), up = -l.ty[k] > 0 ? 1 : -1, w = h - 0.25 - (rough ? q * 1.1 : 0), wob = rough ? (q - 0.5) * 0.35 : 0, n = rough ? 2 + Math.floor(hash2(id, e.id, 6) * 3) : 4;
      g.save(); g.translate(l.x[k] + wob * l.tx[k], l.y[k] + wob * l.ty[k]); g.rotate(Math.atan2(l.ty[k], l.tx[k]));
      g.fillStyle = 'rgba(38,34,48,.5)'; g.beginPath(); g.roundRect(-every * 0.5, -w, every, w * 2, rough ? 0.5 : 0.1); g.fill();
      let at = -w;
      for (let i = 0; i < n; i++) {
        const to = i === n - 1 ? w : -w + (w * 2 * (i + 1 + (hash2(id, i, 8) - 0.5) * 0.62)) / n, z = hash2(id, i, 9), mid = 1 - Math.abs((at + to) / 2) / w, off = rough ? (z - 0.5) * 0.36 : 0, wide = every * (rough ? 0.74 : 0.8), back = up > 0 ? -every * 0.5 : -every * 0.5 + every - wide;
        g.fillStyle = lit(c, (z - 0.5) * 0.34 + mid * 0.24 - 0.06); g.beginPath(); g.roundRect(back + off, at + 0.05, wide, to - at - 0.1, rough ? 0.34 : 0.1); g.fill();
        g.fillStyle = 'rgba(255,250,226,.5)'; g.fillRect((up > 0 ? back + wide - 0.16 : back + 0.04) + off, at + 0.16, 0.12, to - at - 0.32);
        if (z > 0.72) { g.fillStyle = 'rgba(70,60,60,.2)'; g.beginPath(); g.ellipse(back + wide * z * 0.6, (at + to) / 2, 0.2, 0.34, z * 3, 0, 7); g.fill(); }
        if (mid < 0.34 && z < 0.55) { g.fillStyle = alpha(rough ? '#7f8f56' : '#8fa35c', 0.55); g.beginPath(); g.ellipse(back + 0.1, at < 0 ? at + 0.3 : to - 0.3, 0.26, 0.5 + z * 0.5, 0, 0, 7); g.fill(); }
        at = to;
      }
      g.restore();
    }
    if (rough) for (const s of [-1, 1]) rail(g, e, s, 'rope', 6, l.n - 6);
    else for (const s of [-1, 1]) {
      // A balustrade with a coping and square posts, so that it neither starts nor ends as a cut bar.
      const o = s * (h + 0.5);
      g.strokeStyle = 'rgba(20,26,46,.26)'; g.lineWidth = 1.5; g.stroke(along(e, o + 0.3, 0, 4, l.n - 4, 0.5));
      for (let z = 0; z <= 1.2; z += 0.15) { g.strokeStyle = z ? lit('#cdbd98', z * 0.3 - 0.4) : inkOf('#d8caa6'); g.lineWidth = 0.9; g.stroke(along(e, o, 0, 4, l.n - 4, -z)); }
      g.strokeStyle = '#efe3c2'; g.lineWidth = 0.78; g.stroke(along(e, o, 0, 4, l.n - 4, -1.26)); g.strokeStyle = 'rgba(255,255,246,.7)'; g.lineWidth = 0.16; g.stroke(along(e, o - 0.2, 0, 4, l.n - 4, -1.42));
      const posts: number[] = []; for (let k = 4; k < l.n - 4; k += 11) posts.push(k); posts.push(l.n - 4);
      for (const k of posts) {
        if (!inside(l, k, x0, y0, x1, y1)) continue; const x = l.x[k] - l.ty[k] * o, y = l.y[k] + l.tx[k] * o;
        g.fillStyle = inkOf('#cdbd98'); g.beginPath(); g.roundRect(x - 0.82, y - 2.3, 1.64, 2.84, 0.16); g.fill();
        g.fillStyle = '#d9caa4'; g.fillRect(x - 0.7, y - 1.7, 1.4, 2.12); g.fillStyle = 'rgba(40,34,52,.3)'; g.fillRect(x + 0.18, y - 1.7, 0.52, 2.12); g.fillStyle = '#f6ecd0'; g.fillRect(x - 0.76, y - 2.22, 1.52, 0.56);
        g.fillStyle = inkOf('#e0c26a'); g.beginPath(); g.arc(x, y - 2.72, 0.56, 0, 7); g.fill(); g.fillStyle = '#e8b93e'; g.beginPath(); g.arc(x, y - 2.72, 0.44, 0, 7); g.fill(); g.fillStyle = 'rgba(255,250,214,.9)'; g.beginPath(); g.arc(x - 0.15, y - 2.88, 0.14, 0, 7); g.fill();
      }
    }
    return;
  }
  if (t === 'swamp') {
    for (let s = 1; s < l.n - 1; s += 0.92) {
      const k = Math.floor(s); if (!inside(l, k, x0, y0, x1, y1)) continue;
      const q = hash2(Math.round(s * 20), e.id, 5), p = hash2(Math.round(s * 20), e.id, 6), f = s - k, x = l.x[k] + (l.x[k + 1] - l.x[k]) * f, y = l.y[k] + (l.y[k + 1] - l.y[k]) * f, w = h + (q - 0.5) * 0.7;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(l.ty[k], l.tx[k]) + (p - 0.5) * 0.05);
      g.fillStyle = 'rgba(28,22,20,.72)'; g.fillRect(-0.4, -w - 0.12, 0.92, w * 2 + 0.24);
      g.fillStyle = lit('#a07a4c', (q - 0.5) * 0.7); g.fillRect(-0.42, -w, 0.8, w * 2);
      g.fillStyle = 'rgba(255,240,200,.25)'; g.fillRect(-0.42, -w, 0.14, w * 2);
      g.strokeStyle = 'rgba(60,38,20,.35)'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.05, -w * p); g.lineTo(0.09, w * q); g.stroke();
      g.fillStyle = 'rgba(40,30,26,.7)'; for (const v of [-w + 0.6, w - 0.6]) { g.beginPath(); g.arc(-0.02, v, 0.1, 0, 7); g.fill(); }
      if (p > 0.82) { g.fillStyle = 'rgba(110,150,70,.55)'; g.beginPath(); g.ellipse(0, (q - 0.5) * w * 1.7, 0.42, 0.9, 0, 0, 7); g.fill(); }
      g.restore();
    }
    for (const s of [-1, 1]) rail(g, e, s, 'rope', 7, l.n - 7);
    return;
  }
  if (t === 'cave') { for (let s = 0; s < l.n; s += 2) if (inside(l, s, x0, y0, x1, y1)) for (const v of [-1, 1]) { const o = v * (h + 1); rock(g, l.x[s] - l.ty[s] * o, l.y[s] + l.tx[s] * o + 0.6, 1.5 + hash2(s, e.id, v) * 0.9, '#6c6478', (s + e.id) & 255); } return; }
  if (t === 'snow') { // Banks left by the plough: heaps of different size, open where another road comes in
    for (const s of [-1, 1]) for (const [a, b] of open(T, e, s * (h + 0.6))) for (const layer of [0, 1, 2]) for (let k = Math.max(0, Math.ceil(a)); k < Math.min(l.n, b); k++) {
      if (!inside(l, k, x0, y0, x1, y1)) continue;
      const q = hash2(k, e.id, s + 9), end = clamp(Math.min(k - a, b - k) / 5, 0.25, 1), r = (0.55 + q * 0.5) * end, o = s * (h + 0.5 + (q - 0.5) * 0.5), x = l.x[k] - l.ty[k] * o, y = l.y[k] + l.tx[k] * o;
      g.fillStyle = layer === 0 ? 'rgba(74,116,164,.4)' : layer === 1 ? '#c9dff0' : '#ffffff'; g.beginPath(); g.ellipse(x + (layer ? 0 : 0.36), y + (layer === 0 ? 0.42 : layer === 1 ? 0 : -0.2), r * (layer === 2 ? 0.82 : 1.12), r * (layer === 2 ? 0.52 : 0.78), 0, 0, 7); g.fill();
    }
    return;
  }
  if (t === 'grass') for (let k = 57; k < (l.n - 19) * 3; k++) { const i = Math.floor(k / 3); if (i >= l.n || !inside(l, i, x0, y0, x1, y1, 2)) continue; const o = (hash2(k, e.id, 3) - 0.5) * 1.5; if (T.roadGap(l.x[i], l.y[i], e.id) < 1) continue; tuft(g, l.x[i] - l.ty[i] * o, l.y[i] + l.tx[i] * o, 0.55, REGIONS[e.region].ground[0], k & 1023, 4); }
}

/** Marks a river crossing: sandy landings and two lines of floats that show swimmers the way. */
function ferry(g: G, T: Terrain, e: MapEdge): void {
  const l = line(e);
  for (const id of [e.from, e.to]) { const n = T.map.nodes[id], q = id === e.from ? 1 : -1, k = q > 0 ? Math.min(l.n - 1, 11) : Math.max(0, l.n - 12); for (const [o, c] of [[2.6, 'rgba(160,222,218,.4)'], [1.3, 'rgba(255,255,255,.7)'], [0.9, '#8a7550'], [0, '#e3cb92']] as [number, string][]) { g.fillStyle = c; blob(g, l.x[k] - l.tx[k] * q * 3, l.y[k] - l.ty[k] * q * 3, 8.4 + o, 7 + o, n.id, 0.3, 11); g.fill(); } g.fillStyle = roadFill(g, 'sand'); g.fill(); }
  for (const s of [-1, 1]) { g.strokeStyle = 'rgba(20,60,96,.35)'; g.lineWidth = 0.3; g.stroke(along(e, s * 6.4, 0, 17, l.n - 17, 0.4)); g.strokeStyle = '#f4ead0'; g.lineWidth = 0.16; g.stroke(along(e, s * 6.4, 0, 17, l.n - 17)); for (let k = 18, i = 0; k < l.n - 17; k += 4, i++) { const x = l.x[k] - l.ty[k] * s * 6.4, y = l.y[k] + l.tx[k] * s * 6.4; g.fillStyle = 'rgba(16,52,90,.34)'; g.beginPath(); g.ellipse(x + 0.3, y + 0.36, 0.75, 0.4, 0, 0, 7); g.fill(); const c = i % 2 ? '#fff4dc' : '#ff6f3c'; g.fillStyle = inkOf(c); g.beginPath(); g.arc(x, y, 0.62, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 0.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x - 0.16, y - 0.18, 0.15, 0, 7); g.fill(); } }
}

/** Inlaid compass at a checkpoint, worn by many feet. Its colours come from the stone around it. */
function medallion(g: G, n: MapNode, t: TerrainId): void {
  const st = ROAD[t].fill, dark = mix(st, '#3a2f3a', 0.55), pale = mix(st, '#fff2d0', 0.66), warm = mix('#c8553a', st, 0.22), R = 6.1, k = 0.74;
  g.save(); g.translate(n.x, n.y); g.scale(1, k);
  const ring = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };
  ring(R + 0.22, alpha(dark, 0.75)); ring(R, pale); ring(R - 0.95, dark); ring(R - 1.1, mix(st, '#fff2d0', 0.3));
  for (let i = 0; i < 24; i++) { g.save(); g.rotate((i / 24) * 6.2832); g.fillStyle = i % 2 ? warm : alpha(dark, 0.55); g.beginPath(); g.moveTo(R - 0.86, -0.42); g.lineTo(R - 0.12, -0.42); g.lineTo(R - 0.12, 0.42); g.lineTo(R - 0.86, 0.42); g.fill(); g.restore(); }
  for (const [len, w, turn] of [[3.7, 0.8, Math.PI / 4], [4.75, 1.05, 0]]) for (let i = 0; i < 4; i++) { g.save(); g.rotate(turn + (i * Math.PI) / 2); g.fillStyle = turn ? mix(dark, st, 0.35) : warm; g.beginPath(); g.moveTo(len, 0); g.lineTo(w, w); g.lineTo(0, 0); g.fill(); g.fillStyle = turn ? pale : lit(warm, 0.5); g.beginPath(); g.moveTo(len, 0); g.lineTo(w, -w); g.lineTo(0, 0); g.fill(); g.restore(); }
  ring(2.05, dark); ring(1.86, pale);
  g.fillStyle = dark; g.font = '2.7px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n.checkpoint), 0, 0.12);
  // Dust, joints and chips take the shine off
  g.beginPath(); g.arc(0, 0, R + 0.2, 0, 7); g.clip(); g.strokeStyle = alpha(dark, 0.3); g.lineWidth = 0.1; for (let i = 0; i < 12; i++) { g.save(); g.rotate((i / 12) * 6.2832 + 0.13); g.beginPath(); g.moveTo(2.1, 0); g.lineTo(R, 0); g.stroke(); g.restore(); }
  const r = stream(n.id * 31 + 7); for (let i = 0; i < 34; i++) { g.fillStyle = alpha(st, r(0.2, 0.62)); g.beginPath(); g.ellipse(r(-R, R), r(-R, R), r(0.1, 0.9), r(0.08, 0.5), r(0, 3), 0, 7); g.fill(); }
  g.restore();
  g.save(); g.globalAlpha = 0.55; g.fillStyle = roadFill(g, t === 'cobble' ? 'rocky' : t); g.beginPath(); g.ellipse(n.x, n.y, R, R * k, 0, 0, 7); g.fill(); g.restore();
}

const PAVE = new Set(['gasstation', 'hospital', 'hotel', 'garage', 'dealership', 'lab', 'driveschool', 'gym', 'diner', 'swimschool']);
/** Yards, forecourts and the paths that lead to them, so houses belong to the place they stand in. */
function lots(g: G, T: Terrain, n: MapNode): void {
  for (const b of n.buildings) {
    if (b.type === 'jetty') continue;
    const paved = PAVE.has(b.type) || n.region === 'city', t: TerrainId = paved ? 'asphalt' : n.region === 'village' ? 'cobble' : n.region === 'snow' ? 'snow' : n.region === 'desert' || n.region === 'canyon' ? 'sand' : 'dirt', c = paved ? '#a9a598' : ROAD[t].fill;
    const dx = b.x - n.x, dy = b.y - n.y, d = Math.hypot(dx, dy) || 1, bend = (hash2(b.id, 3) - 0.5) * 7, mx = n.x + dx * 0.5 - (dy / d) * bend, my = n.y + dy * 0.5 + (dx / d) * bend, fy = b.y + 2.4;
    const walk = () => { g.beginPath(); g.moveTo(n.x + (dx / d) * 5, n.y + (dy / d) * 5); g.quadraticCurveTo(mx, my, b.x, fy); };
    const yard = (o: number) => { if (paved) { g.beginPath(); g.roundRect(b.x - 8 - o, b.y - 4.6 - o, 16 + o * 2, 9 + o * 2, 1.4 + o); } else blob(g, b.x, b.y + 0.2, 8.2 + o, 5 + o, b.id * 5 + 1, 0.24); };
    g.lineCap = 'round';
    for (const [o, col] of [[1.5, alpha(ROAD.dirt.edge, 0.2)], [0.6, alpha(inkOf(c), 0.34)], [0, c]] as [number, string][]) { g.strokeStyle = g.fillStyle = col; g.lineWidth = 3 + o * 2; walk(); g.stroke(); yard(o); g.fill(); }
    const p = paved ? groundFill(g, 'paving') : roadFill(g, t); g.strokeStyle = g.fillStyle = p; g.lineWidth = 3; walk(); g.stroke(); yard(0); g.fill();
    if (paved) { g.strokeStyle = 'rgba(252,246,224,.6)'; g.lineWidth = 0.2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(b.x - 6.6 + k * 2.6, b.y + 1.6); g.lineTo(b.x - 6.9 + k * 2.6, b.y + 4); g.stroke(); } }
    else if (n.region !== 'snow' && n.region !== 'desert' && n.region !== 'canyon') { const r = stream(b.id * 7 + 3); for (const s of [-1, 1]) for (let k = 0; k < 13; k++) { const x = b.x + s * r(4.4, 7.4), y = b.y + r(-0.6, 2.6); tuft(g, x, y, 0.7, '#5f9a48', k + b.id, 4); if (k % 2) { g.fillStyle = ['#ff7f9a', '#ffd34d', '#ffffff', '#b28dff'][k % 4]; g.beginPath(); g.arc(x, y - 0.7, 0.24, 0, 7); g.fill(); } } }
  }
}

/** Small growth and litter on open ground. Painted into the ground, so a dense meadow costs nothing while racing. */
function litter(g: G, T: Terrain, x0: number, y0: number, x1: number, y1: number): void {
  const S = 2.3;
  for (let j = Math.floor(y0 / S) - 1; j * S < y1 + 1; j++) for (let i = Math.floor(x0 / S) - 1; i * S < x1 + 1; i++) {
    const h = hash2(i, j, 31), x = (i + hash2(i, j, 32)) * S, y = (j + hash2(i, j, 33)) * S;
    if (h > 0.2 + valueNoise(x / 11, y / 11, T.map.seed + 12) * 0.62) continue;
    const gap = T.roadGap(x, y);
    if (gap < 0.5 || T.shore(x, y) > 0.95 || T.wet(x, y, 1.2) || T.yard(x, y, 0)) continue;
    const r = T.regionAt(x, y), q = hash2(i, j, 34), s = (i * 31 + j * 57) & 1023, base = REGIONS[r].ground[0];
    if (r === 'snow') { if (q < 0.4) { drift(g, x, y, 1.5 + q * 4.4, 0.55 + q * 1.3, s); if (q < 0.16) drift(g, x + 1.5, y + 0.6, 1.3 + q * 3, 0.5 + q, s + 7); } else if (q > 0.93) rock(g, x, y, 0.7, '#8d98a5', s, '#ffffff'); continue; }
    if (r === 'desert' || r === 'canyon') { if (q < 0.24) tuft(g, x, y, 0.9, '#b5a04e', s, 7); else if (q < 0.5) rock(g, x, y, 0.35 + q, r === 'canyon' ? '#bd6c40' : '#cfa468', s); continue; }
    if (r === 'city') { if (q < 0.1) tuft(g, x, y, 0.5, '#7c9a58', s, 5); else if (q > 0.95) { g.fillStyle = 'rgba(40,40,52,.4)'; g.beginPath(); g.arc(x, y, 0.62, 0, 7); g.fill(); g.strokeStyle = 'rgba(230,226,210,.4)'; g.lineWidth = 0.1; g.beginPath(); g.arc(x, y, 0.44, 0, 7); g.stroke(); } continue; }
    if (r === 'mountain') { if (q < 0.34) rock(g, x, y, 0.4 + q * 1.4, '#8f8a7e', s); else if (q < 0.7) tuft(g, x, y, 0.8, '#8c9654', s, 6); continue; }
    if (q < 0.62) tuft(g, x, y, r === 'jungle' || r === 'swamp' || r === 'plains' ? 1.35 : 0.95, r === 'plains' || r === 'highway' ? '#a99c42' : lit(base, -0.1), s, 7);
    else if (q < 0.76 && (r === 'forest' || r === 'jungle' || r === 'swamp')) fern(g, x, y, 1.1, r === 'jungle' ? '#3f9a56' : '#5b8f45', s);
    else if (q < 0.88) { const c = r === 'plains' ? ['#e8472f', '#ffcf3f', '#e8472f'] : r === 'farmland' ? ['#fff', '#ffcf3f', '#f59ac0'] : ['#ffffff', '#ffd34d', '#c59bff', '#ff8fae'], n = 3 + Math.floor(h * 9), z = stream(s + 9), col = c[s % c.length]; for (let k = 0; k < n; k++) { const px = x + z(-1.1, 1.1), py = y + z(-0.7, 0.7); g.strokeStyle = lit(base, -0.45); g.lineWidth = 0.1; g.beginPath(); g.moveTo(px, py + 0.62); g.lineTo(px, py); g.stroke(); g.fillStyle = inkOf(col); g.beginPath(); g.arc(px, py, 0.29, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(px, py, 0.23, 0, 7); g.fill(); g.fillStyle = '#d98a22'; g.beginPath(); g.arc(px, py, 0.08, 0, 7); g.fill(); } }
    else if (q < 0.95) rock(g, x, y, 0.3 + h * 0.9, '#98978f', s, GREEN.has(r) ? '#7c9a4a' : undefined);
    else if (r === 'forest' || r === 'jungle') { for (const [dx, dy, z] of [[0, 0, 0.42], [0.62, 0.24, 0.28]]) { g.fillStyle = '#f6ead2'; g.fillRect(x + dx - z * 0.24, y + dy - z * 0.3, z * 0.48, z * 0.9); g.fillStyle = inkOf('#d8403a'); g.beginPath(); g.ellipse(x + dx, y + dy - z * 0.2, z + 0.07, z * 0.86, 0, Math.PI, 0); g.fill(); g.fillStyle = '#d8403a'; g.beginPath(); g.ellipse(x + dx, y + dy - z * 0.24, z, z * 0.76, 0, Math.PI, 0); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + dx - z * 0.3, y + dy - z * 0.52, z * 0.16, 0, 7); g.arc(x + dx + z * 0.34, y + dy - z * 0.46, z * 0.13, 0, 7); g.fill(); } }
  }
}
export function fern(g: G, x: number, y: number, h: number, c: string, seed: number): void {
  const r = stream(seed + 800);
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.42 + r(-0.1, 0.1), L = h * r(0.8, 1.15), ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.8 + Math.abs(k - 3) * h * 0.09; g.strokeStyle = lit(c, r(-0.4, 0.4) - 0.05); g.lineWidth = h * 0.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.75, ex, ey); g.stroke(); for (let q = 0.3; q < 1; q += 0.16) { const px = x + (ex - x) * q, py = y + (ey - y) * q - Math.sin(q * 3.1) * h * 0.09, z = h * 0.2 * (1.15 - q); g.lineWidth = h * 0.07; g.beginPath(); g.moveTo(px - z, py - z * 0.5); g.lineTo(px, py); g.lineTo(px + z, py - z * 0.5); g.stroke(); } }
}

/** Grass that leans over the edge of the road and hides the seam between the two. */
function verge(g: G, T: Terrain, e: MapEdge, x0: number, y0: number, x1: number, y1: number): void {
  if (e.terrain === 'steps' || e.terrain === 'climb' || e.terrain === 'cave' || e.terrain === 'snow') return;
  const l = line(e), paved = e.terrain === 'asphalt' || e.terrain === 'cobble';
  for (let k = 20; k < (l.n - 10) * 2; k++) {
    const i = Math.floor(k / 2); if (!inside(l, i, x0, y0, x1, y1, 2)) continue;
    for (const s of [-1, 1]) {
      const q = hash2(k, e.id * 3 + s, 14); if (q > (paved ? 0.34 : 0.62)) continue;
      const o = s * (e.half + (paved ? 0.5 : 0.1) + q * 1.1), x = l.x[i] - l.ty[i] * o, y = l.y[i] + l.tx[i] * o, r = T.regionAt(x, y);
      if (T.roadGap(x, y) < -1) continue;
      if (GREEN.has(r)) tuft(g, x, y + 0.2, 0.62 + q * 0.7, r === 'plains' || r === 'highway' ? '#a59a45' : REGIONS[r].ground[1], k & 1023, 5);
      else if (r !== 'city' && r !== 'snow' && q < 0.2) rock(g, x, y, 0.24 + q * 1.5, r === 'canyon' ? '#bd6c40' : r === 'desert' ? '#cfa468' : '#8f8a7e', k & 255);
    }
  }
}

export function* paintGround(g: G, T: Terrain, x0: number, y0: number, x1: number, y1: number, ppm: number, opt: PaintOptions): Generator<void> {
  const M = T.map, D = opt.detail, near = (x: number, y: number, m: number) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
  g.lineJoin = 'round'; g.lineCap = 'round'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const far = Math.max(...[x0, (x0 + x1) / 2, x1].flatMap((x) => [y0, (y0 + y1) / 2, y1].map((y) => T.shore(x, y)))), sea = far > 0.88;
  if (sea) {
    g.fillStyle = '#2f86b4'; g.fillRect(x0, y0, x1 - x0, y1 - y0); if (D) { g.fillStyle = waterFill(g); g.fillRect(x0, y0, x1 - x0, y1 - y0); }
    for (let k = 0; k < 9; k++) { coast(g, M.coast); g.strokeStyle = `rgba(${88 + k * 14},${182 + k * 7},${206 + k * 3},.2)`; g.lineWidth = 120 - k * 12.4; g.stroke(); }
    for (const [w, a] of [[27, 0.35], [15, 0.6]]) { coast(g, M.coast); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.setLineDash(D ? [17, 3, 8, 2] : []); g.stroke(); g.strokeStyle = 'rgba(150,220,226,1)'; g.lineWidth = w - 1.6; g.setLineDash([]); g.stroke(); }
    g.save(); coast(g, M.coast); g.clip();
  }
  yield* land(g, T, x0, y0, x1, y1, D ? 1 : ppm < 1 ? 24 : Math.max(3, 20 / ppm), D);
  yield;
  if (D) { ledges(g, T, x0, y0, x1, y1); yield; }
  if (sea) {
    for (const [w, c] of [[60, 'rgba(236,214,158,.28)'], [52, 'rgba(238,217,162,.5)'], [44, '#efdcab'], [17, 'rgba(196,164,104,.55)'], [9, 'rgba(150,122,80,.5)'], [3, 'rgba(255,255,255,.85)']] as [number, string][]) { coast(g, M.coast); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
    if (D) { coast(g, M.coast); g.strokeStyle = groundFill(g, 'shore'); g.lineWidth = 46; g.stroke(); }
  }
  if (ppm < 1) for (const r of M.rivers) for (const [e, c] of [[7, '#c4ae7c'], [0, '#5fb2c8'], [-r.width * 0.5, '#4596bd']] as [number, string][]) { g.fillStyle = c; river(g, T, r, e); }
  else rivers(g, T, x0, y0, x1, y1, D);
  if (sea) g.restore();
  yield;

  const edges = M.edges.filter((e) => { const b = line(e).box; return b[2] > x0 - 14 && b[0] < x1 + 14 && b[3] > y0 - 14 && b[1] < y1 + 14; });
  const nodes = M.nodes.filter((n) => near(n.x, n.y, 44) && n.kind !== 'start');
  if (opt.hiddenTrails) for (const e of edges) if (e.hidden) { g.strokeStyle = 'rgba(96,70,40,.3)'; g.lineWidth = 2.6; g.setLineDash([2.6, 1.6]); g.stroke(along(e, 0, 1.4)); g.setLineDash([]); }
  if (D) for (const n of nodes) lots(g, T, n);
  for (const e of edges) if (e.terrain === 'river') ferry(g, T, e);
  const roads = edges.filter((e) => !e.hidden && e.terrain !== 'river').sort((a, b) => PAVED[a.terrain] - PAVED[b.terrain]);
  // Shoulders first, for all roads, so they melt together where roads meet.
  for (const e of roads) for (const [w, a] of D ? [[2.7, 0.2], [1.6, 0.36], [0.55, 0.9]] : [[1.4, 0.7]]) { g.fillStyle = alpha(ROAD[e.terrain].edge, e.terrain === 'sand' ? a * 0.4 : a); g.fill(ribbon(e, w, D ? 1.4 : 0, w)); }
  for (const n of nodes) { const j = joint(T, n); g.fillStyle = g.strokeStyle = alpha(ROAD[j.terrain].edge, 0.3); if (D) for (const w of [3.4, 2, 0.9]) { g.lineWidth = w; g.stroke(j.wide); } g.fillStyle = alpha(ROAD[j.terrain].edge, 0.8); g.fill(j.wide); }
  if (near(M.nodes[M.start].x, M.nodes[M.start].y, 34)) paddock(g, T);
  for (const e of roads) { body(g, e, D); if (D) yield; }
  for (const n of nodes) {
    const j = joint(T, n);
    if (!D) { g.fillStyle = ROAD[j.terrain].fill; g.beginPath(); g.arc(n.x, n.y, 9, 0, 7); g.fill(); g.fill(j.path); continue; }
    if (!near(n.x, n.y, 22)) continue;
    // The surface of the main road fades into the others over several metres.
    const s = pad(g, 'mask'); s.fillStyle = ROAD[j.terrain].fill; s.fill(j.path); s.fillStyle = roadFill(s, j.terrain); s.fill(j.path);
    const q = s.createRadialGradient(n.x, n.y, 0, n.x, n.y, j.reach); q.addColorStop(0, 'rgba(255,248,214,.2)'); q.addColorStop(0.5, 'rgba(255,248,214,0)'); q.addColorStop(1, 'rgba(255,248,214,0)'); s.fillStyle = q; s.fill(j.path);
    if (j.mixed) { // Broken edges and scattered patches instead of a blur
      s.globalCompositeOperation = 'destination-out'; const z = stream(n.id * 13 + 5), m = s.createRadialGradient(n.x, n.y, 0, n.x, n.y, j.reach); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.72, 'rgba(0,0,0,0)'); m.addColorStop(0.9, '#000'); s.fillStyle = m; s.fillRect(x0, y0, x1 - x0, y1 - y0); s.fillStyle = '#000';
      for (let k = 0; k < 520; k++) { const a = z(0, 6.283), f = 0.5 + Math.sqrt(z()) * 0.46, d = f * j.reach, q = 0.16 + (f - 0.5) * z(0.6, 3); s.beginPath(); s.ellipse(n.x + Math.cos(a) * d, n.y + Math.sin(a) * d, q * 1.4, q, a, 0, 7); s.fill(); }
      s.globalCompositeOperation = 'source-over'; }
    stamp(g, s);
  }
  if (!D) return;
  yield;
  for (const e of roads) markings(g, T, e, x0, y0, x1, y1);
  for (const n of nodes) if (n.checkpoint && near(n.x, n.y, 8)) medallion(g, n, joint(T, n).terrain);
  start(g, T);
  yield;
  for (const e of roads) verge(g, T, e, x0, y0, x1, y1);
  litter(g, T, x0, y0, x1, y1);
  yield;
  // Shadows are collected first, so that they do not get darker where they overlap.
  const s = pad(g, 'mask');
  for (const q of sceneryIn(T, x0 - 14, y0 - 6, x1 + 7, y1 + 1)) { const p = DECOR[q.id](); cast(s, p, q.x, q.y, (p.scale * q.s) / PX); }
  for (const n of M.nodes) if (near(n.x, n.y, 60)) for (const b of n.buildings) if (near(b.x, b.y, 24) && b.type !== 'jetty') { const p = building(b.type); cast(s, p, b.x, b.y - 0.6, p.scale / PX); }
  const f = M.nodes[M.finish]; if (near(f.x, f.y, 60)) { const p = lighthouse(); cast(s, p, f.x + 13, f.y - 7.6, p.scale / PX); }
  stamp(g, s, 0.36);
  yield;
  for (const e of roads) {
    const list = RAILS[e.region]; if (!list || e.terrain === 'steps' || e.terrain === 'climb' || e.terrain === 'swamp' || e.terrain === 'cave' || e.id === M.nodes[M.start].out[0]) continue;
    const l = line(e);
    for (const side of [-1, 1]) for (let k = 26; k < l.n - 40; k += 26) {
      let q = hash2(k, e.id * 2 + side, 81); const len = 13 + Math.floor(hash2(k, e.id, 82) * 9), kind = list.find(([, w]) => (q -= w) < 0)?.[0];
      if (!kind || !(inside(l, k, x0, y0, x1, y1, 6) || inside(l, k + len, x0, y0, x1, y1, 6) || inside(l, k + (len >> 1), x0, y0, x1, y1, 6))) continue;
      const o = side * (e.half + 2.4), clear = [0, 0.25, 0.5, 0.75, 1].every((f) => { const i = Math.round(k + f * len), x = l.x[i] - l.ty[i] * o, y = l.y[i] + l.tx[i] * o; return T.roadGap(x, y) > 1.2 && !T.wet(x, y, 1) && !T.yard(x, y, 1.5); });
      if (clear) rail(g, e, side, kind, k, k + len);
    }
  }
}

/** The place where fifteen racers line up. The road grows out of it. */
function paddock(g: G, T: Terrain): void {
  const M = T.map, e = M.edges[M.nodes[M.start].out[0]], x = e.pts[0], y = e.pts[1], h = e.half;
  // The paddock behind the line, so that the road does not begin in the grass
  const pad = (o: number) => { g.beginPath(); g.moveTo(x + 10.6, y - h - o); g.lineTo(x - 8, y - h - o); g.bezierCurveTo(x - 13 - o, y - h - o, x - 14 - o, y - h * 0.6, x - 14 - o, y); g.bezierCurveTo(x - 14 - o, y + h * 0.6, x - 13 - o, y + h + o, x - 8, y + h + o); g.lineTo(x + 10.6, y + h + o); g.closePath(); };
  const st = ROAD.asphalt; g.lineJoin = 'round';
  for (const [o, a] of [[3, 0.2], [1.8, 0.4]]) { g.fillStyle = alpha(st.edge, a); pad(o); g.fill(); }
  for (const [o, c, d] of [[0.85, '#8d8578', 0.2], [0.85, '#b0a898', 0], [0.66, '#e2dbca', -0.12]] as [number, string, number][]) { g.save(); g.translate(0, d); g.fillStyle = c; pad(o); g.fill(); g.restore(); }
  g.fillStyle = st.fill; pad(0); g.fill(); g.fillStyle = roadFill(g, 'asphalt'); g.fill();
}
/** The starting grid: numbered boxes, the line itself and tyre marks from last year. */
function start(g: G, T: Terrain): void {
  const M = T.map, n = M.nodes[M.start], e = M.edges[n.out[0]], x = e.pts[0], y = e.pts[1], h = e.half;
  g.lineCap = 'butt';
  const skid = g.createLinearGradient(x + 4, 0, x + 44, 0); skid.addColorStop(0, 'rgba(24,24,34,.05)'); skid.addColorStop(0.2, 'rgba(24,24,34,.24)'); skid.addColorStop(1, 'rgba(24,24,34,0)');
  g.strokeStyle = skid; for (const o of [-6, -4.4, 3, 5.2]) { g.lineWidth = 0.55; g.beginPath(); g.moveTo(x + 4, y + o); g.bezierCurveTo(x + 18, y + o, x + 26, y + o * 0.7, x + 44, y + o * 0.62); g.stroke(); }
  for (let k = 0; k < 20; k++) for (let r = 0; r < 3; r++) { g.fillStyle = (k + r) % 2 ? '#23232f' : '#f6f1e2'; g.fillRect(x + 1 + r * ((h * 2 - 1) / 20), y - h + 0.5 + (k * (h * 2 - 1)) / 20, (h * 2 - 1) / 20 + 0.02, (h * 2 - 1) / 20 + 0.02); }
  g.save(); g.globalAlpha = 0.6; g.fillStyle = roadFill(g, 'asphalt'); g.fillRect(x + 1, y - h + 0.5, 4.2, h * 2 - 1); g.restore();
  // A box and a number for each of the fifteen, in three rows like on a race track
  g.strokeStyle = 'rgba(255,246,222,.72)'; g.lineWidth = 0.17;
  for (let id = 0; id < GRID; id++) {
    const py = y + gridLane(id) * GRID_STEP, px = x - gridRow(id) + 0.75;
    g.beginPath(); g.moveTo(px - 1.5, py - 0.72); g.lineTo(px, py - 0.72); g.lineTo(px, py + 0.72); g.lineTo(px - 1.5, py + 0.72); g.stroke();
    g.save(); g.translate(x - 5.2 - gridRow(id) * 0.55, py); g.scale(0.05, 0.05); g.font = '25px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,246,222,.62)'; g.fillText(String(id + 1), 0, 1); g.restore();
  }
}

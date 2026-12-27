import { REGIONS, type RegionId, type TerrainId } from '../../shared/data/terrain';
import { poseAt } from '../../shared/map/geometry';
import type { GameMap } from '../../shared/map/types';
import { clamp, hash2, valueNoise } from '../../shared/rng';
import { canvas, pixels } from '../art/baker';
import type { DecorId } from '../art/scenery';

/** Pixels per metre in the world view at zoom 1. */
export const PX = 20;
const CELL = 8;
const HASH = 40;

export interface RoadStyle { edge: string; fill: string }
/** Road colours: `edge` is the shoulder, `fill` the surface under its painted texture. */
export const ROAD: Record<TerrainId, RoadStyle> = {
  asphalt: { edge: '#a89a7c', fill: '#6b6e7b' },
  cobble: { edge: '#94845f', fill: '#bdab8a' },
  dirt: { edge: '#9c7846', fill: '#cda672' },
  grass: { edge: '#a08f52', fill: '#c9b174' },
  forest: { edge: '#6d5636', fill: '#ad8c5e' },
  dense: { edge: '#4c4a2c', fill: '#8f7f50' },
  sand: { edge: '#d6ae6c', fill: '#efd295' },
  rocky: { edge: '#7c705f', fill: '#a89c8a' },
  swamp: { edge: '#4a3f2a', fill: '#8a6a42' },
  snow: { edge: '#b7cfe0', fill: '#e6f0f7' },
  cave: { edge: '#322d3c', fill: '#655d72' },
  climb: { edge: '#5a5149', fill: '#857a6d' },
  river: { edge: '#ffffff', fill: '#58b2df' },
  steps: { edge: '#a2926a', fill: '#d9caa2' },
};
/** How high the land rises away from roads, in terraces. */
const RISE: Record<RegionId, number> = { start: 0.8, forest: 1.75, highway: 1.4, village: 0.9, canyon: 3.3, valley: 1.5, mountain: 3.4, snow: 2.8, plains: 1.1, swamp: 0.9, desert: 1.7, city: 0, coast: 1.5, farmland: 0.95, jungle: 2.1 };
const ROLL: Record<RegionId, number> = { start: 0.5, forest: 0.7, highway: 0.6, village: 0.5, canyon: 1.1, valley: 0.7, mountain: 1.3, snow: 1.1, plains: 0.75, swamp: 0.35, desert: 1.7, city: 0.1, coast: 0.7, farmland: 0.55, jungle: 0.75 };

/** Continuous information about the island used by the world painter, the maps and scenery placement. */
export class Terrain {
  readonly cols: number;
  readonly rows: number;
  private region: Uint8Array;
  private hash = new Map<number, number[]>();
  readonly regions = Object.keys(REGIONS) as RegionId[];
  readonly low: HTMLCanvasElement;
  /** Coarse mask of cells close to a river, so that dry land never pays for the exact distance. */
  private damp: Uint8Array;
  private spots = new Map<number, { x: number; y: number; r: number }[]>();
  readonly cellCache = new Map<number, Scenery | null>();
  readonly blockCache = new Map<number, Scenery | null>();
  besideRoad: Map<number, Scenery[]> | null = null;

  constructor(readonly map: GameMap) {
    this.cols = Math.ceil(map.width / CELL); this.rows = Math.ceil(map.height / CELL);
    this.region = new Uint8Array(this.cols * this.rows);
    for (const e of map.edges) for (let i = 0; i < e.pts.length; i += 2) {
      const k = this.key(e.pts[i], e.pts[i + 1]);
      let l = this.hash.get(k);
      if (!l) this.hash.set(k, (l = []));
      l.push(e.id, i);
    }
    this.low = this.raster();
    this.damp = new Uint8Array(this.cols * this.rows);
    for (const r of map.rivers) { const m = Math.ceil((r.width / 2 + 34) / CELL); for (let i = 0; i < r.pts.length; i += 2) { const c = Math.floor(r.pts[i] / CELL), q = Math.floor(r.pts[i + 1] / CELL); for (let j = -m; j <= m; j++) for (let k = -m; k <= m; k++) if (c + k >= 0 && c + k < this.cols && q + j >= 0 && q + j < this.rows) this.damp[(q + j) * this.cols + c + k] = 1; } }
    const spot = (x: number, y: number, r: number) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (Math.floor(y / 48) + j) * 1000 + Math.floor(x / 48) + i, l = this.spots.get(k), q = { x, y, r }; if (l) l.push(q); else this.spots.set(k, [q]); } };
    for (const n of map.nodes) { spot(n.x, n.y, 10.5); for (const b of n.buildings) { spot(b.x - 3, b.y - 1, 6.6); spot(b.x + 3, b.y - 1, 6.6); } }
    const f = map.nodes[map.finish]; spot(f.x + 13, f.y - 9, 13);
  }
  /** True on the forecourt of a junction or a building, widened by `m`. */
  yard(x: number, y: number, m: number): boolean {
    const l = this.spots.get(Math.floor(y / 48) * 1000 + Math.floor(x / 48));
    return !!l && l.some((s) => Math.hypot(s.x - x, (s.y - y) * 1.15) < s.r + m);
  }
  wet(x: number, y: number, m: number): boolean {
    const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows && this.damp[r * this.cols + c] === 1 && this.riverGap(x, y) < m;
  }
  riverNear(x0: number, y0: number, x1: number, y1: number, only?: { pts: number[]; width: number }): boolean {
    return (only ? [only] : this.map.rivers).some((r) => { const m = r.width; for (let i = 0; i < r.pts.length; i += 2) if (r.pts[i] > x0 - m && r.pts[i] < x1 + m && r.pts[i + 1] > y0 - m && r.pts[i + 1] < y1 + m) return true; return false; });
  }
  /** Gentle rolling of the land, for light and shade only. */
  swell(x: number, y: number, r: RegionId): number { const s = this.map.seed; return (valueNoise(x / 44, y / 44, s + 21) + valueNoise(x / 17, y / 17, s + 22) * 0.42) * ROLL[r]; }
  /** Height in terraces. Every whole number is the edge of a cliff. Roads, places and rivers keep their level ground. */
  height(x: number, y: number): number {
    const s = this.map.seed, raw = valueNoise(x / 47, y / 47, s + 31) * 0.68 + valueNoise(x / 19, y / 19, s + 32) * 0.32;
    const rise = (RISE[this.regionAt(x - 7, y)] + RISE[this.regionAt(x + 7, y)] + RISE[this.regionAt(x, y - 7)] + RISE[this.regionAt(x, y + 7)]) / 4;
    if (raw * rise < 1) return raw * rise;
    let k = clamp((this.roadGap(x, y) - 2.6) / 9, 0, 1);
    if (k > 0) k = Math.min(k, clamp((0.93 - this.shore(x, y)) / 0.05, 0, 1));
    if (k > 0 && this.wet(x, y, 20)) k = Math.min(k, clamp((this.riverGap(x, y) - 6) / 12, 0, 1));
    if (k > 0 && this.yard(x, y, 12)) k = Math.min(k, this.yard(x, y, 5) ? 0 : 0.35);
    return raw * rise * k;
  }
  private key(x: number, y: number): number { return Math.floor(y / HASH) * 1000 + Math.floor(x / HASH); }

  /** Distance to the nearest road edge in metres, negative on the road. Capped at about 40 m. */
  roadGap(x: number, y: number, except = -1): number {
    let best = 60;
    const cx = Math.floor(x / HASH), cy = Math.floor(y / HASH);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const l = this.hash.get((cy + j) * 1000 + cx + i);
      if (!l) continue;
      for (let k = 0; k < l.length; k += 2) {
        if (l[k] === except) continue;
        const e = this.map.edges[l[k]], q = l[k + 1];
        const d = Math.hypot(e.pts[q] - x, e.pts[q + 1] - y) - (e.hidden ? 2.4 : e.half);
        if (d < best) best = d;
      }
    }
    return best;
  }
  regionAt(x: number, y: number): RegionId {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(x / CELL))), r = Math.max(0, Math.min(this.rows - 1, Math.floor(y / CELL)));
    return this.regions[this.region[r * this.cols + c]];
  }
  /** Distance to river water, negative inside. */
  riverGap(x: number, y: number): number {
    let best = 999;
    for (const r of this.map.rivers) for (let i = 0; i < r.pts.length; i += 2) {
      const d = Math.hypot(r.pts[i] - x, r.pts[i + 1] - y) - r.width / 2;
      if (d < best) best = d;
    }
    return best;
  }
  /** Fraction of the distance from the island centre to the shore, above 1 is sea. */
  shore(x: number, y: number): number {
    const cx = this.map.width / 2, cy = this.map.height / 2, dx = x - cx, dy = y - cy;
    const K = this.map.coast.length / 2;
    const a = ((Math.atan2(dy, dx) / (Math.PI * 2)) * K + K) % K;
    const i = Math.floor(a) % K, j = (i + 1) % K, f = a - Math.floor(a);
    const c = this.map.coast;
    const r0 = Math.hypot(c[i * 2] - cx, c[i * 2 + 1] - cy), r1 = Math.hypot(c[j * 2] - cx, c[j * 2 + 1] - cy);
    return Math.hypot(dx, dy) / (r0 + (r1 - r0) * f);
  }

  /** Low resolution colour field. It is drawn scaled up with smoothing, which blends regions softly. */
  private raster(): HTMLCanvasElement {
    const img = new ImageData(this.cols, this.rows);
    const seeds: { x: number; y: number; r: number }[] = [];
    for (const n of this.map.nodes) seeds.push({ x: n.x, y: n.y, r: this.regions.indexOf(n.region) });
    for (const e of this.map.edges) { if (e.hidden) continue; const k = Math.floor(e.pts.length / 4) * 2; seeds.push({ x: e.pts[k], y: e.pts[k + 1], r: this.regions.indexOf(e.region) }); }
    const col = this.regions.map((r) => REGIONS[r].ground.map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }));
    const hills = this.regions.map((r) => (r === 'mountain' ? 1 : r === 'snow' ? 0.9 : r === 'canyon' ? 0.8 : r === 'desert' ? 0.45 : 0.16));
    // Bucket seeds so the nearest one is found quickly.
    const B = 260, bucket = new Map<number, typeof seeds>();
    for (const s of seeds) { const k = Math.floor(s.y / B) * 100 + Math.floor(s.x / B); const l = bucket.get(k); if (l) l.push(s); else bucket.set(k, [s]); }
    const seed = this.map.seed;
    for (let r = 0; r < this.rows; r++) for (let q = 0; q < this.cols; q++) {
      const x = q * CELL + 4, y = r * CELL + 4;
      const wx = x + (valueNoise(x / 70, y / 70, seed) - 0.5) * 120, wy = y + (valueNoise(x / 70 + 50, y / 70, seed) - 0.5) * 120;
      let best = 1e12, id = 0;
      const bx = Math.floor(wx / B), by = Math.floor(wy / B);
      for (let ring = 1; ring < 7 && best === 1e12; ring++) for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i++) {
        const l = bucket.get((by + j) * 100 + bx + i);
        if (l) for (const s of l) { const d = (s.x - wx) ** 2 + (s.y - wy) ** 2; if (d < best) { best = d; id = s.r; } }
      }
      this.region[r * this.cols + q] = id;
      const n = valueNoise(x / 42, y / 42, seed + 9) * 0.6 + valueNoise(x / 15, y / 15, seed + 3) * 0.4;
      const [a, b] = col[id];
      const h = (u: number, v: number) => valueNoise(u / 58, v / 58, seed + 21) + valueNoise(u / 24, v / 24, seed + 22) * 0.45;
      const light = (h(x - 9, y - 9) - h(x + 9, y + 9)) * hills[id] * 120;
      const p = (r * this.cols + q) * 4;
      for (let k = 0; k < 3; k++) img.data[p + k] = Math.max(0, Math.min(255, a[k] + (b[k] - a[k]) * n - light));
      img.data[p + 3] = 255;
    }
    const c = pixels(img), [soft, s] = canvas(this.cols, this.rows);
    s.drawImage(c, 0, 0); s.filter = 'blur(1.5px)'; s.drawImage(c, 0, 0);
    return soft;
  }
}

/** Scenery that belongs to a square of the map. The same square always produces the same trees. */
export interface Scenery { id: DecorId; x: number; y: number; s: number; tint: number }
type Mix = [DecorId, number][];
export const FLORA: Record<RegionId, { density: number; list: Mix; blocks?: { fill: number; list: Mix } }> = {
  start: { density: 0.34, list: [['oak1', 2], ['palm1', 2], ['palm2', 2], ['bush1', 2], ['cypress', 1], ['blossom1', 1]], blocks: { fill: 0.3, list: [['cottage1', 2], ['cottage2', 2], ['beachhut', 2], ['tent', 1]] } },
  forest: { density: 0.98, list: [['oak1', 4], ['oak2', 4], ['oak3', 4], ['birch1', 3], ['birch2', 2], ['pine1', 4], ['pine2', 3], ['bush1', 2.4], ['berry', 1.6], ['fernbig', 3], ['stump', 0.8], ['log', 0.8], ['rock1', 1], ['rock3', 0.8]] },
  highway: { density: 0.36, list: [['acacia', 3], ['bush3', 3], ['rock2', 2], ['dead', 1.4], ['autumn2', 1], ['tyres', 0.8], ['wreck', 0.7], ['pylon', 0.5], ['tallgrass', 3], ['barrel', 0.5]] },
  village: { density: 0.5, list: [['oak2', 2], ['birch1', 2], ['blossom1', 2.4], ['blossom2', 2], ['cypress', 1], ['bush1', 2], ['well', 0.4], ['cart', 0.5], ['lavender', 2], ['barrel', 0.6]], blocks: { fill: 0.6, list: [['cottage1', 3], ['cottage2', 3], ['cottage3', 3], ['cottage4', 2], ['barn', 0.7]] } },
  canyon: { density: 0.5, list: [['redrock1', 3], ['redrock2', 4], ['redrock3', 2], ['cactus1', 1.6], ['cactus2', 1.6], ['cactus3', 1], ['dead', 1.4], ['agave', 1.6], ['skull', 0.4]] },
  valley: { density: 0.6, list: [['oak1', 2.4], ['willow1', 2.6], ['willow2', 2], ['birch2', 2], ['tallgrass', 3], ['bush1', 2], ['berry', 1], ['rock1', 1], ['rock3', 1], ['blossom2', 1]] },
  mountain: { density: 0.62, list: [['pine1', 4], ['pine2', 4], ['pine3', 3], ['larch', 2], ['rock1', 2], ['rock2', 3], ['rock4', 2], ['cairn', 0.6], ['dead', 0.6]] },
  snow: { density: 0.62, list: [['snowpine1', 5], ['snowpine2', 5], ['snowrock1', 2], ['snowrock2', 1.6], ['ice', 0.8], ['snowman', 0.15]] },
  plains: { density: 0.44, list: [['acacia', 1.6], ['oak2', 1.6], ['autumn2', 1.4], ['tallgrass', 5], ['wheat', 4], ['sunflower', 2], ['bush3', 1.6], ['rock2', 0.8], ['hay', 0.8]], blocks: { fill: 0.09, list: [['windmill', 2], ['barn', 1], ['watertower', 1]] } },
  swamp: { density: 0.8, list: [['swamp1', 4], ['swamp2', 3.4], ['willow2', 1.4], ['cattail', 5], ['reeds', 4], ['dead', 1.6], ['fernbig', 2], ['log', 1], ['rock3', 1]] },
  desert: { density: 0.32, list: [['cactus1', 2.4], ['cactus2', 2.4], ['cactus3', 1.6], ['agave', 2], ['palm1', 1], ['sandstone', 1.8], ['redrock2', 0.8], ['skull', 0.6], ['ruin', 0.5]] },
  city: { density: 0.5, list: [['oak2', 3], ['blossom1', 1.4], ['cypress', 2], ['lamp', 2], ['bench', 1.4], ['planter', 2.4], ['kiosk', 0.7], ['statue', 0.5]], blocks: { fill: 0.86, list: [['tower1', 3], ['tower2', 3], ['tower3', 2.4], ['townhouse1', 3], ['townhouse2', 3], ['cottage2', 0.6]] } },
  coast: { density: 0.46, list: [['palm1', 4], ['palm2', 4], ['palm3', 3], ['rock1', 1], ['bush1', 1.6], ['agave', 1.4], ['tallgrass', 2], ['boat', 0.4], ['umbrella', 0.5], ['cypress', 1]], blocks: { fill: 0.1, list: [['beachhut', 3], ['cottage4', 1]] } },
  farmland: { density: 0.52, list: [['apple', 4], ['autumn1', 1.4], ['oak2', 1.6], ['hay', 2], ['wheat', 4], ['sunflower', 3], ['cart', 0.5], ['scarecrow', 0.5], ['bush1', 1], ['berry', 1]], blocks: { fill: 0.2, list: [['barn', 2], ['cottage3', 2], ['windmill', 0.8], ['haystack', 1.4]] } },
  jungle: { density: 1, list: [['jungle1', 5], ['jungle2', 5], ['jungle3', 4], ['banana', 4], ['palm2', 2], ['fernbig', 4], ['bush2', 3], ['totem', 0.4], ['ruin', 0.4], ['rock3', 1]] },
};
const BANK: Mix = [['cattail', 5], ['reeds', 4], ['willow1', 1], ['rock3', 1.6], ['tallgrass', 2]];
const COLD_BANK: Mix = [['rock1', 3], ['rock4', 2], ['reeds', 1]];
/** Height in metres, so tall scenery never hides the road behind it. Trees that are not listed count as 7. */
const TALL: Partial<Record<DecorId, number>> = { reeds: 0, cattail: 0, tallgrass: 0, lavender: 0, wheat: 0, sunflower: 1.5, fernbig: 0, stump: 0, log: 0, bush1: 1.5, bush2: 1.5, bush3: 1.5, berry: 1.5, rock1: 1.5, rock2: 1.5, rock3: 0, rock4: 3, redrock2: 1.5, redrock3: 8, sandstone: 3, snowrock1: 1.5, snowrock2: 2.5, ice: 2.5, snowman: 2, cairn: 2, hay: 1, haystack: 3, lamp: 4, cactus1: 4, cactus2: 1.5, cactus3: 3, agave: 0, skull: 0, redrock1: 5, tower1: 15, tower2: 12, tower3: 17, townhouse1: 10, townhouse2: 10, windmill: 9, watertower: 10, tyres: 1, wreck: 1.5, barrel: 1, bench: 1, planter: 1, kiosk: 4, statue: 5, tent: 3, umbrella: 3, boat: 1, well: 3, cart: 1.5, scarecrow: 3, totem: 4, ruin: 4, pylon: 9, beachhut: 5 };
const BULK: Partial<Record<DecorId, number>> = { cottage1: 5.4, cottage2: 5.4, cottage3: 5.4, cottage4: 5, barn: 6.4, tower1: 5.8, tower2: 6.4, tower3: 5.6, townhouse1: 5.6, townhouse2: 5.6, windmill: 4.6, watertower: 3.4, beachhut: 4, tent: 3.4, reeds: 0.8, cattail: 0.8, tallgrass: 0.7, wheat: 1.4, sunflower: 1.2, lavender: 1, lamp: 0.7, wreck: 2.8, boat: 3, ruin: 2.6, redrock3: 4.4, kiosk: 2.4 };
const PITCH = 5.7, BLOCK = 11.6;
const pickFrom = (list: Mix, u: number): DecorId => { let total = 0; for (const q of list) total += q[1]; let r = u * total; for (const [k, w] of list) { r -= w; if (r <= 0) return k; } return list[0][0]; };
/** Slight differences in colour keep a forest from looking stamped. */
const shades = [0xffffff, 0xfff4e2, 0xf2ffe8, 0xe6f2ea, 0xfffbea, 0xece9f6, 0xf6ecd8, 0xe2ecda];

function clear(T: Terrain, id: DecorId, x: number, y: number, bank = false): boolean {
  const bulk = BULK[id] ?? 1.7, tall = TALL[id] ?? 7;
  if (T.shore(x, y) > 0.952 || T.roadGap(x, y) < bulk + 1.6 || (tall > 0 && (T.roadGap(x, y - tall) < 1.2 || T.roadGap(x, y - tall / 2) < 1.5))) return false;
  if (!bank && T.wet(x, y, bulk + 3)) return false;
  if (T.yard(x, y, bulk + 0.5) || (tall > 3 && (T.yard(x, y - tall * 0.6, 1) || T.yard(x, y - tall, 0.5)))) return false;
  // Nothing grows out of a cliff face.
  const h = Math.floor(T.height(x, y)); return h === Math.floor(T.height(x, y - 3.2)) && h === Math.floor(T.height(x + 1, y + 0.8));
}
function block(T: Terrain, i: number, j: number): Scenery | null {
  const k = j * 4096 + i, m = T.blockCache; let v = m.get(k);
  if (v !== undefined) return v;
  const x = (i + 0.5 + (hash2(i, j, 51) - 0.5) * 0.2) * BLOCK, y = (j + 0.5 + (hash2(i, j, 52) - 0.5) * 0.2) * BLOCK, f = FLORA[T.regionAt(x, y)].blocks, id = f && hash2(i, j, 53) < f.fill ? pickFrom(f.list, hash2(i, j, 54)) : null;
  v = id && clear(T, id, x, y) ? { id, x, y, s: 1.24 + hash2(i, j, 55) * 0.16, tint: shades[Math.floor(hash2(i, j, 56) * 3)] } : null;
  m.set(k, v);
  return v;
}
function cell(T: Terrain, i: number, j: number): Scenery | null {
  const k = j * 4096 + i, m = T.cellCache; let v = m.get(k);
  if (v !== undefined) return v;
  v = null;
  const x = (i + 0.12 + hash2(i, j, 41) * 0.76) * PITCH, y = (j + 0.12 + hash2(i, j, 42) * 0.76) * PITCH, r = T.regionAt(x, y), f = FLORA[r], bank = T.wet(x, y, 4.5) && !T.wet(x, y, 0.4);
  const clump = 0.5 + valueNoise(x / 26, y / 26, T.map.seed + 60);
  if (hash2(i, j, 43) < (bank ? 0.85 : f.density * clump)) {
    const id = pickFrom(bank ? (r === 'snow' || r === 'mountain' ? COLD_BANK : BANK) : f.list, hash2(i, j, 44)), bi = Math.floor(x / BLOCK), bj = Math.floor(y / BLOCK), bulk = BULK[id] ?? 1.7;
    let free = clear(T, id, x, y, bank);
    if (free && (f.blocks || r === 'highway')) for (let q = -1; q <= 1 && free; q++) for (let p = -1; p <= 1 && free; p++) { const b = block(T, bi + p, bj + q); if (b && Math.hypot(b.x - x, (b.y - y) * 1.3) < (BULK[b.id] ?? 5) + bulk) free = false; }
    if (free) v = { id, x, y, s: 0.82 + hash2(i, j, 45) * 0.38, tint: shades[Math.floor(hash2(i, j, 46) * shades.length)] };
  }
  m.set(k, v);
  return v;
}
/** Things that follow a road: street lamps in town, billboards on the highway, poles in the snow. */
const BESIDE: Partial<Record<RegionId, [DecorId, number, number][]>> = { city: [['lamp', 24, 1.5]], village: [['lamp', 34, 1.6]], highway: [['billboard', 74, 5], ['pylon', 52, 9]], snow: [['pole', 18, 1.6]], coast: [['pole', 40, 1.8]], mountain: [['cairn', 38, 2]], jungle: [['totem', 70, 3]], desert: [['pole', 30, 2]] };
function roadside(T: Terrain): Map<number, Scenery[]> {
  const out = new Map<number, Scenery[]>(), M = T.map, pose = { x: 0, y: 0, tx: 1, ty: 0 };
  for (const e of M.edges) {
    const list = BESIDE[e.region]; if (!list || e.hidden || e.from === M.start || ['river', 'steps', 'climb', 'cave', 'swamp'].includes(e.terrain)) continue;
    for (const [id, every, off] of list) for (let s = 24 + (e.id % 7), k = 0; s < e.length - 22; s += every, k++) {
      poseAt(e, s, pose); const side = k % 2 ? 1 : -1, x = pose.x - pose.ty * (e.half + off) * side, y = pose.y + pose.tx * (e.half + off) * side, tall = TALL[id] ?? 7;
      if (T.roadGap(x, y) < 1 || T.wet(x, y, 2) || T.yard(x, y, 1) || (tall > 5 && (T.roadGap(x, y - tall) < 0.5 || T.roadGap(x, y - tall / 2) < 0.8))) continue;
      const q = Math.floor(y / 50) * 1000 + Math.floor(x / 50), l = out.get(q), v: Scenery = { id, x, y, s: 1, tint: 0xffffff }; if (l) l.push(v); else out.set(q, [v]);
    }
  }
  return out;
}

export function sceneryIn(T: Terrain, x0: number, y0: number, x1: number, y1: number): Scenery[] {
  const out: Scenery[] = [], add = (v: Scenery | null) => { if (v && v.x >= x0 && v.x < x1 && v.y >= y0 && v.y < y1) out.push(v); };
  for (let j = Math.floor(y0 / PITCH); j * PITCH < y1; j++) for (let i = Math.floor(x0 / PITCH); i * PITCH < x1; i++) add(cell(T, i, j));
  for (let j = Math.floor(y0 / BLOCK); j * BLOCK < y1; j++) for (let i = Math.floor(x0 / BLOCK); i * BLOCK < x1; i++) add(block(T, i, j));
  const beside = (T.besideRoad ??= roadside(T));
  for (let j = Math.floor(y0 / 50); j * 50 < y1; j++) for (let i = Math.floor(x0 / 50); i * 50 < x1; i++) beside.get(j * 1000 + i)?.forEach(add);
  return out;
}

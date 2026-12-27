import type { RegionId, TerrainId } from '../../shared/data/terrain';
import { canvas } from '../art/baker';
import { alpha, lit, stream, type G } from '../art/paint';

/**
 * Seamless surfaces, painted once at start. Ground tiles are mostly transparent: they add blades, grains and
 * cracks on top of the colour of the land, so regions still blend into each other.
 */
const T = 512;
type R = (a?: number, b?: number) => number;
/** Paint something at x, y and again on the opposite side when it crosses the border of the tile. */
function wrap(g: G, x: number, y: number, r: number, draw: () => void): void {
  const sides = (v: number) => (v < r ? [0, T] : v > T - r ? [0, -T] : [0]);
  for (const dx of sides(x)) for (const dy of sides(y)) { g.save(); g.translate(x + dx, y + dy); draw(); g.restore(); }
}
const spots = (g: G, r: R, n: number, size: [number, number], colors: string[], flat = 0.7) => { for (let k = 0; k < n; k++) { const s = r(...size), c = colors[Math.floor(r(0, colors.length))], a = r(0, 3.14); wrap(g, r(0, T), r(0, T), s * 1.2, () => { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, s, s * flat, a, 0, 7); g.fill(); }); } };
const haze = (g: G, r: R, n: number, size: [number, number], colors: string[]) => { for (let k = 0; k < n; k++) { const s = r(...size), c = colors[k % colors.length], a = r(0, 3); wrap(g, r(0, T), r(0, T), s, () => { g.rotate(a); g.scale(1, 0.62); const q = g.createRadialGradient(0, 0, 0, 0, 0, s); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill(); }); } };
/** Grass in clumps: blades fan out from shared roots, and the light falls on the left ones. */
const blades = (g: G, r: R, n: number, h: [number, number], dark: string, light: string, w = 1.5) => {
  for (let k = 0; k < n; k++) {
    const x = r(0, T), y = r(0, T), m = 3 + Math.floor(r(0, 4)), H = r(...h), c = r() < 0.52 ? dark : light, fan = Array.from({ length: m }, () => [r(-3.4, 3.4), r(-0.55, 0.55), r(0.6, 1.1)]);
    wrap(g, x, y, H + 6, () => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const [px, lean, q] of fan) { g.moveTo(px, 0); g.quadraticCurveTo(px + lean * H * 0.3, -H * q * 0.6, px + lean * H, -H * q); } g.stroke(); });
  }
};
const cracks = (g: G, r: R, n: number, len: [number, number], c: string, w: number) => { for (let k = 0; k < n; k++) { let a = r(0, 6.28); const L = r(...len), seg = Array.from({ length: 7 }, () => { a += r(-0.7, 0.7); return [Math.cos(a) * L / 7, Math.sin(a) * L / 7]; }); wrap(g, r(0, T), r(0, T), L, () => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); let x = 0, y = 0; g.moveTo(0, 0); for (const [dx, dy] of seg) { x += dx; y += dy; g.lineTo(x, y); } g.stroke(); }); } };
/** Fitted stones with rounded corners and worn colours, in rows that close over the border of the tile. */
const stones = (g: G, r: R, rows: number, wide: [number, number], gap: number, tint: () => string, round = 0.35) => {
  const h = T / rows;
  for (let j = 0; j < rows; j++) {
    const cut: number[] = []; let x = 0; while (x < T - h * wide[0]) { cut.push(x); x += h * r(...wide); }
    const k = T / x, off = r(0, h);
    cut.forEach((c, i) => {
      const a = c * k + off, w = ((cut[i + 1] ?? x) - c) * k, col = tint(), y = j * h, skew = r(-0.05, 0.05) * h;
      wrap(g, a % T, y + h / 2, w + 2, () => {
        const X = gap / 2, W = w - gap, H = h - gap, rad = Math.min(W, H) * round;
        g.fillStyle = 'rgba(24,20,28,.28)'; g.beginPath(); g.roundRect(X + 1.2, -H / 2 + 1.6 + skew, W, H, rad); g.fill();
        g.fillStyle = col; g.beginPath(); g.roundRect(X, -H / 2 + skew, W, H, rad); g.fill();
        g.strokeStyle = 'rgba(255,250,228,.26)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(X + rad * 0.5, -H / 2 + 1.2 + skew); g.lineTo(X + W - rad, -H / 2 + 1.2 + skew); g.stroke();
      });
    });
  }
};

type Paint = (g: G, r: R) => void;
const GROUND: Record<string, Paint> = {
  grass: (g, r) => {
    haze(g, r, 26, [40, 110], ['rgba(30,86,30,.2)', 'rgba(224,240,130,.17)', 'rgba(40,96,56,.16)']);
    blades(g, r, 820, [6, 13], 'rgba(28,78,36,.3)', 'rgba(226,246,140,.3)');
    spots(g, r, 120, [1.6, 3], ['rgba(36,94,44,.35)', 'rgba(240,250,190,.3)']);
  },
  meadow: (g, r) => {
    haze(g, r, 24, [40, 120], ['rgba(40,100,40,.2)', 'rgba(250,240,140,.2)', 'rgba(60,130,60,.16)']);
    blades(g, r, 900, [7, 16], 'rgba(34,96,44,.3)', 'rgba(238,250,150,.34)');
    for (const [c, n] of [['#ffffff', 46], ['#ffe066', 40], ['#f59ac0', 16]] as [string, number][]) for (let k = 0; k < n; k++) wrap(g, r(0, T), r(0, T), 6, () => { g.fillStyle = 'rgba(24,70,34,.35)'; g.beginPath(); g.arc(0.9, 1.4, 2.5, 0, 7); g.fill(); g.fillStyle = c; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(Math.cos(q * 1.257) * 1.8, Math.sin(q * 1.257) * 1.5, 1.25, 0, 7); g.fill(); } g.fillStyle = '#e8a22a'; g.beginPath(); g.arc(0, 0, 0.9, 0, 7); g.fill(); });
  },
  dry: (g, r) => {
    haze(g, r, 26, [40, 120], ['rgba(120,86,30,.2)', 'rgba(255,240,160,.22)', 'rgba(96,110,40,.18)']);
    blades(g, r, 860, [7, 15], 'rgba(104,84,28,.32)', 'rgba(255,240,160,.4)');
    spots(g, r, 60, [1.6, 3.6], ['rgba(110,86,52,.45)', 'rgba(255,246,214,.35)']);
  },
  forest: (g, r) => {
    haze(g, r, 30, [36, 110], ['rgba(20,50,30,.3)', 'rgba(108,76,36,.22)', 'rgba(150,190,80,.16)']);
    blades(g, r, 420, [6, 13], 'rgba(18,56,30,.36)', 'rgba(170,214,104,.28)');
    for (let k = 0; k < 520; k++) { const a = r(0, 6.28), c = ['rgba(150,96,44,.55)', 'rgba(188,130,56,.5)', 'rgba(98,64,36,.5)', 'rgba(120,140,60,.5)'][Math.floor(r(0, 4))], s = r(2.2, 4.4); wrap(g, r(0, T), r(0, T), 6, () => { g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.7, s, 0); g.quadraticCurveTo(0, s * 0.7, -s, 0); g.fill(); }); }
    cracks(g, r, 26, [18, 42], 'rgba(70,46,28,.5)', 2);
  },
  jungle: (g, r) => {
    haze(g, r, 30, [36, 110], ['rgba(8,50,40,.32)', 'rgba(150,220,90,.17)', 'rgba(10,64,44,.26)']);
    blades(g, r, 360, [7, 15], 'rgba(8,60,40,.4)', 'rgba(150,226,110,.3)');
    for (let k = 0; k < 150; k++) { const a = r(0, 6.28), s = r(9, 18), c = r() < 0.5 ? 'rgba(12,72,48,.42)' : 'rgba(110,196,98,.32)'; wrap(g, r(0, T), r(0, T), 20, () => { g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.5, -s * 0.42, s, 0); g.quadraticCurveTo(s * 0.5, s * 0.42, 0, 0); g.fill(); g.strokeStyle = 'rgba(220,255,190,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1, 0); g.lineTo(s - 1, 0); g.stroke(); }); }
  },
  sand: (g, r) => {
    haze(g, r, 22, [50, 130], ['rgba(170,110,44,.17)', 'rgba(255,246,206,.28)']);
    for (let k = 0; k < 62; k++) { const y = (k / 62) * T, p = r(0, 6.28), a = r(0.1, 0.24); for (const [o, c] of [[0, `rgba(146,92,36,${a})`], [2.4, `rgba(255,248,216,${a * 1.3})`]] as [number, string][]) { g.strokeStyle = c; g.lineWidth = 1.7; g.beginPath(); for (let x = 0; x <= T; x += 8) { const q = (x / T) * 6.2832, v = y + o + Math.sin(q * 2 + p * 0.3) * 7 + Math.sin(q * 5 + p) * 2.6; if (x) g.lineTo(x, v); else g.moveTo(x, v); } g.stroke(); } }
    spots(g, r, 520, [0.7, 1.6], ['rgba(140,90,40,.4)', 'rgba(255,252,232,.6)']);
  },
  redrock: (g, r) => {
    haze(g, r, 24, [40, 120], ['rgba(120,44,20,.24)', 'rgba(255,206,140,.22)', 'rgba(150,70,34,.18)']);
    for (let k = 0; k < 22; k++) { const y = r(0, T), p = r(0, 6.28); for (const d of [0, T, -T]) { g.strokeStyle = k % 2 ? 'rgba(118,48,24,.24)' : 'rgba(255,214,160,.22)'; g.lineWidth = r(3, 9); g.beginPath(); for (let x = 0; x <= T; x += 12) { const q = (x / T) * 6.2832, v = y + d + Math.sin(q + p) * 18 + Math.sin(q * 3 + p) * 6; if (x) g.lineTo(x, v); else g.moveTo(x, v); } g.stroke(); } }
    cracks(g, r, 40, [30, 90], 'rgba(92,34,18,.42)', 1.7);
    spots(g, r, 170, [1.4, 4.4], ['rgba(110,46,24,.5)', 'rgba(255,214,166,.42)', 'rgba(150,74,40,.5)']);
  },
  rock: (g, r) => {
    haze(g, r, 26, [40, 120], ['rgba(40,48,66,.24)', 'rgba(255,248,226,.2)', 'rgba(96,110,60,.2)']);
    for (let k = 0; k < 130; k++) { const s = r(8, 28), P = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 6.283, q = s * r(0.6, 1.1); return [Math.cos(a) * q, Math.sin(a) * q * 0.66]; }), up = r() < 0.5; wrap(g, r(0, T), r(0, T), s + 6, () => { g.fillStyle = up ? 'rgba(255,250,232,.13)' : 'rgba(30,36,52,.13)'; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.fill(); g.strokeStyle = 'rgba(30,34,48,.2)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(P[1][0], P[1][1]); g.lineTo(P[2][0], P[2][1]); g.stroke(); }); }
    cracks(g, r, 46, [30, 80], 'rgba(30,32,44,.36)', 1.6);
    spots(g, r, 240, [1.2, 3.6], ['rgba(46,50,62,.42)', 'rgba(255,252,240,.36)', 'rgba(140,150,80,.4)']);
  },
  snow: (g, r) => {
    haze(g, r, 30, [40, 130], ['rgba(96,148,196,.2)', 'rgba(255,255,255,.6)', 'rgba(130,170,214,.17)']);
    for (let k = 0; k < 70; k++) { const w = r(30, 90); wrap(g, r(0, T), r(0, T), w + 8, () => { g.strokeStyle = 'rgba(110,158,202,.3)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-w / 2, 0); g.quadraticCurveTo(0, -w * 0.16, w / 2, 2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-w / 2, -3); g.quadraticCurveTo(0, -w * 0.16 - 3, w / 2, -1); g.stroke(); }); }
    spots(g, r, 260, [0.8, 1.7], ['rgba(255,255,255,.95)', 'rgba(120,170,215,.4)']);
  },
  mire: (g, r) => {
    haze(g, r, 30, [40, 110], ['rgba(24,44,34,.32)', 'rgba(170,186,90,.18)', 'rgba(66,54,30,.26)']);
    for (let k = 0; k < 15; k++) { const s = r(16, 44), q = r(0, 99); wrap(g, r(0, T), r(0, T), s + 8, () => { for (const [d, c] of [[4, 'rgba(48,42,26,.45)'], [0, 'rgba(58,92,88,.66)'], [-s * 0.3, 'rgba(120,160,146,.3)']] as [number, string][]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 18; i++) { const a = (i / 18) * 6.283, z = (s + d) * (0.86 + Math.sin(a * 3 + q) * 0.12); g.lineTo(Math.cos(a) * z, Math.sin(a) * z * 0.55); } g.fill(); } g.strokeStyle = 'rgba(226,244,226,.35)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(-s * 0.14, -s * 0.12, s * 0.4, s * 0.16, 0, 3.3, 5.4); g.stroke(); }); }
    blades(g, r, 520, [7, 17], 'rgba(28,54,28,.42)', 'rgba(196,208,110,.32)');
  },
  paving: (g, r) => { stones(g, r, 26, [1, 1.7], 1.6, () => { const k = r(-0.13, 0.24); return k < 0 ? `rgba(96,82,76,${-k})` : `rgba(255,250,232,${k})`; }, 0.1); haze(g, r, 14, [40, 110], ['rgba(70,56,50,.13)', 'rgba(255,250,226,.16)']); },
  field: (g, r) => {
    for (let j = 0; j < 16; j++) { const y = (j + 0.5) * 32; for (const [o, c, w] of [[7, 'rgba(96,66,30,.3)', 7], [0, 'rgba(60,112,40,.32)', 11], [-3, 'rgba(210,226,110,.3)', 5]] as [number, string, number][]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(0, y + o); for (let x = 0; x <= T; x += 16) g.lineTo(x, y + o + Math.sin((x / T) * 12.566 + j) * 1.4); g.stroke(); } }
    blades(g, r, 420, [7, 15], 'rgba(50,96,36,.34)', 'rgba(240,238,130,.42)');
  },
  shore: (g, r) => { haze(g, r, 20, [40, 120], ['rgba(150,100,40,.14)', 'rgba(255,250,220,.3)']); spots(g, r, 620, [0.7, 1.8], ['rgba(150,104,54,.36)', 'rgba(255,253,236,.65)']); for (let k = 0; k < 26; k++) wrap(g, r(0, T), r(0, T), 8, () => { g.fillStyle = 'rgba(120,80,60,.3)'; g.beginPath(); g.arc(1, 1.4, 3.4, 0, 7); g.fill(); g.fillStyle = '#fff1e2'; g.beginPath(); g.arc(0, 0, 3.4, Math.PI, 0); g.fill(); }); },
};
const REGION_TILE: Record<RegionId, string> = {
  start: 'grass', forest: 'forest', highway: 'dry', village: 'meadow', canyon: 'redrock', valley: 'meadow', mountain: 'rock', snow: 'snow', plains: 'dry', swamp: 'mire', desert: 'sand', city: 'paving', coast: 'grass', farmland: 'grass', jungle: 'jungle',
};

const grit = (g: G, r: R, n: number, dark = 0.3, light = 0.3, s: [number, number] = [0.7, 1.7]) => spots(g, r, n, s, [`rgba(24,20,28,${dark})`, `rgba(255,248,230,${light})`]);
const ROADS: Record<string, Paint> = {
  asphalt: (g, r) => { haze(g, r, 22, [60, 150], ['rgba(20,22,34,.09)', 'rgba(226,226,222,.11)']); grit(g, r, 2600, 0.24, 0.2, [0.6, 1.3]); cracks(g, r, 16, [40, 120], 'rgba(22,22,32,.5)', 1.7); for (let k = 0; k < 4; k++) { const w = r(40, 84), h = r(26, 48), a = r(-0.2, 0.2); wrap(g, r(0, T), r(0, T), 80, () => { g.rotate(a); g.fillStyle = 'rgba(30,31,42,.24)'; g.strokeStyle = 'rgba(22,22,30,.38)'; g.lineWidth = 2; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 5); g.fill(); g.stroke(); }); } },
  setts: (g, r) => { g.fillStyle = 'rgba(66,54,46,.42)'; g.fillRect(0, 0, T, T); const c = ['#c8b795', '#bda983', '#d5c6a7', '#b09c7c', '#ccbd9e', '#a99a86']; stones(g, r, 20, [0.95, 1.45], 3, () => lit(c[Math.floor(r(0, c.length))], r(-0.14, 0.16)), 0.4); haze(g, r, 14, [40, 110], ['rgba(50,40,34,.16)', 'rgba(255,248,220,.14)']); },
  earth: (g, r) => { haze(g, r, 28, [26, 100], ['rgba(84,50,22,.2)', 'rgba(255,236,190,.22)', 'rgba(70,46,26,.14)']); grit(g, r, 900, 0.22, 0.32); for (let k = 0; k < 120; k++) { const s = r(1.8, 4.4); wrap(g, r(0, T), r(0, T), 6, () => { g.fillStyle = 'rgba(60,38,20,.4)'; g.beginPath(); g.ellipse(0.8, 1.2, s, s * 0.7, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(224,206,176,.8)'; g.beginPath(); g.ellipse(0, 0, s, s * 0.68, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(-s * 0.25, -s * 0.22, s * 0.4, s * 0.22, 0, 0, 7); g.fill(); }); } },
  gravel: (g, r) => { haze(g, r, 20, [30, 100], ['rgba(50,46,46,.2)', 'rgba(255,250,236,.18)']); for (let k = 0; k < 760; k++) { const s = r(2, 6), c = r(-0.3, 0.34), a = r(0, 3); wrap(g, r(0, T), r(0, T), 9, () => { g.rotate(a); g.fillStyle = 'rgba(40,34,34,.36)'; g.beginPath(); g.ellipse(0.8, 1.3, s, s * 0.7, 0, 0, 7); g.fill(); g.fillStyle = alpha(lit('#a89b8a', c), 0.8); g.beginPath(); g.ellipse(0, 0, s, s * 0.7, 0, 0, 7); g.fill(); }); } },
  drift: (g, r) => { GROUND.sand(g, r); },
  packed: (g, r) => { haze(g, r, 26, [26, 90], ['rgba(110,156,198,.22)', 'rgba(255,255,255,.5)']); for (let k = 0; k < 130; k++) { const a = r(-0.5, 0.5), l = k % 2; wrap(g, r(0, T), r(0, T), 9, () => { g.rotate(a); g.fillStyle = 'rgba(96,142,186,.34)'; g.beginPath(); g.ellipse(0, l ? 3 : -3, 5.4, 2.6, 0, 0, 7); g.fill(); }); } spots(g, r, 200, [0.7, 1.5], ['rgba(255,255,255,.95)']); },
  slab: (g, r) => { g.fillStyle = 'rgba(20,18,30,.2)'; g.fillRect(0, 0, T, T); stones(g, r, 11, [1, 2.1], 4, () => alpha(lit('#8a8296', r(-0.3, 0.3)), 0.5), 0.2); grit(g, r, 500); },
};
const ROAD_TILE: Record<TerrainId, string> = {
  asphalt: 'asphalt', cobble: 'setts', dirt: 'earth', grass: 'earth', forest: 'earth', dense: 'earth', sand: 'drift', rocky: 'gravel', swamp: 'earth', snow: 'packed', cave: 'slab', climb: 'gravel', river: 'drift', steps: 'gravel',
};
const WATER: Paint = (g, r) => {
  haze(g, r, 26, [40, 130], ['rgba(12,70,130,.17)', 'rgba(170,236,244,.15)']);
  // Wavelets: dark troughs under bright crests, longer in the calm parts.
  for (let k = 0; k < 330; k++) { const L = r(8, 34), a = r(0.05, 0.2), up = r(1.4, 4.4); wrap(g, r(0, T), r(0, T), 40, () => { for (const [o, c, w] of [[1.8, `rgba(8,58,104,${a * 0.9})`, 2], [0, `rgba(226,250,255,${a * 1.3})`, 1.5]] as [number, string, number][]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-L, o); g.quadraticCurveTo(-L * 0.5, o - up, 0, o); g.quadraticCurveTo(L * 0.5, o + up * 0.7, L, o - 0.6); g.stroke(); } }); }
  for (let k = 0; k < 60; k++) wrap(g, r(0, T), r(0, T), 6, () => { g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(0, 0, 2.6, 0.9, 0, 0, 7); g.fill(); });
};

const made = new Map<string, HTMLCanvasElement>();
function tile(key: string, seed: number, paint: Paint): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) { let g: G; [c, g] = canvas(T, T); g.lineCap = 'round'; g.lineJoin = 'round'; paint(g, stream(seed)); made.set(key, c); }
  return c;
}
const patterns = new WeakMap<G, Map<string, CanvasPattern>>();
/** Fill style that lays a tile over the island. The context must map metres to pixels. `px` is the tile's resolution per metre. */
function fill(g: G, key: string, c: () => HTMLCanvasElement, px: number): CanvasPattern {
  let m = patterns.get(g);
  if (!m) patterns.set(g, (m = new Map()));
  let p = m.get(key);
  if (!p) { p = g.createPattern(c(), 'repeat')!; p.setTransform(new DOMMatrix().scale(1 / px)); m.set(key, p); }
  return p;
}
export const groundTile = (r: RegionId): string => REGION_TILE[r];
export const groundFill = (g: G, name: string): CanvasPattern => fill(g, `g-${name}`, () => tile(`g-${name}`, 11, GROUND[name]), 20);
export const roadFill = (g: G, t: TerrainId): CanvasPattern => fill(g, `r-${ROAD_TILE[t]}`, () => tile(`r-${ROAD_TILE[t]}`, 23, ROADS[ROAD_TILE[t]]), 20);
export const waterFill = (g: G): CanvasPattern => fill(g, 'water', () => tile('water', 5, WATER), 14);
export const waterTile = (): HTMLCanvasElement => tile('water', 5, WATER);

import type { RegionId, TerrainId } from '../../shared/data/terrain';
import type { GameMap } from '../../shared/map/types';
import { hash2, valueNoise } from '../../shared/rng';
import { pixels } from '../art/baker';
import { lit, mix, type G } from '../art/paint';
import { coast } from './groundPaint';
import type { Terrain } from './terrain';

/** The island as a drawn map: paper, ink, shaded hills and small symbols for every kind of country. */
export const MAP_SCALE = 0.64;
const INKY = '#4a3626';

type Symbol = (g: G, x: number, y: number, s: number, h: number) => void;
const leafy = (c: string): Symbol => (g, x, y, s) => { g.fillStyle = INKY; g.fillRect(x - s * 0.1, y - s * 0.4, s * 0.2, s * 0.5); g.beginPath(); g.arc(x, y - s * 0.72, s * 0.5, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y - s * 0.72, s * 0.4, 0, 7); g.fill(); g.fillStyle = lit(c, 0.5); g.beginPath(); g.arc(x - s * 0.12, y - s * 0.84, s * 0.2, 0, 7); g.fill(); };
const firry = (c: string, snow = false): Symbol => (g, x, y, s) => { g.fillStyle = INKY; g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x + s * 0.55, y); g.lineTo(x - s * 0.55, y); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(x, y - s * 1.28); g.lineTo(x + s * 0.4, y - s * 0.1); g.lineTo(x - s * 0.4, y - s * 0.1); g.fill(); g.fillStyle = snow ? '#fff' : lit(c, 0.42); g.beginPath(); g.moveTo(x, y - s * 1.28); g.lineTo(x, y - s * (snow ? 0.7 : 0.1)); g.lineTo(x - s * (snow ? 0.2 : 0.4), y - s * (snow ? 0.7 : 0.1)); g.fill(); };
const peak = (c: string, cap: string): Symbol => (g, x, y, s, h) => { const w = s * (1.25 + h * 0.5), t = s * (1.7 + h * 0.8); g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w * 0.36, y - t * 0.66); g.lineTo(x, y - t); g.lineTo(x + w * 0.42, y - t * 0.52); g.lineTo(x + w, y); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = INKY; g.lineWidth = s * 0.16; g.stroke(); g.fillStyle = 'rgba(50,34,40,.4)'; g.beginPath(); g.moveTo(x, y - t); g.lineTo(x + w * 0.42, y - t * 0.52); g.lineTo(x + w, y); g.lineTo(x + w * 0.16, y); g.lineTo(x - w * 0.08, y - t * 0.46); g.fill(); g.fillStyle = cap; g.beginPath(); g.moveTo(x, y - t); g.lineTo(x - w * 0.22, y - t * 0.74); g.lineTo(x - w * 0.08, y - t * 0.66); g.lineTo(x + w * 0.04, y - t * 0.76); g.lineTo(x + w * 0.2, y - t * 0.74); g.fill(); };
const home = (roof: string): Symbol => (g, x, y, s) => { g.fillStyle = INKY; g.fillRect(x - s * 0.56, y - s * 0.7, s * 1.12, s * 0.76); g.fillStyle = '#f6e7c4'; g.fillRect(x - s * 0.44, y - s * 0.62, s * 0.88, s * 0.58); g.fillStyle = INKY; g.beginPath(); g.moveTo(x - s * 0.76, y - s * 0.56); g.lineTo(x, y - s * 1.3); g.lineTo(x + s * 0.76, y - s * 0.56); g.fill(); g.fillStyle = roof; g.beginPath(); g.moveTo(x - s * 0.52, y - s * 0.64); g.lineTo(x, y - s * 1.14); g.lineTo(x + s * 0.52, y - s * 0.64); g.fill(); };
const block: Symbol = (g, x, y, s, h) => { const t = s * (1.2 + h * 1.3); g.fillStyle = INKY; g.fillRect(x - s * 0.5, y - t, s, t); g.fillStyle = h > 0.5 ? '#c98a68' : '#b9b6b4'; g.fillRect(x - s * 0.39, y - t + s * 0.1, s * 0.78, t - s * 0.16); g.fillStyle = '#ffe9a8'; for (let k = 0; k < 3; k++) g.fillRect(x - s * 0.24, y - t + s * (0.26 + k * 0.4), s * 0.46, s * 0.14); };
const ticks = (c: string): Symbol => (g, x, y, s) => { g.strokeStyle = c; g.lineWidth = s * 0.14; g.lineCap = 'round'; g.beginPath(); for (let k = -1; k <= 1; k++) { g.moveTo(x + k * s * 0.3, y); g.lineTo(x + k * s * 0.46, y - s * (0.86 - Math.abs(k) * 0.24)); } g.stroke(); };
const palmy: Symbol = (g, x, y, s) => { g.strokeStyle = INKY; g.lineWidth = s * 0.15; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - s * 0.1, y - s * 0.6, x + s * 0.12, y - s); for (let k = 0; k < 5; k++) { const a = -2.9 + k * 0.68; g.moveTo(x + s * 0.12, y - s); g.quadraticCurveTo(x + s * 0.12 + Math.cos(a) * s * 0.4, y - s * 1.2 + Math.sin(a) * s * 0.3, x + s * 0.12 + Math.cos(a) * s * 0.62, y - s * 0.86 + Math.sin(a) * s * 0.2); } g.stroke(); g.strokeStyle = '#4f9a4e'; g.lineWidth = s * 0.08; g.stroke(); };
const cactus: Symbol = (g, x, y, s) => { for (const [w, c] of [[0.34, INKY], [0.18, '#5d9a58']] as [number, string][]) { g.strokeStyle = c; g.lineWidth = s * w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s); g.moveTo(x, y - s * 0.4); g.lineTo(x + s * 0.36, y - s * 0.44); g.lineTo(x + s * 0.36, y - s * 0.8); g.stroke(); } };
const dune: Symbol = (g, x, y, s) => { g.strokeStyle = 'rgba(140,92,36,.7)'; g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.1, y - s * 0.86, x + s, y); g.stroke(); };
const SYMBOLS: Record<RegionId, { gap: number; size: number; list: [Symbol, number][] }> = {
  start: { gap: 40, size: 13, list: [[palmy, 2], [home('#c65b3c'), 1]] }, forest: { gap: 23, size: 14, list: [[leafy('#5b9447'), 4], [firry('#3f7f4c'), 2]] }, highway: { gap: 40, size: 12, list: [[ticks('#8c7a38'), 3], [leafy('#a8a04a'), 1]] },
  village: { gap: 36, size: 14, list: [[home('#c65b3c'), 3], [home('#4f7fae'), 2], [leafy('#e79bb4'), 2]] }, canyon: { gap: 42, size: 15, list: [[peak('#cb7a48', '#f0bd84'), 3], [cactus, 1]] }, valley: { gap: 34, size: 13, list: [[leafy('#7ab558'), 2], [ticks('#4f8a44'), 3]] },
  mountain: { gap: 46, size: 19, list: [[peak('#a49c8c', '#f4f1e6'), 4], [firry('#4a7f54'), 2]] }, snow: { gap: 46, size: 20, list: [[peak('#b7c9d8', '#ffffff'), 3], [firry('#3f7a64', true), 2]] }, plains: { gap: 34, size: 12, list: [[ticks('#a5902c'), 4], [leafy('#c2a640'), 1]] },
  swamp: { gap: 28, size: 13, list: [[ticks('#4c6a34'), 3], [leafy('#6c7f46'), 2]] }, desert: { gap: 44, size: 16, list: [[dune, 4], [cactus, 2]] }, city: { gap: 25, size: 14, list: [[block, 5], [home('#8a5f9c'), 1]] }, coast: { gap: 38, size: 14, list: [[palmy, 4], [ticks('#7a9a48'), 1]] },
  farmland: { gap: 34, size: 13, list: [[leafy('#6aa845'), 2], [ticks('#b08e30'), 3], [home('#b4463a'), 1]] }, jungle: { gap: 21, size: 14, list: [[leafy('#2f9058'), 5], [palmy, 1]] },
};

/** Paints the map step by step into its canvas. A step that yields true was a large one and should have the frame to itself. In one go it would hold up the start of a race. */
export function* paintMap(T: Terrain, c: HTMLCanvasElement): Generator<boolean | void> {
  const M = T.map, k = MAP_SCALE, g = c.getContext('2d', { willReadFrequently: true })!; // painted by the processor: a picture this large would keep the graphics card busy on every step
  g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = 'round'; g.lineCap = 'round';
  const q0 = g.createLinearGradient(0, 0, 0, M.height); q0.addColorStop(0, '#2d7393'); q0.addColorStop(1, '#245f80'); g.fillStyle = q0; g.fillRect(0, 0, M.width, M.height);
  // Rings around the coast, the way engravers drew the sea
  for (const [i, w] of [150, 116, 86, 60, 38].entries()) { const f = i / 4, col = mix('#2d7393', '#86c4c6', f); coast(g, M.coast); g.strokeStyle = mix(col, '#d9f0e6', 0.28 + f * 0.3); g.lineWidth = w; g.stroke(); g.strokeStyle = col; g.lineWidth = w - 2.6; g.stroke(); yield true; }
  g.strokeStyle = 'rgba(226,244,238,.3)'; g.lineWidth = 1.8; for (let y = 24; y < M.height; y += 52) for (let x = 20; x < M.width; x += 76) { if (hash2(x, y, 3) > 0.42 || T.shore(x, y) < 1.12) continue; g.globalAlpha = Math.min(1, Math.max(0, Math.min(x, y, M.width - x, M.height - y) - 30) / 320); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 7, y - 7, x + 14, y); g.quadraticCurveTo(x + 21, y + 7, x + 28, y); g.stroke(); }
  g.globalAlpha = 1; yield true; g.save(); coast(g, M.coast); g.clip();
  g.fillStyle = '#ecdcb0'; g.fillRect(0, 0, M.width, M.height);
  g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.68; g.drawImage(T.low, 0, 0, M.width, M.height); g.globalAlpha = 1;
  // Hill shading and paper grain in one pass
  const img = new ImageData(T.cols, T.rows), S = M.width / T.cols;
  for (let j = 0; j < T.rows; j++) for (let i = 0; i < T.cols; i++) { const x = i * S, y = j * S, r = T.regionAt(x, y), v = (T.swell(x + 9, y + 10, r) - T.swell(x - 9, y - 10, r)) * 1.05 + (valueNoise(i / 2.2, j / 2.2, 8) - 0.5) * 0.12, p = (j * T.cols + i) * 4, up = v > 0; img.data[p] = up ? 255 : 58; img.data[p + 1] = up ? 248 : 38; img.data[p + 2] = up ? 214 : 52; img.data[p + 3] = Math.min(0.55, Math.abs(v)) * 255; }
  g.drawImage(pixels(img), 0, 0, M.width, M.height);
  yield true;
  for (const [w, a] of [[46, 0.5], [22, 0.6]]) { coast(g, M.coast); g.strokeStyle = `rgba(246,228,176,${a})`; g.lineWidth = w; g.stroke(); }
  for (const r of M.rivers) for (const [e, col] of [[7, INKY], [1, '#3f93b8'], [-r.width * 0.4, '#6cb9d2']] as [number, string][]) {
    const n = r.pts.length / 2, w = r.width; g.strokeStyle = g.fillStyle = col;
    for (let i = 1; i < n; i++) { g.lineWidth = Math.max(2, (w + e) * (0.22 + 0.78 * Math.min(1, i / (n * 0.16)))); g.beginPath(); g.moveTo(r.pts[i * 2 - 2], r.pts[i * 2 - 1]); g.lineTo(r.pts[i * 2], r.pts[i * 2 + 1]); g.stroke(); }
    if (T.shore(r.pts[n * 2 - 2], r.pts[n * 2 - 1]) < 0.9) { g.beginPath(); g.ellipse(r.pts[n * 2 - 2], r.pts[n * 2 - 1] - w * 0.2, w * 0.92 + e / 2, w * 0.62 + e / 2, 0.1, 0, 7); g.fill(); }
  }
  // The symbols keep away from the shore by themselves. Cutting thousands of strokes along the coastline would take seconds.
  g.restore(); yield true;
  const step = 21; let some = 0;
  for (let y = step; y < M.height; y += step * 0.8) for (let x = step; x < M.width; x += step) {
    const i = Math.round(x), j = Math.round(y), px = x + (hash2(i, j, 4) - 0.5) * step * 0.8, py = y + (hash2(i, j, 5) - 0.5) * step * 0.6;
    const d = SYMBOLS[T.regionAt(px, py)]; if (hash2(i, j, 6) > (step / d.gap) ** 2 * 1.3 || T.shore(px, py) > 0.95 || T.wet(px, py, 16)) continue;
    if (T.roadGap(px, py) < d.size * 0.55 || T.roadGap(px, py - d.size) < 3 || T.yard(px, py, 6)) continue;
    let total = 0; for (const q of d.list) total += q[1]; let r = hash2(i, j, 7) * total, pick = d.list[0][0]; for (const [f, w] of d.list) { r -= w; if (r <= 0) { pick = f; break; } }
    pick(g, px, py, d.size * (0.86 + hash2(i, j, 8) * 0.3), hash2(i, j, 9));
    if (++some % 40 === 0) yield;
  }
  coast(g, M.coast); g.strokeStyle = INKY; g.lineWidth = 3.4; g.stroke();
}
/** Coast and land colours only, for the first seconds. The context maps metres to pixels. */
export function sketchMap(g: G, T: Terrain): void {
  g.save(); coast(g, T.map.coast); g.strokeStyle = '#86c4c6'; g.lineWidth = 60; g.stroke(); g.clip(); g.fillStyle = '#ecdcb0'; g.fillRect(0, 0, T.map.width, T.map.height);
  g.globalAlpha = 0.68; g.drawImage(T.low, 0, 0, T.map.width, T.map.height); g.restore(); coast(g, T.map.coast); g.strokeStyle = INKY; g.lineWidth = 3.4; g.stroke();
}
export function mapCanvas(T: Terrain): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = Math.round(T.map.width * MAP_SCALE); c.height = Math.round(T.map.height * MAP_SCALE); return c; }

/** Roads stay vector shapes, so they are sharp at every zoom. Grouped by the way they are drawn. */
export interface MapRoads { paved: Path2D; track: Path2D; steep: Path2D; swim: Path2D; hidden: Path2D }
const STEEP = new Set<TerrainId>(['climb', 'steps', 'cave', 'swamp']);
export function mapRoads(map: GameMap): MapRoads {
  const r: MapRoads = { paved: new Path2D(), track: new Path2D(), steep: new Path2D(), swim: new Path2D(), hidden: new Path2D() };
  for (const e of map.edges) { const p = e.hidden ? r.hidden : e.terrain === 'river' ? r.swim : STEEP.has(e.terrain) ? r.steep : e.terrain === 'asphalt' || e.terrain === 'cobble' ? r.paved : r.track; for (let i = 0; i < e.pts.length; i += 2) if (i) p.lineTo(e.pts[i], e.pts[i + 1]); else p.moveTo(e.pts[i], e.pts[i + 1]); }
  return r;
}
/** Draw all roads with the context mapping metres to pixels. `k` is the zoom, so lines never get too thin to see. */
export function drawRoads(g: G, r: MapRoads, k: number, hidden: boolean): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const w = (m: number, least: number) => Math.max(m, least / k);
  if (hidden) { g.strokeStyle = 'rgba(92,58,22,.8)'; g.lineWidth = w(4, 1.4); g.setLineDash([9, 8]); g.stroke(r.hidden); g.setLineDash([]); }
  g.strokeStyle = INKY; g.lineWidth = w(20, 5); g.stroke(r.paved); g.lineWidth = w(17, 4.2); g.stroke(r.track); g.stroke(r.steep);
  g.strokeStyle = '#e8c88c'; g.lineWidth = w(12, 2.4); g.stroke(r.track);
  g.strokeStyle = '#b5a48c'; g.stroke(r.steep); g.strokeStyle = 'rgba(66,46,34,.75)'; g.lineWidth = w(12, 2.4); g.setLineDash([3.4, 6.4]); g.lineCap = 'butt'; g.stroke(r.steep); g.setLineDash([]); g.lineCap = 'round';
  g.strokeStyle = '#fff6de'; g.lineWidth = w(14, 3); g.stroke(r.paved);
  g.strokeStyle = '#ffffff'; g.lineWidth = w(3.4, 1.4); g.setLineDash([5, 9]); g.stroke(r.swim); g.setLineDash([]);
}

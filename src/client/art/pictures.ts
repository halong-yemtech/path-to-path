import { REGIONS, type RegionId, type TerrainId } from '../../shared/data/terrain';
import type { BuildingId } from '../../shared/data/buildings';
import { hash2 } from '../../shared/rng';
import { groundFill, groundTile, roadFill, waterFill } from '../game/materials';
import { FLORA, ROAD } from '../game/terrain';
import { canvas } from './baker';
import { alpha, cast, inkOf, lit, stream, type Prop } from './paint';
import { building, obstacleProp } from './props';
import { DECOR } from './scenery';

/** Pictures for the interface, painted with the same brushes and materials as the island itself. */
const made = new Map<string, string>();
const once = (key: string, paint: () => HTMLCanvasElement): string => { let u = made.get(key); if (!u) made.set(key, (u = paint().toDataURL('image/png'))); return u; };

/** A look down the road: what the ground, the surface and the plants are like over there. */
export function roadPicture(t: TerrainId, r: RegionId): string {
  return once(`road-${t}-${r}`, () => {
    const W = 340, H = 96, px = 11, [c, g] = canvas(W, H), w = W / px, h = H / px, [a, b] = REGIONS[r].ground, z = stream(t.length * 31 + r.length * 7 + r.charCodeAt(0));
    g.scale(px, px); g.lineCap = 'round'; g.lineJoin = 'round';
    const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, lit(a, 0.12)); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = groundFill(g, groundTile(r)); g.fillRect(0, 0, w, h);
    const bend = z(0, 6), path = (o = 0) => { g.beginPath(); for (let x = -2; x <= w + 2; x += 0.6) { const y = h * 0.62 + Math.sin(x * 0.17 + bend) * h * 0.13 + o; if (x < -1.9) g.moveTo(x, y); else g.lineTo(x, y); } };
    const st = ROAD[t];
    if (t === 'river') { for (const [k, col] of [[5.4, '#cdb786'], [4.6, '#93d3cc'], [3.9, '#4fa9cb'], [2.4, '#3a8dba']] as [number, string][]) { g.strokeStyle = col; g.lineWidth = k; path(); g.stroke(); } g.strokeStyle = waterFill(g); g.lineWidth = 4; path(); g.stroke(); }
    else {
      for (const [k, al] of [[4.8, 0.25], [4.2, 0.5], [3.7, 0.95]]) { g.strokeStyle = alpha(st.edge, al); g.lineWidth = k; path(); g.stroke(); }
      g.strokeStyle = st.fill; g.lineWidth = 3.2; path(); g.stroke(); g.strokeStyle = roadFill(g, t); path(); g.stroke();
      g.strokeStyle = 'rgba(255,248,220,.13)'; g.lineWidth = 1.7; path(); g.stroke();
      if (t === 'asphalt') { g.strokeStyle = 'rgba(250,240,208,.8)'; g.lineWidth = 0.18; g.setLineDash([1.2, 1.4]); path(); g.stroke(); g.setLineDash([]); }
      if (t === 'climb' || t === 'steps' || t === 'swamp') { g.strokeStyle = alpha(inkOf(st.fill), 0.5); g.lineWidth = 3; g.lineCap = 'butt'; g.setLineDash([0.14, 0.9]); path(); g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
      if (t === 'dirt' || t === 'grass' || t === 'forest') for (const o of [-0.7, 0.7]) { g.strokeStyle = 'rgba(92,60,28,.2)'; g.lineWidth = 0.5; path(o); g.stroke(); }
    }
    // Plants of the region behind and in front of the road
    const list = [...(FLORA[r].blocks?.list ?? []).slice(0, 2), ...FLORA[r].list], spots: { p: Prop; x: number; y: number; s: number }[] = [];
    let x = -0.6; for (let k = 0; x < w + 1; k++) { const p = DECOR[list[Math.floor(z(0, Math.min(list.length, 9)))][0]](), s = z(0.4, 0.52), wide = (p.c.width * p.scale * s) / 20; spots.push({ p, x: x + wide * 0.3, y: h * z(0.2, 0.38), s }); x += wide * z(0.36, 0.7); }
    for (let k = 0; k < 4; k++) { const p = DECOR[FLORA[r].list[Math.floor(z(0, FLORA[r].list.length))][0]](); spots.push({ p, x: z(0, w), y: h * z(1.02, 1.2), s: 0.4 }); }
    g.save(); g.globalAlpha = 0.3; for (const o of spots) cast(g, o.p, o.x, o.y, (o.p.scale * o.s) / px / 1.8); g.restore();
    for (const o of spots.sort((m, n) => m.y - n.y)) { const k = (o.p.scale * o.s) / px * 0.55 * 1.0, W2 = o.p.c.width * k, H2 = o.p.c.height * k; g.drawImage(o.p.c, o.x - W2 * o.p.ax, o.y - H2 * o.p.ay, W2, H2); }
    // Morning light from the upper left, depth towards the lower edge, where the name is written
    g.setTransform(1, 0, 0, 1, 0, 0);
    const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, 'rgba(255,240,176,.34)'); s.addColorStop(0.5, 'rgba(255,240,180,.04)'); s.addColorStop(1, 'rgba(24,36,86,.2)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    return c;
  });
}
const trimmed = (key: string, p: () => Prop, w: number, h: number): string => once(key, () => {
  const q = p(), [c, g] = canvas(w, h), k = Math.min(w / q.c.width, h / q.c.height); g.imageSmoothingQuality = 'high'; g.drawImage(q.c, (w - q.c.width * k) / 2, (h - q.c.height * k) / 2, q.c.width * k, q.c.height * k); return c;
});
export const obstaclePicture = (type: string): string => trimmed(`ob-${type}`, () => obstacleProp(type), 220, 150);
export const buildingPicture = (type: string): string => trimmed(`b-${type}`, () => building(type as BuildingId), 220, 170);

/** Contour lines of an island that never existed, the quiet pattern on every panel. It repeats without a seam. */
export function contours(): string {
  return once('contours', () => {
    const S = 420, P = 6, [c, g] = canvas(S, S), img = g.createImageData(S, S), v = (x: number, y: number, n: number, s: number) => { // noise on a ring of cells, so that it closes
      const u = (x / S) * n, w = (y / S) * n, i = Math.floor(u), j = Math.floor(w), f = u - i, q = w - j, e = (t: number) => t * t * (3 - 2 * t), at = (a: number, b: number) => hash2(((a % n) + n) % n, ((b % n) + n) % n, s);
      const m = (a: number, b: number, t: number) => a + (b - a) * t; return m(m(at(i, j), at(i + 1, j), e(f)), m(at(i, j + 1), at(i + 1, j + 1), e(f)), e(q)); };
    const h = (x: number, y: number) => (v(x, y, 4, 3) * 0.72 + v(x, y, 9, 8) * 0.28) * P * 1.7;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = h(x, y), gx = h(x + 1, y) - a, gy = h(x, y + 1) - a, d = Math.abs(a - Math.round(a)) / (Math.hypot(gx, gy) + 0.004), k = Math.max(0, 1.25 - d), major = Math.round(a) % 4 === 0; const p = (y * S + x) * 4; img.data[p] = 255; img.data[p + 1] = 244; img.data[p + 2] = 214; img.data[p + 3] = Math.min(1, k) * (major ? 26 : 13); }
    g.putImageData(img, 0, 0);
    return c;
  });
}

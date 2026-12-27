import type { VehicleId } from '../../shared/data/vehicles';
import { Baker, canvas, type V3 } from './baker';

export const V_DIRS = 24;
export const V_CELL = 236;
/** Baked larger than shown, so that vehicles stay sharp when the camera moves in. */
const RES = 1.36;
export const V_SPRITE = 1 / RES;
export const V_FOOT = 0.62;
/** Bikes are drawn at rider scale, cabins a little larger so they read well from above. */
export const vehicleScale = (t: VehicleId): number => (SEAT[t] ? 2.05 : t === 'truck' ? 2.5 : 2.7);
export const VEHICLE_COLOR: Record<VehicleId, string> = {
  bicycle: '#3aa6a0', racingbike: '#e6394a', mountainbike: '#6a9a3a', ebike: '#3c7be0', scooter: '#f2a03d', motorcycle: '#d1343f', sportscar: '#f0402f', car: '#4a8ad4', offroad: '#7d8c3c', truck: '#e0a63a', skateboard: '#c56ad1', quad: '#3f9e5b',
};
/** Where the driver sits (forward, up) in object units; null when hidden inside a cabin. */
export const SEAT: Record<VehicleId, [number, number] | null> = {
  bicycle: [0, 8], racingbike: [0, 8], mountainbike: [0, 8], ebike: [0, 8], scooter: [0, 5], motorcycle: [0, 8], sportscar: null, car: null, offroad: null, truck: null, skateboard: [0, 3], quad: [0, 8],
};
/** How somebody sits on it. */
export const RIDE: Partial<Record<VehicleId, 'ride' | 'sit' | 'skate'>> = { bicycle: 'ride', racingbike: 'ride', mountainbike: 'ride', ebike: 'ride', scooter: 'sit', motorcycle: 'sit', quad: 'sit', skateboard: 'skate' };

const TYRE = '#26272f', GLASS = '#5b98b8', CHROME = '#cfd6de';

function bike(b: Baker, c: string, kind: 'town' | 'race' | 'fat' | 'power'): void {
  const r = 6.4, w = kind === 'fat' ? 1.05 : kind === 'race' ? 0.5 : 0.68, seat = kind === 'race' ? 17 : 16;
  for (const x of [-9.4, 9.4]) { b.ring([x, 0, r], r, TYRE, w); b.ring([x, 0, r], r - 0.9, kind === 'race' ? c : CHROME, 0.22); b.ball([x, 0, r], 0.9, CHROME, 0.2); }
  const T = (p: V3, q: V3, k = 0.72, col = c) => b.limb(p, q, k, k, col);
  T([-9.4, 0, r], [-0.8, 0, 6.2], 0.5); T([-9.4, 0, r], [-4, 0, 14.6], 0.45); T([-0.8, 0, 6.2], [6.2, 0, 13.6], kind === 'power' ? 1.25 : 0.95); T([-4, 0, 14.4], [6.4, 0, 15], 0.8); T([-0.8, 0, 6.2], [-4.4, 0, seat - 1], 0.75);
  T([9.4, 0, r], [6.3, 0, 16.6], 0.7, kind === 'fat' ? '#2c2f3a' : CHROME); b.ball([-0.8, 0, 6.2], 1.7, '#3a3e4a', 0.3);
  if (kind === 'race') { b.limb([6.6, -3.4, 17], [6.6, 3.4, 17], 0.6, 0.6, '#30333d').limb([6.6, -3.4, 17], [8.8, -3.4, 14.8], 0.6, 0.5, '#f4f4f4').limb([6.6, 3.4, 17], [8.8, 3.4, 14.8], 0.6, 0.5, '#f4f4f4'); } else { b.limb([6.2, 0, 17.2], [5.4, -4.6, 17.8], 0.6, 0.55, '#30333d').limb([6.2, 0, 17.2], [5.4, 4.6, 17.8], 0.6, 0.55, '#30333d').ball([5, -4.9, 17.8], 0.8, '#7a4b2a').ball([5, 4.9, 17.8], 0.8, '#7a4b2a'); }
  b.limb([-6.8, 0, seat], [-2.6, 0, seat + 0.1], 1.5, 0.7, '#2c2a33'); b.limb([-0.8, 1.4, 6.2], [1.6, 2.2, 3.8], 0.4, 0.5, '#3a3e4a').limb([-0.8, -1.4, 6.2], [-3.2, -2.2, 8.6], 0.4, 0.5, '#3a3e4a');
  if (kind === 'power') { b.loft([{ at: [2.6, 0, 7.4], rx: 2.2, ry: 1.3 }, { at: [4.6, 0, 11.6], rx: 1.6, ry: 1.1 }], '#e8f0ff', 0.6); b.ball([8.2, 0, 14.6], 1.1, '#fff3b8', 0.8); }
  if (kind === 'town') { b.loft([{ at: [10.4, 0, 12.4], rx: 2.2, ry: 2.6 }, { at: [10.6, 0, 16.2], rx: 2.9, ry: 3.3 }], '#b98a4d', 0.6); b.disc([10.6, 0, 16.2], 2.4, '#6d4a28', 1.4); b.limb([-13, 0, 10.8], [-8, 0, 13.6], 0.7, 0.7, c); }
  if (kind === 'fat') b.limb([-14.6, 0, 11.6], [-6, 0, 12.6], 0.8, 0.6, '#2c2f3a').limb([9, 0, 13.4], [14, 0, 11.6], 0.7, 0.5, '#2c2f3a');
}

/** Tyre with a rim: a short barrel seen from any side. */
function wheel(b: Baker, x: number, y: number, r: number, w: number, hub: string, spokes = 5): void {
  const s = Math.sign(y) || 1, ring = (R: number, yy: number): V3[] => Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * 6.28319; return [x + Math.cos(a) * R, yy, r + Math.sin(a) * R]; });
  const inner = y - (s * w) / 2, outer = y + (s * w) / 2, rows = [ring(r * 0.6, inner), ring(r * 0.95, inner), ring(r, y - s * w * 0.3), ring(r, y + s * w * 0.3), ring(r * 0.94, outer), ring(r * 0.66, outer), ring(r * 0.6, outer - s * 0.5)];
  b.mesh(s < 0 ? rows : rows.reverse(), () => TYRE, { gloss: 0.25 });
  b.decal([x, outer - s * 0.4, r], [s, 0, 0], [0, 0, -1], (g) => {
    g.fillStyle = '#1a1b22'; g.beginPath(); g.arc(0, 0, r * 0.66, 0, 7); g.fill(); g.strokeStyle = hub; g.lineWidth = r * 0.17; g.beginPath(); g.arc(0, 0, r * 0.55, 0, 7); g.stroke();
    for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.283; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54); g.stroke(); } g.fillStyle = hub; g.beginPath(); g.arc(0, 0, r * 0.17, 0, 7); g.fill();
  }, 1.4);
}

/** Cross-section of a car: x station, half width at the sill, waist and roof, and three heights. */
type Rib = [x: number, sill: number, waist: number, low: number, mid: number, high: number, crown: number];
/** Closed ring of points, starting under the car and running over the right side to the left. */
function rib([x, sill, waist, low, mid, high, crown]: Rib): V3[] {
  const half: V3[] = [[x, sill * 0.7, low], [x, sill, low + 0.5], [x, waist, low + (mid - low) * 0.55], [x, waist * 0.985, mid], [x, crown + (waist - crown) * 0.42, mid + (high - mid) * 0.5], [x, crown, high - (high - mid) * 0.06], [x, crown * 0.3, high + 0.12]];
  return [...half, ...half.map((p): V3 => [p[0], -p[1], p[2]]).reverse()];
}
interface Body { ribs: Rib[]; color: string; cabin: [number, number]; pillars: number[]; stripe?: string; roof?: string; wheels: [number, number, number, number]; hub: string; grille: [number, number, number]; number?: string; dark?: boolean }
/** Points on the ring: 3-4 side window, 4-5 upper window, 5.. roof. */
function car(b: Baker, o: Body): void {
  const [wx, wy, wr, ww] = o.wheels, X = o.ribs.map((r) => r[0]);
  for (const x of [-wx, wx]) for (const s of [-1, 1]) wheel(b, x, wy * s, wr, ww, o.hub);
  b.mesh(o.ribs.map(rib), (ring, k, n) => {
    const m = k > 6 ? 12 - k : k, x = (X[ring] + X[ring + 1]) / 2, tall = o.ribs[ring][5] - o.ribs[ring][4] > 1.2 || o.ribs[ring + 1][5] - o.ribs[ring + 1][4] > 1.2;
    if (m <= 0) return '#2a2c36';
    if (m === 1 && [-wx, wx].some((q) => Math.abs(x - q) < wr * 1.05)) return '#1d1e26';
    const inCabin = x > o.cabin[0] && x < o.cabin[1];
    if (tall && (m === 3 || m === 4) && inCabin) return o.pillars.some((q) => Math.abs(x - q) < 0.75) ? o.color : GLASS;
    if (tall && m >= 5 && Math.abs(n[0]) > 0.34) return '#7fbcd8';
    if (m >= 5 && inCabin && o.roof) return o.roof;
    if (o.stripe && m === 6) return o.stripe;
    return o.color;
  }, { gloss: 0.7 });
  const [front, back, z] = o.grille, fw = o.ribs[o.ribs.length - 1][2], bw = o.ribs[0][2];
  b.decal([front, 0, z], [0, -1, 0], [0, 0, -1], (g) => { g.fillStyle = '#20222b'; g.beginPath(); g.roundRect(-fw * 0.46, -0.4, fw * 0.92, 2.5, 0.8); g.fill(); g.strokeStyle = 'rgba(210,218,226,.7)'; g.lineWidth = 0.22; for (const y of [0.4, 1.2]) { g.beginPath(); g.moveTo(-fw * 0.4, y); g.lineTo(fw * 0.4, y); g.stroke(); } for (const s of [-1, 1]) { g.fillStyle = '#5b4a1e'; g.beginPath(); g.ellipse(s * fw * 0.72, -0.5, 1.85, 1.35, 0, 0, 7); g.fill(); g.fillStyle = '#fff6cc'; g.beginPath(); g.ellipse(s * fw * 0.72, -0.5, 1.5, 1.05, 0, 0, 7); g.fill(); } g.fillStyle = '#f5f2e4'; g.fillRect(-1.9, 1.5, 3.8, 1.2); }, 9);
  b.decal([back, 0, z], [0, 1, 0], [0, 0, -1], (g) => { for (const s of [-1, 1]) { g.fillStyle = '#7a1420'; g.beginPath(); g.roundRect(s * bw * 0.72 - 1.9, -1.1, 3.8, 1.9, 0.6); g.fill(); g.fillStyle = '#ff5a4a'; g.beginPath(); g.roundRect(s * bw * 0.72 - 1.5, -0.8, 3, 1.3, 0.5); g.fill(); } g.fillStyle = '#f5f2e4'; g.fillRect(-2, 0.4, 4, 1.4); g.fillStyle = '#20222b'; g.fillRect(-bw * 0.7, 2.4, bw * 1.4, 0.8); }, 9);
  // Door gaps, handles and mirrors
  const mid = o.ribs[Math.floor(o.ribs.length / 2)], w = mid[2], [z0, z1] = [mid[3] + 1, mid[4]];
  for (const s of [-1, 1]) { b.decal([0, w * s * 1.005, z1], [s, 0, 0], [0, 0, -1], (g) => { g.strokeStyle = 'rgba(18,16,30,.5)'; g.lineWidth = 0.28; for (const q of o.pillars) { g.beginPath(); g.moveTo(s * q, 0); g.lineTo(s * q, z1 - z0); g.stroke(); } g.lineWidth = 0.45; for (const q of o.pillars.slice(1)) { g.beginPath(); g.moveTo(s * (q - 1), 1.3); g.lineTo(s * (q - 2.6), 1.3); g.stroke(); } if (o.number) { g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(s * (o.pillars[0] + o.pillars[o.pillars.length - 1]) / 2, (z1 - z0) * 0.55, 2.5, 0, 7); g.fill(); g.fillStyle = '#1b1a26'; g.font = '700 3.9px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.number, s * (o.pillars[0] + o.pillars[o.pillars.length - 1]) / 2, (z1 - z0) * 0.6); } }, 9); b.limb([o.cabin[1] - 2.4, w * s, z1 + 0.6], [o.cabin[1] - 2.2, (w + 1.3) * s, z1 + 1], 0.55, 0.85, o.color, 3); }
}

export function drawVehicle(g: CanvasRenderingContext2D, type: VehicleId, cx: number, cy: number, scale: number, yaw: number, color = VEHICLE_COLOR[type]): void {
  const b = new Baker(g, cx, cy, scale, yaw);
  switch (type) {
    case 'bicycle': bike(b, color, 'town'); break;
    case 'racingbike': bike(b, color, 'race'); break;
    case 'mountainbike': bike(b, color, 'fat'); break;
    case 'ebike': bike(b, color, 'power'); break;
    case 'skateboard': {
      for (const x of [-7, 7]) { b.limb([x, -2.4, 1.6], [x, 2.4, 1.6], 0.5, 0.5, CHROME); for (const y of [-2.8, 2.8]) b.ball([x, y, 1.4], 1.4, '#fff3d6'); }
      const deck = (z: number): V3[] => Array.from({ length: 24 }, (_, i): V3 => { const a = (i / 24) * 6.28319, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** 0.7 * 11.5; return [x, Math.sign(s) * Math.abs(s) ** 0.6 * 3.3, z + Math.max(0, Math.abs(x) - 8) * 0.45]; });
      b.mesh([deck(2.4), deck(3.4)], () => color, { gloss: 0.3 }).poly(deck(3.4), '#38343f', 0.6); b.decal([0, 0, 3.6], [1, 0, 0], [0, 1, 0], (q) => { q.strokeStyle = '#ffd25a'; q.lineWidth = 0.7; q.beginPath(); q.moveTo(-5, 1.4); q.lineTo(-1, -1.4); q.lineTo(1, 1.4); q.lineTo(5, -1.4); q.stroke(); }, 1); break;
    }
    case 'scooter':
      wheel(b, -9.4, 0.01, 4.2, 2.6, CHROME); wheel(b, 9.6, 0.01, 4.2, 2.4, CHROME);
      b.loft([{ at: [-7.4, 0, 5.4], rx: 5.6, ry: 3.4 }, { at: [-7, 0, 9.6], rx: 5.8, ry: 3.5 }, { at: [-6, 0, 12.4], rx: 4.6, ry: 2.8 }], color).loft([{ at: [1.4, 0, 3.2], rx: 5.4, ry: 3.1 }, { at: [1.4, 0, 4.6], rx: 5.2, ry: 3 }], '#4a4d57').limb([-9.4, 0, 13.4], [-2.8, 0, 13], 2.2, 1.7, '#5a3f30', 0.6);
      b.loft([{ at: [6.2, 0, 4], rx: 1.2, ry: 3 }, { at: [7.2, 0, 10], rx: 1.5, ry: 3.9 }, { at: [6.6, 0, 15], rx: 1.1, ry: 2.4 }], color, 0.4).limb([9.6, 0, 4.2], [7, 0, 9], 0.9, 1.1, color).limb([9.8, 0, 8.2], [7.6, 0, 8.6], 2, 1.6, color, 0.3); b.limb([6.4, 0, 16.6], [5.4, -4.8, 18], 0.65, 0.6, '#30333d').limb([6.4, 0, 16.6], [5.4, 4.8, 18], 0.65, 0.6, '#30333d').ball([8, 0, 16.2], 1.7, '#fff3b8', 1); for (const s of [-1, 1]) b.limb([5.6, s * 4.4, 18], [4.6, s * 5.4, 20.6], 0.3, 0.9, '#aab6c2', 0.4); break;
    case 'motorcycle':
      wheel(b, -10.6, 0.01, 5.8, 3, '#b5bcc6'); wheel(b, 11, 0.01, 5.8, 2.6, '#b5bcc6');
      b.loft([{ at: [0, 0, 4], rx: 4.6, ry: 2.6 }, { at: [0, 0, 9], rx: 5, ry: 2.8 }], '#666c78').limb([-2, 0, 10], [6, 0, 12.2], 2.6, 2.4, '#3a3d48'); for (const x of [-2, 0, 2]) b.limb([x, -3, 7], [x, 3, 7], 0.5, 0.5, '#9aa1ac', 1.5);
      b.loft([{ at: [2.6, 0, 11], rx: 4.6, ry: 2.6 }, { at: [2.8, 0, 13.6], rx: 4.8, ry: 3 }, { at: [2.4, 0, 15.6], rx: 3, ry: 1.9 }], color, 0.8).limb([-9.8, 0, 14], [-3.2, 0, 13.2], 1.7, 2.1, '#2b2730', 0.6).limb([-13, 0, 14.4], [-9.6, 0, 13.8], 0.9, 1.7, color, 0.3).limb([12.6, 0, 11.6], [8.6, 0, 11.8], 1.3, 1.6, color);
      for (const s of [-1, 1]) { b.limb([11, s * 1.7, 5.8], [7, s * 1.7, 16.4], 0.7, 0.7, CHROME).limb([-1, s * 3.2, 4.4], [-13.6, s * 3.6, 6.6], 0.95, 1.2, CHROME, 0.4).limb([6.6, 0, 17], [5, s * 5, 18], 0.65, 0.65, '#30333d'); } b.ball([10, 0, 15.2], 2.1, '#fff3b8', 1).ball([9.4, 0, 15.2], 2.3, '#30333d', 0.5); break;
    case 'quad':
      for (const x of [-9, 9]) for (const s of [-1, 1]) wheel(b, x, 7.4 * s, 5.2, 4.6, '#aab1bb', 4);
      b.loft([{ at: [0, 0, 5], rx: 9.4, ry: 3 }, { at: [0, 0, 9.6], rx: 9, ry: 3.2 }], '#3b3f48'); for (const x of [-8.6, 8.6]) b.loft([{ at: [x, 0, 10], rx: 5.6, ry: 8.2 }, { at: [x, 0, 11.6], rx: 5, ry: 7.2 }], color, 0.8);
      b.limb([-7, 0, 13], [0, 0, 13], 2.4, 2, '#2b2730', 1.4).loft([{ at: [4, 0, 11.4], rx: 3, ry: 2.2 }, { at: [5, 0, 15.4], rx: 2, ry: 1.6 }], color, 1.2).limb([5.2, 0, 17], [4.6, -5.2, 18], 0.65, 0.65, '#30333d').limb([5.2, 0, 17], [4.6, 5.2, 18], 0.65, 0.65, '#30333d'); for (const s of [-1, 1]) b.ball([13.4, s * 3.4, 11], 1.3, '#fff3b8', 1.2); b.limb([-14, -4, 13.4], [-14, 4, 13.4], 0.5, 0.5, '#30333d', 1).limb([-14, 0, 13.4], [-9, 0, 12.4], 0.5, 0.5, '#30333d', 1); break;
    case 'sportscar':
      car(b, { color, stripe: '#fff6e6', hub: '#e4e7ec', cabin: [-11, 5.4], pillars: [-3.2], wheels: [13.4, 8.8, 4.6, 3.6], grille: [22.6, -21.9, 6], number: '7', ribs: [[-21.8, 7, 7.6, 3, 6.6, 7.4, 6.4], [-20, 8.6, 9.6, 2.6, 8.4, 9.4, 7.6], [-14, 9, 10.2, 2.4, 9, 10, 7.4], [-10.4, 9, 10, 2.4, 8.8, 11.6, 6.6], [-6, 9, 9.8, 2.4, 8.4, 13.2, 6.6], [-3.2, 9, 9.7, 2.4, 8.3, 13.6, 6.6], [-0.6, 9, 9.7, 2.4, 8.2, 13.4, 6.6], [5.6, 9, 9.8, 2.4, 8, 9, 7.4], [13.4, 9, 10, 2.4, 7.6, 8.3, 7.6], [19.6, 8.2, 9, 2.4, 6.4, 7, 7], [22.6, 6, 6.8, 2.8, 4.8, 5.6, 5.4]] });
      b.limb([-20.4, -8.4, 12], [-20.4, 8.4, 12], 0.75, 0.75, '#262833', 4); for (const s of [-1, 1]) b.limb([-19.4, s * 5.4, 9], [-20.2, s * 5.4, 11.6], 0.5, 0.5, '#262833', 3.6); break;
    case 'car':
      car(b, { color, roof: '#f3ead6', hub: '#d6dbe2', cabin: [-14.6, 6.8], pillars: [-10.6, -3.6, 4], wheels: [12, 8.4, 4.8, 3.6], grille: [20.4, -19.7, 7.4], ribs: [[-19.6, 6.8, 7.6, 3.2, 8, 8.8, 6.6], [-17.8, 8, 9.2, 2.8, 9.6, 10.6, 7], [-14.6, 8.6, 9.5, 2.8, 9.8, 13.4, 6.8], [-10.6, 8.6, 9.5, 2.8, 9.8, 16.4, 6.8], [-3.6, 8.6, 9.5, 2.8, 9.7, 17, 6.9], [1.6, 8.6, 9.5, 2.8, 9.6, 16.4, 6.8], [7.4, 8.6, 9.5, 2.8, 9.4, 10.4, 7], [13, 8.6, 9.5, 2.8, 8.8, 9.7, 7.2], [18, 8, 8.8, 2.8, 7.8, 8.6, 6.6], [20.4, 6.4, 7.2, 3.2, 6.4, 7.2, 5.6]] }); break;
    case 'offroad':
      car(b, { color, roof: '#4b4f38', hub: '#a1a7b0', cabin: [-17.6, 5.8], pillars: [-11, -4, 3.4], wheels: [12.6, 9.2, 6, 4.6], grille: [19.8, -19.3, 11], ribs: [[-19.2, 8, 8.8, 5.2, 12.4, 19.4, 7.8], [-17.8, 8.6, 9.6, 5, 12.6, 20.6, 8.2], [-11, 8.8, 9.8, 5, 12.6, 21, 8.3], [-4, 8.8, 9.8, 5, 12.6, 21, 8.3], [2.6, 8.8, 9.8, 5, 12.6, 20.4, 8.1], [6.2, 8.8, 9.8, 5, 12.4, 13.4, 8.2], [13, 8.8, 9.7, 5, 12.2, 13, 8.2], [18.4, 8.4, 9.4, 5, 11.8, 12.6, 8], [19.8, 7.6, 8.6, 5.4, 10.6, 11.6, 7]] });
      b.limb([-14, -6.4, 22.4], [2, -6.4, 22.4], 0.55, 0.55, '#2c2f28', 6).limb([-14, 6.4, 22.4], [2, 6.4, 22.4], 0.55, 0.55, '#2c2f28', 6).loft([{ at: [-7, 0, 22], rx: 5, ry: 4.6 }, { at: [-7, 0, 25], rx: 4.6, ry: 4.2 }], '#a9793f', 7); wheelBack(b, -20.4, 13, 4.6); b.limb([20.8, -8, 6.6], [20.8, 8, 6.6], 0.9, 0.9, '#2c2f38', 2); for (const y of [-4.4, -1.5, 1.5, 4.4]) b.ball([3.4, y, 21.6], 1.15, '#fff3b8', 6.6); break;
    case 'truck': {
      for (const x of [-15.6, -7.6]) for (const s of [-1, 1]) wheel(b, x, 9.6 * s, 5.6, 4.6, '#b7bcc4', 6);
      const box = (x: number, k: number): V3[] => ([[10 * k, 8], [10.4 * k, 9], [10.4 * k, 24], [9.6 * k, 25.4], [5, 25.9]] as [number, number][]).flatMap(([y, z]): V3[] => [[x, y, z]]).concat(([[5, 25.9], [9.6 * k, 25.4], [10.4 * k, 24], [10.4 * k, 9], [10 * k, 8]] as [number, number][]).map(([y, z]): V3 => [x, -y, z]));
      b.loft([{ at: [-3, 0, 5.4], rx: 20, ry: 5 }, { at: [-3, 0, 8], rx: 20, ry: 5 }], '#3c404b', -3);
      b.mesh([[...box(-25, 0.9)], [...box(-24.4, 1)], ...[-18, -11, -4, 3, 5.6].map((x) => box(x, 1)), [...box(6.2, 0.9)]], (ring, k) => (ring === 0 || ring === 6 ? '#e2d8bf' : k === 1 || k === 7 ? '#efe7d3' : '#f6efdd'), { gloss: 0.3, bias: 1 });
      for (const s of [-1, 1]) b.decal([-9.4, 10.5 * s, 17], [s, 0, 0], [0, 0, -1], (q) => { q.fillStyle = color; q.beginPath(); q.moveTo(-15, 1); q.quadraticCurveTo(-2, 5, 15, 0); q.lineTo(15, 3.4); q.quadraticCurveTo(-2, 8.6, -15, 5); q.fill(); q.strokeStyle = 'rgba(60,50,40,.25)'; q.lineWidth = 0.25; for (let i = -14; i < 15; i += 3) { q.beginPath(); q.moveTo(i, -7); q.lineTo(i, 7.6); q.stroke(); } q.fillStyle = '#1b1a26'; q.font = '700 5px "Barlow Condensed", sans-serif'; q.textAlign = 'center'; q.fillText('WILD RACE', 0, -1.4); }, 12);
      b.decal([-25, 0, 17], [0, 1, 0], [0, 0, -1], (q) => { q.strokeStyle = 'rgba(40,34,40,.6)'; q.lineWidth = 0.35; q.strokeRect(-8, -7, 8, 14.5); q.strokeRect(0, -7, 8, 14.5); q.fillStyle = '#ff5a4a'; q.fillRect(-9, 7.6, 2.4, 1.2); q.fillRect(6.6, 7.6, 2.4, 1.2); }, 12);
      car(b, { color, hub: '#b7bcc4', cabin: [8, 20.4], pillars: [9.6], wheels: [16.4, 9.4, 5.6, 4.4], grille: [24.4, -999, 9.6], ribs: [[7.6, 9, 9.8, 5, 12.6, 21.4, 8.6], [9.4, 9.2, 10, 4.6, 12.8, 22.4, 8.8], [16, 9.2, 10, 4.6, 12.8, 22, 8.7], [20.6, 9.2, 10, 4.6, 12.6, 14, 8.6], [23.4, 9, 9.8, 4.6, 11.6, 12.4, 8.2], [24.4, 8, 8.8, 5.2, 9.8, 10.8, 7.2]] }); break;
    }
  }
  b.render(1.9);
}
/** Spare wheel on a tailgate. */
function wheelBack(b: Baker, x: number, z: number, r: number): void {
  b.decal([x, 0, z], [0, 1, 0], [0, 0, -1], (g) => { g.fillStyle = '#1b1a26'; g.beginPath(); g.arc(0, 0, r + 0.5, 0, 7); g.fill(); g.fillStyle = TYRE; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#a1a7b0'; g.beginPath(); g.arc(0, 0, r * 0.5, 0, 7); g.fill(); g.fillStyle = '#4b4f58'; g.beginPath(); g.arc(0, 0, r * 0.18, 0, 7); g.fill(); }, 10);
}

/** One vehicle from one side; sides are drawn the first time they are seen. */
export function bakeVehicle(type: VehicleId, dir: number): HTMLCanvasElement {
  const [c, g] = canvas(V_CELL, V_CELL);
  drawVehicle(g, type, V_CELL / 2, V_CELL * V_FOOT, vehicleScale(type) * RES, (dir / V_DIRS) * Math.PI * 2);
  return c;
}
const thumbs = new Map<VehicleId, string>();
export function vehicleUrl(type: VehicleId): string {
  let u = thumbs.get(type);
  if (!u) {
    const small = SEAT[type] !== null, big = type === 'truck', [c, g] = canvas(200, 124);
    drawVehicle(g, type, big ? 104 : 100, small ? 98 : big ? 90 : 84, small ? (type === 'quad' ? 3.7 : type === 'skateboard' ? 5 : 4.1) : big ? 2.5 : 3.2, 0.42);
    u = c.toDataURL('image/png');
    thumbs.set(type, u);
  }
  return u;
}

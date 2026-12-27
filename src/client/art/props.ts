import type { BuildingId } from '../../shared/data/buildings';
import { hash2 } from '../../shared/rng';
import { Baker, shade, type Texture, type V3 } from './baker';

import { blob, foliage, INK, lit, prop, rock, shadow, stream, tuft, type G, type Prop } from './paint';
export type { Prop };

const lazy = <T,>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };
// --- Interactive buildings --------------------------------------------------------
const glass = '#8ec5dc';
type Spec = { wall: string; roof: string; size: V3; flat?: boolean; tex: Texture; front: 'shop' | 'homely' | 'bay'; wide?: boolean; sign: string; mark: (g: G, x: number, y: number) => void; extra?: (b: Baker) => void; yaw?: number };
const text = (t: string, c = '#fff') => (g: G, x: number, y: number) => { g.font = 'bold 21px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y + 1); };
const cross = (g: G, x: number, y: number) => { g.fillStyle = '#fff'; g.fillRect(x - 4, y - 11, 8, 22); g.fillRect(x - 11, y - 4, 22, 8); };
/** Every building that is a house with a sign. The compiler insists that a new building type gets its own look. */
const SPEC: Record<Exclude<BuildingId, 'campsite' | 'market' | 'cave' | 'jetty'>, Spec> = {
  diner: { tex: 'panel', front: 'shop', wide: true, wall: '#f6f1e6', roof: '#e5484d', size: [50, 28, 18], flat: true, sign: '#e5484d', mark: text('DINER'), extra: (b) => { b.box([0, 15.5, 10], [46, 3, 2], '#3bb3ad', { bias: 4 }); } },
  restaurant: { tex: 'plaster', front: 'shop', wide: true, wall: '#f7dfb5', roof: '#9c3f5d', size: [42, 32, 22], sign: '#9c3f5d', mark: text('BISTRO', '#ffe9b0'), extra: (b) => { for (const x of [-12, 12]) b.rod([x, 24, 0], [x, 24, 6], 0.8, '#6d4a30').disc([x, 24, 6], 5, '#fff5e0', 2).rod([x, 24, 6], [x, 24, 15], 0.6, '#6d4a30').disc([x, 24, 15], 7, '#e76f51', 3); } },
  gasstation: { tex: 'panel', front: 'shop', wide: true, wall: '#eef2f4', roof: '#2f7fd1', size: [32, 24, 17], flat: true, sign: '#2f7fd1', mark: text('FUEL'), extra: (b) => { b.box([4, 30, 19], [42, 20, 3], '#2f7fd1', { bias: 6 }); for (const x of [-12, 20]) { b.rod([x, 30, 0], [x, 30, 19], 1.1, '#cfd6dc').box([x - 4, 30, 0], [5, 4, 9], '#e5484d', { deco: (f) => f.rect(0.2, 0.55, 0.8, 0.85, '#e9f6ff') }); } } },
  hospital: { tex: 'plaster', front: 'homely', wall: '#ffffff', roof: '#dfe7ec', size: [48, 32, 30], flat: true, sign: '#e5383b', mark: cross },
  hotel: { tex: 'brick', front: 'homely', wide: true, wall: '#f0c98d', roof: '#7a4b9a', size: [38, 32, 46], flat: true, sign: '#7a4b9a', mark: text('HOTEL', '#ffe9b0'), extra: (b) => { b.box([0, 18.5, 12], [16, 6, 1.6], '#7a4b9a', { bias: 5 }); } },
  garage: { tex: 'panel', front: 'bay', wide: true, wall: '#b8c0c7', roof: '#5a636d', size: [44, 32, 19], flat: true, sign: '#f08c2e', mark: text('GARAGE'), extra: (b) => { b.wheel([27, 14, 4], 4, 3, '#25262e', '#888').wheel([28, 14, 9], 4, 3, '#25262e', '#888'); } },
  dealership: { tex: 'panel', front: 'shop', wide: true, wall: '#dfeaf2', roof: '#19415e', size: [54, 32, 18], flat: true, sign: '#19415e', mark: text('MOTORS', '#ffd25a') },
  shop: { tex: 'plank', front: 'shop', wide: true, wall: '#e9d3a6', roof: '#3f8a52', size: [40, 30, 20], sign: '#3f8a52', mark: text('GEAR'), extra: (b) => { for (let k = 0; k < 6; k++) b.box([-17 + k * 6.8, 17.5, 12], [6.8, 5, 1.4], k % 2 ? '#fff5e0' : '#3f8a52', { bias: 5 }); } },
  gym: { tex: 'brick', front: 'homely', wide: true, wall: '#d8d2c4', roof: '#d1483f', size: [46, 32, 20], flat: true, sign: '#d1483f', mark: (g, x, y) => { g.fillStyle = '#fff'; g.fillRect(x - 16, y - 2.5, 32, 5); for (const s of [-1, 1]) { g.fillRect(x + s * 13 - 3, y - 10, 6, 20); g.fillRect(x + s * 18 - 2, y - 7, 4, 14); } } },
  swimschool: { tex: 'plaster', front: 'homely', wide: true, wall: '#e4f4f8', roof: '#1ea0c4', size: [36, 24, 17], sign: '#1ea0c4', mark: text('SWIM'), extra: (b) => { b.box([4, 28, 0], [44, 20, 1.2], '#f2f6f7', { top: '#f2f6f7' }).box([4, 28, 1.2], [38, 15, 0.3], '#4cc3e6', { top: '#4cc3e6', bias: 1 }); for (const y of [24, 28, 32]) b.rod([-13, y, 1.8], [21, y, 1.8], 0.4, '#ffffff', 2); } },
  driveschool: { tex: 'plaster', front: 'homely', wall: '#f4efe0', roof: '#e0a63a', size: [36, 26, 18], sign: '#22252e', mark: (g, x, y) => { g.font = 'bold 26px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffd25a'; g.fillText('L', x, y + 1); }, extra: (b) => { for (const [x, y] of [[-14, 24], [0, 28], [14, 24]]) b.disc([x, y, 0.3], 3, '#e8632f').ball([x, y, 2.4], 2, '#f0743a').ball([x, y, 5], 1.2, '#ffffff'); } },
  dojo: { tex: 'plank', front: 'homely', wall: '#e9dcc3', roof: '#2f3b52', size: [44, 32, 17], sign: '#b3202c', mark: (g, x, y) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#b3202c'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }, extra: (b) => { b.box([0, 0, 33], [26, 14, 5], '#e9dcc3', { bias: 14 }).gable([0, 0, 38], [32, 19, 8], '#2f3b52', '#e9dcc3', 18); } },
  lab: { tex: 'panel', front: 'homely', wide: true, wall: '#e8eef4', roof: '#5b6b86', size: [44, 32, 20], flat: true, sign: '#5a49c8', mark: (g, x, y) => { g.strokeStyle = '#fff'; g.lineWidth = 2.4; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, 12, 4.6, (k * Math.PI) / 3, 0, 7); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }, extra: (b) => { b.ball([-10, -2, 23], 9, '#a7d4ee', 4).rod([14, 0, 20], [14, 0, 32], 1, '#6b7587').ball([14, 0, 33], 1.8, '#ff5a4a', 8); } },
  house: { tex: 'plank', front: 'homely', wall: '#a89a86', roof: '#6b5d55', size: [36, 30, 22], sign: '#6b5d55', mark: text('?', '#f3e6c8'), yaw: 0.35 },
  hall: { tex: 'stone', front: 'homely', wide: true, wall: '#f3e3bf', roof: '#a8553a', size: [46, 30, 22], sign: '#3d6b8c', mark: text('HALL'), extra: (b) => { b.box([0, 0, 34], [9, 9, 14], '#f3e3bf', { bias: 14, deco: (f) => f.rect(0.25, 0.3, 0.75, 0.8, '#ffffff') }).gable([0, 0, 48], [11, 11, 8], '#a8553a', '#f3e3bf', 20); } },
  info: { tex: 'plank', front: 'shop', wall: '#f8f3e4', roof: '#2a9d8f', size: [30, 24, 16], sign: '#2a9d8f', mark: (g, x, y) => { g.font = 'italic bold 26px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('i', x, y + 1); } },
};

export function building(type: BuildingId): Prop {
  if (type === 'campsite') return prop(260, 190, 130, 146, (g) => {
    shadow(g, 134, 146, 108, 22); g.fillStyle = 'rgba(120,92,60,.45)'; blob(g, 158, 142, 62, 20, 3, 0.24); g.fill();
    const tent = (x: number, y: number, c: string, k: number, yaw: number) => {
      const b = new Baker(g, x, y, 2, yaw), l = 14 * k, w = 12 * k, h = 18 * k, d = shadeHex(c, -0.26);
      b.poly([[-l, -w, 0], [l, -w, 0], [l, 0, h], [-l, 0, h]], shadeHex(c, -0.2)).poly([[-l, w, 0], [l, w, 0], [l, 0, h], [-l, 0, h]], c, 1).poly([[-l * 0.24, w * 0.99, 0.2], [l * 0.18, w * 0.99, 0.2], [l * 0.18, 0, h + 0.2], [-l * 0.24, 0, h + 0.2]], '#fff1d4', 1.4).poly([[l, -w, 0], [l, w, 0], [l, 0, h]], d, 2).poly([[l + 0.2, -w * 0.42, 0], [l + 0.2, w * 0.5, 0], [l + 0.2, 0, h * 0.8]], '#2a2434', 3).poly([[l + 0.3, -w * 0.42, 0], [l + 2.6, -w * 0.7, 0], [l + 0.3, 0, h * 0.8]], shadeHex(c, 0.2), 3.4);
      for (const s of [-1, 1]) b.limb([l, 0, h], [l + 7, s * w * 0.9, 0], 0.25, 0.25, '#e8dcc0', 2).limb([-l, 0, h], [-l - 6, s * w * 0.8, 0], 0.25, 0.25, '#e8dcc0', -1); b.render(1.6);
    };
    tent(60, 112, '#3f8fa8', 0.86, 0.7); tent(102, 144, '#f08c2e', 1.08, 0.3);
    const c = new Baker(g, 186, 142, 2, 0); for (let k = 0; k < 9; k++) { const a = k * 0.698; c.ball([Math.cos(a) * 8, Math.sin(a) * 8, 1.4], 1.9, '#9a948a'); } c.limb([-5, -2, 1], [5, 2, 2], 1.4, 1.2, '#6d4a30', 1).limb([-5, 3, 1], [5, -3, 2], 1.4, 1.2, '#7d5636', 1); c.limb([-15, 13, 2], [2, 17, 2], 2.4, 2.4, '#7d5636').limb([14, 9, 2], [22, 0, 2], 2.2, 2.2, '#7d5636'); c.render(1.5);
    for (const [r, q, col] of [[13, 34, '#ff7a22'], [9, 25, '#ffb52e'], [5, 15, '#fff0a0']] as [number, number, string][]) { g.fillStyle = col; g.beginPath(); g.moveTo(186 - r, 137); g.bezierCurveTo(186 - r * 1.2, 126, 186 - r * 0.4, 122, 188, 137 - q); g.bezierCurveTo(190, 126, 186 + r * 1.3, 124, 186 + r, 137); g.quadraticCurveTo(186, 144, 186 - r, 137); g.fill(); }
    for (const x of [18, 70, 140, 238]) tuft(g, x, 154, 12, '#7f9446', x, 6);
  }, 1.16);
  if (type === 'market') return prop(290, 200, 145, 158, (g) => {
    shadow(g, 150, 156, 128, 24); g.fillStyle = 'rgba(196,170,126,.5)'; blob(g, 145, 152, 124, 28, 8, 0.16); g.fill();
    const b = new Baker(g, 145, 146, 2, 0), stall = (x: number, y: number, c: string, goods: string[]) => {
      for (const sx of [-11, 11]) for (const sy of [-7, 7]) b.limb([x + sx, y + sy, 0], [x + sx, y + sy, 21 + (sy < 0 ? 5 : 0)], 0.9, 0.9, '#7d5f43');
      b.box([x, y + 2, 0], [23, 11, 8], '#b07b48', { tex: 'plank' }).box([x, y + 2, 8], [24.4, 12.4, 1.2], '#c99862', { bias: 1 });
      goods.forEach((q, i) => { const u = x - 8.4 + (i % 4) * 5.6; for (const [dx, dy, z] of [[0, 0, 10.8], [1.8, 1.4, 10.6], [-1.6, 1.6, 10.6], [0.2, 0.8, 12.6]]) b.ball([u + dx, y + 2.4 + dy, z], 1.7, q, 4); });
      for (let k = 0; k < 6; k++) { const u0 = x - 13 + k * 4.34, u1 = u0 + 4.34, q = k % 2 ? '#fff5e0' : c; b.poly([[u0, y - 9, 27], [u1, y - 9, 27], [u1, y + 10, 20.4], [u0, y + 10, 20.4]], q, 9).poly([[u0, y + 10, 20.4], [u1, y + 10, 20.4], [(u0 + u1) / 2, y + 10.4, 16.6]], shadeHex(q, -0.1), 9.4); }
    };
    stall(-36, 0, '#e5484d', ['#ffb938', '#ff7a2f', '#e5383b', '#8fcf5a']); stall(0, -12, '#3b82c4', ['#c9d2dc', '#e9c06a', '#9aa3ad', '#d98a5a']); stall(36, 2, '#3f9e5b', ['#7bd0ea', '#d946ef', '#ffd25a', '#f4f4f4']);
    const crate = (x: number, y: number, q: string) => { b.box([x, y, 0], [8, 7, 5], '#b98a54', { tex: 'plank' }); for (const [dx, dy] of [[-2, 0], [1, 1], [0, -1.4], [2.4, -0.6]]) b.ball([x + dx, y + dy, 5.6], 1.6, q, 2); }; crate(-14, 14, '#e5383b'); crate(16, 16, '#8fcf5a'); b.limb([-54, 9, 0], [-54, 9, 7], 3.4, 4, '#c9a86a').limb([54, 12, 0], [54, 12, 6], 3, 3.4, '#a9854e');
    b.render(1.7);
    g.lineWidth = 1.4; g.strokeStyle = '#4a4250'; g.beginPath(); g.moveTo(46, 98); g.quadraticCurveTo(110, 84, 146, 62); g.quadraticCurveTo(190, 88, 244, 98); g.stroke(); for (let k = 0; k < 13; k++) { const t = k / 12, x = 46 + t * 198, y = 98 - Math.sin(t * Math.PI) * 26 + Math.sin(t * Math.PI * 2) ** 2 * 6; g.fillStyle = ['#ffd25a', '#ff7a5a', '#7ad0e8'][k % 3]; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.lineTo(x, y + 9); g.fill(); }
  }, 1.14);
  if (type === 'cave') return prop(200, 170, 100, 138, (g) => {
    shadow(g, 104, 138, 76, 16);
    rock(g, 100, 62, 56, '#949ca4', 23, '#7d9a4a'); rock(g, 48, 98, 43, '#7f8790', 21, '#7d9a4a'); rock(g, 154, 100, 41, '#8a929b', 22, '#7d9a4a');
    const mouth = (o: number) => { g.beginPath(); g.moveTo(64 - o, 138); g.bezierCurveTo(58 - o, 72 - o * 1.4, 142 + o, 72 - o * 1.4, 136 + o, 138); }; g.fillStyle = INK; mouth(3); g.fill(); const q = g.createRadialGradient(100, 130, 4, 100, 112, 46); q.addColorStop(0, '#6a5aa0'); q.addColorStop(0.5, '#33284e'); q.addColorStop(1, '#0f0d1a'); g.fillStyle = q; mouth(0); g.fill();
    for (const [x, y, k, c] of [[80, 128, 1, '#7ef0ff'], [116, 124, 1.2, '#ffd25a'], [98, 132, 0.9, '#ff8ad8'], [126, 132, 0.7, '#7ef0ff'], [72, 134, 0.6, '#c9a0ff']] as [number, number, number, string][]) { const h = g.createRadialGradient(x, y - 5, 0, x, y - 5, 16 * k); h.addColorStop(0, c); h.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.4; g.fillStyle = h; g.fillRect(x - 18, y - 22, 36, 34); g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 15 * k); g.lineTo(x + 4 * k, y - 8 * k); g.lineTo(x + 3 * k, y + 3); g.lineTo(x - 3 * k, y + 3); g.lineTo(x - 4 * k, y - 8 * k); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(x, y - 15 * k); g.lineTo(x, y + 3); g.lineTo(x - 3 * k, y + 3); g.lineTo(x - 4 * k, y - 8 * k); g.fill(); }
    const l = new Baker(g, 146, 142, 2, 0); l.limb([0, 0, 0], [0, 0, 16], 0.8, 0.8, '#7d5f43').limb([0, 0, 15], [-5, 0, 15], 0.6, 0.6, '#7d5f43').ball([-5, 0, 11.6], 2.2, '#ffd25a', 1); l.render(1.4); for (const x of [22, 64, 176]) tuft(g, x, 144, 13, '#7f9446', x, 6);
  });
  if (type === 'jetty') return prop(240, 170, 112, 112, (g) => {
    // A small cove with a plank pier, a hut, a rod in its stand and the catch of the day.
    for (const [o, c] of [[7, 'rgba(120,98,60,.6)'], [3, '#8a7350'], [0, '#3a6a7a']] as [number, string][]) { g.fillStyle = c; blob(g, 148, 118 + (o ? 0 : -1), 76 + o, 33 + o * 0.8, 21, 0.2); g.fill(); }
    g.save(); blob(g, 148, 120, 76, 33, 21, 0.2); g.clip(); const w = g.createRadialGradient(150, 124, 8, 150, 118, 78); w.addColorStop(0, '#2f83b4'); w.addColorStop(0.6, '#3f98bd'); w.addColorStop(1, '#8fd3d6'); g.fillStyle = w; g.fillRect(60, 70, 180, 100); const r = stream(5); for (let k = 0; k < 26; k++) { const x = r(76, 220), y = r(90, 148); g.strokeStyle = `rgba(255,255,255,${r(0.15, 0.6)})`; g.lineWidth = r(1, 2); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 3, x + r(12, 26), y); g.stroke(); } g.restore();
    for (const [x, y, q] of [[208, 100, 7], [92, 146, 6], [214, 138, 8]]) rock(g, x, y, q, '#a3a9ab', x, '#7d9a4a'); for (const x of [84, 190, 220]) tuft(g, x, 96 + (x % 7), 18, '#6f9446', x, 8);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.8; for (const [x, y, q] of [[196, 122, 9], [196, 122, 4]]) { g.beginPath(); g.ellipse(x, y, q, q * 0.45, 0, 0, 7); g.stroke(); }
    shadow(g, 62, 112, 44, 12);
    const b = new Baker(g, 92, 108, 2, 0.12);
    for (const x of [8, 24, 40]) for (const y of [-7, 7]) b.rod([x, y, -6], [x, y, 5], 1.3, '#6d4a30', -6);
    for (let k = 0; k < 11; k++) b.box([1 + k * 4.2, 0, 2.4], [3.9, 17, 1.6], k % 2 ? '#c08a54' : '#b07b46', { bias: k * 0.02 });
    b.box([-17, -1, 0], [20, 18, 15], '#7fb0a8', { tex: 'plank', deco: (f) => { if (f.index === 2) { f.rect(0.36, 0, 0.66, 0.72, '#4b372b'); f.rect(0.08, 0.36, 0.28, 0.7, glass); } } });
    b.gable([-17, -1, 15], [25, 23, 10], '#c2513a', '#7fb0a8', 8);
    b.rod([39, 5, 4], [39, 5, 11], 0.8, '#6d4a30', 6).rod([38, 5, 9], [57, 5, 25], 0.55, '#2b2433', 8);
    b.box([28, -4, 4], [5, 5, 5], '#e0a63a', { bias: 5 }).ball([28, -4, 9.4], 1.6, '#c9d2dc', 7);
    b.render(1.8);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1; g.beginPath(); g.moveTo(204, 66); g.lineTo(196, 121); g.stroke();
    g.fillStyle = '#e5383b'; g.beginPath(); g.arc(196, 120, 3, 0, 7); g.fill();
  }, 1.25);
  const s = SPEC[type], [l, w, h] = s.size, W = 290, H = 300, ax = 145, ay = 232, seed = type.length * 7 + type.charCodeAt(0);
  return prop(W, H, ax, ay, (g) => {
    shadow(g, ax + 6, ay - 2, l * 1.5, 22);
    const b = new Baker(g, ax, ay - 16, 2, s.yaw ?? 0.3), floors = Math.max(1, Math.round(h / 15)), old = type === 'house', trim = shadeHex(s.wall, 0.5), dark = shadeHex(s.roof, -0.25), F = w / 2;
    b.box([0, 0, 0], [l + 3, w + 3, 2.4], '#a59d92', { tex: 'stone', bias: -2 });
    b.box([0, 0, 2.4], [l, w, h], s.wall, {
      top: s.flat ? s.roof : undefined, tex: s.tex,
      deco: (f) => {
        const n = f.index % 2 ? 2 : 4, front = f.index === 2;
        if (front && s.front === 'bay') { for (const [a, c] of [[0.06, 0.46], [0.54, 0.94]]) { f.rect(a, 0, c, 0.74, '#3f4652'); f.rect(a + 0.02, 0, c - 0.02, 0.7, '#8d98a5'); for (let k = 1; k < 5; k++) f.rect(a + 0.02, k * 0.14, c - 0.02, k * 0.14 + 0.012, 'rgba(20,24,40,.45)', false); } return; }
        for (let q = 0; q < floors; q++) for (let k = 0; k < n; k++) { if (q === 0 && front) continue; const dead = old && (k + q) % 2 === 0; f.window((k + 0.26) / n, (q + 0.34) / floors, (k + 0.74) / n, (q + 0.8) / floors, dead ? '#3a322e' : (k * 3 + q) % 5 === 0 ? '#ffe2a0' : glass, dead ? '#5b4e44' : trim, s.front === 'homely' && !front && !s.flat ? dark : undefined); }
        if (!front) return;
        const top = 0.78 / floors;
        if (s.front === 'shop') { f.rect(0.04, 0.02, 0.38, top + 0.04, trim); f.rect(0.62, 0.02, 0.96, top + 0.04, trim); for (const a of [0.06, 0.64]) { f.rect(a, 0.12 / floors, a + 0.3, top, glass); f.rect(a + 0.145, 0.12 / floors, a + 0.155, top, trim, false); f.rect(a + 0.02, 0.4 / floors, a + 0.09, top - 0.06, 'rgba(255,255,255,.4)', false); } }
        else for (const a of [0.1, 0.7]) f.window(a, 0.3 / floors, a + 0.2, top, old ? '#3a322e' : glass, trim, s.flat ? undefined : dark);
        f.rect(0.405, 0, 0.595, top + 0.05, trim); f.rect(0.425, 0, 0.575, top, old ? '#4a3a2c' : dark); if (!old) f.rect(0.45, 0.34 / floors, 0.55, top - 0.05, glass); f.rect(0.55, 0.3 / floors, 0.562, 0.38 / floors, '#ffe08a', false);
      },
    });
    const R = h + 2.4;
    if (s.flat) { for (const [x, y, a, c] of [[0, -F + 0.4, l + 2.4, 2], [0, F - 0.4, l + 2.4, 2], [-l / 2 + 0.4, 0, 2, w], [l / 2 - 0.4, 0, 2, w]]) b.box([x, y, R - 0.6], [a, c, 3.2], s.roof, { bias: y > 0 ? 9 : 7 }); b.box([-l * 0.24, -F * 0.3, R], [8, 7, 4.6], '#c3cad2', { bias: 9, tex: 'panel' }).limb([l * 0.3, -F * 0.4, R], [l * 0.3, -F * 0.4, R + 5], 1.4, 1.4, '#9aa3ad', 9).ball([l * 0.3, -F * 0.4, R + 5.6], 1.9, '#b9c1ca', 10); }
    else { b.gable([0, 0, R], [l + 5, w + 6, 14], s.roof, s.wall, 8); if (type !== 'dojo' && type !== 'hall') b.box([-l * 0.28, -F * 0.3, R + 5], [5, 5, 11], old ? '#6f5a50' : '#a4644e', { tex: 'brick', bias: 13 }).box([-l * 0.28, -F * 0.3, R + 16], [6.4, 6.4, 1.6], '#cbbfae', { bias: 16 }); }
    // An awning over the shop front, a step at the door and something growing beside it
    if (s.front === 'shop' && type !== 'gasstation' && type !== 'shop') for (let k = 0; k < 8; k++) b.box([-l * 0.46 + (k + 0.5) * l * 0.115, F + 2.6, 2.4 + h / floors * 0.84], [l * 0.115, 5.4, 1.2], k % 2 ? '#fff5e0' : s.sign, { bias: 6 });
    b.box([0, F + 2.6, 0], [l * 0.24, 4.4, 1.5], '#c9c1b4', { bias: 1 });
    if (!old && type !== 'swimschool' && type !== 'driveschool') for (const x of [-l * 0.42, l * 0.42]) { b.loft([{ at: [x, F + 4, 0], rx: 2.2, ry: 2.2 }, { at: [x, F + 4, 3.6], rx: 2.9, ry: 2.9 }], '#b06a45', 3); for (const [q, e, z, c] of [[0, 0, 6, '#5fa548'], [-1.4, 0.8, 5, '#4a8a3c'], [1.4, 0.6, 5.2, '#6bb551'], [0.4, 1.4, 7, '#ff7f9c']] as [number, number, number, string][]) b.ball([x + q, F + 4 + e, z], c === '#ff7f9c' ? 0.9 : 2, c, 4); }
    s.extra?.(b);
    // The sign stands on the eave, so it never covers the windows
    const sw = s.wide ? 40 : 21, sz = s.flat ? R + 5 : R + 3.4, sy = F + (s.flat ? 0.2 : 2.4);
    for (const x of [-sw * 0.36, sw * 0.36]) b.limb([x, sy - 0.4, R - 1], [x, sy - 0.4, sz + 2], 0.8, 0.8, '#3a3d48', 14);
    b.box([0, sy, sz], [sw + 2.4, 1.8, 14.4], '#2a2833', { bias: 16 }).decal([0, sy + 1, sz + 7.2], [1, 0, 0], [0, 0, -1], (q) => { const f = q.createLinearGradient(0, -6.4, 0, 6.4); f.addColorStop(0, shade(s.sign, 0.22)); f.addColorStop(1, shade(s.sign, -0.18)); q.fillStyle = f; q.beginPath(); q.roundRect(-sw / 2, -6, sw, 12, 1.6); q.fill(); q.strokeStyle = 'rgba(255,248,226,.75)'; q.lineWidth = 0.5; q.beginPath(); q.roundRect(-sw / 2 + 0.9, -5.1, sw - 1.8, 10.2, 1.1); q.stroke(); q.scale(0.5, 0.5); s.mark(q, 0, 0); }, 18);
    for (const x of [-sw * 0.36, sw * 0.36]) b.limb([x, sy + 1, sz + 15.4], [x, sy + 3.6, sz + 16], 0.45, 0.45, '#3a3d48', 18).ball([x, sy + 3.8, sz + 15.4], 1.1, '#ffeeb0', 19);
    b.render(1.8);
    const r = stream(seed); for (let k = 0; k < 10; k++) tuft(g, ax + (k % 2 ? 1 : -1) * r(l * 0.8, l * 1.16), ay + r(-20, 2), r(7, 12), old ? '#8a8a48' : '#7f9a48', seed + k, 5);
    if (old) foliage(g, [[ax - 44, ay - 34, 13], [ax - 50, ay - 18, 11]], '#5b7a3c', 4, { leaf: 3 });
  }, 1.42);
}
const shadeHex = (h: string, k: number) => { const m = shade(h, k).match(/\d+/g)!.map(Number); return `#${((m[0] << 16) | (m[1] << 8) | m[2]).toString(16).padStart(6, '0')}`; };
const shade2 = shadeHex;

export const lighthouse = lazy(() => prop(300, 520, 150, 470, (g) => {
  const r = stream(4711), cx = 150, top = 150, foot = 436, half = (y: number) => 33 + ((y - top) / (foot - top)) ** 1.35 * 23, bulge = (y: number) => 3 + ((y - top) / (foot - top)) * 9;
  shadow(g, 166, 472, 122, 28);
  for (const [x, y, q, c, k] of [[58, 446, 34, '#8b8f8c', 31], [246, 452, 36, '#979a94', 32], [84, 462, 22, '#a19d90', 33], [222, 468, 18, '#8f938e', 34], [30, 464, 15, '#a19d90', 35], [272, 470, 13, '#a5a297', 36]] as [number, number, number, string, number][]) rock(g, x, y, q, c, k, '#7f9a55');
  // Round plinth of dressed stone with worn steps to the door
  const drum = (y0: number, y1: number, w: number, ry: number, c: string) => {
    const side = g.createLinearGradient(cx - w, 0, cx + w, 0); for (const [o, k] of [[0, 0.1], [0.26, 0.42], [0.55, -0.1], [0.86, -0.56], [1, -0.4]]) side.addColorStop(o, lit(c, k));
    const path = () => { g.beginPath(); g.moveTo(cx - w, y0); g.lineTo(cx - w, y1); g.ellipse(cx, y1, w, ry, 0, Math.PI, 0, true); g.lineTo(cx + w, y0); g.ellipse(cx, y0, w, ry, 0, 0, Math.PI, true); g.closePath(); };
    path(); g.strokeStyle = INK; g.lineWidth = 4.4; g.stroke(); g.fillStyle = side; g.fill(); g.save(); path(); g.clip(); g.strokeStyle = 'rgba(40,34,52,.3)'; g.lineWidth = 1.1;
    for (let y = y0 + 9; y < y1 + ry; y += 9) { g.beginPath(); g.ellipse(cx, y, w, ry, 0, 0, Math.PI); g.stroke(); for (let k = 0; k < 13; k++) { const t = ((k + (Math.round(y) % 2) * 0.5 + r(0, 0.2)) / 13) * Math.PI, x = cx + Math.cos(t) * w, q = y + Math.sin(t) * ry; g.beginPath(); g.moveTo(x, q); g.lineTo(x, q - 9); g.stroke(); } }
    g.restore(); g.beginPath(); g.ellipse(cx, y0, w, ry, 0, 0, 7); g.fillStyle = lit(c, 0.46); g.fill(); g.strokeStyle = 'rgba(255,253,236,.7)'; g.lineWidth = 1.4; g.stroke();
  };
  drum(446, 462, 92, 19, '#b7ab93'); drum(432, 446, 76, 15, '#c6bba2');
  // The tower: a round body, so every band of paint bends and the light rolls around it
  const body = () => { g.beginPath(); g.moveTo(cx - half(top), top); for (let y = top; y <= foot; y += 8) g.lineTo(cx - half(y), y); g.quadraticCurveTo(cx, foot + bulge(foot) * 2, cx + half(foot), foot); for (let y = foot; y >= top; y -= 8) g.lineTo(cx + half(y), y); g.closePath(); };
  body(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.save(); body(); g.clip();
  const bands = 5, H = (foot - top) / bands;
  for (let k = 0; k < bands; k++) { const y0 = top + k * H, y1 = y0 + H + 1; g.fillStyle = k % 2 ? '#fbf1da' : '#e6ab2a'; g.beginPath(); g.moveTo(cx - 70, y0); g.quadraticCurveTo(cx, y0 + bulge(y0) * 2, cx + 70, y0); g.lineTo(cx + 70, y1); g.quadraticCurveTo(cx, y1 + bulge(y1) * 2, cx - 70, y1); g.fill(); }
  // Courses of brick under the paint, and places where salt and wind have taken it off
  for (let y = top + 6; y < foot + 12; y += 7.2) {
    g.strokeStyle = 'rgba(92,60,40,.17)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 70, y); g.quadraticCurveTo(cx, y + bulge(y) * 2, cx + 70, y); g.stroke();
    const n = 9; for (let k = 0; k < n; k++) { const u = -1 + ((k + (Math.round(y / 7.2) % 2) * 0.5) / n) * 2, x = cx + Math.sin(u * 1.5) * half(y), q = y + (1 - u * u) * bulge(y); if (r() < 0.62) { g.beginPath(); g.moveTo(x, q); g.lineTo(x, q + 7.2); g.stroke(); } if (r() < 0.07) { g.fillStyle = r() < 0.6 ? 'rgba(178,96,62,.5)' : 'rgba(120,104,92,.35)'; g.beginPath(); g.roundRect(x, q + 0.6, half(y) * 0.2 * Math.cos(u * 1.4), 6, 1); g.fill(); } }
  }
  for (let k = 0; k < 15; k++) { const x = cx + r(-46, 46), y = top + r(0, 230), l = r(16, 52), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(98,66,44,.26)'); q.addColorStop(1, 'rgba(98,66,44,0)'); g.fillStyle = q; g.fillRect(x, y, r(1, 3), l); }
  const roll = g.createLinearGradient(cx - 52, 0, cx + 52, 0); for (const [o, c] of [[0, 'rgba(60,44,70,.24)'], [0.16, 'rgba(255,252,226,.2)'], [0.34, 'rgba(255,252,226,.5)'], [0.52, 'rgba(255,252,226,0)'], [0.74, 'rgba(40,28,72,.3)'], [0.93, 'rgba(30,22,64,.56)'], [1, 'rgba(70,80,130,.42)']] as [number, string][]) roll.addColorStop(o, c);
  g.fillStyle = roll; g.fillRect(cx - 70, top - 4, 140, foot - top + 30);
  const under = g.createLinearGradient(0, top, 0, top + 34); under.addColorStop(0, 'rgba(26,18,48,.55)'); under.addColorStop(1, 'rgba(26,18,48,0)'); g.fillStyle = under; g.fillRect(cx - 70, top, 140, 34);
  for (let k = 0; k < 16; k++) { g.fillStyle = r() < 0.5 ? '#6f9a45' : '#88ae55'; g.beginPath(); g.ellipse(cx + r(-56, -30), foot + r(-46, 12), r(3, 7), r(2.4, 5), r(0, 3), 0, 7); g.fill(); }
  g.restore();
  // Windows sit deep in the wall and follow its curve
  for (const [x, y, k] of [[140, 206, 0.82], [158, 268, 0.94], [140, 330, 1.05]] as [number, number, number][]) {
    g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = INK; g.beginPath(); g.roundRect(-11.5, -4, 23, 36, [11, 11, 3, 3]); g.fill(); g.fillStyle = '#efe3c6'; g.beginPath(); g.roundRect(-9.6, -2, 19.2, 32, [9.6, 9.6, 2, 2]); g.fill();
    g.fillStyle = '#23324a'; g.beginPath(); g.roundRect(-6.4, 1.6, 12.8, 25, [6.4, 6.4, 1, 1]); g.fill(); const q = g.createLinearGradient(-6, 2, 7, 26); q.addColorStop(0, '#bfe6f2'); q.addColorStop(0.5, '#6aa8c6'); q.addColorStop(1, '#3d6d92'); g.fillStyle = q; g.beginPath(); g.roundRect(-4.6, 4.4, 11, 22, [5, 5, 1, 1]); g.fill();
    g.strokeStyle = '#efe3c6'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0.8, 4); g.lineTo(0.8, 27); g.moveTo(-5, 15); g.lineTo(6.4, 15); g.stroke(); g.fillStyle = INK; g.fillRect(-13, 29.4, 26, 5.4); g.fillStyle = '#d8caa6'; g.fillRect(-11.6, 30.4, 23.2, 3); g.restore();
  }
  // Door with a stone arch, planks, iron straps and a lamp
  g.fillStyle = INK; g.beginPath(); g.roundRect(124, 380, 52, 74, [26, 26, 2, 2]); g.fill();
  for (let k = 0; k < 9; k++) { const t = Math.PI + (k / 8) * Math.PI; g.save(); g.translate(150 + Math.cos(t) * 21, 405 + Math.sin(t) * 21); g.rotate(t + Math.PI / 2); g.fillStyle = lit('#cfc1a0', k < 5 ? 0.35 : -0.12); g.fillRect(-3.8, -3.6, 7.4, 7.6); g.restore(); }
  for (const x of [126.4, 167.4]) for (let y = 407; y < 450; y += 11) { g.fillStyle = lit('#cfc1a0', x < 150 ? 0.3 : -0.2); g.fillRect(x, y, 6.6, 9.8); }
  g.save(); g.beginPath(); g.roundRect(134, 390, 32, 62, [16, 16, 0, 0]); g.clip(); for (let k = 0; k < 5; k++) { g.fillStyle = lit('#3a7d86', (k % 2 ? 0.05 : 0.2) - k * 0.09); g.fillRect(134 + k * 6.4, 388, 6, 66); } g.fillStyle = 'rgba(20,26,50,.42)'; g.fillRect(134, 388, 32, 8); g.fillStyle = '#2b2a35'; for (const y of [408, 434]) g.fillRect(134, y, 25, 3); g.restore(); g.fillStyle = '#f2c14a'; g.beginPath(); g.arc(160, 424, 2.4, 0, 7); g.fill();
  for (const [y, w] of [[452, 26], [459, 32], [466, 38]]) { g.fillStyle = INK; g.beginPath(); g.roundRect(150 - w - 1.6, y - 1.4, w * 2 + 3.2, 9.4, 3); g.fill(); g.fillStyle = '#a89c84'; g.fillRect(150 - w, y + 3, w * 2, 4.2); g.fillStyle = '#e9dfc6'; g.fillRect(150 - w, y, w * 2, 3.6); }
  // Gallery on brackets, with a railing all the way round
  for (let k = -3; k <= 3; k++) { const x = cx + k * 11; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(x * 0.8 + cx * 0.2, 168); g.lineTo(cx + k * 15, 151); g.stroke(); g.strokeStyle = lit('#b23a2c', -0.1 - k * 0.09); g.lineWidth = 2.4; g.stroke(); }
  const rail = (back: boolean) => { const a0 = back ? Math.PI : 0, a1 = back ? 6.2832 : Math.PI; for (const [z, w] of [[-20, 2.2], [-10, 1.3]]) { g.beginPath(); g.ellipse(cx, 144 + z, 53, 11, 0, a0, a1); g.strokeStyle = INK; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = back ? '#a9b1b8' : '#f4f1e6'; g.lineWidth = w; g.stroke(); } for (let k = 0; k <= 9; k++) { const t = a0 + (k / 9) * Math.PI, x = cx + Math.cos(t) * 53, y = 144 + Math.sin(t) * 11; g.strokeStyle = INK; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.stroke(); g.strokeStyle = back ? '#a9b1b8' : '#f4f1e6'; g.lineWidth = 1.6; g.stroke(); } };
  g.beginPath(); g.ellipse(cx, 150, 57, 13, 0, 0, 7); g.fillStyle = INK; g.fill(); const deck = g.createLinearGradient(93, 0, 207, 0); deck.addColorStop(0, '#d9503c'); deck.addColorStop(0.4, '#c23c2c'); deck.addColorStop(1, '#6e2330'); g.fillStyle = deck; g.beginPath(); g.ellipse(cx, 149, 54.6, 11, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(cx, 144.6, 54.6, 10.8, 0, 0, 7); g.fillStyle = '#d8cdb4'; g.fill(); rail(true);
  // Lantern room: glass all round, the great lens burning inside
  g.fillStyle = INK; g.beginPath(); g.roundRect(116, 82, 68, 62, 6); g.fill(); const glow = g.createRadialGradient(150, 112, 3, 150, 112, 40); glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.25, '#fff6bd'); glow.addColorStop(0.62, '#ffd05a'); glow.addColorStop(1, '#c97f35'); g.fillStyle = glow; g.fillRect(119, 85, 62, 55);
  g.strokeStyle = 'rgba(166,98,32,.55)'; g.lineWidth = 1.3; for (const q of [6, 11, 16]) { g.beginPath(); g.ellipse(150, 113, q * 0.8, q * 1.25, 0, 0, 7); g.stroke(); } g.fillStyle = '#fffdf0'; g.beginPath(); g.ellipse(150, 113, 5, 8, 0, 0, 7); g.fill();
  g.strokeStyle = INK; g.lineWidth = 2.8; for (const x of [119, 129, 141.5, 158.5, 171, 181]) { g.beginPath(); g.moveTo(x, 85); g.lineTo(x, 140); g.stroke(); } g.lineWidth = 1.6; g.beginPath(); g.moveTo(118, 112); g.lineTo(182, 112); g.stroke(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(122, 88); g.lineTo(127, 88); g.lineTo(123, 108); g.lineTo(122, 108); g.fill();
  g.fillStyle = INK; g.beginPath(); g.roundRect(115, 134, 70, 12, 3); g.fill(); g.fillStyle = '#b23a2c'; g.fillRect(118, 136, 64, 7); g.fillStyle = 'rgba(255,220,190,.4)'; g.fillRect(118, 136, 30, 2.4);
  // Copper roof in panels with a weather vane
  const dome = () => { g.beginPath(); g.moveTo(107, 88); g.quadraticCurveTo(112, 52, 145, 40); g.lineTo(155, 40); g.quadraticCurveTo(188, 52, 193, 88); g.quadraticCurveTo(150, 99, 107, 88); g.closePath(); };
  dome(); g.strokeStyle = INK; g.lineWidth = 5.4; g.stroke(); const cu = g.createLinearGradient(107, 0, 193, 0); cu.addColorStop(0, '#d5523c'); cu.addColorStop(0.3, '#ee7d5c'); cu.addColorStop(0.55, '#c23c2c'); cu.addColorStop(1, '#65202f'); g.fillStyle = cu; g.fill();
  g.save(); dome(); g.clip(); g.strokeStyle = 'rgba(60,16,28,.5)'; g.lineWidth = 1.7; for (const k of [-0.7, -0.36, 0, 0.36, 0.7]) { g.beginPath(); g.moveTo(150 + k * 6, 40); g.quadraticCurveTo(150 + k * 40, 56, 150 + k * 46, 95); g.stroke(); } g.fillStyle = 'rgba(40,10,30,.3)'; g.beginPath(); g.moveTo(107, 88); g.quadraticCurveTo(150, 99, 193, 88); g.lineTo(193, 83); g.quadraticCurveTo(150, 93, 107, 83); g.fill(); g.restore();
  g.strokeStyle = INK; g.lineWidth = 4.6; g.beginPath(); g.moveTo(150, 38); g.lineTo(150, 6); g.moveTo(136, 16); g.lineTo(166, 16); g.stroke(); g.strokeStyle = '#e8c15a'; g.lineWidth = 2; g.stroke(); g.fillStyle = INK; g.beginPath(); g.moveTo(172, 16); g.lineTo(162, 9); g.lineTo(162, 23); g.fill(); g.fillStyle = INK; g.beginPath(); g.arc(150, 34, 8, 0, 7); g.fill(); g.fillStyle = '#ffcf4a'; g.beginPath(); g.arc(150, 34, 5.6, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(148.4, 32.2, 1.8, 0, 7); g.fill();
  rail(false);
  for (let k = 0; k < 9; k++) tuft(g, r(26, 274), r(474, 484), r(7, 11), '#7f9a4e', k + 3);
}, 1.35));

export const startArch = lazy(() => prop(420, 320, 210, 288, (g) => {
  const b = new Baker(g, 210, 280, 2, 0), z = 74;
  for (const x of [-88, 88]) {
    b.box([x, 0, 0], [20, 16, 5], '#5b6270', { tex: 'panel' }); for (const dx of [-5, 5]) for (const dy of [-4, 4]) b.limb([x + dx, dy, 5], [x + dx, dy, z + 34], 1, 1, '#c3cbd6');
    for (let k = 0; k < 9; k++) { const q = 5 + k * 11.4, e = k % 2 ? 5 : -5; b.limb([x - e, 4.2, q], [x + e, 4.2, q + 11.4], 0.6, 0.6, '#aab4c2', 1); }
    b.ball([x, 0, z + 38], 4, '#ffcf4a', 2).limb([x, 0, z + 38], [x, 0, z + 54], 0.7, 0.5, '#e8ecf2');
  }
  b.box([0, 1, z], [170, 5, 31], '#24232f', { bias: 4 }); b.render(2);
  // Banner cloth with a painted sunrise, the name and a chequered hem
  const x0 = 44, y0 = 280 - (z + 29) * 1.57 + 4, w = 332, h = 44, q = g.createLinearGradient(0, y0, 0, y0 + h); q.addColorStop(0, '#ff9a3a'); q.addColorStop(1, '#e8522a'); g.fillStyle = q; g.fillRect(x0, y0, w, h);
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = 'rgba(255,232,150,.32)'; g.translate(210, y0 + h + 10); for (let k = 0; k < 16; k++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(-22, -230); g.lineTo(22, -230); g.fill(); } g.restore();
  for (let k = 0; k < 26; k++) for (let e = 0; e < 2; e++) { g.fillStyle = (k + e) % 2 ? '#1b1a26' : '#fff4dc'; g.fillRect(x0 + (k * w) / 26, y0 + h - 12 + e * 6, w / 26 + 0.4, 6); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; let size = 32; do { g.font = `${size}px "Lilita One", sans-serif`; size--; } while (g.measureText('THE GREAT WILD RACE').width > w - 26 && size > 16);
  g.lineWidth = 7; g.strokeStyle = '#3a1420'; g.strokeText('THE GREAT WILD RACE', 210, y0 + 18); const t = g.createLinearGradient(0, y0 + 4, 0, y0 + 32); t.addColorStop(0, '#ffffff'); t.addColorStop(1, '#ffe39a'); g.fillStyle = t; g.fillText('THE GREAT WILD RACE', 210, y0 + 17);
  for (let k = 0; k < 9; k++) { const x = 62 + k * 37; g.fillStyle = '#24232f'; g.fillRect(x - 4, y0 + h + 6, 8, 6); g.fillStyle = '#fff6cc'; g.beginPath(); g.ellipse(x, y0 + h + 14, 6, 3.4, 0, 0, 7); g.fill(); }
  for (const x of [34, 386]) { g.fillStyle = '#e8522a'; g.beginPath(); g.moveTo(x, 280 - (z + 54) * 1.57); g.quadraticCurveTo(x + 18, 280 - (z + 54) * 1.57 - 4, x + 34, 280 - (z + 49) * 1.57 + 4); g.lineTo(x, 280 - (z + 42) * 1.57); g.fill(); }
}, 1.12));

export const bell = lazy(() => prop(130, 150, 65, 134, (g) => {
  shadow(g, 69, 136, 44, 11); const b = new Baker(g, 65, 128, 2, 0.2); b.box([0, 0, 0], [44, 24, 5], '#b9b2a2', { tex: 'stone' }); for (const x of [-15, 15]) b.limb([x, 0, 5], [x, 0, 46], 1.9, 1.7, '#8b5a33').limb([x, 0, 34], [x * 0.55, 0, 46], 1, 1, '#8b5a33'); b.limb([-19, 0, 47], [19, 0, 47], 2.1, 2.1, '#8b5a33', 1);
  b.loft([{ at: [0, 0, 18], rx: 13, ry: 13 }, { at: [0, 0, 20], rx: 12, ry: 12 }, { at: [0, 0, 24], rx: 9.4, ry: 9.4 }, { at: [0, 0, 31], rx: 7.8, ry: 7.8 }, { at: [0, 0, 37], rx: 6.6, ry: 6.6 }, { at: [0, 0, 41], rx: 3.4, ry: 3.4 }, { at: [0, 0, 43], rx: 1.4, ry: 1.4 }], '#f0b429', 2).ball([0, 0, 17], 2.6, '#5b4632', 1); b.gable([0, 0, 50], [46, 18, 8], '#c0513a', '#8b5a33', 6); b.render(1.9);
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(55, 70); g.quadraticCurveTo(52, 82, 50, 90); g.stroke();
}));

/** Tall feather flag that marks a checkpoint. */
export const flag = (n: number, color: string): Prop => prop(80, 170, 26, 158, (g) => {
  shadow(g, 30, 158, 18, 5); const cloth = () => { g.beginPath(); g.moveTo(28, 128); g.bezierCurveTo(27, 84, 24, 40, 34, 12); g.bezierCurveTo(58, 14, 70, 34, 66, 62); g.bezierCurveTo(64, 90, 54, 118, 28, 128); g.closePath(); };
  g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 6.5; g.beginPath(); g.moveTo(26, 158); g.bezierCurveTo(26, 96, 22, 40, 35, 11); g.stroke(); g.strokeStyle = '#dfe5ec'; g.lineWidth = 3.2; g.stroke();
  cloth(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); const q = g.createLinearGradient(26, 0, 70, 0); q.addColorStop(0, shade(color, 0.2)); q.addColorStop(0.45, color); q.addColorStop(0.7, shade(color, -0.12)); q.addColorStop(1, shade(color, 0.06)); g.fillStyle = q; g.fill(); g.save(); cloth(); g.clip(); g.fillStyle = 'rgba(255,248,226,.92)'; g.beginPath(); g.moveTo(20, 128); g.lineTo(74, 88); g.lineTo(74, 104); g.lineTo(20, 142); g.fill(); g.restore();
  g.font = '27px "Lilita One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = 'rgba(27,26,38,.85)'; g.strokeText(String(n), 46, 56); g.fillStyle = '#fff8e2'; g.fillText(String(n), 46, 56); g.fillStyle = '#5b6270'; g.beginPath(); g.ellipse(26, 158, 10, 4, 0, 0, 7); g.fill();
});
/** Crowd barrier with a printed cloth. */
export const hoarding = (text: string, color: string): Prop => prop(180, 74, 90, 62, (g) => {
  shadow(g, 94, 62, 84, 8); const b = new Baker(g, 90, 60, 2, 0); for (const x of [-38, 0, 38]) b.limb([x, -3, 0], [x, 0, 15], 0.8, 0.8, '#aab4c2').limb([x, 4, 0], [x, 0, 15], 0.8, 0.8, '#c3cbd6'); b.box([0, 0, 3], [82, 1.6, 13], color, { bias: 2 }).limb([-42, 0, 17], [42, 0, 17], 1, 1, '#dfe5ec', 3); b.decal([0, 1, 9.4], [1, 0, 0], [0, 0, -1], (q) => { q.fillStyle = 'rgba(255,248,226,.9)'; q.beginPath(); q.moveTo(-41, 6.6); q.lineTo(-32, 6.6); q.lineTo(-25, -6.6); q.lineTo(-34, -6.6); q.fill(); q.beginPath(); q.moveTo(41, 6.6); q.lineTo(34, 6.6); q.lineTo(27, -6.6); q.lineTo(36, -6.6); q.fill(); q.fillStyle = '#fff8e2'; q.font = '9px "Lilita One", sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 0, 0.6); }, 6); b.render(1.7);
});

export { FLAT, obstacleProp } from './obstacles';

import { CHARACTERS, type Look } from '../../shared/data/characters';
import { canvas, shade } from './baker';
import { inkOf, stream } from './paint';

const INK = '#1f1a26';
/** Expression per character: brow tilt, mouth curve, eye openness. */
const MOOD: Record<number, [number, number, number]> = {
  0: [0.16, 1.02, 1.04], 1: [0, 0.35, 1.1], 2: [-0.1, 1.1, 0.85], 3: [-0.05, 0.9, 1.1], 4: [0.22, 0.7, 0.85], 5: [0.14, 0.15, 0.95], 6: [-0.08, 0.8, 0.9], 7: [-0.12, 1.2, 1.15],
  8: [0.12, 0.4, 0.9], 9: [-0.05, 0.8, 1.2], 10: [0.34, -0.25, 0.75], 11: [0.05, 0.6, 0.95], 12: [-0.22, 1.3, 1], 13: [-0.1, 0.7, 1.05], 14: [0, 1, 1],
};

function draw(g: CanvasRenderingContext2D, L: Look, color: string, mood: [number, number, number]): void {
  const [tilt, smile, open] = mood;
  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, shade(color, 0.42)); bg.addColorStop(1, shade(color, -0.42));
  g.fillStyle = bg; g.fillRect(0, 0, 160, 160);
  // Sunburst, like an old race poster
  g.save(); g.translate(80, 96); g.fillStyle = 'rgba(255,255,255,.12)';
  for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-16, -170); g.lineTo(16, -170); g.fill(); }
  g.restore();
  const halo = g.createRadialGradient(56, 44, 4, 70, 70, 120); halo.addColorStop(0, 'rgba(255,248,214,.5)'); halo.addColorStop(1, 'rgba(255,248,214,0)'); g.fillStyle = halo; g.fillRect(0, 0, 160, 160);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 4;
  /** Every form is modelled the same way: lit from the upper left, cool shade opposite, a thin bright rim, an outline in its own dark colour. */
  const blob = (path: () => void, fill: string, line = true) => {
    g.beginPath(); path(); g.fillStyle = fill; g.fill();
    g.save(); g.clip();
    const l = g.createRadialGradient(46, 34, 2, 62, 60, 96); l.addColorStop(0, 'rgba(255,240,190,.3)'); l.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = l; g.fillRect(-20, -20, 200, 200);
    const d = g.createLinearGradient(66, 56, 138, 150); d.addColorStop(0, 'rgba(150,96,150,0)'); d.addColorStop(1, 'rgba(136,80,140,.72)'); g.globalCompositeOperation = 'multiply'; g.fillStyle = d; g.fillRect(-20, -20, 200, 200); g.globalCompositeOperation = 'source-over';
    if (line) { g.save(); g.translate(2.4, 2.8); g.beginPath(); path(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 2.6; g.stroke(); g.restore(); }
    g.restore();
    if (line) { g.save(); g.beginPath(); path(); g.strokeStyle = inkOf(fill); g.lineWidth = 3.4; g.stroke(); g.restore(); }
  };
  const el = (x: number, y: number, rx: number, ry: number, fill: string, line = true, rot = 0) => blob(() => g.ellipse(x, y, rx, ry, rot, 0, 7), fill, line);
  const w = L.build, iris = L.iris ?? ['#5b3a22', '#3d6b8c', '#4a3020', '#2f7f9b', '#6a4a28', '#3f7d4c', '#4d6a94', '#5a4326'][(color.charCodeAt(2) + color.charCodeAt(5)) % 8];

  // Hair behind the head
  if (L.hairStyle === 'long') { el(80, 92, 44, 52, L.hair); blob(() => { g.roundRect(37, 84, 86, 62, 18); }, L.hair); }
  if (L.hairStyle === 'bob') el(80, 82, 45, 42, L.hair);
  if (L.hairStyle === 'pony') blob(() => { g.moveTo(112, 44); g.bezierCurveTo(152, 44, 146, 100, 128, 118); g.bezierCurveTo(130, 90, 122, 74, 108, 66); }, L.hair);
  if (L.hairStyle === 'bun') el(80, 24, 17, 15, L.hair);
  if (L.hairStyle === 'tied') el(118, 62, 14, 17, L.hair);
  if (L.hairStyle === 'curly') for (const [x, y, r] of [[44, 58, 17], [116, 58, 17], [40, 80, 12], [120, 80, 12]]) el(x, y, r, r, L.hair);

  if (L.hairStyle === 'windswept') blob(() => { g.moveTo(42, 60); g.lineTo(38, 92); g.lineTo(46, 88); g.lineTo(114, 88); g.lineTo(123, 98); g.lineTo(122, 84); g.lineTo(134, 86); g.lineTo(125, 70); g.lineTo(137, 66); g.lineTo(118, 50); g.closePath(); }, L.hair);
  if (L.band) for (const [y, d] of [[0, 0], [9, 7]]) blob(() => { g.moveTo(110, 58 + y); g.bezierCurveTo(124, 50 + y, 132, 70 + y + d, 146, 58 + y + d); g.lineTo(156, 62 + y + d); g.lineTo(149, 70 + y + d); g.bezierCurveTo(134, 82 + y + d, 126, 62 + y, 110, 68 + y); }, L.band);

  // Shoulders and shirt
  blob(() => { g.moveTo(80 - 62 * w, 168); g.bezierCurveTo(80 - 62 * w, 126, 58, 122, 66, 114); g.lineTo(94, 114); g.bezierCurveTo(102, 122, 80 + 62 * w, 126, 80 + 62 * w, 168); }, L.top);
  if (L.sleeveless) { blob(() => { g.ellipse(80 - 50 * w, 146, 17 * w, 26, 0.35, 0, 7); }, L.skin); blob(() => { g.ellipse(80 + 50 * w, 146, 17 * w, 26, -0.35, 0, 7); }, L.skin); }
  g.lineWidth = 6; g.strokeStyle = L.top2; g.beginPath(); g.moveTo(60, 122); g.quadraticCurveTo(80, 142, 100, 122); g.stroke(); g.lineWidth = 4; g.strokeStyle = INK;
  if (L.accessory === 'pack') { g.strokeStyle = L.shoes; g.lineWidth = 10; g.beginPath(); g.moveTo(52, 126); g.lineTo(48, 164); g.moveTo(108, 126); g.lineTo(112, 164); g.stroke(); }
  if (L.accessory === 'rope') { g.strokeStyle = '#e9c06a'; g.lineWidth = 8; g.beginPath(); g.moveTo(42, 130); g.lineTo(112, 164); g.stroke(); }
  if (L.accessory === 'medal') { g.strokeStyle = '#d8434e'; g.lineWidth = 5; g.beginPath(); g.moveTo(62, 122); g.lineTo(80, 146); g.lineTo(98, 122); g.stroke(); g.strokeStyle = INK; g.lineWidth = 3; el(80, 150, 9, 9, '#ffd25a'); }
  if (L.accessory === 'cross') { blob(() => g.roundRect(100, 134, 18, 18, 4), '#fff'); g.fillStyle = '#e5383b'; g.fillRect(106.5, 137, 5, 12); g.fillRect(103, 140.5, 12, 5); }
  if (L.accessory === 'wrench') { g.strokeStyle = '#c9d2dc'; g.lineWidth = 6; g.beginPath(); g.moveTo(108, 160); g.lineTo(120, 132); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 4;

  // Neck, ears, head
  g.save(); g.fillStyle = 'rgba(26,18,56,.26)'; g.beginPath(); g.ellipse(86, 126, 30, 11, 0.1, 0, 7); g.fill(); g.restore();
  blob(() => g.roundRect(68, 98, 24, 24, 8), shadeHex(L.skin, -0.12));
  el(43, 80, 7, 10, L.skin); el(117, 80, 7, 10, L.skin);
  blob(() => { g.moveTo(44, 70); g.bezierCurveTo(42, 30, 118, 30, 116, 70); g.bezierCurveTo(117, 98, 98, 118, 80, 118); g.bezierCurveTo(62, 118, 43, 98, 44, 70); }, L.skin);
  // Shade under the hair and along the jaw
  g.save(); g.beginPath(); g.moveTo(44, 70); g.bezierCurveTo(42, 30, 118, 30, 116, 70); g.bezierCurveTo(117, 98, 98, 118, 80, 118); g.bezierCurveTo(62, 118, 43, 98, 44, 70); g.clip();
  if (L.hairStyle !== 'bald') { const q = g.createLinearGradient(0, 44, 0, 70); q.addColorStop(0, 'rgba(52,22,56,.42)'); q.addColorStop(1, 'rgba(52,22,56,0)'); g.fillStyle = q; g.fillRect(30, 30, 100, 44); }
  { const q = g.createRadialGradient(72, 74, 26, 78, 76, 47); q.addColorStop(0, 'rgba(70,24,50,0)'); q.addColorStop(1, 'rgba(70,24,50,.26)'); g.fillStyle = q; g.fillRect(30, 30, 100, 100); }
  g.restore();
  g.fillStyle = 'rgba(255,110,96,.24)'; g.beginPath(); g.ellipse(56, 94, 8, 5, 0, 0, 7); g.ellipse(104, 94, 8, 5, 0, 0, 7); g.fill();

  // Beard
  if (L.beard) blob(() => { g.moveTo(47, 86); g.bezierCurveTo(50, 124, 110, 124, 113, 86); g.bezierCurveTo(104, 98, 96, 92, 80, 92); g.bezierCurveTo(64, 92, 56, 98, 47, 86); }, L.beard);
  // Eyes
  for (const s of [-1, 1]) {
    const x = 80 + s * 17;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 77, 8, 8.5 * open, 0, 0, 7); g.fill(); g.lineWidth = 1.6; g.strokeStyle = shade(L.skin, -0.6); g.stroke();
    g.fillStyle = 'rgba(40,30,80,.2)'; g.beginPath(); g.ellipse(x, 73, 8, 3.4, 0, 0, 7); g.fill();
    g.fillStyle = iris; g.beginPath(); g.ellipse(x + 1, 78, 5, 5.5 * Math.min(1, open), 0, 0, 7); g.fill(); g.lineWidth = 1.2; g.strokeStyle = INK; g.stroke();
    g.fillStyle = INK; g.beginPath(); g.ellipse(x + 1, 78, 2.7, 3.1 * Math.min(1, open), 0, 0, 7); g.fill();
    g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(x - 8.4, 77 - 6 * open); g.quadraticCurveTo(x, 77 - 11.4 * open, x + 8.4, 77 - 6 * open); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 0.8, 75.4, 1.9, 0, 7); g.fill();
    g.lineWidth = 4.6; g.strokeStyle = L.hairStyle === 'bald' || L.hairStyle === 'swim' ? '#4a3527' : shade(L.hair, -0.25);
    g.beginPath(); g.moveTo(x - 9, 64 - s * tilt * 18 * -1); g.lineTo(x + 9, 64 + s * tilt * 18 * -1); g.stroke();
    g.strokeStyle = INK;
  }
  // Nose and mouth
  g.lineWidth = 3; g.strokeStyle = shade(L.skin, -0.4); g.beginPath(); g.moveTo(79, 84); g.quadraticCurveTo(86, 91, 78, 93); g.stroke(); g.fillStyle = 'rgba(255,250,226,.34)'; g.beginPath(); g.ellipse(78.5, 87, 1.8, 3, 0.2, 0, 7); g.fill();
  g.strokeStyle = INK; g.lineWidth = 3.4;
  g.beginPath();
  if (smile > 0.95) { g.moveTo(66, 99); g.quadraticCurveTo(80, 99 + smile * 14, 94, 99); g.closePath(); g.fillStyle = '#7a2230'; g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(70, 100, 20, 3.6); }
  else { g.moveTo(68, 101); g.quadraticCurveTo(80, 101 + smile * 11, 92, 101 - smile * 2); g.stroke(); }

  frontHair(g, L, blob, el);
  // Single strands follow the shape of the head
  if (['short', 'bob', 'pony', 'tied', 'bun', 'long', 'wavy', 'buzz'].includes(L.hairStyle)) {
    g.save(); g.beginPath(); g.moveTo(42, 62); g.bezierCurveTo(34, 20, 126, 20, 118, 62); g.bezierCurveTo(108, 48, 92, 44, 82, 45); g.bezierCurveTo(68, 46, 52, 50, 42, 62); g.clip();
    const z = stream(L.hair.charCodeAt(1) * 7 + L.hair.charCodeAt(4)), fine = L.hairStyle === 'buzz';
    for (let k = 0; k < 26; k++) { const a = -1.5 + (k / 25) * 3 + z(-0.05, 0.05), x = 84 + Math.sin(a) * 46, y = 58 - Math.cos(a) * 14; g.strokeStyle = k % 3 ? 'rgba(20,10,30,.2)' : 'rgba(255,240,200,.3)'; g.lineWidth = fine ? 0.8 : z(1, 2); g.beginPath(); g.moveTo(84 + z(-5, 5), 25); g.quadraticCurveTo(84 + Math.sin(a) * 34, 26, x, y + 10); g.stroke(); }
    g.restore();
    g.save(); g.strokeStyle = 'rgba(255,250,230,.34)'; g.lineWidth = 4; g.beginPath(); g.moveTo(56, 43); g.quadraticCurveTo(66, 31, 84, 30); g.stroke(); g.restore();
  }

  g.strokeStyle = INK; g.lineWidth = 4;
  if (L.accessory === 'headband' && L.band) { const way = (d: number) => { g.beginPath(); g.moveTo(42, 60 + d); g.quadraticCurveTo(80, 43 + d, 118, 60 + d); g.stroke(); }; g.lineCap = 'butt'; g.lineWidth = 15; g.strokeStyle = inkOf(L.band); way(0); g.lineWidth = 10.5; g.strokeStyle = L.band; way(0); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.9)'; way(-2.9); way(2.9); g.lineCap = 'round'; }
  else if (L.accessory === 'headband') { g.lineWidth = 11; g.strokeStyle = INK; g.beginPath(); g.moveTo(45, 58); g.quadraticCurveTo(80, 44, 115, 58); g.stroke(); g.lineWidth = 6; g.strokeStyle = L.top2; g.stroke(); }
  if (L.accessory === 'glasses') { g.lineWidth = 3.6; g.strokeStyle = '#3a2f6b'; g.fillStyle = 'rgba(220,240,255,.28)'; for (const x of [62, 98]) { g.beginPath(); g.roundRect(x - 14, 65, 28, 24, 9); g.fill(); g.stroke(); } g.beginPath(); g.moveTo(76, 75); g.lineTo(84, 75); g.stroke(); }
  if (L.accessory === 'goggles') { for (const x of [62, 98]) el(x, 46, 15, 11, '#ffd34d'); g.lineWidth = 3; g.beginPath(); g.moveTo(77, 46); g.lineTo(83, 46); g.stroke(); }
  if (L.accessory === 'shades') { blob(() => { g.moveTo(44, 68); g.lineTo(116, 68); g.lineTo(108, 86); g.lineTo(88, 87); g.lineTo(80, 77); g.lineTo(72, 87); g.lineTo(52, 86); }, '#232838'); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(54, 74); g.lineTo(66, 74); g.stroke(); }
  if (L.accessory === 'ribbon') { g.strokeStyle = INK; g.lineWidth = 3; blob(() => { g.moveTo(80, 36); g.lineTo(58, 26); g.lineTo(60, 44); g.closePath(); g.moveTo(80, 36); g.lineTo(102, 26); g.lineTo(100, 44); g.closePath(); }, L.top2); }
}

function frontHair(g: CanvasRenderingContext2D, L: Look, blob: (p: () => void, f: string, l?: boolean) => void, el: (x: number, y: number, rx: number, ry: number, f: string, l?: boolean, r?: number) => void): void {
  const h = L.hair;
  switch (L.hairStyle) {
    // Combed back by the wind from his right to his left, in pointed locks
    case 'windswept': {
      blob(() => { g.moveTo(42, 60); g.bezierCurveTo(32, 44, 38, 26, 52, 21); g.lineTo(50, 13); g.quadraticCurveTo(62, 10, 72, 14); g.lineTo(74, 5); g.quadraticCurveTo(90, 5, 98, 14); g.lineTo(108, 8); g.quadraticCurveTo(116, 14, 117, 23); g.lineTo(130, 22); g.quadraticCurveTo(127, 32, 123, 37); g.lineTo(136, 43); g.quadraticCurveTo(126, 50, 118, 60); g.quadraticCurveTo(80, 43, 42, 60); }, h);
      for (const [x, y, u, v, k] of [[52, 53, 58, 20, 66], [66, 49, 74, 14, 84], [82, 48, 94, 16, 106], [98, 50, 112, 24, 122]]) { g.strokeStyle = 'rgba(255,244,220,.26)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 6, v + 8, u, v); g.stroke(); g.strokeStyle = 'rgba(8,4,14,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, y); g.quadraticCurveTo(x + 2, v + 10, k, v + 4); g.stroke(); }
      for (const s of [-1, 1]) blob(() => { g.moveTo(80 + s * 38, 60); g.lineTo(80 + s * 39, 80); g.lineTo(80 + s * 32, 66); g.closePath(); }, h); g.strokeStyle = INK; break;
    }
    case 'bald': g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(64, 46, 11, 6, -0.5, 0, 7); g.fill(); break;
    case 'short': blob(() => { g.moveTo(43, 68); g.bezierCurveTo(36, 22, 124, 22, 117, 68); g.lineTo(110, 54); g.lineTo(96, 58); g.lineTo(84, 49); g.lineTo(68, 58); g.lineTo(52, 54); g.closePath(); }, h); break;
    case 'buzz': blob(() => { g.moveTo(43, 64); g.bezierCurveTo(40, 24, 120, 24, 117, 64); g.bezierCurveTo(106, 46, 54, 46, 43, 64); }, h); break;
    case 'bob': blob(() => { g.moveTo(38, 96); g.bezierCurveTo(28, 18, 132, 18, 122, 96); g.lineTo(112, 92); g.bezierCurveTo(114, 66, 106, 56, 94, 52); g.bezierCurveTo(78, 62, 58, 60, 50, 66); g.lineTo(48, 92); g.closePath(); }, h); break;
    case 'swim': blob(() => { g.moveTo(42, 64); g.bezierCurveTo(38, 16, 122, 16, 118, 64); g.bezierCurveTo(104, 52, 56, 52, 42, 64); }, h); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(62, 28); g.quadraticCurveTo(58, 40, 57, 54); g.stroke(); g.strokeStyle = INK; break;
    case 'pony': case 'tied': case 'bun': blob(() => { g.moveTo(43, 74); g.bezierCurveTo(34, 20, 126, 20, 117, 74); g.bezierCurveTo(114, 58, 100, 48, 86, 46); g.bezierCurveTo(70, 50, 50, 56, 43, 74); }, h); break;
    case 'long': blob(() => { g.moveTo(40, 88); g.bezierCurveTo(28, 18, 132, 18, 120, 88); g.bezierCurveTo(116, 60, 100, 50, 80, 44); g.bezierCurveTo(62, 50, 46, 60, 40, 88); }, h); break;
    case 'curly': for (const [x, y, r] of [[52, 42, 14], [70, 33, 15], [90, 33, 15], [108, 42, 14], [60, 52, 10], [80, 47, 11], [100, 52, 10]]) el(x, y, r, r, h); break;
    case 'wavy': blob(() => { g.moveTo(42, 72); g.bezierCurveTo(28, 26, 66, 16, 84, 26); g.bezierCurveTo(118, 14, 130, 42, 117, 70); g.bezierCurveTo(114, 54, 102, 56, 92, 47); g.bezierCurveTo(82, 60, 60, 48, 42, 72); }, h); break;
    case 'cap': blob(() => { g.moveTo(42, 60); g.bezierCurveTo(40, 18, 120, 18, 118, 60); g.closePath(); }, L.top2); blob(() => { g.moveTo(36, 62); g.quadraticCurveTo(80, 44, 124, 62); g.quadraticCurveTo(80, 70, 36, 62); }, shadeHex(L.top2, -0.2)); break;
    case 'explorer': blob(() => { g.moveTo(46, 50); g.bezierCurveTo(50, 8, 110, 8, 114, 50); g.closePath(); }, L.top2); blob(() => g.rect(47, 42, 66, 9), L.shoes); blob(() => { g.ellipse(80, 54, 58, 11, 0, 0, 7); }, L.top2); break;
    case 'helmet': blob(() => { g.moveTo(36, 84); g.bezierCurveTo(26, 8, 134, 8, 124, 84); g.lineTo(114, 84); g.bezierCurveTo(116, 60, 104, 56, 80, 56); g.bezierCurveTo(56, 56, 44, 60, 46, 84); g.closePath(); }, L.top); g.fillStyle = L.top2; g.beginPath(); g.moveTo(72, 21); g.lineTo(88, 21); g.lineTo(90, 55); g.lineTo(70, 55); g.fill(); blob(() => { g.moveTo(44, 58); g.quadraticCurveTo(80, 40, 116, 58); g.lineTo(113, 48); g.quadraticCurveTo(80, 32, 47, 48); g.closePath(); }, '#2b3d57'); break;
    case 'cycle': blob(() => { g.moveTo(40, 58); g.bezierCurveTo(40, 12, 120, 12, 120, 58); g.quadraticCurveTo(80, 48, 40, 58); }, L.top2); for (const x of [58, 76, 94]) blob(() => g.roundRect(x, 22, 9, 26, 4), L.top); break;
  }
}
const shadeHex = (h: string, k: number) => shade(h, k);

const faces = new Map<string, string>();
/** Somebody met on the road, painted like the racers. How they feel shows in brow, smile and eyes. */
export function faceUrl(key: string, look: Look, color: string, mood: [number, number, number], feeling: 'calm' | 'glad' | 'cross'): string {
  const k = `${key}-${feeling}`;
  let u = faces.get(k);
  if (!u) {
    const [c, g] = canvas(160, 160), [brow, smile, open] = mood;
    draw(g, look, color, feeling === 'glad' ? [Math.min(brow, 0.1), Math.max(smile, 0.9), Math.max(open, 1)] : feeling === 'cross' ? [Math.max(brow, 0.7), Math.min(smile, -0.5), Math.min(open, 0.8)] : mood);
    faces.set(k, (u = c.toDataURL('image/png')));
  }
  return u;
}
const cache: string[] = [];
export function portraitUrl(id: number): string {
  if (!cache[id]) {
    const [c, g] = canvas(160, 160);
    const d = CHARACTERS[id];
    draw(g, d.look, d.color, MOOD[id]);
    cache[id] = c.toDataURL('image/png');
  }
  return cache[id];
}

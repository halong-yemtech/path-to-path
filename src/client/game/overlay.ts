import { WEATHER, darkness, dayTime } from '../../shared/sim/formulas';
import { hash2 } from '../../shared/rng';
import type { GameStore } from '../session/store';
import { settings } from '../settings';
import type { RegionId } from '../../shared/data/terrain';
import { canvas } from '../art/baker';
import { PX, sceneryIn } from './terrain';

interface Drop { x: number; y: number; z: number }
/** The air of a region: a thin veil of colour that changes slowly as the camera travels. */
const VEIL: Partial<Record<RegionId, [number, number, number, number]>> = {
  desert: [255, 176, 88, 0.09], canyon: [255, 142, 84, 0.08], plains: [255, 214, 120, 0.06], farmland: [255, 220, 130, 0.05], snow: [150, 200, 255, 0.1], mountain: [196, 214, 232, 0.05], swamp: [110, 150, 90, 0.12], jungle: [70, 170, 120, 0.08], forest: [90, 160, 110, 0.05], coast: [130, 220, 235, 0.05], city: [220, 190, 220, 0.04],
};
/** What shines at night: how far, how strong, and how high above its foot. */
const GLOW: Record<string, [number, number, number]> = { lamp: [11, 0.9, 5], cottage1: [9, 0.6, 2], cottage2: [9, 0.6, 2], cottage3: [9, 0.6, 2], cottage4: [9, 0.6, 2], townhouse1: [11, 0.55, 4], townhouse2: [11, 0.55, 4], tower1: [14, 0.55, 7], tower2: [14, 0.55, 7], tower3: [14, 0.55, 7], kiosk: [8, 0.7, 2], beachhut: [8, 0.5, 2], tent: [7, 0.5, 1] };
/** Weather, daylight and lamp light, painted on a half-resolution canvas above the game. */
export class SkyOverlay {
  private g: CanvasRenderingContext2D;
  private drops: Drop[] = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6 }));
  private flash = 0;
  private strength = 0;
  private shown = 'clear';
  onThunder: (() => void) | null = null;
  private frame: HTMLCanvasElement | null = null;
  private veil: [number, number, number, number] = [255, 230, 170, 0];
  private lamps: [number, number, number, number][] = [];
  private lampAt = 0;

  /** Sunlight falling in from the upper left, cool shade opposite and a soft dark rim: painted once per window size. */
  private rim(W: number, H: number): HTMLCanvasElement {
    if (this.frame?.width === W && this.frame.height === H) return this.frame;
    const [c, g] = canvas(W, H), s = g.createLinearGradient(0, 0, W * 0.9, H);
    s.addColorStop(0, 'rgba(255,238,170,.2)'); s.addColorStop(0.5, 'rgba(255,238,180,.06)'); s.addColorStop(0.7, 'rgba(60,80,140,0)'); s.addColorStop(1, 'rgba(34,50,112,.09)'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.save(); g.scale(W, H); const v = g.createRadialGradient(0.5, 0.48, 0.42, 0.5, 0.5, 0.78); v.addColorStop(0, 'rgba(8,16,40,0)'); v.addColorStop(1, 'rgba(10,20,48,.24)'); g.fillStyle = v; g.fillRect(0, 0, 1, 1); g.restore();
    this.frame = c;
    return c;
  }

  private cutAt = -1e9;
  /** A cut to another place opens from dark, by the clock, so that it is just as short on a slow computer. */
  cut(): void { this.cutAt = performance.now(); }

  constructor(readonly canvas: HTMLCanvasElement) { this.g = canvas.getContext('2d')!; }

  draw(store: GameStore, view: { x: number; y: number }, zoom: number, w: number, h: number, dt: number, time: number): void {
    const c = this.canvas, g = this.g, W = Math.max(1, Math.ceil(w / 2)), H = Math.max(1, Math.ceil(h / 2));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    const k = zoom * PX * 0.5, ox = view.x / PX, oy = view.y / PX;
    const sx = (x: number) => (x - ox) * k, sy = (y: number) => (y - oy) * k;

    // Night and storm darkness with light cut out around lamps, windows and racers
    const storm = this.shown === 'storm' ? 0.27 : this.shown === 'rain' ? 0.13 : this.shown === 'snow' ? 0.05 : this.shown === 'cloudy' ? 0.05 : 0;
    const night = darkness(store.t) * 0.6, dark = Math.min(0.66, night + storm * this.strength);
    if (dark > 0.01) {
      g.fillStyle = night > 0.1 ? `rgba(14,18,58,${dark})` : `rgba(24,38,74,${dark})`;
      g.fillRect(0, 0, W, H);
      if (night > 0.05) {
        g.globalCompositeOperation = 'destination-out';
        const light = (x: number, y: number, r: number, a: number) => {
          const X = sx(x), Y = sy(y), R = r * k;
          if (X < -R || X > W + R || Y < -R || Y > H + R) return;
          const q = g.createRadialGradient(X, Y, R * 0.1, X, Y, R);
          q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = q; g.fillRect(X - R, Y - R, R * 2, R * 2);
        };
        for (const n of store.map.nodes) { for (const b of n.buildings) light(b.x, b.y - 4, 17, 0.85); if (n.checkpoint) light(n.x, n.y, 15, 0.55); }
        if (time - this.lampAt > 700) { this.lampAt = time; this.lamps = sceneryIn(store.terrain, ox - 14, oy - 14, ox + w / zoom / PX + 14, oy + h / zoom / PX + 14).flatMap((q) => { const l = GLOW[q.id]; return l ? [[q.x, q.y - l[2], l[0], l[1]] as [number, number, number, number]] : []; }); }
        for (const [x, y, q, a] of this.lamps) light(x, y, q, a);
        store.rows.forEach((r, i) => { if (store.detail[i]?.vehicle && r.speed > 0.5) for (const f of [6, 11, 17]) light(r.x + Math.cos(r.head) * f, r.y + Math.sin(r.head) * f, 5 + f * 0.36, 0.7 - f * 0.026); });
        store.rows.forEach((r, i) => light(r.x + r.tx * 3, r.y + r.ty * 3 - 1, i === store.follow ? 17 : 11, 0.88));
        const f = store.map.nodes[store.map.finish]; light(f.x + 13, f.y - 31.2, 74, 0.95);
        for (const b of store.combats) light(b.x, b.y, 14, 0.8);
        g.globalCompositeOperation = 'lighter';
        const warm = (x: number, y: number, r: number, a: number) => { const X = sx(x), Y = sy(y), R = r * k; if (X < -R || X > W + R || Y < -R || Y > H + R) return; const q = g.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, `rgba(255,190,90,${a})`); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(X - R, Y - R, R * 2, R * 2); };
        for (const n of store.map.nodes) for (const b of n.buildings) warm(b.x, b.y - 4, 14, 0.2 * night);
        for (const [x, y, q, a] of this.lamps) warm(x, y, q * 0.8, a * 0.36 * night);
        // Sweeping lighthouse beam
        const X = sx(f.x + 13), Y = sy(f.y - 31.2), a = time * 0.0006, R = 190 * k;
        if (X > -R && X < W + R && Y > -R && Y < H + R) for (const o of [0, Math.PI]) { const q = g.createRadialGradient(X, Y, 0, X, Y, R); q.addColorStop(0, `rgba(255,236,170,${0.5 * night})`); q.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, R, a + o - 0.13, a + o + 0.13); g.fill(); }
        g.globalCompositeOperation = 'source-over';
      }
    }
    const hour = dayTime(store.t) * 24;
    const gold = Math.max(0, 1 - Math.abs(hour - 18.4) / 1.7) * 0.2 + Math.max(0, 1 - Math.abs(hour - 6.6) / 1.4) * 0.16;
    // Low sun: stronger from the side it stands on
    if (gold > 0.01) { const east = hour < 12, q = g.createLinearGradient(east ? W : 0, 0, east ? 0 : W, H * 0.5); q.addColorStop(0, `rgba(255,150,54,${gold * 1.5})`); q.addColorStop(0.6, `rgba(255,122,70,${gold * 0.75})`); q.addColorStop(1, `rgba(150,70,130,${gold * 0.7})`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    const here = VEIL[store.terrain.regionAt(ox + w / zoom / PX / 2, oy + h / zoom / PX / 2)] ?? [255, 230, 170, 0.02], ease = 1 - Math.exp(-dt * 0.9);
    for (let i = 0; i < 4; i++) this.veil[i] += (here[i] - this.veil[i]) * ease;
    if (this.veil[3] > 0.01) { g.fillStyle = `rgba(${this.veil.slice(0, 3).map(Math.round).join()},${this.veil[3]})`; g.fillRect(0, 0, W, H); }
    g.globalAlpha = 1 - night * 0.7; g.drawImage(this.rim(W, H), 0, 0); g.globalAlpha = 1;

    this.weather(store, W, H, dt, time, view, zoom);
    const open = 1 - (performance.now() - this.cutAt) / 280; if (open > 0) { g.fillStyle = `rgba(12,34,30,${open})`; g.fillRect(0, 0, W, H); }
  }

  private weather(store: GameStore, W: number, H: number, dt: number, time: number, view: { x: number; y: number }, zoom: number): void {
    const g = this.g, w = store.weather;
    if (w.id !== this.shown) { this.strength -= dt * 0.8; if (this.strength <= 0) { this.shown = w.id; this.strength = 0; } } else this.strength = Math.min(1, this.strength + dt * 0.5);
    const p = this.strength * (WEATHER[w.id] ? Math.max(0.5, w.intensity) : 1), id = this.shown, low = settings.effects === 'reduced';
    if (id === 'clear' || p <= 0) return;
    const n = Math.round(this.drops.length * p * (low ? 0.3 : 1)), t = time / 1000;
    // Drops drift against camera movement so they feel anchored in the world.
    const px = ((view.x * zoom * 0.5) / W) % 1, py = ((view.y * zoom * 0.5) / H) % 1;
    const at = (d: Drop, vx: number, vy: number): [number, number] => [(((d.x + vx * t * d.z - px) % 1) + 1) % 1 * W, (((d.y + vy * t * d.z - py) % 1) + 1) % 1 * H];
    g.lineCap = 'round';
    if (id === 'rain' || id === 'storm') {
      const m = id === 'storm' ? 1 : 0.6;
      g.strokeStyle = 'rgba(190,222,245,.55)'; g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < n * m; i++) { const d = this.drops[i], [x, y] = at(d, -0.35, 1.9); g.moveTo(x, y); g.lineTo(x - 3.5 * d.z, y + 13 * d.z); }
      g.stroke();
      g.strokeStyle = 'rgba(220,240,255,.35)';
      for (let i = 0; i < 26 * m; i++) { const q = (t * 1.7 + i * 0.37) % 1, s = Math.floor(t * 1.7 + i * 0.37); g.globalAlpha = 1 - q; g.beginPath(); g.ellipse(hash2(i, s, 1) * W, hash2(i, s, 2) * H, 5 * q, 2.4 * q, 0, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
      if (id === 'storm') {
        if (Math.random() < dt * 0.09) { this.flash = 1; this.onThunder?.(); }
        if (this.flash > 0) { g.fillStyle = `rgba(235,242,255,${this.flash * (low ? 0.12 : 0.42)})`; g.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - dt * 2.6); }
      }
    } else if (id === 'snow') {
      g.fillStyle = `rgba(226,238,250,${0.2 * p})`; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
      for (let i = 0; i < n; i++) { const d = this.drops[i], [x, y] = at(d, -0.14 + Math.sin(t * 0.4 + i) * 0.004, 0.24); g.globalAlpha = 0.5 + d.z * 0.5; g.beginPath(); g.arc(x + Math.sin(t + i) * 5, y, 1.1 + d.z * 1.7, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    } else if (id === 'sand' || id === 'wind') {
      if (id === 'sand') { g.fillStyle = `rgba(214,164,84,${0.33 * p})`; g.fillRect(0, 0, W, H); }
      g.strokeStyle = id === 'sand' ? 'rgba(242,206,140,.65)' : 'rgba(255,255,255,.4)'; g.lineWidth = id === 'sand' ? 1.3 : 1;
      g.beginPath();
      for (let i = 0; i < (id === 'sand' ? n : n * 0.16); i++) { const d = this.drops[i], [x, y] = at(d, 1.1, 0.1); const l = id === 'sand' ? 12 : 60; g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5 * d.z, y - 3, x + l * d.z, y + 1); }
      g.stroke();
    } else if (id === 'fog') {
      g.fillStyle = `rgba(222,230,234,${0.24 * p})`; g.fillRect(0, 0, W, H);
      for (let i = 0; i < (low ? 4 : 9); i++) { const d = this.drops[i], x = ((((d.x + t * 0.012 * (i % 2 ? 1 : -1)) % 1.4) + 1.4) % 1.4 - 0.2) * W, y = d.y * H, r = H * (0.3 + d.z * 0.25); const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(232,238,242,${0.36 * p})`); q.addColorStop(1, 'rgba(232,238,242,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    } else if (id === 'heat') {
      const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, `rgba(255,190,70,${0.24 * p})`); q.addColorStop(1, `rgba(255,120,40,${0.1 * p})`); g.fillStyle = q; g.fillRect(0, 0, W, H);
      g.strokeStyle = `rgba(255,240,200,${0.16 * p})`; g.lineWidth = 2;
      for (let i = 0; i < 9; i++) { const y = (i + 0.5) * (H / 9); g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + t * 2.4 + i) * 3); g.stroke(); }
    }
  }
}

import { useEffect, useRef, useState } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import { BUILDINGS } from '../../shared/data/buildings';
import { OBSTACLES } from '../../shared/data/obstacles';
import { REGIONS } from '../../shared/data/terrain';
import { poseAt } from '../../shared/map/geometry';
import type { GameMap } from '../../shared/map/types';
import { iconImage } from '../art/icons';
import { sound } from '../audio';
import { drawRoads, MAP_SCALE, mapCanvas, mapRoads, paintMap, sketchMap, type MapRoads } from '../game/mapPaint';
import type { Terrain } from '../game/terrain';
import type { GameStore } from '../session/store';
import { canvas, shade } from '../art/baker';
import { Badge, cx, Glyph, metres, ordinal, useGame } from './common';

let cached: { map: GameMap; c: HTMLCanvasElement; roads: MapRoads; work: Generator<boolean | void> | null; at: number } | null = null;
/** The painted island is shared by the minimap and the full map. */
function baseMap(map: GameMap, T: Terrain): NonNullable<typeof cached> {
  if (cached?.map !== map) { const c = mapCanvas(T); cached = { map, c, roads: mapRoads(map), work: paintMap(T, c), at: 0 }; }
  const now = performance.now();
  if (cached.work && now - cached.at > 8) {
    for (let k = 0; k < 14; k++) {
      const q = cached.work.next();
      if (q.done) { const [done, g] = canvas(cached.c.width, cached.c.height); g.drawImage(cached.c, 0, 0); cached.c = done; cached.work = null; break; }
      if (q.value || performance.now() - now > 13) break;
    }
    cached.at = performance.now();
  }
  return cached;
}
const glyphs = new Map<string, HTMLImageElement>();
for (const n of [...Object.keys(BUILDINGS), 'fighting', 'handshake', 'gift']) void iconImage(n, 'glyph', 48, n === 'fighting' || n === 'handshake' || n === 'gift' ? '#1b1a26' : '#fff4dc').then((i) => glyphs.set(n, i)).catch(() => undefined);

interface Mark { id: number; x: number; y: number; r: number }
interface Group { ids: number[]; x: number; y: number; w?: number }
/** Places in a honeycomb, from the middle outwards. */
const COMB: [number, number][] = Array.from({ length: 49 }, (_, k) => { const i = (k % 7) - 3, j = Math.floor(k / 7) - 3; return [i + (j % 2 ? 0.5 : 0), j * 0.866] as [number, number]; }).sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
interface View { x: number; y: number; k: number }
/** Marker positions on screen, exposed for the automated browser tests. */
export const markerProbe: { mini: () => Mark[]; full: () => Mark[] } = { mini: () => [], full: () => [] };

class MapPainter {
  view: View;
  lock = true;
  /** Until then the map stays put, so that the marker you are aiming at does not slide away. */
  hold = 0;
  marks: Mark[] = [];
  groups: Group[] = [];
  private smooth: { x: number; y: number }[] = [];
  constructor(private store: GameStore, private full: boolean) {
    const f = store.map.nodes[store.map.start];
    this.view = { x: f.x, y: f.y, k: full ? 0.2 : 0.42 };
  }
  fit(w: number, h: number): void { const M = this.store.map; this.view = { x: M.width / 2, y: M.height / 2, k: Math.min(w / (M.width + 100), h / (M.height + 60)) }; this.lock = false; }
  target(): number | null { const S = this.store; return S.mapFollow !== null && !S.watching ? S.mapFollow : S.watching ? S.follow ?? S.selected : S.me; }

  private stage: { c: HTMLCanvasElement; x: number; y: number; k: number; w: number; h: number; mark: string } | null = null;
  /**
   * The printed map with its roads around the current view, ready at screen size. Scaling the big map down is the most
   * expensive thing in the whole interface, so it happens only when the view leaves the prepared part or the zoom changes.
   */
  private backdrop(base: NonNullable<typeof cached>, w: number, h: number, dpr: number, hidden: boolean): NonNullable<MapPainter['stage']> {
    const V = this.view, M = this.store.map, more = this.full ? 1.3 : 1.7, W = Math.round(w * more), H = Math.round(h * more), mark = `${W}|${H}|${dpr}|${hidden}|${!!base.work}`, old = this.stage;
    if (old && old.k === V.k && old.mark === mark && V.x - w / 2 / V.k >= old.x && V.y - h / 2 / V.k >= old.y && V.x + w / 2 / V.k <= old.x + W / V.k && V.y + h / 2 / V.k <= old.y + H / V.k) return old;
    const c = old?.c ?? document.createElement('canvas'); if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d', { alpha: false })!, x = V.x - W / 2 / V.k, y = V.y - H / 2 / V.k;
    g.setTransform(dpr * V.k, 0, 0, dpr * V.k, -x * V.k * dpr, -y * V.k * dpr);
    // The sea of the printed map goes on beyond its edges.
    const sea = g.createLinearGradient(0, 0, 0, M.height); sea.addColorStop(0, '#2d7393'); sea.addColorStop(1, '#245f80'); g.fillStyle = sea; g.fillRect(x, y, W / V.k, H / V.k);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    // While the printed map is still being painted, the colours of the land stand in for it.
    if (base.work) sketchMap(g, this.store.terrain); else g.drawImage(base.c, 0, 0, base.c.width / MAP_SCALE, base.c.height / MAP_SCALE);
    drawRoads(g, base.roads, V.k, hidden);
    return (this.stage = { c, x, y, k: V.k, w: W, h: H, mark });
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, dt: number, time: number, hover: number | null): void {
    const S = this.store, M = S.map, V = this.view, t = this.target();
    if (this.lock && performance.now() > this.hold && t !== null && S.rows[t]) { const f = 1 - Math.exp(-dt * 6); V.x += (S.rows[t].x - V.x) * f; V.y += (S.rows[t].y - V.y) * f; }
    if (!this.full && this.lock) { const hx = w / 2 / V.k, hy = h / 2 / V.k; V.x = Math.max(hx - 80, Math.min(M.width - hx + 80, V.x)); V.y = Math.max(hy - 80, Math.min(M.height - hy + 80, V.y)); }
    const X = (x: number) => (x - V.x) * V.k + w / 2, Y = (y: number) => (y - V.y) * V.k + h / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const base = baseMap(M, S.terrain), st = this.backdrop(base, w, h, dpr, S.me === null);
    // Whole pixels, so that the copy stays sharp and costs nothing to scale.
    g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(st.c, Math.round(X(st.x) * dpr), Math.round(Y(st.y) * dpr)); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true;
    const show = (x: number, y: number, pad = 12) => X(x) > -pad && X(x) < w + pad && Y(y) > -pad && Y(y) < h + pad;
    const line = (e: number) => { const p = M.edges[e].pts; g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(X(p[i]), Y(p[i + 1])); else g.moveTo(X(p[i]), Y(p[i + 1])); g.stroke(); };
    const s = this.full ? 1.2 : 1;
    // Known hidden trails, closed roads and the chosen route
    g.lineCap = 'round';
    g.strokeStyle = '#7a4c12'; g.lineWidth = 2.4; g.setLineDash([4, 4]);
    for (const e of new Set([...(S.self?.known ?? []), ...(S.world?.trails.map((q) => q.edge) ?? [])])) line(e);
    g.setLineDash([]);
    const next = t !== null ? S.detail[t]?.next : null;
    if (t !== null && S.latest[t] && S.detail[t]?.finish == null) { g.strokeStyle = 'rgba(255,122,47,.95)'; g.lineWidth = 3.4; line(S.latest[t][5]); if (next != null) { g.setLineDash([6, 5]); line(next); g.setLineDash([]); } }
    for (const c of S.world?.closed ?? []) { g.strokeStyle = '#e5383b'; g.lineWidth = 3.6; line(c.edge); const p = poseAt(M.edges[c.edge], M.edges[c.edge].length / 2); this.cross(g, X(p.x), Y(p.y), 6 * s); }
    const names: [string, number, number][] = [];
    // Places
    for (const n of M.nodes) {
      if (!show(n.x, n.y, 60)) continue;
      const x = X(n.x), y = Y(n.y);
      if (n.kind === 'start' || n.kind === 'finish') { this.flag(g, x, y, n.kind === 'finish', s); continue; }
      if (n.checkpoint) {
        const r = 7 * s;
        g.fillStyle = '#1b1a26'; g.beginPath(); g.moveTo(x, y - r - 2); g.lineTo(x + r + 2, y); g.lineTo(x, y + r + 2); g.lineTo(x - r - 2, y); g.fill();
        g.fillStyle = '#fff4dc'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill();
        g.fillStyle = '#1b1a26'; g.font = `700 ${Math.round(8.5 * s)}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n.checkpoint), x, y + 0.5);
      } else { g.fillStyle = '#1b1a26'; g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); g.fillStyle = '#fff4dc'; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
      if (V.k > 0.3) n.buildings.forEach((b, i) => {
        const im = glyphs.get(b.type), bx = x + 13 * s + i * 15 * s, by = y - 13 * s;
        g.fillStyle = '#17483b'; g.strokeStyle = '#fff4dc'; g.lineWidth = 1; g.beginPath(); g.roundRect(bx - 7 * s, by - 7 * s, 14 * s, 14 * s, 3); g.fill(); g.stroke();
        if (im) g.drawImage(im, bx - 5 * s, by - 5 * s, 10 * s, 10 * s);
      });
      if (this.full && (n.checkpoint || V.k > 0.5)) names.push([n.name, x, y + 17 * s]);
    }
    // Labels never cover each other; zooming in makes room for the rest.
    g.font = '600 13px "Barlow Condensed", sans-serif';
    const taken: [number, number, number][] = [];
    for (const [t, x, y] of names) { const q = g.measureText(t).width / 2 + 3; if (taken.some((o) => Math.abs(o[0] - x) < o[2] + q && Math.abs(o[1] - y) < 15)) continue; taken.push([x, y, q]); this.label(g, t, x, y); }
    // Known obstacles, supply drops
    const scouted = new Set(S.self?.scouted ?? []);
    if (V.k > 0.16) for (const o of S.world?.obs ?? []) {
      if (o.cleared || !(o.seen || o.dyn || scouted.has(o.id))) continue;
      const p = poseAt(M.edges[o.edge], o.s);
      if (!show(p.x, p.y)) continue;
      const x = X(p.x), y = Y(p.y), r = 5.4 * s;
      g.fillStyle = '#1b1a26'; g.beginPath(); g.moveTo(x, y - r - 2); g.lineTo(x + r + 2, y + r); g.lineTo(x - r - 2, y + r); g.fill();
      g.fillStyle = OBSTACLES[o.type].cat === 'human' ? '#ffc42e' : '#ff9a4a'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y + r - 1); g.lineTo(x - r, y + r - 1); g.fill();
    }
    for (const p of S.world?.picks ?? []) if (p.drop) { const q = poseAt(M.edges[p.edge], p.s); if (show(q.x, q.y)) this.disc(g, X(q.x), Y(q.y), 8 * s, '#ffc42e', 'gift'); }
    for (const c of S.combats) if (show(c.x, c.y)) { const q = 1 + Math.sin(time * 0.008) * 0.14; this.disc(g, X(c.x) , Y(c.y) - 20 * s, 9 * s * q, '#ff5a4a', 'fighting'); }
    this.together(g, X, Y, s);
    this.racers(g, X, Y, w, h, dt, s, hover, t);
    this.instruments(g, w, h, s);
    if (S.ping) for (const o of [0, 0.5]) { const f = (time * 0.0009 + o) % 1; g.strokeStyle = `rgba(255,196,46,${1 - f})`; g.lineWidth = 3; g.beginPath(); g.arc(X(S.ping.x), Y(S.ping.y), 6 + f * 34, 0, 7); g.stroke(); }
  }
  /** The printed parts of the map: shade along the frame, a compass rose, the scale and the name of the region. */
  private instruments(g: CanvasRenderingContext2D, w: number, h: number, s: number): void {
    const V = this.view, r = 15 * s, x = this.full ? w - 40 : 24, y = this.full ? h - 44 : 24;
    if (!this.marks.some((m) => Math.hypot(m.x - x, m.y - y) < r + m.r + 5)) {
      g.save(); g.translate(x, y); g.fillStyle = 'rgba(22,51,45,.9)'; g.strokeStyle = 'rgba(255,244,220,.85)'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
      for (let k = 0; k < 8; k++) { const long = k % 2 === 0, L = r * (long ? 0.8 : 0.46); g.save(); g.rotate((k * Math.PI) / 4); for (const m of [-1, 1]) { g.fillStyle = k === 0 ? (m < 0 ? '#ff9a5c' : '#d8501c') : m < 0 ? '#fff4dc' : '#b9ab8c'; g.beginPath(); g.moveTo(0, -L); g.lineTo(m * r * (long ? 0.2 : 0.14), -r * 0.14); g.lineTo(0, 0); g.fill(); } g.restore(); }
      g.restore();
    }
    // Scale bar: the longest round distance that fits
    const most = (this.full ? 170 : 74) / V.k, unit = [2000, 1000, 500, 200, 100, 50, 20].find((u) => u <= most) ?? 20, L = unit * V.k, bx = w - L - 12, by = h - 10;
    g.fillStyle = 'rgba(16,34,30,.72)'; g.beginPath(); g.roundRect(bx - 6, by - 15, L + 12, 21, 5); g.fill();
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#fff4dc' : '#ff9a5c'; g.fillRect(bx + (L * k) / 4, by - 2, L / 4, 3.4); }
    g.fillStyle = '#fff4dc'; g.font = '700 10.5px "Barlow Condensed", sans-serif'; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(unit >= 1000 ? `${unit / 1000} km` : `${unit} m`, bx + L, by - 5);
    if (!this.full) {
      const name = REGIONS[this.store.terrain.regionAt(V.x, V.y)].name; g.font = '700 12px "Barlow Condensed", sans-serif'; g.textAlign = 'left';
      g.lineWidth = 3; g.strokeStyle = 'rgba(16,34,30,.8)'; g.lineJoin = 'round'; g.strokeText(name, bx + L - g.measureText(name).width, by - 21); g.fillText(name, bx + L - g.measureText(name).width, by - 21);
    }
  }
  private cross(g: CanvasRenderingContext2D, x: number, y: number, r: number): void { g.fillStyle = '#e5383b'; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - r * 0.7, y - 1.6, r * 1.4, 3.2); }
  private disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, icon: string): void { g.fillStyle = '#1b1a26'; g.beginPath(); g.arc(x, y, r + 1.6, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); const im = glyphs.get(icon); if (im) g.drawImage(im, x - r * 0.72, y - r * 0.72, r * 1.44, r * 1.44); }
  private label(g: CanvasRenderingContext2D, t: string, x: number, y: number): void { g.font = '600 13px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.4; g.strokeStyle = 'rgba(16,28,30,.85)'; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = '#fff4dc'; g.fillText(t, x, y); }
  private flag(g: CanvasRenderingContext2D, x: number, y: number, finish: boolean, s: number): void {
    g.fillStyle = '#1b1a26'; g.beginPath(); g.arc(x, y, 11 * s, 0, 7); g.fill(); g.fillStyle = finish ? '#ffc42e' : '#4fd07a'; g.beginPath(); g.arc(x, y, 9 * s, 0, 7); g.fill();
    g.fillStyle = '#1b1a26';
    if (finish) for (let i = 0; i < 9; i++) { if (i % 2 === 0) g.fillRect(x - 4.5 * s + (i % 3) * 3 * s, y - 4.5 * s + Math.floor(i / 3) * 3 * s, 3 * s, 3 * s); } else { g.beginPath(); g.moveTo(x - 3 * s, y - 5 * s); g.lineTo(x + 5 * s, y); g.lineTo(x - 3 * s, y + 5 * s); g.fill(); }
  }
  /** Lines between allies who travel together and icons where somebody is being helped. */
  private together(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, s: number): void {
    const S = this.store;
    S.detail.forEach((d, i) => {
      const a = S.rows[i];
      if (!a || d.finish !== null) return;
      for (const m of d.allies) if (m > i && S.rows[m] && S.detail[m]?.finish === null) { const b = S.rows[m]; if (Math.hypot(a.x - b.x, a.y - b.y) < 260) { g.strokeStyle = '#5fe0a0'; g.lineWidth = 2.6; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(a.x), Y(a.y)); g.lineTo(X(b.x), Y(b.y)); g.stroke(); g.setLineDash([]); } }
      if (a.act === 'helping') this.disc(g, X(a.x), Y(a.y) - 20 * s, 8 * s, '#5fe0a0', 'handshake');
    });
  }
  /** All fifteen markers. Racers in the same spot fan out around a group marker. */
  private racers(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, w: number, h: number, dt: number, s: number, hover: number | null, target: number | null): void {
    const S = this.store, R = 7.6 * s, left = S.rows.map((_, i) => i);
    this.groups = []; this.marks = [];
    const goal: { x: number; y: number }[] = [], packs: { ids: number[]; x: number; y: number }[] = [];
    while (left.length) {
      const a = left.shift()!, ax = X(S.rows[a].x), ay = Y(S.rows[a].y), ids = [a];
      for (let i = left.length - 1; i >= 0; i--) { const b = left[i]; if (Math.hypot(X(S.rows[b].x) - ax, Y(S.rows[b].y) - ay) < R * 1.5) { ids.push(b); left.splice(i, 1); } }
      packs.push({ ids, x: ids.reduce((q, i) => q + X(S.rows[i].x), 0) / ids.length, y: ids.reduce((q, i) => q + Y(S.rows[i].y), 0) / ids.length });
    }
    // Packs that would lie on top of each other become one.
    const wide = (n: number) => (n === 1 ? R : R * (0.75 + 1.05 * Math.sqrt(n)));
    for (let k = 0; k < packs.length; k++) for (let q = k + 1; q < packs.length; q++) {
      const a = packs[k], b = packs[q], na = a.ids.length, nb = b.ids.length;
      if (na + nb < 4 || Math.hypot(a.x - b.x, a.y - b.y) > (wide(na) + wide(nb)) * 0.86) continue;
      a.x = (a.x * na + b.x * nb) / (na + nb); a.y = (a.y * na + b.y * nb) / (na + nb); a.ids.push(...b.ids); packs.splice(q, 1); q = k;
    }
    for (const { ids, x: mx, y: my } of packs) {
      if (ids.length === 1) { goal[ids[0]] = { x: mx, y: my }; continue; }
      ids.sort((p, q) => p - q);
      // A pack closes up like honeycomb around the place where it runs.
      const comb = COMB.slice(0, ids.length), ux = comb.reduce((q, p) => q + p[0], 0) / ids.length, uy = comb.reduce((q, p) => q + p[1], 0) / ids.length;
      ids.forEach((i, k) => { goal[i] = { x: mx + (comb[k][0] - ux) * R * 2.14, y: my + (comb[k][1] - uy) * R * 2.14 }; });
      if (ids.length > 2) this.groups.push({ ids, x: mx, y: my });
    }
    // Racers outside the view wait at the border, so all fifteen stay in sight.
    // The buttons in the upper right corner must never cover a racer.
    const tools = this.full ? { w: 48, h: 170 } : { w: 36, h: 156 };
    const pad = R + 4, away = goal.map((p) => ({ ...p })), inside = (p: { x: number; y: number }) => { p.x = Math.max(pad, Math.min(w - pad, p.x)); p.y = Math.max(pad, Math.min(h - pad, p.y)); if (p.x > w - tools.w - R && p.y < tools.h + R) p.x = w - tools.w - R; };
    goal.forEach(inside);
    // Push neighbours apart so that every marker stays readable and clickable.
    for (let n = 0; n < 8; n++) for (let i = 0; i < goal.length; i++) for (let j = i + 1; j < goal.length; j++) {
      const dx = goal[j].x - goal[i].x, dy = goal[j].y - goal[i].y, d = Math.hypot(dx, dy) || 0.01, need = R * 2.1 - d;
      if (need > 0) { const ux = d > 0.02 ? dx / d : Math.cos(i + j), uy = d > 0.02 ? dy / d : Math.sin(i + j); goal[i].x -= (ux * need) / 2; goal[i].y -= (uy * need) / 2; goal[j].x += (ux * need) / 2; goal[j].y += (uy * need) / 2; }
      if (j === goal.length - 1) inside(goal[i]);
    }
    goal.forEach(inside);
    const f = 1 - Math.exp(-dt * 12);
    goal.forEach((p, i) => { const q = (this.smooth[i] ??= { ...p }); if (Math.hypot(q.x - p.x, q.y - p.y) > 90) { q.x = p.x; q.y = p.y; } else { q.x += (p.x - q.x) * f; q.y += (p.y - q.y) * f; } });
    // Each pack stands on one dark plate with a tab that tells how many they are.
    for (const p of this.groups) {
      const at = p.ids.map((i) => this.smooth[i]), top = at.reduce((q, b) => (b.y < q.y ? b : q)), plate = (o: number) => { g.beginPath(); for (const b of at) { g.moveTo(b.x + R + o, b.y); g.arc(b.x, b.y, R + o, 0, 7); } g.fill(); };
      g.fillStyle = 'rgba(255,244,220,.85)'; plate(5.4); g.fillStyle = '#16332d'; plate(4);
      const label = `${p.ids.length} racers`, W = 13 * s * 0.5 * label.length * 0.86 + 10, x = Math.max(W / 2 + 4, Math.min(w - W / 2 - 4, top.x)), up = top.y - R - 13 * s, y = up < 10 ? Math.max(...at.map((b) => b.y)) + R + 13 * s : up;
      g.fillStyle = '#16332d'; g.strokeStyle = 'rgba(255,244,220,.85)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(x - W / 2, y - 7.5 * s, W, 14 * s, 5); g.fill(); g.stroke();
      g.fillStyle = '#fff4dc'; g.font = `700 ${Math.round(11 * s)}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y); p.x = x; p.y = y; p.w = W / 2 + 2;
    }
    const packed = new Set(this.groups.flatMap((p) => p.ids));
    const order = S.rows.map((_, i) => i).sort((a, b) => (a === target || a === S.me ? 1 : 0) - (b === target || b === S.me ? 1 : 0) || S.rows[b].rank - S.rows[a].rank);
    for (const i of order) {
      const p = this.smooth[i], big = i === S.me || i === target || i === hover, r = big ? R * 1.24 : R;
      const x = p.x, y = p.y, far = away[i], out = far.x < 0 || far.y < 0 || far.x > w || far.y > h;
      this.marks.push({ id: i, x, y, r });
      if (out) { const a = Math.atan2(far.y - y, far.x - x); g.fillStyle = CHARACTERS[i].color; g.beginPath(); g.moveTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5)); g.lineTo(x + Math.cos(a + 0.8) * r, y + Math.sin(a + 0.8) * r); g.lineTo(x + Math.cos(a - 0.8) * r, y + Math.sin(a - 0.8) * r); g.fill(); }
      if (i === target || i === S.me) { g.strokeStyle = '#ff7a2f'; g.lineWidth = 2.6; g.beginPath(); g.arc(x, y, r + 3.4, 0, 7); g.stroke(); }
      g.globalAlpha = out ? 0.86 : 1;
      g.fillStyle = '#1b1a26'; g.beginPath(); g.arc(x, y, r + 1.4, 0, 7); g.fill();
      const col = CHARACTERS[i].color, row = S.rows[i], q = g.createLinearGradient(0, y - r, 0, y + r); q.addColorStop(0, shade(col, 0.3)); q.addColorStop(0.55, col); q.addColorStop(1, shade(col, -0.3));
      // A small beak shows where somebody is heading.
      if (!out && row.speed > 0.4 && !packed.has(i)) { const a = row.head; for (const [o, c] of [[6.4, '#1b1a26'], [4.4, '#fff4dc']] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + Math.cos(a) * (r + o), y + Math.sin(a) * (r + o)); g.lineTo(x + Math.cos(a + 0.62) * (r + 0.4), y + Math.sin(a + 0.62) * (r + 0.4)); g.lineTo(x + Math.cos(a - 0.62) * (r + 0.4), y + Math.sin(a - 0.62) * (r + 0.4)); g.fill(); } }
      g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r - 1.1, 3.5, 5.6); g.stroke();
      g.font = `700 ${Math.round(r * 1.32)}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2.6; g.strokeStyle = 'rgba(20,18,30,.8)'; g.lineJoin = 'round'; g.strokeText(String(i + 1), x, y + 0.6); g.fillStyle = '#fff'; g.fillText(String(i + 1), x, y + 0.6);
      g.globalAlpha = 1;
    }
  }
}

function MapCanvas({ full }: { full: boolean }) {
  const S = useGame('ui');
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), painter = useRef<MapPainter | null>(null);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ ids: number[]; x: number; y: number } | null>(null);
  const [locked, setLocked] = useState(!full);
  const hoverId = useRef<number | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const click = useRef<{ id: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  // Somebody asked to follow a racer: hold on to them even when the map was dragged away before.
  useEffect(() => { if (S.mapAt && painter.current) { painter.current.lock = true; painter.current.hold = 0; painter.current.view.k = Math.max(painter.current.view.k, 0.42); setLocked(true); } }, [S.mapAt, S]);
  useEffect(() => () => clearTimeout(click.current?.timer), []);

  useEffect(() => {
    const P = (painter.current = new MapPainter(S, full));
    const el = box.current!, c = cv.current!, g = c.getContext('2d')!;
    let raf = 0, last = performance.now(), fitted = !full;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // The small map needs fewer updates than the game view.
      if (now - last < (full ? 22 : 45)) return;
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h || !S.rows.length) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      size.current = { w, h };
      if (!fitted) { fitted = true; P.fit(w, h); if (S.ping) { P.view.x = S.ping.x; P.view.y = S.ping.y; P.view.k = Math.max(P.view.k, 0.5); } }
      P.draw(g, w, h, dpr, Math.min(0.2, (now - last) / 1000), now, hoverId.current);
      last = now;
    };
    raf = requestAnimationFrame(frame);
    const probe = () => { const b = c.getBoundingClientRect(); return P.marks.map((m) => ({ ...m, x: m.x + b.left, y: m.y + b.top })); };
    markerProbe[full ? 'full' : 'mini'] = probe;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = c.getBoundingClientRect(), mx = e.clientX - b.left - size.current.w / 2, my = e.clientY - b.top - size.current.h / 2, V = P.view;
      const k = Math.max(0.055, Math.min(2.4, V.k * Math.exp(-e.deltaY * 0.0014)));
      if (!P.lock) { V.x += mx / V.k - mx / k; V.y += my / V.k - my / k; }
      if (k !== V.k) sound.play('ui/map-zoom'); V.k = k; setMenu(null);
    };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); c.removeEventListener('wheel', wheel); };
  }, [S, full]);

  const at = (e: { clientX: number; clientY: number }) => { const b = cv.current!.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const hit = (x: number, y: number) => { const P = painter.current!; let best: Mark | null = null, d = 99; for (const m of P.marks) { const q = Math.hypot(m.x - x, m.y - y); if (q < m.r + 2.5 && q < d) { d = q; best = m; } } return best; };
  const free = () => { painter.current!.lock = false; setLocked(false); };
  /** One click opens the status screen, a second one right after it centres the map on the racer and follows them. */
  const press = (id: number) => {
    const first = click.current;
    if (first) clearTimeout(first.timer);
    if (first?.id === id) { click.current = null; sound.play('ui/confirm'); S.trackOnMap(id); return; }
    sound.play('ui/racer-select');
    click.current = { id, timer: setTimeout(() => { click.current = null; S.select(id); }, 230) };
  };
  const zoom = (f: number) => { const V = painter.current!.view; V.k = Math.max(0.055, Math.min(2.4, V.k * f)); sound.play('ui/map-zoom'); };
  return (
    <div className="map-box" ref={box}>
      <canvas
        ref={cv} data-testid={full ? 'fullmap' : 'minimap'} aria-label="Island map with all racers"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          const p = at(e), d = drag.current;
          painter.current!.hold = performance.now() + 4000;
          if (d) { if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) { d.moved = true; free(); setMenu(null); setHover(null); } if (d.moved) { const V = painter.current!.view; V.x -= (e.clientX - d.x) / V.k; V.y -= (e.clientY - d.y) / V.k; d.x = e.clientX; d.y = e.clientY; } return; }
          const m = hit(p.x, p.y);
          if (m && m.id !== hoverId.current) sound.play('ui/hover');
          hoverId.current = m?.id ?? null;
          setHover(m ? { id: m.id, x: p.x, y: p.y } : null);
          e.currentTarget.style.cursor = m || painter.current!.groups.some((q) => Math.abs(q.x - p.x) < (q.w ?? 11) && Math.abs(q.y - p.y) < 10) ? 'pointer' : 'grab';
        }}
        onPointerLeave={() => { painter.current!.hold = 0; hoverId.current = null; setHover(null); }}
        onPointerUp={(e) => {
          const d = drag.current; drag.current = null;
          if (!d || d.moved) return;
          const p = at(e), P = painter.current!, G = P.groups.find((q) => Math.abs(q.x - p.x) < (q.w ?? 11) && Math.abs(q.y - p.y) < 10), m = hit(p.x, p.y);
          if (G && !m) { sound.play('ui/map-select'); setMenu({ ids: G.ids, x: p.x, y: p.y }); return; }
          setMenu(null);
          if (!m) return;
          // Markers that still cover each other are offered as a list.
          const close = P.marks.filter((q) => q.id !== m.id && Math.hypot(q.x - m.x, q.y - m.y) < 5);
          if (close.length) setMenu({ ids: [m.id, ...close.map((q) => q.id)], x: p.x, y: p.y }); else press(m.id);
        }}
        onDoubleClick={(e) => { const p = at(e), V = painter.current!.view; if (hit(p.x, p.y) || S.mapAt > performance.now() - 600) return; free(); V.x += (p.x - size.current.w / 2) / V.k; V.y += (p.y - size.current.h / 2) / V.k; V.k = Math.min(2.4, V.k * 1.35); sound.play('ui/map-select'); }}
      />
      {hover && !menu && <MapTip id={hover.id} x={hover.x} y={hover.y} w={size.current.w} />}
      {menu && <ul className="map-menu" style={{ left: Math.min(menu.x, size.current.w - 130), top: Math.min(menu.y, Math.max(4, size.current.h - menu.ids.length * 26 - 10)) }}>{menu.ids.map((i) => <li key={i}><button onClick={() => { setMenu(null); S.select(i); }}><Badge id={i} size={20} /> {S.detail[i]?.name}</button></li>)}</ul>}
      {S.mapFollow !== null && !S.watching && <button className="map-on" onClick={() => S.trackOnMap(S.me)} title="Return to your racer"><Badge id={S.mapFollow} size={18} number={false} />Following {S.detail[S.mapFollow]?.name}<Glyph name="close" size={12} /></button>}
      <div className="map-tools">
        <button className="icon-btn sm" onClick={() => zoom(1.35)} title="Zoom in" aria-label="Zoom in"><Glyph name="plus" size={14} /></button>
        <button className="icon-btn sm" onClick={() => zoom(1 / 1.35)} title="Zoom out" aria-label="Zoom out"><Glyph name="minus" size={14} /></button>
        <button className={cx('icon-btn sm', locked && (S.watching || S.mapFollow === null) && 'on')} onClick={() => { const P = painter.current!; if (S.mapFollow !== null) S.ui({ mapFollow: null }); P.lock = true; setLocked(true); if (full) P.view.k = Math.max(P.view.k, 0.42); }} title={S.watching ? 'Follow the selected racer' : 'Return to your racer'} aria-label="Follow racer on map"><Glyph name="target" size={14} /></button>
        <button className="icon-btn sm" onClick={() => { painter.current!.fit(size.current.w, size.current.h); setLocked(false); }} title="Show the whole island" aria-label="Show the whole island"><Glyph name="mapicon" size={14} /></button>
        {!full && <button className="icon-btn sm" onClick={() => S.ui({ fullMap: true })} title="Full map (M)" aria-label="Open the full map"><Glyph name="expand" size={14} /></button>}
      </div>
    </div>
  );
}
function MapTip({ id, x, y, w }: { id: number; x: number; y: number; w: number }) {
  const S = useGame('fast', 'detail');
  const d = S.detail[id], f = S.latest[id];
  if (!d || !f) return null;
  return <div className="map-tip" style={{ left: Math.min(x + 12, w - 168), top: Math.max(4, y - 62) }}><b>{ordinal(f[11])} {d.name}</b><span>{d.label}</span><span>Energy {Math.round(f[8])}, {metres(f[13])} to go</span></div>;
}

export function MiniMap() { return <section className="panel minimap" aria-label="Live minimap"><MapCanvas full={false} /></section>; }

export function FullMap() {
  const S = useGame('ui');
  return (
    <section className="panel fullmap" role="dialog" aria-label="Full map of Valdoria">
      <header className="window-h"><Glyph name="mapicon" size={20} /><h2>Valdoria</h2>
        <div className="legend"><span><i className="lg cp" />Checkpoint</span><span><i className="lg ob" />Known obstacle</span><span><i className="lg cl" />Closed road</span><span><i className="lg fi" />Fight</span><span><i className="lg al" />Allies together</span><span><i className="lg tr" />Hidden trail</span></div>
        <button className="icon-btn" onClick={() => S.ui({ fullMap: false, ping: null })} aria-label="Close map" title="Close (M or Esc)"><Glyph name="close" size={18} /></button></header>
      <MapCanvas full />
    </section>
  );
}

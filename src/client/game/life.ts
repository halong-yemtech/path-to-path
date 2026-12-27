import type Phaser from 'phaser';
import type { Look } from '../../shared/data/characters';
import type { RegionId, TerrainId } from '../../shared/data/terrain';
import { worldPos } from '../../shared/map/geometry';
import { hash2 } from '../../shared/rng';
import { darkness } from '../../shared/sim/formulas';
import { bakeBeast, BEAST_CELL, BEAST_FOOT, BEAST_FRAMES, type Beast } from '../art/animals';
import { DIRS, FOOT, POSE_FRAMES, SPRITE_SCALE, type Pose } from '../art/character';
import { hoarding, flag, type Prop } from '../art/props';
import type { GameStore } from '../session/store';
import { joint } from './groundPaint';
import { canvasTexture } from './tex';
import { PX } from './terrain';

/**
 * Everything on the island that is not part of the race: spectators, checkpoint flags, animals that keep out of
 * the way, leaves, butterflies and fireflies, and the tracks that feet and tyres leave behind.
 */
type Img = Phaser.GameObjects.Image;
type View = Phaser.Geom.Rectangle;
type Sheet = (who: number, pose: Pose, dir: number) => string | null;
type Put = (key: string, p: Prop, x: number, y: number) => Img;
const pick = <T,>(l: readonly T[], v: number): T => l[Math.min(l.length - 1, Math.floor(v * l.length))];

const TOPS = ['#e2574c', '#3f8fd0', '#f2b13c', '#5aa85a', '#a66ad0', '#f4efe2', '#2f9d94', '#e88bb0', '#4a5a78', '#d9743a'], HAIRS = ['#2a1c14', '#6b3a22', '#c99a4a', '#141216', '#a8a29a', '#b5442a'], SKINS = ['#f1c9a5', '#c98f62', '#8d5a3b', '#e2aa7d', '#5f3b28'], CUTS: Look['hairStyle'][] = ['short', 'bob', 'cap', 'pony', 'curly', 'buzz', 'long', 'wavy', 'explorer', 'bun'];
/** Spectators; they are numbered from 200 so the scene can tell them from racers and bandits. */
export const FANS: Look[] = Array.from({ length: 12 }, (_, i) => ({
  skin: pick(SKINS, hash2(i, 1)), hair: pick(HAIRS, hash2(i, 2)), hairStyle: CUTS[i % CUTS.length], top: TOPS[(i * 3) % TOPS.length], top2: TOPS[(i * 3 + 4) % TOPS.length], legs: pick(['#33405c', '#5b4a3a', '#2e2f3a', '#7a6a50', '#46604a'], hash2(i, 4)), shoes: pick(['#f4f4f4', '#3a2a24', '#c9553a'], hash2(i, 5)), accessory: pick(['cross', 'glasses', 'shades', 'case', 'pack'] as const, hash2(i, 6)), build: 0.88 + hash2(i, 7) * 0.26,
}));

interface Fan { img: Img; shade: Img; who: number; dir: number; wild: number; phase: number }
export class Dressing {
  private fans: Fan[] = [];
  private flags: { img: Img; phase: number }[] = [];
  constructor(private scene: Phaser.Scene, private store: GameStore, private sheet: Sheet, put: Put) {
    const M = store.map, st = M.nodes[M.start], first = M.edges[st.out[0]], fin = M.nodes[M.finish], last = M.edges[fin.in[0]];
    const boards: [string, string][] = [['WILD RACE', '#e8522a'], ['VALDORIA', '#2a7d8f'], ['GO! GO! GO!', '#8a4bb0'], ['ISLAND RADIO', '#3f8a52'], ['LIGHTHOUSE CUP', '#c98a1e']];
    const line = (e: typeof first, from: number, to: number, crowd: number) => {
      for (let s = from, i = 0; s < to; s += 8.4, i++) for (const side of [-1, 1]) {
        const p = worldPos(e, s, side * (e.half + 1.7)); if (store.terrain.roadGap(p.x, p.y, e.id) < 2 || store.terrain.wet(p.x, p.y, 1)) continue;
        const [t, c] = boards[(i + (side > 0 ? 2 : 0)) % boards.length]; put(`board-${t}`, boardOf(t, c), p.x, p.y);
        for (let k = 0; k < 5; k++) { const h = hash2(i * 7 + k, side + 5, e.id); if (h > crowd) continue; const q = worldPos(e, s - 3.6 + k * 1.75 + h, side * (e.half + 3.2 + hash2(k, i, 9) * 2.8)); if (!store.terrain.wet(q.x, q.y, 0.5)) this.fan(q.x, q.y, side < 0 ? 4 : 12, h); }
      }
    };
    line(first, 24, Math.min(160, first.length - 30), 0.82); line(last, Math.max(30, last.length - 74), last.length - 14, 0.8);
    for (let k = 0; k < 16; k++) { const a = -2.7 + k * 0.34; if (a > -1.4 && a < -0.5) continue; const x = fin.x + Math.cos(a) * (14 + hash2(k, 3) * 4), y = fin.y + Math.sin(a) * (11 + hash2(k, 4) * 3); if (store.terrain.roadGap(x, y) > 1.5 && !store.terrain.wet(x, y, 1)) this.fan(x, y, ((Math.round(((a + Math.PI) / 6.283) * DIRS) % DIRS) + DIRS) % DIRS, hash2(k, 8)); }
    for (const n of M.nodes) {
      if (!n.checkpoint) continue;
      const j = joint(store.terrain, n), c = pick(['#e8522a', '#2a7d8f', '#c98a1e', '#8a4bb0', '#3f8a52'], (n.checkpoint * 0.2) % 1);
      for (const a of j.gaps.slice(0, 2)) { const x = n.x + Math.cos(a) * (j.reach * 0.78), y = n.y + Math.sin(a) * (j.reach * 0.7); this.flags.push({ img: put(`flag-${n.checkpoint}`, flagOf(n.checkpoint, c), x, y), phase: n.id + a }); if (hash2(n.id, 77) < 0.55) for (let k = 0; k < 3; k++) { const fx = x + 2.4 + k * 1.7, fy = y - 1 + hash2(k, n.id) * 3; if (store.terrain.roadGap(fx, fy) > 1 && !store.terrain.wet(fx, fy, 1)) this.fan(fx, fy, a < 0 ? 4 : 12, hash2(k, n.id, 3)); } }
    }
  }
  private fan(x: number, y: number, dir: number, h: number): void {
    const s = this.scene, k = SPRITE_SCALE * (0.9 + h * 0.12);
    this.fans.push({ img: s.add.image(x * PX, y * PX, 'shadow').setOrigin(0.5, FOOT).setScale(k).setDepth(y * PX).setVisible(false), shade: s.add.image(x * PX, y * PX, 'shadow').setDepth(y * PX - 2).setAlpha(0.8), who: 200 + Math.floor(hash2(Math.round(x * 3), Math.round(y * 3), 4) * FANS.length), dir, wild: h, phase: h * 97 });
  }
  update(v: View, time: number, near: boolean): void {
    for (const f of this.fans) {
      const on = near && f.img.x > v.x - 80 && f.img.x < v.right + 80 && f.img.y > v.y - 40 && f.img.y < v.bottom + 120;
      if (!on) { f.img.setVisible(false); f.shade.setVisible(false); continue; }
      // Some wave all the time, others only when somebody comes past.
      const close = this.store.rows.some((r) => Math.abs(r.x * PX - f.img.x) < 420 && Math.abs(r.y * PX - f.img.y) < 300), pose: Pose = close && f.wild < 0.62 ? 'cheer' : 'idle', key = this.sheet(f.who, pose, f.dir);
      if (!key) continue;
      f.img.setVisible(true).setTexture(key, Math.floor(time / (pose === 'cheer' ? 74 : 190) + f.phase) % POSE_FRAMES[pose]); f.shade.setVisible(true);
    }
    for (const f of this.flags) f.img.setScale(f.img.scaleY * (0.93 + Math.sin(time * 0.0031 + f.phase) * 0.07), f.img.scaleY).setRotation(Math.sin(time * 0.0017 + f.phase) * 0.03);
  }
}
const boardsMade = new Map<string, Prop>(), boardOf = (t: string, c: string) => { let p = boardsMade.get(t); if (!p) boardsMade.set(t, (p = hoarding(t, c))); return p; };
const flagsMade = new Map<number, Prop>(), flagOf = (n: number, c: string) => { let p = flagsMade.get(n); if (!p) flagsMade.set(n, (p = flag(n, c))); return p; };

// --- Animals ---------------------------------------------------------------------------------
const HERDS: Partial<Record<RegionId, [number, [Beast, number][]]>> = {
  forest: [0.34, [['deer', 2], ['rabbit', 3], ['fox', 1]]], jungle: [0.2, [['boar', 2]]], valley: [0.36, [['deer', 2], ['rabbit', 3], ['sheep', 3]]], village: [0.3, [['sheep', 3], ['rabbit', 2], ['cow', 2]]], farmland: [0.5, [['sheep', 4], ['cow', 3]]],
  plains: [0.4, [['deer', 3], ['cow', 2], ['fox', 1]]], mountain: [0.36, [['goat', 3]]], snow: [0.24, [['fox', 1], ['deer', 2]]], desert: [0.26, [['camel', 2]]], canyon: [0.18, [['goat', 2]]], swamp: [0.18, [['boar', 2]]],
};
interface Animal { img: Img; shade: Img; kind: Beast; x: number; y: number; hx: number; hy: number; tx: number; ty: number; wait: number; run: number; right: boolean; f: number; size: number }
const SIZE: Partial<Record<Beast, number>> = { camel: 0.74, cow: 0.62, deer: 0.6, rabbit: 0.52 };
export class Wildlife {
  private herds = new Map<string, Animal[]>();
  constructor(private scene: Phaser.Scene, private store: GameStore) {}
  private strip(kind: Beast, right: boolean): string {
    const key = `beast-${kind}-${right ? 'r' : 'l'}`;
    if (!this.scene.textures.exists(key)) { const t = canvasTexture(this.scene, key, bakeBeast(kind, right ? 0.32 : 2.8)); for (let f = 0; f < BEAST_FRAMES; f++) t.add(f, 0, f * BEAST_CELL, 0, BEAST_CELL, BEAST_CELL); }
    return key;
  }
  private settle(i: number, j: number): Animal[] {
    const T = this.store.terrain, C = 46, x = (i + 0.2 + hash2(i, j, 301) * 0.6) * C, y = (j + 0.2 + hash2(i, j, 302) * 0.6) * C, M = this.store.map;
    if (x < 10 || y < 10 || x > M.width - 10 || y > M.height - 10) return [];
    const h = HERDS[T.regionAt(x, y)]; if (!h || hash2(i, j, 303) > h[0] || !this.free(x, y, 5)) return [];
    const [kind, most] = pick(h[1], hash2(i, j, 304));
    return Array.from({ length: 1 + Math.floor(hash2(i, j, 305) * most) }, (_, k) => {
      const a = k * 2.4, ax = x + Math.cos(a) * k * 2.2, ay = y + Math.sin(a) * k * 1.8, s = (SIZE[kind] ?? 0.56) * (k === 2 ? 0.72 : 0.95 + hash2(i, k, 306) * 0.12);
      return { img: this.scene.add.image(0, 0, this.strip(kind, true), 6).setOrigin(0.5, BEAST_FOOT).setScale(s), shade: this.scene.add.image(0, 0, 'shadow').setScale(kind === 'rabbit' ? 0.5 : 1.15 * s * 1.7, 0.9), kind, x: ax, y: ay, hx: x, hy: y, tx: ax, ty: ay, wait: 2 + hash2(i, k, 307) * 5, run: 0, right: hash2(i, k, 308) > 0.5, f: k * 3, size: s };
    });
  }
  private free(x: number, y: number, room: number): boolean { const T = this.store.terrain; return T.roadGap(x, y) > room && !T.wet(x, y, 2) && !T.yard(x, y, 2); }
  update(v: View, dt: number, near: boolean): void {
    const C = 46 * PX, want = new Set<string>();
    if (near) for (let j = Math.floor(v.y / C) - 1; j <= Math.floor(v.bottom / C) + 1; j++) for (let i = Math.floor(v.x / C) - 1; i <= Math.floor(v.right / C) + 1; i++) { const k = `${i}|${j}`; want.add(k); if (!this.herds.has(k)) this.herds.set(k, this.settle(i, j)); }
    for (const [k, l] of this.herds) if (!want.has(k)) { l.forEach((a) => { a.img.destroy(); a.shade.destroy(); }); this.herds.delete(k); }
    for (const l of this.herds.values()) for (const a of l) {
      a.wait -= dt; a.run = Math.max(0, a.run - dt);
      // Anybody closer than nine metres sends them off, away from the noise.
      for (const r of this.store.rows) { const dx = a.x - r.x, dy = a.y - r.y, d = Math.hypot(dx, dy); if (d < 9 && a.run <= 0) { const nx = a.x + (dx / (d || 1)) * 12, ny = a.y + (dy / (d || 1)) * 9; if (this.free(nx, ny, 1)) { a.tx = nx; a.ty = ny; a.run = 2.4; a.wait = 5; } } }
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), speed = a.run > 0 ? 6.5 : 0.8;
      if (d > 0.3) { a.x += (dx / d) * speed * dt; a.y += (dy / d) * speed * dt; if (Math.abs(dx) > 0.2) a.right = dx > 0; a.f += dt * (a.run > 0 ? 15 : 5); }
      else if (a.wait <= 0) { a.wait = 3 + Math.random() * 7; const nx = a.hx + (Math.random() - 0.5) * 12, ny = a.hy + (Math.random() - 0.5) * 8; if (this.free(nx, ny, 2.5)) { a.tx = nx; a.ty = ny; } }
      const hop = (a.kind === 'rabbit' || a.run > 0) && d > 0.3 ? Math.abs(Math.sin(a.f * 0.9)) * (a.kind === 'rabbit' ? 5 : 3) : 0;
      a.img.setTexture(this.strip(a.kind, a.right), d > 0.3 ? Math.floor(a.f) % 6 : a.wait % 4 < 2.8 ? 6 : 0).setPosition(a.x * PX, a.y * PX - hop).setDepth(a.y * PX); a.shade.setPosition(a.x * PX + 5, a.y * PX + 1).setDepth(a.y * PX - 2);
    }
  }
}

// --- Things in the air --------------------------------------------------------------------------
type Mote = 'leaf' | 'butterfly' | 'firefly' | 'seed' | 'dust' | 'flake';
interface Air { img: Img; kind: Mote; x: number; y: number; z: number; age: number; life: number; phase: number }
const AIR: Partial<Record<RegionId, [Mote, number[]]>> = {
  forest: ['leaf', [0x8fbf4a, 0xd9b54a, 0xc97f3a]], jungle: ['butterfly', [0x4ad0e8, 0xffd34a]], valley: ['butterfly', [0xffffff, 0xf7a24a]], village: ['butterfly', [0xffe07a, 0xff9ac0]], farmland: ['seed', [0xfff6d8]], plains: ['seed', [0xfff0c0]], start: ['seed', [0xffffff]], coast: ['seed', [0xffffff]],
  desert: ['dust', [0xf0d29a]], canyon: ['dust', [0xe8a070]], highway: ['leaf', [0xd9b54a]], swamp: ['firefly', [0xc8f070]], city: ['leaf', [0xf0a8c0]], snow: ['flake', [0xffffff]], mountain: ['dust', [0xd8d8d0]],
};
export class Breeze {
  private all: Air[] = [];
  constructor(private scene: Phaser.Scene, private store: GameStore, n = 34) { for (let i = 0; i < n; i++) this.all.push({ img: scene.add.image(-9999, 0, 'leaf').setVisible(false), kind: 'leaf', x: 0, y: 0, z: 0, age: 99, life: 0, phase: i * 1.7 }); }
  update(v: View, dt: number, time: number, near: boolean, calm: boolean): void {
    const night = darkness(this.store.t) > 0.5, gust = Math.sin(time * 0.0004) * 0.6 + 1;
    for (const a of this.all) {
      a.age += dt;
      if (a.age > a.life || a.x * PX < v.x - 160 || a.x * PX > v.right + 160) {
        a.x = (v.x + Math.random() * v.width) / PX; a.y = (v.y + Math.random() * v.height) / PX; a.age = 0; a.life = 5 + Math.random() * 8; a.z = 1 + Math.random() * 4;
        const r = this.store.terrain.regionAt(a.x, a.y), q = night && r !== 'snow' && r !== 'desert' && r !== 'city' ? (['firefly', [0xf4f08a]] as [Mote, number[]]) : AIR[r]; if (!q) { a.life = 0.5; a.img.setVisible(false); continue; }
        a.kind = q[0]; a.img.setTexture(a.kind === 'firefly' ? 'glow' : a.kind === 'dust' || a.kind === 'flake' ? 'puff' : a.kind).setTint(q[1][Math.floor(Math.random() * q[1].length)]).setDepth(8.9e6);
      }
      const f = Math.sin((a.age / a.life) * Math.PI), t = time * 0.001 + a.phase;
      if (a.kind === 'leaf') { a.x += dt * (0.9 + Math.sin(t * 1.3) * 0.8) * gust; a.y += dt * 0.55; a.z = Math.max(0, a.z - dt * 0.4); a.img.setRotation(t * 1.6).setScale(0.62, 0.62 * Math.cos(t * 2.4)); }
      else if (a.kind === 'butterfly') { a.x += dt * Math.sin(t * 0.7) * 1.5; a.y += dt * Math.cos(t * 0.9) * 1; a.z = 1.4 + Math.sin(t * 2.3) * 0.7; a.img.setRotation(Math.sin(t) * 0.4).setScale(0.55 * Math.abs(Math.cos(t * 11)) + 0.08, 0.55); }
      else if (a.kind === 'firefly') { a.x += dt * Math.sin(t * 0.6) * 0.8; a.y += dt * Math.cos(t * 0.8) * 0.6; a.img.setScale(0.12 + Math.max(0, Math.sin(t * 2.2)) * 0.12); }
      else { a.x += dt * (a.kind === 'dust' ? 2.6 : 0.8) * gust; a.y += dt * (a.kind === 'flake' ? 0.8 : 0.1); a.img.setRotation(t * 0.4).setScale(a.kind === 'seed' ? 0.5 : a.kind === 'flake' ? 0.16 : 0.5); }
      const show = near && (calm || a.kind === 'firefly');
      a.img.setVisible(show).setPosition(a.x * PX, (a.y - a.z) * PX).setAlpha(f * (a.kind === 'dust' ? 0.16 : a.kind === 'firefly' ? Math.max(0, Math.sin(t * 2.2)) : 0.92));
    }
  }
}

// --- Tracks -------------------------------------------------------------------------------------
const SOFT: Partial<Record<TerrainId, [number, number]>> = { sand: [0x8a6530, 0.42], snow: [0x5f86ac, 0.5], dirt: [0x5b3b1e, 0.3], swamp: [0x2f2a1a, 0.4], grass: [0x2f4a1c, 0.26], rocky: [0x55524c, 0.22], asphalt: [0x14151c, 0.1] };
/** A ring of prints: the oldest one is lifted and set down again as the newest. */
export class Tracks {
  private ring: { img: Img; born: number; a: number }[] = [];
  private at = 0;
  private last = new Map<number, [number, number, number]>();
  constructor(scene: Phaser.Scene, n = 260) { for (let i = 0; i < n; i++) this.ring.push({ img: scene.add.image(-9999, 0, 'foot').setDepth(-6.4e6).setVisible(false), born: -1e9, a: 0 }); }
  step(who: number, x: number, y: number, ang: number, terrain: TerrainId, wheels: boolean, time: number): void {
    const s = SOFT[terrain]; if (!s || (!wheels && terrain === 'asphalt')) return;
    const l = this.last.get(who) ?? [x, y, 1], d = Math.hypot(x - l[0], y - l[1]); if (d < (wheels ? 15 : 17)) return; this.last.set(who, [x, y, -l[2]]); if (d > 90) return;
    const put = (off: number) => { const q = this.ring[this.at]; this.at = (this.at + 1) % this.ring.length; q.born = time; q.a = s[1]; q.img.setTexture(wheels ? 'tyre' : 'foot').setPosition(x - Math.sin(ang) * off, y + Math.cos(ang) * off * 0.7).setRotation(ang).setScale(wheels ? 1 : 0.62, wheels ? 0.8 : 0.5 * l[2]).setTint(s[0]).setAlpha(s[1]).setVisible(true); };
    if (wheels) { put(-9); put(9); } else put(l[2] * 4);
  }
  update(time: number): void { for (const q of this.ring) { if (!q.img.visible) continue; const f = 1 - (time - q.born) / 16000; if (f <= 0) q.img.setVisible(false); else if (f < 0.5) q.img.setAlpha(q.a * f * 2); } }
}

import Phaser from 'phaser';
import { HAZARDS } from '../../shared/data/challenges';
import { JOURNEY } from '../../shared/data/encounters';
import { ITEMS, RARITY_ORDER, RARITY_COLOR } from '../../shared/data/items';
import { faceIndex } from '../../shared/data/npcs';
import { STASHES } from '../../shared/data/roadside';
import { poseAt, worldPos } from '../../shared/map/geometry';
import { AIR } from '../../shared/sim/journey/move';
import type { WorldView } from '../../shared/sim/view';
import { DIRS, FOOT, POSE_FRAMES, SPRITE_SCALE, type Pose } from '../art/character';
import type { Prop } from '../art/paint';
import { hurdleProp, LIES_FLAT, meetProp, stashProp } from '../art/roadside';
import type { GameStore } from '../session/store';
import { PX } from './terrain';
import { canvasTexture } from './tex';

type Img = Phaser.GameObjects.Image;
type View = Phaser.Geom.Rectangle;
/** Everybody at the roadside has a number from here on in `sheet`, see `faceIndex`. */
export const FOLK = 1000;
const TOP = 9e6, FLAT_DEPTH = -5e6;
const hex = (c: string) => parseInt(c.slice(1), 16);
/** Things shown only while the view is close to them, because there are hundreds of them on the island. */
interface Thing { id: number; x: number; y: number; make: () => Shown; on: Shown | null; gone?: boolean }
interface Shown { parts: Img[]; step?: (time: number, dt: number) => void }
interface Label { box: Phaser.GameObjects.Container; name: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text; bg: Phaser.GameObjects.Graphics; key: string }

/** People, finds, hurdles and dangers of the road, drawn into the world. */
export class JourneyLayer {
  private meets = new Map<number, Thing>();
  private stashes = new Map<number, Thing>();
  private hurdles = new Map<number, Thing>();
  private state = new Map<number, WorldView['meets'][number]>();
  private open = new Map<number, boolean>();
  private labels: Label[] = [];
  private hops: { at: number; was: boolean }[] = [];
  private danger: Img[] = [];
  private dangerKey = '';
  private spotKey = '';
  private twinkle: Phaser.GameObjects.Particles.ParticleEmitter;
  private twinkleAt = 0;

  constructor(private scene: Phaser.Scene, private store: GameStore, private sheet: (who: number, pose: Pose, dir: number) => string | null) {
    this.twinkle = scene.add.particles(0, 0, 'glow', { lifespan: { min: 600, max: 1100 }, speedY: { min: -46, max: -18 }, speedX: { min: -9, max: 9 }, scale: { start: 0.15, end: 0 }, alpha: { start: 1, end: 0 }, blendMode: Phaser.BlendModes.ADD, emitting: false }).setDepth(TOP - 20);
  }
  private image(key: string, p: Prop, x: number, y: number, flat = false): Img {
    if (!this.scene.textures.exists(key)) canvasTexture(this.scene, key, p.c);
    return this.scene.add.image(x * PX, y * PX, key).setOrigin(p.ax, p.ay).setScale(p.scale).setDepth(flat ? FLAT_DEPTH + y : y * PX);
  }
  private put(map: Map<number, Thing>, id: number, x: number, y: number, make: () => Shown): void { if (!map.has(id)) map.set(id, { id, x: x * PX, y: y * PX, make, on: null }); }
  private prune(map: Map<number, Thing>, live: Set<number>): void {
    for (const [id, q] of map) if (!live.has(id)) {
      map.delete(id); this.state.delete(id);
      for (const o of q.on?.parts ?? []) this.scene.tweens.add({ targets: o, alpha: 0, duration: 500, onComplete: () => o.destroy() });
    }
  }

  /** Takes over what the simulation says is out there. Called when the world has changed, not every frame. */
  sync(W: WorldView): void {
    const S = this.store, M = S.map, who = S.follow ?? S.me ?? -1, live = new Set<number>();
    for (const m of W.meets) {
      if (m.owner >= 0 && m.owner !== who && !S.watching) continue;
      live.add(m.id); this.state.set(m.id, m);
      const p = worldPos(M.edges[m.edge], m.s, m.lat); this.put(this.meets, m.id, p.x, p.y, () => this.person(m.id, p.x, p.y));
    }
    this.prune(this.meets, live); live.clear();
    const spots = new Set(S.self?.j?.spots ?? []);
    for (const x of W.stashes) {
      if (x.hid && !x.open && !spots.has(x.id) && !(S.watching && x.owner < 0)) continue;
      if (x.owner >= 0 && x.owner !== who && !S.watching) continue;
      live.add(x.id); this.open.set(x.id, x.open);
      const p = worldPos(M.edges[x.edge], x.s, x.lat);
      this.put(this.stashes, x.id, p.x, p.y, () => {
        const img = this.image(`s-${x.type}`, stashProp(x.type), p.x, p.y, LIES_FLAT.has(x.type)), glow = this.scene.add.image(p.x * PX, p.y * PX, 'glow').setTint(STASHES[x.type].quality > 0.55 ? 0xffd25a : 0xfff1c8).setDepth(p.y * PX - 2).setScale(1, 0.6);
        return { parts: [img, glow], step: (time) => { const o = this.open.get(x.id); glow.setVisible(!o).setAlpha(0.42 + Math.sin(time * 0.004 + x.id) * 0.22); img.setAlpha(o ? 0.72 : 1); } };
      });
    }
    this.prune(this.stashes, live); live.clear();
    for (const h of W.hurdles) {
      live.add(h.id);
      const e = M.edges[h.edge], p = worldPos(e, h.s, h.lat);
      this.put(this.hurdles, h.id, p.x, p.y, () => {
        const img = this.image(`h-${h.type}`, hurdleProp(h.type), p.x, p.y, LIES_FLAT.has(h.type));
        // A trunk reaches from one side of the road to the other, so it has to be as wide as the road.
        if (h.type === 'log') { const q = poseAt(e, h.s), across = Math.atan2(q.ty, q.tx) + Math.PI / 2, a = Math.atan2(Math.sin(across), Math.cos(across)); img.setScale((e.half * 2.3 * PX) / (img.width * 0.8)).setRotation(Math.abs(a) > Math.PI / 2 ? a - Math.PI * Math.sign(a) : a); }
        return { parts: [img] };
      });
    }
    this.prune(this.hurdles, live);
  }

  /** Somebody at the roadside with what they brought along. They look at whoever comes near. */
  private person(id: number, x: number, y: number): Shown {
    const m0 = this.state.get(id)!, e = JOURNEY[m0.enc], s = this.scene, parts: Img[] = [], q = poseAt(this.store.map.edges[m0.edge], m0.s);
    const side = Math.sign(m0.lat) || 1, out = { x: -q.ty * side, y: q.tx * side };
    // A step back from the road, so that they do not stand inside whoever talks to them.
    if (m0.lat) { const back = e.npc ? 1.2 : 2.2; x += out.x * back; y += out.y * back; }
    let body: Img | null = null, shade: Img | null = null;
    if (e.prop) {
      const p = meetProp(e.prop), off = e.npc ? (p.c.width * p.scale * 0.42) / PX + 0.6 : 0, flat = LIES_FLAT.has(e.prop);
      const img = this.image(`m-${e.prop}`, p, x + out.x * off + (e.npc ? Math.abs(out.y) * off * 0.8 : 0), y + out.y * off * 0.7 - (e.npc ? 0.3 : 0), flat); parts.push(img);
    }
    if (e.npc) {
      shade = s.add.image(x * PX, y * PX, 'shadow').setDepth(y * PX - 1.5).setAlpha(0.75).setScale(0.85, 0.9);
      body = s.add.image(x * PX, y * PX, 'shadow').setOrigin(0.5, FOOT).setScale(SPRITE_SCALE).setDepth(y * PX + 0.4).setAlpha(0);
      parts.push(shade, body);
    }
    const high = e.npc ? 84 : 58, bub = s.add.image(x * PX, y * PX - high, 'bubble').setOrigin(0.5, 1).setDepth(TOP - 5), mark = s.add.image(x * PX, y * PX - high, s.textures.exists('gl-talking') ? 'gl-talking' : 'glow').setDepth(TOP - 4);
    parts.push(bub, mark);
    let dir = -1;
    return { parts, step: (time) => {
      const m = this.state.get(id); if (!m) return;
      const S = this.store, zoom = s.cameras.main.zoom, ui = 1 / Phaser.Math.Clamp(zoom, 0.4, 1.25), who = S.follow ?? S.me ?? -1;
      const busy = m.by >= 0 ? m.by : S.detail.findIndex((d) => d.j?.talk?.enc === m.enc && d.j.talk.face === m.face && Math.hypot((S.rows[d.id]?.x ?? 1e9) - x, (S.rows[d.id]?.y ?? 0) - y) < 14);
      const shown = !m.done && busy < 0 && !(S.detail[who]?.j?.chapters.some((c) => c.enc === m.enc)), bob = Math.sin(time * 0.005 + id) * 3, up = y * PX - high + bob;
      const glyph = e.sudden ? 'gl-risk' : 'gl-talking'; if (s.textures.exists(glyph) && mark.texture.key !== glyph) mark.setTexture(glyph);
      bub.setVisible(shown).setPosition(x * PX, up).setScale(0.72 * ui); mark.setVisible(shown).setPosition(x * PX, up - 28 * ui).setScale(0.44 * ui);
      if (!body) return;
      let near = busy >= 0 ? S.rows[busy] : null;
      if (!near) { let best = 16; for (const r of S.rows) { const d = Math.hypot(r.x - x, r.y - y); if (d < best) { best = d; near = r; } } }
      const ang = near ? Math.atan2(near.y - y, near.x - x) : Math.atan2(-out.y + 0.7, -out.x), to = ((Math.round(ang / ((Math.PI * 2) / DIRS)) % DIRS) + DIRS) % DIRS;
      // Heads turn, they do not flicker: only a clear change of direction counts.
      if (dir < 0 || Math.abs(((to - dir + DIRS * 1.5) % DIRS) - DIRS / 2) > 1) dir = to;
      const pose: Pose = m.done ? (e.pose === 'hurt' || e.pose === 'rest' ? 'idle' : 'cheer') : busy >= 0 ? (e.pose === 'fight' || e.pose === 'hurt' ? e.pose : 'think') : e.pose ?? 'idle', key = this.sheet(FOLK + faceIndex(e.npc!, m.face), pose, dir);
      if (key) body.setTexture(key, Math.floor(time / (pose === 'cheer' || pose === 'fight' ? 95 : pose === 'work' ? 120 : 210) + id) % POSE_FRAMES[pose]).setAlpha(1);
    } };
  }

  /** How high somebody is above the ground, in pixels. The simulation only says that they jumped. */
  hop(i: number, act: string, dt: number): number {
    const h = (this.hops[i] ??= { at: 9, was: false }), now = act === 'jumping';
    if (now && !h.was) h.at = 0;
    h.was = now; h.at += dt * Math.min(3, this.store.session?.dev?.speed ?? 1);
    return h.at < AIR ? Math.sin((h.at / AIR) * Math.PI) * 30 : 0;
  }

  update(v: View, time: number, dt: number, icons: boolean): void {
    const S = this.store, key = `${S.follow}|${S.me}|${S.self?.j?.spots.length ?? 0}`;
    if (key !== this.spotKey && S.world) { this.spotKey = key; this.sync(S.world); }
    for (const map of [this.hurdles, this.stashes, this.meets]) for (const q of map.values()) {
      const near = q.x > v.x - 260 && q.x < v.right + 260 && q.y > v.y - 220 && q.y < v.bottom + 280;
      if (near && !q.on) { q.on = q.make(); }
      else if (!near && q.on && (q.x < v.x - 700 || q.x > v.right + 700 || q.y < v.y - 700 || q.y > v.bottom + 700)) { for (const o of q.on.parts) o.destroy(); q.on = null; }
      if (near) q.on?.step?.(time, dt);
    }
    this.finds(v, time, icons);
    this.hazard(time);
  }

  /** Rare things sparkle, and what lies close by tells its name. */
  private finds(v: View, time: number, icons: boolean): void {
    const S = this.store, W = S.world, r = S.rows[S.follow ?? S.me ?? -1], zoom = this.scene.cameras.main.zoom;
    const near: { d: number; x: number; y: number; item: string }[] = [], spark = time - this.twinkleAt > 130;
    if (spark) this.twinkleAt = time;
    if (W && icons && zoom > 0.42) for (const k of W.picks) {
      const p = worldPos(S.map.edges[k.edge], k.s, k.lat), x = p.x * PX, y = p.y * PX;
      if (x < v.x - 40 || x > v.right + 40 || y < v.y - 40 || y > v.bottom + 40) continue;
      const it = ITEMS[k.item], tier = RARITY_ORDER.indexOf(it.rarity);
      if (spark && tier > 0 && Math.random() < 0.1 + tier * 0.17) { this.twinkle.setParticleTint(hex(RARITY_COLOR[it.rarity])); this.twinkle.emitParticleAt(x + (Math.random() - 0.5) * 34, y - 6 - Math.random() * 22, tier > 3 ? 2 : 1); }
      const d = r ? Math.hypot(r.x - p.x, r.y - p.y) : 99;
      if (d < 11 + tier * 2) near.push({ d, x, y, item: k.item });
    }
    // Whoever stands and talks wants to see faces, not price tags.
    if (!r || (r.speed < 0.3 && r.act !== 'ready')) near.length = 0;
    near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, 3);
    near.forEach((n, i) => {
      const l = (this.labels[i] ??= this.label()), it = ITEMS[n.item];
      if (l.key !== n.item) {
        l.key = n.item; l.name.setText(it.name).setColor(it.rarity === 'common' ? '#ffffff' : RARITY_COLOR[it.rarity]); l.sub.setText(it.desc.length > 52 ? `${it.desc.slice(0, 50).trimEnd()}…` : it.desc);
        const w = Math.max(l.name.width, l.sub.width) + 22; l.bg.clear().fillStyle(0x14342d, 0.92).fillRoundedRect(-w / 2, -47, w, 47, 9).lineStyle(2.5, hex(RARITY_COLOR[it.rarity]), 1).strokeRoundedRect(-w / 2, -47, w, 47, 9);
      }
      l.box.setVisible(true).setPosition(n.x, n.y + 62).setScale((i ? 0.78 : 0.95) / Phaser.Math.Clamp(zoom, 0.55, 1.3)).setAlpha(i ? 0.72 : 1).setDepth(TOP + 8 - i);
    });
    for (let i = near.length; i < this.labels.length; i++) this.labels[i].box.setVisible(false);
  }
  private label(): Label {
    const s = this.scene, bg = s.add.graphics(), name = s.add.text(0, -34, '', { fontFamily: '"Lilita One", sans-serif', fontSize: '18px', color: '#fff' }).setOrigin(0.5), sub = s.add.text(0, -14, '', { fontFamily: '"Barlow Condensed", sans-serif', fontStyle: '600', fontSize: '15px', color: '#d5e4da' }).setOrigin(0.5);
    name.setResolution(2); sub.setResolution(2);
    return { box: s.add.container(0, 0, [bg, name, sub]), name, sub, bg, key: '' };
  }

  /** What comes at the player during a sudden danger on the road. */
  private hazard(time: number): void {
    const S = this.store, t = S.inControl && S.follow === S.me ? S.self?.j?.test : null, h = t?.why === 'hazard' ? HAZARDS.find((q) => q.id === t.hazard) : undefined, r = S.rows[S.me ?? -1], key = h && t ? `${h.id}${t.from}` : '';
    if (key !== this.dangerKey) {
      this.dangerKey = key; for (const o of this.danger) o.destroy(); this.danger = [];
      if (h && r && !['holds', 'traffic'].includes(h.id)) for (let k = 0; k < (h.id === 'geese' ? 4 : h.id === 'current' ? 3 : 1); k++) this.danger.push(this.image(`m-${h.prop}`, meetProp(h.prop), r.x, r.y));
    }
    if (!h || !t || !r) return;
    const p = Math.max(0, Math.min(1, (S.now() - t.from) / Math.max(0.1, t.end - t.from))), rolls = h.id === 'boulder' || h.id === 'tumble';
    this.danger.forEach((o, k) => {
      const far = h.id === 'current' ? 2 + ((p * 14 + k * 3) % 9) : 13 * (1 - p * 1.3), side = h.id === 'geese' ? (k - 1.5) * 1.3 : h.id === 'current' ? (k - 1) * 2.2 : 0;
      const x = r.x + r.tx * far - r.ty * side, y = r.y + r.ty * far + r.tx * side;
      o.setPosition(x * PX, y * PX - (rolls ? Math.abs(Math.sin(p * 16)) * 9 : h.id === 'geese' ? Math.abs(Math.sin(time * 0.012 + k)) * 7 : 0)).setDepth(LIES_FLAT.has(h.prop) ? FLAT_DEPTH + y : y * PX + 0.2);
      if (rolls) o.setOrigin(0.5, 0.5).setRotation(p * 13 * (r.tx > 0 ? -1 : 1));
    });
  }
}

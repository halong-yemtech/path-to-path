import Phaser from 'phaser';
import { cast } from '../art/paint';
import { DECOR, type DecorId } from '../art/scenery';
import type { GameStore } from '../session/store';
import { canvas } from '../art/baker';
import { canvasTexture, uploadTexture } from './tex';
import { paintGround } from './groundPaint';
import { PX, sceneryIn, type Scenery } from './terrain';

/** Not a power of two: WebGL repeats such textures, and then the opposite edge shines through as a thin line. */
const TEX = 1020;
interface Level { ppm: number; metres: number; depth: number; detail: boolean }
/** Close ground at full detail over a coarser layer that also carries baked scenery. */
const LEVELS: Level[] = [
  { ppm: 6, metres: (TEX - 2) / 6, depth: -9e6, detail: false },
  { ppm: PX, metres: (TEX - 2) / PX, depth: -8e6, detail: true },
];
const FAR = 0.38;

interface Chunk { key: string; img: Phaser.GameObjects.Image; tex: Phaser.Textures.Texture; g: CanvasRenderingContext2D; decor: Phaser.GameObjects.Image[]; job: Generator<void> | null }

/**
 * All scenery shares one texture, so that a whole forest is a single draw call. Each kind is painted and packed
 * when it is first needed: painting all hundred kinds at once would hold up the first picture for a second.
 */
class DecorAtlas {
  private c: HTMLCanvasElement; private g: CanvasRenderingContext2D; private tex: Phaser.Textures.Texture;
  private rows: { y: number; h: number; x: number }[] = [];
  private end = 0;
  private kinds = new Set<DecorId>();
  private dirty = false;
  constructor(scene: Phaser.Scene) { [this.c, this.g] = canvas(2048, 3072); this.tex = canvasTexture(scene, 'decor', this.c); }
  /** Makes sure that a kind is in the texture. */
  need(id: DecorId): void {
    if (this.tex.has(id) || this.place(id, 64)) return;
    // Kinds arrive in any order, which leaves gaps. Sorted by height, all of them fit with room to spare.
    const all = [...this.kinds, id].sort((a, b) => DECOR[b]().c.height - DECOR[a]().c.height);
    this.rows = []; this.end = 0; this.kinds.clear(); this.g.clearRect(0, 0, this.c.width, this.c.height);
    for (const k of all) if (!this.place(k, 1)) console.error(`No room left for scenery: ${k}`);
  }
  private place(id: DecorId, step: number): boolean {
    const { c } = DECOR[id](), w = c.width + 2, h = c.height + 2, high = Math.ceil(h / step) * step;
    // The lowest row that is high enough without wasting much, or else a new one.
    let row = this.rows.filter((r) => r.h >= h && r.h <= h * 1.6 + 40 && r.x + w <= this.c.width).sort((a, b) => a.h - b.h)[0];
    if (!row) { if (this.end + high > this.c.height) return false; row = { y: this.end, h: high, x: 0 }; this.rows.push(row); this.end += high; }
    this.g.drawImage(c, row.x, row.y);
    // Trees that already stand on the island keep their frame, only its place changes.
    if (this.tex.has(id)) this.tex.get(id).setSize(c.width, c.height, row.x, row.y); else this.tex.add(id, 0, row.x, row.y, c.width, c.height);
    row.x += w; this.kinds.add(id); this.dirty = true;
    return true;
  }
  /** Hands new kinds to the graphics card, once per frame at most. */
  flush(): void { if (this.dirty) { uploadTexture(this.tex); this.dirty = false; } }
}

/** Streams painted ground around the camera, at most a chunk or two per frame. */
export class Ground {
  private active: Map<string, Chunk>[] = [new Map(), new Map()];
  private pool: Chunk[] = [];
  private sway: Phaser.GameObjects.Image[] = [];
  private uid = 0;
  private far: Phaser.GameObjects.Image;
  private sea: Phaser.GameObjects.Rectangle;
  /** True once everything on screen is painted. */
  settled = false;
  private last = 0;

  private atlas: DecorAtlas;

  constructor(private scene: Phaser.Scene, private store: GameStore) {
    this.atlas = new DecorAtlas(scene);
    const M = store.map, k = 0.25;
    const [c, g] = canvas(Math.round(M.width * k), Math.round(M.height * k));
    g.setTransform(k, 0, 0, k, 0, 0);
    for (const _ of paintGround(g, store.terrain, 0, 0, M.width, M.height, k, { detail: false, hiddenTrails: false })) void _;
    canvasTexture(scene, 'overview', c);
    this.far = scene.add.image(0, 0, 'overview').setOrigin(0).setScale(PX / k).setDepth(-1e7);
    this.sea = scene.add.rectangle(-60000, -60000, 220000, 220000, 0x3f96bd).setOrigin(0).setDepth(-1.1e7);
  }

  update(view: Phaser.Geom.Rectangle, zoom: number, time: number): void {
    const x0 = view.x / PX, y0 = view.y / PX, x1 = view.right / PX, y1 = view.bottom / PX;
    const near = zoom >= FAR;
    // Painting is spread over frames: a little while racing, more after a cut to another place.
    // On a computer that draws slowly there is time to spare between frames, so the paint may take a larger share.
    const now = performance.now(), gap = now - this.last; this.last = now;
    // Behind the start screen nobody sees a slow picture, so there it paints almost without a break.
    const until = now + (this.settled ? 5 : this.store.waiting ? 160 : Math.max(26, Math.min(70, gap * 0.45)));
    let missing = 0;
    for (let l = LEVELS.length - 1; l >= 0; l--) {
      const L = LEVELS[l], map = this.active[l];
      if (l === 1 && !near) { for (const c of map.values()) this.release(l, c); continue; }
      const pad = l === 1 ? 14 : 30, S = L.metres;
      const want: { i: number; j: number; d: number; seen: boolean }[] = [];
      for (let j = Math.floor((y0 - pad) / S); j * S < y1 + pad; j++) for (let i = Math.floor((x0 - pad) / S); i * S < x1 + pad; i++) {
        want.push({ i, j, d: Math.hypot((i + 0.5) * S - (x0 + x1) / 2, (j + 0.5) * S - (y0 + y1) / 2), seen: (i + 1) * S > x0 && i * S < x1 && (j + 1) * S > y0 && j * S < y1 });
      }
      const keys = new Set(want.map((w) => `${l}:${w.i}:${w.j}`));
      for (const c of [...map.values()]) if (!keys.has(c.key)) this.release(l, c);
      want.sort((a, b) => a.d - b.d);
      for (const w of want) {
        const key = `${l}:${w.i}:${w.j}`; let c = map.get(key);
        if (c && !c.job) continue;
        if (performance.now() < until) {
          if (!c) map.set(key, (c = this.begin(l, w.i, w.j, key)));
          while (c.job && performance.now() < until) if (c.job.next().done) c.job = null;
        }
        if (w.seen && (!c || c.job) && l === (near ? 1 : 0)) missing++; // the coarser layer below is only a reserve for fast camera moves
      }
    }
    this.settled = missing === 0;
    this.atlas.flush();
    // Layers that are completely covered do not need to be drawn.
    this.far.setVisible(!this.settled); this.sea.setVisible(!this.settled);
    for (const c of this.active[0].values()) c.img.setVisible(!c.job && (!near || !this.settled));
    // A light breeze moves the trees that are on screen.
    for (const s of this.sway) if (s.x > view.x - 200 && s.x < view.right + 200 && s.y > view.y - 50 && s.y < view.bottom + 200) s.rotation = Math.sin(time * 0.0011 + s.x * 0.004) * 0.014 + Math.sin(time * 0.0027 + s.y * 0.01) * 0.006;
  }

  private begin(l: number, i: number, j: number, key: string): Chunk {
    let c = this.pool.pop();
    if (!c) {
      const [cv, cg] = canvas(TEX, TEX), tex = canvasTexture(this.scene, `chunk${this.uid++}`, cv);
      c = { key, tex, g: cg, img: this.scene.add.image(0, 0, tex).setOrigin(0).setVisible(false), decor: [], job: null };
    }
    c.key = key; c.job = this.paint(c, l, i, j);
    return c;
  }
  private *paint(c: Chunk, l: number, i: number, j: number): Generator<void> {
    const L = LEVELS[l], S = L.metres, T = this.store.terrain;
    const bleed = 1 / L.ppm, x = i * S - bleed, y = j * S - bleed, g = c.g;
    g.setTransform(L.ppm, 0, 0, L.ppm, -x * L.ppm, -y * L.ppm);
    yield* paintGround(g, T, x, y, x + S + bleed * 2, y + S + bleed * 2, L.ppm, { detail: L.detail, hiddenTrails: this.store.me === null });
    if (!L.detail) { yield; this.bake(g, sceneryIn(T, x - 13, y - 1, x + S + 9, y + S + 20)); }
    yield;
    const things = L.detail ? sceneryIn(T, i * S, j * S, (i + 1) * S, (j + 1) * S) : [];
    for (const id of new Set(things.map((s) => s.id))) { this.atlas.need(id); yield; }
    uploadTexture(c.tex);
    c.img.setPosition(x * PX, y * PX).setScale(PX / L.ppm).setDepth(L.depth).setVisible(true);
    for (const s of things) {
      const p = DECOR[s.id](), o = this.scene.add.image(s.x * PX, s.y * PX, 'decor', s.id).setOrigin(p.ax, p.ay).setScale(p.scale * s.s).setDepth(s.y * PX).setTint(s.tint);
      c.decor.push(o);
      if (SWAY.test(s.id)) this.sway.push(o);
    }
  }
  private bake(g: CanvasRenderingContext2D, list: Scenery[]): void {
    g.globalAlpha = 0.3; for (const s of list) { const p = DECOR[s.id](); cast(g, p, s.x, s.y, (p.scale * s.s) / PX); } g.globalAlpha = 1;
    for (const s of list.sort((a, b) => a.y - b.y)) { const p = DECOR[s.id](), k = (p.scale * s.s) / PX; g.drawImage(p.c, s.x - p.ax * p.c.width * k, s.y - p.ay * p.c.height * k, p.c.width * k, p.c.height * k); }
  }
  private release(l: number, c: Chunk): void {
    this.active[l].delete(c.key);
    if (c.decor.length) { const gone = new Set(c.decor); this.sway = this.sway.filter((s) => !gone.has(s)); for (const d of c.decor) d.destroy(); c.decor = []; }
    c.img.setVisible(false); c.job = null;
    if (this.pool.length < 10) this.pool.push(c); else { c.img.destroy(); this.scene.textures.remove(c.tex); }
  }
}
const SWAY = /^(oak|birch|pine|larch|snowpine|palm|banana|jungle|autumn|apple|blossom|acacia|cypress|willow|swamp|bush|berry|reeds|cattail|tallgrass|wheat|sunflower|lavender|fern)/;

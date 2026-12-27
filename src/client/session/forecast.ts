import { arrival } from '../../shared/map/crossroads';
import { poseAt, worldPos } from '../../shared/map/geometry';
import type { GameMap } from '../../shared/map/types';
import { aim, backing, drive, wrap, type Motion, type Stick } from '../../shared/sim/motion';
import type { OwnView } from '../../shared/sim/view';

/** Directions that were held from a moment of the race on. */
interface Held { n: number; x: number; y: number; road: boolean; at: number }
export interface Shown { x: number; y: number; tx: number; ty: number; speed: number; edge: number; s: number; lat: number; head: number; back: boolean }

const NONE: Held = { n: 0, x: 0, y: 0, road: true, at: -Infinity };
/** Longest time without news from the race that is bridged by reckoning, in seconds. */
const BLIND = 0.6;
/** Differences larger than this, in metres, are cuts and not corrections. */
const CUT = 6;
/** How fast a difference between reckoning and race fades. About a third of it is left after an eighth of a second. */
const FADE = 9;

/**
 * Shows the racer of this player where the race will have them, without waiting for its answer. It takes the last state
 * the race reported, and plays every direction held since then through the very same rules (`drive`). When the race
 * comes to another result, that wins, and the picture glides over to it instead of jumping.
 */
export class Forecast {
  private own: OwnView | null = null;
  private ownT = 0;
  private log: Held[] = [];
  private n = 0;
  /** Race time the picture of this racer shows. */
  private clock = 0;
  private fresh = false;
  private last: { x: number; y: number; head: number } | null = null;
  private ahead = false;
  private dx = 0; private dy = 0; private da = 0;
  /** Rolling backwards at this moment. */
  reversing = false;
  constructor(private map: GameMap) {}

  /** Note a change of the held directions, and give it the number the race will answer with. */
  hold(x: number, y: number, road: boolean): number { this.log.push({ n: ++this.n, x, y, road, at: this.clock }); return this.n; }
  take(own: OwnView | null, t: number): void {
    this.own = own; this.ownT = t; this.fresh = true;
    // The one the race is using now stays, everything before it is history.
    if (own) { const i = this.log.findLastIndex((q) => q.n <= own.n); if (i > 0) this.log.splice(0, i); }
  }

  /** Where the racer is at the moment `goal`, or where `seen` says when only the race knows. */
  draw(dt: number, goal: number, on: boolean, seen: { x: number; y: number; head: number }): Shown | null {
    const free = on && !!this.own?.free;
    if (Math.abs(goal - this.clock) > 0.5) this.clock = goal;
    const was = this.ahead, at = free ? this.reckon(this.clock) : null;
    // News, or a change between reckoning and watching: start from what was on the screen a moment ago.
    if (this.last && (free !== was || (free && this.fresh))) {
      const p = at ?? seen;
      this.dx = this.last.x - p.x; this.dy = this.last.y - p.y; this.da = wrap(this.last.head - p.head);
      if (Math.hypot(this.dx, this.dy) > CUT) this.dx = this.dy = this.da = 0;
    }
    this.fresh = false; this.ahead = free;
    this.clock += dt; this.clock += (goal - this.clock) * Math.min(1, dt * 4);
    const k = Math.exp(-FADE * dt); this.dx *= k; this.dy *= k; this.da *= k;
    const p = free ? this.reckon(this.clock) : null, q = p ?? seen;
    this.last = { x: q.x + this.dx, y: q.y + this.dy, head: wrap(q.head + this.da) };
    if (p) return { ...p, ...this.last };
    seen.x = this.last.x; seen.y = this.last.y; seen.head = this.last.head;
    return null;
  }

  private stick(k: Held, edge: number, s: number): Stick {
    if (!k.x && !k.y) return { x: 0, y: 0 };
    const q = aim(k.x, k.y);
    if (k.road) return q;
    const p = poseAt(this.map.edges[edge], s);
    return { x: -q.x * p.ty + q.y * p.tx, y: q.x * p.tx + q.y * p.ty };
  }
  /** Play the held directions from the last known state up to a moment. */
  reckon(until: number): Shown {
    const o = this.own!, m: Motion = { s: o.s, lat: o.lat, vs: o.vs, vl: o.vl, face: o.face }, end = Math.min(until, this.ownT + BLIND);
    let e = this.map.edges[o.edge], wall = o.wall, next = o.next, swing = o.swing, t = this.ownT, i = this.log.findIndex((q) => q.n > o.n), k = this.log.findLast((q) => q.n <= o.n) ?? NONE;
    if (i < 0) i = this.log.length;
    while (t < end - 1e-6) {
      while (i < this.log.length && this.log[i].at <= t + 1e-6) k = this.log[i++];
      const h = Math.min(0.05, end - t, i < this.log.length ? Math.max(1e-3, this.log[i].at - t) : 1);
      drive(m, this.stick(k, e.id, m.s), o.drive, h);
      swing *= Math.exp(-h / 0.07); t += h;
      if (m.s < 0) { m.s = 0; m.vs = Math.max(0, m.vs); }
      if (m.s > wall) { m.s = wall; m.vs = Math.min(0, m.vs); }
      if (m.s >= e.length) {
        if (next === null) { m.s = e.length; m.vs = Math.min(0, m.vs); continue; }
        // Over the junction and into the chosen road, the same way the race does it.
        const q = this.map.edges[next], p = poseAt(q, 0);
        swing = wrap(arrival(this.map, e.to, e.id) + m.face + swing - Math.atan2(p.ty, p.tx));
        m.s -= e.length; m.face = 0; m.vs = Math.hypot(m.vs, m.vl); m.vl = 0; m.lat = Math.max(-(q.half - 0.6), Math.min(q.half - 0.6, m.lat));
        e = q; next = null; wall = Infinity;
      }
    }
    const p = worldPos(e, m.s, m.lat); this.reversing = m.vs < -0.1;
    return { x: p.x, y: p.y, tx: p.tx, ty: p.ty, speed: Math.hypot(m.vs, m.vl), edge: e.id, s: m.s, lat: m.lat, head: Math.atan2(p.ty, p.tx) + m.face + swing, back: backing(m.vs, m.vl, m.face) };
  }
}

import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../src/shared/data/terrain';
import { VEHICLES, type VehicleId } from '../src/shared/data/vehicles';
import { heldWay, waysOut, wayTo } from '../src/shared/map/crossroads';
import { drive, type Drive, type Motion, type Stick } from '../src/shared/sim/motion';
import { board } from '../src/shared/sim/actions';
import { startNpcFight } from '../src/shared/sim/combat';
import type { RaceSim } from '../src/shared/sim/race';
import { fastRows, ownView } from '../src/shared/sim/view';
import { worldPos } from '../src/shared/map/geometry';
import { clean, findEdge, mapOf, place, quietRace, run } from './helpers';

/** One racer alone on an empty road of some kind, moved by hand. */
function alone(ok: (t: keyof typeof TERRAIN) => boolean = (t) => t === 'asphalt'): { sim: RaceSim; r: RaceSim['racers'][number] } {
  const sim = quietRace(), e = findEdge(sim, (q) => ok(q.terrain) && q.length > 60 && q.from !== sim.map.start), r = sim.racers[0];
  // In the first seconds everybody spreads out over the road.
  sim.t = 30; r.waitSince = 30;
  clean(sim, e.id); place(r, e.id, Math.min(60, e.length / 3));
  sim.command(0, { t: 'automove', on: false });
  return { sim, r };
}
const hold = (sim: RaceSim, x: number, y: number) => sim.command(0, { t: 'move', x, y, road: true });
const deg = (a: number) => (a * 180) / Math.PI;
const D: Drive = { kind: 'foot', top: 6.4, grip: 1, skill: 1, accel: 0, radius: 0, auto: false, brake: false, wide: 50, half: 50, push: 0, goal: null };
const still = (): Motion => ({ s: 100, lat: 0, vs: 0, vl: 0, face: 0 });
const go = (k: Stick, d: Partial<Drive>, secs: number, fps: number, m = still()): Motion => { for (let i = 0, n = Math.round(secs * fps); i < n; i++) drive(m, k, { ...D, ...d }, 1 / fps); return m; };

describe('moving in eight directions', () => {
  const WAYS: [string, number, number, number][] = [['W', 0, 1, 0], ['S', 0, -1, 0], ['A', -1, 0, -90], ['D', 1, 0, 90], ['W+A', -1, 1, -45], ['W+D', 1, 1, 45], ['S+A', -1, -1, -135], ['S+D', 1, -1, 135]];
  it.each(WAYS)('%s goes there, and the body turns that way', (_n, x, y, angle) => {
    const { sim, r } = alone(), s = r.s, lat = r.lat;
    hold(sim, x, y); run(sim, 0.6);
    expect(Math.sign(Math.round((r.s - s) * 2))).toBe(y); expect(Math.sign(Math.round((r.lat - lat) * 2))).toBe(x);
    // Straight back is walked backwards, with the eyes ahead.
    if (y < 0 && !x) { expect(Math.abs(deg(r.body.face))).toBeLessThan(3); expect(fastRows(sim)[0][16]).toBe(1); }
    else { expect(Math.abs(deg(r.body.face) - angle)).toBeLessThan(18); expect(fastRows(sim)[0][16]).toBe(0); }
  });
  it('is never faster on a diagonal', () => {
    for (const [, x, y] of WAYS) { const { sim, r } = alone(); hold(sim, x, y); let top = 0; for (let i = 0; i < 16; i++) { sim.step(0.05); top = Math.max(top, r.speed); } expect(top).toBeLessThanOrEqual(sim.parts(r).total + 1e-6); if (y > 0) expect(top).toBeGreaterThan(sim.parts(r).total * 0.97); }
  });
  it('answers in the next step, runs after 100 to 180 ms and stands after 80 to 150 ms, on any ground', () => {
    for (const grip of [1, 0.6, 0.22]) {
      const time = (m: Motion, k: Stick, done: (v: number) => boolean) => { for (let t = 1; t < 400; t++) { drive(m, k, { ...D, grip }, 0.001); if (done(Math.hypot(m.vs, m.vl))) return t; } return 999; };
      const m = still(); drive(m, { x: 0, y: 1 }, { ...D, grip }, 1 / 60); expect(m.vs).toBeGreaterThan(0.4);
      const up = time(m, { x: 0, y: 1 }, (v) => v > 6.39) + 17, down = time(m, { x: 0, y: 0 }, (v) => v < 0.01);
      expect(up).toBeGreaterThanOrEqual(100); expect(up).toBeLessThanOrEqual(180); expect(down).toBeGreaterThanOrEqual(80); expect(down).toBeLessThanOrEqual(150);
    }
  });
  it('turns the body in 100 to 200 ms, without a jump', () => {
    const m = go({ x: 0, y: 1 }, {}, 1, 100); let t = 0, most = 0;
    while (Math.abs(m.face - Math.PI / 2) > 0.16 && t < 1000) { const f = m.face; drive(m, { x: 1, y: 0 }, D, 0.005); most = Math.max(most, Math.abs(m.face - f)); t += 5; }
    expect(t).toBeGreaterThanOrEqual(100); expect(t).toBeLessThanOrEqual(200); expect(deg(most)).toBeLessThan(9);
  });
  it('keeps going while a key is held, stops when it is let go, and keeps looking the same way', () => {
    const { sim, r } = alone(); hold(sim, -1, 0); run(sim, 0.4); const face = r.body.face;
    hold(sim, 0, 0); run(sim, 0.25); expect(r.speed).toBe(0); expect(r.body.face).toBeCloseTo(face, 1);
    const at = [r.s, r.lat]; run(sim, 2); expect([r.s, r.lat]).toEqual(at);
    hold(sim, 0, 1); for (let i = 0, s = r.s; i < 40; i++) { sim.step(0.05); expect(r.s).toBeGreaterThan(s); s = r.s; }
  });
  it('is the same at 30, 60 and 120 pictures per second', () => {
    const plan: [number, number, number][] = [[0, 1, 0.5], [1, 1, 0.4], [-1, 0, 0.3], [0, -1, 0.4], [-1, 1, 0.5], [0, 0, 0.3], [0, 1, 0.6]];
    for (const d of [{}, { kind: 'swim' as const, top: 1.7 }, { kind: 'cycle' as const, accel: 2.6, radius: 2.4, top: 9 }, { kind: 'motor' as const, accel: 5, radius: 5, top: 15, skill: 0.6 }]) {
      const trip = (fps: number) => { const m = still(); for (const [x, y, t] of plan) go({ x, y }, d, t, fps, m); return m; }, a = trip(30), b = trip(60), c = trip(120);
      // Three seconds of zigzag, and they end within a step of each other.
      for (const q of [a, b]) expect(Math.hypot(q.s - c.s, q.lat - c.lat), JSON.stringify(d)).toBeLessThan(0.2);
    }
  });
  it('sprints, and uses the special ability, while steering', () => {
    const { sim, r } = alone(), pace = (on: boolean) => { sim.command(0, { t: 'sprint', on }); hold(sim, 1, 1); run(sim, 0.35); const v = r.speed; hold(sim, -1, 1); run(sim, 0.35); return Math.max(v, r.speed); };
    const slow = pace(false), fast = pace(true); expect(fast).toBeGreaterThan(slow * 1.2);
    const s = r.s; expect(sim.command(0, { t: 'ability' })).toBe(true); run(sim, 0.4); expect(r.s).toBeGreaterThan(s + 2); expect(r.speed).toBeGreaterThan(fast);
  });
  it('cannot be made faster by a changed page', () => {
    const { sim, r } = alone(); expect(sim.command(0, { t: 'move', x: 50, y: 900, road: true })).toBe(true); run(sim, 1); expect(r.speed).toBeLessThanOrEqual(sim.parts(r).total + 1e-6);
    expect(sim.command(0, { t: 'move', x: Number.NaN, y: 1, road: true })).toBe(false);
  });
  it('never passes an obstacle that blocks the road', () => {
    const { sim, r } = alone(), at = r.s + 10; sim.addObstacle(r.edge, at, 'fallentree', 60, false);
    for (const x of [0, 1, -1, 0]) { hold(sim, x, 1); run(sim, 1.5); } expect(r.s).toBeLessThanOrEqual(at); expect(r.ob).not.toBeNull();
  });
  it('lets a racer who runs by themselves be steered, slowed and overtaken by hand at any time', () => {
    const { sim, r } = alone(); sim.command(0, { t: 'automove', on: true }); run(sim, 0.5); expect(r.speed).toBeGreaterThan(4);
    const lat = r.lat, s = r.s; hold(sim, 1, 0); run(sim, 0.5); expect(r.lat).toBeGreaterThan(lat + 1); expect(r.s).toBeGreaterThan(s + 1.2);
    hold(sim, 0, -1); run(sim, 0.5); expect(r.body.vs).toBeLessThan(-1); hold(sim, 0, 0); run(sim, 0.5); expect(r.body.vs).toBeGreaterThan(4);
  });
});

describe('choosing a road with the movement keys', () => {
  const KEYS: [string, number, number][] = [['A', -1, 0], ['W+A', -1, 1], ['W', 0, 1], ['W+D', 1, 1], ['D', 1, 0]];
  it.each(KEYS)('%s takes its own road at the first junction', (_k, x, y) => {
    const sim = quietRace(), r = sim.racers[0], first = sim.edge(r), n = sim.map.nodes[first.to], ways = waysOut(sim.map, n.id, first.id, sim.exits(r, n.id));
    expect(ways.map((w) => w.slot)).toEqual([-2, -1, 0, 1, 2]);
    for (const e of n.out) clean(sim, e); clean(sim, first.id);
    place(r, first.id, first.length - 3); sim.command(0, { t: 'automove', on: false }); hold(sim, x, y);
    // Pushed sideways only, a racer has to be at the junction already.
    if (!y) { hold(sim, 0, 0); r.s = first.length; r.atNode = n.id; hold(sim, x, y); }
    const heads: number[] = []; for (let i = 0; i < 24; i++) { sim.step(0.05); const f = fastRows(sim)[0]; heads.push(Math.atan2(f[3], f[2]) + f[15]); }
    expect(r.edge).toBe(ways[KEYS.findIndex((q) => q[1] === x && q[2] === y)].edge);
    // Into the new road without a sudden twist: at most a third of a half turn from one step to the next.
    for (let i = 1; i < heads.length; i++) expect(Math.abs(Math.atan2(Math.sin(heads[i] - heads[i - 1]), Math.cos(heads[i] - heads[i - 1])))).toBeLessThan(1.05);
  });
  it('gives every road on fifty islands its own direction, from left to right', () => {
    for (let seed = 1; seed <= 50; seed++) { const m = mapOf(seed); for (const n of m.nodes) { if (!n.out.length) continue; const open = n.out.filter((e) => !m.edges[e].hidden); for (const screen of [false, true]) { const w = waysOut(m, n.id, n.in[0] ?? null, open, screen), s = w.map((q) => q.slot); expect(s.every((q) => q !== null)).toBe(true); expect(new Set(s).size).toBe(s.length); expect([...s].sort((a, b) => a! - b!)).toEqual(s); for (const q of w) expect(wayTo(w, q.slot! * (Math.PI / 4)), `seed ${seed} node ${n.id}`).toBe(q.edge); } } }
  });
  it('waits when a direction could mean two roads, and does not take W for W and A', () => {
    const sim = quietRace(), m = sim.map, n = m.nodes.find((q) => q.out.length === 2 && q.in.length && waysOut(m, q.id, q.in[0], q.out).every((w) => Math.abs(w.slot!) === 1))!;
    expect(heldWay(m, n.id, n.in[0], n.out, 0, 1, true)).toBeNull(); expect(heldWay(m, n.id, n.in[0], n.out, -1, 0, true)).not.toBeNull(); expect(heldWay(m, n.id, n.in[0], n.out, 0, -1, true)).toBeNull();
    const r = sim.racers[0], first = sim.edge(r), at = m.nodes[first.to], ways = waysOut(m, at.id, first.id, at.out.filter((e) => !m.edges[e].hidden));
    place(r, first.id, first.length); r.atNode = at.id; sim.command(0, { t: 'automove', on: false });
    hold(sim, 0, 1); sim.step(0.05); hold(sim, -1, 1); run(sim, 0.4); expect(r.edge).toBe(ways[1].edge);
  });
});

describe('at the wheel', () => {
  const car = (type: VehicleId, skill = 60) => { const q = alone(); q.r.base.driving = q.r.base.cycling = q.r.base.agility = skill; board(q.sim, q.r, q.sim.addVehicle(type, -1, q.r.edge, q.r.s), 'test'); return q; };
  it('accelerates, rolls out, brakes and reverses', () => {
    const { sim, r } = car('car'); hold(sim, 0, 1); run(sim, 0.5); const early = r.speed; run(sim, 2.5); const v = r.speed;
    expect(early).toBeLessThan(v * 0.5); expect(v).toBeGreaterThan(8);
    hold(sim, 0, 0); run(sim, 0.5); expect(r.speed).toBeGreaterThan(v * 0.8); expect(r.speed).toBeLessThan(v);
    hold(sim, 0, -1); run(sim, 1.4); expect(r.body.vs).toBeLessThanOrEqual(0.05); run(sim, 1); expect(r.body.vs).toBeLessThan(-1.5); expect(Math.abs(r.body.face)).toBeLessThan(0.05);
  });
  it('steers through a bend instead of stepping aside, and only while rolling', () => {
    const { sim, r } = car('car'), lat = r.lat; hold(sim, 1, 0); run(sim, 0.6); expect(r.lat).toBeCloseTo(lat, 1);
    hold(sim, 0, 1); run(sim, 1.5); hold(sim, 1, 1); run(sim, 0.4); expect(r.body.face).toBeGreaterThan(0.1); expect(r.lat).toBeGreaterThan(lat + 0.4); expect(r.speed).toBeLessThanOrEqual(sim.parts(r).total + 1e-6);
    hold(sim, 0, 1); run(sim, 1.2); expect(Math.abs(r.body.face)).toBeLessThan(0.06);
  });
  it('needs more room the faster it goes, and less with a good driver', () => {
    const swing = (skill: number, v: number, radius = 5.2) => { const m = { ...still(), vs: v }; go({ x: 1, y: 1 }, { kind: 'motor', accel: 4, top: v, radius, skill }, 0.3, 60, m); return m.face * v / v; };
    expect(swing(0.9, 8)).toBeGreaterThan(swing(0.1, 8) * 1.15); expect(swing(0.5, 8, VEHICLES.quad.turn)).toBeGreaterThan(swing(0.5, 8, VEHICLES.truck.turn) * 1.3);
  });
  it('drifts with the handbrake, more on snow, and keeps to the road', () => {
    const slide = (grip: number, brake: boolean) => { const m = { ...still(), vs: 12 }; go({ x: 1, y: 1 }, { kind: 'motor', accel: 4, top: 12, radius: 5, skill: 0.5, grip, brake }, 0.5, 60, m); return Math.abs(m.face - Math.atan2(m.vl, m.vs)); };
    expect(slide(1, true)).toBeGreaterThan(slide(1, false) + 0.15); expect(slide(0.2, false)).toBeGreaterThan(slide(1, false) + 0.02);
    const { sim, r } = car('sportscar', 90); hold(sim, 0, 1); run(sim, 2); hold(sim, 1, 1); expect(sim.command(0, { t: 'brake', on: true })).toBe(true); const v = r.speed; run(sim, 0.6); expect(r.speed).toBeLessThan(v); expect(Math.abs(r.lat)).toBeLessThanOrEqual(sim.edge(r).half); sim.command(0, { t: 'brake', on: false });
  });
  it('gives the legs back at once when the racer gets out', () => {
    const { sim, r } = car('motorcycle'); hold(sim, 0, 1); run(sim, 1); expect(ownView(sim, 0)!.drive.kind).toBe('motor'); sim.command(0, { t: 'brake', on: true });
    expect(sim.command(0, { t: 'exit' })).toBe(true); expect(ownView(sim, 0)!.drive).toMatchObject({ kind: 'foot', brake: false }); hold(sim, 1, 0); run(sim, 0.3); expect(deg(r.body.face)).toBeGreaterThan(60);
  });
});

describe('the same keys elsewhere', () => {
  it('swims in every direction, and faster with sprint', () => {
    const { sim, r } = alone((t) => t === 'river'), s = r.s; hold(sim, 0, 1); run(sim, 1); const v = r.speed; expect(r.s).toBeGreaterThan(s + 0.8); sim.command(0, { t: 'sprint', on: true }); run(sim, 0.6); expect(r.speed).toBeGreaterThan(v * 1.1);
    const lat = r.lat; hold(sim, -1, 0); run(sim, 1); expect(r.lat).toBeLessThan(lat - 0.5); const back = r.s; hold(sim, 0, -1); run(sim, 1.2); expect(r.s).toBeLessThan(back);
  });
  it('climbs up, down and across facing the wall, and Space reaches for the next hold', () => {
    const { sim, r } = alone((t) => t === 'climb'); hold(sim, 0, 1); run(sim, 1); const s = r.s; run(sim, 0.35); const plain = r.s - s, wind = r.wind; expect(plain).toBeGreaterThan(0.2);
    expect(sim.command(0, { t: 'jump', side: 0 })).toBe(true); expect(sim.command(0, { t: 'jump', side: 0 })).toBe(false); const at = r.s; run(sim, 0.35); expect(r.s - at).toBeGreaterThan(plain + 0.3); expect(r.wind).toBeLessThan(wind - 5);
    hold(sim, 1, 0); run(sim, 0.5); expect(r.lat).toBeGreaterThan(0.2); expect(Math.abs(r.body.face)).toBeLessThan(0.05); const top = r.s; hold(sim, 0, -1); run(sim, 0.8); expect(r.s).toBeLessThan(top);
  });
  it('gives a fighter footwork that matters', () => {
    const { sim, r } = alone(); startNpcFight(sim, r, [], null, { name: 'Bandit', power: 50, count: 1 });
    hold(sim, 0, 1); run(sim, 0.4); expect(r.body.fy).toBeGreaterThan(0.9); const seen = fastRows(sim)[0], p = worldPos(sim.edge(r), r.s, r.lat); expect(Math.hypot(seen[0] - p.x, seen[1] - p.y)).toBeGreaterThan(0.5);
    hold(sim, 0, -1); run(sim, 0.5); expect(r.body.fy).toBeLessThan(-0.4); hold(sim, 1, 0); run(sim, 0.25); expect(r.body.dodge).toBeGreaterThan(0.5); expect(r.body.fx).toBeGreaterThan(0.4);
    hold(sim, 0, 0); run(sim, 0.8); expect(r.body.dodge).toBeLessThan(0.2);
  });
});

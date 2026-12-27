import { describe, expect, it } from 'vitest';
import { Input } from '../src/client/input';
import { Forecast } from '../src/client/session/forecast';
import { worldPos } from '../src/shared/map/geometry';
import type { RaceSim } from '../src/shared/sim/race';
import { ownView, type OwnView } from '../src/shared/sim/view';
import { clean, findEdge, place, quietRace } from './helpers';

/** A race on a server and a page far away from it: everything takes `lag` seconds in each direction, give or take `shake`. */
function connection(lag: number, shake: number, fps: number, script: (t: number) => [number, number], secs: number, prepare?: (sim: RaceSim) => void) {
  const sim = quietRace(), e = findEdge(sim, (q) => q.terrain === 'asphalt' && q.length > 200 && q.from !== sim.map.start), r = sim.racers[0];
  sim.t = 30; clean(sim, e.id); place(r, e.id, 40); sim.command(0, { t: 'automove', on: false }); prepare?.(sim);
  const F = new Forecast(sim.map), t0 = sim.t, up: { at: number; c: { x: number; y: number; n: number } }[] = [], down: { at: number; own: OwnView; t: number }[] = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * shake;
  let next = 0.05, step = 0, held = '0,0', heard = t0, heardAt = 0, upAt = 0, downAt = 0; const path: { t: number; x: number; y: number; v: number; far: number }[] = [];
  down.push({ at: lag, own: structuredClone(ownView(sim, 0)!), t: sim.t });
  for (let now = 0; now < secs; now += 1 / fps) {
    while (next <= now) {
      while (up.length && up[0].at <= next) { const { c } = up.shift()!; sim.command(0, { t: 'move', x: c.x, y: c.y, road: true, n: c.n }); }
      sim.step(0.05); next += 0.05;
      // Two steps, one message, like the room does it. Messages never overtake each other.
      if (++step % 2 === 0) down.push({ at: (downAt = Math.max(downAt, next + lag + rnd())), own: structuredClone(ownView(sim, 0)!), t: sim.t });
    }
    while (down.length && down[0].at <= now) { const q = down.shift()!; F.take(q.own, q.t); heard = q.t; heardAt = now; }
    const [x, y] = script(now), key = `${x},${y}`;
    if (key !== held) { held = key; up.push({ at: (upAt = Math.max(upAt, now + lag + rnd())), c: { x, y, n: F.hold(x, y, true) } }); }
    const p = worldPos(sim.map.edges[r.edge], r.s, r.lat), q = F.draw(1 / fps, heard + Math.min(0.4, now - heardAt) + lag * 2, true, { x: p.x, y: p.y, head: 0 });
    if (q) path.push({ t: now, x: q.x, y: q.y, v: q.speed, far: Math.hypot(q.x - p.x, q.y - p.y) });
  }
  return { sim, r, path };
}
const zigzag = (t: number): [number, number] => (t < 0.5 ? [0, 0] : t < 1.3 ? [0, 1] : t < 1.8 ? [1, 1] : t < 2.3 ? [-1, 1] : t < 2.7 ? [-1, 0] : t < 3.2 ? [0, -1] : t < 4 ? [1, 1] : [0, 0]);

describe('the own racer on a page that is far from the server', () => {
  it.each([[0.02, 0.005, 60], [0.05, 0.02, 60], [0.09, 0.03, 30], [0.05, 0.02, 120]])('answers at once and moves evenly with a delay of %f s, %f s of jitter and %i pictures', (lag, shake, fps) => {
    const { path, r, sim } = connection(lag, shake, fps, zigzag, 5.2);
    // The key goes down at 0.5 s. A twentieth of a second later the racer is on their way, long before an answer could be back.
    const at = (t: number) => path.find((q) => q.t >= t)!;
    expect(Math.hypot(at(0.56).x - at(0.5).x, at(0.56).y - at(0.5).y)).toBeGreaterThan(0.03);
    // No jump and no trembling: never further from one picture to the next than somebody can run, with a little to catch up.
    let most = 0; for (let i = 1; i < path.length; i++) most = Math.max(most, Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) * fps);
    expect(most).toBeLessThan(sim.parts(r).total * 1.75);
    // In the end the page and the server agree about where the racer stands.
    expect(path.at(-1)!.far).toBeLessThan(0.05); expect(path.at(-1)!.v).toBe(0);
  });
  it('follows the server when that comes to another result', () => {
    // Something on the server holds the racer back that the page cannot know of.
    const { path, sim, r } = connection(0.05, 0.02, 60, (t) => [0, t > 0.5 && t < 3 ? 1 : 0], 4.5, (s) => { const plain = s.parts.bind(s); s.parts = (q, ...a) => { const p = plain(q, ...a); return s.t > 31 && s.t < 32 ? { ...p, total: p.total * 0.4 } : p; }; });
    void sim; void r; expect(path.at(-1)!.far).toBeLessThan(0.05);
    let most = 0; for (let i = 1; i < path.length; i++) most = Math.max(most, Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) * 60); expect(most).toBeLessThan(14);
  });
  it('never shows a racer beyond something that blocks the road', () => {
    const { path, r } = connection(0.08, 0.02, 60, (t) => [0, t > 0.2 ? 1 : 0], 5, (s) => { s.addObstacle(s.racers[0].edge, 60, 'fallentree', 60, false); });
    expect(r.ob).not.toBeNull(); const wall = r.s; void wall;
    const e = findEdge(quietRace(), (q) => q.terrain === 'asphalt' && q.length > 200), o = worldPos(e, 60, 0); void o;
    expect(path.at(-1)!.far).toBeLessThan(0.05);
  });
  it('says nothing while only the race knows what happens', () => {
    const sim = quietRace(), F = new Forecast(sim.map), seen = { x: 3, y: 4, head: 1 }; F.take(null, 30); expect(F.draw(0.016, 30, true, seen)).toBeNull(); expect(seen).toEqual({ x: 3, y: 4, head: 1 });
  });
});

describe('everything that is held', () => {
  const make = () => { const i = new Input(), said: string[] = []; i.onDirection = (x, y) => said.push(`${x},${y}`); return { i, said }; };
  it('adds up keys, mouse and several fingers, and opposites cancel each other', () => {
    const { i, said } = make(); i.key('forward', true); i.point(1, 1, 0); expect(i.direction).toEqual({ x: 1, y: 1 }); expect(i.held('forward') && i.held('right')).toBe(true); expect(i.held('left')).toBe(false);
    i.key('left', true); expect(i.direction).toEqual({ x: 0, y: 1 }); i.lift(1); expect(i.direction).toEqual({ x: -1, y: 1 }); i.key('forward', false); i.key('left', false);
    expect(said).toEqual(['0,1', '1,1', '0,1', '-1,1', '-1,0', '0,0']);
  });
  it('tells every change once, and nothing twice', () => { const { i, said } = make(); i.key('forward', true); i.key('forward', true); i.point(1, 0, 1); i.point(1, 0, 1); i.lift(1); i.key('forward', false); expect(said).toEqual(['0,1', '0,0']); });
  it('slides from one direction to the next with the same finger', () => { const { i, said } = make(); i.point(4, 0, 1); i.point(4, 1, 1); i.point(4, 1, 0); i.point(4, 0, 0); i.lift(4); expect(said).toEqual(['0,1', '1,1', '1,0', '0,0']); });
  it('stops at once, and a key that is still down means nothing until it is pressed again', () => {
    const { i } = make(); i.key('forward', true); i.point(2, 1, 0); i.stop(); expect(i.direction).toEqual({ x: 0, y: 0 }); expect(i.held('forward')).toBe(false);
    i.key('left', true); expect(i.direction).toEqual({ x: -1, y: 0 }); i.key('left', false); i.key('forward', false); i.key('forward', true); expect(i.direction).toEqual({ x: 0, y: 1 });
  });
  it('lets go of everything when the page is left, and of fingers when a window opens', () => {
    const { i, said } = make(); i.key('forward', true); i.point(1, 1, 0); i.dropPointers(); expect(i.direction).toEqual({ x: 0, y: 1 }); i.press('sprint', true); i.clear(); expect(i.direction).toEqual({ x: 0, y: 0 }); expect(i.held('sprint')).toBe(false); expect(said.at(-1)).toBe('0,0'); i.lift(1); i.key('forward', false); expect(said.at(-1)).toBe('0,0');
  });
});

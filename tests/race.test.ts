import { describe, expect, it } from 'vitest';
import { RaceSim } from '../src/shared/sim/race';
import { WORLD_EVENTS, forceEvent } from '../src/shared/sim/world';
import { detailOf, fastRows, selfView } from '../src/shared/sim/view';

describe('a full race', () => {
  const results = [101, 202, 303].map((seed) => {
    const sim = new RaceSim({ seed, raceSeed: seed + 5 });
    const rows: number[] = [];
    const seen = { fast: new Set<number>(), act: new Set<number>(), back: 0 };
    let k = 0;
    const cp = sim.racers.map(() => 0);
    while (sim.phase !== 'finished' && sim.t < 7200) {
      sim.step(0.2);
      if (++k % 50) continue;
      const f = fastRows(sim);
      rows.push(f.length);
      for (const r of f) { seen.act.add(r[7]); if (!Number.isFinite(r[0] + r[1] + r[8] + r[12])) throw new Error('Bad number in a frame'); }
      sim.racers.forEach((r, i) => { if (r.checkpoint < cp[i]) seen.back++; cp[i] = r.checkpoint; });
    }
    return { sim, rows, seen };
  });
  it('is completed by all 15 competitors in a sensible time', () => {
    for (const { sim } of results) {
      expect(sim.phase).toBe('finished');
      const t = sim.racers.map((r) => r.finishTime!);
      expect(t.every((x) => x > 0)).toBe(true);
      expect(Math.min(...t) / 60).toBeGreaterThan(20);
      expect(Math.max(...t) / 60).toBeLessThan(60);
    }
  });
  it('makes everybody cross two mountains and swim two rivers', () => {
    for (const { sim } of results) for (const r of sim.racers) { expect(r.crossings.mountain).toBeGreaterThanOrEqual(2); expect(r.crossings.river).toBeGreaterThanOrEqual(2); }
  });
  it('always lists all 15 racers for the leaderboard and the minimap', () => {
    for (const { sim, rows } of results) {
      expect(rows.every((n) => n === 15)).toBe(true);
      expect([...sim.ranking].sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i));
      const t = sim.ranking.map((i) => sim.racers[i].finishTime!);
      expect(t).toEqual([...t].sort((a, b) => a - b));
      expect(sim.racers.map((r) => r.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    }
  });
  it('tells a different story each time', () => {
    expect(new Set(results.map((r) => r.sim.ranking.join())).size).toBe(3);
    const again = new RaceSim({ seed: 101, raceSeed: 9999 });
    while (again.phase !== 'finished' && again.t < 7200) again.step(0.25);
    expect(again.ranking.join()).not.toBe(results[0].sim.ranking.join());
  });
  it('shows a wide variety of activities', () => { for (const { seen } of results) expect(seen.act.size).toBeGreaterThan(18); });
});

describe('ranking', () => {
  it('uses course progress, so a longer road never earns a better place', () => {
    const sim = new RaceSim({ seed: 8, countdown: 0 });
    const five = sim.map.nodes[sim.map.edges[sim.map.nodes[sim.map.start].out[0]].to];
    const roads = five.out.map((i) => sim.map.edges[i]).sort((a, b) => a.length - b.length);
    const [short, long] = [roads[0], roads[4]];
    sim.racers.forEach((r) => { r.edge = short.id; r.s = 1; r.atNode = null; });
    const [a, b] = [sim.racers[0], sim.racers[1]];
    a.edge = short.id; a.s = short.length * 0.6;
    b.edge = long.id; b.s = long.length * 0.55;
    a.stats.distance = 100; b.stats.distance = 900;
    sim.step(0.05);
    expect(b.s).toBeGreaterThan(0);
    expect(a.rank).toBeLessThan(b.rank);
  });
});

describe('world events', () => {
  it('can all be triggered without blocking the course', () => {
    const sim = new RaceSim({ seed: 77 });
    while (sim.t < 400) sim.step(0.25);
    const fired = WORLD_EVENTS.filter((e) => { for (let k = 0; k < 40; k++) { if (forceEvent(sim, e.id)) return true; for (let q = 0; q < 40; q++) sim.step(0.25); } return false; });
    expect(fired.map((e) => e.id)).toEqual(WORLD_EVENTS.map((e) => e.id));
    while (sim.phase !== 'finished' && sim.t < 7200) sim.step(0.25);
    expect(sim.phase).toBe('finished');
  });
});

describe('views', () => {
  it('reflect live simulation state', () => {
    const sim = new RaceSim({ seed: 9, countdown: 0, humans: [{ racer: 3, name: 'Tester' }] });
    for (let k = 0; k < 400; k++) sim.step(0.05);
    const a = detailOf(sim, sim.racers[3]);
    const f = fastRows(sim)[3];
    for (let k = 0; k < 100; k++) sim.step(0.05);
    const b = detailOf(sim, sim.racers[3]);
    expect(b.name).toBe('Tester');
    expect(b.hunger).toBeLessThan(a.hunger);
    expect(b.distance).toBeGreaterThan(a.distance);
    expect(fastRows(sim)[3][12]).toBeGreaterThan(f[12]);
    const self = selfView(sim, 3)!;
    expect(self.junction?.routes.length).toBe(5);
    expect(self.speed!.total).toBeGreaterThan(0);
  });
});

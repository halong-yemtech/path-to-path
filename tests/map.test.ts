import { describe, expect, it } from 'vitest';
import { TERRAIN } from '../src/shared/data/terrain';
import { BUILDING_IDS } from '../src/shared/data/buildings';
import { BASE_RUN, generateMap } from '../src/shared/map/generate';
import { canCloseRoad, minCrossings, reach, topo, validateMap } from '../src/shared/map/validate';
import { RaceSim } from '../src/shared/sim/race';

const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 1);
const maps = seeds.map((s) => generateMap(s));

describe('generated islands', () => {
  it('are valid: every location reaches the finish and nobody can be trapped', () => {
    for (const m of maps) {
      expect(validateMap(m).errors).toEqual([]);
      expect(topo(m)).not.toBeNull();
      expect(reach(m, m.finish, (e) => !e.hidden, true).size).toBe(m.nodes.length);
    }
  });
  it('take 30 seconds to reach the first junction at standard running speed', () => {
    for (const m of maps) expect(m.edges[m.nodes[m.start].out[0]].length / BASE_RUN).toBeCloseTo(30, 0);
  });
  it('split into exactly five routes at the first junction', () => {
    for (const m of maps) {
      const first = m.nodes[m.edges[m.nodes[m.start].out[0]].to];
      expect(first.out.length).toBe(5);
      expect(first.out.map((e) => m.edges[e].route)).toEqual(['A', 'B', 'C', 'D', 'E']);
      expect(new Set(first.out.map((e) => m.edges[e].to)).size).toBe(5);
    }
  });
  it('repeatedly diverge and reconverge', () => {
    for (const m of maps) { const r = validateMap(m); expect(r.layersDiverge).toBeGreaterThanOrEqual(6); expect(r.layersMerge).toBeGreaterThanOrEqual(6); }
  });
  it('have about 20 checkpoints and more than 60 locations', () => {
    for (const m of maps) { expect(m.nodes.length).toBeGreaterThanOrEqual(60); expect(m.checkpoints).toBeGreaterThanOrEqual(18); expect(m.checkpoints).toBeLessThanOrEqual(24); }
  });
  it('force two mountain and two river crossings on every path', () => {
    for (const m of maps) { expect(minCrossings(m, 'mountain')).toBeGreaterThanOrEqual(2); expect(minCrossings(m, 'river')).toBeGreaterThanOrEqual(2); }
  });
  it('never allow a vehicle from start to finish', () => {
    for (const m of maps) expect(reach(m, m.start, (e) => TERRAIN[e.terrain].vehicles).has(m.finish)).toBe(false);
  });
  it('contain every kind of building', () => {
    for (const m of maps) { const t = new Set(m.nodes.flatMap((n) => n.buildings.map((b) => b.type))); expect(BUILDING_IDS.filter((b) => !t.has(b))).toEqual([]); }
  });
  it('are deterministic per seed and differ between seeds', () => {
    expect(JSON.stringify(generateMap(42))).toBe(JSON.stringify(generateMap(42)));
    expect(JSON.stringify(generateMap(42).nodes)).not.toBe(JSON.stringify(generateMap(43).nodes));
  });
  it('stay passable however many roads are closed', () => {
    for (const m of maps.slice(0, 12)) {
      const closed = new Set<number>();
      for (const e of m.edges) if (canCloseRoad(m, closed, e.id)) closed.add(e.id);
      expect(closed.size).toBeGreaterThan(10);
      expect(reach(m, m.finish, (e) => !e.hidden && !closed.has(e.id), true).size).toBe(m.nodes.length);
    }
  });
  it('never close mandatory crossings during a race', () => {
    const sim = new RaceSim({ seed: 5 });
    for (const e of sim.map.edges) if (e.crossing) expect(canCloseRoad(sim.map, new Set(), e.id)).toBe(false);
  });
});

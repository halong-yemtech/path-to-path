import { describe, expect, it } from 'vitest';
import { BUILDINGS, BUILDING_IDS } from '../src/shared/data/buildings';
import { ITEMS } from '../src/shared/data/items';
import { TERRAIN } from '../src/shared/data/terrain';
import { VEHICLES, type VehicleId } from '../src/shared/data/vehicles';
import { GLYPH } from '../src/client/art/icons';
import { addItem, damageGear, failObstacle, leaveVehicle, trailChance } from '../src/shared/sim/actions';
import { RaceSim } from '../src/shared/sim/race';
import { ACTS, detailOf, selfView } from '../src/shared/sim/view';
import type { Command, Racer } from '../src/shared/sim/types';
import { clean, findEdge, mapOf, place, quietRace, run } from './helpers';

const road = (sim: RaceSim) => findEdge(sim, (e) => e.terrain === 'asphalt' && e.from !== sim.map.start && e.length > 220);
/** Give a racer their own vehicle on the road they are on. */
function drive(sim: RaceSim, r: Racer, type: VehicleId) {
  const v = sim.addVehicle(type, -1, r.edge, r.s);
  v.driver = r.id; r.vehicle = v.id; v.cargo = [];
  return v;
}
function pair(a: VehicleId | null = null, b: VehicleId | null = null) {
  const sim = quietRace(), e = road(sim), [r, q] = sim.racers;
  place(r, e.id, 100); place(q, e.id, 96);
  r.autoMove = q.autoMove = false; r.inv = []; q.inv = [];
  return { sim, e, r, q, v: a && drive(sim, r, a), w: b && drive(sim, q, b) };
}

describe('vehicle storage', () => {
  it('takes what the pack cannot hold, up to its own number of slots', () => {
    const { sim, r, v } = pair('car');
    while (sim.freeSlots(r) > 0) r.inv.push({ item: 'rope', qty: 1, lvl: 1 });
    for (let i = 0; i < VEHICLES.car.storage; i++) expect(addItem(sim, r, 'grapple', 1)).toBe(true);
    expect(v!.cargo.length).toBe(VEHICLES.car.storage);
    expect(addItem(sim, r, 'grapple', 1)).toBe(false);
  });
  it('is loaded and unloaded by hand, and lightens the load', () => {
    const { sim, r, v } = pair('car');
    r.inv = [{ item: 'chainsaw', qty: 1, lvl: 2 }];
    const before = detailOf(sim, r).weight;
    expect(sim.command(0, { t: 'stow', slot: 0 })).toBe(true);
    expect(r.inv).toEqual([]); expect(v!.cargo).toEqual([{ item: 'chainsaw', qty: 1, lvl: 2 }]);
    expect(detailOf(sim, r).weight).toBeLessThan(before);
    expect(detailOf(sim, r).vehicle).toMatchObject({ storage: VEHICLES.car.storage, cargo: [{ item: 'chainsaw' }] });
    expect(sim.command(0, { t: 'unstow', slot: 0 })).toBe(true);
    expect(r.inv).toEqual([{ item: 'chainsaw', qty: 1, lvl: 2 }]); expect(v!.cargo).toEqual([]);
    expect(sim.command(0, { t: 'unstow', slot: 0 })).toBe(false);
  });
  it('comes along when there is room, and stays with an abandoned vehicle when there is not', () => {
    const { sim, r, v } = pair('truck');
    v!.cargo = [{ item: 'rope', qty: 1, lvl: 1 }, { item: 'plank', qty: 1, lvl: 1 }];
    while (sim.freeSlots(r) > 1) r.inv.push({ item: 'machete', qty: 1, lvl: 1 });
    leaveVehicle(sim, r);
    expect(sim.freeSlots(r)).toBe(0); expect(v!.cargo.length).toBe(1);
    // Whoever takes the vehicle next takes over what is in it.
    const q = sim.racers[1];
    place(q, r.edge, r.s);
    expect(sim.command(1, { t: 'take', id: v!.id })).toBe(true);
    run(sim, 8);
    expect(q.vehicle).toBe(v!.id); expect(v!.cargo.length).toBe(1);
  });
});

describe('cooperation on the road', () => {
  it('swaps two vehicles when both agree, and everybody keeps their own things', () => {
    const { sim, r, q, v, w } = pair('car', 'quad');
    v!.cargo = [{ item: 'rope', qty: 1, lvl: 1 }];
    expect(selfView(sim, 0)!.near.find((n) => n.id === 1)!.swap).toBe(true);
    expect(sim.command(0, { t: 'swap', target: 1 })).toBe(true);
    const o = sim.offers.find((x) => x.kind === 'swap')!;
    expect(sim.command(1, { t: 'offer', id: o.id, accept: true })).toBe(true);
    expect([r.vehicle, q.vehicle]).toEqual([w!.id, v!.id]);
    expect(w!.driver).toBe(0); expect(v!.driver).toBe(1);
    expect(w!.cargo.map((s) => s.item)).toEqual(['rope']); expect(v!.cargo).toEqual([]);
  });
  it('does not swap two of a kind, or without a vehicle', () => {
    const same = pair('car', 'car'), none = pair('car');
    expect(same.sim.command(0, { t: 'swap', target: 1 })).toBe(false);
    expect(none.sim.command(0, { t: 'swap', target: 1 })).toBe(false);
  });
  it('lets racers tell each other about hidden trails and obstacles, once in a while', () => {
    const { sim, r, q } = pair();
    const trail = sim.map.edges.filter((e) => e.hidden).at(-1)!, ob = sim.obstacles.find((o) => !o.seen && !o.cleared && sim.map.edges[o.edge].from === trail.from) ?? sim.obstacles.filter((o) => !o.seen).at(-1)!;
    r.known.add(trail.id); r.scouted.add(ob.id);
    const was = { rel: q.rel[0], rep: r.rep };
    expect(selfView(sim, 0)!.near.find((n) => n.id === 1)!.tell).toBeGreaterThanOrEqual(2);
    expect(sim.command(0, { t: 'guide', target: 1 })).toBe(true);
    expect(q.known.has(trail.id)).toBe(true); expect(q.scouted.has(ob.id)).toBe(true);
    expect(q.rel[0]).toBeGreaterThan(was.rel); expect(r.rep).toBeGreaterThan(was.rep);
    expect(sim.command(0, { t: 'guide', target: 1 })).toBe(false);
  });
  it('builds a reputation that others react to', () => {
    const { sim, r, q } = pair();
    r.inv = [{ item: 'water', qty: 1, lvl: 1 }];
    sim.command(0, { t: 'trade', target: 1, give: { item: 'water' }, want: {} });
    sim.command(1, { t: 'offer', id: sim.offers[0].id, accept: true });
    expect(q.inv[0].item).toBe('water'); expect(r.rep).toBeGreaterThan(0);
    const kind = r.rep;
    r.money = q.money = 100;
    expect(sim.command(0, { t: 'challenge', target: 1, stake: { k: 'money', amount: 35 } })).toBe(true);
    expect(r.rep).toBeLessThan(kind);
    expect(detailOf(sim, q)).toMatchObject({ rep: expect.any(Number), strategy: 'steady' });
  });
});

describe('answering a challenge', () => {
  const setup = () => { const p = pair(); p.r.money = p.q.money = 100; p.sim.command(1, { t: 'challenge', target: 0, stake: { k: 'money', amount: 35 } }); return { ...p, o: p.sim.offers[0] }; };
  it('gives people time, and starts the fight when nobody answers', () => {
    const { sim, r, o } = setup();
    expect(o.until - sim.t).toBeGreaterThanOrEqual(9);
    run(sim, 10.5);
    expect(r.combat).not.toBeNull(); expect(r.money).toBe(100);
  });
  it('accepting hands over the stake, refusing means a fight', () => {
    const a = setup(); a.sim.command(0, { t: 'offer', id: a.o.id, accept: true });
    expect(a.r.money).toBe(65); expect(a.q.money).toBe(135); expect(a.r.combat).toBeNull();
    const b = setup(); b.sim.command(0, { t: 'offer', id: b.o.id, accept: false });
    expect(b.r.money).toBe(100); expect(b.r.combat).not.toBeNull();
  });
});

describe('a vehicle that cannot drive on this road', () => {
  // A skateboard won on a sand road once left an AI racer standing there for the rest of the race.
  const sand = () => {
    const sim = quietRace(), e = findEdge(sim, (q) => q.terrain === 'sand'), [r, q] = sim.racers;
    place(r, e.id, 60); place(q, e.id, 57); r.inv = []; q.inv = []; r.money = q.money = 0;
    return { sim, e, r, q };
  };
  it('is no stake, no swap and nothing to get into', () => {
    const { sim, r, q } = sand(), v = drive(sim, q, 'skateboard'); drive(sim, r, 'quad');
    expect(selfView(sim, 0)!.near.find((n) => n.id === 1)).toMatchObject({ swap: false, stakes: [] });
    expect(sim.command(0, { t: 'swap', target: 1 })).toBe(false);
    expect(sim.command(0, { t: 'challenge', target: 1, stake: { k: 'vehicle', id: v.id } })).toBe(false);
    v.driver = -1; q.vehicle = null; v.edge = q.edge; v.s = q.s;
    expect(sim.command(1, { t: 'take', id: v.id })).toBe(false);
  });
  it('never holds a racer in place, however they got it', () => {
    const { sim, e, r } = sand(); clean(sim, e.id);
    drive(sim, r, 'skateboard');
    const at = r.s; run(sim, 6);
    expect(r.vehicle).toBeNull(); expect(r.s === at && r.edge === e.id).toBe(false);
  });
});

describe('failing', () => {
  it('can force a tired racer to recover, and never ends the race', () => {
    let down = 0;
    for (let k = 0; k < 60 && !down; k++) {
      const sim = quietRace(11, k + 1), r = sim.racers[0], o = sim.obstacles.find((q) => !q.cleared)!;
      place(r, o.edge, o.s - 1); r.energy = 12; r.ob = { id: o.id, fails: 0, since: sim.t } as Racer['ob'];
      failObstacle(sim, r, o, 'strength', 'Fallen tree');
      if (r.task?.data.k !== 'recover') continue;
      down++;
      run(sim, 90);
      expect(r.task?.data.k).not.toBe('recover'); expect(r.energy).toBeGreaterThan(12);
    }
    expect(down).toBe(1);
  });
  it('wears equipment down one level at a time before it is lost', () => {
    const { sim, r } = pair();
    const shoes = Object.values(ITEMS).find((i) => i.kind === 'equip' && i.slot === 'feet')!;
    r.equip = { feet: { item: shoes.id, qty: 1, lvl: 2 } };
    damageGear(sim, r); expect(r.equip.feet?.lvl).toBe(1);
    damageGear(sim, r); expect(r.equip.feet).toBeUndefined();
    expect(damageGear(sim, r)).toMatch(/scuffed/);
  });
});

describe('the fishing jetty', () => {
  it('stands before every river, on every island', () => {
    for (let s = 1; s < 40; s++) expect(mapOf(s).nodes.filter((n) => n.buildings.some((b) => b.type === 'jetty')).length).toBeGreaterThanOrEqual(2);
  });
  it('turns time into food and water', () => {
    const sim = quietRace(), r = sim.racers[0], n = sim.map.nodes.find((q) => q.buildings.some((b) => b.type === 'jetty'))!, b = n.buildings.find((q) => q.type === 'jetty')!;
    place(r, n.in[0], sim.map.edges[n.in[0]].length); r.atNode = n.id; r.inv = []; r.base.survival = 100; r.hydration = 20;
    r.visiting = { node: n.id, b: b.id } as Racer['visiting'];
    expect(sim.command(0, { t: 'do', act: 'spring' })).toBe(true); run(sim, 15);
    expect(r.hydration).toBeGreaterThan(60);
    let seen = false;
    for (let k = 0; k < 2; k++) if (sim.command(0, { t: 'do', act: 'fish' })) { sim.step(0.1); seen ||= sim.activity(r).act === 'fishing'; run(sim, 25); }
    expect(seen).toBe(true); expect(r.inv.length).toBeGreaterThan(0);
  });
});

describe('the five opening routes', () => {
  const race = (seed: number) => { const sim = new RaceSim({ seed, raceSeed: seed, map: mapOf(seed) }); while (sim.t < 75) sim.step(0.1); return sim; };
  const sims = Array.from({ length: 12 }, (_, i) => race(900 + i));
  it('all attract racers, and none of them attracts nearly everybody', () => {
    const n: Record<string, number> = {};
    for (const s of sims) for (const r of s.racers) { expect(r.opening).not.toBeNull(); n[r.opening!] = (n[r.opening!] ?? 0) + 1; }
    expect(Object.keys(n).sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(Math.max(...Object.values(n))).toBeLessThan(12 * 15 * 0.62);
  });
  it('take about the same time to the finish', () => {
    for (let s = 1; s < 40; s++) {
      const m = mapOf(s), first = m.nodes[m.edges[m.nodes[m.start].out[0]].to], eta = first.out.map((e) => m.nodes[m.edges[e].to].etaFinish);
      expect((Math.max(...eta) - Math.min(...eta)) / Math.min(...eta)).toBeLessThan(0.07);
    }
  });
  it('hide a shortcut in the forest and one in the canyon, easier to spot than others', () => {
    for (const s of sims) for (const letter of ['A', 'D'] as const) {
      const first = s.map.edges.find((e) => e.route === letter)!, cut = s.map.nodes[first.to].out.map((e) => s.map.edges[e]).find((e) => e.hidden && e.route === letter)!;
      const long = Math.min(...s.map.nodes[first.to].out.map((e) => s.map.edges[e]).filter((e) => !e.hidden).map((e) => e.length + Math.min(...s.map.nodes[e.to].out.map((q) => s.map.edges[q].length))));
      expect(cut.length).toBeLessThan(long);
      const other = s.map.edges.find((e) => e.hidden && !e.route)!;
      expect(trailChance(s, s.racers[0], cut.id)).toBeGreaterThan(trailChance(s, s.racers[0], other.id));
    }
  });
});

describe('AI racers', () => {
  it('change plans as the race develops, without dithering', () => {
    // Breaks at the roadside keep most racers fresh, so not every single race has somebody who must save their strength.
    const plans = new Set<string>();
    for (const seed of [21, 11]) {
      let turns = 0, sprints = 0;
      const sim = new RaceSim({ seed, raceSeed: seed, map: mapOf(seed) }), was = sim.racers.map((r) => ({ p: r.strategy, s: r.sprint }));
      while (sim.phase !== 'finished' && sim.t < 3600) {
        sim.step(0.1);
        sim.racers.forEach((r, i) => { plans.add(r.strategy); if (r.strategy !== was[i].p) { turns++; was[i].p = r.strategy; } if (r.sprint !== was[i].s) { sprints++; was[i].s = r.sprint; } });
      }
      expect(turns / 15).toBeLessThan(20); expect(sprints / 15).toBeLessThan(120);
    }
    expect([...plans].sort()).toEqual(['chase', 'conserve', 'protect', 'steady']);
  });
});

describe('messages from outside', () => {
  it('with nonsense in them change nothing', () => {
    const { sim, r, q } = pair('car');
    r.inv = [{ item: 'rope', qty: 1, lvl: 1 }]; r.money = q.money = 50;
    const bad = [
      { t: 'trade', target: 1, give: { money: NaN }, want: { money: 5 } }, { t: 'trade', target: 1, give: { money: -10 }, want: {} }, { t: 'trade', target: 0.5, give: { money: 1 }, want: {} },
      { t: 'stow', slot: 0.5 }, { t: 'stow', slot: '0' }, { t: 'unstow', slot: -1 }, { t: 'unequip', slot: '__proto__' }, { t: 'swap', target: 99 }, { t: 'guide', target: null }, { t: 'use', slot: NaN }, { t: 'offer', id: 1e9, accept: true }, { t: 'nothing' },
    ] as unknown as Command[];
    for (const c of bad) sim.command(0, c);
    for (const o of [...sim.offers]) sim.command(1, { t: 'offer', id: o.id, accept: true });
    expect(Number.isFinite(r.money) && Number.isFinite(q.money)).toBe(true); expect(r.money + q.money).toBe(100);
    expect(r.inv).toEqual([{ item: 'rope', qty: 1, lvl: 1 }]);
    run(sim, 1); expect(Number.isFinite(r.s)).toBe(true);
  });
});

describe('pictures', () => {
  it('exist for every building and every activity', () => {
    expect(BUILDING_IDS.filter((b) => !GLYPH[b])).toEqual([]);
    expect(ACTS.filter((a) => !GLYPH[a])).toEqual([]);
    expect(BUILDING_IDS.length).toBe(20); expect(BUILDINGS.jetty.actions.length).toBeGreaterThanOrEqual(3);
    expect(TERRAIN.river.vehicles).toBe(false);
  });
});

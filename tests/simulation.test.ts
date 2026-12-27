import { describe, expect, it } from 'vitest';
import { ATTRS, gradeOf } from '../src/shared/data/attributes';
import { ATTRIBUTE_BUDGET, CHARACTERS } from '../src/shared/data/characters';
import { ITEM_LIST } from '../src/shared/data/items';
import { ENCOUNTERS, OBSTACLE_LIST, OBSTACLE_TYPE_COUNT } from '../src/shared/data/obstacles';
import { TERRAIN } from '../src/shared/data/terrain';
import { VEHICLES, VEHICLE_IDS } from '../src/shared/data/vehicles';
import * as actions from '../src/shared/sim/actions';
import { vehicleValue } from '../src/shared/sim/ai';
import { combinedAbility, energyMultiplier, speedParts, successChance } from '../src/shared/sim/formulas';
import { RaceSim } from '../src/shared/sim/race';
import { clean, findEdge, place, quietRace, run } from './helpers';

describe('game data', () => {
  it('meets the content minimums', () => {
    expect(CHARACTERS.length).toBe(15);
    expect(VEHICLE_IDS.length).toBeGreaterThanOrEqual(12);
    expect(OBSTACLE_TYPE_COUNT).toBeGreaterThanOrEqual(50);
    expect(ENCOUNTERS.length).toBe(15);
    expect(ITEM_LIST.length).toBeGreaterThanOrEqual(40);
  });
  it('gives characters comparable budgets and unique identities', () => {
    for (const c of CHARACTERS) {
      const sum = ATTRS.reduce((s, a) => s + c.attrs[a], 0);
      expect(Math.abs(sum - ATTRIBUTE_BUDGET) / ATTRIBUTE_BUDGET).toBeLessThan(0.05);
      for (const a of ATTRS) { expect(c.attrs[a]).toBeGreaterThanOrEqual(1); expect(c.attrs[a]).toBeLessThanOrEqual(100); }
    }
    expect(new Set(CHARACTERS.map((c) => c.color)).size).toBe(15);
    expect(new Set(CHARACTERS.map((c) => c.ability.name)).size).toBe(15);
  });
  it('gives the fourteen specialists an S+ signature attribute', () => {
    const sig = ['speed', 'intelligence', 'strength', 'swimming', 'driving', 'climbing', 'mechanical', 'survival', 'cycling', 'agility', 'combat', 'negotiation', 'luck', 'recovery'] as const;
    sig.forEach((a, i) => expect(gradeOf(CHARACTERS[i].attrs[a])).toBe('S+'));
    expect(Math.max(...ATTRS.map((a) => CHARACTERS[14].attrs[a]))).toBeLessThan(75);
  });
  it('grades attributes as specified', () => {
    expect([1, 10, 11, 25, 26, 40, 41, 55, 56, 70, 71, 85, 86, 95, 96, 100].map(gradeOf)).toEqual(['F', 'F', 'E', 'E', 'D', 'D', 'C', 'C', 'B', 'B', 'A', 'A', 'S', 'S', 'S+', 'S+']);
  });
  it('uses the specified energy tiers', () => {
    expect([100, 80, 79, 60, 59, 40, 39, 20, 19, 1, 0].map(energyMultiplier)).toEqual([1, 1, 0.9, 0.9, 0.75, 0.75, 0.55, 0.55, 0.3, 0.3, 0]);
  });
  it('gives every obstacle at least two different solutions', () => {
    for (const o of OBSTACLE_LIST) expect(o.opts.length).toBeGreaterThanOrEqual(2);
  });
});

describe('the start', () => {
  it('has exactly 15 competitors who all begin moving in the same step', () => {
    const sim = new RaceSim({ seed: 3 });
    expect(sim.racers.length).toBe(15);
    const at = sim.racers.map((r) => ({ edge: r.edge, s: r.s }));
    expect(new Set(at.map((p) => `${p.edge}:${p.s}`)).size).toBe(1);
    while (sim.t < -0.05) { sim.step(0.05); expect(sim.racers.every((r) => r.s === 0)).toBe(true); }
    sim.step(0.1); sim.step(0.05);
    expect(sim.phase).toBe('racing');
    expect(sim.racers.every((r) => r.s > 0)).toBe(true);
  });
  it('brings everybody to the junction in roughly 30 seconds, faster characters first', () => {
    const sim = quietRace();
    clean(sim, sim.racers[0].edge);
    const at: number[] = [];
    for (let t = 0; t < 60; t += 0.05) { sim.step(0.05); for (const r of sim.racers) if (at[r.id] === undefined && r.atNode !== null) at[r.id] = sim.t; if (at.filter((x) => x !== undefined).length === 15) break; }
    expect(Math.min(...at)).toBeGreaterThan(24);
    expect(Math.max(...at)).toBeLessThan(37);
    expect(at[0]).toBe(Math.min(...at));
  });
});

describe('attributes change the race', () => {
  const q = (sim: RaceSim, terrain: 'asphalt' | 'climb' | 'river') => ({ terrain, weather: sim.weather, time: 0, pace: 2 as const, vehicle: null });
  it('on foot, on rock and in water', () => {
    const sim = quietRace();
    const v = (id: number, t: 'asphalt' | 'climb' | 'river') => speedParts(sim.racers[id], q(sim, t)).total;
    expect(v(0, 'asphalt')).toBeGreaterThan(v(2, 'asphalt') * 1.12);
    expect(v(5, 'climb')).toBeGreaterThan(v(4, 'climb') * 1.4);
    expect(v(3, 'river')).toBeGreaterThan(v(2, 'river') * 1.4);
  });
  it('so a sprinter struggles in a sports car while a racing driver flies', () => {
    const sim = quietRace();
    const car = sim.addVehicle('sportscar', 1, -1, 0);
    const drive = (id: number) => speedParts(sim.racers[id], { ...q(sim, 'asphalt'), vehicle: car }).total;
    expect(drive(4)).toBeGreaterThan(drive(0) * 1.8);
    expect(speedParts(sim.racers[0], q(sim, 'asphalt')).total).toBeGreaterThan(speedParts(sim.racers[4], q(sim, 'asphalt')).total);
  });
  it('total speed is the product of its published parts', () => {
    const sim = quietRace();
    const p = speedParts(sim.racers[6], q(sim, 'asphalt'));
    expect(p.total).toBeCloseTo(p.base * p.skill * p.vehicle * p.terrain * p.energy * p.weather * p.equipment * p.ability * p.pace * p.condition, 6);
  });
  it('low energy and heavy packs slow a racer down', () => {
    const sim = quietRace();
    const r = sim.racers[7];
    const fresh = speedParts(r, q(sim, 'asphalt')).total;
    r.energy = 30;
    expect(speedParts(r, q(sim, 'asphalt')).total / fresh).toBeCloseTo(0.55, 2);
    r.energy = 100;
    for (const i of ['chainsaw', 'toolbox', 'plank', 'fuelcan', 'fuelcan', 'chainsaw']) r.inv.push({ item: i, qty: 1, lvl: 1 });
    r.gear = null;
    expect(speedParts(r, q(sim, 'asphalt')).total).toBeLessThan(fresh * 0.97);
  });
});

describe('obstacles', () => {
  it('follow the published success formula and stay within 5 to 95 percent', () => {
    const sim = quietRace();
    const r = sim.racers[14];
    r.fatigue = 0;
    const c = successChance(r, 'strength', 60, sim.weather);
    expect(c.chance).toBeCloseTo(50 + (r.base.strength - 60) * 0.7, 5);
    expect(successChance(r, 'strength', 400, sim.weather).chance).toBe(5);
    expect(successChance(r, 'strength', -400, sim.weather).chance).toBe(95);
  });
  it('get easier with cooperation', () => {
    const sim = quietRace();
    const [a, b, c] = [sim.racers[1], sim.racers[2], sim.racers[14]];
    expect(combinedAbility([40, 80, 60, 50, 30])).toBeCloseTo(80 + 60 * 0.7 + 50 * 0.5 + 40 * 0.3 + 30 * 0.3);
    const alone = successChance(a, 'strength', 60, sim.weather).chance;
    const two = successChance(a, 'strength', 60, sim.weather, { helpers: [b] }).chance;
    expect(two).toBeGreaterThan(alone + 15);
    expect(successChance(a, 'strength', 75, sim.weather, { helpers: [b, c] }).chance).toBeGreaterThanOrEqual(successChance(a, 'strength', 75, sim.weather, { helpers: [b] }).chance);
  });
  it('really resolve better together over many attempts', () => {
    const rate = (help: boolean) => {
      let wins = 0;
      for (let k = 0; k < 160; k++) {
        const sim = quietRace(11, k + 1);
        const e = findEdge(sim, (x) => x.terrain === 'asphalt' && x.length > 200 && x.from !== sim.map.start);
        clean(sim, e.id);
        const o = sim.addObstacle(e.id, 50, 'roadblock', 62, true);
        const [a, b] = [sim.racers[1], sim.racers[2]];
        for (const r of [a, b]) { place(r, e.id, 50); actions.meetObstacle(sim, r, o); }
        expect(sim.command(a.id, { t: 'option', id: 'push' })).toBe(true);
        if (help) expect(sim.command(b.id, { t: 'assist', target: a.id })).toBe(true);
        for (let t = 0; t < 20 && a.task?.data.k === 'obstacle'; t += 0.1) sim.step(0.1);
        if (o.cleared) wins++;
      }
      return wins / 160;
    };
    expect(rate(true)).toBeGreaterThan(rate(false) + 0.15);
  });
  it('open the road for everybody once cleared', () => {
    const sim = quietRace();
    const e = findEdge(sim, (x) => x.terrain === 'asphalt' && x.length > 200 && x.from !== sim.map.start);
    clean(sim, e.id);
    const o = sim.addObstacle(e.id, 60, 'fallentree', 40, true);
    const [a, b] = [sim.racers[2], sim.racers[9]];
    place(a, e.id, 60); actions.meetObstacle(sim, a, o);
    place(b, e.id, 40);
    actions.clearObstacle(sim, o, a);
    expect(a.ob).toBeNull();
    run(sim, 8);
    expect(b.ob).toBeNull();
    expect(b.s).toBeGreaterThan(62);
  });
  it('offer a guaranteed slower solution after two failures', () => {
    const sim = quietRace();
    const e = findEdge(sim, (x) => x.terrain === 'asphalt' && x.length > 200 && x.from !== sim.map.start);
    const o = sim.addObstacle(e.id, 60, 'lockedgate', 95, true);
    const r = sim.racers[0];
    place(r, e.id, 60); actions.meetObstacle(sim, r, o);
    expect(actions.obstacleOptions(sim, r, o).some((x) => x.id === 'slow')).toBe(false);
    r.ob!.fails = 2;
    expect(actions.obstacleOptions(sim, r, o).find((x) => x.id === 'slow')?.chance).toBe(100);
    expect(sim.command(0, { t: 'option', id: 'slow' })).toBe(true);
    run(sim, 45);
    expect(r.passed.includes(o.id) || r.edge !== e.id).toBe(true);
  });
});

describe('vehicles', () => {
  it('break down, stop working and can be repaired', () => {
    let broke = 0;
    for (let k = 0; k < 30; k++) {
      const sim = quietRace(11, 100 + k);
      const e = findEdge(sim, (x) => x.terrain === 'asphalt' && x.length > 280 && x.from !== sim.map.start);
      clean(sim, e.id);
      const r = sim.racers[1];
      place(r, e.id, 5);
      const v = sim.addVehicle('sportscar', -1, e.id, 5);
      v.dur = 6;
      actions.board(sim, r, v, 'test');
      run(sim, 25);
      if (v.fault || v.dur <= 0) broke++;
    }
    // Random failures on a worn car: some trips fail, some do not.
    expect(broke).toBeGreaterThan(2); expect(broke).toBeLessThan(28);
    const sim = quietRace();
    const r = sim.racers[6];
    const v = sim.addVehicle('car', -1, r.edge, r.s);
    actions.board(sim, r, v, 'test');
    // A car driven to zero durability always stops.
    v.dur = 0.05;
    run(sim, 12);
    expect(v.fault).not.toBeNull();
    v.fault = null; v.dur = v.maxDur;
    actions.breakVehicle(sim, r, v, 'mechanical');
    run(sim, 1);
    expect(r.speed).toBe(0);
    expect(sim.command(6, { t: 'ability' })).toBe(true);
    expect(v.fault).toBeNull();
    run(sim, 2);
    expect(r.speed).toBeGreaterThan(5);
  });
  it('run out of fuel', () => {
    const sim = quietRace();
    const r = sim.racers[4];
    const v = sim.addVehicle('motorcycle', -1, r.edge, r.s);
    v.fuel = 0.005;
    actions.board(sim, r, v, 'test');
    run(sim, 6);
    expect(v.fault).toBe('nofuel');
  });
  it('are left behind at mountains, rivers, caves and wilderness, and others can take them', () => {
    for (const t of ['climb', 'river', 'cave', 'dense', 'steps'] as const) {
      expect(TERRAIN[t].vehicles).toBe(false);
      const sim = quietRace(11);
      const e = sim.map.edges.find((x) => x.terrain === t);
      if (!e) continue;
      const r = sim.racers[4];
      const v = sim.addVehicle('offroad', -1, r.edge, r.s);
      actions.board(sim, r, v, 'test');
      r.atNode = e.from;
      sim.depart(r, e.id);
      expect(r.vehicle).toBeNull();
      expect(v.driver).toBe(-1);
      expect(v.node).toBe(e.from);
      const q = sim.racers[0];
      q.atNode = e.from;
      expect(sim.command(0, { t: 'take', id: v.id })).toBe(true);
      run(sim, 3.3);
      expect(q.stats.vehicles).toBe(1);
      expect(v.usedBy).toEqual([4, 0]);
    }
  });
  it('can be bought only once', () => {
    const sim = quietRace();
    const v = sim.vehicles.find((x) => x.shop >= 0)!;
    const node = v.node;
    for (const id of [0, 1]) { const r = sim.racers[id]; r.money = 5000; r.atNode = node; expect(sim.command(id, { t: 'visit', b: v.shop })).toBe(true); }
    const b = v.shop;
    expect(sim.command(0, { t: 'buyveh', id: v.id })).toBe(true);
    expect(sim.racers[0].vehicle).toBe(v.id);
    expect(sim.racers[1].visiting?.b).toBe(b);
    expect(sim.command(1, { t: 'buyveh', id: v.id })).toBe(false);
  });
  it('are not swapped back and forth between two equal ones', () => {
    // Jack and Lucas love vehicles. The swap only tempts them where a vehicle saves a lot of time.
    for (const id of [4, 6]) for (const type of ['bicycle', 'motorcycle'] as const) {
      const sim = quietRace(11, 40 + id), r = sim.racers[id];
      r.base.cycling = 99; r.base.driving = 99;
      const wait = (e: { id: number; length: number; to: number }) => { place(r, e.id, e.length); r.atNode = e.to; };
      const worth = (e: (typeof sim.map.edges)[number]) => { wait(e); return vehicleValue(sim, r, sim.addVehicle(type, e.to, -1, 0)); };
      const best = sim.map.edges.filter((x) => TERRAIN[x.terrain].vehicles && !x.hidden).map((e) => ({ e, v: worth(e) })).sort((a, b) => b.v - a.v)[0];
      expect(best.v).toBeGreaterThan(90);
      sim.vehicles.length = 0;
      wait(best.e);
      const own = sim.addVehicle(type, best.e.to, -1, 0);
      sim.addVehicle(type, best.e.to, -1, 0);
      actions.board(sim, r, own, 'test');
      sim.command(id, { t: 'autopilot', on: true });
      const before = r.log.length;
      run(sim, 40, 0.1);
      expect(r.log.slice(before).filter((l) => l.text.startsWith('Acquired')).length, `${r.name}, ${type}`).toBeLessThan(2);
    }
  });
  it('have complete data', () => {
    for (const id of VEHICLE_IDS) { const d = VEHICLES[id]; expect(d.maxSpeed).toBeGreaterThan(5); expect(d.durability).toBeGreaterThan(0); expect(d.breakdown).toBeGreaterThan(0); expect(d.seats).toBeGreaterThanOrEqual(1); }
  });
});

describe('growth', () => {
  it('turns 100 experience into one enhancement point worth five attribute points', () => {
    const sim = quietRace();
    const r = sim.racers[14];
    sim.gainXp(r, 100);
    expect(r.points).toBe(1);
    const before = r.base.climbing;
    expect(sim.command(14, { t: 'enhance', attr: 'climbing' })).toBe(true);
    expect(r.base.climbing).toBe(before + 5);
    expect(sim.command(14, { t: 'enhance', attr: 'climbing' })).toBe(false);
  });
  it('never passes 100', () => {
    const sim = quietRace();
    sim.improve(sim.racers[0], 'speed', 20, 'test');
    expect(sim.racers[0].base.speed).toBe(100);
  });
  it('gives laboratory results with the published odds', () => {
    const n = { 20: 0, 10: 0, 5: 0, 0: 0, '-10': 0 } as Record<string, number>;
    const sim = quietRace();
    const r = sim.racers[14];
    for (let k = 0; k < 6000; k++) { r.base.luck = 50; actions.labEnhance(sim, r, 'luck'); n[String(r.base.luck - 50)]++; }
    expect(n['20'] / 6000).toBeCloseTo(0.1, 1); expect(n['10'] / 6000).toBeCloseTo(0.5, 1); expect(n['5'] / 6000).toBeCloseTo(0.25, 1);
    expect(n['0'] / 6000).toBeGreaterThan(0.07); expect(n['-10'] / 6000).toBeGreaterThan(0.03); expect(n['-10'] / 6000).toBeLessThan(0.07);
  });
});

describe('energy', () => {
  it('forces recovery at zero, then always lets the racer go on', () => {
    const sim = quietRace();
    const r = sim.racers[1];
    r.energy = 0.05; r.sprint = true;
    run(sim, 1);
    expect(r.task?.act).toBe('recovering');
    run(sim, 16);
    expect(r.task).toBeNull();
    expect(r.energy).toBeGreaterThan(30);
    expect(r.finishTime).toBeNull();
  });
  it('does not depend on the frame rate', () => {
    const go = (dt: number) => { const sim = quietRace(); clean(sim, sim.racers[0].edge); run(sim, 20, dt); return sim.racers[8].s; };
    expect(Math.abs(go(1 / 60) - go(1 / 10))).toBeLessThan(2.5);
  });
});

describe('player control', () => {
  it('moves by direction, sideways and backward', () => {
    const sim = quietRace();
    const r = sim.racers[0];
    clean(sim, r.edge);
    run(sim, 3);
    const s = r.s, lat = r.lat;
    sim.command(0, { t: 'move', x: 0, y: 1 }); run(sim, 0.8);
    expect(r.lat).toBeGreaterThan(lat + 1);
    sim.command(0, { t: 'move', x: -1, y: 0 }); run(sim, 1.5);
    expect(r.s).toBeLessThan(s + 3);
    sim.command(0, { t: 'move', x: 0, y: 0 }); run(sim, 2);
    expect(r.s).toBeGreaterThan(s);
  });
  it('only accepts legal routes', () => {
    const sim = quietRace();
    const r = sim.racers[0];
    const j = sim.map.nodes[sim.edge(r).to];
    expect(sim.command(0, { t: 'route', edge: 99999 })).toBe(false);
    expect(sim.command(0, { t: 'route', edge: j.out[2] })).toBe(true);
    clean(sim, r.edge);
    run(sim, 32);
    expect(r.edge).toBe(j.out[2]);
  });
  it('hands an absent player to the AI, so nobody can stall a race', () => {
    const sim = quietRace();
    run(sim, 260, 0.1);
    expect(sim.racers.filter((r) => r.human && r.ai).length).toBeGreaterThan(10);
  });
});

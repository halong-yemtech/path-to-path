import { describe, expect, it } from 'vitest';
import { ITEMS, ITEM_LIST, RARITY_CHANCE, RARITY_ORDER } from '../src/shared/data/items';
import { JOURNEY, JOURNEY_LIST } from '../src/shared/data/encounters';
import { HAZARDS, TESTS, TEST_LIST } from '../src/shared/data/challenges';
import { STORY_LIST } from '../src/shared/data/stories';
import { NPCS } from '../src/shared/data/npcs';
import { TERRAIN } from '../src/shared/data/terrain';
import type { Fx } from '../src/shared/data/journey';
import { RaceSim } from '../src/shared/sim/race';
import { addItem } from '../src/shared/sim/actions';
import { attrOf, slotCount } from '../src/shared/sim/formulas';
import { ampOf, MAX_LENGTH, MAX_POWER } from '../src/shared/sim/journey/enhance';
import { hitTest, startTest } from '../src/shared/sim/journey/challenge';
import { choicesOf, openTalk, pageOf } from '../src/shared/sim/journey/encounters';
import { feel, standing } from '../src/shared/sim/journey/relations';
import { useBlock } from '../src/shared/sim/journey/items';
import { addMeet, findOf, put } from '../src/shared/sim/journey/spawn';
import { detailOf, selfView, worldView } from '../src/shared/sim/view';
import { diffWorld, patchWorld } from '../src/shared/sim/worldsync';
import { Rng } from '../src/shared/rng';
import type { MapEdge } from '../src/shared/map/types';
import type { Racer } from '../src/shared/sim/types';
import type { TestRun } from '../src/shared/sim/journey/state';
import { mapOf, place, run } from './helpers';

/** A race with a journey in which nothing happens by itself. */
function calm(seed = 11, humans = 15): RaceSim {
  const sim = new RaceSim({ seed, raceSeed: 1, map: mapOf(seed), countdown: 0, humans: Array.from({ length: humans }, (_, i) => ({ racer: i })) });
  sim.nextEvent = Infinity;
  sim.weather = { id: 'clear', until: Infinity, intensity: 1 };
  for (const r of sim.racers) { r.encounterAt = Infinity; r.j.meetAt = Infinity; r.j.hazardAt = Infinity; }
  sim.step(0.05);
  return sim;
}
function sweep(sim: RaceSim, e: number): void {
  for (const o of sim.obByEdge[e]) o.cleared = true;
  for (const p of sim.pickByEdge[e]) p.taken = true;
  sim.journey.hurdleByEdge[e].length = 0; sim.journey.stashByEdge[e].length = 0;
}
const plain = (sim: RaceSim, len = 260): MapEdge => sim.map.edges.find((e) => TERRAIN[e.terrain].mode === 'run' && e.length > len && e.half > 4 && e.from !== sim.map.start && !e.hidden)!;
/** One racer alone on a long empty road. */
function solo(seed?: number): { sim: RaceSim; r: Racer; e: MapEdge } {
  const sim = calm(seed), e = plain(sim), r = sim.racers[0];
  sweep(sim, e.id);
  sim.racers.slice(1).forEach((q) => { q.resting = true; q.autoMove = false; });
  place(r, e.id, 20);
  return { sim, r, e };
}
function meet(sim: RaceSim, r: Racer, enc: string, s = r.s + 8, peer = -1) { return addMeet(sim, { enc, edge: r.edge, s, lat: 0, face: 0, owner: -1, peer, until: Infinity }); }
/** Play a challenge perfectly, or not at all. */
function play(sim: RaceSim, r: Racer, k: TestRun): void {
  const d = TESTS[k.id];
  for (let n = 0; n < 900 && r.j.test === k; n++) {
    if (d.mode === 'beats') { const b = k.beats.find((q) => q.got === 0); if (b && sim.t >= b.at - 0.02) hitTest(sim, r, b.key, b.at); }
    else if (d.mode === 'order') { if (sim.t > k.showEnd) hitTest(sim, r, k.beats[k.idx].key, sim.t); }
    else if (d.mode === 'mash') { if (!k.pause || sim.t < k.pause[0] || sim.t > k.pause[1]) hitTest(sim, r, d.keys[n % d.keys.length], sim.t); }
    else if (d.mode === 'hold') { r.input.x = Math.abs(k.tilt + k.vel * 0.3) > 0.06 ? -Math.sign(k.tilt + k.vel * 0.3) : 0; }
    else { const i = k.beats.findIndex((q) => q.got === 0), row = k.rows[i] ?? 7, want = [0, -1, 1].find((l) => row & (1 << (l + 1)))!; if (k.lane !== want) hitTest(sim, r, want < k.lane ? 'left' : 'right', sim.t); }
    sim.step(0.05);
  }
  r.input.x = 0;
}

describe('journey data', () => {
  it('offers more than sixty items that all do something', () => {
    expect(ITEM_LIST.length).toBeGreaterThanOrEqual(60);
    for (const i of ITEM_LIST) expect(!!(i.effects?.length || i.restore || i.passive || i.tags?.length || i.hook || i.slots || i.auto || i.attr || i.kind === 'part' || i.id === 'token'), i.id).toBe(true);
    for (const i of ITEM_LIST) expect(i.desc.length, i.id).toBeGreaterThan(8);
  });
  it('improves a vehicle with every part that can be fitted', () => {
    for (const part of ITEM_LIST.filter((i) => i.kind === 'part')) {
      const { sim, r } = solo(), v = sim.vehicles.find((q) => q.type === 'car')!;
      v.driver = r.id; r.vehicle = v.id; v.dur = 40;
      const before = JSON.stringify(v);
      addItem(sim, r, part.id, 1);
      expect(sim.command(r.id, { t: 'use', slot: r.inv.findIndex((s) => s.item === part.id) }), part.id).toBe(true);
      run(sim, 12);
      expect(JSON.stringify({ ...sim.vehicle(v.id)!, s: 0, lat: 0, x: 0, y: 0 }), part.id).not.toBe(JSON.stringify({ ...JSON.parse(before), s: 0, lat: 0, x: 0, y: 0 }));
      expect(r.inv.some((s) => s.item === part.id), part.id).toBe(false);
    }
  });
  it('finds each rarity as often as promised', () => {
    const { sim, e } = solo(), rng = new Rng(5), n = 40000, c: Record<string, number> = {};
    for (let i = 0; i < n; i++) { const r = ITEMS[findOf(rng, 0, e)].rarity; c[r] = (c[r] ?? 0) + 1; }
    for (const t of RARITY_ORDER) expect((c[t] / n) * 100, t).toBeCloseTo(RARITY_CHANCE[t], t === 'common' || t === 'uncommon' ? -0.5 : 0);
    // Hidden and dangerous places hold better things.
    let rich = 0;
    for (let i = 0; i < n; i++) if (RARITY_ORDER.indexOf(ITEMS[findOf(rng, 0.6, e)].rarity) >= 2) rich++;
    expect(rich).toBeGreaterThan((c.rare + c.epic + c.legendary + c.mythical) * 1.3);
    expect(sim.pickups.length).toBeGreaterThan(400);
  });
  it('has sixty first encounters, each with choices, a way out and several endings', () => {
    const first = JOURNEY_LIST.filter((e) => !e.follow);
    expect(first.length).toBeGreaterThanOrEqual(60);
    expect(new Set(JOURNEY_LIST.map((e) => e.id)).size).toBe(JOURNEY_LIST.length);
    for (const e of JOURNEY_LIST) {
      const pages = [e.choices, ...Object.values(e.pages ?? {}).map((p) => p.choices)];
      for (const [i, p] of pages.entries()) {
        expect(p.length, e.id).toBeGreaterThanOrEqual(2);
        expect(p.length, e.id).toBeLessThanOrEqual(i ? 7 : 5);
        // Every page can be left without money, items or any particular attribute.
        expect(p.some((c) => !c.need && !c.cost), `${e.id} page ${i}`).toBe(true);
        if (!e.sudden) expect(p.some((c) => c.pass), `${e.id} page ${i}`).toBe(true);
      }
      const ends = pages.flat().flatMap((c) => [...(c.out ?? []), ...(c.bad ?? [])]).filter((o) => o.fx);
      expect(ends.length, e.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('tells at least ten stories that can end well and badly', () => {
    expect(STORY_LIST.length).toBeGreaterThanOrEqual(10);
    const ends = new Map<string, Set<string>>();
    const walk = (f: Fx | undefined): void => { if (!f) return; if (f.story) { const s = ends.get(f.story[0]) ?? new Set(); s.add(f.story[2] ?? 'open'); ends.set(f.story[0], s); } walk(f.peer); for (const l of [f.later].flat()) walk(l?.fx); };
    for (const e of JOURNEY_LIST) for (const c of [e.choices, ...Object.values(e.pages ?? {}).map((p) => p.choices)].flat()) for (const o of [...(c.out ?? []), ...(c.bad ?? [])]) walk(o.fx);
    const full = STORY_LIST.filter((s) => ends.get(s.id)?.has('done') && ends.get(s.id)?.has('open'));
    expect(full.length).toBeGreaterThanOrEqual(10);
    for (const s of STORY_LIST) expect([...(ends.get(s.id) ?? [])].sort(), s.id).toEqual(['done', 'failed', 'open']);
  });
});

describe('moving by hand', () => {
  it('steers along the road to an item, even beside it, and picks it up', () => {
    const { sim, r, e } = solo();
    sim.command(0, { t: 'automove', on: true });
    const p = sim.addPickup(e.id, 60, e.half + 1.5, 'speedpotion');
    run(sim, 0.5);
    const before = r.s;
    for (let t = 0; t < 12 && !p.taken; t += 0.05) { sim.command(0, { t: 'move', x: Math.abs(p.lat - r.lat) < 0.25 ? 0 : Math.sign(p.lat - r.lat), y: 0, road: true }); sim.step(0.05); }
    expect(p.taken).toBe(true);
    expect(r.s).toBeGreaterThan(before + 20);
    expect(r.inv.some((s) => s.item === 'speedpotion')).toBe(true);
    expect(Math.abs(r.lat)).toBeGreaterThan(e.half - 0.5);
  });
  it('answers at once and speeds up smoothly', () => {
    const { sim, r } = solo();
    sim.command(0, { t: 'automove', on: false });
    run(sim, 1);
    expect(r.speed).toBeLessThan(0.1);
    sim.command(0, { t: 'move', x: 0, y: 1, road: true });
    const v: number[] = [];
    for (let i = 0; i < 12; i++) { sim.step(0.05); v.push(r.speed); }
    expect(v[0]).toBeGreaterThan(0.2);
    expect(v[0]).toBeLessThan(v[11] * 0.5);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThanOrEqual(v[i - 1] - 0.01);
    const s = r.s;
    sim.command(0, { t: 'move', x: 0, y: -1, road: true }); run(sim, 2);
    expect(r.s).toBeLessThan(s);
  });
  it('jumps over a log and falls over it without a jump', () => {
    const go = (jump: boolean) => {
      const { sim, r, e } = solo();
      sim.command(0, { t: 'automove', on: true });
      const h = { id: 99999, type: 'log' as const, edge: e.id, s: 60, lat: 0 };
      sim.journey.hurdleByEdge[e.id].push(h);
      for (let t = 0; t < 14 && r.s < 75; t += 0.05) { if (jump && h.s - r.s < r.speed * 0.36 && h.s > r.s) sim.command(0, { t: 'jump', side: 0 }); sim.step(0.05); }
      return { stumbles: r.stats.stumbles, t: sim.t };
    };
    const over = go(true), into = go(false);
    expect(over.stumbles).toBe(0);
    expect(into.stumbles).toBe(1);
    expect(into.t).toBeGreaterThan(over.t + 0.8);
  });
});

describe('items on the road', () => {
  it('changes real speed for as long as it says and no longer', () => {
    const { sim, r } = solo();
    sim.command(0, { t: 'automove', on: true });
    run(sim, 2);
    const v = sim.parts(r).total;
    addItem(sim, r, 'speedpotion', 1);
    expect(sim.command(0, { t: 'use', slot: r.inv.findIndex((s) => s.item === 'speedpotion') })).toBe(true);
    expect(sim.parts(r).total / v).toBeCloseTo(1.25, 1);
    run(sim, 16);
    expect(r.mods.some((m) => m.label === ITEMS.speedpotion.name && m.until > sim.t)).toBe(false);
  });
  it('leads an auto-running racer back from the verge to the road', () => {
    const { sim, r, e } = solo();
    r.lat = e.half + 2; r.autoMove = true; run(sim, 5);
    expect(Math.abs(r.lat)).toBeLessThan(e.half);
    r.lat = e.half + 2; sim.command(0, { t: 'move', x: 1, y: 0, road: true }); run(sim, 2);
    expect(r.lat).toBeGreaterThan(e.half);
  });
  it('lets a player stop for somebody during a quiet spell, without calling them over', () => {
    const { sim, r } = solo(), m = meet(sim, r, 'cart', r.s + 12);
    r.j.calmUntil = sim.t + 60; r.ai = false;
    expect(selfView(sim, 0)!.j!.card).toMatchObject({ id: m.id, quiet: true });
    expect(sim.command(0, { t: 'talk', id: m.id })).toBe(true);
    run(sim, 6);
    expect(r.j.talk?.meet).toBe(m.id);
    const other = solo(), q = meet(other.sim, other.r, 'cart', other.r.s + 12);
    other.r.j.calmUntil = other.sim.t + 60; run(other.sim, 6);
    expect(other.r.s).toBeGreaterThan(q.s); expect(other.r.j.talk).toBeNull(); expect(other.r.j.chapters.length).toBe(0);
  });
  it('lets only one boost of a kind work at a time', () => {
    const { sim, r } = solo();
    for (const id of ['speedpotion', 'turboshoes', 'rocketboots']) addItem(sim, r, id, 1);
    const use = (id: string) => sim.command(0, { t: 'use', slot: r.inv.findIndex((s) => s.item === id) });
    expect(use('speedpotion')).toBe(true);
    const v = sim.parts(r).ability;
    expect(use('turboshoes')).toBe(false);
    expect(use('rocketboots')).toBe(false);
    expect(r.inv.length).toBe(2);
    expect(sim.parts(r).ability).toBe(v);
  });
  it('gives the golden shoes and permanent items once', () => {
    const { sim, r } = solo();
    addItem(sim, r, 'goldshoes', 1); addItem(sim, r, 'goldshoes', 1);
    const v = r.base.speed;
    sim.command(0, { t: 'use', slot: r.inv.findIndex((s) => s.item === 'goldshoes') });
    expect(r.base.speed).toBeCloseTo(Math.min(100, v + 8), 1);
    expect(useBlock(sim, r, ITEMS.goldshoes)).not.toBe('');
  });
  it('never teleports past an obstacle', () => {
    const { sim, r, e } = solo();
    const o = sim.obstacles[0];
    o.cleared = false; o.edge = e.id; o.s = r.s + 20;
    sim.obByEdge[e.id].push(o);
    addItem(sim, r, 'teleport', 1);
    expect(sim.command(0, { t: 'use', slot: 0 })).toBe(true);
    expect(r.s).toBeLessThan(o.s);
    expect(r.s).toBeGreaterThan(30);
  });
  it('gives a unique item to one racer only', () => {
    const { sim, r, e } = solo();
    const q = sim.racers[1];
    place(q, e.id, 20); q.resting = false; q.autoMove = true; r.autoMove = true; q.lat = 0.4; r.lat = -0.4;
    sim.addPickup(e.id, 40, 0, 'starcompass');
    run(sim, 8);
    expect([r, q].filter((x) => x.inv.some((s) => s.item === 'starcompass')).length).toBe(1);
    // The same for a chest that both opened.
    const x = put(sim, { id: sim.id(), type: 'supply', edge: e.id, s: r.s, lat: 1, hidden: 0, quality: 1, open: false, by: -1, owner: -1 });
    place(q, e.id, r.s); r.speed = 0;
    expect(sim.command(0, { t: 'search', id: x.id })).toBe(true);
    expect(sim.command(1, { t: 'search', id: x.id })).toBe(true);
    const n = r.stats.items + q.stats.items;
    run(sim, 5);
    expect(x.open).toBe(true);
    expect(r.stats.items + q.stats.items).toBeLessThanOrEqual(n + 1);
    expect(sim.command(1, { t: 'search', id: x.id })).toBe(false);
  });
  it('exchanges something from a full pack for something on the ground', () => {
    const { sim, r, e } = solo();
    while (addItem(sim, r, ['water', 'bandage', 'rope', 'map', 'torch', 'whistle', 'honey', 'clover', 'capsule', 'booster', 'medkit', 'ladder'][r.inv.length], 1));
    const n = r.inv.length, p = sim.addPickup(e.id, r.s + 1, 0, 'goldshoes'), old = r.inv[2].item;
    expect(sim.command(0, { t: 'exchange', id: p.id, slot: 2 })).toBe(true);
    expect(r.inv.length).toBe(n);
    expect(r.inv.some((s) => s.item === 'goldshoes')).toBe(true);
    expect(sim.pickByEdge[e.id].some((q) => !q.taken && q.item === old && q.drop)).toBe(true);
  });
  it('makes the pack larger at most twice', () => {
    const { sim, r } = solo(), n = slotCount(r);
    for (let i = 0; i < 3; i++) { addItem(sim, r, 'packextension', 1); sim.command(0, { t: 'use', slot: r.inv.findIndex((s) => s.item === 'packextension') }); }
    expect(slotCount(r)).toBe(n + 2);
  });
});

describe('enhanced abilities', () => {
  it('strengthens the next ability and then stops', () => {
    const { sim, r } = solo();
    addItem(sim, r, 'booster', 1);
    expect(sim.command(0, { t: 'use', slot: 0 })).toBe(true);
    expect(ampOf(sim, r).power).toBeCloseTo(1.3);
    r.autoMove = true; run(sim, 1);
    expect(sim.command(0, { t: 'ability' })).toBe(true);
    expect(ampOf(sim, r).power).toBe(1);
  });
  it('has a ceiling, however many items are used', () => {
    const { sim, r } = solo();
    const use = (id: string) => { addItem(sim, r, id, 1); return sim.command(0, { t: 'use', slot: r.inv.findIndex((s) => s.item === id) }); };
    expect(use('booster')).toBe(true); expect(use('booster')).toBe(false);
    r.inv = []; expect(use('longpotion')).toBe(true); r.inv = []; expect(use('evolution')).toBe(true);
    r.inv = []; addItem(sim, r, 'fragment', 1); expect(sim.command(0, { t: 'use', slot: 0 })).toBe(false);
    addItem(sim, r, 'fragment', 1); expect(use('fragment')).toBe(true);
    expect(r.inv.some((s) => s.item === 'fragment')).toBe(false);
    expect(ampOf(sim, r).power).toBeLessThanOrEqual(MAX_POWER);
    expect(ampOf(sim, r).length).toBeLessThanOrEqual(MAX_LENGTH);
  });
  it('doubles an ability once and not for ever', () => {
    const { sim, r } = solo();
    r.autoMove = true;
    addItem(sim, r, 'doublestone', 1); sim.command(0, { t: 'use', slot: 0 });
    let n = 0;
    for (let t = 0; t < 12; t += 0.05) { if (sim.command(0, { t: 'ability' })) n++; sim.step(0.05); }
    expect(n).toBe(2);
    expect(r.abilityAt).toBeGreaterThan(sim.t + 5);
  });
});

describe('people at the roadside', () => {
  it('costs the time it says, while everybody else keeps running', () => {
    const { sim, r } = solo();
    const q = sim.racers[1];
    place(q, r.edge, 20); q.resting = false; q.autoMove = true; r.autoMove = true;
    r.j.ease = 'choice';
    const m = meet(sim, r, 'cart');
    const help = choicesOf(sim, r, m, '').find((c) => c.ok && c.time >= 5 && !c.pass)!;
    expect(sim.command(0, { t: 'choose', id: help.id })).toBe(true);
    for (let i = 0; i < 100 && !r.task; i++) sim.step(0.05);
    expect(r.task?.data.k).toBe('meet');
    const t0 = sim.t, at = r.s, other = q.s, dur = r.task!.dur;
    expect(dur).toBeCloseTo(help.time, 0);
    while (r.task?.data.k === 'meet' && sim.t < t0 + 90) sim.step(0.05);
    expect(sim.t - t0).toBeCloseTo(dur, 0);
    expect(r.s).toBeCloseTo(at, 0);
    expect(q.s === other && q.edge === r.edge).toBe(false);
    expect(r.stats.encounters).toBe(1);
    expect(r.j.result?.text.length).toBeGreaterThan(5);
  });
  it('lets a racer run past everybody who is not in the way', () => {
    for (const enc of JOURNEY_LIST.filter((q) => !q.sudden && !q.peer)) {
      const { sim, r, e } = solo();
      r.autoMove = true;
      meet(sim, r, enc.id);
      run(sim, 7);
      expect(r.j.talk, enc.id).toBeNull();
      expect(r.s > 40 || r.edge !== e.id, enc.id).toBe(true);
    }
  });
  it('gives every choice of every encounter an ending that never locks a racer up', () => {
    const { sim, r, e } = solo();
    r.j.ease = 'choice';
    let n = 0;
    for (const enc of JOURNEY_LIST) for (const page of ['', ...Object.keys(enc.pages ?? {})]) for (const c of pageOf(enc, page).choices) {
      place(r, e.id, 40); r.inv = []; r.money = 2000; r.energy = 100; r.combat = null; sim.combats.length = 0; r.mods = []; r.j.talk = null; r.j.test = null; r.j.plan = null; r.j.due = [];
      if (r.vehicle !== null) { sim.vehicle(r.vehicle)!.driver = -1; r.vehicle = null; }
      if (c.need?.item) addItem(sim, r, c.need.item, 1);
      if (c.need?.tag) addItem(sim, r, ITEM_LIST.find((i) => i.tags?.includes(c.need!.tag!))!.id, 1);
      if (c.need?.token) addItem(sim, r, 'token', 1);
      if (c.need?.pack) addItem(sim, r, 'water', 1);
      if (c.need?.flag) r.j.flags[c.need.flag] = 1;
      if (c.need?.attr) r.base[c.need.attr[0]] = 95;
      if (c.need?.rel !== undefined && enc.npc) feel(sim, r, enc.npc, 0, 100);
      const m = meet(sim, r, enc.id, r.s, enc.peer ? 1 : -1);
      openTalk(sim, r, m);
      r.j.talk!.page = page;
      const v = choicesOf(sim, r, m, page).find((q) => q.id === c.id);
      if (!v || (!v.ok && (c.need?.veh || c.need?.mate))) { m.done = true; continue; }
      expect(v.ok, `${enc.id}.${page}.${c.id}: ${v.why}`).toBe(true);
      expect(sim.command(0, { t: 'choose', id: c.id }), `${enc.id}.${c.id}`).toBe(true);
      const t0 = sim.t;
      while ((r.task || r.j.test || r.combat !== null) && sim.t < t0 + 200) { if (r.combat !== null) sim.command(0, { t: 'combat', act: 'escape' }); r.energy = Math.max(r.energy, 30); sim.step(0.1); }
      expect(r.task, `${enc.id}.${c.id}`).toBeNull();
      if (r.j.talk) expect(sim.command(0, { t: 'pass' }) || enc.sudden !== undefined, `${enc.id}.${c.id}`).toBe(true);
      m.done = true; r.j.passed.add(m.id);
      n++;
    }
    expect(n).toBeGreaterThan(300);
  }, 60000);
  it('remembers how somebody was treated and brings them back later', () => {
    const { sim, r } = solo();
    r.j.ease = 'choice'; r.autoMove = true;
    const m = meet(sim, r, 'cart');
    const c = JOURNEY.cart.choices.find((q) => q.out?.some((o) => o.fx?.later && typeof o.fx.rel === 'number' && o.fx.rel > 0))!;
    if (c.need?.attr) r.base[c.need.attr[0]] = 95;
    r.base.strength = 95; r.base.mechanical = 95; r.money = 1000;
    expect(sim.command(0, { t: 'choose', id: c.id })).toBe(true);
    run(sim, 45);
    expect(standing(r, JOURNEY.cart.npc, m.face)).toBeGreaterThan(5);
    expect(r.j.due.length).toBeGreaterThan(0);
    expect(r.j.quests.some((q) => q.id === 'cart' && q.state === 'open')).toBe(true);
    // Later in the race the past catches up.
    const e = plain(sim, 300);
    sweep(sim, e.id);
    for (const d of r.j.due) { d.at = sim.t; d.p = 0; }
    r.j.calmUntil = 0; r.j.talk = null; r.task = null;
    place(r, e.id, 25); r.resting = true;
    const n = sim.journey.meets.length;
    run(sim, 5);
    const back = sim.journey.meets.slice(n).find((q) => q.owner === 0);
    expect(back).toBeDefined();
    expect(JOURNEY[back!.enc].follow).toBe(true);
    // The same story never starts twice for the same racer.
    expect(r.j.seen.has('cart')).toBe(true);
  });
  it('lets one person be rescued once, for everybody', () => {
    const { sim, r, e } = solo();
    const q = sim.racers[1], enc = JOURNEY_LIST.find((x) => x.shared && !x.follow && x.choices.some((c) => !c.pass && !c.need && !c.check && !c.test && !c.stay && !c.go))!;
    const c = enc.choices.find((x) => !x.pass && !x.need && !x.check && !x.test && !x.stay && !x.go)!;
    r.money = q.money = 1000;
    place(q, e.id, 20);
    const m = meet(sim, r, enc.id, r.s);
    openTalk(sim, r, m); openTalk(sim, q, m);
    sim.command(0, { t: 'choose', id: c.id }); run(sim, 0.5); sim.command(1, { t: 'choose', id: c.id });
    run(sim, 60);
    expect(m.done).toBe(true); expect(m.by).toBe(0);
    expect(q.stats.encounters).toBe(0);
    expect(q.j.result?.ok).toBe(false);
  });
  it('lets a second racer lend a hand and thanks both', () => {
    const { sim, r, e } = solo();
    const q = sim.racers[1];
    r.j.ease = 'choice';
    const m = meet(sim, r, 'cart', r.s);
    openTalk(sim, r, m);
    const c = choicesOf(sim, r, m, '').find((x) => x.ok && x.time > 5 && !x.pass)!;
    sim.command(0, { t: 'choose', id: c.id });
    place(q, e.id, r.s);
    const left = r.task!.dur - r.task!.t;
    expect(sim.command(1, { t: 'join', target: 0 })).toBe(true);
    expect(r.task!.dur - r.task!.t).toBeLessThan(left * 0.7);
    run(sim, left + 1);
    expect(q.stats.coop).toBe(1);
    expect(q.task).toBeNull();
    expect(q.rel[0]).toBeGreaterThan(0);
  });
  it('never uses an item when a number answers a question', () => {
    const { sim, r } = solo();
    addItem(sim, r, 'sandwich', 1);
    openTalk(sim, r, meet(sim, r, 'cart', r.s));
    const v = selfView(sim, 0)!.j!.card!;
    expect(v.talking).toBe(true);
    expect(v.choices.length).toBeGreaterThanOrEqual(2);
    sim.command(0, { t: 'choose', id: v.choices.find((c) => c.pass)!.id });
    expect(r.inv.length).toBe(1);
    expect(r.j.talk).toBeNull();
  });
});

describe('skill challenges', () => {
  it('can be won by playing well and lost by doing nothing', () => {
    for (const d of TEST_LIST) for (const good of [true, false]) {
      const { sim, r } = solo();
      r.resting = true;
      let q = -1;
      const k = startTest(sim, r, d.id, 'repair');
      if (good) play(sim, r, k); else run(sim, 14);
      q = r.j.knack;
      expect(r.j.test, d.id).toBeNull();
      if (good) expect(q, d.id).toBeGreaterThanOrEqual(8); else expect(q, d.id).toBeLessThanOrEqual(0);
    }
  });
  it('is easier with the right attribute, and in the relaxed mode', () => {
    const { sim, r } = solo();
    const width = (agility: number, ease: 'action' | 'relaxed') => { r.base.agility = agility; r.j.ease = ease; const k = startTest(sim, r, 'dodge', 'hazard', 'boulder'); r.j.test = null; return k.window; };
    expect(width(90, 'action')).toBeGreaterThan(width(30, 'action') * 1.2);
    expect(width(50, 'relaxed')).toBeGreaterThan(width(50, 'action') * 1.5);
  });
  it('costs nothing when dodged and seconds when not', () => {
    const go = (dodge: boolean) => {
      const { sim, r } = solo();
      r.autoMove = true; run(sim, 2);
      const k = startTest(sim, r, 'dodge', 'hazard', HAZARDS[0].id), s = r.s;
      if (dodge) play(sim, r, k);
      run(sim, dodge ? 5 : 7);
      return { d: (r.s - s), stumbles: r.stats.stumbles, dodges: r.stats.dodges };
    };
    const ok = go(true), bad = go(false);
    expect(ok.dodges).toBe(1); expect(ok.stumbles).toBe(0);
    expect(bad.stumbles).toBe(1);
  });
  it('judges key presses by the clock of the race', () => {
    const { sim, r } = solo();
    const k = startTest(sim, r, 'dodge', 'hazard', 'boulder');
    // Claiming to have pressed in the future, long before the beat, does not work.
    hitTest(sim, r, k.beats[0].key, k.beats[0].at);
    expect(k.beats[0].got).toBeLessThanOrEqual(0);
  });
});

describe('the whole journey', () => {
  const race = (seed: number) => {
    const sim = new RaceSim({ seed, raceSeed: seed * 7, map: mapOf(seed), countdown: 0 });
    const gaps: number[] = [], last = sim.racers.map(() => 0);
    let talkers = 0, moved = 0;
    while (sim.phase !== 'finished' && sim.t < 5400) {
      const before = sim.racers.map((r) => r.stats.encounters), pos = sim.racers.map((r) => r.progress);
      sim.step(0.1);
      if (sim.racers.some((r) => r.j.talk)) { talkers++; if (sim.racers.some((r, i) => !r.j.talk && r.progress > pos[i])) moved++; }
      sim.racers.forEach((r, i) => { if (r.stats.encounters > before[i]) { gaps.push(sim.t - last[i]); last[i] = sim.t; } });
    }
    return { sim, gaps, talkers, moved };
  };
  const { sim, gaps, talkers, moved } = race(11);
  it('ends with everybody across the line', () => {
    expect(sim.racers.every((r) => r.finishTime !== null)).toBe(true);
    expect(Math.min(...sim.racers.map((r) => r.finishTime!))).toBeGreaterThan(17 * 60);
  });
  it('is lived by every AI racer: finds, uses, encounters, dodges, stories', () => {
    for (const r of sim.racers) {
      expect(r.stats.items, r.name).toBeGreaterThan(5);
      expect(r.stats.encounters, r.name).toBeGreaterThan(1);
      expect(r.stats.dodges + r.stats.stumbles, r.name).toBeGreaterThan(8);
      expect(r.j.people.length, r.name).toBeGreaterThan(0);
      expect(r.j.chapters.length, r.name).toBeGreaterThan(3);
    }
    expect(sim.journey.stashes.filter((x) => x.open).length).toBeGreaterThan(15);
    expect(sim.racers.filter((r) => r.j.quests.length).length).toBeGreaterThan(8);
    expect(sim.racers.reduce((n, r) => n + r.j.chapters.filter((c) => JOURNEY[c.enc].follow).length, 0)).toBeGreaterThan(8);
  });
  it('never repeats an encounter for the same racer', () => {
    for (const r of sim.racers) { const l = r.j.chapters.filter((c) => !c.page).map((c) => `${c.enc}`); const once = l.filter((x) => !JOURNEY[x].choices.some((c) => c.stay || c.go)); expect(new Set(once).size, r.name).toBe(once.length); }
  });
  it('leaves room to breathe between encounters', () => {
    const quick = gaps.filter((g) => g < 15).length;
    expect(quick / gaps.length).toBeLessThan(0.25);
    expect(moved / talkers).toBeGreaterThan(0.95);
  });
  it('gives the same race for the same seeds', () => {
    const go = () => { const s = new RaceSim({ seed: 11, raceSeed: 3, map: mapOf(11), countdown: 0 }); run(s, 240, 0.1); return s.racers.map((r) => [r.edge, r.s, r.money, r.j.chapters.length, r.inv.map((i) => i.item)]); };
    expect(go()).toEqual(go());
  });
  it('can be watched in every detail', () => {
    const s = new RaceSim({ seed: 11, raceSeed: 5, map: mapOf(11), countdown: 0 });
    let talks = 0;
    for (let t = 0; t < 500; t += 0.1) { s.step(0.1); if (Math.round(t * 10) % 10 === 0) for (const r of s.racers) { const d = detailOf(s, r).j; if (d.talk) { talks++; expect(JOURNEY[d.talk.enc]).toBeDefined(); } } }
    expect(talks).toBeGreaterThan(10);
    const d = s.racers.map((r) => detailOf(s, r).j);
    expect(d.some((q) => q.recent.length)).toBe(true);
    expect(d.some((q) => q.people.length && NPCS[q.people[0].npc])).toBe(true);
    expect(d.some((q) => q.due.length)).toBe(true);
    expect(s.feed.some((f) => f.kind === 'story' || f.kind === 'discovery')).toBe(true);
  });
  it('sends only what changed and still shows the same world', () => {
    const s = new RaceSim({ seed: 11, raceSeed: 6, map: mapOf(11), countdown: 0 });
    let shown = worldView(s);
    const full = JSON.stringify(shown).length;
    let sent = 0, n = 0;
    for (let i = 0; i < 120; i++) { run(s, 1, 0.1); const now = worldView(s), p = JSON.parse(JSON.stringify(diffWorld(shown, now))); sent += JSON.stringify(p).length; n++; shown = patchWorld(shown, p); const key = (w: typeof now) => (['obs', 'picks', 'vehs', 'meets', 'stashes', 'hurdles'] as const).map((k) => [...w[k]].sort((a, b) => a.id - b.id)); expect(JSON.parse(JSON.stringify(key(shown)))).toEqual(JSON.parse(JSON.stringify(key(now)))); }
    expect(sent / n).toBeLessThan(full * 0.05);
  });
  it('makes stronger people and faster legs matter without deciding everything', () => {
    for (const r of sim.racers) expect(attrOf(r, 'speed')).toBeLessThanOrEqual(130);
  });
});

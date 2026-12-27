import { describe, expect, it } from 'vitest';
import { JOURNEY, JOURNEY_LIST } from '../src/shared/data/encounters';
import { friendId, OLD_FRIENDS } from '../src/shared/data/encounters/friends';
import { FLAVOURS, flavourOf, MOMENT_LIST, MOMENTS, type MomentId } from '../src/shared/data/moments';
import { NPCS } from '../src/shared/data/npcs';
import { TERRAIN } from '../src/shared/data/terrain';
import type { MapEdge } from '../src/shared/map/types';
import { ITEM_LIST } from '../src/shared/data/items';
import { addItem, board } from '../src/shared/sim/actions';
import { darkness } from '../src/shared/sim/formulas';
import { chronicle } from '../src/shared/sim/journey/chronicle';
import { stepDirector } from '../src/shared/sim/journey/director';
import { choicesOf, openTalk } from '../src/shared/sim/journey/encounters';
import { calls, CLEAR, inStore, listen, mixture, read, remembered, suits } from '../src/shared/sim/journey/situation';
import { worth } from '../src/shared/sim/journey/decide';
import { addMeet, put } from '../src/shared/sim/journey/spawn';
import { applyFx } from '../src/shared/sim/journey/rewards';
import { RaceSim } from '../src/shared/sim/race';
import type { Racer } from '../src/shared/sim/types';
import { detailOf, selfView } from '../src/shared/sim/view';
import { worldPos } from '../src/shared/map/geometry';
import { mapOf, place, run } from './helpers';

/** One racer on a long, empty, drivable road, and a director that has not said anything yet. */
function stage(raceSeed = 1): { sim: RaceSim; r: Racer; e: MapEdge } {
  const sim = new RaceSim({ seed: 11, raceSeed, map: mapOf(11), countdown: 0 });
  sim.nextEvent = Infinity;
  sim.weather = { id: 'clear', until: Infinity, intensity: 1 };
  sim.step(0.05);
  const road = (q: MapEdge) => TERRAIN[q.terrain].mode === 'run' && TERRAIN[q.terrain].vehicles && q.length > 330 && q.half > 4 && !q.hidden && q.region === 'farmland' && sim.map.nodes[q.from].progress > 0.3 && sim.map.nodes[q.to].progress < 0.62;
  const e = sim.map.edges.find(road)!, r = sim.racers[0];
  for (const o of sim.obByEdge[e.id]) o.cleared = true;
  for (const p of sim.pickByEdge[e.id]) p.taken = true;
  sim.journey.hurdleByEdge[e.id].length = 0; sim.journey.stashByEdge[e.id].length = 0;
  sim.journey.meets.length = 0; sim.journey.meetByEdge.clear();
  // Everybody else waits somewhere else, neither ahead nor behind.
  const nodes = sim.map.nodes, goal = nodes[e.from].progress + (nodes[e.to].progress - nodes[e.from].progress) * (20 / e.length), at = worldPos(e, 20, 0);
  const level = (q: MapEdge) => ((goal - nodes[q.from].progress) / (nodes[q.to].progress - nodes[q.from].progress)) * q.length, far = (q: MapEdge) => { const w = worldPos(q, level(q), 0); return Math.hypot(w.x - at.x, w.y - at.y); };
  const other = sim.map.edges.filter((q) => level(q) > 5 && level(q) < q.length - 5).sort((x, y) => far(y) - far(x))[0];
  sim.racers.slice(1).forEach((q) => { place(q, other.id, level(other)); hold(q); });
  place(r, e.id, 20);
  r.ai = false; r.human = true; r.autoMove = false; r.resting = true; r.energy = 90; r.hunger = r.hydration = 90; r.fatigue = 0; r.morale = 70; r.money = 60; r.inv = [];
  r.j.hazardAt = Infinity; r.j.meetAt = Infinity; r.j.pulse.at.calm = 1e9;
  sim.step(0.05);
  return { sim, r, e };
}
function hold(q: Racer): void { q.ai = false; q.autoMove = false; q.resting = true; q.speed = 0; q.j.hazardAt = Infinity; q.j.meetAt = Infinity; }
const near = (q: Racer, r: Racer, ds = 6): void => { place(q, r.edge, r.s + ds); q.ai = true; q.aiNext = Infinity; q.resting = true; q.j.hazardAt = Infinity; q.j.meetAt = Infinity; };
const drive = (sim: RaceSim, r: Racer): void => { const v = sim.addVehicle('car', -1, r.edge, r.s); expect(board(sim, r, v, 'test')).not.toBe(false); };
/** Ask the director once and see what it puts on the road. */
function ask(sim: RaceSim, r: Racer): { why: MomentId | ''; enc: string; face: number; peer: number } | null {
  const n = new Set(sim.journey.meets.map((m) => m.id)), d = sim.journey.stashes.length;
  r.j.calmUntil = 0;
  for (let k = 0; k < 14; k++) {
    r.j.meetAt = 0; r.j.think = 0;
    stepDirector(sim, r);
    const m = sim.journey.meets.find((q) => !n.has(q.id));
    if (m) return m;
    if (sim.journey.stashes.length > d) return { why: r.j.pulse.diary.at(-1)?.why ?? '', enc: 'drop', face: 0, peer: -1 };
  }
  return null;
}
/** Share of tries in which the director answered with this kind of moment. */
function share(id: MomentId, prepare: (sim: RaceSim, r: Racer) => void, n = 24): { rate: number; encs: Set<string> } {
  let hits = 0;
  const encs = new Set<string>();
  for (let i = 0; i < n; i++) { const { sim, r } = stage(100 + i); prepare(sim, r); const m = ask(sim, r); if (m?.why === id && (m.enc === 'drop' || JOURNEY[m.enc].moment === id)) { hits++; encs.add(m.enc); } }
  return { rate: hits / n, encs };
}
/** What the race itself consists of, without the memory of the journey. */
const body = (r: Racer): string => JSON.stringify({ ...r, j: undefined, log: undefined, gear: undefined });

describe('the adventure director reads a situation', () => {
  it('leaves somebody alone who has nothing special going on', () => {
    const { sim, r } = stage();
    expect(calls(sim, r, read(sim, r))).toEqual([]);
  });
  it('offers something for drivers after a long drive', () => {
    const { rate, encs } = share('wheels', (sim, r) => { drive(sim, r); r.j.pulse.wheels = sim.t - 200; });
    expect(rate).toBeGreaterThan(0.6);
    expect(encs.size).toBeGreaterThan(1);
  });
  it('offers rare goods to a full purse, at a price', () => {
    const { rate, encs } = share('rich', (_, r) => { r.money = 700; });
    expect(rate).toBeGreaterThan(0.6);
    expect(encs.size).toBeGreaterThan(1);
    for (const id of ['collector', 'dealer']) expect(JOURNEY[id].choices.some((c) => (c.cost ?? 0) > 100)).toBe(true);
  });
  it('brings back the very person who was helped, face and name included', () => {
    let same = 0, n = 0;
    for (let i = 0; i < 24; i++) {
      const { sim, r } = stage(200 + i);
      r.j.traits.kindness = 60; r.j.traits.generosity = 30;
      r.j.people.push({ npc: 'farmer', face: 2, rel: 55, met: -400 });
      const m = ask(sim, r);
      if (m?.why !== 'friends') continue;
      n++;
      if (JOURNEY[m.enc].npc === 'farmer') { same++; expect(m.face).toBe(2); }
    }
    expect(n).toBeGreaterThan(14);
    expect(same).toBeGreaterThan(6);
  });
  it('counts how often two racers meet and turns it into a rivalry', () => {
    const { sim, r } = stage(), q = sim.racers[4], far = q.edge;
    // Only counting for now: an answered rivalry starts over.
    r.j.pulse.at.rivals = q.j.pulse.at.rivals = 1e9;
    for (let k = 0; k < 6; k++) { near(q, r); run(sim, 3); place(q, far, 30); run(sim, 50); r.energy = 90; }
    expect(r.j.pulse.runs[4]).toBeGreaterThan(4);
    const { rate, encs } = share('rivals', (s, a) => { near(s.racers[4], a); a.j.pulse.runs[4] = 8; });
    expect(rate).toBeGreaterThan(0.6);
    for (const id of encs) expect(id === 'drop' || JOURNEY[id].peer, id).toBeTruthy();
  });
  it('treats rivals who like each other differently from rivals who do not', () => {
    const met = (rel: number) => share('rivals', (s, a) => { near(s.racers[4], a); a.j.pulse.runs[4] = 8; a.rel[4] = rel; }, 16).encs;
    expect(met(60).has('sameroad')).toBe(true); expect(met(60).has('score')).toBe(false);
    expect(met(-50).has('sameroad')).toBe(false);
  });
  it('gives a travelling group something to do together or to race for', () => {
    const { rate, encs } = share('together', (sim, r) => { for (const i of [2, 3, 5]) near(sim.racers[i], r, i); r.j.pulse.group = sim.t - 90; });
    expect(rate).toBeGreaterThan(0.5);
    expect(encs.has('drop')).toBe(true);
    expect([...encs].some((id) => id !== 'drop' && JOURNEY[id].choices.some((c) => c.coop || c.out?.some((o) => o.fx?.crew)))).toBe(true);
  });
  it('makes a kind turn more likely after every setback', () => {
    const at = (n: number) => { const { sim, r } = stage(); r.j.pulse.rough = n; return calls(sim, r, read(sim, r)).find((c) => c.id === 'luck')?.want ?? 0; };
    expect(at(0)).toBe(0); expect(at(2.5)).toBeGreaterThan(at(1.5)); expect(at(4)).toBeGreaterThan(at(2.5));
    const { sim, r } = stage();
    r.stats.stumbles += 2; r.stats.failures += 1; r.stats.combatLosses += 1; r.j.think = 0;
    stepDirector(sim, r);
    expect(r.j.pulse.rough).toBeGreaterThan(4);
    expect(share('luck', (_, a) => { a.j.pulse.rough = 5; }).rate).toBeGreaterThan(0.6);
  });
  it('shows a harder way to somebody who is far behind, and to nobody else', () => {
    const lost = (sim: RaceSim) => { const e = sim.map.edges.find((q) => sim.map.nodes[q.from].progress > 0.8 && q.length > 60)!; sim.racers.slice(1).forEach((q) => place(q, e.id, 20)); sim.step(0.05); };
    const { rate, encs } = share('behind', (sim) => lost(sim));
    expect(rate).toBeGreaterThan(0.5);
    for (const id of encs) {
      const e = JOURNEY[id];
      expect(e.choices.some((c) => (c.check || c.test) && c.bad?.length), id).toBe(true);
      expect(e.choices.some((c) => c.pass), id).toBe(true);
    }
    const { sim, r } = stage();
    expect(read(sim, r).behind).toBeLessThan(2);
    expect(calls(sim, r, read(sim, r)).some((c) => c.id === 'behind')).toBe(false);
  });
  it('notices a tired body and lets a rested one run', () => {
    expect(share('worn', (_, r) => { r.energy = 22; }).rate).toBeGreaterThan(0.6);
    const { sim, r } = stage();
    r.hydration = 5;
    expect(read(sim, r).need).toBe('water');
  });
  it('knows what somebody is good at, what they carry and what they like to do', () => {
    const { sim, r } = stage(), x = read(sim, r);
    expect(x.best).toContain('speed');
    const m = addMeet(sim, { enc: 'goat', edge: r.edge, s: r.s, lat: 0, face: 0, owner: -1, peer: -1, until: Infinity });
    openTalk(sim, r, m);
    r.base.negotiation = 90;
    sim.command(0, { t: 'choose', id: 'talk' }); run(sim, 12);
    expect(r.j.pulse.likes.clever).toBeGreaterThan(0);
    expect(r.j.pulse.taste.laugh).toBeGreaterThan(0.5);
    expect(sim.t - r.j.pulse.decided).toBeLessThan(15);
  });
  it('offers short stops to fast racers and kind words to slow ones', () => {
    const { sim, r } = stage(), at = (speed: number, id: string) => { r.speed = speed; return suits(r, read(sim, r), JOURNEY[id]); };
    expect(at(18, 'prodriver')).toBeLessThan(at(6, 'prodriver')); expect(at(18, 'merchant')).toBeGreaterThan(at(6, 'merchant'));
    expect(at(1, 'lonely')).toBeGreaterThan(at(6, 'lonely')); expect(at(1, 'dare')).toBeLessThan(at(6, 'dare'));
  });
  it('does not leave anybody without a decision for minutes', () => {
    const { sim, r } = stage();
    r.j.pulse.decided = -200; r.j.meetAt = sim.t + 80; r.j.calmUntil = -300; r.j.think = r.j.pulse.look = 0;
    stepDirector(sim, r);
    expect(r.j.meetAt).toBeLessThan(sim.t + 10);
  });
  it('speaks up the longer a situation goes unanswered, and falls silent once it is answered', () => {
    const { sim, r } = stage();
    r.money = 420;
    const want = () => calls(sim, r, read(sim, r)).find((c) => c.id === 'rich')?.want ?? 0, first = want();
    expect(first).toBeGreaterThan(CLEAR); expect(first).toBeLessThan(0.7);
    listen(sim, r, calls(sim, r, read(sim, r)));
    r.j.pulse.since.rich = sim.t - 130;
    expect(want()).toBeGreaterThan(first * 1.3);
    // It has waited long enough: the next suitable stretch of road will do, however long the pause was going to be.
    r.j.meetAt = sim.t + 80; r.j.calmUntil = -100; r.j.think = r.j.pulse.look = 0; r.j.pulse.decided = sim.t;
    stepDirector(sim, r);
    expect(r.j.meetAt).toBeLessThan(sim.t + 5);
    expect(ask(sim, r)?.why).toBe('rich');
    expect(r.j.pulse.since.rich).toBeUndefined(); expect(want()).toBe(0);
  });
  it('does not press anybody who has only just been offered something', () => {
    const { sim, r } = stage();
    r.money = 700; r.j.pulse.since.rich = sim.t - 200; r.j.pulse.offered = sim.t - 5; r.j.pulse.decided = sim.t;
    r.j.meetAt = sim.t + 80; r.j.calmUntil = -100; r.j.think = r.j.pulse.look = 0;
    stepDirector(sim, r);
    expect(r.j.meetAt).toBeGreaterThan(sim.t + 60);
  });
  it('answers the weather and the night, and only while they last', () => {
    const at = (w: 'fog' | 'snow' | 'clear', t = 0) => { const { sim, r } = stage(); sim.weather = { id: w, until: Infinity, intensity: 1 }; if (t) sim.t = t; return inStore(sim, r, 'sky').map((e) => e.id); };
    expect(at('clear')).toEqual([]); expect(at('fog')).toEqual(['foghorn']); expect(at('snow')).toEqual(['snowfort']);
    const { sim, r } = stage(); let t = sim.t;
    while (darkness(t) < 0.9) t += 5;
    expect(at('clear', t)).toEqual(expect.arrayContaining(['fireflies', 'nightmarket', 'meteor']));
    expect(share('sky', (s) => { s.weather = { id: 'fog', until: Infinity, intensity: 1 }; }, 40).encs).toEqual(new Set(['foghorn']));
    expect(calls(sim, r, read(sim, r)).some((c) => c.id === 'sky')).toBe(false);
  });
  it('makes good preparation worth something: what is in the pack or worn opens a choice nobody else has', () => {
    for (const e of JOURNEY_LIST.filter((q) => q.moment === 'gear')) {
      const { sim, r } = stage(), tag = e.when!.tag!;
      expect(inStore(sim, r, 'gear').length, e.id).toBe(0);
      const m = addMeet(sim, { enc: e.id, edge: r.edge, s: r.s, lat: 0, face: 0, owner: 0, peer: -1, until: Infinity }), ok = () => choicesOf(sim, r, m, '').filter((c) => c.ok).length, bare = ok();
      expect(addItem(sim, r, ITEM_LIST.find((i) => i.tags?.includes(tag))!.id, 1)).toBe(true);
      expect(inStore(sim, r, 'gear').map((q) => q.id), e.id).toContain(e.id);
      expect(ok(), e.id).toBeGreaterThan(bare);
    }
    // A raincoat somebody is wearing is as good as one in the pack.
    const { sim, r } = stage();
    r.equip.body = { item: 'raincoat', qty: 1, lvl: 0 };
    const m = addMeet(sim, { enc: 'oneroof', edge: r.edge, s: r.s, lat: 0, face: 0, owner: 0, peer: -1, until: Infinity });
    expect(choicesOf(sim, r, m, '').find((c) => c.id === 'coat')!.ok).toBe(true);
  });
  it('remembers how somebody has been racing', () => {
    const known = (prepare: (r: Racer) => void) => { const { sim, r } = stage(); prepare(r); return inStore(sim, r, 'habit').map((e) => e.id); };
    expect(known(() => {})).toEqual([]);
    expect(known((r) => { r.j.pulse.likes.risky = 5; })).toEqual(['daredevil']);
    expect(known((r) => { r.j.pulse.likes.clever = 6; })).toEqual(['chess']);
    expect(known((r) => { r.j.pulse.likes.mean = 2; })).toEqual(['amends']);
    expect(known((r) => { r.j.pulse.skipped = 4; })).toEqual(['neverstops']);
  });
  it('keeps what is always possible behind what is urgent', () => {
    const { sim, r } = stage();
    sim.weather = { id: 'fog', until: Infinity, intensity: 1 };
    for (const k of ['risky', 'clever', 'sport', 'mystery', 'mean'] as const) r.j.pulse.likes[k] = 6;
    for (const id of ['rope', 'fuelcan', 'plank', 'lockpick', 'map']) addItem(sim, r, id, 1);
    r.money = 480;
    const l = calls(sim, r, read(sim, r)), want = (id: MomentId) => l.find((c) => c.id === id)?.want ?? 0;
    expect(l[0].id).toBe('rich');
    for (const id of ['sky', 'gear', 'habit'] as const) { expect(want(id), id).toBeGreaterThan(0.2); expect(want(id), id).toBeLessThan(CLEAR); }
  });
  it('lets kind racers be remembered sooner, by everybody they can help', () => {
    expect(remembered(0)).toBe(28); expect(remembered(40)).toBe(14); expect(remembered(20)).toBeLessThan(remembered(10));
    const { sim, r } = stage();
    r.j.people.push({ npc: 'mechanic', face: 1, rel: 18, met: -400 });
    expect(read(sim, r).friends).toHaveLength(0);
    r.j.traits.kindness = 35;
    expect(read(sim, r).friends.map((f) => f.npc)).toEqual(['mechanic']);
  });
  it('has a harder way for racers who fall behind in a vehicle too', () => {
    const { rate, encs } = share('behind', (sim, r) => { drive(sim, r); r.j.pulse.at.wheels = 1e9; const e = sim.map.edges.find((q) => sim.map.nodes[q.from].progress > 0.8 && q.length > 60)!; sim.racers.slice(1).forEach((q) => place(q, e.id, 20)); sim.step(0.05); });
    expect(rate).toBeGreaterThan(0.5);
    expect([...encs].every((id) => JOURNEY[id].when!.motor)).toBe(true);
  });
  it('gives everybody a rest after a wild stretch', () => {
    const { sim, r } = stage();
    r.j.pulse.heat = 3; r.j.meetAt = 0; r.j.think = 0; r.j.pulse.decided = sim.t;
    const n = sim.journey.meets.length;
    stepDirector(sim, r);
    expect(sim.journey.meets.length).toBe(n);
    expect(r.j.meetAt).toBeGreaterThan(sim.t + 5);
  });
  it('keeps the mixture right', () => {
    const { r } = stage();
    r.j.pulse.taste.people = 3;
    expect(mixture(r, 'laugh')).toBeGreaterThan(mixture(r, 'people') * 2);
    r.j.pulse.last = ['laugh', 'laugh'];
    expect(mixture(r, 'laugh')).toBeLessThan(0.3);
  });
});

describe('the adventure director plays fair', () => {
  it('puts things on the road and touches nothing else', () => {
    for (const [k, prepare] of [(_: RaceSim, r: Racer) => { r.money = 700; }, (_: RaceSim, r: Racer) => { r.j.pulse.rough = 6; }, (_: RaceSim, r: Racer) => { r.energy = 20; }, (sim: RaceSim, r: Racer) => { for (const i of [2, 3, 5]) near(sim.racers[i], r, i); r.j.pulse.group = sim.t - 90; r.j.pulse.runs[2] = 9; }].entries()) for (let i = 0; i < 6; i++) {
      const { sim, r } = stage(300 + i);
      prepare(sim, r);
      const before = sim.racers.map(body), vehicles = JSON.stringify(sim.vehicles);
      expect(ask(sim, r), `${k}`).not.toBeNull();
      expect(sim.racers.map(body)).toEqual(before);
      expect(JSON.stringify(sim.vehicles)).toBe(vehicles);
    }
  });
  it('gives the first and the last exactly the same odds', () => {
    const { sim, r } = stage();
    for (const enc of JOURNEY_LIST.filter((q) => q.moment)) {
      const m = addMeet(sim, { enc: enc.id, edge: r.edge, s: r.s, lat: 0, face: 0, owner: 0, peer: enc.peer ? 3 : -1, until: Infinity });
      const odds = (rank: number) => { r.rank = rank; return choicesOf(sim, r, m, '').map((c) => [c.id, c.chance, c.cost, c.id && Math.round(c.time)]); };
      expect(odds(15), enc.id).toEqual(odds(1));
    }
  });
  it('makes every big prize something that can also go wrong', () => {
    for (const e of [...JOURNEY_LIST.filter((q) => q.moment), ...OLD_FRIENDS]) for (const c of e.choices) for (const o of c.out ?? []) {
      if ((o.fx?.skip ?? 0) >= 100) { expect(c.bad?.length, `${e.id}.${c.id}`).toBeGreaterThan(0); expect(c.check || c.test, `${e.id}.${c.id}`).toBeTruthy(); }
    }
  });
  it('writes nothing about another racer into the news as if it had happened to the reader', () => {
    for (const e of [...JOURNEY_LIST.filter((q) => q.moment), ...OLD_FRIENDS]) for (const c of e.choices) for (const o of [...(c.out ?? []), ...(c.bad ?? [])]) if (o.fx?.news) expect(o.fx.news, `${e.id}.${c.id}`).not.toMatch(/\byou(r|rs|rself)?\b/i);
  });
  it('puts the names in everywhere a choice is shown: on the card, while it is carried out and in the race log', () => {
    const { sim, r } = stage(), named: string[] = [];
    for (const enc of Object.values(JOURNEY)) {
      const m = addMeet(sim, { enc: enc.id, edge: r.edge, s: r.s, lat: 0, face: 1, owner: 0, peer: enc.peer ? 3 : -1, until: Infinity });
      for (const page of ['', ...Object.keys(enc.pages ?? {})]) for (const c of choicesOf(sim, r, m, page)) {
        expect(`${c.label} ${c.gain} ${c.risk}`, `${enc.id}.${c.id}`).not.toMatch(/[{}]/);
        if (enc.npc && c.label.includes(NPCS[enc.npc].names[1])) named.push(enc.id);
      }
    }
    expect(named).toEqual(expect.arrayContaining(['friend_doctor', 'rattle', 'lostfound']));
    const m = addMeet(sim, { enc: 'friend_doctor', edge: r.edge, s: r.s, lat: 0, face: 1, owner: 0, peer: -1, until: Infinity });
    openTalk(sim, r, m);
    expect(sim.command(0, { t: 'choose', id: 'gift' })).toBe(true);
    expect(r.task!.label).toBe('Let Dr. Sato have a look at you');
    run(sim, 8);
    expect(r.log.some((l) => l.text.includes('let Dr. Sato have a look'))).toBe(true);
    expect(r.log.every((l) => !/[{}]/.test(l.text))).toBe(true);
  });
  it('counts a fortune by what can still be done with it', () => {
    expect(worth(0, 100, 0.6)).toBeCloseTo(13); expect(worth(500, 100, 0.6)).toBeCloseTo(4);
    expect(worth(100, 500, 0.6)).toBeLessThan(500 * 0.13 * 0.7);
    expect(worth(200, -50, 0.6)).toBeCloseTo(-worth(150, 50, 0.6));
  });
  it('lets only the first racer have the crate', () => {
    const { sim, r } = stage(), q = sim.racers[2];
    const x = put(sim, { id: sim.id(), type: 'drop', edge: r.edge, s: r.s, lat: 1, hidden: 0, quality: 0.8, open: false, by: -1, owner: -1 });
    near(q, r, 0); q.ai = false; r.resting = q.resting = false; r.base.survival = 90; q.base.survival = 20;
    expect(sim.command(0, { t: 'search', id: x.id })).toBe(true); expect(sim.command(2, { t: 'search', id: x.id })).toBe(true);
    const a = r.inv.length, b = q.inv.length;
    run(sim, 6);
    expect(x.by).toBe(0);
    expect(r.inv.length).toBeGreaterThan(a); expect(q.inv.length).toBe(b);
    expect(sim.feed.some((f) => f.text.includes('parachute crate'))).toBe(true);
  });
  it('rewards the whole group for what one of them has done', () => {
    const { sim, r } = stage(), q = sim.racers[2], far = sim.racers[3];
    near(q, r, 5);
    const s = [r.s, q.s, far.s];
    applyFx(sim, r, JOURNEY.gate.choices[0].out![0].fx!, { enc: JOURNEY.gate, face: 0, peer: null, title: 'Three levers' });
    expect(r.s).toBeGreaterThan(s[0] + 40); expect(q.s).toBeGreaterThan(s[1] + 40); expect(far.s).toBe(s[2]);
    expect(q.rel[0]).toBeGreaterThan(0);
  });
});

describe('a race worth telling', () => {
  const race = (raceSeed: number) => {
    const sim = new RaceSim({ seed: 11, raceSeed, map: mapOf(11), countdown: 0 }), taken = new Map<number, string[]>(), offered = new Set<string>(), seen = new Set<string>();
    while (sim.phase !== 'finished' && sim.t < 5400) {
      sim.step(0.2);
      for (const m of sim.journey.meets) offered.add(m.enc);
      for (const r of sim.racers) for (const c of r.j.chapters.slice(-2)) { const k = `${r.id}|${c.t}|${c.enc}`; if (seen.has(k)) continue; seen.add(k); if (!JOURNEY[c.enc].choices.find((q) => q.id === c.pick)?.pass) taken.set(r.id, [...(taken.get(r.id) ?? []), c.enc]); }
    }
    return { sim, taken, offered };
  };
  const a = race(5), b = race(6);
  it('brings most kinds of moments into every race', () => {
    for (const { offered } of [a, b]) expect(new Set([...offered].map((id) => JOURNEY[id].moment).filter(Boolean)).size).toBeGreaterThanOrEqual(8);
    expect(a.sim.racers.every((r) => r.finishTime !== null)).toBe(true);
  });
  it('mixes excitement, exploration, humour, people, competition and peace', () => {
    for (const { taken } of [a, b]) {
      const n = Object.fromEntries(FLAVOURS.map((f) => [f, 0])) as Record<string, number>, all = [...taken.values()].flat();
      for (const id of all) n[flavourOf(JOURNEY[id])]++;
      for (const f of FLAVOURS) { expect(n[f] / all.length, f).toBeGreaterThan(0.05); expect(n[f] / all.length, f).toBeLessThan(0.5); }
      const kinds = [...taken.values()].map((l) => new Set(l.map((id) => flavourOf(JOURNEY[id]))).size);
      expect(kinds.reduce((s, k) => s + k, 0) / kinds.length).toBeGreaterThan(3.5);
    }
  });
  it('is a different adventure on the same island', () => {
    const same = a.sim.racers.map((r) => { const x = new Set(a.taken.get(r.id)), y = b.taken.get(r.id) ?? []; return y.filter((id) => x.has(id)).length / Math.max(1, y.length); });
    expect(same.reduce((s, v) => s + v, 0) / same.length).toBeLessThan(0.4);
    expect(chronicle(a.sim).map((q) => q.text)).not.toEqual(chronicle(b.sim).map((q) => q.text));
  });
  it('is remembered for its heroes, friends, rivals and mistakes', () => {
    for (const { sim } of [a, b]) {
      const l = chronicle(sim);
      expect(l.length).toBeGreaterThanOrEqual(5);
      expect(new Set(l.map((q) => q.kind)).size).toBe(l.length);
      for (const q of l) { expect(q.text).toContain(sim.racers[q.who].name); expect(q.text).not.toMatch(/[{}]|undefined|NaN/); expect(q.text.length).toBeLessThan(260); }
      expect(chronicle(sim)).toEqual(l);
      // Written about somebody, not to them.
      for (const q of sim.journey.tales) expect(q.text).not.toMatch(/\byou(r|rs|rself)?\b/i);
    }
  });
  it('can be looked up in developer mode, and the player is told why something happens', () => {
    const { sim, r } = stage();
    r.money = 700;
    const d = detailOf(sim, r, true).director!;
    expect(d.calls[0][0]).toBe('rich');
    expect(detailOf(sim, r).director).toBeUndefined();
    addMeet(sim, { enc: 'collector', edge: r.edge, s: r.s + 9, lat: 0, face: 0, owner: 0, peer: -1, until: Infinity, why: 'rich' });
    expect(selfView(sim, 0)!.j!.card!.why).toBe('rich');
    for (const m of MOMENT_LIST) expect(MOMENTS[m.id].because.length).toBeGreaterThan(10);
  });
  it('has something in store for every kind of moment, and an old friend for almost every role', () => {
    for (const m of MOMENT_LIST) expect(JOURNEY_LIST.filter((e) => e.moment === m.id).length, m.id).toBeGreaterThanOrEqual(m.id === 'friends' ? 1 : 2);
    expect(OLD_FRIENDS.length).toBeGreaterThan(Object.keys(NPCS).length - 6);
    // Each of them has their own words and their own way of helping.
    expect(new Set(OLD_FRIENDS.map((e) => e.say[0])).size).toBe(OLD_FRIENDS.length);
    expect(new Set(OLD_FRIENDS.map((e) => e.choices[0].label)).size).toBe(OLD_FRIENDS.length);
    for (const e of OLD_FRIENDS) { expect(e.choices, e.id).toHaveLength(5); expect(friendId(e.npc!)).toBe(e.id); }
  });
});

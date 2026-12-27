import { HAZARDS } from '../../data/challenges';
import { JOURNEY, JOURNEY_LIST } from '../../data/encounters';
import type { Encounter } from '../../data/journey';
import { friendId } from '../../data/encounters/friends';
import { MOMENTS, type MomentId } from '../../data/moments';
import { STASHES } from '../../data/roadside';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { clamp } from '../../rng';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { PERFECT, plays, rollTest, startTest, testSecs } from './challenge';
import { ahead, fits, holds, open, sight } from './encounters';
import { knownFace, newFace } from './relations';
import { applyFx, tumble } from './rewards';
import { calls, CLEAR, feelPulse, inStore, listen, read, rivalry, suits, tint, type Call, type Situation } from './situation';
import { addMeet, dropMeets, farSide, hide, lookAround, put } from './spawn';
import { storyOpen } from './stories';

/**
 * Decides when something happens. Nothing here runs on a fixed clock: how fast somebody travels, what the road is like
 * and what they have just been through all matter, and nobody is ever asked two things at once.
 *
 * It opens doors and never pushes anybody through. What is behind a door has to be earned, with the same odds for all.
 */
export function stepDirector(sim: RaceSim, r: Racer): void {
  if (sim.t < r.j.think) return;
  r.j.think = sim.t + sim.rng.range(0.5, 0.9);
  feelPulse(sim, r);
  if (r.finishTime !== null || r.ride !== null || r.atNode !== null) return;
  lookAround(sim, r);
  if (r.task || r.combat !== null || r.ob || r.visiting || r.j.talk || r.j.test) return;
  const near = ahead(sim, r) !== null;
  if (!near && comeback(sim, r)) return;
  // Looking closely takes work, and nobody's situation changes from one step to the next.
  if (sim.t >= r.j.pulse.look) {
    const x = read(sim, r), list = calls(sim, r, x);
    r.j.pulse.look = sim.t + 2;
    listen(sim, r, list);
    // A good place does not stay a good place for long.
    if (r.j.meetAt > sim.t + 3 && sim.t > r.j.calmUntil + 22 && pressing(sim, r, x, list)) r.j.meetAt = sim.t + sim.rng.range(0, 3);
  }
  if (!near && sim.t >= r.j.meetAt) meetSomebody(sim, r);
  if (!near && sim.t >= r.j.hazardAt && r.speed > 1.2) danger(sim, r);
}

/** Too long without anything to decide, or a situation that cries out for something. */
function pressing(sim: RaceSim, r: Racer, x: Situation, list: Call[]): boolean {
  const p = r.j.pulse;
  if (p.heat <= 1 && sim.t - Math.max(p.decided, r.j.calmUntil) > 125) return true;
  // Nobody who has just run past somebody wants to meet the next one round the bend.
  if (p.heat > 1.5 || sim.t < p.offered + 40 + Math.min(3, p.skipped) * 12) return false;
  return list.some((c) => (c.want > 0.92 || (c.want >= CLEAR && c.wait > 40)) && answerable(sim, r, x, c, r.s + sight(r) + 20));
}
/** Whether there is anything on this road that would answer a call, before anybody walks up to it. */
function answerable(sim: RaceSim, r: Racer, x: Situation, c: Call, s: number): boolean {
  if (s > sim.edge(r).length - 14) return false;
  const rival = c.id === 'rivals' ? x.rival : null;
  // A crate from the sky needs a longer road than somebody who waits at the side of it.
  if ((rival || c.id === 'together') && sim.t >= sim.journey.crowdAt && r.s + 90 < sim.edge(r).length && (rival ? [rival] : x.crowd).some((q) => q.edge === r.edge)) return true;
  return options(sim, r, x, c.id, rival, s).length > 0 || (c.id === 'friends' && TERRAIN[sim.edge(r).terrain].mode === 'run' && x.friends.some((f) => !r.j.seen.has(friendId(f.npc))));
}
/** Everything that would answer one kind of call here and now. */
function options(sim: RaceSim, r: Racer, x: Situation, id: MomentId, rival: Racer | null, s: number): Encounter[] {
  // A way around the road needs road to go around.
  if (id === 'behind' && room(sim, r, s) < 110) return [];
  return inStore(sim, r, id).filter((q) => fits(q, sim.edge(r)) && (!q.peer || (rival !== null && r.rel[rival.id] >= q.bond![0] && r.rel[rival.id] <= q.bond![1])));
}

/** Where on the road ahead there is room for somebody to stand. Null when this road is nearly over. */
function spot(sim: RaceSim, r: Racer): number | null {
  const e = sim.edge(r);
  for (let k = 0; k < 4; k++) {
    const s = r.s + sight(r) + sim.rng.range(6, 34);
    if (s > e.length - 14) continue;
    if (sim.obByEdge[e.id].some((o) => !o.cleared && !r.passed.includes(o.id) && o.s > r.s && o.s < s + 10)) continue;
    if ((sim.journey.meetByEdge.get(e.id) ?? []).some((m) => Math.abs(m.s - s) < 26)) continue;
    return s;
  }
  return null;
}

/** Something from earlier in the race catches up with a racer. */
function comeback(sim: RaceSim, r: Racer): boolean {
  for (const d of r.j.due) {
    if (sim.t < d.at || r.progress < d.p) continue;
    if (d.stash !== undefined) { if (!hide(sim, r, d.stash, d.from.startsWith('bandit') ? 'camp' : 'mark')) continue; r.j.due.splice(r.j.due.indexOf(d), 1); sim.log(r, 'event', 'This must be the place'); return true; }
    const enc = d.later.enc ? JOURNEY[d.later.enc] : null;
    if (!enc) {
      r.j.due.splice(r.j.due.indexOf(d), 1);
      if (d.later.fx) applyFx(sim, r, d.later.fx, { enc: JOURNEY[d.from], face: d.face, peer: null, title: JOURNEY[d.from]?.name ?? 'An old story' });
      if (d.later.say) sim.log(r, 'event', d.later.say);
      return true;
    }
    if (sim.t < r.j.calmUntil || TERRAIN[sim.edge(r).terrain].mode !== 'run' || !holds(sim, r, enc.when)) continue;
    // A story that has ended does not come back.
    if (enc.story && enc.story !== JOURNEY[d.from]?.story ? false : enc.story && r.j.quests.some((q) => q.id === enc.story) && !storyOpen(r, enc.story) && enc.id !== 'cart_cold') { r.j.due.splice(r.j.due.indexOf(d), 1); return false; }
    const s = spot(sim, r);
    if (s === null) return false;
    r.j.due.splice(r.j.due.indexOf(d), 1);
    // The same person comes back, someone from their family looks different.
    const face = !enc.npc ? 0 : enc.npc === d.npc ? d.face : knownFace(r, enc.npc) ?? newFace(sim, r, enc.npc);
    addMeet(sim, { enc: enc.id, edge: r.edge, s, lat: side(sim, r, enc, s), face, owner: r.id, peer: -1, until: sim.t + 110 });
    r.j.storyAt = Math.max(r.j.storyAt, sim.t + 90);
    r.j.pulse.at.friends = r.j.pulse.offered = sim.t;
    r.j.meetAt = Math.max(r.j.meetAt, sim.t + 50);
    return true;
  }
  return false;
}
const side = (sim: RaceSim, r: Racer, enc: Encounter, s: number): number => (enc.sudden ? 0 : (sim.edge(r).half + 0.4) * farSide(sim.rng, sim.edge(r), s));

/** People who could be part of something with this racer. Nobody makes another player stop. */
const mates = (sim: RaceSim, r: Racer): Racer[] => sim.racers.filter((q) => q !== r && q.ai && q.finishTime === null && q.combat === null && q.ride === null && !q.ob && !q.visiting && !q.j.talk && sim.isNear(q, r, 45));

/**
 * Look at a racer's situation and put something on their way that suits it. It is always an offer: the director never
 * touches speed, energy, chances or places, and everybody plays by the same odds.
 */
function meetSomebody(sim: RaceSim, r: Racer): void {
  const e = sim.edge(r), p = r.j.pulse;
  if (TERRAIN[e.terrain].mode !== 'run' || sim.t < r.j.calmUntil) return;
  if ((sim.journey.meetByEdge.get(e.id) ?? []).some((m) => m.s > r.s && m.s < r.s + 130 && open(sim, r, m))) return;
  // Near the finish the road belongs to the race.
  if (r.progress > 0.95) return;
  // After a wild stretch everybody deserves a moment to breathe.
  if (p.heat > 2) { r.j.meetAt = sim.t + sim.rng.range(8, 16); return; }
  const s = spot(sim, r);
  if (s === null) return;
  const x = read(sim, r), list = calls(sim, r, x), ready = list.filter((c) => answerable(sim, r, x, c, s));
  if (ready.length && sim.rng.chance(ready.some((c) => c.wait > 40) ? 0.92 : 0.12 + 0.7 * ready[0].want) && offerMoment(sim, r, x, ready, s)) return;
  const near = mates(sim, r), lately = sim.t < r.j.storyAt;
  const pool = JOURNEY_LIST.filter((c) => !c.follow && !c.moment && !r.j.seen.has(c.id) && fits(c, e) && holds(sim, r, c.when) && (!c.peer || near.length > 0) && !(lately && (c.story || c.group === 'special')) && !(c.rare && r.j.rares >= 4)
    && !sim.journey.meets.some((m) => m.enc === c.id && m.edge === e.id));
  if (!pool.length) return;
  const t = r.j.traits, kind = (t.kindness + t.generosity) / 200, rough = (t.selfishness - t.honesty) / 200;
  const enc = sim.rng.weighted(pool, (c) => (c.weight ?? 1) * tint(sim, c.id) * suits(r, x, c)
    // Rare things stay rare: two to five in a race.
    * (c.rare ? (sim.t > 330 * (r.j.rares + 1) ? 1.5 : 0.12) : 1)
    * (c.group === 'friendly' || c.group === 'story' ? 1 + kind : c.group === 'danger' ? 1 + Math.max(0, rough) : 1)
    * list.reduce((w, q) => w * (1 + q.want * ((MOMENTS[q.id].lift?.[c.group] ?? 0) + (MOMENTS[q.id].also?.[c.id] ?? 0))), 1));
  // Somebody in trouble looks like somebody in trouble. Everything else is most fun with whoever keeps turning up.
  const peer = !enc.peer ? -1 : (enc.id === 'injured' ? [...near].sort((a, b) => a.energy - b.energy) : [...near].sort((a, b) => sim.distance(a, r) - rivalry(r, a.id) * 4 - sim.distance(b, r) + rivalry(r, b.id) * 4))[0].id;
  if (enc.rare) r.j.rares++;
  if (enc.story || enc.group === 'special') r.j.storyAt = sim.t + sim.rng.range(170, 290);
  const why = list.find((q) => (MOMENTS[q.id].also?.[enc.id] ?? 0) >= 1.5 && q.want > 0.35)?.id ?? '';
  stage(sim, r, x, enc, s, { peer, owner: enc.peer ? r.id : -1, why, until: enc.peer ? 40 : 95 });
}
function stage(sim: RaceSim, r: Racer, x: Situation, enc: Encounter, s: number, o: { peer: number; owner: number; why: MomentId | ''; until: number; face?: number }): void {
  const p = r.j.pulse;
  addMeet(sim, { enc: enc.id, edge: r.edge, s, lat: side(sim, r, enc, s), face: o.face ?? (enc.npc ? newFace(sim, r, enc.npc) : 0), owner: o.owner, peer: o.peer, until: sim.t + o.until, why: o.why });
  if (o.why) { p.at[o.why] = sim.t; delete p.since[o.why]; }
  p.offered = sim.t;
  p.diary.push({ t: Math.round(sim.t), why: o.why, enc: enc.id });
  if (p.diary.length > 8) p.diary.shift();
  r.j.meetAt = sim.t + pause(sim, x);
}
/** Seconds until the next idea. Shorter after a long time without a decision, longer when a lot is going on. */
const pause = (sim: RaceSim, x: Situation): number => sim.rng.range(45, 90) * clamp(0.88 + x.heat * 0.16, 0.88, 1.35) * (x.idle > 110 ? 0.8 : 1) * (x.skipped >= 3 ? 1.2 : 1);

/** Answer the loudest call of a situation. Returns false when nothing suits this place. */
function offerMoment(sim: RaceSim, r: Racer, x: Situation, list: Call[], s: number): boolean {
  const near = mates(sim, r), order = [...list];
  while (order.length) {
    const c = sim.rng.weighted(order, (q) => q.want ** 2.5);
    order.splice(order.indexOf(c), 1);
    if (c.id === 'together' && sim.t < sim.journey.crowdAt) continue;
    const rival = c.id === 'rivals' ? x.rival : null;
    // Two players who keep meeting, or a whole group: something for everybody to race for.
    if ((rival && !near.includes(rival)) || (c.id === 'together' && sim.rng.chance(0.5))) { if (sim.t >= sim.journey.crowdAt && airdrop(sim, r, rival ? [rival] : x.crowd, c.id)) return true; if (rival) continue; }
    let pool = options(sim, r, x, c.id, rival, s);
    // The very person who was helped comes back, with the same face. The better the friend, the likelier.
    const old = c.id === 'friends' ? x.friends.filter((q) => !r.j.seen.has(friendId(q.npc))) : [], f = old.length ? sim.rng.weighted(old, (q) => q.rel) : undefined;
    let face: number | undefined;
    if (f && (!pool.length || sim.rng.chance(0.65))) { pool = [JOURNEY[friendId(f.npc)]]; face = f.face; }
    if (!pool.length) continue;
    const enc = sim.rng.weighted(pool, (q) => (q.weight ?? 1) * tint(sim, q.id) * suits(r, x, q));
    if (rival) for (const [a, b] of [[r, rival], [rival, r]]) { a.j.pulse.runs[b.id] = Math.max(0, a.j.pulse.runs[b.id] - 2.5); a.j.pulse.at.rivals = sim.t; }
    if (c.id === 'together') { sim.journey.crowdAt = sim.t + 60; for (const q of x.crowd) q.j.pulse.at.together = sim.t; }
    stage(sim, r, x, enc, s, { peer: rival?.id ?? -1, owner: c.id === 'together' ? -1 : r.id, why: c.id, until: c.id === 'together' ? 80 : 110, face });
    return true;
  }
  return false;
}
/** Metres of free road behind a point. */
const room = (sim: RaceSim, r: Racer, s: number): number => Math.min(sim.edge(r).length, ...sim.obByEdge[r.edge].filter((o) => !o.cleared && !r.passed.includes(o.id) && o.s > s).map((o) => o.s)) - s;

/** A crate for everybody who is close by. Whoever opens it first has it. */
function airdrop(sim: RaceSim, r: Racer, group: Racer[], why: MomentId): boolean {
  const e = sim.edge(r), all = [r, ...group].filter((q) => q.edge === r.edge), s = Math.max(...all.map((q) => q.s)) + sim.rng.range(75, 125), d = STASHES.drop;
  if (all.length < 2 || s > e.length - 15 || sim.obByEdge[e.id].some((o) => !o.cleared && o.s > r.s && o.s < s + 8)) return false;
  put(sim, { id: sim.id(), type: 'drop', edge: e.id, s, lat: (e.half + sim.rng.range(d.off[0], d.off[1])) * farSide(sim.rng, e, s), hidden: 0, quality: d.quality, open: false, by: -1, owner: -1 });
  sim.journey.crowdAt = sim.t + 60;
  for (const q of all) { q.j.pulse.at[why] = q.j.pulse.offered = sim.t; q.j.pulse.diary.push({ t: Math.round(sim.t), why, enc: '' }); if (q.j.pulse.diary.length > 8) q.j.pulse.diary.shift(); q.j.meetAt = Math.max(q.j.meetAt, sim.t + sim.rng.range(35, 60)); sim.log(q, 'event', 'A crate is coming down by parachute, straight ahead'); }
  const names = all.slice(0, 3).map((q) => q.name);
  sim.news('discovery', `A crate comes down by parachute ahead of ${names.slice(0, -1).join(', ')} and ${names.at(-1)}. Whoever opens it first may keep it.`, r.id);
  return true;
}

/** A small danger on the move: a rolling boulder, a loose hold, a pull in the water. */
function danger(sim: RaceSim, r: Racer): void {
  const e = sim.edge(r), T = TERRAIN[e.terrain], v = sim.vehicle(r.vehicle);
  const mode = T.mode === 'climb' ? 'climb' : T.mode === 'swim' ? 'swim' : T.mode === 'steps' ? null : !v ? 'run' : VEHICLES[v.type].kind === 'motor' ? 'drive' : null;
  r.j.hazardAt = sim.t + (mode === 'climb' || mode === 'swim' ? sim.rng.range(13, 22) : sim.rng.range(48, 95) * clamp(0.9 + r.j.pulse.heat * 0.14, 0.9, 1.4));
  if (!mode || e.from === sim.map.start) return;
  const all = HAZARDS.filter((h) => h.mode === mode && (!h.regions || h.regions.includes(e.region))), pool = all.length > 1 ? all.filter((h) => h.id !== r.j.lastHazard) : all;
  if (!pool.length) return;
  const h = sim.rng.weighted(pool, (x) => x.weight), secs = testSecs(h.test);
  // Enough road left to see it through, and nothing else in the way.
  const need = r.speed * (secs + 1.5);
  if (e.length - r.s < need || sim.obByEdge[e.id].some((o) => !o.cleared && !r.passed.includes(o.id) && o.s > r.s && o.s < r.s + need)) { r.j.hazardAt = sim.t + 6; return; }
  r.j.lastHazard = h.id;
  if (plays(r)) startTest(sim, r, h.test, 'hazard', h.id);
  else { r.j.hazardAt += secs; hazardDone(sim, r, h.id, rollTest(sim, r, h.test)); }
}
export function hazardDone(sim: RaceSim, r: Racer, id: string, q: number): void {
  const h = HAZARDS.find((x) => x.id === id);
  if (!h || r.finishTime !== null || r.task || r.combat !== null) return;
  if (q >= PERFECT) { sim.gainXp(r, 6); r.wind = Math.min(100, r.wind + 14); sim.addMod(r, 'mul:all', 1.07, 5, 'Perfect move', true); r.stats.dodges++; return; }
  if (q >= 0.5) { sim.gainXp(r, 4); r.stats.dodges++; return; }
  r.stats.stumbles++;
  sim.log(r, 'obstacle', h.fail);
  if (h.mode === 'climb' || h.mode === 'swim') { r.s = Math.max(0, r.s - (h.mode === 'climb' ? 2.5 : 2)); sim.spend(r, 2.5); sim.addMod(r, 'mul:all', 0.7, 2.5, h.mode === 'climb' ? 'Slipped' : 'Pulled away', false); return; }
  if (h.mode === 'drive') {
    const v = sim.vehicle(r.vehicle);
    if (v) { v.dur = Math.max(1, v.dur - 6); r.speed *= 0.25; }
    sim.addMod(r, 'mul:all', 0.6, 2.2, 'Swerved', false);
    return;
  }
  tumble(sim, r, 2.4);
}

export function stepShared(sim: RaceSim): void {
  // People pack up and leave, unless somebody is still talking to them or on the way.
  dropMeets(sim, (m) => sim.t > m.until && !sim.racers.some((r) => r.j.talk?.meet === m.id || r.j.plan?.meet === m.id || (r.edge === m.edge && r.finishTime === null && Math.abs(r.s - m.s) < 40)));
}

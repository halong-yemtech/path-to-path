import { ATTR_LABEL, ATTRS } from '../../data/attributes';
import { ITEMS } from '../../data/items';
import { TRAIT_LABEL, type Encounter, type Fx, type TraitId } from '../../data/journey';
import { NPCS } from '../../data/npcs';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { withA } from '../../rng';
import { addItem, board, canDrive, consumeItem, discoverTrail, dropAt, giveLoot, revealAhead, takeOne } from '../actions';
import { startNpcFight } from '../combat';
import type { RaceSim } from '../race';
import { befriend, bond, esteem } from '../social';
import type { Racer } from '../types';
import { feel, knownFace, standing, trait } from './relations';
import { company } from './situation';
import { noteStory } from './stories';

/** Who and what an effect refers to. */
export interface Ctx { enc?: Encounter; face: number; peer: Racer | null; title: string }

export function fill(sim: RaceSim, r: Racer, text: string, c: Ctx): string {
  if (!text.includes('{')) return text;
  const near = sim.ranking[r.rank >= 2 ? r.rank - 2 : 1];
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'me' ? r.name : k === 'npc' ? (c.enc?.npc ? NPCS[c.enc.npc].names[c.face] : 'somebody') : k === 'peer' ? c.peer?.name ?? 'a passer-by' : k === 'rival' ? sim.racers[near]?.name ?? 'a rival' : ''));
}
const span = (sim: RaceSim, v: number | [number, number]): number => (typeof v === 'number' ? v : sim.rng.range(v[0], v[1]));

/** Never skip past an obstacle that still has to be faced, or past the end of the road. */
export function skipAhead(sim: RaceSim, r: Racer, d: number): number {
  const o = sim.obByEdge[r.edge].find((q) => !q.cleared && q.s > r.s && !r.passed.includes(q.id));
  const to = Math.max(r.s, Math.min(r.s + d, sim.edge(r).length - 1.5, o ? o.s - 1 : Infinity)), got = to - r.s;
  r.s = to;
  return got;
}

export function give(sim: RaceSim, r: Racer, id: string): void {
  if (addItem(sim, r, id, 1)) sim.log(r, 'item', `Got ${ITEMS[id].name}`);
  else { dropAt(sim, r, id); sim.log(r, 'item', `The pack is full: ${ITEMS[id].name} lies on the road`); }
}

/** Seconds of getting up again. A recovery kit halves them, three times. */
export function tumble(sim: RaceSim, r: Racer, secs: number, label = 'Getting back up'): void {
  let t = secs;
  if (r.inv.some((s) => s.item === 'recoverykit')) {
    t *= 0.5;
    if (++r.j.kit >= 3) { r.j.kit = 0; consumeItem(r, 'recoverykit'); sim.log(r, 'item', 'The recovery kit is used up'); }
  }
  sim.startTask(r, 'staggered', label, t, { k: 'stagger' });
}

/** Carry out everything an outcome stands for. Returns what changed, in a few words each. */
export function applyFx(sim: RaceSim, r: Racer, fx: Fx, c: Ctx): string[] {
  const out: string[] = [], rng = sim.rng;
  if (fx.money) {
    const m = Math.max(-r.money, Math.round(span(sim, fx.money)));
    r.money += m;
    if (m > 0) r.stats.moneyEarned += m;
    if (m) out.push(`${m > 0 ? '+' : ''}${m} coins`);
  }
  if (fx.tax) { const m = Math.round(r.money * fx.tax); r.money -= m; if (m) out.push(`-${m} coins`); }
  if (fx.take) {
    const slot = fx.take === 'item' ? (r.inv.length ? r.inv.map((s, i) => [ITEMS[s.item].price, i]).sort((a, b) => a[0] - b[0])[Math.floor(r.inv.length / 2)][1] : -1)
      : fx.take === 'food' ? r.inv.findIndex((s) => ITEMS[s.item].category === 'food')
        : r.inv.findIndex((s) => s.item === fx.take || ITEMS[s.item].tags?.includes(fx.take as never));
    if (slot >= 0) { out.push(`-${ITEMS[r.inv[slot].item].name}`); takeOne(r, slot); }
  }
  if (fx.restore) {
    sim.restore(r, fx.restore);
    const e = fx.restore.energy;
    if (e) out.push(`${e > 0 ? '+' : ''}${e} energy`);
    if ((fx.restore.morale ?? 0) >= 10) out.push('+morale');
  }
  if (fx.cleanse) r.mods = r.mods.filter((m) => m.good);
  if (fx.attr) {
    const a = fx.attr[0] === 'random' ? rng.pick(ATTRS) : fx.attr[0];
    sim.improve(r, a, fx.attr[1], c.title.toLowerCase());
    out.push(`${ATTR_LABEL[a]} ${fx.attr[1] > 0 ? '+' : ''}${fx.attr[1]}`);
  }
  if (fx.xp) { sim.gainXp(r, fx.xp); out.push(`+${fx.xp} XP`); }
  for (const m of [fx.mod, ...(fx.mods ?? [])]) if (m) { sim.applyEffects(r, [m], fx.label ?? c.title); out.push(fx.label ?? c.title); }
  if (fx.rel !== undefined) {
    const [npc, n] = typeof fx.rel === 'number' ? [c.enc?.npc, fx.rel] : fx.rel;
    if (npc) { const text = feel(sim, r, npc, npc === c.enc?.npc ? c.face : knownFace(r, npc) ?? 0, n); if (Math.abs(n) >= 10) out.push(text); }
  }
  if (fx.trait) for (const t in fx.trait) { const n = fx.trait[t as TraitId]!; trait(r, t as TraitId, n); if (Math.abs(n) >= 5) out.push(`${TRAIT_LABEL[t as TraitId]} ${n > 0 ? '+' : ''}${n}`); }
  if (fx.rep) esteem(r, fx.rep);
  // People who dislike a racer are less careful with the truth.
  if (fx.reveal && standing(r, c.enc?.npc, c.face) > -20) { revealAhead(sim, r, fx.reveal, false); out.push('Road ahead scouted'); }
  if (fx.trail) out.push(nextTrail(sim, r) ? 'Hidden trail learned' : 'Road ahead scouted');
  if (fx.item) { const id = typeof fx.item === 'string' ? fx.item : rng.pick(fx.item); give(sim, r, id); out.push(ITEMS[id].name); }
  if (fx.loot !== undefined) out.push(giveLoot(sim, r, fx.loot + standing(r, c.enc?.npc, c.face) * 0.001, c.title.toLowerCase()).name);
  if (fx.token) { for (let i = 0; i < fx.token; i++) addItem(sim, r, 'token', 1); out.push(fx.token > 1 ? `${fx.token} festival tokens` : 'Festival token'); }
  if (fx.ability) { const was = r.abilityAt; r.abilityAt = Math.max(Math.min(sim.t, was), was - fx.ability); if (was > sim.t) out.push('Ability ready sooner'); }
  if (fx.shield) { r.protectedUntil = Math.max(r.protectedUntil, sim.t + fx.shield); out.push(`Protected for ${Math.round(fx.shield)} s`); }
  if (fx.repair || fx.tune) {
    const v = sim.vehicle(r.vehicle);
    if (v) { if (fx.repair) { v.fault = null; v.dur = v.maxDur; } if (fx.tune) v.tune = Math.min(1.5, v.tune * 1.1); sim.worldRev++; out.push(fx.tune ? 'Vehicle tuned' : 'Vehicle repaired'); }
  }
  if (fx.vehicle) out.push(rideHome(sim, r, fx.vehicle, c));
  for (const f of [fx.flag].flat()) if (f && f !== 'bet_open') r.j.flags[f] = (r.j.flags[f] ?? 0) + 1;
  for (const l of [fx.later].flat()) if (l) r.j.due.push({ at: sim.t + span(sim, l.in), p: l.p ?? 0, from: c.enc?.id ?? '', face: c.face, npc: c.enc?.npc ?? null, later: l });
  if (fx.stash !== undefined) { r.j.due.push({ at: sim.t + 4, p: 0, from: c.enc?.id ?? '', face: c.face, npc: null, later: { in: [0, 0] }, stash: fx.stash }); out.push('Treasure ahead'); }
  if (fx.story) noteStory(sim, r, fx.story[0], fill(sim, r, fx.story[1], c), fx.story[2]);
  const q = c.peer;
  if (q) {
    if (fx.bond) { bond(r, q, fx.bond); out.push(`${q.name} ${fx.bond > 0 ? '+' : ''}${fx.bond}`); }
    if (fx.ally && befriend(sim, r, q)) out.push(`Allied with ${q.name}`);
    if (fx.bet) {
      if (fx.flag === 'bet_open') { r.j.bets.push({ who: q.id, amount: Math.min(fx.bet, r.money, q.money), cp: Math.max(r.checkpoint, q.checkpoint) + 1 }); out.push(`Bet: ${fx.bet} coins`); }
      else { const m = Math.min(Math.abs(fx.bet), fx.bet > 0 ? q.money : r.money) * Math.sign(fx.bet); r.money += m; q.money -= m; if (m > 0) r.stats.moneyEarned += m; out.push(`${m > 0 ? '+' : ''}${m} coins`); }
    }
    if (fx.peer) {
      const got = applyFx(sim, q, fx.peer, { ...c, peer: null, title: c.title });
      if (got.length) sim.log(q, 'coop', `${r.name}, ${c.title.toLowerCase()}: ${got.join(', ')}`);
    }
  }
  // Before anybody gets ahead, or nobody would be close enough to share in it.
  if (fx.crew) {
    const list = company(sim, r).filter((n) => !sim.busy(n) && !n.j.talk && !n.ob && !n.visiting);
    for (const n of list) { const got = applyFx(sim, n, fx.crew, { ...c, peer: null }); if (got.length) sim.log(n, 'coop', `Thanks to ${r.name}: ${got.join(', ')}`); bond(r, n, 5); }
    if (list.length) out.push(`${list.length === 1 ? list[0].name : `${list.length} others`} too`);
  }
  if (fx.skip) { const n = Math.round(skipAhead(sim, r, fx.skip)); if (n > 0) out.push(`${n} m further`); }
  if (fx.news) sim.news(fx.vehicle ? 'vehicle' : fx.skip ? 'discovery' : 'story', fill(sim, r, fx.news, c), r.id);
  // What stops a racer comes last, so that nothing after it can end it early.
  if (fx.stumble && !r.task) { tumble(sim, r, fx.stumble); out.push(`${fx.stumble} s lost`); }
  if (fx.delay && !r.task) { const d = span(sim, fx.delay); sim.startTask(r, 'exploring', c.title, d, { k: 'delay' }); out.push(`${Math.round(d)} s lost`); }
  if (fx.wear) { const v = sim.vehicle(r.vehicle); if (v) { v.dur = Math.max(1, v.dur - fx.wear); sim.worldRev++; out.push('Vehicle damaged'); } }
  if (fx.fight && r.combat === null) { r.task = null; startNpcFight(sim, r, [], null, { name: c.enc?.npc ? NPCS[c.enc.npc].names[c.face] : 'Bandit', power: 44 * fx.fight + r.progress * 10, count: 2 }); }
  return out;
}

/** Learn about the closest hidden trail that is still ahead. */
export function nextTrail(sim: RaceSim, r: Racer): boolean {
  let front = [r.atNode ?? sim.edge(r).to];
  for (let k = 0; k < 9 && front.length; k++) {
    const seen = new Set<number>();
    for (const n of front) for (const ei of sim.map.nodes[n].out) {
      const e = sim.map.edges[ei];
      if (e.hidden && !r.known.has(ei)) { discoverTrail(sim, r, ei, 'information'); return true; }
      if (!e.hidden) seen.add(e.to);
    }
    front = [...seen];
  }
  revealAhead(sim, r, 2, false);
  return false;
}

/** A vehicle as a gift. Where none can drive, a rental ticket keeps the promise. */
export function rideHome(sim: RaceSim, r: Racer, ids: (keyof typeof VEHICLES)[], c: Ctx): string {
  const e = sim.edge(r), fit = TERRAIN[e.terrain].vehicles ? ids.filter((t) => (VEHICLES[t].terrain[e.terrain] ?? 0) > 0.3) : [];
  const own = sim.vehicle(r.vehicle);
  if (own) { own.fault = null; own.dur = own.maxDur; own.fuel = 1; own.tune = Math.min(1.5, own.tune * 1.08); sim.worldRev++; return 'Vehicle overhauled'; }
  if (!fit.length || r.ride !== null) { give(sim, r, 'rentalticket'); return ITEMS.rentalticket.name; }
  // Nobody hands a truck to somebody who cannot steer it: the best match wins, with a little chance.
  const skill = (t: keyof typeof VEHICLES) => 1 / (1 + Math.max(0, VEHICLES[t].handling - r.base[VEHICLES[t].skill]) / 12);
  const v = sim.addVehicle(sim.rng.weighted(fit, skill), -1, r.edge, r.s);
  if (!canDrive(sim, r, v)) { give(sim, r, 'rentalticket'); return ITEMS.rentalticket.name; }
  board(sim, r, v, c.title.toLowerCase());
  const n = VEHICLES[v.type].name.toLowerCase();
  return withA(n)[0].toUpperCase() + withA(n).slice(1);
}

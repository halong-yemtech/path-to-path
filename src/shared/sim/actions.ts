import type { Attr } from '../data/attributes';
import { ATTRS } from '../data/attributes';
import { BUILDINGS, type BuildingAction } from '../data/buildings';
import { CHARACTERS } from '../data/characters';
import { ITEMS, ITEM_LIST, lootWeight, RARITY_ORDER, type EquipSlot, type ItemDef } from '../data/items';
import { OBSTACLES, type ObOption } from '../data/obstacles';
import { TERRAIN } from '../data/terrain';
import { FAULTS, VEHICLES, type FaultId } from '../data/vehicles';
import type { MapBuilding } from '../map/types';
import { clamp, withA } from '../rng';
import { bestOption } from './ai';
import { startNpcFight } from './combat';
import { attrOf, gearMul, hasFlag, hasTag, itemBonus, mulOf, successChance, slotCount, WEATHER, darkness, hasPassive, type ChanceParts } from './formulas';
import { sideTest, takeClover, takeKnack } from './journey';
import { ampOf, amplify, spendAmp } from './journey/enhance';
import { finishChoice } from './journey/encounters';
import { runHook, useBlock } from './journey/items';
import { noteItem, openStash } from './journey/move';
import { repPrice } from './journey/relations';
import type { RaceSim } from './race';
import { remember, bond, esteem } from './social';
import type { Obstacle, Racer, Task, VehicleInst } from './types';

// =============================================================================
// Items
// =============================================================================
export function addItem(sim: RaceSim, r: Racer, id: string, qty: number): boolean {
  const ok = stowAway(sim, r, id, qty);
  if (ok) noteItem(sim, r, id);
  return ok;
}
function stowAway(sim: RaceSim, r: Racer, id: string, qty: number): boolean {
  const d = ITEMS[id];
  if (!d) return false;
  r.gear = null;
  if (d.kind === 'equip' && !r.equip[d.slot!]) { r.equip[d.slot!] = { item: id, qty: 1, lvl: 1 }; r.stats.items++; return true; }
  const s = r.inv.find((q) => q.item === id && q.qty + qty <= d.stack);
  if (s) { s.qty += qty; r.stats.items += qty; return true; }
  if (sim.freeSlots(r) <= 0) {
    // A full pack is no problem with a boot to put things in.
    const v = sim.vehicle(r.vehicle);
    if (!v || !load(v, { item: id, qty, lvl: 1 })) return false;
    sim.log(r, 'item', `Put ${d.name} into the ${VEHICLES[v.type].name.toLowerCase()}`);
    r.stats.items += qty;
    return true;
  }
  r.inv.push({ item: id, qty, lvl: 1 });
  r.stats.items += qty;
  return true;
}
/** Take one item away again wherever `addItem` put it: pack, body or boot. */
export function loseItem(sim: RaceSim, r: Racer, id: string): boolean {
  if (consumeItem(r, id)) return true;
  const v = sim.vehicle(r.vehicle), i = v?.cargo.findIndex((s) => s.item === id) ?? -1;
  if (v && i >= 0) { if (--v.cargo[i].qty <= 0) v.cargo.splice(i, 1); return true; }
  const slot = ITEMS[id].slot;
  if (slot && r.equip[slot]?.item === id) { delete r.equip[slot]; r.gear = null; return true; }
  return false;
}

// --- Vehicle storage ---------------------------------------------------------------
/** Put a stack into the boot. Every vehicle has its own number of storage slots. */
function load(v: VehicleInst, s: { item: string; qty: number; lvl: number }): boolean {
  const same = v.cargo.find((q) => q.item === s.item && q.lvl === s.lvl && q.qty + s.qty <= ITEMS[s.item].stack);
  if (same) { same.qty += s.qty; return true; }
  if (v.cargo.length >= VEHICLES[v.type].storage) return false;
  v.cargo.push({ ...s });
  return true;
}
export function stow(sim: RaceSim, r: Racer, slot: number): boolean {
  const v = sim.vehicle(r.vehicle), s = r.inv[slot];
  if (!v || !s || r.combat !== null || r.task || !load(v, s)) return false;
  r.inv.splice(slot, 1);
  r.gear = null;
  sim.log(r, 'item', `Stowed ${ITEMS[s.item].name} in the ${VEHICLES[v.type].name.toLowerCase()}`);
  return true;
}
export function unstow(sim: RaceSim, r: Racer, slot: number): boolean {
  const v = sim.vehicle(r.vehicle), s = v?.cargo[slot];
  if (!v || !s || r.combat !== null || r.task || !intoPack(sim, r, s)) return false;
  v.cargo.splice(slot, 1);
  sim.log(r, 'item', `Took ${ITEMS[s.item].name} out of the ${VEHICLES[v.type].name.toLowerCase()}`);
  return true;
}
/** Put a whole stack into the pack, joining an equal one when there is room. */
function intoPack(sim: RaceSim, r: Racer, s: { item: string; qty: number; lvl: number }): boolean {
  const same = r.inv.find((q) => q.item === s.item && q.lvl === s.lvl && q.qty + s.qty <= ITEMS[s.item].stack);
  if (same) same.qty += s.qty; else if (sim.freeSlots(r) > 0) r.inv.push({ ...s }); else return false;
  r.gear = null;
  return true;
}
/** On leaving a vehicle the driver grabs what fits, the best things first. The rest stays for whoever finds it. */
function unload(sim: RaceSim, r: Racer, v: VehicleInst): void {
  if (!v.cargo.length) return;
  const worth = (s: { item: string }) => ITEMS[s.item].price;
  for (const s of [...v.cargo].sort((a, b) => worth(b) - worth(a))) if (intoPack(sim, r, s)) v.cargo.splice(v.cargo.indexOf(s), 1);
  if (v.cargo.length) sim.log(r, 'item', `Left ${v.cargo.map((s) => ITEMS[s.item].name).join(', ')} in the ${VEHICLES[v.type].name.toLowerCase()}`);
}
export function takeOne(r: Racer, slot: number): void {
  r.gear = null;
  const s = r.inv[slot];
  if (s && --s.qty <= 0) r.inv.splice(slot, 1);
}
export function consumeItem(r: Racer, id: string): boolean {
  const i = r.inv.findIndex((s) => s.item === id);
  if (i < 0) return false;
  takeOne(r, i);
  return true;
}
export function randomLoot(sim: RaceSim, quality: number, r?: Racer): ItemDef {
  const region = r ? sim.edge(r).region : undefined;
  return sim.rng.weighted(ITEM_LIST, (i) => lootWeight(i, clamp(quality, 0, 1), region));
}
export function giveLoot(sim: RaceSim, r: Racer, quality: number, how: string): ItemDef {
  const d = randomLoot(sim, quality + sim.luck(r) / 500, r);
  if (!addItem(sim, r, d.id, 1)) { dropAt(sim, r, d.id); sim.log(r, 'item', `Found ${d.name} (${how}) but the pack is full`); return d; }
  sim.log(r, 'item', `Got ${d.name} (${how})`);
  if (RARITY_ORDER.indexOf(d.rarity) >= 2) sim.news('item', `${r.name} has found ${withA(d.rarity)} item: ${d.name}.`, r.id, { big: RARITY_ORDER.indexOf(d.rarity) >= 4 });
  return d;
}
/** Leave an item on the road where anybody can pick it up. */
export function dropAt(sim: RaceSim, r: Racer, item: string): void {
  const e = sim.edge(r);
  sim.addPickup(r.edge, clamp(r.s - 3, 2, e.length - 2), clamp(r.lat + sim.rng.range(-1.5, 1.5), -e.half + 1, e.half - 1), item, true);
}

export function useSlot(sim: RaceSim, r: Racer, slot: number, arg?: string): boolean {
  const s = r.inv[slot];
  if (!s) return false;
  const d = ITEMS[s.item];
  if ((r.itemCd[d.id] ?? 0) > sim.t) return false;
  if (d.kind === 'equip') {
    const old = r.equip[d.slot!];
    if (d.slot === 'back' && r.inv.length - 1 + (old ? 1 : 0) > 6 + r.j.packs + (d.slots ?? 0)) return false;
    r.inv.splice(slot, 1);
    r.equip[d.slot!] = s;
    if (old) r.inv.push(old);
    sim.log(r, 'item', `Equipped ${d.name}`);
    return true;
  }
  if (useBlock(sim, r, d)) return false;
  if (d.hook === 'tire') { runHook(sim, r, d); consumeItem(r, d.id); return true; }
  if (d.kind === 'consumable') {
    if (r.combat !== null && d.useTime) return false;
    if (r.task && d.useTime) return false;
    if (d.cooldown) r.itemCd[d.id] = sim.t + d.cooldown;
    if (d.useTime && r.ride === null) {
      sim.startTask(r, d.category === 'medical' ? 'healing' : 'eating', d.category === 'medical' ? `Using ${d.name}` : `Eating ${d.name}`, d.useTime, { k: 'use', item: d.id });
      return true;
    }
    if (!runHook(sim, r, d, arg)) return false;
    consumeItem(r, d.id);
    applyConsumable(sim, r, d);
    return true;
  }
  if (d.kind === 'book') {
    if (sim.busy(r)) return false;
    sim.startTask(r, 'researching', `Reading ${d.name}`, d.useTime ?? 6, { k: 'read', item: d.id });
    return true;
  }
  const v = sim.vehicle(r.vehicle);
  if (d.kind === 'part') {
    if (!v) return false;
    if (d.id === 'turbo') { if (VEHICLES[v.type].kind !== 'motor') return false; v.tune *= 1.15; }
    if (d.id === 'offroadtires') { if (v.tires) return false; v.tires = true; }
    if (d.id === 'armorplate') { v.maxDur += 40; v.dur += 40; }
    takeOne(r, slot);
    sim.worldRev++;
    sim.log(r, 'vehicle', `Fitted ${d.name}`);
    return true;
  }
  if (d.id === 'repairkit') return v !== null && repairVehicle(sim, r);
  if (d.id === 'fuelcan' || d.id === 'battery') return v !== null && refuelVehicle(sim, r);
  return false;
}
function applyConsumable(sim: RaceSim, r: Racer, d: ItemDef): void {
  sim.restore(r, d.restore);
  sim.applyEffects(r, d.effects, d.name);
  if (d.cleanse) r.mods = r.mods.filter((m) => m.good);
  if (!d.hook) sim.log(r, 'item', `Used ${d.name}`);
}
export function dropSlot(sim: RaceSim, r: Racer, slot: number): boolean {
  const s = r.inv[slot];
  if (!s) return false;
  dropAt(sim, r, s.item);
  takeOne(r, slot);
  sim.log(r, 'item', `Discarded ${ITEMS[s.item].name}`);
  return true;
}
export function unequip(sim: RaceSim, r: Racer, slot: EquipSlot): boolean {
  const s = r.equip[slot];
  if (!s) return false;
  const slots = slot === 'back' ? 6 + r.j.packs : slotCount(r);
  if (r.inv.length + 1 > slots) return false;
  delete r.equip[slot];
  r.inv.push(s);
  sim.log(r, 'item', `Took off ${ITEMS[s.item].name}`);
  return true;
}

// =============================================================================
// Scouting
// =============================================================================
/** How well a racer reads the land, 0 to about 100. */
export const scoutEye = (r: Racer) => attrOf(r, 'intelligence') * 0.35 + attrOf(r, 'survival') * 0.35 + (hasTag(r, 'map') ? 35 : 0);
/** Chance to spot a hidden trail. The secret ways of the forest and the canyon are half known already. */
export const trailChance = (sim: RaceSim, r: Racer, ei: number) => clamp((scoutEye(r) * 0.8 + sim.luck(r) * 0.15) / 100 + (sim.map.edges[ei].route ? 0.28 : 0), 0, 0.95);
/** Reveal what is ahead when a racer reaches a junction. */
export function scoutFrom(sim: RaceSim, r: Racer, node: number): void {
  const reveal = hasFlag(r, 'reveal');
  const eye = scoutEye(r);
  for (const ei of sim.map.nodes[node].out) {
    const e = sim.map.edges[ei];
    if (e.hidden) {
      if (!r.known.has(ei) && (reveal || sim.rng.chance(trailChance(sim, r, ei)))) discoverTrail(sim, r, ei, 'spotted');
      continue;
    }
    for (const o of sim.obByEdge[ei]) if (reveal || o.seen || sim.rng.chance(eye / 100)) see(sim, r, o);
  }
}
export function see(sim: RaceSim, r: Racer, o: Obstacle): void {
  r.scouted.add(o.id);
  for (const q of sim.racers) if (q !== r && sim.allied(q, r)) q.scouted.add(o.id);
}
export function discoverTrail(sim: RaceSim, r: Racer, ei: number, how: string): void {
  if (r.known.has(ei)) return;
  r.known.add(ei);
  for (const q of sim.racers) if (q !== r && sim.allied(q, r)) q.known.add(ei);
  const e = sim.map.edges[ei];
  sim.log(r, 'route', `Discovered a hidden trail from ${sim.map.nodes[e.from].name} (${how})`);
  sim.news('discovery', `${r.name} has discovered a hidden shortcut near ${sim.map.nodes[e.from].name}.`, r.id);
}
/** Reveal obstacles up to `depth` roads ahead and optionally the closest hidden trail. */
export function revealAhead(sim: RaceSim, r: Racer, depth: number, trail: boolean): void {
  let front = new Set([r.atNode ?? sim.edge(r).to]);
  for (const o of sim.obByEdge[r.edge]) see(sim, r, o);
  let found = !trail;
  for (let k = 0; k < depth; k++) {
    const nextFront = new Set<number>();
    for (const n of front) for (const ei of sim.map.nodes[n].out) {
      const e = sim.map.edges[ei];
      if (e.hidden) { if (!found && !r.known.has(ei)) { discoverTrail(sim, r, ei, 'information'); found = true; } continue; }
      for (const o of sim.obByEdge[ei]) see(sim, r, o);
      nextFront.add(e.to);
    }
    front = nextFront;
  }
}

// =============================================================================
// Obstacles
// =============================================================================
export interface OptionView {
  id: string; label: string; attr: Attr | null; chance: number; parts: ChanceParts | null;
  time: number; energy: number; cost: number; foot: boolean; clears: boolean; ok: boolean; why: string; helpers: number;
  item: string | null;
}

export function meetObstacle(sim: RaceSim, r: Racer, o: Obstacle): void {
  r.ob = { id: o.id, fails: 0, since: sim.t };
  if (!o.seen) { o.seen = true; sim.worldRev++; }
  see(sim, r, o);
  const d = OBSTACLES[o.type];
  sim.log(r, 'obstacle', `Faced ${d.name.toLowerCase()} on ${sim.edge(r).name}`);
  r.speed = 0;
  // Snap decisions come faster to sharper minds.
  if (r.ai) r.aiNext = Math.max(r.aiNext, sim.t + 1.9 - attrOf(r, 'intelligence') * 0.012);
}

function buildOption(sim: RaceSim, r: Racer, o: Obstacle, opt: ObOption, helpers: Racer[]): OptionView {
  const parts = opt.attr ? successChance(r, opt.attr, o.diff + opt.dd, sim.weather, { tag: opt.tag, helpers }) : null;
  const skill = opt.attr ? Math.min(100, attrOf(r, opt.attr) + itemBonus(r, opt.tag).bonus * 0.5) : 50;
  const time = (opt.attr ? opt.time * (1.32 - skill * 0.0062) : opt.time) * (helpers.length ? 0.74 : 1);
  const cost = Math.round((opt.cost ?? 0) * priceMul(r));
  const energy = opt.energy > 0 ? opt.energy * (1.3 - attrOf(r, 'stamina') * 0.006) : opt.energy;
  let ok = true, why = '';
  if (cost > r.money) { ok = false; why = 'Not enough money'; }
  return { id: opt.id, label: opt.label, attr: opt.attr, chance: parts ? parts.chance : 100, parts, time, energy, cost, foot: !!opt.foot, clears: !!opt.clears, ok, why, helpers: helpers.length, item: itemBonus(r, opt.tag).item };
}

/** Racers at the same obstacle who would join this attempt right now. */
export function helpersFor(sim: RaceSim, r: Racer, o: Obstacle): Racer[] {
  const out: Racer[] = [];
  const v = sim.vehicle(r.vehicle);
  for (const q of sim.racers) {
    if (q === r || q.finishTime !== null || q.combat !== null) continue;
    if (v?.passengers.includes(q.id)) { out.push(q); continue; }
    if (!q.ai || q.task || q.ob?.id !== o.id) continue;
    if (sim.allied(q, r) || willHelp(sim, q, r)) out.push(q);
  }
  return out.slice(0, 4);
}
const HELPFUL: Record<string, number> = { cooperative: 45, survivor: 15, balanced: 15, intelligent: 12, explorer: 10, cautious: 8, athletic: 0, vehicle: 0, gambler: 5, opportunistic: 0, competitive: -20, aggressive: -25 };
export function willHelp(_sim: RaceSim, q: Racer, r: Racer): boolean {
  return q.rel[r.id] + r.rep * 0.15 + HELPFUL[CHARACTERS[q.id].personality] + q.mood * 10 > 12;
}

export function obstacleOptions(sim: RaceSim, r: Racer, o: Obstacle, fails = r.ob?.fails ?? 0): OptionView[] {
  const d = OBSTACLES[o.type];
  const helpers = r.ob?.id === o.id ? helpersFor(sim, r, o) : [];
  const list = d.opts.map((opt) => buildOption(sim, r, o, opt, opt.attr && !opt.fight ? helpers : []));
  if (fails >= 2) {
    const blocked = d.opts.filter((q) => !q.clears && q.attr).every((q) => q.foot);
    list.push({ id: 'slow', label: d.slow, attr: null, chance: 100, parts: null, time: d.slowTime, energy: 2, cost: 0, foot: blocked, clears: false, ok: true, why: '', helpers: 0, item: null });
  }
  return list;
}

export function startOption(sim: RaceSim, r: Racer, optId: string): boolean {
  if (!r.ob || r.task || r.combat !== null) return false;
  const o = sim.obstacles.find((q) => q.id === r.ob!.id);
  if (!o) { r.ob = null; return false; }
  const view = obstacleOptions(sim, r, o).find((q) => q.id === optId);
  if (!view || !view.ok) return false;
  const d = OBSTACLES[o.type];
  const opt = d.opts.find((q) => q.id === optId);
  if (view.cost) r.money -= view.cost;
  if (view.foot && r.vehicle !== null) {
    const v = sim.vehicle(r.vehicle)!;
    sim.log(r, 'vehicle', `Left the ${VEHICLES[v.type].name.toLowerCase()} behind at the ${d.name.toLowerCase()}`);
    const riders = [...v.passengers];
    leaveVehicle(sim, r);
    for (const q of riders) sim.racers[q].ob = { id: o.id, fails: 0, since: sim.t };
  }
  if (opt?.fight) {
    const allies = helpersFor(sim, r, o);
    startNpcFight(sim, r, allies, o);
    return true;
  }
  const helpers = view.helpers ? helpersFor(sim, r, o) : [];
  const act = opt?.act ?? 'crossing';
  sim.startTask(r, act, optId === 'slow' ? d.slow : `${opt!.label}`, view.time, { k: 'obstacle', ob: o.id, opt: optId, helpers: helpers.map((h) => h.id) });
  sideTest(sim, r, opt?.attr ?? null, 'obstacle');
  for (const h of helpers) if (h.ride === null) sim.startTask(h, 'helping', `Helping ${r.name}`, view.time + 0.5, { k: 'assist', leader: r.id });
  if (helpers.length) sim.news('coop', `${[r, ...helpers].map((q) => q.name).join(' and ')} are tackling the ${d.name.toLowerCase()} together.`, r.id);
  return true;
}

/** Join somebody else's attempt at the obstacle you are both facing. */
export function assist(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || r.task || !r.ob || !q.task || q.task.data.k !== 'obstacle' || q.task.data.ob !== r.ob.id || q === r) return false;
  if (q.task.data.helpers.includes(r.id)) return false;
  q.task.data.helpers.push(r.id);
  q.task.dur = q.task.t + (q.task.dur - q.task.t) * 0.72;
  sim.startTask(r, 'helping', `Helping ${q.name}`, q.task.dur - q.task.t + 0.5, { k: 'assist', leader: q.id });
  sim.news('coop', `${r.name} is helping ${q.name}.`, r.id);
  return true;
}

function pass(sim: RaceSim, r: Racer, o: Obstacle): void {
  r.passed.push(o.id);
  if (r.ob?.id === o.id) r.ob = null;
  r.stats.obstacles++;
  r.waitSince = sim.t;
  if (r.edge === o.edge) r.s = Math.max(r.s, o.s + 0.05);
}

export function clearObstacle(sim: RaceSim, o: Obstacle, by: Racer | null): void {
  if (o.cleared) return;
  o.cleared = true;
  o.by = by?.id ?? -1;
  sim.worldRev++;
  for (const q of sim.racers) if (q.ob?.id === o.id && !q.task && q.combat === null) { q.ob = null; q.passed.push(o.id); q.waitSince = sim.t; if (q !== by) sim.log(q, 'obstacle', 'The road is open again'); }
}

export function autoOption(sim: RaceSim, r: Racer): void {
  const o = sim.obstacles.find((q) => q.id === r.ob?.id);
  if (!o) { r.ob = null; return; }
  const best = bestOption(sim, r, o);
  if (best) startOption(sim, r, best);
}

function resolveObstacle(sim: RaceSim, r: Racer, task: Task & { data: { k: 'obstacle'; ob: number; opt: string; helpers: number[] } }): void {
  const o = sim.obstacles.find((q) => q.id === task.data.ob);
  if (!o || !r.ob) { r.ob = null; return; }
  const d = OBSTACLES[o.type];
  const opt = d.opts.find((q) => q.id === task.data.opt);
  const helpers = task.data.helpers.map((h) => sim.racers[h]);
  const free = () => { for (const h of helpers) if (h.task?.data.k === 'assist') h.task = null; };
  const energy = opt ? (opt.energy > 0 ? opt.energy * (1.3 - attrOf(r, 'stamina') * 0.006) : opt.energy) : 2;
  sim.spend(r, energy);
  for (const h of helpers) if (h.ride === null && energy > 0) sim.spend(h, energy * 0.5);
  if (!opt || !opt.attr) { free(); pass(sim, r, o); sim.log(r, 'obstacle', `Got past the ${d.name.toLowerCase()} the slow, safe way`); return; }

  const c = successChance(r, opt.attr, o.diff + opt.dd, sim.weather, { tag: opt.tag, helpers });
  c.chance = clamp(c.chance + takeKnack(r) + takeClover(r), 5, 97);
  let win = sim.rng.next() * 100 < c.chance;
  if (!win) {
    const second = r.mods.findIndex((m) => m.key === 'reroll');
    if (second >= 0) { r.mods.splice(second, 1); win = sim.rng.next() * 100 < Math.max(c.chance, 55); sim.log(r, 'obstacle', `Second chance on the ${d.name.toLowerCase()}`); }
  }
  // Single-use tools are spent whatever the outcome.
  const used = itemBonus(r, opt.tag).item;
  if (used && ITEMS[used].single) consumeItem(r, used);
  free();
  if (win) {
    pass(sim, r, o);
    sim.gainXp(r, 14 + Math.round(o.diff * 0.12));
    sim.practise(r, opt.attr, 1);
    sim.log(r, 'obstacle', `Beat the ${d.name.toLowerCase()}: ${opt.label.toLowerCase()} (${Math.round(c.chance)}%)`);
    for (const h of helpers) {
      if (h.ob?.id === o.id || h.ride !== null) { if (h.ride === null) pass(sim, h, o); else h.stats.obstacles++; }
      h.stats.coop++; r.stats.coop++;
      esteem(h, 2);
      sim.gainXp(h, 12); sim.gainXp(r, 5);
      bond(r, h, 10); remember(sim, r, h, 'cooperated', 10); remember(sim, h, r, 'cooperated', 10);
      sim.log(h, 'coop', `Helped ${r.name} past the ${d.name.toLowerCase()}`);
      sim.log(r, 'coop', `${h.name} helped with the ${d.name.toLowerCase()}`);
    }
    if (opt.clears) {
      clearObstacle(sim, o, r);
      sim.news('race', opt.act === 'repairing' ? `${r.name} has repaired the way past the ${d.name.toLowerCase()} on ${sim.map.edges[o.edge].name}.` : `${r.name} has cleared the ${d.name.toLowerCase()} on ${sim.map.edges[o.edge].name}.`, r.id);
    }
    if (opt.reward === 'money') { const m = sim.rng.int(25, 60); r.money += m; r.stats.moneyEarned += m; }
    if (opt.reward === 'loot') giveLoot(sim, r, 0.35, d.name.toLowerCase());
    if (opt.reward === 'rare') giveLoot(sim, r, 0.85, d.name.toLowerCase());
    return;
  }
  r.ob.fails++;
  r.ob.since = sim.t;
  r.stats.failures++;
  sim.gainXp(r, 5);
  for (const h of helpers) if (h.ob) h.ob.since = sim.t;
  failObstacle(sim, r, o, opt.attr, d.name);
}

/** Damage something the racer is wearing: an improved item loses a level, a plain one wears out. Returns what happened. */
export function damageGear(sim: RaceSim, r: Racer): string {
  // A pack that is still needed to hold everything only gets scuffed.
  const slots = (Object.keys(r.equip) as EquipSlot[]).filter((k) => r.equip[k] && (k !== 'back' || r.equip[k].lvl > 1 || r.inv.length <= 6 + r.j.packs));
  if (!slots.length) return 'scuffed their gear';
  const k = sim.rng.pick(slots), s = r.equip[k]!, name = ITEMS[s.item].name;
  r.gear = null;
  if (s.lvl > 1) { s.lvl--; return `damaged ${name}`; }
  delete r.equip[k];
  return `wore out ${name}`;
}

/** Failing hurts, in one of several ways, but never ends a race. */
export function failObstacle(sim: RaceSim, r: Racer, o: Obstacle, a: Attr, name: string): void {
  const soft = hasTag(r, 'armor') ? 0.55 : 1;
  const e = sim.map.edges[o.edge];
  const canTurn = sim.t > r.turnbackAt && r.vehicle === null && sim.map.nodes[e.from].out.filter((q) => !sim.closed.has(q) && !sim.map.edges[q].hidden).length > 1 && r.s < 130;
  const worn = Object.values(r.equip).some(Boolean);
  const kinds: [string, number][] = [['time', 5], ['energy', 5], ['attr', 4], ['gear', r.inv.length || worn ? 2 : 0], ['money', r.money > 20 ? 2 : 0], ['turn', canTurn ? 1.4 : 0], ['collapse', r.energy < 35 ? 4 * soft : 0]];
  const kind = sim.rng.weighted(kinds, (k) => k[1])[0];
  const low = name.toLowerCase();
  let msg = '';
  let delay = sim.rng.range(3, 6) * soft;
  if (kind === 'time') { delay = sim.rng.range(7, 11) * soft; msg = 'lost time'; }
  if (kind === 'energy') { const n = sim.rng.range(9, 16) * soft; sim.spend(r, n); msg = `lost ${Math.round(n)} energy`; }
  if (kind === 'attr') { sim.addMod(r, `attr:${a}`, -Math.round(8 * soft), 70, 'Strained', false); msg = 'strained something'; }
  if (kind === 'gear') {
    if (r.inv.length && (!worn || sim.rng.chance(0.6))) { const i = sim.rng.int(0, r.inv.length - 1); msg = `broke ${ITEMS[r.inv[i].item].name}`; takeOne(r, i); }
    else msg = damageGear(sim, r);
  }
  if (kind === 'money') { const n = Math.round(r.money * sim.rng.range(0.1, 0.25) * soft); r.money -= n; msg = `lost ${n} coins`; }
  if (kind === 'turn') {
    r.turnbackAt = sim.t + 400;
    r.ob = null; r.s = 0; r.atNode = e.from; r.next = null; r.waitSince = sim.t; r.passed = [];
    see(sim, r, o);
    sim.log(r, 'route', `Driven back by the ${low}. Another road looks better now`);
    msg = 'was driven back to the junction';
  }
  r.morale = Math.max(0, r.morale - 5);
  // Somebody who was already running on empty has nothing left to give.
  if (kind === 'collapse') { r.energy = 0; sim.log(r, 'obstacle', `Failed at the ${low}: that took the last of their strength`); sim.recover(r); return; }
  sim.log(r, 'obstacle', `Failed at the ${low}: ${msg}`);
  sim.startTask(r, 'staggered', 'Getting back up', delay, { k: 'stagger' });
}

// =============================================================================
// Buildings
// =============================================================================
export function priceMul(r: Racer): number { return mulOf(r, 'price') * (1.12 - attrOf(r, 'negotiation') * 0.0026) * repPrice(r); }

export function buildingAt(sim: RaceSim, node: number, b: number): MapBuilding | null {
  return sim.map.nodes[node].buildings.find((q) => q.id === b) ?? null;
}
export function planVisit(sim: RaceSim, r: Racer, b: number): boolean {
  if (r.atNode !== null) return buildingAt(sim, r.atNode, b) ? enterBuilding(sim, r, b) : false;
  const near = sim.nearNode(r);
  // Just past the junction: step back to it.
  if (near !== null && near === sim.edge(r).from && buildingAt(sim, near, b) && !sim.busy(r) && !r.ob) {
    r.atNode = near; r.s = 0; r.next = null;
    return enterBuilding(sim, r, b);
  }
  if (!buildingAt(sim, sim.edge(r).to, b)) return false;
  r.planVisit = b;
  return true;
}
export function enterBuilding(sim: RaceSim, r: Racer, b: number): boolean {
  if (sim.busy(r) || r.ob || r.atNode === null) return false;
  const q = buildingAt(sim, r.atNode, b);
  if (!q) return false;
  r.visiting = { node: r.atNode, b };
  r.resting = false;
  r.waitSince = sim.t;
  r.stats.buildings++;
  sim.log(r, 'place', `Entered the ${BUILDINGS[q.type].name.toLowerCase()} in ${sim.map.nodes[r.atNode].name}`);
  return true;
}
const usedKey = (b: number, act: string) => `${b}:${act}`;

export function actionState(sim: RaceSim, r: Racer, b: MapBuilding, a: BuildingAction): { price: number; ok: boolean; why: string } {
  let price = Math.round(a.price * priceMul(r));
  if (freeMeal(r, b, a)) price = 0;
  if (a.hook === 'refuel' && sim.fuelShortageUntil > sim.t) price = Math.round(price * 2.6);
  let ok = true, why = '';
  if (price > r.money) { ok = false; why = 'Not enough money'; }
  if (a.limit && (r.used[usedKey(b.id, a.id)] ?? 0) >= a.limit) { ok = false; why = 'Already done here'; }
  const v = sim.vehicle(r.vehicle);
  if ((a.hook === 'repair' || a.hook === 'refuel' || (a.hook === 'upgrade' && a.activity === 'repairing')) && !v) { ok = false; why = 'You have no vehicle'; }
  if (a.hook === 'refuel' && v && (VEHICLES[v.type].energy === 'none' || v.fuel > 0.95)) { ok = false; why = 'Nothing to fill'; }
  if (a.hook === 'repair' && v && !v.fault && v.dur > v.maxDur * 0.97) { ok = false; why = 'Already in top shape'; }
  if (a.hook === 'upgrade' && a.activity === 'shopping' && !Object.values(r.equip).some((s) => s && s.lvl < 3)) { ok = false; why = 'Nothing to upgrade'; }
  if (a.hook === 'sellall' && !r.inv.some((s) => ITEMS[s.item].category === 'treasure')) { ok = false; why = 'No treasure to sell'; }
  return { price, ok, why };
}

/** A ticket pays for the next proper meal. */
const freeMeal = (r: Racer, b: MapBuilding, a: BuildingAction): boolean => (b.type === 'diner' || b.type === 'restaurant') && a.activity === 'eating' && a.price > 0 && r.inv.some((s) => s.item === 'mealticket');

export function doAction(sim: RaceSim, r: Racer, id: string, arg?: string): boolean {
  if (!r.visiting || r.task || r.combat !== null) return false;
  const b = buildingAt(sim, r.visiting.node, r.visiting.b);
  const a = b && BUILDINGS[b.type].actions.find((q) => q.id === id);
  if (!b || !a) return false;
  const st = actionState(sim, r, b, a);
  if (!st.ok) return false;
  if (a.train === 'choose' && !ATTRS.includes(arg as Attr)) return false;
  if (freeMeal(r, b, a)) { consumeItem(r, 'mealticket'); sim.log(r, 'item', 'The meal is free with the ticket'); }
  r.money -= st.price;
  r.used[usedKey(b.id, id)] = (r.used[usedKey(b.id, id)] ?? 0) + 1;
  sim.startTask(r, a.activity, a.label, a.time, { k: 'building', node: r.visiting.node, b: b.id, act: id, arg });
  return true;
}

function finishAction(sim: RaceSim, r: Racer, data: { node: number; b: number; act: string; arg?: string }): void {
  const b = buildingAt(sim, data.node, data.b);
  const a = b && BUILDINGS[b.type].actions.find((q) => q.id === data.act);
  if (!b || !a) return;
  r.waitSince = sim.t;
  let win = true;
  if (a.check) {
    const c = successChance(r, a.check.attr, a.check.diff, sim.weather, { outdoors: false, tag: a.check.attr === 'survival' ? 'light' : undefined });
    win = sim.rng.next() * 100 < c.chance;
    sim.practise(r, a.check.attr, win ? 1 : 0.4);
    sim.gainXp(r, win ? 18 : 8);
  }
  if (a.restore && win) sim.restore(r, a.restore);
  if (a.restore && !win) { sim.restore(r, { hunger: 12, hydration: 12 }); sim.log(r, 'place', `${a.label} went badly`); }
  if (a.restore && win) sim.log(r, 'rest', `${a.label} at the ${BUILDINGS[b.type].name.toLowerCase()}`);
  if (a.train && a.train !== 'choose') { sim.improve(r, a.train, a.gain ?? 3, a.label.toLowerCase()); sim.gainXp(r, 10); }
  const v = sim.vehicle(r.vehicle);
  switch (a.hook) {
    case 'cleanse': r.mods = r.mods.filter((m) => m.good); break;
    case 'surprise': {
      const x = sim.rng.next();
      if (x < 0.07) { sim.addMod(r, 'mul:all', 0.88, 60, 'Upset stomach', false); sim.log(r, 'event', 'The special was not special. Upset stomach'); }
      else if (x < 0.2) { r.morale = Math.min(100, r.morale + 15); addItem(sim, r, 'chocolate', 1); sim.log(r, 'event', 'Free dessert from a fan'); }
      else if (x < 0.32) { sim.log(r, 'event', 'A trucker shared news of the road ahead'); revealAhead(sim, r, 1, true); }
      break;
    }
    case 'lab': labEnhance(sim, r, data.arg as Attr); break;
    case 'repair': if (v) { v.fault = null; v.dur = a.id === 'coolant' ? Math.min(v.maxDur, v.dur + 25) : v.maxDur; sim.worldRev++; sim.log(r, 'vehicle', `${VEHICLES[v.type].name} repaired`); } break;
    case 'refuel': if (v) { v.fuel = 1; if (v.fault === 'nofuel' || v.fault === 'nobattery') v.fault = null; sim.worldRev++; sim.log(r, 'vehicle', 'Tank full'); } break;
    case 'upgrade':
      if (a.activity === 'repairing') { if (v) { v.tune *= 1.1; v.maxDur += 15; v.dur += 15; sim.worldRev++; sim.log(r, 'vehicle', `${VEHICLES[v.type].name} tuned`); } }
      else {
        const s = Object.values(r.equip).filter((q) => q && q.lvl < 3).sort((x, y) => ITEMS[y!.item].price - ITEMS[x!.item].price)[0];
        if (s) { s.lvl++; sim.log(r, 'item', `${ITEMS[s.item].name} upgraded to level ${s.lvl}`); }
      }
      break;
    case 'info': revealAhead(sim, r, 3, true); break;
    case 'rumour': revealAhead(sim, r, 2, true); break;
    case 'explore': exploreResult(sim, r, win, BUILDINGS[b.type].name, a.id === 'puzzle' ? 0.95 : b.type === 'cave' ? 0.75 : 0.4); break;
    case 'mission': {
      const m = win ? sim.rng.int(55, 95) : sim.rng.int(8, 18);
      r.money += m; r.stats.moneyEarned += m;
      sim.log(r, 'place', win ? `${a.label}: earned ${m} coins` : `${a.label} went poorly: ${m} coins`);
      if (win && a.id === 'mission') sim.news('race', `${r.name} negotiated a ${m} coin reward in ${sim.map.nodes[data.node].name}.`, r.id);
      break;
    }
    case 'sellall': {
      let sum = 0;
      for (const s of [...r.inv]) if (ITEMS[s.item].category === 'treasure') { sum += ITEMS[s.item].price * s.qty; r.inv.splice(r.inv.indexOf(s), 1); }
      sum = Math.round(sum * (0.85 + attrOf(r, 'negotiation') * 0.003));
      r.money += sum; r.stats.moneyEarned += sum;
      sim.log(r, 'item', `Sold treasure for ${sum} coins`);
      break;
    }
    case 'arena': startNpcFight(sim, r, [], null); break;
    case 'fish': {
      if (!win) { sim.log(r, 'place', 'The fish were not interested'); break; }
      const n = sim.rng.int(1, 2);
      for (let i = 0; i < n; i++) if (!addItem(sim, r, 'fish', 1)) { sim.restore(r, ITEMS.fish.restore); break; }
      sim.log(r, 'item', `Caught ${n === 1 ? 'a fish' : 'two fish'} at the jetty`);
      if (sim.rng.chance(0.12 + sim.luck(r) / 500)) giveLoot(sim, r, 0.6, 'hooked from the river');
      break;
    }
    case 'gather': for (const id of sim.rng.shuffle(['fruit', 'water', 'bait', 'plank', 'rope', 'bandage']).slice(0, 2)) if (addItem(sim, r, id, 1)) sim.log(r, 'item', `Gathered ${ITEMS[id].name}`); break;
    default:
  }
}

export function labEnhance(sim: RaceSim, r: Racer, a: Attr): void {
  const x = sim.rng.next();
  const gain = x < 0.1 ? 20 : x < 0.6 ? 10 : x < 0.85 ? 5 : x < 0.95 ? 0 : -10;
  if (gain) sim.improve(r, a, gain, 'laboratory'); else sim.log(r, 'attr', 'The laboratory enhancement did nothing');
}

function exploreResult(sim: RaceSim, r: Racer, win: boolean, place: string, q: number): void {
  if (win) {
    const m = sim.rng.int(15, 45);
    r.money += m; r.stats.moneyEarned += m;
    giveLoot(sim, r, q, place.toLowerCase());
    if (sim.rng.chance(0.25)) revealAhead(sim, r, 1, true);
    return;
  }
  const x = sim.rng.next();
  if (x < 0.4) { sim.spend(r, 12); sim.log(r, 'event', `Fell through the floor in the ${place.toLowerCase()}`); }
  else if (x < 0.7) { sim.addMod(r, 'attr:agility', -8, 80, 'Twisted ankle', false); sim.log(r, 'event', `Twisted an ankle in the ${place.toLowerCase()}`); }
  else sim.log(r, 'event', `Found nothing in the ${place.toLowerCase()}`);
}

export function buyItem(sim: RaceSim, r: Racer, item: string): boolean {
  if (!r.visiting || r.task) return false;
  const line = sim.shops.get(r.visiting.b)?.find((l) => l.item === item);
  if (!line || line.qty <= 0) return false;
  const price = Math.round(line.price * priceMul(r));
  if (price > r.money) return false;
  if (!addItem(sim, r, item, 1)) return false;
  line.qty--;
  r.money -= price;
  sim.worldRev++;
  sim.log(r, 'item', `Bought ${ITEMS[item].name} for ${price} coins`);
  return true;
}
export function sellPrice(r: Racer, item: string): number {
  const d = ITEMS[item];
  return Math.round(d.price * (d.category === 'treasure' ? 0.85 : 0.4) * (0.85 + attrOf(r, 'negotiation') * 0.003));
}
export function sellItem(sim: RaceSim, r: Racer, slot: number): boolean {
  if (!r.visiting || r.task || !sim.shops.has(r.visiting.b)) return false;
  const s = r.inv[slot];
  if (!s) return false;
  const m = sellPrice(r, s.item);
  r.money += m; r.stats.moneyEarned += m;
  const line = sim.shops.get(r.visiting.b)!.find((l) => l.item === s.item);
  if (line) line.qty++; else sim.shops.get(r.visiting.b)!.push({ item: s.item, price: ITEMS[s.item].price, qty: 1 });
  sim.log(r, 'item', `Sold ${ITEMS[s.item].name} for ${m} coins`);
  takeOne(r, slot);
  sim.worldRev++;
  return true;
}

// =============================================================================
// Vehicles
// =============================================================================
export function vehiclePrice(sim: RaceSim, r: Racer, v: VehicleInst): number {
  const own = sim.vehicle(r.vehicle);
  // Trading in the current vehicle lowers the price.
  const credit = own ? VEHICLES[own.type].price * 0.4 * (own.dur / own.maxDur) : 0;
  return Math.max(10, Math.round(v.price * priceMul(r) - credit));
}
export function buyVehicle(sim: RaceSim, r: Racer, id: number): boolean {
  const v = sim.vehicle(id);
  if (!v || !r.visiting || r.task || v.price <= 0 || v.shop !== r.visiting.b || v.driver >= 0) return false;
  const price = vehiclePrice(sim, r, v);
  if (price > r.money) return false;
  r.money -= price;
  if (r.vehicle !== null) { const old = sim.vehicle(r.vehicle)!; leaveVehicle(sim, r); old.price = Math.round(VEHICLES[old.type].price * 0.7); old.shop = v.shop; sim.log(r, 'vehicle', `Traded in the ${VEHICLES[old.type].name.toLowerCase()}`); }
  v.price = 0; v.shop = -1;
  board(sim, r, v, `bought for ${price} coins`);
  return true;
}
/** Whether a vehicle can move at all where a racer stands. On a junction it can, because every road out is still open. */
export function canDrive(sim: RaceSim, r: Racer, v: VehicleInst): boolean {
  const t = sim.edge(r).terrain;
  return r.atNode !== null || (TERRAIN[t].vehicles && (VEHICLES[v.type].terrain[t] ?? 0) > 0);
}
export function canTake(sim: RaceSim, r: Racer, v: VehicleInst): boolean {
  if (v.driver >= 0 || v.price > 0 || r.finishTime !== null) return false;
  if (v.node >= 0) return sim.nearNode(r) === v.node;
  return v.edge === r.edge && Math.abs(v.s - r.s) < 14 && canDrive(sim, r, v);
}
export function takeVehicle(sim: RaceSim, r: Racer, id: number): boolean {
  const v = sim.vehicle(id);
  if (!v || r.task || r.combat !== null || r.ride !== null || !canTake(sim, r, v)) return false;
  if (v.node >= 0 && r.atNode === null) {
    // Wait at the junction while fetching it.
    const e = sim.edge(r);
    if (r.ob) return false;
    r.s = v.node === e.to ? e.length : 0;
    r.atNode = v.node;
    r.waitSince = sim.t;
  }
  if (r.visiting) r.visiting = null;
  sim.startTask(r, 'boarding', `Claiming the ${VEHICLES[v.type].name.toLowerCase()}`, 3, { k: 'acquire', veh: v.id });
  return true;
}
export function board(sim: RaceSim, r: Racer, v: VehicleInst, how: string): void {
  if (r.vehicle !== null) leaveVehicle(sim, r);
  v.driver = r.id; v.node = -1; v.edge = -1;
  r.vehicle = v.id;
  if (!v.usedBy.includes(r.id)) { v.usedBy.push(r.id); r.stats.vehicles++; }
  r.waitSince = sim.t;
  sim.worldRev++;
  const n = VEHICLES[v.type].name.toLowerCase();
  sim.log(r, 'vehicle', `Acquired ${withA(n)} (${how})`);
  if (v.cargo.length) sim.log(r, 'item', `In the boot: ${v.cargo.map((s) => ITEMS[s.item].name).join(', ')}`);
  sim.news('vehicle', `${r.name} has acquired ${withA(n)}.`, r.id);
}
/** Park the vehicle where the racer stands. It stays in the world for anybody to use. */
export function leaveVehicle(sim: RaceSim, r: Racer): VehicleInst | null {
  const v = sim.vehicle(r.vehicle);
  if (!v) return null;
  ejectPassengers(sim, v);
  unload(sim, r, v);
  v.driver = -1;
  if (r.atNode !== null) { v.node = r.atNode; v.edge = -1; } else { v.node = -1; v.edge = r.edge; v.s = Math.max(1, r.s - 2); v.lat = clamp(r.lat + 2, -sim.edge(r).half + 1, sim.edge(r).half - 1); }
  r.vehicle = null; r.brake = false;
  r.speed = Math.min(r.speed, 5);
  r.waitSince = sim.t;
  sim.worldRev++;
  return v;
}
export function ejectPassengers(sim: RaceSim, v: VehicleInst): void {
  const d = v.driver >= 0 ? sim.racers[v.driver] : null;
  for (const p of [...v.passengers]) {
    const q = sim.racers[p];
    q.ride = null;
    if (d) { q.edge = d.edge; q.s = d.s; q.atNode = d.atNode; q.next = null; q.passed = [...d.passed]; q.waitSince = sim.t; }
  }
  v.passengers = [];
}
export function exitVehicle(sim: RaceSim, r: Racer): boolean {
  if (r.ride !== null) {
    const v = sim.vehicle(sim.racers[r.ride].vehicle);
    const d = sim.racers[r.ride];
    if (v) v.passengers = v.passengers.filter((p) => p !== r.id);
    r.ride = null; r.edge = d.edge; r.s = d.s; r.atNode = d.atNode; r.next = null; r.passed = [...d.passed]; r.waitSince = sim.t;
    if (d.ob) r.ob = { id: d.ob.id, fails: 0, since: sim.t };
    sim.worldRev++;
    return true;
  }
  if (r.vehicle === null || r.task || r.combat !== null) return false;
  const v = leaveVehicle(sim, r)!;
  sim.log(r, 'vehicle', `Abandoned the ${VEHICLES[v.type].name.toLowerCase()}`);
  return true;
}

export function repairOdds(sim: RaceSim, r: Racer, v: VehicleInst, helpers: Racer[] = []): { chance: number; time: number; kit: boolean } {
  const f = v.fault ? FAULTS[v.fault] : { diff: 30, time: 9 };
  const kit = r.inv.some((s) => s.item === 'repairkit');
  const c = successChance(r, 'mechanical', f.diff, sim.weather, { tag: 'tool', helpers });
  return { chance: kit ? 100 : c.chance, time: f.time * (1.4 - attrOf(r, 'mechanical') * 0.008) * (helpers.length ? 0.72 : 1), kit };
}
export function repairVehicle(sim: RaceSim, r: Racer): boolean {
  const v = sim.vehicle(r.vehicle);
  if (!v || r.task || r.combat !== null || (v.fault === null && v.dur >= v.maxDur * 0.95)) return false;
  if (v.fault === 'nofuel' || v.fault === 'nobattery') return refuelVehicle(sim, r);
  const helpers = sim.racers.filter((q) => q !== r && q.finishTime === null && (v.passengers.includes(q.id) || (q.ai && !sim.busy(q) && sim.allied(q, r) && sim.isNear(q, r, 14)))).slice(0, 3);
  const o = repairOdds(sim, r, v, helpers);
  sim.startTask(r, 'repairing', `Repairing the ${VEHICLES[v.type].name.toLowerCase()}`, o.time, { k: 'repair', veh: v.id, helpers: helpers.map((h) => h.id) });
  if (!o.kit) sideTest(sim, r, 'mechanical', 'repair');
  return true;
}
export function refuelVehicle(sim: RaceSim, r: Racer): boolean {
  const v = sim.vehicle(r.vehicle);
  if (!v || r.task || r.combat !== null) return false;
  const d = VEHICLES[v.type];
  const need = d.energy === 'fuel' ? 'fuelcan' : d.energy === 'battery' ? 'battery' : null;
  if (!need || !r.inv.some((s) => s.item === need)) return false;
  sim.startTask(r, 'repairing', d.energy === 'fuel' ? 'Refuelling' : 'Changing the battery', 4, { k: 'refuel', veh: v.id });
  return true;
}
function finishRepair(sim: RaceSim, r: Racer, vehId: number, helperIds: number[]): void {
  const v = sim.vehicle(vehId);
  if (!v || r.vehicle !== vehId) return;
  const helpers = helperIds.map((h) => sim.racers[h]);
  const o = repairOdds(sim, r, v, helpers);
  const win = sim.rng.next() * 100 < o.chance + takeKnack(r) + takeClover(r);
  if (o.kit) consumeItem(r, 'repairkit');
  const n = VEHICLES[v.type].name.toLowerCase();
  if (!win) { sim.practise(r, 'mechanical', 0.5); sim.gainXp(r, 4); sim.log(r, 'vehicle', `Could not repair the ${n}`); return; }
  v.fault = null;
  v.dur = Math.min(v.maxDur, v.dur + 28 + attrOf(r, 'mechanical') * 0.3);
  sim.worldRev++;
  r.stats.repairs++;
  sim.practise(r, 'mechanical', 1.5); sim.gainXp(r, 16);
  for (const h of helpers) { h.stats.coop++; r.stats.coop++; bond(r, h, 8); remember(sim, r, h, 'cooperated', 8); remember(sim, h, r, 'cooperated', 8); }
  sim.log(r, 'vehicle', `Repaired the ${n}`);
  sim.news('vehicle', helpers.length ? `${r.name} and ${helpers.map((h) => h.name).join(' and ')} repaired ${withA(n)} together.` : `${r.name} has repaired ${v.usedBy.length > 1 || v.usedBy.length === 0 ? `an abandoned ${n}` : withA(n)}.`, r.id);
}

export function breakVehicle(sim: RaceSim, r: Racer, v: VehicleInst, f: FaultId): void {
  if (v.fault) return;
  v.fault = f;
  sim.worldRev++;
  r.waitSince = sim.t;
  if (f !== 'flat' && f !== 'terrain') r.speed = 0;
  sim.log(r, 'vehicle', `${FAULTS[f].name} on the ${VEHICLES[v.type].name.toLowerCase()}`);
  sim.news('vehicle', `${r.name}'s ${VEHICLES[v.type].name.toLowerCase()} has broken down: ${FAULTS[f].name.toLowerCase()}.`, r.id);
}
/** Breakdown chance per 100 m for a given driver. */
export function breakdownRisk(sim: RaceSim, r: Racer, v: VehicleInst): number {
  const d = VEHICLES[v.type];
  const T = d.terrain[sim.edge(r).terrain] ?? 0.5;
  const wear = 1 + (1 - v.dur / v.maxDur) * 2.4;
  return clamp(d.breakdown * wear * (1.45 - attrOf(r, d.skill) * 0.008) * (v.tires ? 0.75 : 1) * (1 + (1 - T) * 0.9), 0, 0.5);
}
export function wearVehicle(sim: RaceSim, r: Racer, v: VehicleInst, ds: number, dt: number): void {
  const d = VEHICLES[v.type];
  const e = sim.edge(r);
  const T = d.terrain[e.terrain] ?? 0.5;
  const skill = attrOf(r, d.skill);
  if (d.fuel && !v.fault) {
    v.fuel -= (dt / d.fuel) * (0.35 + 0.65 * Math.min(1, r.speed / d.maxSpeed)) * (1.35 - skill * 0.0055);
    if (v.fuel <= 0) { v.fuel = 0; if (d.kind === 'motor') breakVehicle(sim, r, v, d.energy === 'fuel' ? 'nofuel' : 'nobattery'); }
  }
  v.dur = Math.max(0, v.dur - ds * (0.006 + (1 - T) * 0.022) * (v.tires ? 0.7 : 1));
  if (v.fault) { if (v.dur <= 0) return; return; }
  const safe = hasFlag(r, 'noAccident');
  if (v.dur <= 0) { breakVehicle(sim, r, v, 'mechanical'); return; }
  if (sim.rng.next() < (breakdownRisk(sim, r, v) * ds) / 100) {
    const f: FaultId = d.kind === 'cycle' ? sim.rng.pick(['flat', 'chain']) : d.kind === 'board' ? 'terrain'
      : sim.weather.id === 'heat' ? 'overheat' : T < 0.7 ? sim.rng.pick(['terrain', 'flat', 'mechanical']) : sim.rng.pick(['flat', 'overheat', 'mechanical']);
    breakVehicle(sim, r, v, f);
    return;
  }
  if (safe) return;
  const W = WEATHER[sim.weather.id];
  const fast = r.speed / d.maxSpeed;
  const risk = (0.0035 + Math.max(0, d.handling + 6 - skill) * 0.0007) * fast * (1 + (1 - W.drive) * 2) * (1 + darkness(sim.t) * (hasPassive(r, 'night') ? 0 : 0.6)) * gearMul(r, 'safety');
  if (sim.rng.next() < (risk * ds) / 100) {
    v.dur = Math.max(0, v.dur - sim.rng.range(12, 28));
    sim.spend(r, 7);
    r.speed = 0;
    sim.log(r, 'vehicle', `Crashed the ${d.name.toLowerCase()}`);
    sim.news('vehicle', `${r.name} lost control of ${withA(d.name.toLowerCase())}.`, r.id);
    sim.startTask(r, 'staggered', 'Recovering from a crash', sim.rng.range(4, 7.5), { k: 'stagger' });
  }
}

// =============================================================================
// Abilities
// =============================================================================
/** Attribute that matters most for what the racer is doing now. */
export function relevantAttr(sim: RaceSim, r: Racer): Attr {
  if (r.combat !== null) return 'combat';
  if (r.ob) {
    const o = sim.obstacles.find((q) => q.id === r.ob!.id);
    if (o) { const a = OBSTACLES[o.type].opts.filter((q) => q.attr).sort((x, y) => attrOf(r, y.attr!) - y.dd - (attrOf(r, x.attr!) - x.dd))[0]?.attr; if (a) return a; }
  }
  const v = sim.vehicle(r.vehicle);
  if (v) return VEHICLES[v.type].skill;
  const m = TERRAIN[sim.edge(r).terrain].mode;
  return m === 'swim' ? 'swimming' : m === 'climb' ? 'climbing' : m === 'steps' ? 'stamina' : 'speed';
}
export function useAbility(sim: RaceSim, r: Racer): boolean {
  const a = CHARACTERS[r.id].ability;
  if (sim.t < r.abilityAt || (r.abilityUses === 0 && !r.j.amp.again)) return false;
  if (r.task?.act === 'recovering') return false;
  if (a.hook === 'repair') {
    const v = sim.vehicle(r.vehicle);
    const other = v ? null : sim.vehicles.find((q) => q.fault && canTake(sim, r, q));
    const t = v ?? other;
    if (t) { t.fault = null; t.dur = t.maxDur; t.fuel = 1; sim.worldRev++; r.stats.repairs++; sim.log(r, 'vehicle', `Instantly repaired the ${VEHICLES[t.type].name.toLowerCase()}`); if (other) sim.news('vehicle', `${r.name} has repaired an abandoned ${VEHICLES[t.type].name.toLowerCase()}.`, r.id); }
  }
  if (a.hook === 'scout') revealAhead(sim, r, 3, false);
  if (a.hook === 'supplies') { giveLoot(sim, r, 0.25, 'supplies'); giveLoot(sim, r, 0.25, 'supplies'); revealAhead(sim, r, 1, true); }
  if (a.hook === 'cleanse') r.mods = r.mods.filter((m) => m.good);
  if (a.hook === 'gamble') { if (sim.rng.chance(0.6)) giveLoot(sim, r, 0.3, 'lucky find'); else { const m = sim.rng.int(10, 40); r.money += m; r.stats.moneyEarned += m; } }
  if (a.hook === 'haggle') { r.money += 20; r.stats.moneyEarned += 20; }
  const amp = ampOf(sim, r), again = r.j.amp.again;
  if (a.hook === 'adapt') { const x = relevantAttr(sim, r); sim.applyEffects(r, [{ key: `attr:${x}`, value: 18, dur: 50 }, { key: 'mul:all', value: 1.04, dur: 30 }].map((e) => amplify(e, amp)), a.name); }
  sim.applyEffects(r, a.effects?.map((e) => amplify(e, amp)), a.name);
  sim.restore(r, a.restore && Object.fromEntries(Object.entries(a.restore).map(([k, v]) => [k, v * amp.power])));
  // An evolved supply run or lucky streak simply brings more.
  if (amp.power > 1.2 && (a.hook === 'supplies' || a.hook === 'gamble')) giveLoot(sim, r, (amp.power - 1) * 0.6, a.name.toLowerCase());
  if (amp.power > 1.2 && a.hook === 'scout') revealAhead(sim, r, 5, true);
  spendAmp(sim, r, a.cooldown * amp.cooldown);
  if (r.abilityUses > 0 && !again) r.abilityUses--;
  sim.log(r, 'event', `Used ${a.name}${amp.power > 1 ? ` at ${Math.round(amp.power * 100)}% power` : ''}`);
  return true;
}
/** Names of a few racers. A dozen names in a row would be read by nobody. */
export const crowd = (list: { name: string }[]): string => (list.length > 3 ? `${list.slice(0, 2).map((q) => q.name).join(', ')} and ${list.length - 2} others` : list.map((q) => q.name).join(', ').replace(/, ([^,]*)$/, ' and $1'));
export function useCoopAbility(sim: RaceSim, r: Racer): boolean {
  const a = CHARACTERS[r.id].coop;
  if (sim.t < r.coopAt || r.task?.act === 'recovering') return false;
  const near = sim.racers.filter((q) => q !== r && q.finishTime === null && (sim.allied(q, r) || q.rel[r.id] >= 0) && sim.isNear(q, r, 35));
  if (!near.length) return false;
  for (const q of [r, ...near]) {
    sim.applyEffects(q, a.effects, a.name);
    sim.restore(q, a.restore);
    if (a.hook === 'cleanse') q.mods = q.mods.filter((m) => m.good);
    if (a.hook === 'scout') revealAhead(sim, q, 2, false);
    if (a.hook === 'repair') { const v = sim.vehicle(q.vehicle); if (v) { v.fault = null; v.dur = Math.min(v.maxDur, v.dur + 40); sim.worldRev++; } }
    if (q !== r) { bond(r, q, 8); q.rel[r.id] = Math.min(100, q.rel[r.id] + (a.hook === 'rally' ? 12 : 4)); remember(sim, q, r, 'shared', 8); sim.log(q, 'coop', `${r.name} used ${a.name} nearby`); }
  }
  r.stats.coop++;
  sim.gainXp(r, 8);
  r.coopAt = sim.t + a.cooldown * (r.j.amp.quick ? 0.8 : 1);
  sim.log(r, 'coop', `Used ${a.name} with ${crowd(near)}`);
  sim.news('coop', `${r.name} used ${a.name} to help ${crowd(near)}.`, r.id);
  return true;
}

// =============================================================================
// Task completion
// =============================================================================
export function completeTask(sim: RaceSim, r: Racer, k: Task): void {
  const d = k.data;
  switch (d.k) {
    case 'obstacle': resolveObstacle(sim, r, k as never); break;
    case 'building': finishAction(sim, r, d); break;
    case 'acquire': {
      const v = sim.vehicle(d.veh);
      if (v && v.driver < 0 && v.price === 0) board(sim, r, v, v.usedBy.length ? 'left by another racer' : 'found');
      else sim.log(r, 'vehicle', 'Somebody else got there first');
      break;
    }
    case 'repair': finishRepair(sim, r, d.veh, d.helpers); break;
    case 'refuel': {
      const v = sim.vehicle(d.veh);
      if (v && consumeItem(r, VEHICLES[v.type].energy === 'fuel' ? 'fuelcan' : 'battery')) { v.fuel = Math.min(1, v.fuel + 0.7); if (v.fault === 'nofuel' || v.fault === 'nobattery') v.fault = null; sim.worldRev++; sim.log(r, 'vehicle', 'Refuelled'); }
      break;
    }
    case 'use': if (consumeItem(r, d.item)) applyConsumable(sim, r, ITEMS[d.item]); break;
    case 'meet': finishChoice(sim, r, k as never); break;
    case 'stash': openStash(sim, r, d.id); break;
    case 'read': if (consumeItem(r, d.item)) { sim.improve(r, ITEMS[d.item].attr!, 6, ITEMS[d.item].name); sim.gainXp(r, 10); } break;
    case 'recover':
      r.energy = Math.max(r.energy, 36 + attrOf(r, 'recovery') * 0.12);
      r.fatigue = Math.min(r.fatigue, 72);
      r.morale = Math.max(15, r.morale - 4);
      sim.log(r, 'rest', 'Back on their feet');
      break;
    case 'aid': {
      const q = sim.racers[d.target];
      if (q.finishTime !== null) break;
      q.energy = Math.min(100, Math.max(q.energy, 1) + 28);
      if (q.task?.data.k === 'recover') q.task = null;
      r.stats.coop++; r.stats.rescues++; q.stats.coop++;
      esteem(r, 6);
      bond(r, q, 24); remember(sim, q, r, 'helped', 24);
      sim.gainXp(r, 22);
      sim.log(r, 'coop', `Rescued ${q.name}`); sim.log(q, 'coop', `${r.name} shared energy with you`);
      sim.news('coop', `${r.name} stopped to help ${q.name}.`, r.id);
      break;
    }
    default:
  }
}

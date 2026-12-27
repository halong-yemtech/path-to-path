import { ATTRS } from '../data/attributes';
import { BUILDINGS } from '../data/buildings';
import { ENCOUNTERS } from '../data/obstacles';
import { ITEMS, ITEM_LIST } from '../data/items';
import { TERRAIN } from '../data/terrain';
import { VEHICLES } from '../data/vehicles';
import { poseAt } from '../map/geometry';
import { canCloseRoad } from '../map/validate';
import type { MapEdge } from '../map/types';
import { board, breakVehicle, clearObstacle, damageGear, discoverTrail, giveLoot, revealAhead, takeOne } from './actions';
import { attrOf, hasTag, WEATHER } from './formulas';
import type { RaceSim } from './race';
import type { Racer, WeatherId, WorldEventId } from './types';

export const WORLD_EVENTS: { id: WorldEventId; name: string; weight: number }[] = [
  { id: 'thunderstorm', name: 'Thunderstorm', weight: 1.4 },
  { id: 'flooding', name: 'Flooding', weight: 1.2 },
  { id: 'bridgecollapse', name: 'Bridge collapse', weight: 1.2 },
  { id: 'snowstorm', name: 'Snowstorm', weight: 1 },
  { id: 'landslide', name: 'Landslide', weight: 1.4 },
  { id: 'banditattack', name: 'Bandit attack', weight: 2 },
  { id: 'supplydrop', name: 'Supply air drop', weight: 2.4 },
  { id: 'tempshortcut', name: 'Temporary shortcut', weight: 1.5 },
  { id: 'fuelshortage', name: 'Fuel shortage', weight: 0.8 },
  { id: 'merchant', name: 'Travelling merchant', weight: 1.3 },
  { id: 'treasure', name: 'Secret treasure', weight: 1.3 },
  { id: 'roadclosure', name: 'Road closure', weight: 1.4 },
  { id: 'breakdowns', name: 'Bad fuel batch', weight: 0.7 },
  { id: 'heatwave', name: 'Heatwave', weight: 0.9 },
  { id: 'fog', name: 'Sea fog', weight: 0.9 },
];

/** Events that change the island itself. */
const BIG = new Set<WorldEventId>(['thunderstorm', 'flooding', 'bridgecollapse', 'snowstorm', 'landslide', 'roadclosure', 'heatwave', 'fog']);

function setWeather(sim: RaceSim, id: WeatherId, dur: number, intensity = 1): void {
  sim.weather = { id, until: sim.t + dur, intensity };
}

export function stepWorld(sim: RaceSim, _dt: number): void {
  if (sim.t >= sim.weather.until) {
    const calm = sim.weather.id !== 'clear' && sim.weather.id !== 'cloudy';
    const next = calm ? sim.rng.pick(['clear', 'cloudy'] as WeatherId[])
      : sim.rng.weighted([['clear', 4], ['cloudy', 4], ['rain', 2.4], ['wind', 1.6], ['fog', 1.2], ['heat', 1.2]] as [WeatherId, number][], (w) => (w[0] === sim.weather.id ? 0 : w[1]))[0];
    setWeather(sim, next, sim.rng.range(70, 170), next === 'clear' || next === 'cloudy' ? 1 : sim.rng.range(0.6, 1));
    if (next !== 'clear' && next !== 'cloudy') sim.news('world', `The weather is turning: ${WEATHER[next].name.toLowerCase()}.`);
  }
  for (const [e, until] of sim.closed) if (sim.t >= until) { sim.closed.delete(e); sim.closedReason.delete(e); sim.worldRev++; sim.news('world', `${sim.map.edges[e].name} is open again.`, -1, mid(sim, sim.map.edges[e])); }
  for (const [e, until] of sim.openTrails) if (sim.t >= until) { sim.openTrails.delete(e); sim.worldRev++; }
  if (sim.obstacles.length) for (const o of sim.obstacles) if (o.dynamic && !o.cleared && sim.t >= o.until) clearObstacle(sim, o, null);
  if (sim.t >= sim.nextEvent) {
    sim.nextEvent = sim.t + sim.rng.range(42, 95);
    // Storms, floods and landslides come minutes apart. Smaller news fills the time between them.
    const calm = sim.journey.on && sim.t < sim.bigEventAt;
    for (let k = 0; k < 6; k++) {
      const id = sim.rng.weighted(WORLD_EVENTS, (e) => (calm && BIG.has(e.id) ? 0 : e.weight)).id;
      if (!forceEvent(sim, id)) continue;
      if (BIG.has(id)) sim.bigEventAt = sim.t + sim.rng.range(120, 230);
      break;
    }
  }
}

const mid = (sim: RaceSim, e: MapEdge) => { const p = poseAt(e, e.length / 2); void sim; return { x: p.x, y: p.y, big: false }; };

/** Roads a little ahead of the pack, so events matter without landing on top of anybody. */
function roadsAhead(sim: RaceSim, ok: (e: MapEdge) => boolean): MapEdge[] {
  const run = sim.racers.filter((r) => r.finishTime === null).map((r) => r.progress).sort((a, b) => a - b);
  if (!run.length) return [];
  const lo = run[Math.floor(run.length / 3)], hi = run[run.length - 1] + 0.14;
  return sim.map.edges.filter((e) => {
    const p = sim.map.nodes[e.from].progress;
    return p >= lo && p <= hi && !e.hidden && TERRAIN[e.terrain].mode === 'run' && e.from !== sim.map.start && ok(e) && !sim.racers.some((r) => r.edge === e.id && r.atNode === null);
  });
}

/** Run one world event now. Returns false when nothing suitable was found. */
export function forceEvent(sim: RaceSim, id: WorldEventId): boolean {
  const rng = sim.rng;
  const block = (type: string, diff: number, dur: number, ok: (e: MapEdge) => boolean, text: (e: MapEdge) => string): boolean => {
    const es = roadsAhead(sim, (e) => ok(e) && sim.obByEdge[e.id].filter((o) => !o.cleared).length < 2);
    if (!es.length) return false;
    const e = rng.pick(es);
    sim.addObstacle(e.id, e.length * rng.range(0.4, 0.6), type, diff, true, dur);
    sim.news('world', text(e), -1, { ...mid(sim, e), big: true });
    return true;
  };
  switch (id) {
    case 'thunderstorm': setWeather(sim, 'storm', rng.range(60, 110)); sim.news('world', 'A thunderstorm breaks over Valdoria.', -1, { big: true }); return true;
    case 'snowstorm': setWeather(sim, 'snow', rng.range(55, 100), 0.9); sim.news('world', 'Freak snowstorm: temperatures drop across the island.', -1, { big: true }); return true;
    case 'heatwave': setWeather(sim, 'heat', rng.range(70, 120)); sim.news('world', 'A heatwave rolls in. Watch your water.', -1, { big: true }); return true;
    case 'fog': setWeather(sim, 'fog', rng.range(60, 110)); sim.news('world', 'Sea fog drifts across the island.', -1, { big: true }); return true;
    case 'flooding': return block('flooded', 52, 260, (e) => ['valley', 'swamp', 'coast', 'farmland', 'plains', 'village'].includes(e.region), (e) => `Flooding has cut ${e.name}.`);
    case 'bridgecollapse': return block('brokenbridge', 57, Infinity, () => true, (e) => `A bridge has collapsed on ${e.name}.`);
    case 'landslide': return block('rockfall', 58, Infinity, (e) => ['mountain', 'canyon', 'snow', 'jungle', 'forest'].includes(e.region), (e) => `A landslide has blocked ${e.name}.`);
    case 'banditattack': return block('bandits', 54, 300, () => true, (e) => `Bandits have set up on ${e.name}.`);
    case 'roadclosure': {
      const es = roadsAhead(sim, (e) => !sim.closed.has(e.id) && canCloseRoad(sim.map, new Set(sim.closed.keys()), e.id) && !sim.racers.some((r) => r.next === e.id));
      if (!es.length) return false;
      const e = rng.pick(es);
      sim.closed.set(e.id, sim.t + rng.range(80, 150));
      sim.closedReason.set(e.id, 'Closed by officials');
      sim.worldRev++;
      sim.news('world', `${e.name} is closed for a while.`, -1, { ...mid(sim, e), big: true });
      return true;
    }
    case 'supplydrop': {
      // Drops favour the middle and the back of the field, a legitimate chance to catch up.
      const run = sim.racers.filter((r) => r.finishTime === null).sort((a, b) => a.progress - b.progress);
      if (!run.length) return false;
      const r = run[Math.floor(run.length * rng.range(0, 0.65))];
      const e = sim.edge(r);
      const target = e.length - r.s > 60 ? e : rng.pick(sim.map.nodes[e.to].out.map((q) => sim.map.edges[q]).filter((q) => !q.hidden && TERRAIN[q.terrain].mode !== 'swim'));
      if (!target) return false;
      const s = target === e ? Math.min(e.length - 6, r.s + rng.range(35, 60)) : target.length * 0.4;
      const pool = ITEM_LIST.filter((i) => i.rarity !== 'common');
      for (let k = 0; k < 4; k++) {
        const it = rng.weighted(pool, (i) => ({ common: 0, uncommon: 5, rare: 3, epic: 1.2, legendary: 0.35, mythical: 0.08 })[i.rarity]);
        sim.addPickup(target.id, Math.min(target.length - 4, s + k * 5), rng.range(-1, 1) * (target.half - 1.2), it.id, true);
      }
      const p = poseAt(target, s);
      sim.news('world', `Supply drop on ${target.name}.`, -1, { x: p.x, y: p.y, big: true });
      return true;
    }
    case 'tempshortcut': {
      const lead = Math.max(...sim.racers.filter((r) => r.finishTime === null).map((r) => r.progress));
      const last = Math.min(...sim.racers.filter((r) => r.finishTime === null).map((r) => r.progress));
      const es = sim.map.edges.filter((e) => e.hidden && !sim.openTrails.has(e.id) && sim.map.nodes[e.from].progress > last && sim.map.nodes[e.from].progress < lead + 0.08);
      if (!es.length) return false;
      const e = rng.pick(es);
      sim.openTrails.set(e.id, sim.t + rng.range(150, 240));
      sim.worldRev++;
      sim.news('world', `A temporary shortcut has opened at ${sim.map.nodes[e.from].name}.`, -1, { ...mid(sim, e), big: true });
      return true;
    }
    case 'fuelshortage': sim.fuelShortageUntil = sim.t + 200; sim.worldRev++; sim.news('world', 'Fuel shortage: pump prices have more than doubled.', -1, { big: true }); return true;
    case 'merchant': {
      const es = roadsAhead(sim, () => true);
      if (!es.length) return false;
      const e = rng.pick(es);
      const n = sim.map.nodes[e.to];
      if (n.buildings.length >= 3 || n.kind === 'finish') return false;
      const b = n.buildings.find((q) => BUILDINGS[q.type].stock);
      if (!b) return false;
      const pool = ITEM_LIST.filter((i) => ['rare', 'epic'].includes(i.rarity));
      const line = sim.shops.get(b.id)!;
      for (let k = 0; k < 3; k++) { const it = rng.pick(pool); if (!line.some((l) => l.item === it.id)) line.unshift({ item: it.id, price: Math.round(it.price * 0.7), qty: 1 }); }
      sim.worldRev++;
      sim.news('world', `A travelling merchant is selling rare goods in ${n.name}.`, -1, { x: n.x, y: n.y, big: true });
      return true;
    }
    case 'treasure': {
      const es = roadsAhead(sim, () => true);
      if (!es.length) return false;
      const e = rng.pick(es);
      const s = e.length * rng.range(0.3, 0.7);
      for (const [k, it] of [['gem', -2], ['goldcoin', 0], ['goldcoin', 2]] as [string, number][]) sim.addPickup(e.id, s + Math.abs(it), it, k, true);
      const p = poseAt(e, s);
      sim.news('discovery', `Rumours of buried treasure on ${e.name}.`, -1, { x: p.x, y: p.y, big: true });
      return true;
    }
    case 'breakdowns': {
      const d = sim.racers.filter((r) => { const v = sim.vehicle(r.vehicle); return v && !v.fault && VEHICLES[v.type].kind === 'motor'; });
      if (!d.length) return false;
      sim.news('world', 'A bad batch of fuel is choking engines across the island.', -1, { big: true });
      for (const r of d) if (rng.chance(0.55)) breakVehicle(sim, r, sim.vehicle(r.vehicle)!, 'mechanical');
      return true;
    }
  }
}

// --- Personal random encounters ---------------------------------------------------
export function stepEncounters(sim: RaceSim, r: Racer): void {
  if (sim.t < r.encounterAt || r.task || r.combat !== null || r.ob || r.visiting || r.ride !== null || r.atNode !== null) return;
  if (TERRAIN[sim.edge(r).terrain].mode !== 'run') return;
  r.encounterAt = sim.t + sim.rng.range(75, 155);
  const luck = sim.luck(r) / 100;
  // Racers near the back find a little more kindness on the road.
  const back = 1 + (r.rank - 8) / 22;
  const v = sim.vehicle(r.vehicle);
  const motor = v !== null && VEHICLES[v.type].kind === 'motor';
  const pool = ENCOUNTERS.filter((e) => {
    if (e.id === 'flattire') return v !== null && !v.fault;
    if (e.id === 'overheat') return motor && !v!.fault;
    if (e.id === 'lostpack' || e.id === 'theft') return r.inv.length > 0;
    if (e.id === 'geardamage') return Object.values(r.equip).some(Boolean);
    if (e.id === 'freeride') return v === null && TERRAIN[sim.edge(r).terrain].vehicles;
    if (e.id === 'cramp') return v === null;
    return true;
  });
  const e = sim.rng.weighted(pool, (q) => q.weight * (q.good ? (0.35 + luck * 1.4) * back : 1.6 - luck * 1.25));
  runEncounter(sim, r, e.id);
}

export function runEncounter(sim: RaceSim, r: Racer, id: string): void {
  const rng = sim.rng;
  const say = (t: string) => sim.log(r, 'event', t);
  const v = sim.vehicle(r.vehicle);
  switch (id) {
    case 'lostpack': { const i = rng.int(0, r.inv.length - 1); if (!r.inv[i]) return; const s = r.inv[i]; r.inv.splice(i, 1); say(`A strap snapped and ${ITEMS[s.item].name} is gone`); break; }
    case 'theft': {
      const i = rng.int(0, r.inv.length - 1);
      if (attrOf(r, 'survival') + rng.range(0, 60) > 95 || !r.inv[i]) { say('Caught a thief reaching for the pack'); break; }
      say(`A thief took ${ITEMS[r.inv[i].item].name}`); takeOne(r, i); break;
    }
    case 'foodpoison':
      if (hasTag(r, 'medical')) { say('Felt ill, but the first-aid kit had the answer'); break; }
      sim.addMod(r, 'mul:all', 0.86, 55, 'Food poisoning', false); say('Food poisoning. Those berries were a mistake'); break;
    case 'cramp': sim.addMod(r, 'mul:run', 0.82, 40 - attrOf(r, 'recovery') * 0.2, 'Muscle cramps', false); say('Muscle cramps'); break;
    case 'flattire': if (v) breakVehicle(sim, r, v, 'flat'); break;
    case 'overheat': if (v) breakVehicle(sim, r, v, 'overheat'); break;
    case 'stranger':
      if (rng.chance(0.5)) { sim.restore(r, { energy: 16, hydration: 30, hunger: 15 }); say('A helpful stranger shared water and bread'); }
      else { revealAhead(sim, r, 2, rng.chance(0.5)); say('A helpful stranger described the road ahead'); }
      break;
    case 'treasure': { const m = rng.int(45, 120); r.money += m; r.stats.moneyEarned += m; say(`Found a hidden stash of ${m} coins`); sim.news('discovery', `${r.name} has found a hidden treasure worth ${m} coins.`, r.id); break; }
    case 'shortcut': {
      // Look one junction further when the next one has no hidden trail.
      const next = sim.edge(r).to;
      const opts = [next, ...sim.map.nodes[next].out.map((q) => sim.map.edges[q].to)].flatMap((n) => sim.map.nodes[n].out).filter((q) => sim.map.edges[q].hidden && !r.known.has(q));
      if (opts.length) discoverTrail(sim, r, opts[0], 'followed fresh tracks');
      else { r.s = Math.min(sim.edge(r).length - 1, nextStop(sim, r, 26)); say('Cut a corner through an old farm track'); }
      break;
    }
    case 'rareitem': giveLoot(sim, r, 0.9, 'roadside find'); break;
    case 'freeride': {
      const t = rng.pick(['bicycle', 'mountainbike', 'scooter', 'skateboard'] as const);
      if (!VEHICLES[t].terrain[sim.edge(r).terrain]) { sim.addMod(r, 'mul:run', 1.12, 25, 'Tailwind', true); break; }
      const nv = sim.addVehicle(t, -1, r.edge, r.s);
      nv.dur = nv.maxDur * 0.6;
      board(sim, r, nv, 'gift from a local');
      break;
    }
    case 'lost': {
      const save = attrOf(r, 'intelligence') * 0.5 + (hasTag(r, 'compass') || hasTag(r, 'map') ? 40 : 0);
      if (rng.next() * 100 < save) { say('Noticed a wrong turn just in time'); break; }
      sim.startTask(r, 'exploring', 'Finding the way back', rng.range(6, 12), { k: 'delay' }); say('Took a wrong turn'); break;
    }
    case 'geardamage': {
      const what = damageGear(sim, r);
      say(`Rough going: ${what}`);
      break;
    }
    case 'exhaustion': sim.spend(r, 14); r.wind = 0; say('A sudden wave of exhaustion'); break;
    case 'enhance': { const a = rng.pick(ATTRS); sim.improve(r, a, 5, 'a moment of clarity'); break; }
    default:
  }
}
/** Never skip past an obstacle that still has to be faced. */
function nextStop(sim: RaceSim, r: Racer, d: number): number {
  const o = sim.obByEdge[r.edge].find((q) => !q.cleared && q.s > r.s && !r.passed.includes(q.id));
  return Math.min(r.s + d, o ? o.s - 1 : Infinity);
}

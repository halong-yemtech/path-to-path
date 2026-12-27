import { BURSTS } from '../src/client/audio/finale';
import { describe, expect, it } from 'vitest';
import { RaceSound } from '../src/client/audio/race';
import { VEHICLES, type FaultId, type VehicleId } from '../src/shared/data/vehicles';
import { TERRAIN, type TerrainId } from '../src/shared/data/terrain';
import { breakVehicle } from '../src/shared/sim/actions';
import type { RaceSim } from '../src/shared/sim/race';
import type { Racer } from '../src/shared/sim/types';
import { Listening, manifest as M } from './audio.helpers';
import { clean, findEdge, place, quietRace } from './helpers';

/** A race where only racer 0 does something, and somebody listens to them. */
function quiet(seed = 11): Listening { const sim = quietRace(seed); for (const e of sim.map.edges) clean(sim, e.id); sim.racers.forEach((r) => { r.autoMove = false; }); const L = new Listening({ seed, racer: 0, sim }); L.run(0.5); return L; }
const go = (L: Listening, on = true) => { L.sim.command(0, { t: 'automove', on }); };
const drive = (sim: RaceSim, r: Racer, type: VehicleId) => { const v = sim.addVehicle(type, -1, r.edge, r.s); v.driver = r.id; r.vehicle = v.id; v.cargo = []; return v; };
const since = (L: Listening, n: number) => L.notes.heard.slice(n), ids = (L: Listening, n = 0) => since(L, n).map((h) => h.id), count = (l: string[], id: string) => l.filter((q) => q === id).length;

describe('the start', () => {
  it('counts down 3, 2, 1, go, with a crowd that stays behind', () => {
    const L = new Listening({ seed: 11, racer: 0 }), at = new Map<string, number>();
    L.run(5, () => { for (const h of L.notes.heard) if (h.id.startsWith('events/') && !at.has(h.id)) at.set(h.id, L.sim.t); });
    expect([...at.keys()].filter((k) => /count|go/.test(k))).toEqual(['events/count-3', 'events/count-2', 'events/count-1', 'events/go']);
    for (const [k, t] of [['events/count-3', -3], ['events/count-2', -2], ['events/count-1', -1], ['events/go', 0]] as const) expect(Math.abs(at.get(k)! - t), k).toBeLessThan(0.16);
    const l = ids(L); for (const id of ['events/count-3', 'events/count-2', 'events/count-1', 'events/go']) expect(count(l, id), id).toBe(1);
    expect(l).toContain('events/crowd-wait'); expect(l).toContain('environment/flags'); expect(l).toContain('events/camera'); expect(count(l, 'footsteps/push-off')).toBeGreaterThan(3);
    const crowd = () => L.notes.live.filter((h) => /crowd-(wait|roar)/.test(h.id)).reduce((s, h) => s + h.gain, 0), loud = crowd(); expect(loud).toBeGreaterThan(0.3); L.run(38); expect(crowd()).toBeLessThan(loud * 0.05);
  }, 60000);
});

describe('one racer', () => {
  it('leaves the steps of the ground on every kind of road, in the rhythm of the feet', () => {
    const L = quiet(), G = M.triggers.ground;
    for (const t of Object.keys(TERRAIN) as TerrainId[]) {
      const e = L.sim.map.edges.find((q) => q.terrain === t && q.length > 90); if (!e) continue;
      go(L); place(L.sim.racers[0], e.id, 30); L.sim.racers[0].energy = 100; L.run(1.5); const n = L.notes.heard.length; L.run(4);
      const l = ids(L, n), g = G[t], want = t === 'climb' ? ['interactions/climb-grip', 'interactions/climb-scrape'] : t === 'river' ? ['interactions/swim-stroke', 'interactions/swim-kick'] : [g.in?.[e.region] ?? g.run, g.walk, 'footsteps/wood'];
      const steps = l.filter((id) => want.includes(id)).length, foreign = l.filter((id) => /^footsteps\/(?!cloth|backpack|rattle|push|stop|get|land|jump)/.test(id) && !want.includes(id));
      expect(steps, `${t} ${l.join()}`).toBeGreaterThan(4); expect(steps, t).toBeLessThan(40); expect(foreign, t).toEqual([]);
    }
  }, 60000);
  it('is silent on foot while standing still', () => { const L = quiet(); go(L, false); L.run(2); const n = L.notes.heard.length; L.run(4); expect(ids(L, n).filter((id) => id.startsWith('footsteps/'))).toEqual([]); });
  it('breathes harder with less energy, and has a heartbeat only when exhausted', () => {
    const L = quiet(), e = findEdge(L.sim, (q) => q.terrain === 'grass' || q.terrain === 'dirt'), at = (energy: number) => { place(L.sim.racers[0], e.id, 20); go(L); L.run(1); const n = L.notes.heard.length; L.run(6, () => { L.sim.racers[0].energy = energy; if (L.sim.racers[0].s > e.length - 25) place(L.sim.racers[0], e.id, 20); }); return ids(L, n).filter((id) => /breath|heart|effort/.test(id)).map((id) => id.replace(/-[ab]$/, '')); };
    const fresh = at(95), half = at(60), low = at(35), empty = at(18), nothing = at(6);
    expect(new Set(fresh)).toEqual(new Set(['characters/breath-easy'])); expect(half).toContain('characters/breath-moderate'); expect(half).not.toContain('characters/heartbeat'); expect(low).toContain('characters/breath-heavy');
    expect(empty).toContain('characters/breath-exhausted'); expect(empty).toContain('characters/heartbeat'); expect(nothing).toContain('characters/heartbeat-strong'); expect(count(nothing, 'characters/heartbeat-strong')).toBeGreaterThan(count(fresh, 'characters/breath-easy'));
  }, 60000);
  it('drives every vehicle with an engine that follows the speed, and hears trouble before it stops', () => {
    for (const type of Object.keys(VEHICLES) as VehicleId[]) {
      const L = quiet(), r = L.sim.racers[0], D = M.triggers.vehicles[type], e = findEdge(L.sim, (q) => q.terrain === 'asphalt' && q.length > 150); place(r, e.id, 10); L.run(1); let n = L.notes.heard.length;
      const v = drive(L.sim, r, type); go(L); L.run(6, () => { if (r.s > e.length - 40) r.s = 20; }); let l = ids(L, n);
      expect(l, type).toContain(D.start); expect(count(l, D.start), type).toBe(1); expect(l, type).toContain(D.run); expect(l.filter((q) => /^footsteps\/(asphalt|concrete)/.test(q)).length, type).toBeLessThan(4);
      const run = L.notes.live.find((h) => h.id === D.run); expect(run?.rate, type).toBeGreaterThan(D.rate[0] * 0.8); expect(run!.rate, type).toBeLessThan(D.rate[1] * 1.3);
      const fault: FaultId = VEHICLES[type].kind === 'cycle' ? 'chain' : VEHICLES[type].energy === 'fuel' ? 'overheat' : 'mechanical'; if (VEHICLES[type].energy === 'fuel') { n = L.notes.heard.length; v.dur = v.maxDur * 0.1; L.run(14, () => { v.dur = v.maxDur * 0.1; if (r.s > e.length - 40) r.s = 20; if (v.fault) v.fault = null; }); expect(ids(L, n), type).toContain('vehicles/sputter'); expect(ids(L, n), type).toContain('vehicles/rattle'); }
      n = L.notes.heard.length; breakVehicle(L.sim, r, v, fault); L.run(2); l = ids(L, n); expect(count(l, M.triggers.faults[fault].hit), `${type} ${fault}`).toBe(1); expect(L.notes.live.some((h) => h.id === D.run), type).toBe(false);
    }
  }, 90000);
});

describe('the listener', () => {
  it('hears nothing twice and nothing of the past when somebody joins or a frame arrives again', () => {
    const L = new Listening({ seed: 23 }); L.store.follow = 2; for (let i = 0; i < 1600; i++) L.step(false); L.run(2); const n = L.notes.heard.length;
    for (let i = 0; i < 10; i++) { L.publish(true); L.listen(0.001); } const l = ids(L, n).filter((id) => /^(events|items|abilities|combat|victory)\//.test(id)); expect(l).toEqual([]);
    const late = new RaceSound(L.store, L.audio, () => null, () => 0.5), m = L.notes.heard.length; late.update(0.05); expect(ids(L, m).filter((id) => /^(events|items|abilities|combat|victory|ui)\//.test(id))).toEqual([]); late.dispose();
  }, 60000);
  it('goes with the camera: the old place fades within a second, the new one is heard, and old news stays old', () => {
    const L = new Listening({ seed: 23 }); L.store.follow = 2; for (let i = 0; i < 3000; i++) L.step(false); L.run(4);
    const far = L.store.rows.map((r, i) => [i, Math.hypot(r.x - L.store.rows[2].x, r.y - L.store.rows[2].y)]).sort((a, b) => b[1] - a[1])[0][0], n = L.notes.heard.length, old = L.notes.live.filter((h) => h.loop);
    L.store.followRacer(far); L.run(0.1); expect(count(ids(L, n), 'ui/camera')).toBe(1); expect(ids(L, n).filter((id) => /overtake|find|level-up|experience/.test(id))).toEqual([]); L.run(1);
    expect(old.length).toBeGreaterThan(0); expect(old.every((h) => h.end <= L.notes.t)).toBe(true); expect(L.notes.live.some((h) => h.loop)).toBe(true); expect(Math.hypot(L.audio.ear.x - L.store.rows[far].x, L.audio.ear.y - L.store.rows[far].y)).toBeLessThan(5);
  }, 60000);
  it('steps back from the scene while the whole map is open', () => { const L = quiet(); go(L); L.run(2); const near = L.notes.levels.get('movement')!, news = L.notes.levels.get('notifications')!; L.store.ui({ fullMap: true }); L.run(2); expect(L.notes.levels.get('movement')!).toBeLessThan(near * 0.45); expect(L.notes.levels.get('notifications')).toBeCloseTo(news, 2); expect(ids(L)).toContain('ui/map-open'); L.store.ui({ fullMap: false }); L.run(2); expect(L.notes.levels.get('movement')!).toBeGreaterThan(near * 0.9); });
  it('leaves nothing behind when the race is closed', () => { const L = quiet(); go(L); L.run(3); expect(L.notes.live.some((h) => h.loop)).toBe(true); L.race.dispose(); L.notes.t += 1; expect(L.notes.live).toEqual([]); expect(L.audio.count).toBe(0); });
  it('answers panels, maps and racers that are picked', () => { const L = quiet(), n = L.notes.heard.length; L.store.ui({ panel: 'inventory' }); L.run(0.2); L.store.ui({ panel: null }); L.run(0.2); L.store.select(4); L.run(0.2); L.store.ui({ panel: null }); L.run(0.2); const l = ids(L, n); for (const id of ['items/inventory-open', 'items/inventory-close', 'ui/panel-open', 'ui/racer-select', 'ui/panel-close']) expect(count(l, id), id).toBe(1); });
});

describe('the lighthouse', () => {
  it('gives the winner one scene with rope, bell, crowd and fireworks, and nothing that covers it', () => {
    const L = quiet(), r = L.sim.racers[0], e = findEdge(L.sim, (q) => q.terrain === 'steps'), bursts: number[] = []; L.race.onFirework = (x) => bursts.push(x);
    place(r, e.id, e.length * 0.86); r.energy = 90; go(L); L.run(2); expect(ids(L)).toContain('victory/crowd-roar'); expect(L.notes.live.some((h) => h.id === 'environment/summit-wind')).toBe(true);
    const n = L.notes.heard.length; for (let i = 0; i < 1400 && L.store.detail[0].finish === null; i++) L.step(); expect(L.store.detail[0].finish).not.toBeNull(); expect(ids(L, n)).toContain('footsteps/stairs'); expect(ids(L, n).some((id) => id.startsWith('characters/heartbeat'))).toBe(true);
    const m = L.notes.heard.length, roar = () => L.notes.live.filter((h) => h.id === 'victory/crowd-roar').reduce((q, h) => q + h.gain, 0), before = roar(); L.run(3); expect(count(ids(L, n), 'victory/triumph')).toBe(1); expect(before).toBeGreaterThan(0.1); expect(roar()).toBeLessThan(before * 0.1);
    // The scene is complete in itself: no second bell, no second crowd, no fanfare, and a picture for each of its fireworks.
    L.run(13); expect(ids(L, m).filter((id) => /^(victory|events|abilities)\//.test(id) && !/triumph|crowd-roar/.test(id))).toEqual([]); expect(bursts.length).toBe(BURSTS.length); expect(roar()).toBeGreaterThan(0.02);
    // Nothing else is as loud as the bell.
    const loudest = Object.entries(M.sounds).sort((a, b) => b[1].volume - a[1].volume).slice(0, 2).map((q) => q[0]); expect(loudest).toEqual(['victory/triumph', 'victory/golden-bell']);
  }, 60000);
  it('rings the bell for everybody after the winner, with a celebration that fits the place', () => {
    const L = quiet(), steps = findEdge(L.sim, (q) => q.terrain === 'steps'), first = L.sim.racers[1]; place(first, steps.id, steps.length - 1); L.sim.command(1, { t: 'automove', on: true }); L.run(6); expect(L.store.detail[1].finish).not.toBeNull(); L.run(20);
    const r = L.sim.racers[0], n = L.notes.heard.length; place(r, steps.id, steps.length - 3); go(L); L.run(12); expect(L.store.detail[0].finish).not.toBeNull();
    const l = ids(L, n); for (const id of ['victory/final-step', 'victory/bell-rope', 'victory/golden-bell', 'victory/finish-second']) expect(count(l, id), id).toBe(1);
    expect(l).toContain('victory/confetti'); expect(l).toContain('victory/crowd-cheer'); expect(count(l, 'victory/firework')).toBeGreaterThan(2); expect(l).not.toContain('victory/triumph');
  }, 60000);
  it('lets the bell be heard softly by everybody who is still far away', () => { const L = quiet(), e = findEdge(L.sim, (q) => q.terrain === 'steps'), q = L.sim.racers[1], n = L.notes.heard.length; place(q, e.id, e.length - 1.5); L.sim.command(1, { t: 'automove', on: true }); L.run(6); expect(ids(L, n)).toContain('victory/bell-far'); expect(ids(L, n)).not.toContain('victory/golden-bell'); expect(ids(L, n)).not.toContain('victory/triumph'); });
});

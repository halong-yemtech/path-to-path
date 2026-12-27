import { CHARACTERS } from '../data/characters';
import { RaceSim, RACERS } from './race';

export interface RaceSummary {
  seed: number;
  finished: number;
  order: number[];
  times: number[];
  stats: { obstacles: number; failures: number; vehicles: number; fights: number; coop: number; rest: number; recoveries: number; buildings: number; shortcuts: number; breakdowns: number };
  leadChanges: number;
}

/** Run one AI-only race to the end. Used by the balance script, the browser worker and the tests. */
export function runRace(seed: number, raceSeed = seed, dt = 0.25, limit = 7200): RaceSummary {
  const sim = new RaceSim({ seed, raceSeed });
  let leadChanges = 0, lead = -1, breakdowns = 0, lastId = 0;
  while (sim.phase !== 'finished' && sim.t < limit) {
    sim.step(dt);
    if (sim.leader !== lead) { lead = sim.leader; leadChanges++; }
    for (const f of sim.feed) if (f.id > lastId) { lastId = f.id; if (f.text.includes('broken down')) breakdowns++; }
  }
  const sum = (k: keyof (typeof sim.racers)[0]['stats']) => sim.racers.reduce((s, r) => s + r.stats[k], 0) / RACERS;
  return {
    seed, finished: sim.racers.filter((r) => r.finishTime !== null).length, order: [...sim.ranking], times: sim.racers.map((r) => r.finishTime ?? NaN),
    stats: { obstacles: sum('obstacles'), failures: sum('failures'), vehicles: sum('vehicles'), fights: sum('combatWins') + sum('combatLosses'), coop: sum('coop'), rest: sum('restTime'), recoveries: sum('recoveries'), buildings: sum('buildings'), shortcuts: sum('shortcuts'), breakdowns },
    leadChanges,
  };
}

export interface CharacterLine { id: number; name: string; wins: number; podiums: number; avgPlace: number; avgTime: number }
export interface BatchReport {
  races: number; allFinished: boolean; characters: CharacterLine[];
  winTime: { min: number; avg: number; max: number }; lastTime: { min: number; avg: number; max: number };
  averages: RaceSummary['stats']; leadChanges: number;
}
export function report(list: RaceSummary[]): BatchReport {
  const n = list.length;
  const span = (v: number[]) => ({ min: Math.min(...v), avg: v.reduce((a, b) => a + b, 0) / n, max: Math.max(...v) });
  const characters = CHARACTERS.map((c) => {
    const places = list.map((r) => r.order.indexOf(c.id) + 1);
    return { id: c.id, name: c.name, wins: places.filter((p) => p === 1).length, podiums: places.filter((p) => p <= 3).length, avgPlace: places.reduce((a, b) => a + b, 0) / n, avgTime: list.reduce((s, r) => s + r.times[c.id], 0) / n };
  }).sort((a, b) => a.avgPlace - b.avgPlace);
  const averages = {} as RaceSummary['stats'];
  for (const k of Object.keys(list[0].stats) as (keyof RaceSummary['stats'])[]) averages[k] = list.reduce((s, r) => s + r.stats[k], 0) / n;
  return {
    races: n, allFinished: list.every((r) => r.finished === RACERS), characters,
    winTime: span(list.map((r) => Math.min(...r.times))), lastTime: span(list.map((r) => Math.max(...r.times))), averages,
    leadChanges: list.reduce((s, r) => s + r.leadChanges, 0) / n,
  };
}

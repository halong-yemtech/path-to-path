/** Simulate many AI-only races in parallel: `npm run balance -- 200` */
import { availableParallelism } from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { report, runRace, type RaceSummary } from '../src/shared/sim/batch';

const self = fileURLToPath(import.meta.url);
if (process.env.GWR_SEEDS) {
  const [from, count] = process.env.GWR_SEEDS.split(',').map(Number);
  const send = process.send?.bind(process);
  for (let i = 0; i < count; i++) send?.(runRace(from + i));
  process.disconnect?.();
} else {
  const races = Number(process.argv[2] ?? 100);
  const first = Number(process.argv[3] ?? 1000);
  // Leave a couple of cores free so the machine stays responsive.
  const workers = Math.max(1, Math.min(races, availableParallelism() - 2));
  const all: RaceSummary[] = [];
  const t0 = performance.now();
  let at = first;
  await Promise.all(Array.from({ length: workers }, (_, w) => {
    const count = Math.floor(races / workers) + (w < races % workers ? 1 : 0);
    const from = at; at += count;
    return new Promise<void>((done, fail) => {
      const p = fork(self, { env: { ...process.env, GWR_SEEDS: `${from},${count}` }, execArgv: process.execArgv });
      p.on('message', (m) => all.push(m as RaceSummary));
      p.on('exit', (c) => (c ? fail(new Error(`worker exited with ${c}`)) : done()));
    });
  }));
  const r = report(all);
  const m = (s: number) => (s / 60).toFixed(1);
  console.log(`${r.races} races in ${((performance.now() - t0) / 1000).toFixed(1)} s on ${workers} workers. All 15 finished in every race: ${r.allFinished}`);
  const stuck = all.filter((q) => q.finished < 15).map((q) => q.seed);
  if (stuck.length) console.log(`Unfinished race seeds: ${stuck.join(', ')}. Reproduce with new RaceSim({ seed, raceSeed: seed }).`);
  console.log(`Winner ${m(r.winTime.min)} / ${m(r.winTime.avg)} / ${m(r.winTime.max)} min   Last ${m(r.lastTime.min)} / ${m(r.lastTime.avg)} / ${m(r.lastTime.max)} min   Lead changes ${r.leadChanges.toFixed(1)}`);
  console.log('Per racer:', Object.entries(r.averages).filter(([k]) => k !== 'breakdowns').map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  '));
  console.log(`Per race: vehicle breakdowns ${r.averages.breakdowns.toFixed(1)}`);
  for (const c of r.characters) console.log(`${c.name.padEnd(9)} wins ${String(c.wins).padStart(3)} (${((c.wins / r.races) * 100).toFixed(1).padStart(4)}%)  podium ${((c.podiums / r.races) * 100).toFixed(0).padStart(3)}%  avg place ${c.avgPlace.toFixed(1).padStart(4)}  avg ${m(c.avgTime)} min`);
}

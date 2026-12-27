import { RaceSim } from '../../shared/sim/race';
import { combatViews, detailOf, fastRows, ownView, selfView, talesOf, worldView } from '../../shared/sim/view';
import type { WorldEventId } from '../../shared/sim/types';
import { forceEvent } from '../../shared/sim/world';
import { GameStore, type DevTools, type Mode, type Session } from './store';

export interface LocalOptions { mode: Mode; seed: number; raceSeed?: number; racer?: number; name?: string; countdown?: number; /** Seconds of racing to skip before the first frame. */ warmup?: number; /** Keep the countdown waiting until the start screen lets it go. */ hold?: boolean }

/** Runs the shared simulation in the browser for single player and offline observing. */
export function startLocal(o: LocalOptions): GameStore {
  const human = o.racer !== undefined;
  const sim = new RaceSim({ seed: o.seed, raceSeed: o.raceSeed ?? Math.floor(Math.random() * 2 ** 31), countdown: o.countdown ?? 4, humans: human ? [{ racer: o.racer!, name: o.name || undefined! }] : [] });
  for (let t = 0; t < (o.warmup ?? 0); t += 0.25) sim.step(0.25);
  const store = new GameStore(o.mode, o.seed, human ? o.racer! : null, 0.07, sim.map);
  let steps = 0, acc = 0, last = performance.now(), worldRev = -1, feedId = 0, stopped = false;

  const publish = (full: boolean, self: boolean) => {
    const news = sim.feed.filter((q) => q.id > feedId);
    if (news.length) feedId = news[news.length - 1].id;
    const world = sim.worldRev !== worldRev && full;
    if (world) worldRev = sim.worldRev;
    store.apply({
      t: sim.t, phase: sim.phase, fast: fastRows(sim), combats: combatViews(sim), feed: news,
      ...(full ? { detail: sim.racers.map((r) => detailOf(sim, r, true)), weather: sim.weather, tales: talesOf(sim) } : {}),
      ...(world ? { world: worldView(sim) } : {}),
      ...(human ? { own: ownView(sim, o.racer!) } : {}),
      ...(self && human ? { self: selfView(sim, o.racer!) } : {}),
    });
  };
  const dev: DevTools = {
    speed: 1, paused: false, held: !!o.hold, sim,
    setSpeed(v) { dev.speed = v; store.bump('ui'); },
    setPaused(v) { dev.paused = v; store.bump('ui'); },
    setHeld(v) { dev.held = v; store.bump('ui'); },
    step() { for (let i = 0; i < 20; i++) sim.step(0.05); publish(true, true); },
    skip(seconds) { const end = sim.t + seconds; while (sim.t < end && sim.phase !== 'finished') sim.step(0.25); publish(true, true); },
    force(id: WorldEventId) { const ok = forceEvent(sim, id); publish(true, true); return ok; },
  };
  const loop = () => {
    if (stopped) return;
    const now = performance.now();
    const real = Math.min(0.5, (now - last) / 1000);
    last = now;
    if (!dev.paused && !(dev.held && sim.phase === 'countdown') && sim.phase !== 'finished') {
      // Fast-forward uses longer steps so the browser keeps up.
      const dt = dev.speed > 8 ? 0.2 : dev.speed > 2 ? 0.1 : 0.05;
      acc += real * dev.speed;
      const limit = performance.now() + 30;
      let ran = 0;
      while (acc >= dt) {
        acc -= dt; sim.step(dt); steps++; ran++;
        if (performance.now() > limit) { acc = 0; break; }
      }
      if (ran) publish(steps % 8 < ran, steps % 3 < ran);
      if ((sim.phase as string) === 'finished') publish(true, true);
    }
  };
  const timer = setInterval(loop, 25);
  const session: Session = {
    command(c) { if (human) { sim.command(o.racer!, c); if (c.t !== 'move' && c.t !== 'sprint' && c.t !== 'brake') publish(true, true); else publish(false, false); } },
    dispose() { stopped = true; clearInterval(timer); },
    dev,
  };
  store.session = session;
  publish(true, true);
  store.advance(0);
  return store;
}

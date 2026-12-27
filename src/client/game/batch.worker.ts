import { report, runRace, type RaceSummary } from '../../shared/sim/batch';

/** Runs AI-only races off the main thread for the balance tool. */
self.onmessage = (e: MessageEvent<{ from: number; count: number }>) => {
  const list: RaceSummary[] = [];
  for (let i = 0; i < e.data.count; i++) { list.push(runRace(e.data.from + i)); self.postMessage({ done: i + 1, summary: list[i] }); }
};
export type { RaceSummary };
export { report };

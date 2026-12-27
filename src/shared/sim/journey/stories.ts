import { STORIES, type StoryId } from '../../data/stories';
import type { RaceSim } from '../race';
import type { Racer } from '../types';

/** The stories a racer has become part of. Each keeps one line about where things stand. */
export function noteStory(sim: RaceSim, r: Racer, id: StoryId, note: string, state: 'open' | 'done' | 'failed' = 'open'): void {
  const q = r.j.quests.find((x) => x.id === id);
  // A finished story is over. Nobody collects the same reward twice.
  if (q && q.state !== 'open') return;
  if (q) { q.note = note; q.state = state; q.t = sim.t; } else r.j.quests.push({ id, note, state, t: sim.t });
  if (state === 'done') { sim.gainXp(r, 15); sim.log(r, 'event', `Story finished: ${STORIES[id].name}`); }
}
/** Whether something from the past can still catch up with this racer in a story. */
export const storyOpen = (r: Racer, id: StoryId): boolean => r.j.quests.some((q) => q.id === id && q.state === 'open');

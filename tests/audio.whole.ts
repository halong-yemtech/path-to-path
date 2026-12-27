import { expect, it } from 'vitest';
import { listen, manifest as M } from './audio.helpers';

/** The whole race beside one racer, or with a camera that jumps to somebody else every `every` seconds. Two files, so that they run side by side. */
export const wholeRace = (seed: number, follow: number, every: number): void => { it(`is heard from start to finish without getting crowded (island ${seed})`, () => {
    const { L, most, loops, loud, minute, ends, mean, by } = listen(seed, follow, every), V = M.mix.voices;
    expect(L.store.phase).toBe('finished'); expect(most).toBeLessThanOrEqual(V.total + 1); expect(loops).toBeLessThanOrEqual(M.mix.loops); expect(mean).toBeGreaterThan(1.5); expect(mean).toBeLessThan(16); expect(loud).toBeLessThan(9);
    // Never silent, never a hailstorm: sounds that start in each full minute. At the start fifteen racers run side by side.
    for (const [i, n] of minute.slice(0, -1).entries()) { expect(n, `minute ${i}`).toBeGreaterThan(20); expect(n, `minute ${i}`).toBeLessThan(i ? 1200 : 2400); }
    // The surroundings are never started twice over one another.
    expect(ends).toEqual([]);
    // Messages stay rare enough to mean something.
    const mins = L.notes.t / 60; for (const [id, n] of by) if (/^(events|abilities|items)\//.test(id) && !/camera/.test(id)) expect(n / mins, id).toBeLessThan(4.5);
    expect((by.get('events/overtake') ?? 0) + (by.get('events/overtaken') ?? 0)).toBeGreaterThan(5);
    const has = (re: RegExp) => [...by.keys()].filter((id) => re.test(id)).length;
    expect(has(/^footsteps\//)).toBeGreaterThan(14); expect(has(/^environment\//)).toBeGreaterThan(20); expect(has(/^interactions\//)).toBeGreaterThan(18); expect(has(/^characters\//)).toBeGreaterThan(10); expect(has(/^weather\//)).toBeGreaterThan(2); expect(has(/^items\//)).toBeGreaterThan(6); expect(has(/^events\//)).toBeGreaterThan(14); expect(by.get('victory/golden-bell') ?? 0).toBeGreaterThan(0);
    // When it is over only the place itself is left.
    expect(L.notes.live.filter((h) => !h.loop && h.id !== 'victory/golden-bell' && !/^(environment|weather|victory)\//.test(h.id)).length).toBeLessThan(6);
  }, 180000); };

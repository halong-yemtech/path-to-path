import { ITEMS, tierOf } from '../../data/items';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { rivalry } from './situation';

/** What a race is remembered for. Collected while it happens, and put in order once people reach the lighthouse. */
export type TaleKind = 'hero' | 'friends' | 'rivals' | 'comeback' | 'find' | 'mistake' | 'laugh';
export interface Tale { kind: TaleKind; who: number; other: number; text: string; t: number; /** How much there is to tell about it. */ w: number }
export const TALE_LABEL: Record<TaleKind, string> = { hero: 'Unexpected hero', friends: 'Friendship', rivals: 'Rivalry', comeback: 'Comeback', find: 'Discovery', mistake: 'Mistake', laugh: 'Talk of the island' };

export function tell(sim: RaceSim, kind: TaleKind, who: Racer, text: string, w: number, other = -1): void {
  if (!text) return;
  const l = sim.journey.tales;
  l.push({ kind, who: who.id, other, text, t: Math.round(sim.t), w });
  // Only the best of each kind is ever told.
  const same = l.filter((q) => q.kind === kind);
  if (same.length > 6) l.splice(l.indexOf(same.sort((a, b) => a.w - b.w || a.t - b.t)[0]), 1);
}
/** For mistakes that nobody reported. What was said at the time was meant for the racer, not for everybody else. */
export function blunder(sim: RaceSim, r: Racer, title: string): string {
  const n = r.name, t = `"${title}"`, ways = [`${n} would rather not talk about ${t}.`, `${n} has asked everybody to forget ${t}.`, `${n} could have run straight past ${t}. That would have been the better idea.`, `${t} did not go the way ${n} had planned.`];
  return ways[(r.id + sim.journey.tales.length + title.length) % ways.length];
}
export function foundItem(sim: RaceSim, r: Racer, id: string): void {
  // Names of their own keep their capitals: the Hourglass of Valdoria, but the golden shoes.
  const d = ITEMS[id], n = tierOf(d.rarity), name = /^\S+ .*[A-Z]/.test(d.name) ? d.name : d.name.toLowerCase();
  if (n >= 4) tell(sim, 'find', r, `${r.name} got hold of the ${name}, one of the rarest things on the island.`, n * 2);
}

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = (n: number) => NUM[n] ?? String(n);
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
const place = (r: Racer) => { const n = r.rank, t = n % 10; return `${n}${n > 3 && n < 21 ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th'}`; };

export function chronicle(sim: RaceSim): Tale[] {
  const out: Tale[] = [], all = sim.racers, pick = <T,>(l: T[], n: number): T => l[Math.abs(n + sim.opts.seed + (sim.opts.raceSeed ?? 0)) % l.length];
  const add = (kind: TaleKind, who: number, text: string, other = -1, w = 1, t = Math.round(sim.t)) => out.push({ kind, who, other, text, t, w });
  const best = (kind: TaleKind, used = out) => [...sim.journey.tales].filter((q) => q.kind === kind && !used.some((u) => u.who === q.who && u.kind !== 'rivals')).sort((a, b) => b.w - a.w || a.t - b.t)[0] ?? [...sim.journey.tales].filter((q) => q.kind === kind).sort((a, b) => b.w - a.w || a.t - b.t)[0];

  // The one who did most for others without winning anything by it.
  const good = (r: Racer) => r.stats.rescues * 3 + r.stats.coop + Math.max(0, r.j.traits.kindness + r.j.traits.generosity) / 9 + Math.min(4, r.rank * 0.25);
  const h = [...all].sort((a, b) => good(b) - good(a) || a.id - b.id)[0];
  if (h.stats.coop + h.stats.rescues >= 3) add('hero', h.id, `${h.name} lent a hand ${times(h.stats.coop + h.stats.rescues)} ${h.finishTime !== null ? `and still came ${place(h)}` : 'and is still on the road'}. ${pick(['Nobody had asked for that. Everybody was glad about it.', 'The island will remember that longer than the time.', 'There is no medal for it. There should be.'], h.id)}`);

  let f: [Racer, Racer, number] | null = null, v: [Racer, Racer, number] | null = null;
  for (const a of all) for (const b of all) {
    if (b.id <= a.id) continue;
    const warm = Math.min(a.rel[b.id], b.rel[a.id]), cold = Math.max(rivalry(a, b.id), rivalry(b, a.id)) - Math.max(0, warm) * 0.08;
    if (!f || warm > f[2]) f = [a, b, warm];
    if (!v || cold > v[2]) v = [a, b, cold];
  }
  if (f && f[2] >= 22) add('friends', f[0].id, `${f[0].name} and ${f[1].name} ${pick(['started as rivals and arrived as friends.', 'looked after each other the whole way.', 'could not be told apart by the end: same mud, same jokes.'], f[0].id * 3 + f[1].id)}`, f[1].id);
  if (v && v[2] >= 3) {
    const [a, b] = v, met = Math.round(Math.max(a.j.pulse.runs[b.id], b.j.pulse.runs[a.id])), n = a.memory.filter((m) => m.who === b.id && m.kind === 'fought').length;
    add('rivals', a.id, `${a.name} and ${b.name} ran into each other again and again${met > 2 ? `, ${num(met)} times at least` : ''}${n ? `, and came to blows ${times(n)}` : ''}. ${pick(['Neither will admit to having enjoyed it.', 'They have already agreed on a rematch.', 'The island was simply too small for both.'], a.id + b.id)}`, b.id);
  }
  const back = (r: Racer) => r.stats.worstRank - r.rank, c = [...all].filter((r) => r.finishTime !== null).sort((a, b) => back(b) - back(a) || a.rank - b.rank)[0];
  if (c && back(c) >= 4) add('comeback', c.id, `${c.name} was in place ${c.stats.worstRank} at one point and finished ${place(c)}.`);
  for (const k of ['find', 'mistake', 'laugh'] as const) { const q = best(k); if (q && !out.some((o) => o.text === q.text)) out.push(q); }
  return out;
}

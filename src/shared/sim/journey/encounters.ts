import { ATTR_LABEL } from '../../data/attributes';
import { TESTS, type TestId } from '../../data/challenges';
import { JOURNEY } from '../../data/encounters';
import { ITEMS, type ItemTag } from '../../data/items';
import type { Choice, Cond, Encounter, Outcome } from '../../data/journey';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { clamp, lerp } from '../../rng';
import { priceMul, willHelp } from '../actions';
import { attrOf, darkness, hasTag, successChance } from '../formulas';
import type { RaceSim } from '../race';
import { bond, proposeHelp, remember } from '../social';
import type { MapEdge } from '../../map/types';
import type { Racer, Task } from '../types';
import { GOOD, plays, rollTest, startTest, testOdds, testSecs } from './challenge';
import { feel, meetPerson, standing, trait } from './relations';
import { applyFx, fill, type Ctx } from './rewards';
import { blunder, tell } from './chronicle';
import { learn, tint } from './situation';
import type { Meet } from './state';

/** How long a player may think about it when nothing is pressing, in seconds. */
const PATIENCE = 45;
/** Distance at which a racer notices somebody ahead. Faster racers look further. */
export const sight = (r: Racer): number => 30 + r.speed * 3.2;

export const encOf = (m: Meet): Encounter => JOURNEY[m.enc];
export const meetById = (sim: RaceSim, id: number): Meet | undefined => sim.journey.meets.find((m) => m.id === id);
const mate = (sim: RaceSim, r: Racer): Racer | null => {
  const near = sim.racers.filter((q) => q !== r && q.finishTime === null && !sim.busy(q) && !q.ob && !q.visiting && q.j.test === null && sim.isNear(q, r, 45));
  const ai = near.filter((q) => q.ai && (sim.allied(q, r) || willHelp(sim, q, r))).sort((a, b) => b.rel[r.id] - a.rel[r.id])[0];
  return ai ?? near.find((q) => !q.ai) ?? null;
};
const motor = (sim: RaceSim, r: Racer): boolean => { const v = sim.vehicle(r.vehicle); return v !== null && VEHICLES[v.type].kind === 'motor'; };

export function holds(sim: RaceSim, r: Racer, c: Cond | undefined): boolean {
  if (!c) return true;
  if (c.night !== undefined && c.night !== darkness(sim.t) > 0.5) return false;
  if (c.weather && !c.weather.includes(sim.weather.id)) return false;
  if (c.veh && r.vehicle === null) return false;
  if (c.motor && !motor(sim, r)) return false;
  // Somebody on a bicycle can hop off quickly, somebody in a car just drives on.
  if (c.foot && motor(sim, r)) return false;
  if (c.from !== undefined && r.progress < c.from) return false;
  if (c.to !== undefined && r.progress > c.to) return false;
  if (c.flag && !r.j.flags[c.flag]) return false;
  if (c.not && r.j.flags[c.not]) return false;
  if (c.rel && Math.max(-100, ...r.j.people.filter((p) => p.npc === c.rel![0]).map((p) => p.rel)) < c.rel[1]) return false;
  if (c.trait && r.j.traits[c.trait[0]] < c.trait[1]) return false;
  if (c.money !== undefined && r.money < c.money) return false;
  if (c.rank && (r.rank < c.rank[0] || r.rank > c.rank[1])) return false;
  if (c.pack && !r.inv.length) return false;
  if (c.item && !r.inv.some((s) => s.item === c.item)) return false;
  if (c.tag && !hasTag(r, c.tag)) return false;
  if (c.like && (r.j.pulse.likes[c.like[0]] ?? 0) < c.like[1]) return false;
  if (c.skipped && r.j.pulse.skipped < c.skipped) return false;
  if (c.mate && !mate(sim, r)) return false;
  return true;
}
export function fits(enc: Encounter, e: MapEdge): boolean {
  const T = TERRAIN[e.terrain];
  if (T.mode !== 'run' || e.half < 3.6) return false;
  return (!enc.regions || enc.regions.includes(e.region)) && (!enc.terrains || enc.terrains.includes(e.terrain));
}

/** Whether this racer could still have a word here. `asked` counts people who would rather leave them in peace for a moment. */
export function open(sim: RaceSim, r: Racer, m: Meet, asked = false): boolean {
  if (m.edge !== r.edge || (m.owner >= 0 && m.owner !== r.id) || m.done || r.j.passed.has(m.id)) return false;
  if (m.owner >= 0) return true;
  const enc = encOf(m);
  // Nobody is asked something every few seconds, no matter how many people stand at the road.
  return !r.j.seen.has(m.enc) && (sim.t >= r.j.calmUntil || (asked && !enc.sudden)) && holds(sim, r, enc.when);
}
/** The person or thing a racer is about to reach. */
export function ahead(sim: RaceSim, r: Racer, asked = false): Meet | null {
  if (r.j.talk || r.ride !== null || r.combat !== null || r.ob || r.visiting || r.atNode !== null || r.finishTime !== null) return null;
  let best: Meet | null = null;
  for (const m of sim.journey.meetByEdge.get(r.edge) ?? []) if (m.s > r.s - 0.01 && m.s - r.s < sight(r) && open(sim, r, m, asked) && (!best || m.s < best.s)) best = m;
  return best;
}

// --- Choices -------------------------------------------------------------------
export interface ChoiceView {
  id: string; label: string; time: number; cost: number; energy: number; ok: boolean; why: string;
  attr: string; need: number; chance: number; test: TestId | ''; gain: string; risk: string; item: string; pass: boolean; coop: boolean; favor: boolean;
}
export const pageOf = (enc: Encounter, page: string): { say: string; choices: Choice[] } => (page && enc.pages?.[page]) || { say: '', choices: enc.choices };

const ctxOf = (sim: RaceSim, m: Meet): Ctx => ({ enc: encOf(m), face: m.face, peer: m.peer >= 0 ? sim.racers[m.peer] : null, title: encOf(m).name });

export function choiceView(sim: RaceSim, r: Racer, m: Meet, c: Choice): ChoiceView | null {
  const enc = encOf(m), n = c.need ?? {};
  if (n.flag && !r.j.flags[n.flag]) return null;
  let ok = true, why = '', item = '';
  const no = (t: string) => { if (ok) { ok = false; why = t; } };
  const cost = Math.round((c.cost ?? 0) * priceMul(r) * (1 - standing(r, enc.npc, m.face) * 0.0015));
  if (cost > r.money) no('Not enough money');
  if (n.item) { item = n.item; if (!r.inv.some((s) => s.item === n.item)) no(`Needs ${ITEMS[n.item].name.toLowerCase()}`); }
  if (n.tag) { const s = having(r, n.tag); if (s) item = s.item; else no(NEEDS[n.tag] ?? 'You lack the right item'); }
  if (n.veh && r.vehicle === null) no('Needs a vehicle');
  if (n.foot && motor(sim, r)) no('Only on foot');
  if (n.token && !r.inv.some((s) => s.item === 'token' && s.qty >= n.token!)) no('Needs a festival token');
  if (n.pack && !r.inv.length) no('Your pack is empty');
  if (n.rel !== undefined && standing(r, enc.npc, m.face) < n.rel) no('They do not trust you enough');
  if (n.attr && attrOf(r, n.attr[0]) < n.attr[1]) no(`Needs ${ATTR_LABEL[n.attr[0]].toLowerCase()} ${n.attr[1]}`);
  if (n.mate && !mate(sim, r)) no('Nobody is close enough');
  const attr = c.check?.attr ?? (c.test ? TESTS[c.test].attr : n.attr?.[0]);
  const skill = attr ? clamp((attrOf(r, attr) - 20) / 65, 0, 1) : sim.t % 1;
  const time = c.time === undefined ? 0 : typeof c.time === 'number' ? c.time : lerp(c.time[0], c.time[1], attr ? skill : 0.5);
  const chance = oddsOf(sim, r, m, c);
  if (c.check?.tag) { const s = having(r, c.check.tag); if (s) item = s.item; }
  const text = (t = '') => fill(sim, r, t, ctxOf(sim, m));
  return {
    id: c.id, label: text(c.label), time: Math.max(time, c.test ? testSecs(c.test) : 0), cost, energy: c.energy ?? 0, ok, why, attr: c.check || c.test ? attr ?? '' : '', need: c.check ? needOf(sim, m, c) : 0,
    chance: Math.round(chance), test: c.test ?? '', gain: text(c.gain), risk: text(c.risk), item, pass: !!c.pass, coop: !!c.coop, favor: !!c.check && hasTag(r, 'favor'),
  };
}
/** The thing somebody would use for this. What they wear counts as much as what is in the pack. */
const having = (r: Racer, tag: ItemTag) => [...r.inv, ...Object.values(r.equip)].find((q) => q && ITEMS[q.item].tags?.includes(tag));
const NEEDS: Record<string, string> = { rain: 'Needs something against the rain', cool: 'Needs some shade', fuel: 'Needs fuel', plank: 'Needs a plank', bait: 'Needs something tasty', key: 'Needs a key or lockpicks', light: 'Needs a light', disguise: 'Needs a disguise', medical: 'Needs medical supplies' };
const needOf = (sim: RaceSim, m: Meet, c: Choice): number => (c.check!.diff === 'peer' ? (m.peer >= 0 ? Math.round(attrOf(sim.racers[m.peer], c.check!.attr)) : 55) : c.check!.diff);
/** Chance of success in percent, for the player to see and for the AI to weigh. */
function oddsOf(sim: RaceSim, r: Racer, m: Meet, c: Choice): number {
  const roll = c.check ? checkOdds(sim, r, m, c) : 100;
  if (!c.test) return roll;
  const t = testOdds(sim, r, c.test) * 100;
  return c.check ? t * 0.6 + roll * 0.4 : t;
}
function checkOdds(sim: RaceSim, r: Racer, m: Meet, c: Choice): number {
  const p = successChance(r, c.check!.attr, needOf(sim, m, c), sim.weather, { tag: c.check!.tag }).chance + standing(r, encOf(m).npc, m.face) * 0.12;
  return clamp(p + (r.j.clover ? 25 : 0), 5, 97);
}
export function choicesOf(sim: RaceSim, r: Racer, m: Meet, page: string): ChoiceView[] {
  return pageOf(encOf(m), page).choices.map((c) => choiceView(sim, r, m, c)).filter((c): c is ChoiceView => c !== null);
}

// --- Stopping, talking, leaving ----------------------------------------------------
export function openTalk(sim: RaceSim, r: Racer, m: Meet): void {
  const enc = encOf(m);
  r.j.plan = null;
  r.j.seen.add(m.enc);
  r.j.passed.add(m.id);
  r.j.talk = { meet: m.id, page: '', since: sim.t, until: sim.t + (enc.sudden ?? PATIENCE), pick: null };
  r.speed = 0; r.resting = false; r.waitSince = sim.t;
  m.until = Math.max(m.until, sim.t + 60);
  if (enc.npc) meetPerson(sim, r, enc.npc, m.face);
  sim.log(r, 'event', `Stopped: ${enc.name}`);
  // Thinking takes a moment. Sharper minds need less of it.
  if (r.ai) r.aiNext = Math.max(r.aiNext, sim.t + 1.7 - attrOf(r, 'intelligence') * 0.01);
}
function endTalk(sim: RaceSim, r: Racer): void {
  r.j.talk = null;
  if (r.j.test?.why === 'meet') r.j.test = null;
  r.waitSince = sim.t;
  r.j.calmUntil = sim.t + sim.rng.range(16, 28);
  r.j.meetAt = Math.max(r.j.meetAt, sim.t + sim.rng.range(45, 85));
}
/** Running past is an answer too. */
export function ignore(sim: RaceSim, r: Racer, m: Meet): void {
  const enc = encOf(m), c = enc.choices.find((q) => q.pass);
  r.j.passed.add(m.id); r.j.seen.add(m.enc);
  learn(sim, r, enc, undefined, true);
  if (r.j.plan?.meet === m.id) r.j.plan = null;
  r.j.meetAt = Math.max(r.j.meetAt, sim.t + sim.rng.range(30, 70));
  const o = c?.out && pickOutcome(sim, r, c.out);
  if (o) resolve(sim, r, m, c!, o, true, '');
}

export function talk(sim: RaceSim, r: Racer, id: number): boolean {
  const m = meetById(sim, id);
  if (!m || r.j.talk || r.task || r.j.test) return false;
  if (ahead(sim, r) !== m && ahead(sim, r, true) !== m) return false;
  if (r.j.plan?.meet === id && r.j.plan.choice === null) { r.j.plan = null; return true; }
  r.j.plan = { meet: id, choice: null };
  if (m.s - r.s < 3) openTalk(sim, r, m);
  return true;
}
/** Leave without a choice. Works at any time unless something is already under way. */
export function leave(sim: RaceSim, r: Racer): boolean {
  const k = r.j.talk;
  if (!k) { const m = ahead(sim, r); if (!m || encOf(m).sudden) return false; ignore(sim, r, m); return true; }
  if (r.task || k.pick) return false;
  const m = meetById(sim, k.meet);
  const c = m && pageOf(encOf(m), k.page).choices.find((q) => q.pass);
  if (m && c) return choose(sim, r, c.id);
  endTalk(sim, r);
  return true;
}

export function choose(sim: RaceSim, r: Racer, raw: string): boolean {
  if (r.task || r.combat !== null || typeof raw !== 'string') return false;
  const favor = raw.endsWith('+'), id = favor ? raw.slice(0, -1) : raw;
  const k = r.j.talk;
  if (!k) {
    // Decided from afar: run there first, or run on.
    const m = ahead(sim, r) ?? (r.j.plan && meetById(sim, r.j.plan.meet));
    const c = m && encOf(m).choices.find((q) => q.id === id);
    if (!m || !c) return false;
    if (c.pass && !encOf(m).sudden) { ignore(sim, r, m); return true; }
    if (!choiceView(sim, r, m, c)?.ok) return false;
    r.j.plan = { meet: m.id, choice: raw };
    if (m.s - r.s < 3) { openTalk(sim, r, m); return choose(sim, r, raw); }
    return true;
  }
  if (k.pick) return false;
  const m = meetById(sim, k.meet);
  if (!m) { endTalk(sim, r); return false; }
  const c = pageOf(encOf(m), k.page).choices.find((q) => q.id === id);
  const v = c && choiceView(sim, r, m, c);
  if (!c || !v || !v.ok || (favor && !v.favor)) return false;
  if (c.pass && !c.time) { const o = c.out && pickOutcome(sim, r, c.out); endTalk(sim, r); if (o) resolve(sim, r, m, c, o, true, k.page); return true; }
  if (v.cost) r.money -= v.cost;
  if (favor) { const s = r.inv.find((q) => ITEMS[q.item].tags?.includes('favor'))!; r.inv[r.inv.indexOf(s)].qty--; if (s.qty <= 0) r.inv.splice(r.inv.indexOf(s), 1); r.gear = null; }
  // Turning the page takes no time.
  if (c.go && !c.time) { k.page = c.go; k.since = sim.t; k.until = sim.t + PATIENCE; return true; }
  const helpers: number[] = [];
  let dur = Math.max(0.4, v.time);
  if (c.coop) {
    const q = mate(sim, r);
    if (q?.ai) { helpers.push(q.id); sim.startTask(q, 'helping', `Helping ${r.name}`, dur + 0.5, { k: 'joined', leader: r.id }); }
    // A human is asked first. Until somebody comes, it is slow work alone.
    else if (q) { dur *= 1.8; proposeHelp(sim, r, q); }
  }
  if (c.test && plays(r) && !favor) { startTest(sim, r, c.test, 'meet'); k.pick = { id: c.id, helpers, favor, dur }; return true; }
  begin(sim, r, m, c, dur, helpers, favor ? 2 : -1);
  return true;
}
function begin(sim: RaceSim, r: Racer, m: Meet, c: Choice, dur: number, helpers: number[], q: number): void {
  sim.startTask(r, c.act ?? 'talking', fill(sim, r, c.label, ctxOf(sim, m)), dur, { k: 'meet', meet: m.id, choice: c.id, page: r.j.talk?.page ?? '', helpers, q });
}
/** The skill challenge of a choice is over: whatever time is left passes, then the result shows. */
export function testDone(sim: RaceSim, r: Racer, q: number, secs: number): void {
  const k = r.j.talk, m = k && meetById(sim, k.meet), p = k?.pick;
  const c = m && p && pageOf(encOf(m), k.page).choices.find((x) => x.id === p.id);
  if (!k || !m || !p || !c) { if (k) endTalk(sim, r); return; }
  k.pick = null;
  begin(sim, r, m, c, Math.max(0.3, p.dur - secs), p.helpers, q);
}

function pickOutcome(sim: RaceSim, r: Racer, list: Outcome[]): Outcome | undefined {
  const fit = list.filter((o) => holds(sim, r, o.if));
  return fit.length ? sim.rng.weighted(fit, (o) => o.w ?? 1) : undefined;
}

/** The time of a choice has passed: find out how it went. */
export function finishChoice(sim: RaceSim, r: Racer, k: Task & { data: { k: 'meet'; meet: number; choice: string; page: string; helpers: number[]; q: number } }): void {
  const m = meetById(sim, k.data.meet), t = r.j.talk;
  const free = () => { for (const h of k.data.helpers) if (sim.racers[h].task?.data.k === 'joined') sim.racers[h].task = null; };
  if (!m) { free(); endTalk(sim, r); return; }
  const enc = encOf(m), c = pageOf(enc, k.data.page).choices.find((q) => q.id === k.data.choice);
  if (!c) { free(); endTalk(sim, r); return; }
  sim.spend(r, (c.energy ?? 0) * (1.3 - attrOf(r, 'stamina') * 0.006) * (k.data.helpers.length ? 0.6 : 1));
  if (m.done && !c.pass) {
    free(); endTalk(sim, r);
    r.j.result = { t: sim.t, title: enc.name, text: `${m.by >= 0 ? sim.racers[m.by].name : 'Somebody'} was faster. There is nothing left to do here.`, ok: false, gains: [] };
    return;
  }
  let win = true;
  if (k.data.q < 1.5) {
    if (c.test) {
      const q = k.data.q >= 0 ? k.data.q : rollTest(sim, r, c.test);
      win = c.check ? q * 60 + checkOdds(sim, r, m, c) * 0.4 >= 50 : q >= GOOD;
      sim.practise(r, TESTS[c.test].attr, win ? 0.6 : 0.3);
    } else if (c.check) { win = sim.rng.next() * 100 < checkOdds(sim, r, m, c); sim.practise(r, c.check.attr, win ? 0.8 : 0.4); }
    if (c.check) r.j.clover = false;
  }
  if (!win && c.check) { const i = r.mods.findIndex((q) => q.key === 'reroll'); if (i >= 0) { r.mods.splice(i, 1); win = sim.rng.next() * 100 < Math.max(55, checkOdds(sim, r, m, c)); } }
  const o = pickOutcome(sim, r, win ? c.out ?? [] : c.bad ?? c.out ?? []);
  free();
  const helpers = k.data.helpers.map((h) => sim.racers[h]);
  if (helpers.length && m.peer < 0 && c.coop) m.peer = helpers[0].id;
  const stay = !!(c.stay || c.go);
  if (!stay) endTalk(sim, r); else if (t) { t.page = c.go ?? t.page; t.since = sim.t; t.until = sim.t + PATIENCE; }
  if (o) resolve(sim, r, m, c, o, win, k.data.page);
  for (const h of helpers) thank(sim, r, h, enc, m, win);
  // Whoever deals with it, deals with it for everybody.
  if (enc.shared && win && !c.pass && !stay) { m.done = true; m.by = r.id; m.until = sim.t + 200; sim.worldRev++; }
  // A blow or a fight ends every conversation.
  if (r.j.talk && (r.task || r.combat !== null)) endTalk(sim, r);
}
function thank(sim: RaceSim, r: Racer, h: Racer, enc: Encounter, m: Meet, win: boolean): void {
  h.stats.coop++; r.stats.coop++;
  bond(r, h, 8); remember(sim, r, h, 'cooperated', 10); remember(sim, h, r, 'cooperated', 10);
  trait(h, 'kindness', 4); trait(h, 'reliability', 3);
  if (enc.npc) feel(sim, h, enc.npc, m.face, 14);
  sim.gainXp(h, win ? 14 : 7);
  if (win) { const n = sim.rng.int(12, 30); h.money += n; h.stats.moneyEarned += n; }
  sim.log(h, 'coop', `Helped ${r.name}: ${enc.name.toLowerCase()}`);
}

function resolve(sim: RaceSim, r: Racer, m: Meet, c: Choice, o: Outcome, ok: boolean, page: string): void {
  const x = ctxOf(sim, m), enc = x.enc!;
  const gains = o.fx ? applyFx(sim, r, o.fx, x) : [];
  const text = fill(sim, r, o.say, x), quiet = !!c.pass;
  if (!quiet || gains.length) r.j.result = { t: sim.t, title: enc.name, text, ok, gains };
  const list = ok ? c.out : c.bad ?? c.out;
  r.j.chapters.push({ t: sim.t, enc: enc.id, pick: c.id, ok, page, o: Math.max(0, list?.indexOf(o) ?? 0), gains: gains.slice(0, 5), peer: m.peer, face: m.face });
  if (r.j.chapters.length > 40) r.j.chapters.shift();
  if (!quiet) sim.log(r, 'event', `${enc.name}: ${fill(sim, r, c.label.toLowerCase(), x)}${gains.length ? ` (${gains.slice(0, 3).join(', ')})` : ''}`);
  if (quiet) return;
  r.stats.encounters++;
  learn(sim, r, enc, c.tags, false);
  const f = o.fx, news = f?.news ? fill(sim, r, f.news, x) : '';
  if (!f) return;
  const cost = (f.stumble ?? 0) + (f.delay ? 3 : 0) + (f.wear ?? 0) * 0.15 + (f.tax ?? 0) * 20 + (f.bet && f.bet < 0 ? 2 : 0), luck = tint(sim, `tale ${enc.id}`) * 2;
  if (!ok && (news || cost > 2)) tell(sim, 'mistake', r, news || blunder(sim, r, enc.name), cost + luck + (news ? 1.5 : 0), m.peer);
  else if (ok && news) tell(sim, enc.group === 'mystery' ? 'find' : 'laugh', r, news, luck + (enc.group === 'humorous' ? 1 : 0) + (enc.rare ? 2 : 0), m.peer);
}

/** Lend a hand to somebody who is already at work at the roadside. */
export const canJoin = (sim: RaceSim, r: Racer, q: Racer): boolean =>
  q !== r && q.task?.data.k === 'meet' && q.task.dur - q.task.t > 1.5 && !q.task.data.helpers.includes(r.id) && q.task.data.helpers.length < 3 && !sim.busy(r) && !r.ob && !r.visiting && r.j.test === null && sim.isNear(r, q, 18);
export function join(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || !canJoin(sim, r, q) || q.task?.data.k !== 'meet') return false;
  q.task.data.helpers.push(r.id);
  q.task.dur = q.task.t + (q.task.dur - q.task.t) * 0.6;
  sim.startTask(r, 'helping', `Helping ${q.name}`, q.task.dur - q.task.t + 0.5, { k: 'joined', leader: q.id });
  sim.news('coop', `${r.name} is helping ${q.name}.`, r.id);
  return true;
}

/** Called while a racer stands at the roadside. Nobody has to wait for ever for an answer. */
export function stepTalk(sim: RaceSim, r: Racer): void {
  const k = r.j.talk;
  if (!k) return;
  const m = meetById(sim, k.meet);
  if (!m) { endTalk(sim, r); return; }
  if (r.task || k.pick || sim.t < k.until) return;
  if (!r.ai && !r.autoMove && !encOf(m).sudden) { k.until = sim.t + PATIENCE; return; }
  const pass = pageOf(encOf(m), k.page).choices.find((c) => c.pass);
  if (!pass || !choose(sim, r, pass.id)) endTalk(sim, r);
}

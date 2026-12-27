import { useEffect } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import { TESTS, type Key } from '../../shared/data/challenges';
import { JOURNEY } from '../../shared/data/encounters';
import { ITEMS } from '../../shared/data/items';
import { NPCS } from '../../shared/data/npcs';
import { STASHES } from '../../shared/data/roadside';
import { TERRAIN } from '../../shared/data/terrain';
import { VEHICLES } from '../../shared/data/vehicles';
import { arrival, heldWay, waysOut, type Slot } from '../../shared/map/crossroads';
import { COMBAT_ACTIONS, type CombatAction, type Pace } from '../../shared/sim/types';
import type { RouteView } from '../../shared/sim/view';
import { sound } from '../audio';
import { input, isDir, type Dir } from '../input';
import { actionOf, keyName, type Action } from '../keys';
import type { GameStore } from '../session/store';
import { saveSettings, settings } from '../settings';

export const COMBAT_INFO: Record<CombatAction, { label: string; tip: string; glyph: string }> = {
  attack: { label: 'Attack', tip: 'Reliable damage', glyph: 'fighting' },
  heavy: { label: 'Heavy attack', tip: 'Big damage, easy to read', glyph: 'training' },
  defend: { label: 'Defend', tip: 'Take far less damage', glyph: 'balance' },
  dodge: { label: 'Dodge', tip: 'Likely to avoid the next hit', glyph: 'sprinting' },
  counter: { label: 'Counter', tip: 'Punishes an attacker', glyph: 'swap' },
  intimidate: { label: 'Intimidate', tip: 'May shake their balance', glyph: 'negotiating' },
  special: { label: 'Special', tip: 'Your strongest move, once per fight', glyph: 'special' },
  escape: { label: 'Escape', tip: 'Break away from the fight', glyph: 'exit' },
  surrender: { label: 'Give up', tip: 'End it now and hand over the stake', glyph: 'ready' },
};

export type PromptKind = 'combat' | 'talk' | 'building' | 'obstacle' | 'junction' | null;
/** The decision that currently needs the player, most urgent first. */
export function promptKind(S: GameStore): PromptKind {
  const s = S.self;
  if (!s || !S.inControl || S.phase !== 'racing') return null;
  if (s.combat !== null) return 'combat';
  // From the moment somebody decides to stop, the number keys belong to the conversation.
  if (s.j?.card && (s.j.card.talking || s.j.card.stop)) return 'talk';
  if (s.building) return 'building';
  if (s.obstacle) return 'obstacle';
  if (s.junction && s.junction.routes.length) return 'junction';
  return null;
}

type OpenOffer = NonNullable<GameStore['self']>['offers'][number];
/** Yes means "let's do it": make the deal, or stand up and fight. For a challenge the engine calls handing over the stake accepting. */
export function respond(S: GameStore, o: OpenOffer, yes: boolean): void { S.send({ t: 'offer', id: o.id, accept: o.kind === 'challenge' ? !yes : yes }); }

/** The least valuable thing in the pack, to be left behind for something better. */
export function spareSlot(S: GameStore): number { const inv = S.detail[S.me!]?.inv ?? []; return inv.reduce((best, s, i) => (best < 0 || ITEMS[s.item].price * s.qty < ITEMS[inv[best].item].price * inv[best].qty ? i : best), -1); }

/** How the own racer gets along at the moment. The same keys mean different things on foot, on a wall and at the wheel. */
export type Posture = 'foot' | 'swim' | 'climb' | 'cycle' | 'board' | 'motor' | 'ride' | 'fight';
export function postureOf(S: GameStore): Posture {
  const d = S.me === null ? null : S.detail[S.me], row = S.me === null ? null : S.rows[S.me];
  if (!d || !row) return 'foot';
  if (S.self?.combat != null) return 'fight';
  if (d.ride !== null) return 'ride';
  if (d.vehicle) return VEHICLES[d.vehicle.type].kind;
  const m = TERRAIN[S.map.edges[row.edge].terrain].mode;
  return m === 'swim' || m === 'climb' ? m : 'foot';
}
/** Sitting in or on something, so that the interact key means getting off. */
export const seated = (S: GameStore): boolean => { const d = S.me === null ? null : S.detail[S.me]; return !!d && (d.vehicle !== null || d.ride !== null); };
/** The key that answers to whatever is beside the road. At the wheel the usual one gets the racer out. */
export const doKey = (S: GameStore): Action => (seated(S) ? 'accept' : 'interact');

export type Target = { label: string; run: () => void };
/** What the interact key would do right now. */
export function interactTarget(S: GameStore): Target | null {
  if (S.inControl && S.phase === 'racing' && seated(S) && S.self?.combat == null && !S.self?.building) return { label: 'Get out', run: () => S.send({ t: 'exit' }) };
  return roadTarget(S);
}
/** What is waiting right next to the player. */
export function roadTarget(S: GameStore): Target | null {
  const s = S.self, j = s?.j;
  if (!s || !S.inControl || S.phase !== 'racing' || s.combat !== null || s.building || j?.card?.talking) return null;
  const name = (i: number) => S.detail[i]?.name ?? CHARACTERS[i].name;
  // Somebody at the roadside is only there for a moment.
  if (j?.card && !j.card.stop && !j.card.sudden) { const m = j.card, e = JOURNEY[m.enc]; return { label: e.npc ? `Stop for ${NPCS[e.npc].names[m.face]}` : `Stop: ${e.name.toLowerCase()}`, run: () => S.send({ t: 'talk', id: m.id }) }; }
  if (j?.stash) { const x = j.stash; return { label: STASHES[x.type].verb, run: () => S.send({ t: 'search', id: x.id }) }; }
  if (j?.joins.length) { const q = j.joins[0]; return { label: `Help ${name(q)}`, run: () => S.send({ t: 'join', target: q }) }; }
  // A challenge is never answered by the general key: fighting and backing down both deserve their own button.
  const offer = s.offers.find((o) => o.to === S.me && o.kind !== 'challenge');
  if (offer) return { label: `Accept ${name(offer.from)}'s offer`, run: () => respond(S, offer, true) };
  if (s.vehicles.length && !S.detail[S.me!]?.vehicle) { const v = s.vehicles[0]; return { label: `Take ${VEHICLES[v.type].name.toLowerCase()}`, run: () => S.send({ t: 'take', id: v.id }) }; }
  if (s.obstacle?.assist.length) { const q = s.obstacle.assist[0]; return { label: `Help ${name(q)}`, run: () => S.send({ t: 'assist', target: q }) }; }
  const aid = s.near.find((n) => n.aid);
  if (aid) return { label: `Help ${name(aid.id)} recover`, run: () => S.send({ t: 'aid', target: aid.id }) };
  if (j?.swap) { const x = j.swap, slot = spareSlot(S), old = S.detail[S.me!]?.inv[slot]; if (old) return { label: `Swap ${ITEMS[old.item].name} for ${ITEMS[x.item].name}`, run: () => S.send({ t: 'exchange', id: x.id, slot }) }; }
  const b = s.junction?.buildings.find((q) => !q.planned);
  if (b && !s.junction!.buildings.some((q) => q.planned)) return { label: `Stop at the ${b.name.toLowerCase()}`, run: () => S.send({ t: 'visit', b: b.id }) };
  return null;
}
export function combatTarget(S: GameStore): number | null { return S.self?.near.find((n) => !n.block && n.stakes.length && !n.allied)?.id ?? null; }

function pressNumber(S: GameStore, n: number): void {
  const s = S.self, kind = promptKind(S);
  if (!s) return;
  if (kind === 'combat') { const a = COMBAT_ACTIONS.filter((q) => q !== 'special' || s.special)[n]; if (a) S.send({ t: 'combat', act: a }); return; }
  // A number that answers a question never touches the pack, even when there is no such answer.
  if (kind === 'talk') { const c = s.j!.card!.choices[n]; if (c?.ok) S.send({ t: 'choose', id: c.id }); return; }
  if (kind === 'building' && !S.detail[S.me!] ) return;
  if (kind === 'building') { const a = s.building!.actions[n]; if (a?.ok && !a.choose) S.send({ t: 'do', act: a.id }); return; }
  if (kind === 'obstacle') { const o = s.obstacle!.options[n]; if (o?.ok) S.send({ t: 'option', id: o.id }); return; }
  if (kind === 'junction') { const r = routesOf(S)[n]; if (r) S.send({ t: 'route', edge: r.edge }); return; }
  S.send({ t: 'use', slot: n });
}

export const setPace = (S: GameStore, p: Pace) => S.send({ t: 'pace', pace: p });

/** Which small popover above the action buttons is open. */
export type Popover = 'coop' | 'fight' | null;

/** Keys of a running skill challenge. Holding left or right is part of steering and handled there. */
export function hit(S: GameStore, key: Key): void {
  const k = S.self?.j?.test;
  if (!k || TESTS[k.id].mode === 'hold' || !TESTS[k.id].keys.includes(key)) return;
  S.send({ t: 'hit', key, at: S.now() });
  sound.play('ui/hit-key');
}

// --- Junctions ------------------------------------------------------------------------------------
export interface Turn extends RouteView { slot: Slot | null }
/** The roads out of the junction ahead, from left to right as the racer sees them, each with the direction that takes it. */
export function routesOf(S: GameStore): Turn[] {
  const j = S.self?.junction;
  if (!j) return [];
  const ways = waysOut(S.map, j.node, cameBy(S, j.node), j.routes.map((r) => r.edge), settings.steer === 'screen');
  return ways.map((w) => ({ ...j.routes.find((r) => r.edge === w.edge)!, slot: w.slot }));
}
function cameBy(S: GameStore, node: number): number | null { const e = S.map.edges[S.rows[S.me!]?.edge ?? -1]; return e?.to === node ? e.id : null; }
/** The road that the directions held at this moment stand for. */
export function leaning(S: GameStore): number | null {
  const j = S.self?.junction, { x, y } = input.direction;
  if (!j || j.dist > 60 || (!x && !y) || !S.inControl) return null;
  const road = settings.steer === 'road';
  return heldWay(S.map, j.node, cameBy(S, j.node), j.routes.map((r) => r.edge), x, road ? y : -y, road);
}
const SLOT_DIRS: Record<Slot, Dir[]> = { [-2]: ['left'], [-1]: ['forward', 'left'], 0: ['forward'], 1: ['forward', 'right'], 2: ['right'] };
export const SLOT_NAME: Record<Slot, string> = { [-2]: 'Far left', [-1]: 'Forward left', 0: 'Straight on', 1: 'Forward right', 2: 'Far right' };
/** The keys that take a road, and where they point on the screen: degrees clockwise from up. */
export function turnKeys(S: GameStore, slot: Slot): { keys: string[]; angle: number } {
  if (settings.steer === 'road') return { keys: SLOT_DIRS[slot].map(keyName), angle: slot * 45 };
  // With keys that follow the screen the same road can be up, right or down.
  const j = S.self?.junction, look = j ? arrival(S.map, j.node, cameBy(S, j.node)) : 0, k = (((Math.round(look / (Math.PI / 4)) + slot + 2) % 8) + 8) % 8;
  return { keys: ([['forward'], ['forward', 'right'], ['right'], ['back', 'right'], ['back'], ['back', 'left'], ['left'], ['forward', 'left']] as Dir[][])[k].map(keyName), angle: k * 45 };
}

// --- Moving ---------------------------------------------------------------------------------------
export type MoveMode = 'manual' | 'assisted' | 'auto';
export const modeOf = (S: GameStore): MoveMode => (S.driven ? 'auto' : S.autoRun ? 'assisted' : 'manual');
export function setMode(S: GameStore, m: MoveMode): void {
  if (S.me === null || S.watching) return;
  if (m === 'auto') { if (!S.driven) S.send({ t: 'autopilot', on: true }); return; }
  if (S.driven) S.send({ t: 'autopilot', on: false });
  if (S.autoRun !== (m === 'assisted')) S.setAutoRun(m === 'assisted');
  // Whoever picks one of the two means it for the next race as well.
  saveSettings({ autoRun: m === 'assisted' });
}
/** The stop button: no direction, no sprint, no automatic movement of any kind. */
export function halt(S: GameStore): void {
  if (S.me === null || S.watching) return;
  input.stop();
  if (S.driven) S.send({ t: 'autopilot', on: false });
  if (S.autoRun) S.setAutoRun(false);
  if (S.detail[S.me]?.sprint) S.send({ t: 'sprint', on: false });
  S.steer(0, 0);
}
/** A direction has just been pressed, with whatever. In a skill challenge it is an answer, in a fight stepping back covers. */
export function tapDir(S: GameStore, a: Dir): void {
  if (!S.inControl) return;
  const s = S.self, k = s?.combat == null ? s?.j?.test ?? null : null, key = ({ left: 'left', right: 'right', forward: 'up', back: 'down' } as const)[a];
  if (k && TESTS[k.id].keys.includes(key)) hit(S, key);
  else if (s?.combat != null && a === 'back') S.send({ t: 'combat', act: 'defend' });
}
export const doSprint = (S: GameStore, on: boolean): void => { if (S.inControl || !on) S.send({ t: 'sprint', on }); };
/** Space, in every situation. `on` is false when it is let go, which only the handbrake cares about. */
export function doJump(S: GameStore, on = true): void {
  if (!S.inControl) return;
  if (postureOf(S) === 'motor') { S.send({ t: 'brake', on }); return; }
  if (!on) return;
  if (S.self?.combat != null) { S.send({ t: 'combat', act: 'dodge' }); return; }
  const k = S.self?.j?.test;
  if (k && TESTS[k.id].keys.includes('act')) { hit(S, 'act'); return; }
  S.send({ t: 'jump', side: input.direction.x as -1 | 0 | 1 });
}
export function doAbility(S: GameStore): void {
  const d = S.me === null ? null : S.detail[S.me];
  if (!d || !S.canAct) return;
  if (S.inControl && S.self?.combat != null && S.self.special && d.ability.left > 0) S.send({ t: 'combat', act: 'special' }); else S.send({ t: 'ability' });
}
export function doInteract(S: GameStore): void { if (S.inControl && S.self?.combat != null) S.send({ t: 'combat', act: 'counter' }); else interactTarget(S)?.run(); }

/** Zoom of the camera, with the same limits as the wheel. */
export const zoomBy = (S: GameStore, k: number): void => S.ui({ zoom: Math.max(S.watching ? 0.09 : 0.35, Math.min(2, S.zoom * k)) });
export const nextRacer = (S: GameStore, step: number): void => { const n = S.order.length; S.followRacer(S.order[(S.order.indexOf(S.follow ?? S.order[0]) + step + n) % n]); };

export function useKeys(S: GameStore, pop: Popover, setPop: (p: Popover) => void, onPause: () => void): void {
  // Every direction reaches the race through here, wherever it was pressed.
  useEffect(() => {
    input.onDirection = (x, y) => { if (S.watching) { S.pan = { x, y }; if (x || y) S.ui({ follow: null, director: false, focus: null }); } else S.steer(x, y); };
    // Leaving the page, another tab, a call on the phone, a turned tablet: nobody goes on running because of a key that nobody holds.
    const drop = () => { input.clear(); if (!S.canAct) return; S.steer(0, 0); S.send({ t: 'sprint', on: false }); S.send({ t: 'brake', on: false }); }, hidden = () => { if (document.hidden) drop(); };
    window.addEventListener('blur', drop); window.addEventListener('pagehide', drop); document.addEventListener('visibilitychange', hidden); window.addEventListener('orientationchange', drop);
    return () => { input.clear(); input.onDirection = null; S.pan = { x: 0, y: 0 }; window.removeEventListener('blur', drop); window.removeEventListener('pagehide', drop); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('orientationchange', drop); };
  }, [S]);
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const window_ = (e: KeyboardEvent) => e.target instanceof HTMLElement && e.target.closest('[role=dialog]') !== null;
    const toggle = (p: GameStore['panel']) => { S.ui({ panel: S.panel === p ? null : p }); };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.code, a = actionOf(k);
      // Tab keeps its usual job inside windows, so that they can be used without a mouse.
      if (a === 'board' && (window_(e) || S.panel || S.fullMap)) return;
      if (a && (isDir(a) || a === 'jump' || a === 'board')) e.preventDefault();
      if (e.repeat) return;
      const d = S.me !== null ? S.detail[S.me] : null, s = S.self;
      if (k === 'Escape') {
        if (pop) setPop(null); else if (S.fullMap) S.ui({ fullMap: false, ping: null }); else if (S.panel) S.ui({ panel: null });
        else if (promptKind(S) === 'talk' && !s?.j?.card?.sudden) { if (s!.j!.card!.talking) S.send({ t: 'pass' }); else S.send({ t: 'talk', id: s!.j!.card!.id }); }
        else onPause();
        return;
      }
      if (k === 'Backquote') { S.ui({ devOpen: !S.devOpen }); return; }
      switch (a) {
        case 'map': S.ui({ fullMap: !S.fullMap, ping: null }); return;
        case 'inventory': case 'character': case 'help': case 'journal': toggle(a); return;
        case 'board': S.ui({ board: !S.board }); sound.tap(); return;
        case 'camera': if (S.me !== null) S.ui({ follow: S.me, focus: null, director: false }); return;
      }
      if (S.watching) {
        if (['BracketRight', 'Period', 'ArrowRight', 'BracketLeft', 'Comma', 'ArrowLeft'].includes(k)) { nextRacer(S, k === 'BracketRight' || k === 'Period' || k === 'ArrowRight' ? 1 : -1); return; }
        if (k === 'Equal' || k === 'NumpadAdd') zoomBy(S, 1.25); else if (k === 'Minus' || k === 'NumpadSubtract') zoomBy(S, 0.8);
        if (a && isDir(a)) input.key(a, true);
        if (a === 'stop') S.followRacer(S.follow ?? S.order[0]);
        if (a === 'director') S.ui({ director: !S.director });
        return;
      }
      if (a && isDir(a)) { input.key(a, true); tapDir(S, a); return; }
      if (a) input.press(a, true);
      switch (a) {
        case 'autopilot': if (d) setMode(S, S.driven ? (S.autoRun ? 'assisted' : 'manual') : 'auto'); return;
        case 'autorun': setMode(S, modeOf(S) === 'assisted' ? 'manual' : 'assisted'); sound.tap(); return;
        case 'stop': halt(S); return;
        // The AI at the wheel leaves these to the player.
        case 'ability': doAbility(S); return;
        case 'team': if (S.canAct) S.send({ t: 'coop' }); return;
      }
      if (/^Digit[1-9]$/.test(k) && (S.inControl || (S.canAct && S.phase === 'racing'))) { if (S.inControl) pressNumber(S, Number(k[5]) - 1); else S.send({ t: 'use', slot: Number(k[5]) - 1 }); return; }
      if (!S.inControl) return;
      const fighting = s?.combat != null, playing = s?.j?.test ?? null;
      if (playing && !fighting && (a === 'jump' || a === 'interact') && TESTS[playing.id].keys.includes('act')) { hit(S, 'act'); return; }
      switch (a) {
        case 'sprint': doSprint(S, true); break;
        case 'jump': doJump(S); break;
        case 'interact': doInteract(S); break;
        case 'compete': if (fighting) S.send({ t: 'combat', act: 'attack' }); else setPop(pop === 'fight' ? null : 'fight'); break;
        case 'cooperate': setPop(pop === 'coop' ? null : 'coop'); break;
        case 'rest': S.send({ t: 'rest', on: !d?.resting }); break;
        case 'vehicle': if (seated(S)) S.send({ t: 'exit' }); else if (s?.vehicles[0]) S.send({ t: 'take', id: s.vehicles[0].id }); break;
        case 'repair': S.send(d?.vehicle && (d.vehicle.fault === 'nofuel' || d.vehicle.fault === 'nobattery') ? { t: 'refuel' } : { t: 'repair' }); break;
        case 'accept': case 'decline': { const o = s?.offers.find((q) => q.to === S.me); if (o) respond(S, o, a === 'accept'); else if (a === 'accept' && seated(S)) roadTarget(S)?.run(); break; }
      }
    };
    const up = (e: KeyboardEvent) => {
      const a = actionOf(e.code); if (!a) return;
      if (isDir(a)) { input.key(a, false); return; }
      if (input.held(a)) input.press(a, false);
      if (S.watching) return;
      if (a === 'sprint' && !input.held('sprint')) doSprint(S, false);
      if (a === 'jump') S.send({ t: 'brake', on: false });
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [S, pop, setPop, onPause]);
}

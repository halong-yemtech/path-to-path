import { useEffect, useRef, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import { ITEMS } from '../../shared/data/items';
import { FAULTS, VEHICLES, type VehicleId } from '../../shared/data/vehicles';
import type { Pace } from '../../shared/sim/types';
import type { RacerDetail } from '../../shared/sim/view';
import { input, type Dir } from '../input';
import { keyName, type Action } from '../keys';
import type { GameStore } from '../session/store';
import { Badge, cx, Glyph, useGame, useSettings } from './common';
import { Social } from './Bottom';
import { combatTarget, doAbility, doInteract, doJump, doSprint, halt, interactTarget, modeOf, nextRacer, postureOf, setMode, setPace, tapDir, zoomBy, type MoveMode, type Popover, type Posture } from './controls';

/** Redraw whenever something is pressed or let go, by key or by pointer. */
export function useInput() { useSyncExternalStore(input.subscribe, input.version); return input; }

type Words = Record<Dir | 'stop', string>;
/** What the five buttons do depends on how the racer gets along. */
const WORDS: Record<Posture | 'camera', Words> = {
  foot: { forward: 'Forward', back: 'Backward', left: 'Left', right: 'Right', stop: 'Stop' },
  swim: { forward: 'Swim on', back: 'Swim back', left: 'Left', right: 'Right', stop: 'Float' },
  climb: { forward: 'Climb up', back: 'Descend', left: 'Left', right: 'Right', stop: 'Hold on' },
  cycle: { forward: 'Pedal', back: 'Brake', left: 'Steer left', right: 'Steer right', stop: 'Stop' },
  board: { forward: 'Push', back: 'Brake', left: 'Steer left', right: 'Steer right', stop: 'Stop' },
  motor: { forward: 'Accelerate', back: 'Brake', left: 'Steer left', right: 'Steer right', stop: 'Stop' },
  ride: { forward: 'Forward', back: 'Backward', left: 'Left', right: 'Right', stop: 'Stop' },
  fight: { forward: 'Approach', back: 'Retreat', left: 'Sidestep', right: 'Sidestep', stop: 'Stand' },
  camera: { forward: 'Look up', back: 'Look down', left: 'Look left', right: 'Look right', stop: 'Follow' },
};
const TURN: Record<Dir, number> = { forward: 0, right: 90, back: 180, left: 270 };
/** An arrow with a lit edge on its upper left and a shaded one below, drawn for these buttons. */
export function Arrow({ angle }: { angle: number }) {
  return <svg className="arrow" viewBox="0 0 32 32" aria-hidden style={{ transform: `rotate(${angle}deg)` }}><path className="a-d" d="M16 5.6 27 17.4a1.6 1.6 0 01-1.2 2.7h-4.6v6a1.9 1.9 0 01-1.9 1.9h-6.6a1.9 1.9 0 01-1.9-1.9v-6H6.200a1.600 1.600 0 01-1.200-2.700z" /><path className="a-l" d="M16 3.400 27 15.200a1.600 1.600 0 01-1.200 2.700h-4.600v6a1.900 1.900 0 01-1.900 1.900h-6.600a1.900 1.900 0 01-1.900-1.900v-6H6.200a1.600 1.600 0 01-1.200-2.700z" /></svg>;
}

/** Shortest time a direction counts, so that a quick tap is a small step and never nothing. */
const TAP = 90;
/**
 * The five buttons. One surface takes all pointers, so a finger can slide from one direction to the next, two fingers can
 * hold two of them, and the corners between the arrows are the diagonals.
 */
function DPad({ words, onStop, onPress }: { words: Words; onStop: () => void; onPress?: (d: Dir) => void }) {
  const held = useInput(), box = useRef<HTMLDivElement>(null), on = useRef(new Map<number, { x: number; y: number; at: number; key: number }>()), count = useRef(1);
  useEffect(() => () => { for (const p of on.current.values()) input.lift(p.key); }, []);
  const zone = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(), u = ((e.clientX - b.left) / b.width) * 3, v = ((e.clientY - b.top) / b.height) * 3; return { x: u < 1 ? -1 : u > 2 ? 1 : 0, y: v < 1 ? 1 : v > 2 ? -1 : 0 }; };
  const fresh = (z: { x: number; y: number }, was: { x: number; y: number }) => { if (z.x && z.x !== was.x) onPress?.(z.x > 0 ? 'right' : 'left'); if (z.y && z.y !== was.y) onPress?.(z.y > 0 ? 'forward' : 'back'); };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const z = zone(e), key = count.current++;
    try { box.current!.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already: its end is still reported */ }
    on.current.set(e.pointerId, { ...z, at: performance.now(), key });
    if (!z.x && !z.y) onStop();
    input.point(key, z.x, z.y); fresh(z, { x: 0, y: 0 });
  };
  const move = (e: PointerEvent) => {
    const p = on.current.get(e.pointerId); if (!p) return;
    // A mouse button that was let go outside the window is not reported by every browser.
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { end(e); return; }
    const z = zone(e); if (z.x === p.x && z.y === p.y) return;
    fresh(z, p); p.x = z.x; p.y = z.y; input.point(p.key, z.x, z.y);
  };
  const end = (e: PointerEvent) => {
    const p = on.current.get(e.pointerId); if (!p) return;
    on.current.delete(e.pointerId);
    const left = TAP - (performance.now() - p.at);
    if (left > 0) setTimeout(() => input.lift(p.key), left); else input.lift(p.key);
  };
  const { x, y } = held.direction, key = (a: Action) => keyName(a), button = (d: Dir) => {
    const lit = held.held(d);
    return <button key={d} type="button" tabIndex={-1} className={cx('dp', `dp-${d}`, lit && 'on')} data-dir={d} aria-pressed={lit} aria-label={`${words[d]}, key ${key(d)}`}><Arrow angle={TURN[d]} /><b>{words[d]}</b><kbd>{key(d)}</kbd></button>;
  };
  return (
    <div ref={box} className="dpad" data-testid="dpad" data-snd-quiet="" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      {([[-1, 1], [1, 1], [-1, -1], [1, -1]] as const).map(([cx_, cy]) => <i key={`${cx_}${cy}`} className={cx('dp-c', x === cx_ && y === cy && 'on')} style={{ gridColumn: cx_ < 0 ? 1 : 3, gridRow: cy > 0 ? 1 : 3 }} aria-hidden><Arrow angle={cy > 0 ? cx_ * 45 : cx_ * 135} /></i>)}
      {button('forward')}{button('left')}
      <button type="button" tabIndex={-1} className={cx('dp dp-stop', held.held('stop') && 'on')} data-dir="stop" aria-label={`${words.stop}, key ${key('stop')}`}><i className="dot" /><b>{words.stop}</b><kbd>{key('stop')}</kbd></button>
      {button('right')}{button('back')}
    </div>
  );
}

/** One round button beside the pad. The ring around it runs out while the action recovers. */
function Knob({ a, glyph, label, on, hot, disabled, left = 0, onDown, onUp, title }: { a: Action; glyph: string; label: string; on?: boolean; hot?: boolean; disabled?: boolean; left?: number; onDown: () => void; onUp?: () => void; title?: string }) {
  const held = useInput(), down = useRef(false), full = useRef(0), k = keyName(a);
  full.current = left <= 0 ? 0 : Math.max(full.current, left);
  const press = () => { if (down.current) return; down.current = true; input.press(a, true); onDown(); };
  const release = () => { if (!down.current) return; down.current = false; input.press(a, false); onUp?.(); };
  const off = useRef(release); off.current = release;
  // A button that is switched off or taken away while it is held lets go by itself.
  useEffect(() => { if (disabled) off.current(); }, [disabled]);
  useEffect(() => () => off.current(), []);
  return (
    <button type="button" className={cx('knob', on && 'on', hot && !disabled && 'hot', held.held(a) && 'press')} data-act={a} disabled={disabled} aria-pressed={on} title={title ?? `${label} (${k})`}
      onPointerDown={(e) => { if (e.button !== 0) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone already */ } press(); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()} onClick={(e) => { if (e.detail === 0) { press(); release(); } }}>
      <span className="knob-i"><Glyph name={glyph} size={22} />{left > 0 && <svg className="ring" viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="19.500" pathLength="1" style={{ strokeDashoffset: 1 - left / full.current }} /></svg>}{left > 0 && <em>{left < 10 && left % 1 ? left.toFixed(1) : Math.ceil(left)}</em>}</span>
      <b>{label}</b>{k && <kbd>{k}</kbd>}
    </button>
  );
}
/** The smaller buttons in the last row. */
function Small({ a, glyph, label, title, on, hot, disabled, left, onClick, children }: { a?: Action; glyph: string; label: string; title?: string; on?: boolean; hot?: boolean; disabled?: boolean; left?: number; onClick: () => void; children?: ReactNode }) {
  const held = useInput(), k = a ? keyName(a) : '';
  return <button type="button" className={cx('small', on && 'on', hot && !disabled && 'hot', a && held.held(a) && 'press')} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={`${title ?? label}${k ? ` (${k})` : ''}`}><Glyph name={glyph} size={17} /><b>{label}</b>{k && <kbd>{k}</kbd>}{left ? <em>{Math.ceil(left)}</em> : null}{children}</button>;
}

const MODES: [MoveMode, string, string][] = [['manual', 'Manual', 'You run only while you hold a direction'], ['assisted', 'Assisted', 'Your racer follows the road, you steer and choose the way'], ['auto', 'Auto', 'The AI steers and decides. Any direction gives you back control']];
const PACES: [Pace, string][] = [[1, 'Walk'], [2, 'Run'], [3, 'Fast']];

/** Lower right: everything that moves the racer, and everything they can do right now. */
export function MovePad({ pop, setPop }: { pop: Popover; setPop: (p: Popover) => void }) {
  const S = useGame('detail', 'self', 'ui', 'fast');
  useSettings();
  const d = S.detail[S.me!], s = S.self, busy = s?.combat != null || !!s?.building;
  // Choosing a rival makes no sense in the middle of a fight or a shop.
  useEffect(() => { if (busy) setPop(null); }, [busy, setPop]);
  // Whatever opens over the pad takes the fingers off it.
  useEffect(() => { input.dropPointers(); }, [S.panel, S.fullMap, S.driven]);
  if (!d) return null;
  const c = CHARACTERS[S.me!], go = S.inControl && S.phase === 'racing', may = S.canAct && S.phase === 'racing', posture = postureOf(S), mode = modeOf(S), it = interactTarget(S), fight = posture === 'fight', wheel = posture === 'motor', near = s?.near ?? [], canFight = combatTarget(S) !== null;
  const hurdle = go && (s?.j?.hurdle ?? -1) >= 0 && s!.j!.hurdle < 9, veh = d.vehicle, refuel = veh && (veh.fault === 'nofuel' || veh.fault === 'nobattery'), best = d.inv.findIndex((q, i) => ITEMS[q.item].kind === 'consumable' && !d.cds[q.item] && !s?.j?.blocks[i]);
  const row = S.latest[S.me!], tired = !!row && row[9] < 4, hop = s?.j?.hop ?? 0, side = input.direction.x !== 0;
  return (
    <section className={cx('panel acts pad', `m-${mode}`)} aria-label="Movement and actions" data-testid="pad" data-posture={posture} data-mode={mode}>
      {pop && go && <Social pop={pop} close={() => setPop(null)} />}
      {veh && d.ride === null && <Dash S={S} v={veh} />}
      <div className="modes" role="radiogroup" aria-label="Who moves your racer" data-snd="ui/switch">{MODES.map(([m, l, t]) => <button key={m} type="button" role="radio" aria-checked={mode === m} className={cx(mode === m && 'on')} disabled={d.finish !== null} onMouseDown={(e) => e.preventDefault()} onClick={() => setMode(S, m)} title={m === 'auto' ? `${t} (${keyName('autopilot')})` : `${t} (${keyName('autorun')})`}>{l}</button>)}</div>
      <div className="pace" role="group" aria-label="Pace">{PACES.map(([p, l]) => <button key={p} type="button" className={cx(d.pace === p && !d.resting && 'on')} disabled={!go} onMouseDown={(e) => e.preventDefault()} onClick={() => setPace(S, p)}>{l}</button>)}</div>
      <DPad words={WORDS[posture]} onStop={() => halt(S)} onPress={(q) => tapDir(S, q)} />
      <div className="knobs">
        <Knob a="sprint" glyph="sprinting" label={posture === 'swim' ? 'Swim fast' : posture === 'cycle' ? 'Pedal fast' : 'Sprint'} on={d.sprint} disabled={!S.inControl || wheel || posture === 'ride' || fight} onDown={() => doSprint(S, true)} onUp={() => { if (!input.held('sprint')) doSprint(S, false); }} title={tired ? 'Out of breath' : undefined} />
        <Knob a="jump" glyph={wheel ? 'handbrake' : posture === 'climb' ? 'climbing' : 'jumping'} label={wheel ? 'Handbrake' : posture === 'climb' ? 'Reach' : fight || side ? 'Dodge' : 'Jump'} disabled={!go || posture === 'swim' || posture === 'ride' || (posture === 'foot' && s?.junction?.here)} hot={hurdle} left={go && !wheel && !fight ? hop : 0} onDown={() => doJump(S)} onUp={() => { if (wheel) S.send({ t: 'brake', on: false }); }} />
        <Knob a="interact" glyph={fight ? 'swap' : it?.label === 'Get out' ? 'exit' : 'interact'} label={fight ? 'Counter' : it?.label ?? 'Interact'} disabled={!go || (!it && !fight)} hot={!!it && it.label !== 'Get out'} onDown={() => doInteract(S)} />
        <Knob a="ability" glyph="special" label={fight && s?.special && d.ability.left > 0 ? 'Special move' : c.ability.name} disabled={!may || (d.ability.left > 0 && !(fight && s?.special))} hot={may && d.ability.left <= 0} left={d.ability.left} onDown={() => doAbility(S)} />
        <Knob a="compete" glyph="fighting" label={fight ? 'Attack' : 'Combat'} on={pop === 'fight'} disabled={!go || (!fight && !canFight && !near.length)} hot={canFight || fight} left={fight || !near.length ? 0 : s?.challengeLeft ?? 0} onDown={() => { if (fight) S.send({ t: 'combat', act: 'attack' }); else setPop(pop === 'fight' ? null : 'fight'); }} />
        <Knob a="autorun" glyph="trail" label="Auto-run" on={mode === 'assisted'} disabled={d.finish !== null} onDown={() => setMode(S, mode === 'assisted' ? 'manual' : 'assisted')} title={`Follow the road by itself: ${mode === 'assisted' ? 'on' : 'off'} (${keyName('autorun')})`} />
      </div>
      <div className="more">
        <Small a="rest" glyph="resting" label={d.resting ? 'Get up' : 'Rest'} on={d.resting} disabled={!go} hot={!!row && row[8] < 25} onClick={() => S.send({ t: 'rest', on: !d.resting })} />
        <Small a="cooperate" glyph="handshake" label="Team up" title="Cooperate with racers near you" on={pop === 'coop'} disabled={!go || (!near.length && !d.allies.length)} hot={near.length > 0} onClick={() => setPop(pop === 'coop' ? null : 'coop')} />
        <Small a="team" glyph="users" label="Team skill" title={c.coop.name} disabled={!may || d.coop.left > 0} left={d.coop.left} onClick={() => S.send({ t: 'coop' })} />
        <Small a="vehicle" glyph="boarding" label={s?.vehicles[0] ? VEHICLES[s.vehicles[0].type].name.split(' ').at(-1)! : 'Get in'} title={s?.vehicles[0] ? `Take the ${VEHICLES[s.vehicles[0].type].name.toLowerCase()}` : 'Get into a vehicle beside you'} disabled={!go || !!veh || d.ride !== null || !s?.vehicles.length} hot={!!s?.vehicles.length && !veh} onClick={() => S.send({ t: 'take', id: s!.vehicles[0].id })} />
        <Small a="repair" glyph="repairing" label={refuel ? 'Refill' : s?.repair ? `Fix ${s.repair.chance}%` : 'Repair'} title={refuel ? 'Refill the vehicle' : 'Repair the vehicle'} disabled={!go || (!s?.repair && !refuel)} hot={!!veh?.fault} onClick={() => S.send(refuel ? { t: 'refuel' } : { t: 'repair' })} />
        <Small glyph="gift" label="Use item" title={best >= 0 ? `Use ${ITEMS[d.inv[best].item].name.toLowerCase()}` : 'Nothing to use'} disabled={!may || best < 0} onClick={() => S.send({ t: 'use', slot: best })} />
      </div>
    </section>
  );
}

/** Gear for a speed. Every vehicle changes gear by itself, a little later upwards than downwards. */
export function gearAt(type: VehicleId, v: number, back: boolean, was = 0): number {
  const D = VEHICLES[type]; if (back) return -1; if (v < 0.4) return 0;
  const k = (Math.min(0.999, v / D.maxSpeed) * D.gears), g = Math.floor(k) + 1;
  return g < was && k > was - 1 - 0.18 ? was : g;
}
/** Speed, gear, fuel and condition while at the wheel. The needle follows every picture and not only every message. */
function Dash({ S, v }: { S: GameStore; v: NonNullable<RacerDetail['vehicle']> }) {
  const needle = useRef<SVGPathElement>(null), num = useRef<HTMLElement>(null), gear = useRef<HTMLElement>(null), D = VEHICLES[v.type], motor = D.kind === 'motor', max = Math.max(D.maxSpeed, v.topSpeed);
  useEffect(() => {
    let id = 0, g = 0, shown = '';
    const go = () => {
      id = requestAnimationFrame(go);
      const r = S.rows[S.me!]; if (!r || !needle.current) return;
      const back = motor && r.speed > 0.3 && S.forecast.reversing; g = gearAt(v.type, r.speed, back, g);
      const text = `${Math.round(r.speed * 3.6)}|${g}`; needle.current.style.transform = `rotate(${-120 + Math.min(1, r.speed / max) * 240}deg)`;
      if (text === shown) return; shown = text; num.current!.textContent = String(Math.round(r.speed * 3.6)); if (gear.current) gear.current.textContent = g < 0 ? 'R' : g ? String(g) : 'N';
    };
    go(); return () => cancelAnimationFrame(id);
  }, [S, v.type, max, motor]);
  const cond = v.dur / v.maxDur, bad = v.fault ? FAULTS[v.fault].name : cond < 0.25 || v.risk > 0.05 ? 'Failing' : cond < 0.55 ? 'Worn' : 'Good', tone = v.fault || cond < 0.25 ? 'low' : cond < 0.55 ? 'mid' : 'good';
  return (
    <div className="dash" data-testid="dash" aria-label={`${D.name}: speed, fuel and condition`}>
      <svg viewBox="0 0 60 50" className="dial" aria-hidden><path d="M12.300 43.700A24 24 0 1147.700 43.700" className="d-b" /><path d="M43 11.500A24 24 0 0147.700 43.700" className="d-r" />{Array.from({ length: 9 }, (_, i) => <path key={i} d="M30 4.500v4" style={{ transform: `rotate(${-120 + i * 30}deg)` }} className="d-t" />)}<path ref={needle} d="M28.700 30l1.300-19 1.300 19z" className="d-n" /><circle cx="30" cy="27" r="3.200" className="d-h" /></svg>
      <span className="d-v"><b ref={num}>0</b><small>km/h</small></span>
      {D.gears > 1 && <span className="d-g" title="Gear"><b ref={gear}>N</b><small>gear</small></span>}
      <div className="d-m">
        {D.energy !== 'none' && <Meter glyph={D.energy === 'fuel' ? 'fuel' : 'battery'} label={D.energy === 'fuel' ? 'Fuel' : 'Battery'} k={v.fuel} tone={v.fuel < 0.15 ? 'low' : v.fuel < 0.35 ? 'mid' : 'good'} />}
        <Meter glyph="balance" label="Durability" k={cond} tone={tone} />
      </div>
      <span className={cx('d-e', tone)} title={motor ? 'Condition of the engine' : 'Condition'}><Glyph name="repairing" size={15} /><b>{bad}</b><small>{motor ? 'engine' : 'frame'}</small></span>
    </div>
  );
}
const Meter = ({ glyph, label, k, tone }: { glyph: string; label: string; k: number; tone: string }) => <span className="d-bar" role="meter" aria-label={label} aria-valuenow={Math.round(k * 100)} aria-valuemin={0} aria-valuemax={100} title={`${label} ${Math.round(k * 100)}%`}><Glyph name={glyph} size={13} /><span className={cx('bar', tone)}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, k))})` }} /></span></span>;

/** Lower right for observers: the same pad moves the camera. Nothing on it can reach a racer. */
export function CameraPad({ reason }: { reason: string }) {
  const S = useGame('fast', 'ui'), who = S.follow;
  useSettings();
  return (
    <section className="panel acts pad cam" aria-label="Camera controls" data-testid="camera-pad">
      <div className="obs-now">{who !== null ? <><Badge id={who} size={32} /><div><b>{S.detail[who]?.name}</b><small>{S.director ? reason || 'Director' : 'Following'}</small></div></> : <><Glyph name="camera" size={24} /><div><b>Free camera</b><small>Hold a direction, or drag the island</small></div></>}</div>
      <DPad words={WORDS.camera} onStop={() => S.followRacer(S.follow ?? S.order[0])} />
      <div className="knobs">
        <Cam glyph="plus" label="Zoom in" k="+" onClick={() => zoomBy(S, 1.25)} /><Cam glyph="minus" label="Zoom out" k="−" onClick={() => zoomBy(S, 0.8)} />
        <Cam glyph="up" label="Ahead" k="←" onClick={() => nextRacer(S, -1)} /><Cam glyph="down" label="Behind" k="→" onClick={() => nextRacer(S, 1)} />
        <Cam glyph="camera" label="Director" k={keyName('director')} on={S.director} onClick={() => S.ui({ director: !S.director, focus: null, ...(S.director ? {} : { follow: S.follow ?? S.order[0] }) })} /><Cam glyph="mapicon" label="Full map" k={keyName('map')} onClick={() => S.ui({ fullMap: true })} />
      </div>
      <div className="more">
        <Small glyph="person" label="Status" disabled={who === null} onClick={() => S.ui({ selected: who, panel: 'status' })} />
        <Small glyph="compare" label="Compare" on={S.panel === 'compare'} onClick={() => S.ui({ panel: S.panel === 'compare' ? null : 'compare', compare: S.compare.length ? S.compare : S.order.slice(0, 3) })} />
        <Small glyph="expand" label="Free view" on={who === null} onClick={() => S.ui({ follow: null, director: false })} />
        {S.phase === 'finished' && <Small glyph="reward" label="Results" hot onClick={() => S.ui({ panel: 'results' })} />}
      </div>
    </section>
  );
}
const Cam = ({ glyph, label, k, on, onClick }: { glyph: string; label: string; k: string; on?: boolean; onClick: () => void }) => <button type="button" className={cx('knob', on && 'on')} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={`${label} (${k})`}><span className="knob-i"><Glyph name={glyph} size={22} /></span><b>{label}</b><kbd>{k}</kbd></button>;

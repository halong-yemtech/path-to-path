import { useEffect, useReducer, useRef, type CSSProperties } from 'react';
import { HAZARDS, TESTS, type Key } from '../../../shared/data/challenges';
import type { TestView } from '../../../shared/sim/journey/view';
import { sound } from '../../audio';
import { keyName } from '../../keys';
import type { GameStore } from '../../session/store';
import { cx, Glyph, useGame, useSettings } from '../common';
import { input } from '../../input';
import { hit } from '../controls';

const ARROW: Record<Key, string> = { left: '←', right: '→', up: '↑', down: '↓', act: '●' };
/** Seconds a beat travels before it reaches the line. */
const TRAVEL = 1.9;

/** Redraw on every picture while something has to be hit at the right moment. */
function useFrames(on: boolean): void {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    let id = requestAnimationFrame(function go() { tick(); id = requestAnimationFrame(go); });
    return () => cancelAnimationFrame(id);
  }, [on]);
}

/** A test of skill. Big, readable from the corner of an eye, and playable with keys, mouse or thumbs. */
export function Challenge() {
  const S = useGame('self');
  const k = S.inControl ? S.self?.j?.test ?? null : null;
  useFrames(k !== null);
  useSettings();
  // Every new hit or miss is heard as well as seen.
  const heard = useRef({ from: -1, hits: 0, misses: 0, score: 0, id: '' as string, hazard: '' });
  const hits = k ? k.beats.filter((b) => b[2] > 0).length + (TESTS[k.id].mode === 'order' ? k.idx : 0) : 0, misses = k ? k.beats.filter((b) => b[2] < 0).length : 0;
  useEffect(() => {
    const h = heard.current;
    if (!k) { if (h.from >= 0) { if (h.score >= 0.85) sound.play('ui/hit-perfect'); h.from = -1; } return; }
    if (h.from !== k.from) { h.from = k.from; h.hits = 0; h.misses = 0; }
    if (misses > h.misses) sound.play('ui/hit-miss'); else if (hits > h.hits) sound.play('ui/hit-good');
    h.hits = hits; h.misses = misses; h.score = k.score;
  }, [k, hits, misses]);
  if (!k) return null;
  const d = TESTS[k.id], hazard = HAZARDS.find((q) => q.id === k.hazard), now = S.now(), bonus = k.why === 'repair' || k.why === 'obstacle';
  return (
    <div className={cx('jn-test', k.why === 'hazard' && 'hazard', `m-${d.mode}`)} data-testid="challenge" data-test={k.id} role="group" aria-label={d.name}>
      <header><b>{hazard?.say ?? d.name}</b><span>{bonus ? `${d.help} Optional: it raises your chance.` : d.help}</span></header>
      {d.mode === 'beats' && <Beats k={k} now={now} />}
      {d.mode === 'order' && <Order k={k} now={now} />}
      {d.mode === 'hold' && <Hold k={k} now={now} />}
      {d.mode === 'lanes' && <Lanes k={k} now={now} />}
      {d.mode === 'mash' && <Mash k={k} now={now} />}
      <Pads S={S} k={k} />
    </div>
  );
}
const KEY_ACTION: Record<Key, Parameters<typeof keyName>[0]> = { left: 'left', right: 'right', up: 'forward', down: 'back', act: 'jump' };
/** Pointers on these buttons are kept apart from those on the pad. */
const TOUCH = 1e6;
function Pads({ S, k }: { S: GameStore; k: TestView }) {
  const d = TESTS[k.id], hold = d.mode === 'hold', order: Key[] = ['left', 'down', 'act', 'up', 'right'];
  // The challenge can end while a finger is still on the button.
  useEffect(() => () => input.dropPointers(), []);
  const next = d.mode === 'beats' ? k.beats.find((b) => b[2] === 0)?.[1] : null;
  return (
    <div className="jn-pads">{order.filter((q) => d.keys.includes(q)).map((q) => (
      <button key={q} className={cx('btn', next === q && 'hot')} onPointerDown={(e) => { e.preventDefault(); if (hold) { e.currentTarget.setPointerCapture(e.pointerId); input.point(TOUCH + e.pointerId, q === 'left' ? -1 : 1, 0); } else hit(S, q); }} onPointerUp={(e) => input.lift(TOUCH + e.pointerId)} onPointerCancel={(e) => input.lift(TOUCH + e.pointerId)} onLostPointerCapture={(e) => input.lift(TOUCH + e.pointerId)}>
        <i>{ARROW[q]}</i>{d.words?.[q] ?? ''}<kbd>{keyName(KEY_ACTION[q])}</kbd>
      </button>))}</div>
  );
}
function Beats({ k, now }: { k: TestView; now: number }) {
  const single = k.beats.length === 1, half = (k.window / TRAVEL) * 78;
  return (
    <div className="jn-lane" aria-hidden>
      <span className="zone" style={{ left: `${18 - Math.min(16, half)}%`, width: `${Math.min(16, half) + half}%` }}><i /></span>
      {k.beats.map(([at, key, got], i) => {
        const x = 18 + ((at - now) / TRAVEL) * 78;
        if (x > 104 || (got === 0 ? x < 0 : x < 6)) return null;
        return <b key={i} className={cx('beat', got > 0 && 'hit', got < 0 && 'lost', single && 'big')} style={{ left: `${got !== 0 ? 18 : x}%` }}>{ARROW[key]}</b>;
      })}
    </div>
  );
}
function Order({ k, now }: { k: TestView; now: number }) {
  const show = now < k.showEnd, d = TESTS[k.id], gap = k.beats.length > 1 ? k.beats[1][0] - k.beats[0][0] : 0.6;
  const lit = show ? k.beats.findIndex((b) => now >= b[0] && now < b[0] + gap * 0.82) : -1;
  return (
    <div className="jn-order">
      <div className="jn-seq">{k.beats.map(([, key], i) => <span key={i} className={cx(i === lit && 'lit', !show && i < k.idx && 'done', !show && i === k.idx && 'next')}>{i === lit || (!show && i < k.idx) ? <><i>{ARROW[key]}</i><small>{d.words?.[key]}</small></> : '?'}</span>)}</div>
      <span className="bar task"><i style={{ transform: `scaleX(${show ? 1 : Math.max(0, (k.end - now) / (k.end - k.showEnd))})` }} /></span>
      <em>{show ? 'Watch closely' : 'Your turn'}</em>
    </div>
  );
}
function Hold({ k, now }: { k: TestView; now: number }) {
  return (
    <div className="jn-hold">
      <div className="jn-arc"><i className={cx(Math.abs(k.tilt) > 0.6 && 'low')} style={{ transform: `rotate(${k.tilt * 62}deg)` }} /></div>
      <span className="bar task"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, (now - k.from) / (k.end - k.from)))})` }} /></span>
    </div>
  );
}
function Lanes({ k, now }: { k: TestView; now: number }) {
  return (
    <div className="jn-road" aria-hidden>
      {k.rows.map((row, i) => { const y = 78 - ((k.beats[i][0] - now) / 2.4) * 78; return y < -14 || y > 92 ? null : <div key={i} className={cx('row', k.beats[i][2] > 0 && 'ok', k.beats[i][2] < 0 && 'bad')} style={{ top: `${y}%` }}>{[0, 1, 2].map((l) => <span key={l} className={row & (1 << l) ? 'free' : 'full'} />)}</div>; })}
      <b className="me" style={{ left: `${(k.lane + 1) * 33.33 + 16.66}%` } as CSSProperties} />
    </div>
  );
}
function Mash({ k, now }: { k: TestView; now: number }) {
  const wait = k.pause && now >= k.pause[0] && now <= k.pause[1], early = now < k.from + TESTS[k.id].lead;
  return (
    <div className="jn-mash">
      <span className="jn-gauge"><i style={{ transform: `scaleX(${Math.min(1, k.presses / (k.need * 1.25))})` }} /><u style={{ left: `${(0.625 / 1.25) * 100}%` }} title="Enough" /></span>
      <b className={cx(wait && 'down')}>{early ? 'Get ready' : wait ? 'Swallow! Do not press' : `${Math.max(0, k.end - now).toFixed(1)} s`}</b>
    </div>
  );
}

/** In a fight the next exchange approaches: acting right on the beat hits harder. */
export function CombatBeat() {
  const S = useGame('self', 'fast');
  const id = S.inControl ? S.self?.combat ?? null : null, c = id === null ? undefined : S.combats.find((q) => q.id === id);
  useFrames(!!c);
  const { ease } = useSettings();
  if (!c || ease === 'choice') return null;
  const left = Math.max(0, c.next - (S.now() - S.t)), zone = ease === 'relaxed' ? 0.6 : 0.42, span = 2.6;
  return <div className={cx('jn-beat', left < zone && 'now')} aria-hidden><i className="z" style={{ width: `${(zone / span) * 100}%` }} /><b style={{ left: `${Math.min(1, left / span) * 100}%` }} /><span>{left < zone ? 'Now!' : 'Strike on the beat'}</span></div>;
}

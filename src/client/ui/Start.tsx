import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import type { RacerDetail } from '../../shared/sim/view';
import type { WorldScene } from '../game/WorldScene';
import { keyName, type Action } from '../keys';
import type { GameStore } from '../session/store';
import { input } from '../input';
import { saveSettings, settings } from '../settings';
import { Bib, cx, Glyph, metres, useGame, useSettings } from './common';
import { promptKind } from './controls';
import { Figure } from './Figure';

const touch = (): boolean => window.matchMedia('(pointer: coarse)').matches;
/** The key that does something, or on a touch screen the button with that name. */
const Press = ({ a, name }: { a: Action; name: string }) => (touch() || !keyName(a) ? <b className="press">{name}</b> : <kbd>{keyName(a)}</kbd>);

interface Tip { id: string; glyph: string; title: string; text: ReactNode }
/** What a new player has to know to keep up. After the first race one of these is enough. */
function tips(me: number): Tip[] {
  const c = CHARACTERS[me];
  return [
    { id: 'sprint', glyph: 'sprinting', title: 'Sprint off the line', text: <>Hold <Press a="sprint" name="Sprint" /> from the countdown on. Everybody does. Let go before you are out of breath.</> },
    { id: 'road', glyph: 'choosing', title: 'Pick your road early', text: <>After half a minute Five Ways splits the field. While you run, {touch() ? 'hold a direction or tap a road' : <>hold the direction on its card, or press <kbd>1</kbd> to <kbd>5</kbd></>}. One card says which is fastest for you.</> },
    { id: 'ability', glyph: 'special', title: c.ability.name, text: <><Press a="ability" name={c.ability.name} /> {c.ability.desc}</> },
    { id: 'pace', glyph: 'running', title: 'Fast while you are fresh', text: 'Fast costs more energy than Run. Use it early, and go back to Run when your energy drops below 80.' },
    { id: 'allies', glyph: 'handshake', title: 'Find allies', text: <><Press a="cooperate" name="Cooperate" /> when somebody runs beside you. Allies open obstacles faster and share rides.</> },
  ];
}

/**
 * Covers the island until it is painted. The clock stands still behind it, so nobody loses a second of the race to loading,
 * and a new player reads here what used to be shown over a race that was already running.
 */
export function StartScreen({ scene, online }: { scene: WorldScene | null; online: boolean }) {
  const S = useGame('fast', 'ui', 'detail');
  const first = useRef(S.me !== null && !settings.seenHelp).current, pick = useRef(Math.random()).current;
  const [painted, setPainted] = useState(false), [agreed, setAgreed] = useState(!first || online), [gone, setGone] = useState(S.phase !== 'countdown');
  // If no picture ever comes, the race begins after twelve seconds all the same.
  // Painted is not enough: the first pictures after it still stutter. A handful of quick ones in a row means that the race can be seen.
  useEffect(() => {
    if (painted) return;
    let id = 0, calm = 0, last = performance.now(), since = 0; const from = last;
    const look = (): void => {
      const now = performance.now(), gap = now - last; last = now;
      if (scene?.painted && !since) since = now;
      calm = since && gap < 75 ? calm + 1 : 0;
      if (calm >= 5 || (since && now - since > 1500) || now - from > 12000) setPainted(true); else id = requestAnimationFrame(look);
    };
    id = requestAnimationFrame(look);
    return () => cancelAnimationFrame(id);
  }, [scene, painted]);
  const ready = painted && agreed, open = ready && !S.waiting, over = S.phase !== 'countdown';
  useEffect(() => { if (!ready) return; if (S.me !== null) saveSettings({ seenHelp: true }); S.session?.dev?.setHeld(false); S.session?.here?.(); }, [ready, S]);
  useEffect(() => { if (over) { setGone(true); return; } if (!open) return; const t = setTimeout(() => setGone(true), 380); return () => clearTimeout(t); }, [open, over]);
  const ask = !gone && !agreed;
  useEffect(() => {
    if (!ask) return;
    const key = (e: KeyboardEvent) => { if (e.code !== 'Enter' && e.code !== 'Space') return; e.preventDefault(); e.stopPropagation(); setAgreed(true); };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [ask]);
  if (gone) return null;
  const me = S.me, c = me === null ? null : CHARACTERS[me], all = me === null ? [] : tips(me), list = first ? all.slice(0, 3) : all.slice(Math.floor(pick * all.length)).slice(0, 1);
  const state = !painted ? 'Painting the island' : S.waiting && agreed ? online ? 'Waiting for the others' : 'Ready' : '';
  return (
    <div className={cx('start', open && 'off')} data-testid="start">
      <section className="panel start-c" aria-label="At the starting line">
        <header>
          {c && <Figure id={me!} pose="idle" />}
          <div><h2>{c ? <><Bib id={me!} />{S.detail[me!]?.name ?? c.name}</> : 'Fifteen AI racers'}</h2>
            <p className="pi-t">{c ? c.title : 'You have the cameras'}</p>
            <p>Dawn Avenue, Port Dawn. {metres(S.latest[me ?? 0]?.[13] ?? 0)} to the Golden Lighthouse.</p></div>
        </header>
        {c ? <ul>{list.map((t) => <li key={t.id}><Glyph name={t.glyph} size={24} /><div><b>{t.title}</b><p>{t.text}</p></div></li>)}</ul>
          : <ul><li><Glyph name="camera" size={24} /><div><b>Follow anyone</b><p>Click a racer on the island, on the map or in the leaderboard. The director looks for the action until you do.</p></div></li></ul>}
        <footer>{ask ? <button className="btn hot big" autoFocus onClick={() => setAgreed(true)}>I'm ready</button> : <span className="start-w" role="status">{state && <><i />{state}</>}</span>}</footer>
      </section>
    </div>
  );
}

/** Three, two, one. It stays hidden while the start is still waiting for somebody. */
export function Countdown() {
  const S = useGame('fast', 'ui');
  const [go, setGo] = useState(false), n = Math.ceil(-S.t);
  useEffect(() => { if (S.phase !== 'racing' || S.t > 1.5) return; setGo(true); const t = setTimeout(() => setGo(false), 1100); return () => clearTimeout(t); }, [S.phase]);
  if (S.phase === 'countdown') return S.waiting ? null : <div className="count" aria-live="assertive"><b key={n}>{n > 3 ? 'Ready' : Math.max(1, n)}</b></div>;
  return go ? <div className="count go"><b>Go!</b></div> : null;
}

interface Now { S: GameStore; d: RacerDetail; wind: number; energy: number; foot: boolean; free: boolean }
interface Lesson { id: string; when: (n: Now) => boolean; known?: (n: Now) => boolean; text: () => ReactNode }
/** Each is shown at the moment it helps, and never again once the player has done it. The most urgent stands first. */
const LESSONS: Lesson[] = [
  { id: 'sprint', when: (n) => n.foot && n.free && !n.d.sprint && n.wind > 60 && n.energy > 55 && n.S.t < 90, known: (n) => n.d.sprint && n.S.phase === 'racing', text: () => <>Hold <Press a="sprint" name="Sprint" /> to sprint. Everybody does at the start.</> },
  { id: 'move', when: (n) => n.free && n.S.t > 5 && n.S.t < 90 && n.S.self?.junction == null, known: () => input.direction.x !== 0, text: () => <>{touch() ? 'Hold LEFT or RIGHT on the pad' : <>Hold <Press a="left" name="Left" /> or <Press a="right" name="Right" /></>} to steer. {settings.autoRun ? 'Your racer follows the road by itself.' : 'Nobody runs for you in Manual.'}</> },
  { id: 'breath', when: (n) => n.d.sprint && n.wind < 14 && n.S.phase === 'racing', text: () => <>Out of breath. Let go, and your stamina comes back.</> },
  { id: 'road', when: ({ S }) => { const j = S.self?.junction; return !!j?.here && j.chosen === null && j.waited > 1.5; }, known: ({ S }) => { const j = S.self?.junction; return !!j && !j.here && j.chosen !== null; }, text: () => <>The others choose while they run. {touch() ? 'Hold a direction or tap a road.' : <>Hold the direction on its card, or press <kbd>1</kbd> to <kbd>5</kbd>.</>}</> },
  { id: 'fast', when: (n) => n.foot && n.free && n.S.t > 14 && n.d.pace === 2 && !n.d.sprint && n.energy > 84, known: (n) => n.d.pace === 3, text: () => <>Choose <b className="press">Fast</b> while you are fresh. It costs more energy than Run.</> },
  { id: 'ability', when: (n) => n.free && n.foot && n.S.t > 25 && n.d.ability.left <= 0, known: (n) => n.d.ability.left > 0, text: () => <><Press a="ability" name="Special ability" /> Your special ability is ready.</> },
];
/** Longest a hint stays in one race. Whoever ignores it that long does not want it. */
const STAY = 14000;
export function Coach() {
  const S = useGame('fast', 'detail', 'self');
  useSettings();
  const seen = useRef(new Map<string, number>()), last = useRef({ id: '', at: 0 });
  const d = S.me === null ? null : S.detail[S.me], row = S.me === null ? null : S.latest[S.me];
  const now: Now | null = d && row && S.inControl && !S.waiting && S.phase !== 'finished' ? { S, d, wind: row[9], energy: row[8], foot: !d.vehicle && d.ride === null, free: !S.self?.j?.test && !['combat', 'talk', 'building', 'obstacle'].includes(promptKind(S) ?? '') } : null;
  const done = now ? LESSONS.filter((l) => !settings.learned.includes(l.id) && l.known?.(now)).map((l) => l.id).join() : '';
  useEffect(() => { if (done) saveSettings({ learned: [...new Set([...settings.learned, ...done.split(',')])] }); }, [done]);
  const t = performance.now(), L = now && LESSONS.find((l) => !settings.learned.includes(l.id) && (seen.current.get(l.id) ?? 0) < STAY && l.when(now));
  // Time on screen is added up per hint, so that one which comes and goes is not started afresh each time.
  if (last.current.id) seen.current.set(last.current.id, (seen.current.get(last.current.id) ?? 0) + Math.min(400, t - last.current.at));
  last.current = { id: L?.id ?? '', at: t };
  const read = L && !L.known && (seen.current.get(L.id) ?? 0) > 3500 ? L.id : '';
  useEffect(() => { if (read && !settings.learned.includes(read)) return () => { saveSettings({ learned: [...new Set([...settings.learned, read])] }); }; }, [read]);
  return L ? <p className="coach" key={L.id} role="status" data-testid="coach"><span>{L.text()}</span></p> : null;
}

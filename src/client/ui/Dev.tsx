import { useEffect, useRef, useState } from 'react';
import { report, type BatchReport, type RaceSummary } from '../../shared/sim/batch';
import { WORLD_EVENTS } from '../../shared/sim/world';
import { JOURNEY } from '../../shared/data/encounters';
import { FLAVOURS, FLAVOUR_LABEL, MOMENTS } from '../../shared/data/moments';
import type { DirectorView } from '../../shared/sim/journey/view';
import { clock, cx, Glyph, useGame } from './common';

/** Developer mode. Speed, pause and forced events only exist in offline races. */
export function DevPanel({ onSeed }: { onSeed: (seed: number) => void }) {
  const S = useGame('ui', 'detail');
  const dev = S.session?.dev, id = S.selected ?? S.follow ?? S.me ?? 0, d = S.detail[id];
  const [seed, setSeed] = useState(String(S.seed)), [msg, setMsg] = useState('');
  return (
    <section className="panel dev" aria-label="Developer mode">
      <header><Glyph name="code" size={16} /><h3>Developer mode</h3><button className="icon-btn sm" onClick={() => S.ui({ devOpen: false })} aria-label="Close developer mode"><Glyph name="close" size={14} /></button></header>
      <div className="dev-b">
        {dev ? <>
          <h4>Simulation speed</h4>
          <div className="seg">{[0.25, 0.5, 1, 2, 4, 8, 16, 32].map((v) => <button key={v} className={cx(dev.speed === v && 'on')} onClick={() => dev.setSpeed(v)}>{v}×</button>)}</div>
          <div className="seg"><button className={cx(dev.paused && 'on')} onClick={() => dev.setPaused(!dev.paused)}><Glyph name={dev.paused ? 'play' : 'pause'} size={13} />{dev.paused ? 'Resume' : 'Pause'}</button><button onClick={() => dev.step()} disabled={!dev.paused}>Step 1 s</button><button onClick={() => dev.skip(60)}>Skip 1 min</button><button onClick={() => dev.skip(300)}>Skip 5 min</button></div>
          <h4>Force an event</h4>
          <div className="chips">{WORLD_EVENTS.map((e) => <button key={e.id} className="chip" onClick={() => setMsg(dev.force(e.id) ? `${e.name} started.` : `${e.name} is not possible right now.`)}>{e.name}</button>)}</div>
          {msg && <p className="note">{msg}</p>}
        </> : <p className="note">This race runs on the server, so speed, pause and events cannot be changed from here.</p>}
        <h4>Map seed {S.seed}</h4>
        {dev && <form className="seg" onSubmit={(e) => { e.preventDefault(); const n = Math.floor(Number(seed)); if (n > 0) onSeed(n); }}><input value={seed} onChange={(e) => setSeed(e.target.value)} inputMode="numeric" aria-label="Map seed" /><button>Start with this seed</button></form>}
        <h4>Overlays</h4>
        <div className="seg"><button className={cx(S.showGraph && 'on')} onClick={() => S.ui({ showGraph: !S.showGraph })}>Graph connections</button><button className={cx(S.showCollision && 'on')} onClick={() => S.ui({ showCollision: !S.showCollision })}>Collision boundaries</button></div>
        <h4>Decisions of {d?.name}</h4>
        {d?.decisions?.length ? <ol className="dec">{[...d.decisions].reverse().map((q, i) => <li key={i}><b>{clock(q.t)} {q.kind}: {q.pick}</b><ul>{q.options.slice(0, 6).map((o, k) => <li key={k} className={cx(o.label === q.pick && 'on')}><span>{o.label}</span><i>{o.score.toFixed(1)}</i></li>)}</ul></li>)}</ol> : <p className="note">{dev ? 'No decision yet. Select another racer to inspect them.' : 'Only available in offline races.'}</p>}
        <h4>Adventure director for {d?.name}</h4>
        {d?.director ? <Director v={d.director} /> : <p className="note">{dev ? 'It rests before the start and after the finish.' : 'Only available in offline races.'}</p>}
        <Batch />
      </div>
    </section>
  );
}
/** What the adventure director sees in the selected racer, and what it is about to do about it. */
function Director({ v }: { v: DirectorView }) {
  const bar = (k: string, x: number, max: number, text: string) => <li key={k}><span>{k}</span><span className="bar"><i style={{ transform: `scaleX(${Math.min(1, x / max)})` }} /></span><i>{text}</i></li>;
  return <div className="dir" data-testid="director">
    <p className="note">Next idea in {v.next} s. Last decision {v.idle} s ago. {v.behind > 0.5 ? `${v.behind} points behind the middle of the field. ` : ''}{v.company ? `${v.company} close by. ` : ''}{v.need ? `Low on ${v.need === 'vehicle' ? 'vehicle condition' : v.need}.` : ''}</p>
    <ul>{bar('Excitement', v.heat, 2, v.heat.toFixed(1))}{bar('Bad luck', v.rough, 4, v.rough.toFixed(1))}</ul>
    <b>What the situation calls for</b>
    <ul>{v.calls.map(([id, w]) => bar(MOMENTS[id].name, w, 1, `${Math.round(w * 100)}%`))}</ul>
    <b>Mixture of the last minutes</b>
    <ul>{FLAVOURS.map((f, i) => bar(FLAVOUR_LABEL[f], v.taste[i], 3, v.taste[i].toFixed(1)))}</ul>
    {v.diary.length > 0 && <><b>Latest ideas</b><ol className="dec">{[...v.diary].reverse().map((q, i) => <li key={i}>{clock(q.t)} {q.enc ? JOURNEY[q.enc].name : 'Parachute crate'}{q.why ? ` (${MOMENTS[q.why].name.toLowerCase()})` : ''}</li>)}</ol></>}
  </div>;
}
function Batch() {
  const [n, setN] = useState(24), [done, setDone] = useState(0), [out, setOut] = useState<BatchReport | null>(null), [busy, setBusy] = useState(false);
  const workers = useRef<Worker[]>([]);
  const stop = () => { workers.current.forEach((w) => w.terminate()); workers.current = []; setBusy(false); };
  useEffect(() => stop, []);
  const start = () => {
    stop(); setOut(null); setDone(0); setBusy(true);
    const all: RaceSummary[] = [], k = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2, n));
    let from = Math.floor(Math.random() * 1e6);
    for (let i = 0; i < k; i++) {
      const count = Math.floor(n / k) + (i < n % k ? 1 : 0), w = new Worker(new URL('../game/batch.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ summary: RaceSummary }>) => { all.push(e.data.summary); setDone(all.length); if (all.length === n) { setOut(report(all)); stop(); } };
      w.postMessage({ from, count }); from += count;
      workers.current.push(w);
    }
  };
  const m = (s: number) => (s / 60).toFixed(1);
  return <>
    <h4>Balance: AI-only races</h4>
    <div className="seg"><input type="number" min={1} max={1000} value={n} onChange={(e) => setN(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))} aria-label="Number of races" /><button onClick={busy ? stop : start}>{busy ? `Stop (${done}/${n})` : 'Simulate'}</button></div>
    {busy && <span className="bar task"><i style={{ transform: `scaleX(${done / n})` }} /></span>}
    {out && <><p className="note">{out.races} races. {out.allFinished ? 'All 15 finished every time.' : 'Some racers did not finish.'} Winner {m(out.winTime.min)}–{m(out.winTime.max)} min, last {m(out.lastTime.min)}–{m(out.lastTime.max)} min.</p>
      <table className="batch"><thead><tr><th>Racer</th><th>Wins</th><th>Top 3</th><th>Avg place</th></tr></thead><tbody>{out.characters.map((c) => <tr key={c.id}><td>{c.name}</td><td>{((c.wins / out.races) * 100).toFixed(0)}%</td><td>{((c.podiums / out.races) * 100).toFixed(0)}%</td><td>{c.avgPlace.toFixed(1)}</td></tr>)}</tbody></table></>}
  </>;
}

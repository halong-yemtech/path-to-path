import { useEffect, useRef, useState } from 'react';
import { ATTR_LABEL, type Attr } from '../../../shared/data/attributes';
import { TESTS } from '../../../shared/data/challenges';
import { JOURNEY } from '../../../shared/data/encounters';
import { ITEMS } from '../../../shared/data/items';
import { tierName } from '../../../shared/data/journey';
import { MOMENTS } from '../../../shared/data/moments';
import { NPCS } from '../../../shared/data/npcs';
import type { ChoiceView } from '../../../shared/sim/journey/encounters';
import type { MeetCard } from '../../../shared/sim/journey/view';
import { sound } from '../../audio';
import { keyName } from '../../keys';
import { doKey } from '../controls';
import type { GameStore } from '../../session/store';
import { ATTR_GLYPH, Badge, cx, Glyph, ItemIcon, ordinal, useGame } from '../common';
import { nameOf, npcName, pageOf, pictureOf, recall, say, type Feeling, type Who } from './text';

function Portrait({ who, feeling, size = 5.4 }: { who: Who; feeling?: Feeling; size?: number }) {
  const p = pictureOf(who, feeling);
  return <span className={cx('jn-face', !p.face && 'thing')} style={{ width: `${size}rem`, height: `${size}rem` }}><img src={p.url} alt="" /></span>;
}

/** One answer with everything that can be known beforehand: time, price, odds, reward and danger. */
function Answer({ S, c, n, picked, busy }: { S: GameStore; c: ChoiceView; n: number; picked: boolean; busy: boolean }) {
  const skill = c.attr as Attr;
  return (
    <button className={cx('route jn-c', picked && 'on', c.pass && 'pass')} disabled={!c.ok || busy} onClick={() => S.send({ t: 'choose', id: c.id })} data-choice={c.id}>
      <span className="route-t"><kbd>{n}</kbd><b>{c.label}</b></span>
      <span className="chance">
        <i title="Time it takes"><Glyph name="time" size={13} />{c.time > 0 ? `${Math.round(c.time)} s` : 'No time'}</i>
        {c.cost > 0 && <i title="Price"><Glyph name="money" size={13} />{c.cost}</i>}
        {c.energy > 0 && <i title="Energy"><Glyph name="energy" size={13} />{c.energy}</i>}
        {c.attr && <i title={c.need ? `${ATTR_LABEL[skill]} against ${c.need}` : ATTR_LABEL[skill]}><Glyph name={ATTR_GLYPH[skill]} size={13} />{ATTR_LABEL[skill]}</i>}
        {c.attr && !c.test && <b className={c.chance >= 70 ? 'up' : c.chance >= 40 ? 'warn' : 'down'}>{c.chance}%</b>}
      </span>
      <span className="route-tags">
        {!c.ok && <em className="down">{c.why}</em>}
        {c.gain && <em className="up">{c.gain}</em>}
        {c.risk && <em className="warn">{c.risk}</em>}
        {c.test && <em><Glyph name="special" size={11} />{TESTS[c.test].name}</em>}
        {c.item && c.ok && <em className="jn-item"><ItemIcon name={ITEMS[c.item].icon} size={15} />{ITEMS[c.item].name}</em>}
        {c.coop && <em><Glyph name="users" size={11} />Better together</em>}
      </span>
    </button>
  );
}

/** The conversation at the roadside. The race goes on around it. */
export function EncounterCard({ S, m }: { S: GameStore; m: MeetCard }) {
  const e = JOURNEY[m.enc], page = pageOf(e, m.page), me = S.me!, r = S.self?.j?.result;
  const busy = m.pick !== null, active = m.talking || m.stop, name = npcName(m) || (m.peer >= 0 ? nameOf(S, m.peer) : ''), row = S.latest[me];
  const line = page.say || e.say[m.id % e.say.length] || '', task = row?.[14] ?? -1, d = S.detail[me];
  // What happened last on this visit is still in their face.
  const feeling: Feeling = r && r.title === e.name && S.t - r.t < 20 ? (r.ok ? 'glad' : 'cross') : m.rel >= 20 ? 'glad' : m.rel <= -20 ? 'cross' : 'calm';
  const favor = m.choices.find((c) => c.favor && c.ok);
  return (
    <div className={cx('panel prompt jn', !!e.sudden && 'sudden', !active && 'far')} data-testid="encounter" data-enc={m.enc}>
      <header>
        <Portrait who={m} feeling={feeling} size={active ? 5.4 : 2.9} />
        <div className="jn-h">
          <span className="jn-n"><h3>{name || e.name}</h3>{e.npc && <small>{NPCS[e.npc].role}</small>}{e.npc && Math.abs(m.rel) >= 1 && <span className={cx('jn-rel', m.rel > 19 ? 'up' : m.rel < -19 ? 'down' : '')}><Glyph name="morale" size={11} />{tierName(m.rel)}</span>}</span>
          {line && <p className="jn-say">{say(S, line, me, m)}</p>}
          {(active || !line) && !m.page && <p className="jn-desc">{say(S, e.desc, me, m)}</p>}
          {m.why && !m.page && <p className="jn-why"><Glyph name="special" size={11} />{MOMENTS[m.why].because}</p>}
        </div>
        {!active && <button className="btn hot" onClick={() => S.send({ t: 'talk', id: m.id })} title="Or simply run on">Stop<kbd>{keyName(doKey(S))}</kbd></button>}
        <span className="jn-side">
          <span className="jn-rank" title="Your place right now"><Glyph name="reward" size={13} />{row ? ordinal(row[11]) : ''}</span>
          {m.left > 0 ? <b className="jn-left down">{Math.ceil(m.left)}</b> : !m.talking && <span className="jn-dist">{m.dist} m</span>}
        </span>
      </header>
      {task >= 0 && busy ? <div className="jn-busy"><b>{d?.label}</b><span className="bar task"><i style={{ transform: `scaleX(${task})` }} /></span></div>
        : active ? <div className="routes">{m.choices.map((c, i) => <Answer key={`${m.page}${c.id}`} S={S} c={c} n={i + 1} picked={m.plan === c.id || m.plan === `${c.id}+`} busy={busy} />)}</div>
          : null}
      {active && !busy && <footer>
        {m.stop && !m.talking && <span className="hint">{m.plan ? 'You will do that when you get there.' : `${m.dist} m to go. You can already decide.`}</span>}
        {favor && m.talking && <button className="chip" onClick={() => S.send({ t: 'choose', id: `${favor.id}+` })} title="Spend a favor token to be sure of success"><ItemIcon name="favor" size={15} />Call in a favor: {favor.label.toLowerCase()}</button>}
        {!e.sudden && <button className="chip" onClick={() => S.send(m.talking ? { t: 'pass' } : { t: 'talk', id: m.id })}>{m.talking ? 'Back to the race' : 'Do not stop'}<kbd>Esc</kbd></button>}
      </footer>}
    </div>
  );
}

/** How it went, for a few seconds. */
export function ResultNote() {
  const S = useGame('self', 'fast');
  const r = S.self?.j?.result, seen = useRef(-1), [shown, show] = useState<typeof r>(null);
  useEffect(() => {
    if (!r || r.t === seen.current) return;
    const fresh = S.t - r.t < 4;
    seen.current = r.t;
    if (!fresh) return;
    show(r);
    sound.play(r.ok ? 'events/good' : 'events/bad');
  }, [r, S]);
  if (!shown || S.t - shown.t > 6.5 + shown.text.length * 0.03 || !S.inControl) return null;
  return (
    <div className={cx('jn-note', shown.ok ? 'ok' : 'no')} role="status" key={shown.t}>
      <b>{shown.title}</b>{shown.text && <p>{shown.text}</p>}
      {shown.gains.length > 0 && <span className="route-tags">{shown.gains.map((g, i) => <em key={i} className={/^-|lost|-\d/.test(g) ? 'down' : 'up'}>{g}</em>)}</span>}
    </div>
  );
}

/** The same conversation seen by an observer: what is on offer, what was picked and what came of it. */
export function WatchedTalk({ S, id }: { S: GameStore; id: number }) {
  const d = S.detail[id], t = d?.j.talk;
  if (!d) return null;
  if (!t) {
    const c = d.j.chapters.at(-1);
    if (!c || c.pick === '' || S.t - c.t > 9 * Math.max(1, S.session?.dev?.speed ?? 1) || d.finish !== null) return null;
    const x = recall(S, id, c);
    if (x.choice === 'Ran on') return null;
    return <div className={cx('jn-note', c.ok ? 'ok' : 'no')} key={c.t}><b>{d.name}: {x.choice}</b><p>{x.text}</p>{c.gains.length > 0 && <span className="route-tags">{c.gains.map((g, i) => <em key={i} className={/^-|lost|-\d/.test(g) ? 'down' : 'up'}>{g}</em>)}</span>}</div>;
  }
  const e = JOURNEY[t.enc], page = pageOf(e, t.page), task = S.latest[id]?.[14] ?? -1;
  return (
    <div className="panel prompt jn watch" data-testid="watched">
      <header><Portrait who={t} size={4.2} />
        <div className="jn-h"><span className="jn-n"><Badge id={id} size={22} /><h3>{d.name} and {npcName(t) || (t.peer >= 0 ? nameOf(S, t.peer) : e.name.toLowerCase())}</h3></span><p className="jn-desc">{say(S, page.say || e.desc, id, t)}</p>{t.why && !t.page && <p className="jn-why"><Glyph name="special" size={11} />{MOMENTS[t.why].name}</p>}</div></header>
      <ul className="jn-opts">{page.choices.filter((c) => t.options.includes(c.id) || c.id === t.pick).map((c) => <li key={c.id} className={cx(c.id === t.pick && 'on')}>{c.id === t.pick && <Glyph name="check" size={13} />}{say(S, c.label, id, t)}</li>)}</ul>
      {t.test && <p className="note">{TESTS[t.test].name} in progress</p>}
      {t.pick && task >= 0 && <span className="bar task"><i style={{ transform: `scaleX(${task})` }} /></span>}
    </div>
  );
}

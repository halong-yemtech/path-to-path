import { JOURNEY } from '../../../shared/data/encounters';
import { ITEMS, RARITY_COLOR } from '../../../shared/data/items';
import { tierName, TRAITS, TRAIT_LABEL } from '../../../shared/data/journey';
import { NPCS } from '../../../shared/data/npcs';
import { STORIES } from '../../../shared/data/stories';
import type { RacerDetail } from '../../../shared/sim/view';
import { Badge, clock, cx, Glyph, ItemIcon, ItemTip, Panel, tipProps, useGame } from '../common';
import { nameOf, npcName, personUrl, recall } from './text';

const STATE = { open: 'Still going on', done: 'Ended well', failed: 'Did not end well' } as const;

export function Reputation({ d }: { d: RacerDetail }) {
  return <div className="jn-traits">{TRAITS.map((t, i) => { const v = d.j.traits[i]; return <div key={t} title={`${TRAIT_LABEL[t]} ${v}`}><span>{TRAIT_LABEL[t]}</span><span className="jn-mid"><i className={cx((t === 'selfishness' ? v > 0 : v < 0) && 'neg')} style={{ left: `${50 + Math.min(0, v) / 2}%`, width: `${Math.abs(v) / 2}%` }} /></span><b>{v > 0 ? `+${v}` : v}</b></div>; })}</div>;
}
export function People({ d }: { d: RacerDetail }) {
  if (!d.j.people.length) return <p className="note">Has not met anybody yet.</p>;
  return <ul className="jn-people">{d.j.people.map((p) => { const n = NPCS[p.npc]; return <li key={`${p.npc}${p.face}`}><span className="jn-face" style={{ width: '2.6rem', height: '2.6rem' }}><img src={personUrl(p.npc, p.face, p.rel >= 20 ? 'glad' : p.rel <= -20 ? 'cross' : 'calm')} alt="" /></span><div><b>{n.names[p.face]}</b><small>{n.role}</small></div><span className={cx('jn-rel', p.rel > 19 ? 'up' : p.rel < -19 ? 'down' : '')}>{tierName(p.rel)} {p.rel > 0 ? `+${p.rel}` : p.rel}</span></li>; })}</ul>;
}
export function Stories({ d }: { d: RacerDetail }) {
  if (!d.j.quests.length) return <p className="note">No story has begun yet.</p>;
  return <ul className="jn-quests">{d.j.quests.map((q) => <li key={q.id} className={q.state}><Glyph name={q.state === 'done' ? 'check' : q.state === 'failed' ? 'close' : 'story'} size={15} /><div><b>{STORIES[q.id].name}</b><small>{q.note}</small></div><em>{STATE[q.state]}</em></li>)}</ul>;
}
export function History({ d }: { d: RacerDetail }) {
  const S = useGame('detail');
  if (!d.j.chapters.length) return <p className="note">Nothing has happened at the roadside yet.</p>;
  return <ul className="jn-hist">{[...d.j.chapters].reverse().map((c, i) => { const x = recall(S, d.id, c), who = npcName(c) || (c.peer >= 0 ? nameOf(S, c.peer) : ''); return <li key={i}><time>{clock(c.t)}</time><div><b>{x.title}{who && `, ${who}`}</b><small>{x.choice}{x.text && `. ${x.text}`}</small>{c.gains.length > 0 && <span className="route-tags">{c.gains.map((g, k) => <em key={k} className={/^-|lost|-\d/.test(g) ? 'down' : 'up'}>{g}</em>)}</span>}</div></li>; })}</ul>;
}
export function Finds({ d }: { d: RacerDetail }) {
  if (!d.j.recent.length) return <p className="note">Has not found anything yet.</p>;
  return <div className="jn-finds">{[...d.j.recent].reverse().map((r, i) => { const it = ITEMS[r.item]; return <span key={i} className="slot full" style={{ borderColor: RARITY_COLOR[it.rarity] }} {...tipProps(() => <ItemTip id={it.id} extra={`Found at ${clock(r.t)}`} />)}><ItemIcon name={it.icon} size={28} /></span>; })}</div>;
}
/** What waits for the ability, and how strong it is right now. */
export function AbilityState({ d }: { d: RacerDetail }) {
  const a = d.j.amp, list = [a.boost && 'Next use +30%', a.long && 'Next use lasts 50% longer', a.twice && 'One extra use', a.evolved > 0 && `Evolved for ${a.evolved} s`, a.awake && 'Awakened', a.quick && 'Shorter cooldowns', a.clover && 'Lucky clover: next roll +25', !a.awake && a.fragments > 0 && `${a.fragments} of 3 fragments`].filter(Boolean) as string[];
  return <div className="route-tags jn-amp"><em>{Math.round(a.power * 100)}% power</em>{list.map((t) => <em key={t} className="up">{t}</em>)}{d.ability.left > 0 ? <em className="warn">Ready in {Math.ceil(d.ability.left)} s</em> : <em className="up">Ready</em>}</div>;
}

/** Everything the road has taught the player so far. */
export function JournalPanel() {
  const S = useGame('detail', 'ui');
  const id = S.watching ? S.follow ?? S.me ?? 0 : S.me!, d = S.detail[id];
  if (!d) return null;
  return (
    <Panel title={id === S.me ? 'Your journey' : `${d.name}'s journey`} icon="story" className="jn-journal" onClose={() => S.ui({ panel: null })}>
      <div className="jn-cols">
        <div><h4>Stories</h4><Stories d={d} /><h4>People</h4><People d={d} /></div>
        <div><h4>What people say</h4><Reputation d={d} /><h4>Ability</h4><AbilityState d={d} /><h4>Latest finds</h4><Finds d={d} />{d.j.bets.length > 0 && <><h4>Open bets</h4>{d.j.bets.map((b, i) => <p key={i} className="note"><Badge id={b.who} size={18} /> {b.amount} coins against {nameOf(S, b.who)}: first at checkpoint {b.cp}</p>)}</>}</div>
      </div>
      <h4>What happened</h4><History d={d} />
    </Panel>
  );
}
/** The same for the status screen of any racer, with what observers may know and players may not. */
export function JourneySection({ d }: { d: RacerDetail }) {
  const S = useGame('detail');
  return (
    <section className="jn-sec" data-testid="journey-status">
      <h4>On the road</h4>
      <AbilityState d={d} />
      <div className="jn-cols">
        <div><b className="jn-h5">Latest finds</b><Finds d={d} /><b className="jn-h5">Stories</b><Stories d={d} /><b className="jn-h5">People</b><People d={d} /></div>
        <div><b className="jn-h5">Reputation</b><Reputation d={d} />{S.watching && d.j.due.length > 0 && <><b className="jn-h5">Still to come</b><ul className="jn-due">{d.j.due.map((q, i) => <li key={i}><Glyph name="time" size={13} />From “{JOURNEY[q.from]?.name ?? 'an old story'}”: {q.left > 0 ? `in ${q.left} s or later` : 'any moment'}</li>)}</ul></>}<b className="jn-h5">What happened</b><History d={d} /></div>
      </div>
    </section>
  );
}

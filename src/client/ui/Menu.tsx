import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ATTRS, ATTR_LABEL, gradeOf } from '../../shared/data/attributes';
import { CHARACTERS } from '../../shared/data/characters';
import type { Role, RoomSummary } from '../../shared/net/protocol';
import { portraitUrl } from '../art/portrait';
import { sound } from '../audio';
import { Online } from '../session/remote';
import { saveSettings } from '../settings';
import { Figure } from './Figure';
import { KeySettings, PlaySettings } from './journey/Keys';
import { helpKeys } from './journey/help';
import { SoundPanel } from './Sound';
import { ATTR_GLYPH, Badge, Bib, cx, Glyph, Panel, useSettings } from './common';

const randomSeed = () => Math.floor(Math.random() * 999_999) + 1;

export function Logo({ small }: { small?: boolean }) { return <h1 className={cx('logo', small && 'small')}><span>The Great</span><b>Wild Race</b></h1>; }

export function MainMenu({ go }: { go: (s: 'single' | 'online' | 'observe' | 'settings' | 'help') => void }) {
  const items: [Parameters<typeof go>[0], string, string, string][] = [
    ['single', 'running', 'Race', 'You against 14 AI racers'], ['online', 'users', 'Race with friends', 'Up to 15 players in one room'], ['observe', 'camera', 'Watch a race', '15 AI racers and a camera director'],
  ];
  return (
    <div className="menu">
      <Logo />
      <p className="tag">Fifteen racers. One island. Get to the Golden Lighthouse however you can.</p>
      <nav>{items.map(([k, g, t, d], i) => <button key={k} className={cx('menu-b', !i && 'first')} data-snd="ui/mode" onClick={() => go(k)}><Glyph name={g} size={30} /><span><b>{t}</b><small>{d}</small></span></button>)}</nav>
      <div className="menu-s" data-snd="none"><button onClick={() => go('help')}><Glyph name="keyboard" size={16} />How to play</button><button onClick={() => go('settings')}><Glyph name="gear" size={16} />Settings</button></div>
    </div>
  );
}

export function CharacterPicker({ value, onPick, taken }: { value: number; onPick: (id: number) => void; taken?: Map<number, string> }) {
  const c = CHARACTERS[value];
  const top = useMemo(() => ATTRS.map((a) => [a, c.attrs[a]] as const).sort((a, b) => b[1] - a[1]), [c]);
  return (
    <div className="picker">
      <div className="pick-grid" role="listbox" aria-label="Racers">{CHARACTERS.map((q) => { const by = taken?.get(q.id); return <button key={q.id} role="option" aria-selected={q.id === value} disabled={!!by} className={cx('pick', q.id === value && 'on')} style={{ '--c': q.color } as CSSProperties} data-snd="ui/character" onClick={() => onPick(q.id)}><img src={portraitUrl(q.id)} alt="" draggable={false} /><b><i>{q.id + 1}</i>{q.name}</b>{by && <small>{by}</small>}</button>; })}</div>
      <div className="pick-info" style={{ '--c': c.color } as CSSProperties}>
        <div className="pi-h"><Figure id={c.id} pose="run" turn /><div><h2><Bib id={c.id} />{c.name}</h2><p className="pi-t">{c.title}</p><p>{c.bio}</p><p className="down">{c.weakness}</p></div></div>
        <ul className="pi-a">{top.map(([a, v]) => <li key={a}><Glyph name={ATTR_GLYPH[a]} size={14} /><span>{ATTR_LABEL[a]}</span><span className="bar attr"><i style={{ transform: `scaleX(${v / 100})` }} /></span><b>{v}</b><em className={`grade g${gradeOf(v)[0]}`}>{gradeOf(v)}</em></li>)}</ul>
        <div className="abil"><div><b><Glyph name="special" size={15} />{c.ability.name}</b><p>{c.ability.desc}</p></div><div><b><Glyph name="users" size={15} />{c.coop.name}</b><p>{c.coop.desc}</p></div></div>
      </div>
    </div>
  );
}

function SeedField({ seed, setSeed, disabled }: { seed: string; setSeed: (s: string) => void; disabled?: boolean }) {
  return <label className="field seed">Island seed<span><input value={seed} disabled={disabled} inputMode="numeric" onChange={(e) => setSeed(e.target.value.replace(/\D/g, '').slice(0, 9))} /><button type="button" className="icon-btn" data-snd="ui/switch" disabled={disabled} onClick={() => setSeed(String(randomSeed()))} title="New random island" aria-label="New random island"><Glyph name="dice" size={18} /></button></span></label>;
}
const NameField = ({ name, set }: { name: string; set: (v: string) => void }) => <label className="field">Your name<input value={name} maxLength={16} placeholder="Racer" onChange={(e) => set(e.target.value)} /></label>;

export function SingleSetup({ back, start }: { back: () => void; start: (o: { racer: number; name: string; seed: number }) => void }) {
  const s = useSettings();
  const [seed, setSeed] = useState(String(randomSeed()));
  return (
    <div className="setup"><header><button className="btn" data-snd="ui/cancel" onClick={back}><Glyph name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} />Back</button><h2>Choose your racer</h2></header>
      <CharacterPicker value={s.character} onPick={(c) => saveSettings({ character: c })} />
      <footer><NameField name={s.name} set={(v) => saveSettings({ name: v })} /><SeedField seed={seed} setSeed={setSeed} /><button className="btn hot big" onClick={() => start({ racer: s.character, name: s.name.trim(), seed: Number(seed) || randomSeed() })}>To the starting line</button></footer></div>
  );
}

export function ObserveSetup({ back, start, online }: { back: () => void; start: (seed: number) => void; online: () => void }) {
  const [seed, setSeed] = useState(String(randomSeed()));
  return (
    <div className="setup narrow"><header><button className="btn" data-snd="ui/cancel" onClick={back}><Glyph name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} />Back</button><h2>Watch a race</h2></header>
      <div className="cards"><section className="panel card"><Glyph name="camera" size={34} /><h3>All-AI race</h3><p>Fifteen AI racers with their own plans. The director follows the action, or you take the camera.</p><SeedField seed={seed} setSeed={setSeed} /><button className="btn hot big" onClick={() => start(Number(seed) || randomSeed())}>Start watching</button></section>
        <section className="panel card"><Glyph name="users" size={34} /><h3>A race with players</h3><p>Join any room as an observer. You can watch everything, take no racer's place, and nothing you do affects the race.</p><button className="btn big" onClick={online}>Find a room</button></section></div></div>
  );
}

export function OnlineScreen({ net, back, observe }: { net: Online; back: () => void; observe?: boolean }) {
  const s = useSettings();
  const [rooms, setRooms] = useState<RoomSummary[]>([]), [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const name = s.name.trim() || 'Racer', seat = Online.savedSeat();
  useEffect(() => { let on = true; const get = () => void net.rooms().then((r) => { if (on) setRooms(r); }); get(); const t = setInterval(get, 2500); return () => { on = false; clearInterval(t); }; }, [net, net.status]);
  const run = (p: Promise<string | undefined>) => { setBusy(true); setErr(''); void p.then((e) => { setBusy(false); if (e) setErr(e); }); };
  const join = (c: string, role: Role) => run(net.join(c.toUpperCase(), name, role));
  if (net.lobby) return <Lobby net={net} leave={() => net.leave()} />;
  return (
    <div className="setup narrow"><header><button className="btn" data-snd="ui/cancel" onClick={back}><Glyph name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} />Back</button><h2>{observe ? 'Watch a race with players' : 'Race with friends'}</h2><span className={cx('net', net.status)}>{net.status === 'online' ? 'Connected' : 'Connecting to the race server…'}</span></header>
      {net.status !== 'online' && <p className="callout">Still looking for the race server. Start it with <code>npm run dev</code> or <code>npm start</code>, then this page connects by itself.</p>}
      <div className="cards">
        <section className="panel card"><h3>New room</h3><p>You get a code to share. Empty places are filled with AI racers.</p><NameField name={s.name} set={(v) => saveSettings({ name: v })} /><button className="btn hot big" disabled={busy || net.status !== 'online'} onClick={() => run(net.create(name, observe ? 'observer' : 'racer'))}>Create a room</button></section>
        <section className="panel card"><h3>Join with a code</h3><form onSubmit={(e) => { e.preventDefault(); if (code.length >= 4) join(code, observe ? 'observer' : 'racer'); }}><label className="field">Room code<input className="code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" spellCheck={false} /></label><div className="row"><button className="btn hot" disabled={busy || code.length < 4 || net.status !== 'online'}>{observe ? 'Watch' : 'Join the race'}</button>{!observe && <button type="button" className="btn" disabled={busy || code.length < 4 || net.status !== 'online'} onClick={() => join(code, 'observer')}>Just watch</button>}</div></form>
          {seat && <button className="btn" disabled={busy || net.status !== 'online'} onClick={() => run(net.resume())}>Return to room {seat.code}</button>}</section>
      </div>
      {(err || net.notice) && <p className="callout bad" role="alert">{err || net.notice}</p>}
      <section className="panel rooms"><h3>Open rooms</h3>{rooms.length ? <ul>{rooms.map((r) => <li key={r.code}><b>{r.code}</b><span>{r.host ? `Hosted by ${r.host}` : 'No host'}</span><span>{r.racers}/15 racers, {r.observers} watching</span><em>{r.stage === 'lobby' ? 'In the lobby' : r.stage === 'race' ? 'Racing now' : 'Finished'}</em>{r.stage === 'lobby' && !observe && <button className="btn sm hot" onClick={() => join(r.code, 'racer')}>Join</button>}<button className="btn sm" onClick={() => join(r.code, 'observer')}>Watch</button></li>)}</ul> : <p className="note">No rooms yet. Create the first one.</p>}</section>
    </div>
  );
}

function Lobby({ net, leave }: { net: Online; leave: () => void }) {
  const l = net.lobby!, me = l.players.find((p) => p.id === net.you);
  const [err, setErr] = useState(''), [copied, setCopied] = useState(false);
  const racers = l.players.filter((p) => p.role === 'racer'), waiting = racers.filter((p) => !p.ready && !p.host && p.connected);
  const taken = new Map(racers.filter((p) => p.id !== net.you && p.char !== null).map((p) => [p.char!, p.name]));
  // Who comes, goes and is ready can be heard while everybody looks somewhere else.
  const seen = useRef<{ code: string; ids: string[]; ready: number; all: boolean } | null>(null), all = racers.length > 1 && !waiting.length;
  useEffect(() => {
    const was = seen.current, ids = l.players.filter((p) => p.connected).map((p) => p.id), ready = racers.filter((p) => p.ready).length; seen.current = { code: l.code, ids, ready, all };
    if (!was || was.code !== l.code) { sound.play(me?.host ? 'ui/room-create' : 'ui/join'); return; }
    if (ids.some((p) => !was.ids.includes(p))) sound.play('ui/join'); else if (was.ids.some((p) => !ids.includes(p))) sound.play('ui/leave');
    if (all && !was.all) sound.play('ui/all-ready'); else if (ready > was.ready) sound.play('ui/ready');
  }, [l]);
  if (!me) return null;
  return (
    <div className="setup"><header><button className="btn" data-snd="ui/cancel" onClick={leave}><Glyph name="arrow" size={16} style={{ transform: 'rotate(180deg)' }} />Leave</button><h2>Room <button className="code-b" title="Copy the code" onClick={() => { void navigator.clipboard?.writeText(l.code).then(() => setCopied(true)).catch(() => undefined); }}>{l.code}</button></h2><span className="net online">{copied ? 'Code copied' : `${racers.length} player${racers.length === 1 ? '' : 's'}, ${l.aiFill} AI`}</span></header>
      <div className="lobby">
        {me.role === 'racer' ? <CharacterPicker value={me.char ?? 0} onPick={(c) => net.pick(c)} taken={taken} /> : <div className="panel card"><Glyph name="eye" size={34} /><h3>You are watching</h3><p>The race opens here as soon as the host starts it.</p></div>}
        <aside className="panel players"><h3>In this room</h3><ul>{l.players.map((p) => <li key={p.id} className={cx(!p.connected && 'off')}>{p.char !== null ? <Badge id={p.char} size={34} /> : <span className="eye"><Glyph name="eye" size={18} /></span>}<div><b>{p.name}{p.id === net.you ? ' (you)' : ''}</b><small>{p.role === 'observer' ? 'Watching' : p.char !== null ? CHARACTERS[p.char].name : 'Choosing'}{p.host ? ', host' : ''}</small></div><em className={cx(p.ready || p.host ? 'up' : 'warn')}>{!p.connected ? 'Offline' : p.role === 'observer' ? '' : p.host ? 'Host' : p.ready ? 'Ready' : 'Not ready'}</em></li>)}</ul></aside>
      </div>
      <footer>
        <SeedField seed={String(l.seed)} disabled={!me.host} setSeed={(v) => { const n = Number(v); if (n > 0) net.seed(n); }} />
        {err && <span className="down" role="alert">{err}</span>}
        {me.role === 'racer' && !me.host && <button className={cx('btn big', !me.ready && 'hot')} onClick={() => net.ready(!me.ready)}>{me.ready ? 'Not ready after all' : 'I am ready'}</button>}
        {me.host ? <button className="btn hot big" disabled={waiting.length > 0} onClick={() => void net.start().then((e) => setErr(e ?? ''))}>{waiting.length ? `Waiting for ${waiting.map((w) => w.name).join(', ')}` : 'Start the race'}</button> : <span className="note">The host starts the race.</span>}
      </footer></div>
  );
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const check = (k: 'names' | 'bars' | 'signs' | 'autoRun', label: string) => <label className="check"><input type="checkbox" checked={s[k]} onChange={(e) => saveSettings({ [k]: e.target.checked })} />{label}</label>;
  useEffect(() => { sound.play('ui/settings-open'); return () => { sound.play('ui/settings-close'); }; }, []);
  return (
    <Panel title="Settings" icon="gear" className="settings" onClose={onClose}>
      <div className="set-g">
        <h4>Steering</h4>{check('autoRun', 'Follow the road when no direction is held (Assisted)')}<PlaySettings />
        <SoundPanel />
        <h4>Picture</h4>
        <label className="range">Starting zoom<input type="range" min={0.5} max={1.6} step={0.05} value={s.zoom} onChange={(e) => saveSettings({ zoom: Number(e.target.value) })} /><b>{Math.round(s.zoom * 100)}%</b></label>
        <label className="range">Interface size<input type="range" min={0.8} max={1.25} step={0.05} value={s.uiScale} onChange={(e) => saveSettings({ uiScale: Number(e.target.value) })} /><b>{Math.round(s.uiScale * 100)}%</b></label>
        <label className="check"><input type="checkbox" checked={s.effects === 'full'} onChange={(e) => saveSettings({ effects: e.target.checked ? 'full' : 'reduced' })} />Full weather effects and lightning flashes</label>
        <h4>In the world</h4>{check('names', 'Name plates')}{check('bars', 'Energy bars under names')}{check('signs', 'Signposts at junctions')}
        <h4>Keys</h4><KeySettings />
      </div>
      <p className="note">Settings are kept in this browser.</p>
    </Panel>
  );
}

export function HelpPanel({ onClose }: { onClose: () => void }): ReactNode {
  return (
    <Panel title="How to play" icon="keyboard" className="help" onClose={onClose}>
      <div className="help-t">
        <section className="wide"><h4>Moving</h4><p>Hold a direction on the pad or its key. Two together run diagonally, and at a junction the held direction picks the road. <b>Manual</b> stands still when you let go, <b>Assisted</b> follows the road while you steer, <b>Auto</b> hands your racer to the AI until you press a direction. The words on the pad change with what you do: driving, swimming, climbing or fighting.</p></section>
        <section><h4>The race</h4><p>Everyone runs down Dawn Avenue together. After half a minute Five Ways splits the field, and from there every junction is your call. Reach the Golden Lighthouse and ring the bell.</p></section>
        <section><h4>Energy decides</h4><p>Speed falls as energy drops. Eat, drink, rest and pick your pace. Sprinting too long costs more than it wins.</p></section>
        <section><h4>Choose roads that suit you</h4><p>Climbers love the mountains, drivers love the highway. Each route card shows your own estimated time, the risk and the reward.</p></section>
        <section><h4>People are part of the route</h4><p>Allies open obstacles faster and share rides. You can swap vehicles, give food and tell others what lies ahead. Rivals can challenge you for your vehicle or gear. Racers remember it all, and word gets around.</p></section>
        <section><h4>The road is full of surprises</h4><p>Steer to glowing items, jump over logs and mud, and look for chests off the road. Skill challenges come up fast; the settings have a slower version and one without timing.</p></section>
        <section><h4>Everybody has a story</h4><p>Stop and talk, or run past: the others keep racing meanwhile. People remember what you did, tell each other, and some turn up again much later.</p></section>
      </div>
      <h4>Keys</h4><dl className="keys">{helpKeys().map(([k, d]) => <div key={k}><dt>{k}</dt><dd>{d}</dd></div>)}</dl>
    </Panel>
  );
}

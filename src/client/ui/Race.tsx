import { useCallback, useEffect, useRef, useState } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import type { WorldScene } from '../game/WorldScene';
import { sound } from '../audio';
import { RaceSound } from '../audio/race';
import { input } from '../input';
import type { Online } from '../session/remote';
import type { GameStore } from '../session/store';
import { saveSettings, settings } from '../settings';
import { InventoryBar } from './Bottom';
import { cx, Glyph, StoreProvider, TipHost, useGame, useSettings } from './common';
import { useKeys, type Popover } from './controls';
import { DevPanel } from './Dev';
import { Banner, Feed } from './Feed';
import { Captions } from './Sound';
import { Leaderboard } from './Leaderboard';
import { HelpPanel, SettingsPanel } from './Menu';
import { FullMap, MiniMap } from './MiniMap';
import { CameraPad, MovePad } from './MovePad';
import { Center } from './journey/Center';
import { JournalPanel } from './journey/Journal';
import { Overtakes } from './journey/Notices';
import { Offers } from './Prompts';
import { FinishCard, Results } from './Results';
import { Coach, Countdown, StartScreen } from './Start';
import { CharacterPanel, ComparePanel, InventoryPanel, StatusPanel } from './Status';
import { PlayerPanel, TopBar } from './TopLeft';
import { WorldView } from './WorldView';

export interface RaceProps { store: GameStore; net?: Online; onMenu: () => void; onAgain?: () => void; onSeed: (seed: number) => void }
export function Race(p: RaceProps) { return <StoreProvider value={p.store}><Screen {...p} /></StoreProvider>; }

function Screen({ store: S, net, onMenu, onAgain, onSeed }: RaceProps) {
  useGame('ui', 'detail');
  const [scene, setScene] = useState<WorldScene | null>(null), [pop, setPop] = useState<Popover>(null), [paused, setPaused] = useState(false), [settingsOpen, setSettings] = useState(false), [card, setCard] = useState(true);
  const dev = S.session?.dev, { autoRun } = useSettings();
  useEffect(() => { S.setAutoRun(autoRun); }, [S, autoRun]);
  const pause = useCallback(() => { setPaused((v) => !v); }, []);
  useKeys(S, pop, setPop, pause);
  // Offline races stop while the pause menu is open. Online races cannot be paused.
  useEffect(() => { if (paused) input.clear(); }, [paused]);
  useEffect(() => { if (!paused || !dev || dev.paused) return; dev.setPaused(true); return () => dev.setPaused(false); }, [paused, dev]);
  useEffect(() => { if (S.phase === 'finished') { S.ui({ panel: 'results' }); } }, [S.phase, S]);
  // The race is heard from where the camera is, and the camera shows what is heard: thunder after lightning, a bang with every firework.
  const world = useRef<WorldScene | null>(null); world.current = scene;
  useEffect(() => sound.listen((a) => { const r = new RaceSound(S, a, () => world.current?.view() ?? null); r.onFirework = (x, y) => world.current?.firework(x, y); return r; }), [S]);
  useEffect(() => { if (scene) scene.onThunder = () => sound.race?.thunder(); }, [scene]);
  useEffect(() => { S.onCommand = (c) => { if (c.t === 'route') sound.play('ui/route'); else if (c.t === 'offer') sound.play(c.accept === (S.self?.offers.find((o) => o.id === c.id)?.kind === 'challenge') ? 'ui/cancel' : 'ui/confirm'); else if (c.t === 'pace') sound.play('ui/switch'); else sound.tap(); }; return () => { S.onCommand = null; }; }, [S]);
  useEffect(() => { if (!paused) return; sound.play('ui/panel-open'); return () => { sound.play('ui/panel-close'); }; }, [paused]);
  const watching = S.watching, mine = S.me !== null ? S.detail[S.me] : null;
  // A personal record only counts when the player saw it happen, not when a finished race is opened again.
  const before = useRef<number | null | undefined>(undefined), [best, setBest] = useState('');
  useEffect(() => {
    const t = mine?.finish, was = before.current; before.current = t; if (t == null || was !== null) return;
    const place = S.latest[S.me!][11], b = settings.best, quick = !b.time || t < b.time, high = !b.place || place < b.place; if (!quick && !high) return;
    saveSettings({ best: { time: quick ? t : b.time, place: high ? place : b.place } }); sound.race?.record();
    setBest(!b.time ? 'Your first time at the lighthouse' : quick && high ? 'Your best time and your best place so far' : quick ? 'Your best time so far' : 'Your best place so far');
  }, [mine?.finish, S]);
  const free = S.follow === null || (S.me !== null && !watching && S.follow !== S.me);
  const online = net?.status;
  return (
    <div className={cx('race', watching && 'watching')}>
      <WorldView store={S} onScene={setScene} />
      <div className="hud">
        <div className="ul"><PlayerPanel /><Feed /></div>
        <div className="uc"><TopBar /><Banner /><Coach /><Overtakes /><Captions /></div>
        <div className="ur"><Leaderboard />{!pop && <Offers />}</div>
        <div className="ll"><MiniMap /></div>
        <div className="lc"><Center /><InventoryBar /></div>
        <div className="lr">{watching ? <CameraPad reason={scene?.director.reason ?? ''} /> : <MovePad pop={pop} setPop={setPop} />}</div>
        <div className="sys">
          <button className="icon-btn" onClick={() => setPaused(true)} title="Menu (Esc)" aria-label="Menu"><Glyph name={dev ? 'pause' : 'menu'} size={16} /></button>
          <button className={cx('icon-btn', S.devOpen && 'on')} onClick={() => S.ui({ devOpen: !S.devOpen })} title="Developer mode (`)" aria-label="Developer mode"><Glyph name="code" size={16} /></button>
          {free && S.me !== null && !watching && <button className="btn sm hot" onClick={() => S.ui({ follow: S.me, focus: null, director: false })}><Glyph name="target" size={14} />Back to {mine?.name ?? CHARACTERS[S.me].name} <kbd>V</kbd></button>}
          {dev && dev.speed !== 1 && <span className="speed">{dev.speed}× speed</span>}
          {dev?.paused && !paused && <span className="speed">Paused</span>}
          {net && <span className={cx('net', online)}>{online === 'online' ? `${net.ping} ms` : 'Reconnecting…'}</span>}
        </div>
      </div>
      <Countdown />
      <StartScreen scene={scene} online={!!net} />
      {net && online !== 'online' && <div className="callout bad drop" role="alert">Connection lost. {S.me !== null ? 'The AI is driving your racer until you are back.' : 'Trying to get back to the race.'}</div>}
      {mine?.finish != null && card && S.phase !== 'finished' && <FinishCard best={best} onClose={() => setCard(false)} />}
      {S.panel === 'status' && <StatusPanel />}
      {S.panel === 'inventory' && <InventoryPanel />}
      {S.panel === 'character' && <CharacterPanel />}
      {S.panel === 'compare' && <ComparePanel />}
      {S.panel === 'journal' && <JournalPanel />}
      {S.panel === 'help' && <HelpPanel onClose={() => S.ui({ panel: null })} />}
      {S.panel === 'results' && <Results onMenu={onMenu} onAgain={onAgain} againLabel={net ? 'Back to the lobby' : 'Race again'} />}
      {S.fullMap && <FullMap />}
      {S.devOpen && <DevPanel onSeed={onSeed} />}
      {paused && !settingsOpen && <div className="veil"><div className="panel pause" role="dialog" aria-label="Menu"><h2>{dev ? 'Paused' : 'Menu'}</h2>{!dev && <p className="note">Online races keep running.</p>}<button className="btn hot big" onClick={() => setPaused(false)}>Back to the race</button><button className="btn" onClick={() => { setPaused(false); S.ui({ panel: 'help' }); }}>How to play</button><button className="btn" onClick={() => setSettings(true)}>Settings</button><button className="btn" onClick={() => { setPaused(false); S.ui({ panel: 'results' }); }}>Standings</button><button className="btn" onClick={onMenu}>Leave the race</button></div></div>}
      {settingsOpen && <SettingsPanel onClose={() => setSettings(false)} />}
      <TipHost />
    </div>
  );
}

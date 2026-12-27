import { useEffect, useReducer, useRef, useState } from 'react';
import { sceneProbe, WorldView } from './ui/WorldView';
import { markerProbe } from './ui/MiniMap';
import { StoreProvider, useSettings } from './ui/common';
import { HelpPanel, MainMenu, ObserveSetup, OnlineScreen, SettingsPanel, SingleSetup } from './ui/Menu';
import { Race } from './ui/Race';
import { startLocal } from './session/local';
import { Online } from './session/remote';
import type { GameStore } from './session/store';
import { sound } from './audio';

type Screen = 'menu' | 'single' | 'observe' | 'online' | 'race';
/** Read by the browser tests to compare what is drawn with the state of the race. */
declare global { interface Window { __race?: { store: GameStore | null; markers: typeof markerProbe; scene: typeof sceneProbe } } }

/** An AI race that plays quietly behind the menus. The menu comes first: the island is built once it can be used, and fades in when it is painted. */
function Attract() {
  const [store, setStore] = useState<GameStore | null>(null), [shown, setShown] = useState(false);
  useEffect(() => {
    let own: GameStore | null = null;
    const start = setTimeout(() => { own = startLocal({ mode: 'observe', seed: 20260 + Math.floor(Math.random() * 40), countdown: 0, warmup: 40 + Math.random() * 420 }); setStore(own); }, 260);
    const look = setInterval(() => { if (sceneProbe.scene?.painted) { setShown(true); clearInterval(look); } }, 120);
    return () => { clearTimeout(start); clearInterval(look); own?.dispose(); };
  }, []);
  return <div className={shown ? 'attract on' : 'attract'}>{store && <StoreProvider value={store}><WorldView store={store} /></StoreProvider>}</div>;
}

export function App() {
  const s = useSettings();
  const [screen, setScreen] = useState<Screen>('menu'), [local, setLocal] = useState<GameStore | null>(null), [over, setOver] = useState<'settings' | 'help' | null>(null), [watch, setWatch] = useState(false);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const net = useRef<Online | null>(null), returning = useRef(Online.savedSeat() !== null), last = useRef<Parameters<typeof startLocal>[0] | null>(null);

  useEffect(() => { document.documentElement.style.setProperty('--ui', String(s.uiScale)); }, [s.uiScale]);
  const connect = (back = false) => { if (net.current) return; net.current = new Online(undefined, back); net.current.subscribe(redraw); };
  useEffect(() => { if (!returning.current) return; returning.current = false; connect(true); setScreen('online'); }, []);
  const begin = (o: Parameters<typeof startLocal>[0]) => { local?.dispose(); last.current = o; setLocal(startLocal({ ...o, hold: true })); setScreen('race'); };
  const menu = () => { local?.dispose(); setLocal(null); net.current?.leave(); net.current?.close(); net.current = null; setScreen('menu'); };
  const online = (observe: boolean) => { setWatch(observe); connect(); setScreen('online'); };
  const live = screen === 'race' ? local : screen === 'online' ? net.current?.store ?? null : null;
  // Every page of the menu and every beginning race is heard. The very first page comes before any sound is allowed.
  const shown = useRef(screen);
  useEffect(() => { if (live) sound.play('ui/race-start'); else if (shown.current !== screen) sound.play('ui/menu-appear'); shown.current = live ? 'race' : screen; }, [screen, live?.uid]);
  useEffect(() => { if (over !== 'help') return; sound.play('ui/panel-open'); return () => { sound.play('ui/panel-close'); }; }, [over]);
  window.__race = { store: live, markers: markerProbe, scene: sceneProbe };

  if (live) return <Race key={live.uid} store={live} net={screen === 'online' ? net.current! : undefined} onMenu={menu}
    onAgain={screen === 'race' ? () => begin({ ...last.current!, seed: Math.floor(Math.random() * 999_999) + 1 }) : net.current?.lobby?.players.find((p) => p.id === net.current!.you)?.host ? () => net.current!.again() : undefined}
    onSeed={(seed) => begin({ ...last.current!, seed })} />;
  return (
    <div className="front">
      <Attract />
      <div className="front-v" />
      {screen === 'menu' && <MainMenu go={(k) => { if (k === 'settings' || k === 'help') setOver(k); else if (k === 'online') online(false); else setScreen(k); }} />}
      {screen === 'single' && <SingleSetup back={() => setScreen('menu')} start={(o) => begin({ mode: 'single', ...o })} />}
      {screen === 'observe' && <ObserveSetup back={() => setScreen('menu')} start={(seed) => begin({ mode: 'observe', seed })} online={() => online(true)} />}
      {screen === 'online' && net.current && <OnlineScreen net={net.current} observe={watch} back={menu} />}
      {over === 'settings' && <SettingsPanel onClose={() => setOver(null)} />}
      {over === 'help' && <HelpPanel onClose={() => setOver(null)} />}
    </div>
  );
}

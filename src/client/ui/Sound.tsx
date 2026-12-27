import { useSyncExternalStore } from 'react';
import { sound } from '../audio';
import { captions } from '../audio/captions';
import type { SliderId, SoundId } from '../audio/types';
import { saveSound, settings, SOUND } from '../settings';
import { cx, useSettings } from './common';

const SLIDERS: [SliderId, string, SoundId][] = [['ambience', 'Environmental ambience', 'environment/bird'], ['character', 'Character', 'footsteps/grass-run'], ['vehicle', 'Vehicles', 'vehicles/horn'], ['combat', 'Combat', 'combat/block'], ['interface', 'Interface', 'ui/confirm'], ['notification', 'Notifications', 'events/checkpoint'], ['weather', 'Weather', 'weather/gust']];
type Option = 'spatial' | 'calm' | 'heartbeat' | 'soft' | 'background' | 'captions';
const OPTIONS: [Option, string][] = [['spatial', 'Spatial audio: sounds come from their direction'], ['calm', 'Reduce repetitive sounds, such as footsteps and breathing'], ['heartbeat', 'Heartbeat when a racer is exhausted'], ['soft', 'Reduce loud impacts'], ['background', 'Keep playing when this tab is in the background'], ['captions', 'Show important sounds as text']];

function Volume({ label, value, set, sample, id }: { label: string; value: number; set: (v: number) => void; sample: SoundId; id: string }) {
  const hear = () => { sound.play(sample); };
  return <label className="range snd">{label}<input type="range" min={0} max={1} step={0.05} value={value} data-volume={id} onChange={(e) => set(Number(e.target.value))} onPointerUp={hear} onKeyUp={hear} /><b>{Math.round(value * 100)}%</b></label>;
}
/** The sound part of the settings. Every change is heard at once and kept in this browser. */
export function SoundPanel() {
  const s = useSettings().sound;
  return (
    <>
      <h4>Sound</h4>
      <label className="check"><input type="checkbox" checked={s.muted} data-option="muted" onChange={(e) => saveSound({ muted: e.target.checked })} />Mute all sound</label>
      <Volume id="master" label="Master volume" value={s.master} set={(master) => saveSound({ master })} sample="events/good" />
      {SLIDERS.map(([k, l, q]) => <Volume key={k} id={k} label={l} value={s.sliders[k]} set={(v) => saveSound({ sliders: { ...settings.sound.sliders, [k]: v } })} sample={q} />)}
      {OPTIONS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={s[k]} data-option={k} onChange={(e) => saveSound({ [k]: e.target.checked })} />{l}</label>)}
      <div><button className="btn sm" data-snd="ui/confirm" onClick={() => saveSound(SOUND)}>Reset sound to defaults</button></div>
    </>
  );
}

/** Warnings that can be heard, written down for everybody who does not hear them. The arrow shows where they come from. */
export function Captions() {
  const list = useSyncExternalStore(captions.subscribe, () => captions.list);
  if (!list.length) return null;
  return <ul className="snd-cap" aria-label="Sounds" data-testid="captions">{list.map((c) => <li key={c.key} className={cx(c.side < -0.3 && 'l', c.side > 0.3 && 'r')}>{c.side < -0.3 && <i aria-label="on the left">◀</i>}<span>{c.text}</span>{c.side > 0.3 && <i aria-label="on the right">▶</i>}</li>)}</ul>;
}

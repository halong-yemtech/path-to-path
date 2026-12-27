import { useEffect, useState } from 'react';
import type { Ease } from '../../../shared/sim/journey/state';
import { sound } from '../../audio';
import { bind, codeName, KEY_LIST, keysOf, RESERVED, resetKeys, type Action } from '../../keys';
import { saveSettings } from '../../settings';
import { cx, useSettings } from '../common';

const EASES: [Ease, string, string][] = [['action', 'Action', 'Real-time challenges with normal timing'], ['relaxed', 'Relaxed', 'More time, wider windows, fewer key presses'], ['choice', 'Decisions only', 'No timing at all: your attributes decide']];
/** Settings that belong to playing by hand. */
export function PlaySettings() {
  const s = useSettings();
  return (
    <>
      <div className="jn-seg" data-snd="ui/switch" role="radiogroup" aria-label="Steering">{([['road', 'Along the road'], ['screen', 'By the screen']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={s.steer === k} className={cx(s.steer === k && 'on')} onClick={() => saveSettings({ steer: k })}>{l}</button>)}</div>
      <p className="note">{s.steer === 'road' ? 'Forward always means onward, left and right are seen from your racer.' : 'Each key moves your racer in that direction on the screen.'}</p>
      <h4>Skill challenges</h4>
      <div className="jn-seg" data-snd="ui/switch" role="radiogroup" aria-label="Skill challenges">{EASES.map(([k, l]) => <button key={k} role="radio" aria-checked={s.ease === k} className={cx(s.ease === k && 'on')} onClick={() => saveSettings({ ease: k })}>{l}</button>)}</div>
      <p className="note">{EASES.find((q) => q[0] === s.ease)![2]}.</p>
    </>
  );
}
/** Every key can be changed: click it, then press the new one. */
export function KeySettings() {
  useSettings();
  const [wait, setWait] = useState<Action | null>(null), [note, setNote] = useState('');
  useEffect(() => {
    if (!wait) return;
    const down = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { setWait(null); return; }
      if (RESERVED.test(e.code)) { setNote(`${codeName(e.code)} has a fixed job. Choose another key.`); return; }
      const lost = bind(wait, e.code);
      setNote(lost ? `${codeName(e.code)} is no longer used for "${KEY_LIST.find((k) => k.id === lost)!.label}".` : '');
      setWait(null); sound.play('ui/confirm');
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [wait]);
  return (
    <div className="jn-keys" data-testid="keys">
      {(['Moving', 'Doing', 'Windows'] as const).map((g) => <div key={g}><b className="jn-h5">{g}</b>{KEY_LIST.filter((k) => k.group === g).map((k) => (
        <button key={k.id} className={cx('jn-key', wait === k.id && 'wait')} onClick={() => { setWait(wait === k.id ? null : k.id); setNote(''); }} title={k.tip} data-action={k.id}>
          <span>{k.label}</span>{wait === k.id ? <em>Press a key</em> : keysOf(k.id).length ? [...new Set(keysOf(k.id).map(codeName))].map((c) => <kbd key={c}>{c}</kbd>) : <em className="down">No key</em>}
        </button>))}</div>)}
      <p className="note" role="status">{note || 'Numbers choose answers and use the pack. Esc closes windows.'}</p>
      <button className="btn sm" onClick={() => { resetKeys(); setNote(''); }}>Usual keys</button>
    </div>
  );
}

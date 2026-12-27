import type { AudioManager } from './engine';
import type { SoundId } from './types';

interface Host { audio: AudioManager | null; play(id: SoundId): boolean }
const PRESS = 'button, a[href], summary, [role=button], .check';

/**
 * Sounds of buttons, boxes and sliders for the whole page at once, so that no button can be forgotten: a soft tick when
 * the pointer arrives, a press, and a release. `data-snd` names another sound for the release ("none" for silence),
 * `data-no` the sound of a button that cannot be used right now.
 */
export function bindInterface(host: Host): void {
  // Steering is not pressing buttons: a tick with every change of direction would drown the race.
  const find = (e: Event) => { const el = e.target instanceof Element ? e.target.closest<HTMLElement>(PRESS) : null; return el?.closest('[data-snd-quiet]') ? null : el; };
  const dead = (el: HTMLElement) => (el instanceof HTMLButtonElement && el.disabled) || el.getAttribute('aria-disabled') === 'true';
  let over: Element | null = null, before = 0;
  document.addEventListener('pointerover', (e) => { const el = find(e); if (el === over) return; over = el; if (el && e.pointerType === 'mouse' && !dead(el)) host.play('ui/hover'); });
  document.addEventListener('focusin', (e) => { const el = find(e); if (el && el.matches(':focus-visible') && el !== over) host.play('ui/hover'); });
  // Listening on the way down: some buttons stop the event for themselves.
  document.addEventListener('pointerdown', (e) => { const el = find(e); if (el && e.button === 0) host.play(dead(el) ? ((el.dataset.no as SoundId | undefined) ?? 'ui/denied') : 'ui/click'); }, true);
  document.addEventListener('click', (e) => { before = host.audio?.stats.played ?? 0; if (e.detail === 0 && find(e) && !dead(find(e)!)) host.play('ui/click'); if (e.detail === 0) before = host.audio?.stats.played ?? 0; }, true);
  window.addEventListener('click', (e) => {
    const el = find(e); if (!el || dead(el) || el.matches('.check')) return;
    const own = el.closest<HTMLElement>('[data-snd]')?.dataset.snd;
    if (own === 'none') return;
    // Whoever has already answered in a way of their own needs no second sound.
    if (own) host.play(own as SoundId); else if ((host.audio?.stats.played ?? 0) === before) host.play('ui/release');
  });
  document.addEventListener('change', (e) => { const t = e.target; if (t instanceof HTMLInputElement && t.type === 'checkbox') host.play(t.checked ? 'ui/toggle-on' : 'ui/toggle-off'); else if (t instanceof HTMLSelectElement) host.play('ui/switch'); });
  document.addEventListener('input', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'range') host.play('ui/slider'); });
}

import { settings, onSettings } from '../settings';
import { captions } from './captions';
import { AudioManager, SILENT, type Options, type SoundSettings } from './engine';
import { bindInterface } from './interface';
import { MenuSound } from './menu';
import { WebOutput } from './output';
import type { RaceSound } from './race';
import type { Manifest, SoundId } from './types';

/** Something that is listened to: the menus, or a race. */
export interface Scene { update(dt: number): void; dispose(): void }
/** Read by the browser tests, which cannot hear. */
declare global { interface Window { __sound?: Sound } }
const BASE = `${import.meta.env.BASE_URL}assets/audio/`;

/**
 * The sound of the whole game. There is one of it. It reads the manifest, waits for the first touch (browsers do not
 * allow sound before that), and then lets one scene after the other speak.
 */
class Sound {
  audio: AudioManager | null = null;
  out: WebOutput | null = null;
  /** The race that is being listened to, for the parts of the interface that know something first. */
  race: RaceSound | null = null;
  private make: ((a: AudioManager) => Scene) | null = null; private scene: Scene | null = null;
  private last = 0; private timer = 0; private greeted = false; private pointer = 0; private started = false;

  /** Called once when the page opens. */
  init(): void {
    if (this.started) return; this.started = true; window.__sound = this;
    void fetch(`${BASE}manifest.json`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json() as Promise<Manifest>; }).then((m) => {
      this.audio = new AudioManager(m, SILENT, settings.sound); this.audio.onCaption = (c) => captions.add(c);
      if (navigator.userActivation?.hasBeenActive) this.unlock();
      this.next();
    }).catch((e: unknown) => { console.warn('The game stays silent: the sound manifest could not be read.', e); });
    for (const k of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(k, () => { if (k !== 'keydown') this.pointer = performance.now(); this.unlock(); }, { capture: true, passive: true });
    onSettings(() => { this.audio?.apply(settings.sound); this.awake(); });
    document.addEventListener('visibilitychange', () => this.awake());
    bindInterface(this);
    const frame = () => { requestAnimationFrame(frame); this.tick(1); }; requestAnimationFrame(frame);
  }
  /** Starts the audio of the browser, or wakes it up again. */
  private unlock(): void {
    const a = this.audio; if (!a) return;
    if (!this.out) {
      try { this.out = new WebOutput(BASE, a.m.mix.memory); } catch { return; }
      a.connect(this.out); this.load('ui/'); if (this.race) this.load('');
    }
    if (this.out.ctx.state !== 'running' && !this.asleep) void this.out.ctx.resume();
    if (!this.greeted) { this.greeted = true; if (!this.race) a.play('ui/startup'); }
  }
  private get asleep(): boolean { return document.hidden && !settings.sound.background; }
  /** In a hidden tab the sound stops, unless the player wants it to go on. Then a slow timer takes over from the pictures. */
  private awake(): void {
    clearInterval(this.timer); this.timer = 0;
    if (!this.out) return;
    if (this.asleep) { void this.out.ctx.suspend(); return; }
    if (this.out.ctx.state !== 'running') void this.out.ctx.resume();
    if (document.hidden) this.timer = window.setInterval(() => { this.race?.behind(); this.tick(0.4); }, 200);
  }
  private tick(longest: number): void {
    const now = performance.now(), dt = Math.min(longest, (now - this.last) / 1000); this.last = now;
    if (!this.audio || dt <= 0) return;
    // A mistake in the sound must never stop the game.
    try { this.scene?.update(dt); } catch (e) { if (!this.broken) { this.broken = true; console.error('Sound', e); } }
    this.audio.tick(dt);
  }
  private broken = false;
  /** Fetches the short sounds in advance, the important ones first. Loops are fetched when they are needed. */
  private load(start: string): void {
    if (!this.audio || !this.out || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const l = Object.entries(this.audio.m.sounds).filter(([id, d]) => id.startsWith(start) && !d.loop).sort((a, b) => b[1].priority - a[1].priority);
    this.out.prefetch(l.flatMap(([, d]) => Array.from({ length: d.takes }, (_, i) => d.file.replace('{n}', String(i + 1)))));
  }

  /** Listen to a race. Returns how to stop. */
  listen(make: (a: AudioManager) => RaceSound): () => void {
    const m = (a: AudioManager) => (this.race = make(a)); this.make = m; this.next(); this.load('');
    return () => { if (this.make === m) { this.make = null; this.race = null; this.next(); } };
  }
  private next(): void { const a = this.audio; if (!a) return; this.scene?.dispose(); captions.clear(); this.scene = this.make ? this.make(a) : new MenuSound(a); }

  play(id: SoundId, o?: Options): boolean { return this.audio?.play(id, o) ?? false; }
  /** The answer to a key. A pointer has already been heard when it went down. */
  tap(id: SoundId = 'ui/click'): void { if (id !== 'ui/click' || performance.now() - this.pointer > 500) this.play(id); }
  get settings(): SoundSettings { return settings.sound; }
}
export const sound = new Sound();

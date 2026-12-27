import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECIPES } from '../scripts/audio/recipes';
import { AudioManager, falloff, SILENT } from '../src/client/audio/engine';
import { CHANNELS, type SoundId } from '../src/client/audio/types';
import { restore, SOUND as DEFAULTS } from '../src/client/settings';
import { BUILDINGS } from '../src/shared/data/buildings';
import { HAZARDS } from '../src/shared/data/challenges';
import { JOURNEY } from '../src/shared/data/encounters';
import { OBSTACLES } from '../src/shared/data/obstacles';
import { REGIONS, TERRAIN } from '../src/shared/data/terrain';
import { FAULTS, VEHICLES } from '../src/shared/data/vehicles';
import { COMBAT_ACTIONS } from '../src/shared/sim/types';
import { WEATHER } from '../src/shared/sim/formulas';
import { dice, FOLDER, manifest as M, Notebook, SOUND, seconds } from './audio.helpers';

const FOLDERS = ['ui', 'characters', 'footsteps', 'environment', 'vehicles', 'combat', 'items', 'abilities', 'weather', 'interactions', 'events', 'victory'];
const files = FOLDERS.flatMap((f) => readdirSync(path.join(FOLDER, f)).map((n) => `${f}/${n}`)), all = Object.entries(M.sounds);
const takes = (id: string) => Array.from({ length: M.sounds[id].takes }, (_, i) => M.sounds[id].file.replace('{n}', String(i + 1)));
/** Every sound id anywhere inside a table of the manifest. */
const named = (v: unknown): string[] => (typeof v === 'string' ? (/^[a-z]+\/[a-z0-9-]+\*?$/.test(v) ? [v] : []) : v && typeof v === 'object' ? Object.values(v).flatMap(named) : []);
const spread = (id: string) => (id.endsWith('-*') ? ['a', 'b'].map((v) => id.slice(0, -1) + v) : M.sounds[id] ? [id] : ['a', 'b'].map((v) => `${id}-${v}`));
const source = (dir: string): string => readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? source(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? readFileSync(path.join(dir, e.name), 'utf8') : '')).join('\n');
const make = (s = {}) => { const out = new Notebook(), a = new AudioManager(M, out, { ...SOUND, ...s }, dice(5)); return { out, a, go: (secs: number, each?: () => void) => { for (let t = 0; t < secs; t += 0.05) { each?.(); a.tick(0.05); out.t += 0.05; } } }; };

describe('sound files and their manifest', () => {
  it('has a file for every take, and no file that nobody plays', () => {
    const wanted = all.flatMap(([id]) => takes(id));
    expect(wanted.filter((f) => !existsSync(path.join(FOLDER, f)))).toEqual([]);
    expect(files.filter((f) => !wanted.includes(f))).toEqual([]);
    expect(files.filter((f) => { const s = statSync(path.join(FOLDER, f)).size; return s < 400 || s > (f === 'victory/triumph.mp3' ? 500_000 : 400_000); })).toEqual([]);
    expect(files.length).toBeGreaterThan(900);
  });
  it('matches the recipes that the files are made from', () => {
    const made = Object.entries(RECIPES).flatMap(([f, l]) => Object.entries(l).map(([id, s]) => `${f}/${id} ${s.n} ${!!s.loop}`)).sort();
    expect(all.map(([id, d]) => `${id} ${d.takes} ${!!d.loop}`).sort()).toEqual(made);
  });
  it('describes every sound completely and sensibly', () => {
    for (const [id, d] of all) {
      expect(FOLDERS, id).toContain(id.split('/')[0]); expect(CHANNELS, id).toContain(d.channel); expect(d.event.length, id).toBeGreaterThan(3);
      expect(d.volume > 0 && d.volume <= 1 && d.pitch >= 0 && d.pitch <= 0.12 && d.max >= 1 && d.max <= 12 && d.distance >= 0 && d.distance <= 300 && d.cooldown >= 0, id).toBe(true);
      expect([1, 2, 3, 4], id).toContain(d.priority); expect(d.file.includes('{n}'), id).toBe(d.takes > 1);
      if (typeof d.loop === 'number') expect(seconds(takes(id)[0]), id).toBeGreaterThan(d.loop + 0.1);
    }
  });
  it('has at least four different takes for everything that is heard all the time', () => {
    for (const [id, d] of all) if (id.startsWith('footsteps/') && d.often && !/rattle|cloth|backpack/.test(id)) expect(d.takes, id).toBeGreaterThanOrEqual(4);
    for (const v of ['a', 'b']) for (const k of ['easy', 'moderate', 'heavy', 'exhausted']) expect(M.sounds[`characters/breath-${k}-${v}`].takes).toBeGreaterThanOrEqual(4);
  });
  it('connects every sound to something in the game, and names no sound that does not exist', () => {
    const code = source('src/client'), used = new Set([...named(M.triggers), ...[...code.matchAll(/['"`]((?:ui|characters|footsteps|environment|vehicles|combat|items|abilities|weather|interactions|events|victory)\/[a-z0-9-]+\*?)['"`]/g)].map((q) => q[1])].filter((q) => !q.endsWith('-')).flatMap(spread));
    expect([...used].filter((id) => !M.sounds[id])).toEqual([]);
    expect(all.map(([id]) => id).filter((id) => !used.has(id) && !id.startsWith('items/find-'))).toEqual([]);
  });
  it('has an answer for everything the game can contain', () => {
    const T = M.triggers, has = (table: object, keys: string[], what: string) => expect(keys.filter((k) => !(k in table)), what).toEqual([]);
    has(T.regions, Object.keys(REGIONS), 'regions'); has(T.ground, Object.keys(TERRAIN), 'ground'); has(T.weather, Object.keys(WEATHER), 'weather'); has(T.buildings, Object.keys(BUILDINGS), 'buildings');
    has(T.vehicles, Object.keys(VEHICLES), 'vehicles'); has(T.faults, Object.keys(FAULTS), 'faults'); has(T.obstacles, Object.keys(OBSTACLES), 'obstacles'); has(T.hazards, HAZARDS.map((h) => h.id), 'hazards'); has(T.combat, [...COMBAT_ACTIONS], 'combat');
    has(T.encounters, [...new Set(Object.values(JOURNEY).map((e) => e.sound ?? (e.sudden ? 'danger' : 'talk')))], 'encounters');
    expect(T.voices.length).toBe(15);
    for (const r of T.rules) expect(() => new RegExp(r.match), r.match).not.toThrow();
  });
  it('waits for texts that the rules of the game still write', () => {
    // Some lines are put together from smaller pieces, so each piece is looked up on its own.
    const rules = source('src/shared').replaceAll("\\'", "'").toLowerCase(), built = ['lost in a fight', 'used mystery'];
    const pieces = [...M.triggers.rules, ...M.triggers.notes].flatMap((r) => r.match.split(/\\.|\[[^\]]*\]|\?:|.\?|[\^$().*+?|:]/).map((w) => w.trim().toLowerCase()).filter((w) => w.length > 3));
    expect(pieces.length).toBeGreaterThan(200); expect(pieces.filter((w) => !rules.includes(w) && !built.some((b) => w.endsWith(b)))).toEqual([]);
  });
  it('tells a new friend from a new enemy', () => {
    const plays = (t: string) => M.triggers.rules.find((r) => r.kind === 'coop' && new RegExp(r.match).test(`Dr. Hale is now ${t} toward you`))?.play;
    for (const t of ['friendly', 'trusted', 'close']) expect(plays(t), t).toEqual(['interactions/help']); for (const t of ['unfriendly', 'hostile']) expect(plays(t), t).toEqual(['events/bad']);
  });
  it('writes every sudden danger on the screen as well', () => {
    for (const id of ['events/critical', 'events/danger', 'interactions/tree-fall', 'interactions/rockslide', 'interactions/bridge-collapse', 'environment/growl', 'vehicles/battery-warning', 'events/warn-storm', 'events/warn-flood']) expect(M.sounds[id].caption, id).toBeTruthy();
  });
});

describe('audio manager', () => {
  it('gets quieter and duller with distance, and is silent at the end of its reach', () => {
    expect(falloff(2, 60)).toBe(1); expect(falloff(60, 60)).toBe(0); expect(falloff(20, 60)).toBeGreaterThan(falloff(40, 60));
    const { out, a } = make(), id = 'footsteps/asphalt'; a.play(id, { at: { x: 1, y: 0 } }); a.play(id, { at: { x: 25, y: 0 } }); expect(a.play(id, { at: { x: 90, y: 0 } })).toBe(false);
    expect(out.heard.length).toBe(2); expect(out.heard[1].gain).toBeLessThan(out.heard[0].gain * 0.5); expect(out.heard[1].cut).toBeLessThan(out.heard[0].cut);
  });
  it('places sounds left and right, or in the middle when spatial audio is off', () => {
    const { out, a } = make(), b = make({ spatial: false }), l = { at: { x: -20, y: 0 } }, r = { at: { x: 20, y: 0 } };
    a.play('footsteps/mud', l); a.play('footsteps/mud', r); b.a.play('footsteps/mud', l);
    expect(out.heard[0].pan).toBeLessThan(-0.4); expect(out.heard[1].pan).toBeGreaterThan(0.4); expect(b.out.heard[0].pan).toBe(0);
  });
  it('never plays the same take twice in a row and varies the pitch a little', () => {
    const { out, a, go } = make(); for (let i = 0; i < 40; i++) { a.play('footsteps/gravel'); go(0.3); }
    for (let i = 1; i < 40; i++) expect(out.heard[i].url).not.toBe(out.heard[i - 1].url);
    expect(new Set(out.heard.map((h) => h.url)).size).toBe(5); expect(new Set(out.heard.map((h) => h.rate)).size).toBeGreaterThan(30);
    for (const h of out.heard) expect(Math.abs(h.rate - 1)).toBeLessThanOrEqual(M.sounds['footsteps/gravel'].pitch + 1e-9);
  });
  it('keeps cooldowns, and limits how many of a kind sound at once', () => {
    const { out, a, go } = make(); expect(a.play('events/overtake')).toBe(true); expect(a.play('events/overtake')).toBe(false); go(3); expect(a.play('events/overtake')).toBe(true);
    for (let i = 0; i < 30; i++) a.play('footsteps/asphalt', { volume: 0.5 + i * 0.01 }); go(0.05);
    expect(out.live.filter((h) => h.id === 'footsteps/asphalt').length).toBeLessThanOrEqual(M.sounds['footsteps/asphalt'].max + 1);
  });
  it('makes room for what matters: a warning is always heard', () => {
    const { out, a } = make(), few = all.filter(([, d]) => !d.loop && d.priority <= 3 && d.cooldown < 1).map(([id]) => id as SoundId); for (const id of few) a.play(id, { rank: -1 }); for (const id of few) a.play(id);
    expect(a.count).toBeLessThanOrEqual(M.mix.voices.total); expect(a.play('events/critical')).toBe(true); expect(out.heard.at(-1)!.id).toBe('events/critical'); expect(a.count).toBeLessThanOrEqual(M.mix.voices.total + 1);
  });
  it('steps back for warnings and swells up again', () => {
    const { out, a, go } = make(); go(0.5); const before = out.levels.get('ambience')!; a.play('events/danger'); go(0.6); expect(out.levels.get('ambience')!).toBeLessThan(before * 0.7); expect(out.levels.get('notifications')).toBeCloseTo(M.mix.channels.notifications, 2); go(5); expect(out.levels.get('ambience')!).toBeGreaterThan(before * 0.95);
  });
  it('ends a loop as soon as nobody asks for it any more, and starts it once', () => {
    const { out, a, go } = make(); go(3, () => a.hold('land', 'environment/forest')); expect(out.heard.length).toBe(1); expect(out.live.length).toBe(1); expect(out.heard[0].gain).toBeCloseTo(M.sounds['environment/forest'].volume, 2);
    go(0.2); expect(a.loops).toEqual([]); go(2); expect(out.live.length).toBe(0);
  });
  it('ends several loops at the same moment', () => { const { a, go } = make(), l = ['environment/forest', 'environment/river', 'environment/night', 'weather/rain-light']; go(1, () => l.forEach((id) => a.hold('land', id))); expect(a.loops.length).toBe(4); a.tick(0.05); expect(a.loops).toEqual([]); });
  it('fades loops in from nothing', () => { const { out, a, go } = make(); a.hold('land', 'environment/forest'); expect(out.heard[0].gain).toBe(0); go(0.5, () => a.hold('land', 'environment/forest')); expect(out.heard[0].gain).toBeGreaterThan(0.02); expect(out.heard[0].gain).toBeLessThan(M.sounds['environment/forest'].volume * 0.6); });
  it('obeys the settings at once', () => {
    const { out, a, go } = make(); a.apply({ ...SOUND, muted: true }); expect(out.volume).toBe(0); a.apply({ ...SOUND, master: 0.5 }); expect(out.volume).toBeGreaterThan(0.2); expect(out.volume).toBeLessThan(0.5);
    for (const [slider, channels] of Object.entries(M.mix.sliders)) { a.apply({ ...SOUND, sliders: { ...SOUND.sliders, [slider]: 0 } }); for (const c of CHANNELS) expect(out.levels.get(c) === 0, `${slider} ${c}`).toBe(channels.includes(c)); }
    expect(Object.values(M.mix.sliders).flat().sort()).toEqual([...CHANNELS].sort());
    a.apply({ ...SOUND, heartbeat: false }); expect(a.play('characters/heartbeat')).toBe(false); a.apply(SOUND); expect(a.play('characters/heartbeat')).toBe(true);
    a.play('events/go'); const loud = out.heard.at(-1)!; go(4); a.apply({ ...SOUND, soft: true }); a.play('events/go'); expect(out.heard.at(-1)!.gain).toBeLessThan(loud.gain * 0.7); expect(out.heard.at(-1)!.cut).toBeLessThan(3000);
    go(1); a.play('footsteps/gravel'); const step = out.heard.at(-1)!.gain; a.apply({ ...SOUND, calm: true }); a.play('footsteps/gravel'); expect(out.heard.at(-1)!.gain).toBeLessThan(step);
  });
  it('writes warnings down, with their direction, also while it is muted or not allowed to play', () => {
    const seen: string[] = [], a = new AudioManager(M, SILENT, { ...SOUND, muted: true }); a.onCaption = (c) => seen.push(`${c.text} ${Math.sign(Math.round(c.side * 2))}`);
    a.play('interactions/rockslide', { at: { x: -30, y: 0 } }); a.play('events/critical', { caption: 'Eat something soon' }); a.play('environment/growl', { quiet: true }); expect(seen).toEqual(['Rocks are falling -1', 'Eat something soon 0']);
    a.apply({ ...SOUND, captions: false }); a.play('interactions/tree-fall'); expect(seen.length).toBe(2);
  });
  it('goes on when the browser allows sound later', () => { const { a, out, go } = make(); a.connect(SILENT); go(1, () => a.hold('land', 'environment/cave')); expect(out.heard.length).toBe(0); a.connect(out); go(1, () => a.hold('land', 'environment/cave')); expect(out.heard.map((h) => h.id)).toEqual(['environment/cave']); });
});

describe('sound settings', () => {
  it('takes over the volume of older versions and completes what is missing', () => {
    expect(restore(null).sound).toEqual(DEFAULTS); expect(restore('nonsense').sound).toEqual(DEFAULTS); expect(restore('null').sound).toEqual(DEFAULTS);
    const old = restore(JSON.stringify({ name: 'Kim', volume: 0.2, muted: true })); expect(old.name).toBe('Kim'); expect(old.sound.master).toBe(0.2); expect(old.sound.muted).toBe(true); expect('volume' in old).toBe(false);
    const half = restore(JSON.stringify({ sound: { calm: true, sliders: { combat: 0.1 } } })).sound; expect(half.calm).toBe(true); expect(half.sliders.combat).toBe(0.1); expect(half.sliders.weather).toBe(DEFAULTS.sliders.weather); expect(half.heartbeat).toBe(true);
  });
});

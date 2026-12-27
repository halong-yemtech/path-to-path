/**
 * Browser tests against the production build and the real server.
 *   npm run build && npm run test:e2e              every part
 *   npm run test:e2e -- observe                    one part: start, observe, follow, single, company, journey, controls, places, touch, online, audio, raceaudio or watchaudio
 *   E2E_DIST=folder npm run test:e2e              a build in another folder than dist
 * Uses installed Google Chrome. Set E2E_CHANNEL=msedge for Edge, or E2E_CHANNEL= to use Playwright's own browser.
 * E2E_ARGS passes extra browser flags, for example "--enable-gpu --use-angle=gl-egl" to draw on the GPU.
 */
import { existsSync, mkdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import type { AudioManager } from '../src/client/audio/engine';
import type { WebOutput } from '../src/client/audio/output';
import type { WorldScene } from '../src/client/game/WorldScene';
import type { GameStore } from '../src/client/session/store';
import { createGameServer } from '../src/server/index';
import type { MomentId } from '../src/shared/data/moments';

interface Hook { store: GameStore; markers: { mini: () => { id: number; x: number; y: number }[] }; scene: { scene: WorldScene | null } }
/** The game's test hook, aliased in every page by the init script below. */
declare const race: Hook;
/** The sound of the page, and what the audio part of these tests writes down about it. */
declare const snd: { audio: AudioManager | null; out: WebOutput | null };
declare const only: AudioManager['start'];
declare const ear: { heard: string[]; loops: Set<string>; peak: number; sum: number; frames: number };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = process.env.E2E_DIST ?? path.join(root, 'dist'), shots = path.join(root, 'test-output');
if (!existsSync(path.join(dist, 'index.html'))) { console.error('No production build found. Run "npm run build" first.'); process.exit(1); }
mkdirSync(shots, { recursive: true });

let failed = 0, passed = 0, n = 0;
const errors: string[] = [];
const check = (name: string, ok: boolean, info: unknown = '') => { if (ok) passed++; else failed++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${info === '' || ok ? '' : ` ${JSON.stringify(info)}`}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const server = createGameServer({ dist });
await new Promise<void>((r) => server.http.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}/`;

async function open(browser: Browser, name: string, width = 1280, height = 720, known = true, hasTouch = false): Promise<Page> {
  const c = await browser.newContext({ viewport: { width, height }, hasTouch });
  await c.addInitScript(([n, seenHelp]) => {
    (globalThis as { __name?: unknown }).__name = (f: unknown) => f;
    Object.defineProperty(globalThis, 'race', { get: () => window.__race });
    Object.defineProperty(globalThis, 'snd', { get: () => window.__sound });
    try { if (!localStorage.getItem('great-wild-race.settings')) localStorage.setItem('great-wild-race.settings', JSON.stringify({ seenHelp, name: n })); } catch { /* about:blank */ }
  }, [name, known] as const);
  const p = await c.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => { errors.push(`${name}: ${e.message}`); });
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  await p.goto(url);
  return p;
}
const ready = (p: Page) => p.waitForFunction(() => race?.store?.latest.length === 15 && document.querySelectorAll('.board li').length === 15);
/** Where a minimap marker is once the map has stopped sliding. */
async function settled(p: Page, id: number): Promise<{ x: number; y: number }> {
  let last = { x: -99, y: -99 };
  // The map holds still while the pointer is on it, as it does for a player.
  const box = (await p.locator('[data-testid=minimap]').boundingBox())!;
  await p.mouse.move(box.x + 60, box.y + 30); await p.mouse.move(box.x + 64, box.y + 34);
  for (let n = 0; n < 40; n++) {
    const m = await p.evaluate((i) => race.markers.mini().find((q) => q.id === i)!, id);
    if (Math.hypot(m.x - last.x, m.y - last.y) < 0.6) return m;
    last = m; await sleep(90);
  }
  return last;
}
const skip = (p: Page, s: number) => p.evaluate((n) => race.store.session!.dev!.skip(n), s);

/** The first minute, as somebody sees it who has never played. */
async function start(browser: Browser): Promise<void> {
  console.log('The start');
  const p = await open(browser, 'Nora', 1280, 720, false), go = async () => { await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '11'); await p.click('text=To the starting line'); await ready(p); };
  await go();
  const screen = p.locator('[data-testid=start]'), before = await p.evaluate(() => race.store.t);
  check('a new player reads three tips before the start', await screen.locator('li').count() === 3 && await screen.locator('button').count() === 1);
  await p.waitForFunction(() => race.scene.scene?.painted); await sleep(1500);
  check('the clock stands still behind them, however long that takes', await p.evaluate(() => race.store.waiting && race.store.panel === null) && await p.evaluate(() => race.store.t) === before);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !race.store.waiting); await screen.waitFor({ state: 'detached', timeout: 3000 });
  check('then the countdown runs in full view', await p.evaluate(() => race.store.phase === 'countdown') && await p.locator('.count').count() === 1);
  check('a hint says how to sprint', /Shift/.test(await p.locator('[data-testid=coach]').innerText()));
  const line = await p.evaluate(() => { const S = race.store, v = race.scene.scene!.cameras.main.worldView; return S.rows.map((r) => ({ x: (r.x * 20 - v.x) / v.width, y: (r.y * 20 - v.y) / v.height })); });
  check('all 15 racers can be seen at the line', line.every((q) => q.x > 0.18 && q.x < 0.75 && q.y > 0.15 && q.y < 0.92), line);
  await p.keyboard.down('Shift');
  await p.waitForFunction(() => race.store.t > 3);
  const run = await p.evaluate(() => { const S = race.store, lead = Math.max(...S.latest.map((r) => r[6])); return { sprint: S.detail[0].sprint, behind: lead - S.latest[0][6] }; });
  check('whoever holds the key from the countdown on leaves with the others', run.sprint && run.behind < 3, run);
  check('the hint goes once it has been followed', await p.locator('[data-testid=coach]', { hasText: 'Shift' }).count() === 0);
  await p.keyboard.up('Shift');
  for (let k = 0; k < 60; k++) { await skip(p, 1); if (await p.evaluate(() => { const j = race.store.self?.junction; return !!j && j.dist < 12; })) break; }
  await p.evaluate(() => race.store.session!.dev!.setPaused(true)); await sleep(1600);
  const signs = await p.evaluate(() => {
    const s = race.scene.scene as unknown as { signs: { box: { x: number; y: number; scale: number }; bg: { width: number; height: number } }[] }, cam = race.scene.scene!.cameras.main, v = cam.worldView, panels = [...document.querySelectorAll('.hud .panel, .hud .sys button')].map((e) => e.getBoundingClientRect());
    return s.signs.map((q) => { const x = (q.box.x - v.x) * cam.zoom, y = (q.box.y - v.y) * cam.zoom, w = q.bg.width * q.box.scale * cam.zoom * 0.47, h = q.bg.height * q.box.scale * cam.zoom * 0.4; return x - w > 0 && x + w < innerWidth && !panels.some((r) => x + w > r.left && x - w < r.right && y + h > r.top && y - h < r.bottom); });
  });
  check('every sign at Five Ways can be read in full', signs.length === 5 && signs.every(Boolean), signs);
  await p.screenshot({ path: path.join(shots, 'fiveways.png') });
  await p.reload(); await go();
  check('the second race starts without a question', await screen.locator('button').count() === 0 && await p.waitForFunction(() => race.store.t > 0.5).then(() => true, () => false));
  await p.context().close();
}

/** An observer ten minutes into a race that is paused. */
async function seat(browser: Browser) {
  const p = await open(browser, 'Olga', 1440, 860);
  await p.click('.menu-b >> nth=2'); await p.fill('.seed input', '11'); await p.click('text=Start watching'); await ready(p);
  await skip(p, 620); await sleep(600);
  await p.evaluate(() => race.store.session!.dev!.setPaused(true)); await sleep(500);
  return {
    p, shown: async () => Number(await p.locator('[data-testid=status]').getAttribute('data-racer', { timeout: 3000 }).catch(() => -1)),
    close: () => p.evaluate(() => race.store.ui({ panel: null, selected: null })),
  };
}

async function observe(browser: Browser): Promise<void> {
  console.log('Observe mode');
  const { p, shown, close } = await seat(browser), wrong: number[] = [];
  const marks = await p.evaluate(() => race.markers.mini());
  check('the leaderboard lists all 15 racers', await p.locator('.board li').count() === 15);
  const pct = await p.locator('.board .en b').allInnerTexts(), energy = await p.evaluate(() => race.store.latest.map((r) => `${Math.round(r[8])}%`));
  check('it shows the energy of every racer in percent', JSON.stringify(pct) === JSON.stringify(energy), { pct, energy });
  check('the minimap shows all 15 racers', new Set(marks.map((m) => m.id)).size === 15, marks.length);
  for (let k = 0; k < 30; k++) {
    const id = k % 15, m = await settled(p, id);
    await p.mouse.click(m.x, m.y);
    if (await shown() !== id) wrong.push(id);
    await close();
  }
  check('clicking any minimap marker opens that racer', !wrong.length, wrong);
  await p.context().close();
}

async function follow(browser: Browser): Promise<void> {
  console.log('Following a racer');
  const { p, shown, close } = await seat(browser), wrong: number[] = [];
  for (let id = 0; id < 15; id++) { await p.click(`.board [data-racer="${id}"]`); if (await shown() !== id) wrong.push(id); await close(); }
  check('clicking any leaderboard row opens that racer', !wrong.length, wrong);

  const last = await p.evaluate(() => race.store.order[14]), spot = await settled(p, last);
  await p.mouse.click(spot.x, spot.y, { clickCount: 2, delay: 15 }); await sleep(1500);
  const after = await p.evaluate((i) => { const m = race.markers.mini().find((q) => q.id === i)!, b = document.querySelector('[data-testid=minimap]')!.getBoundingClientRect(); return { follow: race.store.follow, panel: race.store.panel, inside: m.x > b.left + 10 && m.x < b.right - 10 && m.y > b.top + 10 && m.y < b.bottom - 10 }; }, last);
  check('double-clicking a marker follows that racer', after.follow === last && after.panel === null && after.inside, after);
  const fight = await p.evaluate(() => { const S = race.store, D = S.session!.dev!; for (let k = 0; k < 500 && !S.combats.length && S.phase !== 'finished'; k++) D.skip(2); const c = S.combats[0]; if (c) S.followRacer(c.a[0]); return !!c; });
  if (fight) { await p.waitForSelector('[data-testid=combat]'); check('observers see a fight but have no part in it', await p.locator('[data-testid=combat] .moves').count() === 0); }

  await p.evaluate(() => race.store.session!.dev!.setPaused(false));
  const was = await p.evaluate(() => race.store.t), tried: object[] = [];
  // The text of a racer who stops to pay a toll stands still as well. So the panel is measured against the race, with somebody who moves on.
  for (let k = 0; k < 5; k++) {
    const id = await p.evaluate((k) => { const S = race.store, on = S.order.filter((i) => S.detail[i].finish === null && S.latest[i][4] > 2); return on[k] ?? S.order[k]; }, k);
    await close(); await p.click(`.board [data-racer="${id}"]`); await p.waitForSelector('[data-testid=status]');
    const q = await p.evaluate(async (id) => {
      const place = () => [...document.querySelectorAll('.status dt')].find((d) => d.textContent === 'Position')!.nextElementSibling!.textContent!.split(',').map(Number), at = () => race.store.latest[id], [x, y] = place(), [x0, y0] = at();
      const gap = (a: number, b: number, c: number, d: number) => Math.round(Math.hypot(a - c, b - d));
      for (let n = 0; n < 40 && gap(at()[0], at()[1], x0, y0) < 15; n++) await new Promise((r) => setTimeout(r, 100));
      // The panel is drawn about five times a second, more slowly on a busy computer.
      await new Promise((r) => setTimeout(r, 400));
      const [px, py] = place(), l = at();
      return { id, raced: gap(l[0], l[1], x0, y0), shown: gap(px, py, x, y), off: gap(px, py, l[0], l[1]) };
    }, id);
    tried.push(q);
    if (q.raced >= 15) { check('an open status panel keeps up with the race', q.shown >= 8 && q.off <= 20, q); break; }
    if (k === 4) check('an open status panel keeps up with the race', false, tried);
  }
  check('the race keeps running behind it', await p.evaluate((t) => race.store.t > t, was));
  await close();

  const mine = await p.evaluate(() => { const S = race.store; return { me: S.me, control: S.inControl }; });
  const labels = (await p.locator('.acts button').allInnerTexts()).join(' ');
  check('observers get camera controls only', mine.me === null && !mine.control && !/Sprint|Combat|Repair|Rest/.test(labels), { mine, labels });
  await p.keyboard.press('m');
  check('M opens the full map', await p.locator('[data-testid=fullmap]').isVisible());
  await p.screenshot({ path: path.join(shots, 'map.png') });
  await p.keyboard.press('Escape');
  const running = await p.evaluate(() => { const S = race.store, k = S.order.find((i) => S.latest[i] && S.session!.dev!.sim.racers[i].finishTime === null) ?? null; S.ui({ devOpen: true, selected: k }); return k; });
  check('developer mode shows what the adventure director is thinking', running !== null && await p.waitForSelector('[data-testid=director] .bar').then(() => true, () => false) && await p.locator('[data-testid=director] .bar').count() > 5);
  await p.locator('[data-testid=director]').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(shots, 'director.png') });
  await p.context().close();
}

async function single(browser: Browser): Promise<void> {
  console.log('Single player');
  const p = await open(browser, 'Sam');
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '21'); await p.click('text=To the starting line'); await ready(p);
  check('the race opens with a countdown', await p.evaluate(() => race.store.phase === 'countdown'));
  await p.waitForFunction(() => race.store.t > 1);
  const start = await p.evaluate(() => race.store.latest.map((r) => r[4]));
  check('all 15 racers start together', start.every((v) => v > 0), start);
  const auto = await p.evaluate(() => { const S = race.store; return { me: S.me, ai: S.detail.filter((d) => d.ai).length }; });
  check('one player and 14 AI racers', auto.me === 0 && auto.ai === 14, auto);
  let at = 0;
  for (; at < 60; at++) { await skip(p, 1); if (await p.evaluate(() => { const j = race.store.self?.junction; return !!j && j.dist < 6; })) break; }
  const t = await p.evaluate(() => race.store.t);
  check('the first junction comes after about 30 seconds', t > 20 && t < 42, t);
  await p.waitForSelector('[data-testid=junction] .route');
  check('it offers exactly five routes', await p.locator('[data-testid=junction] .route').count() === 5);
  await p.screenshot({ path: path.join(shots, 'junction.png') });
  const want = Number(await p.locator('[data-testid=junction] .route >> nth=3').getAttribute('data-route'));
  await p.locator('[data-testid=junction] .route >> nth=3').click();
  await skip(p, 14);
  check('a clicked route is the road you take', await p.evaluate((e) => race.store.latest[0][5] === e, want), want);

  await p.keyboard.press('z');
  check('Z makes your racer rest', await p.waitForFunction(() => race.store.detail[0].resting, null, { timeout: 3000 }).then(() => true, () => false));
  await p.keyboard.press('z');
  await p.keyboard.press('i'); check('I opens the inventory', await p.locator('.inventory').isVisible());
  await p.keyboard.press('c'); check('C opens your character', await p.evaluate(() => race.store.panel === 'character'));
  await p.keyboard.press('Escape'); check('Escape closes the panel', await p.evaluate(() => race.store.panel === null));

  await p.evaluate(() => { const S = race.store; S.send({ t: 'autopilot', on: true }); while (S.detail[0].finish === null) S.session!.dev!.skip(20); });
  // Whoever comes last has nobody left to watch, and sees the results at once.
  if (await p.evaluate(() => race.store.phase === 'finished')) check('coming last ends the race and shows the results', await p.waitForSelector('[data-testid=results]').then(() => true, () => false));
  else {
    await p.waitForSelector('.finish-card'); check('finishing shows your place and lets you watch', await p.locator('text=Watch the rest of the race').isVisible());
    await p.click('text=Watch the rest of the race');
  }
  await p.evaluate(() => { const S = race.store; while (S.phase !== 'finished') S.session!.dev!.skip(20); });
  await p.waitForSelector('[data-testid=results]');
  const times = await p.evaluate(() => { const S = race.store; return S.order.map((i) => S.detail[i].finish); });
  check('all 15 racers finish', times.length === 15 && times.every((v) => v !== null));
  check('the results are in finishing order', times.every((v, i) => !i || v! >= times[i - 1]!) && await p.locator('[data-testid=results] tbody tr').count() === 15, times);
  await p.screenshot({ path: path.join(shots, 'results.png') });
  check('the results tell the story of the race', await p.locator('[data-testid=tales] li').count() >= 3);
  await p.context().close();
}

/** The player next to one rival on an open road, with a car, so that everything two racers can do together is possible. */
async function company(browser: Browser): Promise<void> {
  console.log('Company on the road');
  const p = await open(browser, 'Kim', 1440, 860);
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '21'); await p.click('text=To the starting line'); await ready(p);
  await skip(p, 60); await p.evaluate(() => race.store.send({ t: 'autopilot', on: false }));
  const meet = (cars: boolean) => p.evaluate((cars) => {
    const sim = race.store.session!.dev!.sim, e = sim.map.edges.find((q) => q.terrain === 'asphalt' && q.from !== sim.map.start && q.length > 250)!;
    sim.combats.length = 0; sim.offers.length = 0; sim.nextEvent = Infinity;
    [0, 7].forEach((i, k) => {
      const r = sim.racers[i], v = sim.vehicle(r.vehicle);
      if (v) { v.driver = -1; v.edge = e.id; v.node = -1; v.s = 10; r.vehicle = null; }
      if (r.ride !== null) { for (const q of sim.vehicles) q.passengers = q.passengers.filter((x) => x !== i); r.ride = null; }
      Object.assign(r, { edge: e.id, s: 140 - k * 3, lat: 0, atNode: null, next: null, task: null, ob: null, visiting: null, combat: null, resting: true, speed: 0, energy: 60, balance: 100, money: 100, autoMove: false, protectedUntil: 0, challengeAt: 0, encounterAt: Infinity, aiNext: Infinity });
      Object.assign(r.j, { talk: null, plan: null, test: null, meetAt: Infinity, hazardAt: Infinity, calmUntil: Infinity });
      if (cars) { const c = sim.addVehicle(k ? 'quad' : 'car', -1, e.id, r.s); c.driver = i; c.cargo = []; r.vehicle = c.id; }
    });
    sim.racers[0].inv = [{ item: 'rope', qty: 1, lvl: 1 }, { item: 'turbo', qty: 1, lvl: 1 }, { item: 'water', qty: 2, lvl: 1 }]; sim.racers[7].hydration = 20;
  }, cars);
  const money = () => p.evaluate(() => race.store.detail[0].money), sel = (t: string) => p.locator(t).first();
  const until = (f: () => boolean) => p.waitForFunction(f, null, { timeout: 4000 }).then(() => true, () => false);

  await meet(true); await p.keyboard.press('i');
  await sel('.inventory li:has-text("Climbing rope") button:has-text("Stow")').click();
  check('Stow puts an item into the vehicle', await until(() => race.store.detail[0].vehicle!.cargo.some((s) => s.item === 'rope')));
  await sel('[data-testid=boot] button:has-text("Take out")').click();
  check('Take out brings it back', await until(() => race.store.detail[0].inv.some((s) => s.item === 'rope')));
  await sel('.inventory li:has-text("Turbo") button:text-is("Fit")').click();
  check('vehicle parts can be fitted', await until(() => !race.store.detail[0].inv.some((s) => s.item === 'turbo')));
  await p.keyboard.press('Escape');

  // The AI answers an offer by itself after 0.6 seconds, sometimes before this test can. So Mia belongs to a person for a while.
  const person = (on: boolean) => p.evaluate((on) => { race.store.session!.dev!.sim.racers[7].ai = !on; }, on);
  await meet(true); await person(true); await p.keyboard.press('b'); await sel('.social button:has-text("Swap vehicles")').click();
  await until(() => race.store.session!.dev!.sim.offers.length > 0);
  await p.evaluate(() => { const sim = race.store.session!.dev!.sim; sim.command(7, { t: 'offer', id: sim.offers[0].id, accept: true }); });
  check('a swap exchanges the vehicles', await until(() => race.store.detail[0].vehicle?.type === 'quad' && race.store.detail[7].vehicle?.type === 'car'));
  await meet(false); await sel('.social button:has-text("Give water")').click();
  check('food can be given away', await until(() => race.store.session!.dev!.sim.offers.some((o) => o.kind === 'trade' && o.give?.item === 'water')));
  await person(false); await p.keyboard.press('Escape');

  // The card of the previous challenge stays for a moment. A click on it would answer something that is over.
  const challenged = async () => { await meet(false); await p.waitForSelector('.offer.challenge', { state: 'detached' }); await p.evaluate(() => race.store.session!.dev!.sim.command(7, { t: 'challenge', target: 0, stake: { k: 'money', amount: 35 } })); await p.waitForSelector('.offer.challenge'); };
  await challenged(); await p.screenshot({ path: path.join(shots, 'challenge.png') });
  // A picture can take longer than the ten seconds a challenge waits.
  await challenged();
  await sel('.offer.challenge button:has-text("Fight")').click();
  check('"Fight" starts the fight and costs nothing', await until(() => race.store.self!.combat !== null) && await money() === 100);
  await challenged(); await p.keyboard.press('y');
  check('so does Y', await until(() => race.store.self!.combat !== null) && await money() === 100);
  await challenged(); await sel('.offer.challenge button:has-text("Give it up")').click();
  check('"Give it up" hands over the stake without a fight', await until(() => race.store.detail[0].money === 65) && await p.evaluate(() => race.store.self!.combat === null));

  await meet(false); await p.evaluate(() => { race.store.session!.dev!.setPaused(true); }); await sleep(900);
  const far = await p.evaluate(() => race.store.order.find((i) => i !== 0 && i !== 7)!), spot = await settled(p, far);
  await p.mouse.click(spot.x, spot.y, { clickCount: 2, delay: 15 });
  check('double-clicking a marker keeps the map on that racer', await p.waitForFunction((i) => race.store.mapFollow === i && race.store.panel === null, far, { timeout: 3000 }).then(() => true, () => false) && await p.locator('.map-on').isVisible());
  await p.click('.minimap [aria-label="Follow racer on map"]');
  check('the target button returns to your racer', await until(() => race.store.mapFollow === null));

  await meet(false); await p.evaluate(() => { const D = race.store.session!.dev!; Object.assign(D.sim.racers[0], { autoMove: true, resting: false }); D.setPaused(false); });
  check('your racer follows the road alone', await until(() => race.store.latest[0][4] > 2));
  await p.keyboard.press('Escape'); await p.click('.pause >> text=Settings'); await p.click('label:has-text("Follow the road")'); await p.click('.settings [aria-label=Close]'); await p.click('text=Back to the race');
  check('and stands still once that is turned off', await until(() => race.store.latest[0][4] === 0 && !race.store.detail[0].autoMove));
  await p.keyboard.down('w');
  check('moving only while a key is held', await until(() => race.store.latest[0][4] > 1));
  await p.keyboard.up('w');
  await p.context().close();
}

/** Steering, finds, hurdles, people and challenges of the road, all played with real keys. */
async function journey(browser: Browser): Promise<void> {
  console.log('The journey');
  const p = await open(browser, 'Joy', 1280, 720);
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '21'); await p.click('text=To the starting line'); await ready(p);
  const until = (f: () => boolean, ms = 8000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);
  await skip(p, 90);
  /** Alone on a long, empty road where nothing happens by itself. */
  const alone = () => p.evaluate(() => {
    const sim = race.store.session!.dev!.sim, J = sim.journey, e = sim.map.edges.find((q) => q.region === 'valley' && q.length > 300 && q.half > 4 && q.terrain !== 'swamp')!, r = sim.racers[0];
    sim.combats.length = 0; sim.offers.length = 0; sim.nextEvent = Infinity;
    for (const q of sim.racers) Object.assign(q.j, { meetAt: Infinity, hazardAt: Infinity });
    for (const o of sim.obByEdge[e.id]) o.cleared = true;
    for (const q of sim.pickByEdge[e.id]) q.taken = true;
    J.hurdleByEdge[e.id].length = 0; J.stashByEdge[e.id].length = 0; J.meets.length = 0; J.meetByEdge.clear();
    if (r.vehicle !== null) { sim.vehicle(r.vehicle)!.driver = -1; r.vehicle = null; }
    Object.assign(r, { edge: e.id, s: 60, lat: 0, atNode: null, next: null, task: null, ob: null, visiting: null, combat: null, resting: false, speed: 0, energy: 100, money: 100, autoMove: true, encounterAt: Infinity, inv: [], mods: [], ai: false });
    Object.assign(r.j, { talk: null, plan: null, test: null, calmUntil: 0 });
    sim.worldRev++; return e.id;
  });

  await alone();
  await p.evaluate(() => { const S = race.store, sim = S.session!.dev!.sim, r = sim.racers[0]; const k = { ...sim.pickups[0], id: sim.id(), edge: r.edge, s: r.s + 22, lat: sim.map.edges[r.edge].half - 0.6, item: 'speedpotion', drop: false, taken: false }; sim.pickups.push(k); sim.pickByEdge[r.edge].push(k); sim.worldRev++; });
  await p.keyboard.down('d'); const right = await until(() => race.store.session!.dev!.sim.racers[0].lat > 2.5); await p.keyboard.up('d');
  check('D steers to the right while the racer runs on', right && await p.evaluate(() => race.store.session!.dev!.sim.racers[0].speed > 2));
  check('running over an item collects it', await until(() => race.store.detail[0].inv.some((s) => s.item === 'speedpotion')));
  await p.keyboard.press('1');
  check('1 drinks the potion, which makes the racer faster', await until(() => race.store.session!.dev!.sim.racers[0].mods.some((m) => m.key === 'mul:run' && m.value === 1.25)));
  await skip(p, 16);
  check('and wears off after 15 seconds', await p.evaluate(() => !race.store.session!.dev!.sim.racers[0].mods.some((m) => m.key === 'mul:run' && m.value === 1.25)));

  await alone();
  await p.evaluate(() => { const sim = race.store.session!.dev!.sim, r = sim.racers[0], h = { id: sim.id(), type: 'log' as const, edge: r.edge, s: r.s + 24, lat: 0 }; sim.journey.hurdles.push(h); sim.journey.hurdleByEdge[r.edge].push(h); sim.worldRev++; r.stats.stumbles = 0; });
  await p.waitForSelector('.jn-jump');
  // The key goes down just before the log. Waiting for that moment from outside the page would be too slow.
  await p.evaluate(() => new Promise<void>((done) => { const sim = race.store.session!.dev!.sim, r = sim.racers[0], log = sim.journey.hurdleByEdge[r.edge][0], go = () => { if (log.s - r.s > r.speed * 0.3) { setTimeout(go, 8); return; } window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true })); done(); }; go(); }));
  check('Space jumps over a log', await until(() => race.store.session!.dev!.sim.racers[0].s > 90) && await p.evaluate(() => race.store.session!.dev!.sim.racers[0].stats.stumbles === 0));

  const person = (enc: string, d: number, why: MomentId | '' = '') => p.evaluate(([enc, d, why]) => { const sim = race.store.session!.dev!.sim, r = sim.racers[0], e = sim.map.edges[r.edge]; const m = { id: sim.id(), enc, edge: r.edge, s: r.s + d, lat: e.half + 0.4, face: 0, owner: why ? 0 : -1, peer: -1, until: Infinity, why, by: -1, done: false }; sim.journey.meets.push(m); sim.journey.meetByEdge.set(r.edge, [m]); sim.worldRev++; }, [enc, d, why] as const);
  await alone(); await person('cart', 14); await p.waitForSelector('[data-enc=cart]');
  await skip(p, 6);
  check('nobody has to stop for people at the roadside', await p.evaluate(() => { const r = race.store.session!.dev!.sim.racers[0]; return r.s > 78 && r.j.talk === null && r.speed > 2; }));
  await alone(); await p.evaluate(() => { const r = race.store.session!.dev!.sim.racers[0]; r.j.seen.clear(); r.inv = [{ item: 'water', qty: 2, lvl: 1 }]; });
  await person('cart', 14); await p.waitForSelector('[data-enc=cart]'); await p.keyboard.press('e');
  check('E stops there and opens the conversation', await until(() => !!race.store.self?.j?.card?.talking) && await p.locator('[data-enc=cart] .jn-c').count() === 4);
  await p.screenshot({ path: path.join(shots, 'encounter.png') });
  const before = await p.evaluate(() => ({ t: race.store.t, far: race.store.latest.slice(1).reduce((s, r) => s - r[13], 0), money: race.store.detail[0].money }));
  await p.keyboard.press('1');
  check('1 answers and does not touch the pack', await until(() => race.store.self?.j?.card?.pick === 'lift') && await p.evaluate(() => race.store.detail[0].inv[0].qty === 2));
  await p.evaluate(() => { const S = race.store; for (let i = 0; i < 80 && S.session!.dev!.sim.racers[0].task; i++) S.session!.dev!.skip(0.5); });
  const after = await p.evaluate(() => ({ t: race.store.t, far: race.store.latest.slice(1).reduce((s, r) => s - r[13], 0), j: race.store.detail[0].j }));
  check('the decision costs its time while the others race on', after.t - before.t > 8 && after.far - before.far > 200, { took: after.t - before.t, others: after.far - before.far });
  check('the person remembers the player', after.j.people.some((q) => q.npc === 'elder' && q.rel !== 0) && after.j.chapters.length > 0, after.j.people);
  await p.keyboard.press('j'); check('J opens the journal with the story', await p.locator('.jn-journal .jn-hist li').count() > 0); await p.keyboard.press('Escape');

  await alone(); await p.evaluate(() => { race.store.session!.dev!.sim.racers[0].money = 400; }); await person('collector', 14, 'rich'); await p.waitForSelector('[data-enc=collector]'); await p.keyboard.press('e');
  await until(() => !!race.store.self?.j?.card?.talking);
  check('an offer of the adventure director says why it comes now', (await p.locator('[data-enc=collector] .jn-why').innerText()).includes('full purse'));
  await p.screenshot({ path: path.join(shots, 'moment.png') });

  await alone();
  const danger = await p.evaluate(() => { const S = race.store, sim = S.session!.dev!.sim, r = sim.racers[0]; r.speed = 5; for (let i = 0; i < 60 && !r.j.test; i++) { r.j.hazardAt = 0; sim.step(0.05); } r.j.hazardAt = Infinity; S.session!.dev!.skip(0.05); return r.j.test?.id ?? ''; });
  await p.waitForSelector('.jn-test'); await p.screenshot({ path: path.join(shots, 'challenge-road.png') });
  // Press the right key for every mark, as close to its moment as a browser allows.
  await p.evaluate(() => new Promise<void>((done) => {
    const code: Record<string, string> = { act: 'Space', left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }, sent = new Set<number>(), t0 = performance.now();
    const go = () => { const k = race.store.self?.j?.test; if (!k || performance.now() - t0 > 15000) { done(); return; } k.beats.forEach(([at, key, got], i) => { if (!got && !sent.has(i) && race.store.now() >= at - 0.03) { sent.add(i); for (const e of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(e, { code: code[key], bubbles: true })); } }); setTimeout(go, 12); };
    go();
  }));
  await skip(p, 1);
  check(`a sudden danger (${danger}) is mastered with the right keys`, await p.evaluate(() => race.store.session!.dev!.sim.racers[0].stats.dodges > 0), await p.evaluate(() => race.store.session!.dev!.sim.racers[0].stats));

  await p.keyboard.press('Escape'); await p.click('.pause >> text=Settings'); await p.click('[data-action=jump]'); await p.keyboard.press('k');
  check('keys can be changed in the settings', (await p.locator('[data-action=jump] kbd').allInnerTexts()).join() === 'K');
  await p.click('.settings [aria-label=Close]'); await p.click('text=Back to the race');
  await p.keyboard.press('Tab'); check('Tab folds and unfolds the leaderboard', await p.evaluate(() => !race.store.board)); await p.keyboard.press('Tab');
  await p.context().close();

  const o = await open(browser, 'Otto', 1280, 720);
  await o.click('.menu-b >> nth=2'); await o.fill('.seed input', '11'); await o.click('text=Start watching'); await ready(o);
  const who = await o.evaluate(() => { const S = race.store, D = S.session!.dev!; D.skip(300); for (let i = 0; i < 2400; i++) { const k = S.detail.findIndex((d) => d.j.talk && !d.j.talk.pick); if (k >= 0) { S.ui({ director: false }); S.followRacer(k); D.setPaused(true); return k; } D.skip(0.25); } return -1; });
  check('observers see a conversation with its answers', who >= 0 && await o.waitForSelector('.jn.watch .jn-opts li').then(() => true, () => false));
  await o.evaluate((k) => race.store.select(k), who);
  check('the status screen tells stories, people and reputation', await o.locator('[data-testid=journey-status] .jn-traits > div').count() === 6);
  await o.context().close();
}

// --- The movement panel ---------------------------------------------------------------------------
type Kind = 'road' | 'junction' | 'wall' | 'river';
/** Puts the player alone somewhere, standing still, without anything that could happen by itself. */
const stand = (p: Page, kind: Kind = 'road', auto = false) => p.evaluate(([kind, auto]) => {
  const S = race.store, sim = S.session!.dev!.sim, M = sim.map, r = sim.racers[0], first = M.nodes[M.start].out[0];
  const e = kind === 'junction' ? M.edges[first] : M.edges.find((q) => (kind === 'wall' ? q.terrain === 'climb' : kind === 'river' ? q.terrain === 'river' : q.terrain === 'asphalt' && q.length > 250 && q.from !== M.start))!;
  sim.combats.length = 0; sim.offers.length = 0; sim.nextEvent = Infinity; sim.journey.meets.length = 0; sim.journey.meetByEdge.clear();
  for (const id of [e.id, ...M.nodes[e.to].out]) { for (const o of sim.obByEdge[id]) o.cleared = true; for (const q of sim.pickByEdge[id]) q.taken = true; sim.journey.hurdleByEdge[id].length = 0; sim.journey.stashByEdge[id].length = 0; }
  if (r.vehicle !== null) { sim.vehicle(r.vehicle)!.driver = -1; r.vehicle = null; }
  Object.assign(r, { edge: e.id, s: kind === 'junction' ? e.length - 2.5 : Math.min(100, e.length / 2), lat: 0, atNode: null, next: null, task: null, ob: null, visiting: null, combat: null, resting: false, speed: 0, energy: 100, wind: 100, mods: [], abilityAt: 0, encounterAt: Infinity, ai: false, sprint: false, input: { x: 0, y: 0 } });
  for (const q of sim.racers) Object.assign(q.j, { meetAt: Infinity, hazardAt: Infinity, calmUntil: Infinity }); Object.assign(r.j, { talk: null, plan: null, test: null }); Object.assign(r.body, { vs: 0, vl: 0, face: 0, swing: 0 });
  sim.worldRev++; S.setAutoRun(auto); return e.id;
}, [kind, auto] as const);
interface Now { s: number; lat: number; speed: number; edge: number; face: number; ai: boolean; sprint: boolean; mode: string; lit: string[]; shown: { x: number; y: number } }
const now = (p: Page): Promise<Now> => p.evaluate(() => { const S = race.store, r = S.session!.dev!.sim.racers[0]; return { s: r.s, lat: r.lat, speed: r.speed, edge: r.edge, face: r.body.face, ai: r.ai, sprint: r.sprint, mode: document.querySelector('[data-testid=pad]')?.getAttribute('data-mode') ?? '', lit: [...document.querySelectorAll('.dp.on')].map((e) => (e as HTMLElement).dataset.dir!).sort(), shown: { x: S.rows[0].x, y: S.rows[0].y } }; });
const went = (a: Now, b: Now): string => `${b.s - a.s > 0.6 ? 'W' : b.s - a.s < -0.6 ? 'S' : ''}${b.lat - a.lat > 0.6 ? 'D' : b.lat - a.lat < -0.6 ? 'A' : ''}`;
/** Stands within 0.8 s after letting go, and does not creep on afterwards. How long braking takes exactly is measured in the unit tests. */
const stopped = async (p: Page): Promise<boolean> => { let a = await now(p); for (const end = Date.now() + 800; a.speed !== 0 && Date.now() < end; a = await now(p)) await sleep(60); await sleep(260); const b = await now(p); return b.speed === 0 && a.s === b.s && a.lat === b.lat && !b.lit.length; };
const middle = async (p: Page, dir: string) => { const b = (await p.locator(`.dp[data-dir=${dir}]`).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const KEYS = { W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD' } as const, DIR = { W: 'forward', A: 'left', S: 'back', D: 'right' } as const;

/** Keyboard and mouse on the movement panel, in every situation it is made for. */
async function controls(browser: Browser): Promise<void> {
  console.log('Movement panel');
  const p = await open(browser, 'Max', 1280, 720), wrong: unknown[] = [];
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '11'); await p.click('text=To the starting line'); await ready(p); await p.waitForFunction(() => race.store.t > 0.5); await skip(p, 40);
  await stand(p); const sizes = await p.locator('.dp').evaluateAll((l) => l.map((e) => (e as HTMLElement).offsetWidth));
  check('five direction buttons of 55 to 70 pixels are always there', sizes.length === 5 && sizes.every((v) => v >= 55 && v <= 70), sizes);

  for (const k of ['W', 'A', 'S', 'D'] as const) { await stand(p); const at = await middle(p, DIR[k]), a = await now(p); await p.mouse.move(at.x, at.y); await p.mouse.down(); await sleep(450); const b = await now(p); await p.mouse.up(); const still = await stopped(p); if (went(a, b) !== k || b.lit.join() !== DIR[k] || !still) wrong.push([k, went(a, b), b.lit, still]); }
  check('holding a button with the mouse moves that way, lights it, and letting go stops', !wrong.length, wrong); wrong.length = 0;
  for (const keys of ['W', 'A', 'S', 'D', 'WA', 'WD', 'SA', 'SD']) {
    await stand(p); const a = await now(p); for (const k of keys) await p.keyboard.down(KEYS[k as 'W']); await sleep(450); const b = await now(p); for (const k of keys) await p.keyboard.up(KEYS[k as 'W']);
    const still = await stopped(p), lit = [...keys].map((k) => DIR[k as 'W']).sort().join(); if (went(a, b) !== keys || b.lit.join() !== lit || !still) wrong.push([keys, went(a, b), b.lit, still]);
  }
  check('all eight directions work with the keys and light the matching buttons', !wrong.length, wrong); wrong.length = 0;
  await stand(p); const quick = await p.evaluate(async () => { const a = { ...race.store.rows[0] }; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true })); const lit = await new Promise<boolean>((ok) => queueMicrotask(() => ok(document.querySelector('.dp[data-dir=forward]')!.classList.contains('on')))); let frames = 0; const t0 = performance.now(); while (Math.hypot(race.store.rows[0].x - a.x, race.store.rows[0].y - a.y) < 0.004 && frames < 40) { await new Promise((r) => requestAnimationFrame(r)); frames++; } return { lit, frames, ms: performance.now() - t0 }; });
  await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', bubbles: true })); });
  check('a key lights its button at once and moves the racer within three pictures', quick.lit && quick.frames <= 3, quick);

  await stand(p); const up = await middle(p, 'forward'), right = await middle(p, 'right'), corner = { x: right.x, y: up.y }, lits: string[] = [];
  await p.mouse.move(up.x, up.y); await p.mouse.down(); for (const q of [up, corner, right]) { await p.mouse.move(q.x, q.y); await sleep(160); lits.push((await now(p)).lit.join('+')); } const slid = await now(p); await p.mouse.move(400, 300); await sleep(60); const outside = (await now(p)).lit; await p.mouse.up();
  check('dragging slides from one direction to the next over the diagonal between them', lits.join() === 'forward,forward+right,right' && slid.lat > 0.6 && outside.length > 0 && await stopped(p), { lits, outside });
  await stand(p); await p.keyboard.down('KeyA'); await p.keyboard.down('KeyD'); await sleep(300); const none = await now(p); await p.keyboard.up('KeyA'); await sleep(300); const then = await now(p); await p.keyboard.up('KeyD');
  check('opposite directions cancel each other', Math.abs(none.lat) < 0.05 && then.lat > 0.6, { none: none.lat, then: then.lat });
  await stand(p); await p.keyboard.down('KeyW'); await p.keyboard.down('KeyD'); await sleep(300); await p.keyboard.press('KeyX'); await sleep(260); const x = await now(p); await p.keyboard.up('KeyW'); await p.keyboard.up('KeyD');
  check('X stops even while keys are held', x.speed === 0 && !x.lit.length, x);

  // --- Letting go without letting go
  await stand(p); await p.keyboard.down('KeyW'); await sleep(200); await p.evaluate(() => { window.dispatchEvent(new Event('blur')); }); const blurred = await stopped(p); await p.keyboard.up('KeyW');
  await stand(p); await p.mouse.move(up.x, up.y); await p.mouse.down(); await sleep(200); await p.keyboard.press('KeyI'); const panel = await stopped(p) && await p.locator('.inventory').isVisible(); await p.mouse.up(); await p.keyboard.press('KeyI');
  await stand(p); await p.keyboard.down('KeyW'); await sleep(150); await p.keyboard.press('Escape'); await p.keyboard.up('KeyW'); await p.click('text=Back to the race'); const menu = await stopped(p);
  await stand(p); await p.keyboard.down('ShiftLeft'); await p.mouse.move(up.x, up.y); await p.mouse.down(); await sleep(150); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete (document as { hidden?: boolean }).hidden; }); const calm = await stopped(p), later = await now(p), tab = calm && !later.sprint; await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.mouse.up(); await p.keyboard.up('ShiftLeft');
  check('nobody runs on after leaving the window or the tab, or opening a panel or the menu', blurred && panel && menu && tab, { blurred, panel, menu, tab, later });

  // --- Together with other things
  await stand(p); await p.keyboard.down('KeyW'); await p.keyboard.down('KeyD'); await sleep(350); const plain = (await now(p)).speed; await p.locator('.knob[data-act=sprint]').hover(); await p.mouse.down(); await sleep(350); const fast = await now(p); await p.mouse.up(); await sleep(120); const after = await now(p);
  check('the sprint button works while steering, and only as long as it is held', fast.speed > plain * 1.15 && fast.lit.length === 2 && fast.sprint && !after.sprint, { plain, fast, after });
  // Beside the road everybody is slower, so this starts in the middle again.
  await p.evaluate(() => { Object.assign(race.store.session!.dev!.sim.racers[0], { lat: -4 }); }); await p.locator('.knob[data-act=ability]').click(); await sleep(350); const strong = await now(p); await p.keyboard.up('KeyW'); await p.keyboard.up('KeyD');
  check('so does the special ability, and its ring starts to run', strong.speed > plain * 1.2 && strong.lit.length === 2 && await p.locator('.knob[data-act=ability] .ring').count() === 1 && await p.locator('.knob[data-act=ability]').isDisabled(), strong.speed);
  await stand(p); await p.evaluate(() => { const S = race.store, sim = S.session!.dev!.sim, r = sim.racers[0]; r.inv = []; const k = { ...sim.pickups[0], id: sim.id(), edge: r.edge, s: r.s + 4, lat: 3, item: 'speedpotion', drop: false, taken: false }; sim.pickups.push(k); sim.pickByEdge[r.edge].push(k); sim.worldRev++; });
  await p.keyboard.down('KeyW'); await p.keyboard.down('KeyD'); const got = await p.waitForFunction(() => race.store.session!.dev!.sim.racers[0].inv.some((q) => q.item === 'speedpotion'), null, { timeout: 4000 }).then(() => true, () => false); await p.keyboard.up('KeyW'); await p.keyboard.up('KeyD');
  check('things beside the road are picked up by steering to them', got);

  // --- Who moves the racer
  await stand(p); await p.click('.modes >> text=Assisted'); await sleep(700); const a1 = await now(p); await p.keyboard.down('KeyD'); await sleep(350); const a2 = await now(p); await p.keyboard.up('KeyD'); await p.click('.dp-stop', { force: true }).catch(() => undefined); const at = await middle(p, 'stop'); await p.mouse.click(at.x, at.y); const a3 = await stopped(p), a4 = (await now(p)).mode;
  check('Assisted follows the road and can be steered; the stop button ends it', a1.speed > 3 && a1.mode === 'assisted' && a2.lat - a1.lat > 0.5 && a2.s > a1.s && a3 && a4 === 'manual', { a1, a2, a3, a4 });
  await stand(p); await p.click('.modes >> text=Auto'); await sleep(900); const b1 = await now(p); await p.evaluate(() => { const S = race.store, r = S.session!.dev!.sim.racers[0]; r.abilityAt = 0; r.aiNext = Infinity; S.session!.dev!.skip(0.25); }); await p.waitForFunction(() => race.store.detail[0].ability.left === 0); await p.locator('.knob[data-act=ability]').click(); const used = await p.waitForFunction(() => race.store.detail[0].ability.left > 0, null, { timeout: 2000 }).then(() => true, () => false), still = (await now(p)).ai; await p.keyboard.down('KeyA'); await sleep(200); const b2 = await now(p); await p.keyboard.up('KeyA');
  check('Auto lets the AI drive, leaves the abilities to the player, and any direction takes over at once', b1.ai && b1.mode === 'auto' && b1.speed > 2 && used && still && !b2.ai && b2.mode === 'manual' && b2.lit.join() === 'left', { b1, used, still, b2 });

  await p.context().close();
}

/** The same panel at a junction, at the wheel, on a wall, in the water and for observers. */
async function places(browser: Browser): Promise<void> {
  console.log('Movement panel in other places');
  const p = await open(browser, 'Max', 1280, 720), wrong: unknown[] = [];
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '11'); await p.click('text=To the starting line'); await ready(p); await p.waitForFunction(() => race.store.t > 0.5); await skip(p, 40);
  const ways = await p.evaluate(() => { const M = race.store.map; return M.nodes[M.edges[M.nodes[M.start].out[0]].to].out.map((e) => M.edges[e]).filter((e) => e.route).sort((a, b) => a.route!.localeCompare(b.route!)).map((e) => e.id); });
  for (const [i, keys] of ['A', 'WA', 'W', 'WD', 'D'].entries()) {
    await stand(p, 'junction'); if (!keys.includes('W')) await p.evaluate(() => { const sim = race.store.session!.dev!.sim, r = sim.racers[0], M = sim.map, e = M.edges[M.nodes[M.start].out[0]]; Object.assign(r, { s: e.length, atNode: e.to, next: null, speed: 0 }); });
    for (const k of keys) await p.keyboard.down(KEYS[k as 'W']);
    const ok = await p.waitForFunction((e) => race.store.session!.dev!.sim.racers[0].edge === e, ways[i], { timeout: 3000 }).then(() => true, () => false); for (const k of keys) await p.keyboard.up(KEYS[k as 'W']); if (!ok) wrong.push([keys, ways[i], (await now(p)).edge]);
  }
  check('A, W+A, W, W+D and D take the five roads of the first junction', !wrong.length, wrong); wrong.length = 0;
  await stand(p, 'junction'); await p.waitForSelector('[data-testid=junction] .route'); const hints = await p.locator('[data-testid=junction] .way').allInnerTexts(); await p.keyboard.down('KeyA'); const lean = await p.locator('[data-testid=junction] .route.lean').first().getAttribute('data-route', { timeout: 2000 }).catch(() => null); await p.screenshot({ path: path.join(shots, 'controls-junction.png') }); await p.keyboard.up('KeyA');
  check('every road says which keys take it, and the one in the held direction is lit', hints.map((q) => q.trim()).join() === 'A,W+A,W,W+D,D' && Number(lean) === ways[0], { hints, lean, ways });

  // --- At the wheel, on a wall, in the water
  await stand(p); await p.evaluate(() => { const sim = race.store.session!.dev!.sim, r = sim.racers[0], v = sim.addVehicle('car', -1, r.edge, r.s); v.driver = 0; r.vehicle = v.id; }); await p.waitForSelector('[data-testid=dash]');
  const words = async () => (await p.locator('.dp b').allInnerTexts()).map((q) => q.toLowerCase()).join(), w1 = await words(); await p.keyboard.down('KeyW'); await sleep(1500); const c1 = await now(p); await p.keyboard.down('KeyD'); await sleep(350); const c2 = await now(p); await p.screenshot({ path: path.join(shots, 'controls-vehicle.png') }); const dial = await p.locator('.d-v b').innerText(); await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW'); await p.keyboard.down('Space'); await sleep(500); const c3 = await now(p); await p.keyboard.up('Space'); await p.keyboard.down('KeyS'); await sleep(1900); const c4 = await now(p); await p.keyboard.up('KeyS');
  check('a car accelerates, steers through a bend, brakes with Space and reverses with S', w1 === 'accelerate,steer left,stop,steer right,brake' && c1.speed > 4 && c2.face > 0.05 && Number(dial) > 14 && c3.speed < c2.speed - 1.5 && c4.s < c3.s + 4 && c4.speed > 0.8, { w1, c1, c2, dial, c3, c4 });
  await p.keyboard.press('KeyE'); const out = await p.waitForFunction(() => race.store.session!.dev!.sim.racers[0].vehicle === null && !document.querySelector('[data-testid=dash]'), null, { timeout: 3000 }).then(() => true, () => false), w2 = await words(), d1 = await now(p); await p.keyboard.down('KeyA'); await sleep(350); const d2 = await now(p); await p.keyboard.up('KeyA');
  check('E gets out, and the feet obey at once', out && w2 === 'forward,left,stop,right,backward' && d2.lat < d1.lat - 0.5, { out, w2, a: d1.lat, b: d2.lat });
  await stand(p, 'wall'); await p.waitForFunction(() => document.querySelector('[data-testid=pad]')!.getAttribute('data-posture') === 'climb'); const w3 = await words(); await p.keyboard.down('KeyW'); await sleep(500); const wind = await p.evaluate(() => race.store.session!.dev!.sim.racers[0].wind); await p.keyboard.press('Space'); await sleep(250); const less = await p.evaluate(() => race.store.session!.dev!.sim.racers[0].wind); await p.keyboard.up('KeyW');
  check('on a wall the panel speaks of climbing, and Space reaches for the next hold', w3 === 'climb up,left,hold on,right,descend' && less < wind - 5, { w3, wind, less });
  await stand(p, 'river'); await p.waitForFunction(() => document.querySelector('[data-testid=pad]')!.getAttribute('data-posture') === 'swim'); const e1 = await now(p); await p.keyboard.down('KeyS'); await sleep(900); const e2 = await now(p); await p.keyboard.up('KeyS');
  check('in the water S swims back, and there is nothing to jump from', e2.s < e1.s - 0.3 && await p.locator('.knob[data-act=jump]').isDisabled(), { a: e1.s, b: e2.s });

  // --- Watching
  const o = await open(browser, 'Oda', 1280, 720); await o.click('.menu-b >> nth=2'); await o.fill('.seed input', '11'); await o.click('text=Start watching'); await ready(o); await o.waitForFunction(() => race.store.t > 1);
  const look = () => o.evaluate(() => { const v = race.scene.scene!.cameras.main.worldView; return { x: v.centerX, y: v.centerY, follow: race.store.follow }; }), l1 = await look(); await o.keyboard.down('KeyD'); await sleep(500); const l2 = await look(); await o.keyboard.up('KeyD'); const lift = await middle(o, 'forward'); await o.mouse.move(lift.x, lift.y); await o.mouse.down(); await sleep(500); const l3 = await look(); await o.mouse.up();
  check('for observers the same panel moves the camera, and no racer', l2.follow === null && l2.x > l1.x + 100 && l3.y < l2.y - 100 && await o.locator('[data-testid=pad]').count() === 0 && await o.evaluate(() => race.store.detail.every((d) => d.ai)), { l1, l2, l3 });
  await o.context().close(); await p.context().close();
}

/** Fingers on a tablet: several at once, sliding, and interrupted. */
async function touch(browser: Browser): Promise<void> {
  console.log('Touch');
  const p = await open(browser, 'Tia', 1180, 820, true, true), cdp = await p.context().newCDPSession(p);
  await p.tap('.menu-b.first'); await p.tap('.pick >> nth=0'); await p.fill('.seed input', '11'); await p.tap('text=To the starting line'); await ready(p); await p.waitForFunction(() => race.store.t > 0.5); await skip(p, 40); await stand(p);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', pts: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), F = { ...await middle(p, 'forward'), id: 1 }, R = { ...await middle(p, 'right'), id: 2 }, L = await middle(p, 'left'), wrong: unknown[] = [];
  for (const k of ['W', 'A', 'S', 'D'] as const) { await stand(p); const q = { ...await middle(p, DIR[k]), id: 1 }, a = await now(p); await send('touchStart', [q]); await sleep(450); const b = await now(p); await send('touchEnd', []); const still = await stopped(p); if (went(a, b) !== k || !still) wrong.push([k, went(a, b), still]); }
  check('a finger on a button moves the racer until it is lifted', !wrong.length, wrong);
  await stand(p); const a = await now(p); await send('touchStart', [F]); await sleep(80); await send('touchStart', [F, R]); await sleep(400); const b = await now(p); await send('touchEnd', [R]); await sleep(250); const c = await now(p); await send('touchEnd', []);
  check('two fingers make a diagonal, and lifting one leaves the other', went(a, b) === 'WD' && b.lit.join() === 'forward,right' && c.lit.join() === 'forward' && await stopped(p), { b, c });
  await stand(p); const s0 = await now(p), knob = (await p.locator('.knob[data-act=sprint]').boundingBox())!, K = { x: knob.x + 20, y: knob.y + 20, id: 3 }, ab = (await p.locator('.knob[data-act=ability]').boundingBox())!, Q = { x: ab.x + 20, y: ab.y + 20, id: 4 };
  await send('touchStart', [F]); await sleep(350); const plain = await now(p); await send('touchStart', [F, K]); await sleep(350); const fast = await now(p); await send('touchEnd', [K]); await sleep(60); await send('touchStart', [F, Q]); await send('touchEnd', [Q]); await sleep(250); const used = await p.evaluate(() => race.store.session!.dev!.sim.racers[0].abilityAt); const end = await now(p); await send('touchEnd', []);
  check('sprint and special ability work with a second finger while the first one steers', fast.speed > plain.speed * 1.15 && fast.sprint && !end.sprint && used > 0 && end.lit.join() === 'forward' && end.s > s0.s + 4, { plain, fast, end, used });
  await stand(p); await send('touchStart', [F]); await sleep(120); await send('touchMove', [{ ...L, id: 1 }]); await sleep(300); const slid = await now(p); await send('touchCancel', []); const gone = await stopped(p);
  check('a finger can slide to another direction, and an interrupted touch lets go', slid.lit.join() === 'left' && slid.lat < -0.3 && gone, { slid, gone });
  await stand(p); await send('touchStart', [F]); await sleep(150); await p.evaluate(() => { window.dispatchEvent(new Event('orientationchange')); }); const turned = await stopped(p); await send('touchEnd', []);
  check('turning the tablet lets go as well', turned);
  await send('touchStart', [F]); await send('touchMove', [{ ...F, y: F.y - 160 }]); await sleep(120); await send('touchEnd', []); await p.touchscreen.tap(F.x, F.y); await p.touchscreen.tap(F.x, F.y);
  check('nothing scrolls, zooms or gets selected', await p.evaluate(() => scrollX === 0 && scrollY === 0 && (visualViewport?.scale ?? 1) === 1 && !String(getSelection())));
  await p.screenshot({ path: path.join(shots, 'controls-touch.png') }); await p.context().close();
}

async function online(browser: Browser): Promise<void> {
  console.log('Multiplayer');
  const A = await open(browser, 'Ada', 960, 600), B = await open(browser, 'Ben', 960, 600), C = await open(browser, 'Cleo', 960, 600);
  await A.click('.menu-b >> nth=1'); await A.click('text=Create a room'); await A.waitForSelector('.code-b');
  const code = (await A.locator('.code-b').innerText()).trim();
  await B.click('.menu-b >> nth=1'); await B.fill('.code', code); await B.click('text=Join the race'); await B.waitForSelector('.code-b'); await B.click('.pick >> nth=6');
  await C.click('.menu-b >> nth=2'); await C.click('text=Find a room'); await C.locator('.rooms li', { hasText: code }).getByRole('button', { name: 'Watch' }).click(); await C.waitForSelector('text=You are watching');
  check('the host waits for players who are not ready', await A.locator('footer .btn.hot').isDisabled());
  await B.click('text=I am ready'); await A.click('text=Start the race');
  await Promise.all([A, B, C].map(async (p) => { await ready(p); await p.waitForFunction(() => race.store.t > 2); }));
  const seen = await Promise.all([A, B, C].map((p) => p.evaluate(() => { const S = race.store; return { t: S.t, me: S.me, ai: S.detail.filter((d) => d.ai).length }; })));
  check('three screens show the same moment', Math.max(...seen.map((s) => s.t)) - Math.min(...seen.map((s) => s.t)) < 1.5, seen);
  check('two players, one observer, 13 AI racers', seen[0].me !== null && seen[1].me === 6 && seen[2].me === null && seen.every((s) => s.ai === 13), seen);

  const host = seen[0].me!;
  await A.evaluate(() => race.store.send({ t: 'pace', pace: 1 }));
  check('an action reaches the other screens', await C.waitForFunction((m) => race.store.detail[m].pace === 1, host, { timeout: 5000 }).then(() => true, () => false));
  await C.evaluate(() => { const S = race.store; for (const c of [{ t: 'pace', pace: 3 }, { t: 'autopilot', on: false }] as const) { S.send(c); S.session!.command(c); } });
  await sleep(700);
  check('an observer cannot change the race', await A.evaluate((m) => { const S = race.store; return S.detail[m].pace === 1 && S.detail.filter((d) => d.ai).length === 13; }, host));
  const find = await (async () => {
    // Both players stand beside the same rare thing. The server decides who gets it.
    const sim = [...server.rooms.values()][0].sim!, a = sim.racers[host], b = sim.racers[6], e = sim.map.edges.find((q) => q.region === 'valley' && q.length > 200 && q.half > 4)!;
    for (const q of sim.pickByEdge[e.id]) q.taken = true;
    const k = { ...sim.pickups[0], id: sim.id(), edge: e.id, s: 60, lat: 0, item: 'compass', drop: false, taken: false };
    for (const r of [a, b]) { Object.assign(r, { edge: e.id, s: 20, lat: 0, atNode: null, next: null, task: null, ob: null, visiting: null, combat: null, resting: true, speed: 0, autoMove: false, vehicle: null, encounterAt: Infinity, inv: [] }); Object.assign(r.j, { talk: null, plan: null, test: null, meetAt: Infinity, hazardAt: Infinity }); }
    sim.pickups.push(k); sim.pickByEdge[e.id].push(k); sim.worldRev++;
    const all = (f: (id: number) => boolean) => Promise.all([A, B, C].map((p) => p.waitForFunction(f, k.id, { timeout: 8000 }).then(() => true, () => false)));
    const shown = await all((id) => race.store.world!.picks.some((q) => q.id === id));
    for (const o of sim.obByEdge[e.id]) o.cleared = true;
    for (const r of [a, b]) Object.assign(r, { resting: false, autoMove: true, s: 50 });
    const gone = await all((id) => !race.store.world!.picks.some((q) => q.id === id));
    return { shown, gone, owners: [a, b].filter((r) => r.inv.some((s) => s.item === 'compass')).length };
  })();
  check('a find is on every screen, goes to one player only and is then gone for all', find.shown.every(Boolean) && find.gone.every(Boolean) && find.owners === 1, find);
  const together = await (async () => {
    const sim = [...server.rooms.values()][0].sim!, a = sim.racers[host], e = sim.map.edges.find((q) => q.region === 'valley' && q.length > 200 && q.half > 4)!;
    Object.assign(a, { edge: e.id, s: 60, lat: 0, atNode: null, next: null, task: null, ob: null, resting: false, speed: 0, autoMove: false, input: { x: 0, y: 0 } }); await sleep(900);
    const place = (p: Page) => p.evaluate((m) => { const r = race.store.rows[m]; return { x: r.x, y: r.y, v: r.speed }; }, host), far = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y), from = await place(A);
    await A.keyboard.down('KeyW'); await A.keyboard.down('KeyD'); await sleep(900); const mid = await Promise.all([A, B, C].map(async (p) => { await p.waitForFunction(([m, x, y]) => Math.hypot(race.store.rows[m].x - x, race.store.rows[m].y - y) > 2.2, [host, from.x, from.y] as const, { timeout: 4000 }).catch(() => undefined); return place(p); })), lat = a.lat;
    await A.keyboard.up('KeyW'); await A.keyboard.up('KeyD'); await sleep(900); const end = await Promise.all([A, B, C].map(place)), real = end.map((q) => far(q, end[0]));
    return { moved: mid.map((q) => far(q, from)), lat, still: end.every((q) => q.v === 0) && a.speed === 0, apart: Math.max(...real), v: end.map((q) => q.v), real };
  })();
  check('a racer steered on one screen moves on all of them, and stops at the same place', together.moved.every((v) => v > 2) && together.lat > 1 && together.still && together.apart < 0.15, together);
  await C.evaluate(() => { const S = race.store; S.session!.command({ t: 'move', x: 1, y: 1, road: true, n: 5 }); }); await A.evaluate(() => { race.store.session!.command({ t: 'move', x: 90, y: 90, road: true }); }); await sleep(700);
  check('neither an observer nor a changed page gets anything out of the movement commands', await A.evaluate((m) => race.store.latest[m][4] <= (race.store.self!.speed!.total + 0.11), host)); await A.evaluate(() => { race.store.steer(0, 0); });
  check('online races have no speed or event controls', await A.evaluate(() => !race.store.session!.dev));

  await B.goto('about:blank');
  check('AI takes over a dropped player', await A.waitForFunction(() => { const d = race.store.detail[6]; return d.ai && !d.connected; }, null, { timeout: 15000 }).then(() => true, () => false));
  await B.goto(url);
  check('reloading the page puts the player back on the same racer', await A.waitForFunction(() => { const d = race.store.detail[6]; return !d.ai && d.connected; }, null, { timeout: 30000 }).then(() => true, () => false));
  for (const p of [A, B, C]) await p.context().close();
}

/** Writes down every sound that starts, every loop that runs, and how loud the result is. */
const listen = (p: Page) => p.evaluate(() => {
  const a = snd.audio!, start = a.start.bind(a), e = { heard: [] as string[], loops: new Set<string>(), peak: 0, sum: 0, frames: 0 };
  a.start = (id, o) => { const ok = start(id, o); if (ok) e.heard.push(id); return ok; };
  const look = () => { requestAnimationFrame(look); for (const l of a.loops) e.loops.add(l); if (snd.out) { const k = snd.out.peak; e.peak = Math.max(e.peak, k); e.sum += k; e.frames++; } }; look();
  (globalThis as { ear?: unknown }).ear = e;
});
const hears = (p: Page, id: string, timeout = 6000) => p.waitForFunction((i) => ear.heard.includes(i) || ear.loops.has(i), id, { timeout }).then(() => true, () => false);
const fresh = (p: Page) => p.evaluate(() => { ear.heard.length = 0; ear.loops.clear(); ear.peak = ear.sum = ear.frames = 0; });

async function audio(browser: Browser): Promise<void> {
  console.log('Sound');
  const p = await open(browser, 'Sol'), saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('great-wild-race.settings')!).sound);
  await p.waitForFunction(() => snd?.audio); await listen(p); await p.waitForSelector('.menu-b');
  check('nothing plays before the page is touched', await p.evaluate(() => snd.out === null));
  await p.hover('.menu-s button >> nth=1'); await p.click('.menu-s button >> nth=1'); await p.waitForSelector('.settings');
  check('the first click starts the sound', await p.waitForFunction(() => snd.out?.ctx.state === 'running', null, { timeout: 5000 }).then(() => true, () => false));
  check('it opens with the start-up sound, the press and the settings', await hears(p, 'ui/startup') && await hears(p, 'ui/click') && await hears(p, 'ui/settings-open'), await p.evaluate(() => ear.heard));
  check('the menu has the morning of the island behind it', await hears(p, 'environment/menu'));
  await p.hover('.settings h2, .settings header >> nth=0'); await fresh(p); await p.hover('.settings .btn >> nth=-1');
  check('a button answers when the pointer arrives', await hears(p, 'ui/hover'));

  // Settings: every slider and option works, is kept, and can be taken back.
  const ids = await p.locator('[data-volume]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.volume!)), opts = await p.locator('[data-option]').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.option!));
  check('there are eight volumes and seven options', ids.length === 8 && opts.length === 7, { ids, opts });
  await p.locator('.settings [data-volume=master]').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(shots, 'sound-settings.png') });
  const before = await saved() ?? null;
  for (const k of ids) { const l = p.locator(`[data-volume=${k}]`); await l.focus(); await l.press('ArrowLeft'); await l.press('ArrowLeft'); }
  check('moving a slider can be heard', await hears(p, 'ui/slider'));
  for (const k of opts) if (k !== 'muted') await p.click(`[data-option=${k}]`);
  const changed = await saved();
  check('every change is stored at once', ids.every((k) => Math.abs((k === 'master' ? changed.master : changed.sliders[k]) - 0.7) < 0.001) && changed.spatial === false && changed.calm && !changed.heartbeat && changed.soft && changed.background && !changed.captions, { before, changed });
  await p.reload(); await p.waitForFunction(() => snd?.audio); await listen(p); await p.click('.menu-s button >> nth=1'); await p.waitForSelector('.settings');
  check('settings survive a reload', JSON.stringify(await saved()) === JSON.stringify(changed) && await p.locator('[data-volume=vehicle]').inputValue() === '0.7' && await p.locator('[data-option=calm]').isChecked() && await p.evaluate(() => snd.audio!.settings.calm));
  await p.click('text=Reset sound to defaults');
  check('one button brings the defaults back', await p.evaluate(() => { const s = snd.audio!.settings; return s.master === 0.8 && Object.values(s.sliders).every((v) => v === 0.8) && !s.calm && s.captions; }) && await p.locator('[data-volume=weather]').inputValue() === '0.8');

  // What leaves the loudspeaker: each channel is heard, its slider silences it, and so does the mute box.
  const loud = (id: string) => p.evaluate(async (i) => { let m = 0; only(i, { quiet: true }); const end = performance.now() + 700; while (performance.now() < end) { m = Math.max(m, snd.out!.peak); await new Promise((r) => setTimeout(r, 15)); } return m; }, id);
  // A short blow can begin and end between two looks while the page is drawing. So a sound gets up to four chances to be heard, and silence is checked twice.
  const audible = async (id: string) => { let m = 0; for (let n = 0; n < 4 && m <= 0.01; n++) m = Math.max(m, await loud(id)); return m; }, silent = async (id: string) => Math.max(await loud(id), await loud(id));
  const picks: [string, string][] = [['character', 'footsteps/grass-run'], ['vehicle', 'vehicles/horn'], ['combat', 'combat/block'], ['notification', 'events/checkpoint'], ['weather', 'weather/gust'], ['ambience', 'interactions/rockslide'], ['interface', 'items/find-epic']];
  // The birds behind the menu keep quiet meanwhile.
  await p.evaluate(() => { const a = snd.audio!; (globalThis as { only?: unknown }).only = a.start; a.start = () => false; a.hold = () => undefined; }); await sleep(2500);
  const mix: Record<string, number[]> = {};
  for (const [k, id] of picks) { const on = await audible(id); await p.evaluate((q) => { const a = snd.audio!; a.apply({ ...a.settings, sliders: { ...a.settings.sliders, [q]: 0 } }); }, k); await sleep(1500); const off = await silent(id); await p.evaluate((q) => { const a = snd.audio!; a.apply({ ...a.settings, sliders: { ...a.settings.sliders, [q]: 0.8 } }); }, k); await sleep(600); mix[k] = [on, off]; }
  check('every slider turns its own sounds down to nothing', Object.values(mix).every(([on, off]) => on > 0.01 && off < 0.003), mix);
  await p.click('[data-option=muted]'); await sleep(500);
  check('muting is complete', await loud('events/go') < 0.0005); await p.click('[data-option=muted]');
  const files = await p.evaluate(async () => {
    const m = snd.audio!.m, bad: string[] = [], ctx = new OfflineAudioContext(1, 1, 44100), l = Object.entries(m.sounds).flatMap(([id, d]) => Array.from({ length: d.takes }, (_, i) => ({ id, d, u: d.file.replace('{n}', String(i + 1)) })));
    let n = 0; const work = async () => { for (let q = l.pop(); q; q = l.pop()) { try { const b = await ctx.decodeAudioData(await (await fetch(`/assets/audio/${q.u}`)).arrayBuffer()); if (b.duration < 0.02 || (typeof q.d.loop === 'number' && b.duration < q.d.loop + 0.1)) bad.push(`${q.u} ${b.duration}`); n++; } catch { bad.push(q.u); } } };
    await Promise.all(Array.from({ length: 6 }, work)); return { n, bad };
  });
  check('the browser can unpack every sound file', files.n > 900 && !files.bad.length, { n: files.n, bad: files.bad.slice(0, 6) });
  await p.context().close();
}

/** A race that is listened to from the countdown on. */
async function raceaudio(browser: Browser): Promise<void> {
  console.log('Sound of a race');
  const p = await open(browser, 'Sol'); await p.waitForFunction(() => snd?.audio); await listen(p);
  await p.click('.menu-b.first'); await p.click('.pick >> nth=0'); await p.fill('.seed input', '21'); await p.click('text=To the starting line'); await ready(p);
  await p.waitForFunction(() => race.store.t > 0.5, null, { timeout: 30000 });
  const begin = await p.evaluate(() => ear.heard.filter((i) => /count-|events\/go/.test(i)));
  check('the countdown is counted once and in order', JSON.stringify(begin) === JSON.stringify(['events/count-3', 'events/count-2', 'events/count-1', 'events/go']), begin);
  check('feet are heard once the race runs', await p.waitForFunction(() => ear.heard.some((i) => i.startsWith('footsteps/')), null, { timeout: 8000 }).then(() => true, () => false));
  await sleep(9000);
  const run = await p.evaluate(() => ({ peak: ear.peak, mean: ear.sum / ear.frames, heard: ear.heard.length, kinds: new Set(ear.heard).size, loops: [...ear.loops], missing: [...snd.out!.missing], live: snd.out!.live, count: snd.audio!.count, stats: snd.audio!.stats }));
  console.log('   ', JSON.stringify(run));
  check('the race is loud enough and never clips', run.peak > 0.2 && run.peak < 0.98, run.peak);
  check('the country around is heard', run.loops.some((l) => l.startsWith('environment/')), run.loops);
  check('no sound file is missing', !run.missing.length, run.missing);
  await fresh(p); const dead = p.locator('.acts button:disabled').first(), box = (await dead.boundingBox())!; await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check('a button that cannot be used says so', await hears(p, 'ui/denied', 2000), await p.evaluate(() => ear.heard));
  await p.evaluate(() => { snd.audio!.start('events/warn-storm'); });
  check('warnings can be read as well', await p.locator('[data-testid=captions]').getByText('Thunderstorm warning').isVisible({ timeout: 2000 }).catch(() => false)); await p.screenshot({ path: path.join(shots, 'sound-captions.png') });
  await sleep(4200); check('and disappear again', await p.locator('[data-testid=captions]').getByText('Thunderstorm warning').count() === 0);

  // A hidden tab is silent, unless the player wants it otherwise.
  const hide = (h: boolean) => p.evaluate((v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, h), state = () => p.evaluate(() => snd.out!.ctx.state);
  await hide(true); await sleep(400); const asleep = await state(); await hide(false); await sleep(400);
  check('a hidden tab is silent and wakes up again', asleep === 'suspended' && await state() === 'running', asleep);

  // Long running: nothing piles up.
  await p.evaluate(() => race.store.session!.dev!.setSpeed(4)); await sleep(12000);
  const one = await p.evaluate(() => snd.out!.built); await sleep(15000);
  const two = await p.evaluate(() => ({ built: snd.out!.built, live: snd.out!.live, count: snd.audio!.count, memory: snd.out!.memoryUsed / 1048576, loops: snd.audio!.loops.length, peak: ear.peak, drops: snd.audio!.stats }));
  console.log('   ', JSON.stringify({ one, ...two }));
  check('audio nodes are reused instead of piling up', two.built <= 64 && two.live <= two.count + 12 && two.loops <= 24 && two.memory < 95, { one, two });
  check('fast forward does not clip either', two.peak < 0.98, two.peak);
  await p.keyboard.press('Escape'); await p.click('text=Leave the race'); await p.waitForSelector('.menu-b'); await sleep(2600);
  const left = await p.evaluate(() => snd.audio!.loops); check('leaving the race ends all of its sounds', left.length === 1 && left[0] === 'environment/menu', left);
  await p.context().close();
}

/** Watching: the ears go where the camera goes. */
async function watchaudio(browser: Browser): Promise<void> {
  console.log('Sound of watching');
  const p = await open(browser, 'Sol'); await p.waitForFunction(() => snd?.audio); await listen(p);
  await p.click('.menu-b >> nth=2'); await p.fill('.seed input', '11'); await p.click('text=Start watching'); await ready(p); await skip(p, 900); await sleep(2500);
  const around = () => p.evaluate(() => [...snd.audio!.loops].sort().join(' ')), places = new Set<string>();
  await fresh(p); for (const k of [0, 5, 10, 14]) { await p.evaluate((n) => race.store.followRacer(race.store.order[n]), k); await sleep(2600); places.add(await around()); }
  check('changing the camera changes what is heard', places.size > 1 && await hears(p, 'ui/camera'), [...places]);
  check('and leaves nothing of the old place behind', await p.evaluate(() => snd.audio!.loops.length <= 14 && snd.out!.live <= snd.audio!.count + 10), await p.evaluate(() => [snd.audio!.loops, snd.out!.live, snd.audio!.count]));
  const last = await p.evaluate(() => ({ peak: ear.peak, missing: [...snd.out!.missing] })); check('watching does not clip and misses no file', last.peak < 0.98 && !last.missing.length, last);
  await p.context().close();
}

const parts = { start, observe, follow, single, company, journey, controls, places, touch, online, audio, raceaudio, watchaudio }, pick = process.argv.slice(2).filter((a) => a in parts) as (keyof typeof parts)[];
const browser = await chromium.launch({ channel: (process.env.E2E_CHANNEL ?? 'chrome') || undefined, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.E2E_ARGS ?? '').split(' ').filter(Boolean)] });
for (const k of pick.length ? pick : (Object.keys(parts) as (keyof typeof parts)[])) {
  try { await parts[k](browser); } catch (e) { check(`${k} ran to the end`, false, (e as Error).message.split('\n').slice(0, 6)); for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(shots, `failed-${k}-${n++}.png`), timeout: 8000 }).catch(() => undefined); }
}
check('no errors in the browser console', !errors.length, errors.slice(0, 5));
await browser.close();
await server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

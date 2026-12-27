import { randomBytes, randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { CHARACTERS } from '../shared/data/characters';
import { MAX_RACERS, type ClientToServer, type Command, type LobbyState, type RaceStart, type Role, type RoomSummary, type ServerToClient } from '../shared/net/protocol';
import { RaceSim } from '../shared/sim/race';
import { combatViews, detailOf, fastRows, ownView, selfView, talesOf, worldView, type Frame, type WorldView } from '../shared/sim/view';
import { diffWorld } from '../shared/sim/worldsync';

export type IO = Server<ClientToServer, ServerToClient>;
export type Client = Socket<ClientToServer, ServerToClient>;

const TICK = 1 / 20;
/** Simulation steps between position updates, private updates and full updates. */
const FAST_EVERY = 2, SELF_EVERY = 4, FULL_EVERY = 10;

interface Member {
  id: string; token: string; name: string; role: Role; char: number | null; ready: boolean; client: Client | null; /** Their island is painted. */ here: boolean;
  worldRev: number; feedId: number; budget: number;
}

const id = () => randomBytes(5).toString('hex');

/** One multiplayer room. The server owns the simulation; clients only send commands and draw frames. */
export class Room {
  members: Member[] = [];
  stage: LobbyState['stage'] = 'lobby';
  seed = randomInt(1, 1_000_000);
  sim: RaceSim | null = null;
  private start: { seed: number; raceSeed: number } | null = null;
  private timer: NodeJS.Timeout | null = null;
  private steps = 0;
  private acc = 0;
  /** The picture of the world everybody has, so that only changes have to be sent. */
  private shown: WorldView | null = null;
  private last = 0;
  /** The countdown stands still until then, or until every racer can see the island. */
  private holdUntil = 0;
  emptySince = Date.now();

  constructor(readonly code: string, private io: IO, private countdown = 4, private wait = 8) {}

  // --- Membership -------------------------------------------------------------
  add(client: Client, name: string, role: Role): Member | string {
    if (role === 'racer') {
      if (this.stage !== 'lobby') return 'That race has already started. You can join as an observer.';
      if (this.members.filter((m) => m.role === 'racer').length >= MAX_RACERS) return 'All 15 racer places are taken. You can join as an observer.';
    }
    if (this.members.length >= 60) return 'This room is full.';
    const m: Member = { id: id(), token: randomBytes(16).toString('hex'), name: this.unique(name), role, char: null, ready: false, client: null, here: false, worldRev: -1, feedId: 0, budget: 60 };
    if (role === 'racer') m.char = this.freeChars()[0] ?? null;
    this.members.push(m);
    this.attach(m, client);
    return m;
  }
  resume(client: Client, token: string): Member | null {
    const m = this.members.find((q) => q.token === token);
    if (!m) return null;
    if (m.client && m.client !== client) m.client.disconnect(true);
    this.attach(m, client);
    return m;
  }
  private attach(m: Member, client: Client): void {
    m.client = client;
    m.worldRev = -1; m.feedId = 0;
    void client.join(this.code);
    this.broadcastLobby();
    if (this.sim && this.stage !== 'lobby') {
      const r = this.racerOf(m);
      if (r) {
        // The AI kept the seat warm; the player takes over again.
        r.connected = true;
        if (r.ai) { this.sim.command(r.id, { t: 'autopilot', on: false }); this.sim.news('race', `${r.name} is back in control.`, r.id); }
      }
      this.sendStart(m);
    }
  }
  detach(m: Member, leaving: boolean): void {
    m.client = null;
    const r = this.racerOf(m);
    if (r && this.sim && this.sim.phase !== 'finished') {
      r.connected = false;
      this.sim.command(r.id, { t: 'autopilot', on: true });
      this.sim.news('race', `${r.name} lost connection. The AI is taking over for now.`, r.id);
    }
    if (leaving || this.stage === 'lobby') { if (leaving) this.members = this.members.filter((q) => q !== m); }
    if (!this.members.some((q) => q.client)) this.emptySince = Date.now();
    this.broadcastLobby();
  }
  get active(): number { return this.members.filter((m) => m.client).length; }
  private unique(name: string): string {
    let n = name, k = 2;
    while (this.members.some((m) => m.name === n)) n = `${name.slice(0, 13)} ${k++}`;
    return n;
  }
  private freeChars(): number[] { return CHARACTERS.map((c) => c.id).filter((c) => !this.members.some((m) => m.char === c)); }
  private racerOf(m: Member) { return m.role === 'racer' && m.char !== null && this.sim && this.start ? this.sim.racers[m.char] : null; }

  // --- Lobby --------------------------------------------------------------------
  host(): Member | undefined { return this.members.find((m) => m.client && m.role === 'racer') ?? this.members.find((m) => m.client); }
  lobby(): LobbyState {
    const host = this.host();
    return {
      code: this.code, seed: this.seed, stage: this.stage, aiFill: MAX_RACERS - this.members.filter((m) => m.role === 'racer').length,
      players: this.members.map((m) => ({ id: m.id, name: m.name, role: m.role, char: m.char, ready: m.ready, connected: m.client !== null, host: m === host })),
    };
  }
  broadcastLobby(): void { this.io.to(this.code).emit('lobby', this.lobby()); }
  summary(): RoomSummary {
    return { code: this.code, stage: this.stage, racers: this.members.filter((m) => m.role === 'racer').length, observers: this.members.filter((m) => m.role === 'observer').length, host: this.host()?.name ?? '' };
  }
  pick(m: Member, char: number): boolean {
    if (this.stage !== 'lobby' || m.role !== 'racer' || !CHARACTERS[char] || this.members.some((q) => q !== m && q.char === char)) return false;
    m.char = char;
    m.ready = false;
    this.broadcastLobby();
    return true;
  }
  setReady(m: Member, on: boolean): void { if (this.stage === 'lobby' && m.role === 'racer') { m.ready = on; this.broadcastLobby(); } }
  setSeed(m: Member, seed: number): void { if (this.stage === 'lobby' && m === this.host() && Number.isInteger(seed) && seed > 0 && seed < 1e9) { this.seed = seed; this.broadcastLobby(); } }

  begin(m: Member): string | null {
    if (this.stage !== 'lobby') return 'The race is already running.';
    if (m !== this.host()) return 'Only the host can start the race.';
    const racers = this.members.filter((q) => q.role === 'racer' && q.client);
    if (racers.some((q) => q !== m && !q.ready)) return 'Waiting for everybody to be ready.';
    // Drop racers who left the lobby without coming back.
    this.members = this.members.filter((q) => q.client);
    this.start = { seed: this.seed, raceSeed: randomInt(1, 2 ** 31 - 1) };
    this.sim = new RaceSim({ ...this.start, countdown: this.countdown, humans: racers.filter((q) => q.char !== null).map((q) => ({ racer: q.char!, name: q.name })) });
    this.stage = 'race';
    this.shown = null;
    this.steps = 0; this.acc = 0; this.last = performance.now(); this.holdUntil = this.last + this.wait * 1000;
    for (const q of this.members) { q.worldRev = -1; q.feedId = 0; q.here = false; this.sendStart(q); }
    this.broadcastLobby();
    this.timer = setInterval(() => this.loop(), 1000 * TICK);
    return null;
  }
  private sendStart(m: Member): void {
    if (!m.client || !this.start || !this.sim) return;
    const racer = m.role === 'racer' && m.char !== null ? m.char : null;
    m.client.emit('race', { ...this.start, racer } satisfies RaceStart);
    m.client.emit('frame', this.frameFor(m, true, true));
  }
  again(m: Member): void {
    if (this.stage !== 'results' || m !== this.host()) return;
    this.stage = 'lobby'; this.sim = null; this.start = null; this.seed = randomInt(1, 1_000_000);
    this.members = this.members.filter((q) => q.client);
    for (const q of this.members) q.ready = false;
    this.broadcastLobby();
  }

  here(m: Member): void { m.here = true; }

  // --- Simulation -----------------------------------------------------------------
  /** Observers have no racer, so nothing they send can reach the simulation. */
  command(m: Member, c: Command): void {
    if (m.role !== 'racer' || m.char === null || !this.sim || this.stage !== 'race') return;
    if (typeof c !== 'object' || c === null || typeof c.t !== 'string') return;
    // Letting go always gets through, or a racer whose player sent too much would run on.
    const release = (c.t === 'move' && !c.x && !c.y) || ((c.t === 'sprint' || c.t === 'brake') && !c.on);
    if (m.budget <= (release ? -60 : 0)) return;
    m.budget--;
    try { this.sim.command(m.char, c); } catch (err) { console.warn(`[${this.code}] rejected command ${c.t}:`, (err as Error).message); }
  }
  private loop(): void {
    const sim = this.sim;
    if (!sim) return;
    const now = performance.now();
    // Nobody should lose the start of a race to a computer that is still painting.
    if (now < this.holdUntil && this.members.some((m) => m.client && m.role === 'racer' && !m.here)) { this.last = now; return; }
    this.holdUntil = 0;
    // Never try to catch up more than half a second after a stall.
    this.acc = Math.min(0.5, this.acc + (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= TICK) {
      this.acc -= TICK;
      sim.step(TICK);
      this.steps++;
      if (this.steps % 20 === 0) for (const m of this.members) m.budget = Math.min(60, m.budget + 40);
      if (this.steps % FAST_EVERY === 0) this.publish(this.steps % SELF_EVERY === 0, this.steps % FULL_EVERY === 0);
    }
    if (sim.phase === 'finished' && this.stage === 'race') {
      this.publish(true, true);
      this.stage = 'results';
      this.stop();
      this.broadcastLobby();
    }
  }
  private publish(self: boolean, full: boolean): void {
    const sim = this.sim!;
    const base: Frame = { t: sim.t, phase: sim.phase, fast: fastRows(sim), combats: combatViews(sim) };
    const detail = full ? sim.racers.map((r) => detailOf(sim, r)) : undefined, tales = full ? talesOf(sim) : undefined;
    const world = full && this.members.some((m) => m.client && m.worldRev !== sim.worldRev) ? worldView(sim) : undefined;
    const before = this.shown, patch = world && before ? diffWorld(before, world) : undefined;
    if (world) this.shown = world;
    for (const m of this.members) {
      if (!m.client) continue;
      const f: Frame = { ...base };
      if (detail) {
        f.detail = detail; f.weather = sim.weather; f.tales = tales;
        if (world && m.worldRev !== sim.worldRev) { if (patch && before && m.worldRev === before.rev) f.patch = patch; else f.world = world; m.worldRev = sim.worldRev; }
        const news = sim.feed.filter((q) => q.id > m.feedId);
        if (news.length) { f.feed = news; m.feedId = news[news.length - 1].id; }
      }
      if (m.role === 'racer' && m.char !== null) { f.own = ownView(sim, m.char); if (self) f.self = selfView(sim, m.char); }
      m.client.emit('frame', f);
    }
  }
  private frameFor(m: Member, self: boolean, full: boolean): Frame {
    const sim = this.sim!;
    const f: Frame = { t: sim.t, phase: sim.phase, fast: fastRows(sim), combats: combatViews(sim), weather: sim.weather };
    if (full) { f.detail = sim.racers.map((r) => detailOf(sim, r)); f.tales = talesOf(sim); f.world = worldView(sim); f.feed = sim.feed.slice(-60); m.worldRev = sim.worldRev; m.feedId = sim.feed.at(-1)?.id ?? 0; }
    if (m.role === 'racer' && m.char !== null) { f.own = ownView(sim, m.char); if (self) f.self = selfView(sim, m.char); }
    return f;
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

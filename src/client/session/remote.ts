import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, Failure, JoinReply, LobbyState, Role, RoomSummary, ServerToClient } from '../../shared/net/protocol';
import { GameStore, type Session } from './store';

type Sock = Socket<ServerToClient, ClientToServer>;
const TOKEN = 'great-wild-race.seat';
interface Seat { code: string; token: string }
const readSeat = (): Seat | null => { try { return JSON.parse(sessionStorage.getItem(TOKEN) ?? 'null') as Seat | null; } catch { return null; } };
const writeSeat = (s: Seat | null) => { try { if (s) sessionStorage.setItem(TOKEN, JSON.stringify(s)); else sessionStorage.removeItem(TOKEN); } catch { /* storage blocked: rejoining after a reload is unavailable */ } };

/** Online connection: lobby plus a race whose state arrives from the server. */
export class Online {
  private socket: Sock;
  lobby: LobbyState | null = null;
  you = '';
  store: GameStore | null = null;
  status: 'connecting' | 'online' | 'reconnecting' = 'connecting';
  ping = 0;
  notice = '';
  private seat: Seat | null = null;
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setInterval>;

  /** With `back`, a page that was refreshed during a race returns to its racer as soon as it connects. */
  constructor(url?: string, back = false) {
    if (back) this.seat = readSeat();
    this.socket = io(url ?? window.location.origin, { transports: ['websocket', 'polling'] });
    this.socket.on('connect', () => {
      this.status = 'online';
      // A dropped connection gets its racer back as soon as the socket returns.
      if (this.seat) this.socket.emit('resume', this.seat, (r) => { if (!r.ok) { this.fail(r); } else this.joined(r); });
      this.changed();
    });
    this.socket.on('disconnect', () => { this.status = 'reconnecting'; this.changed(); });
    this.socket.on('connect_error', () => { if (this.status !== 'reconnecting') this.status = 'connecting'; this.changed(); });
    this.socket.on('lobby', (l) => { this.lobby = l; if (l.stage === 'lobby' && this.store) { this.store.dispose(); this.store = null; } this.changed(); });
    this.socket.on('race', (r) => {
      if (this.store && this.store.seed === r.seed && this.store.me === r.racer) return;
      this.store?.dispose();
      const store = new GameStore(r.racer === null ? 'observe' : 'multi', r.seed, r.racer, 0.17);
      const self = this;
      const session: Session = { command: (c) => { this.socket.emit('cmd', c); }, dispose: () => undefined, here: () => { this.socket.emit('here'); }, get ping() { return self.ping; }, get status() { return self.status === 'online' ? 'online' : 'reconnecting'; } };
      store.session = session;
      this.store = store;
      this.changed();
    });
    this.socket.on('frame', (f) => { this.store?.apply(f); });
    this.socket.on('notice', (t) => { this.notice = t; this.changed(); });
    this.timer = setInterval(() => { if (this.socket.connected) this.socket.emit('clock', performance.now(), (sent) => { this.ping = Math.round(performance.now() - sent); }); }, 2000);
  }
  subscribe(f: () => void): () => void { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private changed(): void { this.subs.forEach((f) => f()); }
  private fail(r: Failure): void { this.seat = null; writeSeat(null); this.lobby = null; this.store?.dispose(); this.store = null; this.notice = r.error; this.changed(); }
  private joined(r: Extract<JoinReply, { ok: true }>): void { this.you = r.you; this.lobby = r.lobby; this.seat = { code: r.code, token: r.token }; writeSeat(this.seat); this.notice = ''; this.changed(); }
  private reply = (done: (error?: string) => void) => (r: JoinReply) => { if (r.ok) { this.joined(r); done(); } else done(r.error); };

  static savedSeat(): Seat | null { return readSeat(); }
  rooms(): Promise<RoomSummary[]> { return new Promise((ok) => { if (!this.socket.connected) ok([]); else this.socket.emit('rooms', ok); }); }
  create(name: string, role: Role): Promise<string | undefined> { return new Promise((ok) => this.socket.emit('create', { name, role }, this.reply(ok))); }
  join(code: string, name: string, role: Role): Promise<string | undefined> { return new Promise((ok) => this.socket.emit('join', { code, name, role }, this.reply(ok))); }
  resume(): Promise<string | undefined> { const s = readSeat(); return new Promise((ok) => { if (!s) ok('No race to return to.'); else this.socket.emit('resume', s, this.reply((e) => { if (e) writeSeat(null); ok(e); })); }); }
  pick(char: number): void { this.socket.emit('pick', char, () => undefined); }
  ready(on: boolean): void { this.socket.emit('ready', on); }
  seed(v: number): void { this.socket.emit('seed', v); }
  start(): Promise<string | undefined> { return new Promise((ok) => this.socket.emit('start', (r) => ok(r.ok ? undefined : r.error))); }
  again(): void { this.socket.emit('again'); }
  leave(): void { this.socket.emit('leave'); this.seat = null; writeSeat(null); this.lobby = null; this.store?.dispose(); this.store = null; this.changed(); }
  close(): void { clearInterval(this.timer); this.store?.dispose(); this.store = null; this.socket.disconnect(); this.subs.clear(); }
}

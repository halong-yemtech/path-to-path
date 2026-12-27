import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import sirv from 'sirv';
import type { ClientToServer, JoinReply, Role, ServerToClient } from '../shared/net/protocol';
import { Room, type Client, type IO } from './room';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const EMPTY_ROOM_MS = 5 * 60_000;

const cleanName = (n: unknown): string => (typeof n === 'string' ? n.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 16) : '') || 'Racer';
const cleanRole = (r: unknown): Role => (r === 'observer' ? 'observer' : 'racer');

export interface GameServer { http: HttpServer; io: IO; rooms: Map<string, Room>; close: () => Promise<void> }

export function createGameServer(opt: { dist?: string; countdown?: number; /** Longest the start waits for slow computers, in seconds. */ wait?: number } = {}): GameServer {
  const rooms = new Map<string, Room>();
  const files = opt.dist && existsSync(opt.dist) ? sirv(opt.dist, { single: true, gzip: true }) : null;
  const http = createServer((req, res) => {
    if (req.url === '/api/health') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, rooms: rooms.size })); return; }
    if (files) { files(req, res); return; }
    res.statusCode = 404;
    res.end('The game client is not built. Run "npm run build", or use "npm run dev" and open port 5173.');
  });
  const io: IO = new Server<ClientToServer, ServerToClient>(http, { maxHttpBufferSize: 64 * 1024, perMessageDeflate: { threshold: 2048 } });

  const newCode = (): string => {
    for (;;) {
      const c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      if (!rooms.has(c)) return c;
    }
  };

  io.on('connection', (client: Client) => {
    let room: Room | null = null;
    let me: string | null = null;
    const member = () => room?.members.find((m) => m.id === me && m.client === client) ?? null;
    const part = (leaving: boolean) => {
      const m = member();
      if (room && m) { void client.leave(room.code); room.detach(m, leaving); }
      room = null; me = null;
    };
    const enter = (r: Room, got: ReturnType<Room['add']> | null, reply: (r: JoinReply) => void) => {
      if (!got || typeof got === 'string') { reply({ ok: false, error: got || 'Could not rejoin that race.' }); return; }
      room = r; me = got.id;
      reply({ ok: true, code: r.code, you: got.id, token: got.token, lobby: r.lobby() });
    };
    const fn = (f: unknown): f is (...a: unknown[]) => void => typeof f === 'function';

    client.on('rooms', (reply) => { if (fn(reply)) reply([...rooms.values()].filter((r) => r.active > 0).map((r) => r.summary()).slice(0, 40)); });
    client.on('create', (p, reply) => {
      if (!fn(reply)) return;
      if (rooms.size >= 200) { reply({ ok: false, error: 'The server is full right now.' }); return; }
      part(true);
      const r = new Room(newCode(), io, opt.countdown, opt.wait);
      rooms.set(r.code, r);
      enter(r, r.add(client, cleanName(p?.name), cleanRole(p?.role)), reply);
    });
    client.on('join', (p, reply) => {
      if (!fn(reply)) return;
      const r = rooms.get(String(p?.code ?? '').trim().toUpperCase());
      if (!r) { reply({ ok: false, error: 'No room has that code. Check it and try again.' }); return; }
      part(true);
      enter(r, r.add(client, cleanName(p?.name), cleanRole(p?.role)), reply);
    });
    client.on('resume', (p, reply) => {
      if (!fn(reply)) return;
      const r = rooms.get(String(p?.code ?? '').trim().toUpperCase());
      if (!r) { reply({ ok: false, error: 'That race is over.' }); return; }
      part(true);
      enter(r, r.resume(client, String(p?.token ?? '')), reply);
    });
    client.on('leave', () => part(true));
    client.on('pick', (c, reply) => { const m = member(); const ok = !!(room && m && room.pick(m, Number(c))); if (fn(reply)) reply(ok); });
    client.on('ready', (on) => { const m = member(); if (room && m) room.setReady(m, !!on); });
    client.on('seed', (s) => { const m = member(); if (room && m) room.setSeed(m, Number(s)); });
    client.on('start', (reply) => { const m = member(); const err = room && m ? room.begin(m) : 'Join a room first.'; if (fn(reply)) reply(err ? { ok: false, error: err } : { ok: true }); });
    client.on('again', () => { const m = member(); if (room && m) room.again(m); });
    client.on('here', () => { const m = member(); if (room && m) room.here(m); });
    client.on('cmd', (c) => { const m = member(); if (room && m) room.command(m, c); });
    client.on('clock', (sent, reply) => { if (fn(reply)) reply(sent); });
    client.on('disconnect', () => part(false));
  });

  const sweep = setInterval(() => {
    for (const [c, r] of rooms) if (!r.active && Date.now() - r.emptySince > EMPTY_ROOM_MS) { r.stop(); rooms.delete(c); }
  }, 20_000);
  sweep.unref();

  return {
    http, io, rooms,
    close: async () => { clearInterval(sweep); for (const r of rooms.values()) r.stop(); await io.close(); },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  const s = createGameServer({ dist: path.join(root, 'dist') });
  s.http.listen(port, host, () => console.log(`The Great Wild Race server is listening on http://localhost:${port}`));
  const stop = () => { void s.close().then(() => process.exit(0)); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

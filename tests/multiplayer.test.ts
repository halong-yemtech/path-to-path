import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { createGameServer, type GameServer } from '../src/server/index';
import type { ClientToServer, JoinOk, JoinReply, LobbyState, RaceStart, Role, RoomSummary, ServerToClient } from '../src/shared/net/protocol';
import { tell } from '../src/shared/sim/journey/chronicle';
import type { Frame } from '../src/shared/sim/view';

type C = Socket<ServerToClient, ClientToServer>;
let server: GameServer;
let url = '';
const open: C[] = [];

const connect = async (): Promise<C> => {
  const c: C = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  open.push(c);
  await new Promise<void>((ok, no) => { c.once('connect', ok); c.once('connect_error', no); });
  return c;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const join = (c: C, code: string, name: string, role: Role = 'racer') => new Promise<JoinReply>((r) => c.emit('join', { code, name, role }, r));
const create = (c: C, name: string) => new Promise<JoinOk>((r) => c.emit('create', { name, role: 'racer' }, (x) => r(x as JoinOk)));
const start = (c: C) => new Promise<{ ok: boolean; error?: string }>((r) => c.emit('start', r));
const frames = (c: C) => { const list: Frame[] = []; c.on('frame', (f) => list.push(f)); return list; };
const raceOf = (c: C) => new Promise<RaceStart>((r) => c.once('race', r));

beforeAll(async () => {
  server = createGameServer({ countdown: 0.4, wait: 0 });
  await new Promise<void>((r) => server.http.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
});
afterAll(async () => { for (const c of open) c.close(); await server.close(); });

describe('multiplayer', () => {
  it('runs rooms with codes, characters, a ready check and synchronised races', async () => {
    const [a, b, eye] = await Promise.all([connect(), connect(), connect()]);
    const room = await create(a, 'Ann');
    expect(room.code).toMatch(/^[A-Z]{5}$/);
    expect((await join(b, 'NOPE1', 'Bob')).ok).toBe(false);
    const jb = await join(b, room.code.toLowerCase(), 'Bob') as JoinOk;
    expect(jb.ok).toBe(true);
    const je = await join(eye, room.code, 'Eve', 'observer') as JoinOk;
    expect(je.ok).toBe(true);
    const list = await new Promise<RoomSummary[]>((r) => eye.emit('rooms', r));
    expect(list.find((q) => q.code === room.code)).toMatchObject({ racers: 2, observers: 1 });

    // Characters are exclusive.
    expect(await new Promise((r) => a.emit('pick', 4, r))).toBe(true);
    expect(await new Promise((r) => b.emit('pick', 4, r))).toBe(false);
    expect(await new Promise((r) => b.emit('pick', 9, r))).toBe(true);
    // The host cannot start before everybody is ready, and guests cannot start at all.
    expect((await start(a)).ok).toBe(false);
    b.emit('ready', true);
    await wait(80);
    expect((await start(b)).ok).toBe(false);
    const got = Promise.all([raceOf(a), raceOf(b), raceOf(eye)]);
    const [fa, fb, fe] = [frames(a), frames(b), frames(eye)];
    expect((await start(a)).ok).toBe(true);
    const [ra, rb, re] = await got;
    expect(ra.seed).toBe(rb.seed); expect(re.seed).toBe(ra.seed);
    expect([ra.racer, rb.racer, re.racer]).toEqual([4, 9, null]);
    await wait(1500);

    // Same moment in the race means identical numbers for every client.
    const key = (f: Frame) => f.t.toFixed(3);
    const B = new Map(fb.map((f) => [key(f), f])), E = new Map(fe.map((f) => [key(f), f]));
    const shared = fa.filter((f) => f.t > 0.2 && B.has(key(f)) && E.has(key(f)));
    expect(shared.length).toBeGreaterThan(5);
    for (const f of shared) { expect(f.fast.length).toBe(15); expect(B.get(key(f))!.fast).toEqual(f.fast); expect(E.get(key(f))!.fast).toEqual(f.fast); }
    // Everybody left the line together.
    expect(fa.at(-1)!.fast.every((r) => r[6] > 0)).toBe(true);
    // Two humans, thirteen AI racers.
    const d = fa.filter((f) => f.detail).at(-1)!.detail!;
    expect(d.filter((r) => r.human).map((r) => r.id)).toEqual([4, 9]);
    expect(d.filter((r) => !r.human && r.ai).length).toBe(13);
    // Private decisions go only to their owner.
    expect(fa.some((f) => f.self?.id === 4)).toBe(true);
    expect(fe.every((f) => !f.self)).toBe(true);
    // What the adventure director thinks of somebody stays on the server.
    expect([fa, fb, fe].flat().flatMap((f) => f.detail ?? []).some((r) => r.director)).toBe(false);

    // A player's command reaches the shared race.
    b.emit('cmd', { t: 'pace', pace: 1 });
    await wait(700);
    expect(fa.filter((f) => f.detail).at(-1)!.detail![9].pace).toBe(1);

    // Observers cannot change anything, whatever they send.
    const sim = server.rooms.get(room.code)!.sim!;
    const before = sim.racers.map((r) => [r.pace, r.ai, r.resting]);
    const real = sim.command.bind(sim);
    let calls = 0;
    sim.command = (id, c) => { if (id !== 4 && id !== 9 && !sim.racers[id].ai) calls++; if (c.t === 'rest' && id === 4) calls++; return real(id, c); };
    eye.emit('cmd', { t: 'rest', on: true }); eye.emit('cmd', { t: 'autopilot', on: true }); eye.emit('cmd', { t: 'pace', pace: 4 }); eye.emit('pick', 4, () => {});
    await wait(250);
    expect(calls).toBe(0);
    expect(sim.racers.filter((r) => r.human).map((r) => r.pace)).toEqual(before.filter((_, i) => [4, 9].includes(i)).map((x) => x[0]));
    sim.command = real;

    // A lost connection hands the racer to the AI; resuming takes it back.
    b.close();
    await wait(250);
    expect(sim.racers[9].ai).toBe(true); expect(sim.racers[9].connected).toBe(false);
    const s1 = sim.racers[9].s;
    await wait(400);
    expect(sim.racers[9].s).toBeGreaterThan(s1);
    const b2 = await connect();
    const rr = raceOf(b2);
    const back = await new Promise<JoinReply>((r) => b2.emit('resume', { code: room.code, token: jb.token }, r));
    expect(back.ok).toBe(true);
    expect((await rr).racer).toBe(9);
    expect(sim.racers[9].ai).toBe(false); expect(sim.racers[9].connected).toBe(true);
    // Late arrivals can watch but not race.
    const late = await connect();
    expect((await join(late, room.code, 'Late')).ok).toBe(false);
    expect((await join(late, room.code, 'Late', 'observer')).ok).toBe(true);
    // Once somebody has arrived, everybody can read the same story of the race.
    expect(fa.every((f) => !f.tales)).toBe(true);
    tell(sim, 'laugh', sim.racers[7], 'Mia was robbed by a bird.', 9); sim.racers[2].finishTime = sim.t;
    const fl = frames(late);
    await wait(700);
    for (const l of [fa, fe, fl]) expect(l.filter((f) => f.tales).at(-1)?.tales?.map((q) => q.text)).toContain('Mia was robbed by a bird.');
  }, 20000);

  it('limits a room to 15 racers, observers not counted', async () => {
    const h = await connect();
    const room = await create(h, 'Host');
    const cs = await Promise.all(Array.from({ length: 16 }, connect));
    const obs = await join(cs[15], room.code, 'Watcher', 'observer');
    expect(obs.ok).toBe(true);
    const rs: JoinReply[] = [];
    for (let i = 0; i < 15; i++) rs.push(await join(cs[i], room.code, `P${i}`));
    expect(rs.filter((r) => r.ok).length).toBe(14);
    expect(rs[14].ok).toBe(false);
    const lobby = await new Promise<LobbyState>((r) => { h.once('lobby', r); cs[0].emit('ready', true); });
    expect(lobby.aiFill).toBe(0);
    expect(new Set(lobby.players.filter((p) => p.role === 'racer').map((p) => p.char)).size).toBe(15);
  });

  it('survives malformed input', async () => {
    const c = await connect();
    const raw = c as unknown as Socket;
    raw.emit('create', null, () => {}); raw.emit('join'); raw.emit('cmd', null); raw.emit('cmd', { t: 'route', edge: 'x' }); raw.emit('pick', {}, 5); raw.emit('start');
    await wait(120);
    expect(c.connected).toBe(true);
    expect((await create(c, '<b>x</b>')).lobby.players[0].name).toBe('bxb');
  });
});

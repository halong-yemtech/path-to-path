import { afterAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { startLocal } from '../src/client/session/local';
import { createGameServer, type GameServer } from '../src/server/index';
import type { ClientToServer, JoinOk, JoinReply, ServerToClient } from '../src/shared/net/protocol';
import { worldPos } from '../src/shared/map/geometry';
import { crowd } from '../src/shared/sim/actions';
import { RaceSim } from '../src/shared/sim/race';
import { selfView } from '../src/shared/sim/view';
import { mapOf } from './helpers';

// The painted ground needs a browser. The clock does not.
vi.mock('../src/client/game/terrain', () => ({ Terrain: class {} }));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('the starting line', () => {
  it('gives every racer a place of their own', () => {
    const sim = new RaceSim({ seed: 11, map: mapOf(11) }), at = sim.racers.map((r) => sim.posOf(r));
    for (const [i, p] of at.entries()) for (const q of at.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(1.5);
    // Nobody stands ahead of anybody, and nobody beside the road.
    expect(new Set(sim.racers.map((r) => r.s)).size).toBe(1);
    for (const r of sim.racers) expect(Math.abs(r.lat)).toBeLessThan(sim.edge(r).half - 1);
    // Junctions still bring everybody together.
    const e = sim.map.edges.find((q) => q.from !== sim.map.start)!, a = worldPos(e, 0, 0), b = worldPos(e, 0, 4);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(2);
  });

  it('lets a player who sprints and chooses early keep up, by the same rules as the AI', () => {
    const place = (sprints: boolean) => {
      let sum = 0, n = 0;
      for (const who of [0, 4, 9, 14]) for (const raceSeed of [1, 2]) {
        const sim = new RaceSim({ seed: 11, raceSeed, map: mapOf(11), countdown: 1, humans: [{ racer: who }] }), r = sim.racers[who];
        // The key may be held down before the start.
        if (sprints) { sim.command(who, { t: 'sprint', on: true }); sim.command(who, { t: 'pace', pace: 3 }); }
        while (sim.t < 45) {
          sim.step(0.05);
          if (sprints) { if (r.sprint ? r.wind < 8 : r.wind > 97) sim.command(who, { t: 'sprint', on: !r.sprint }); }
          const j = r.next === null ? selfView(sim, who)?.junction : null;
          if (j) sim.command(who, { t: 'route', edge: (j.routes.find((q) => q.best) ?? j.routes[0]).edge });
        }
        sum += r.rank; n++;
      }
      return sum / n;
    };
    expect(place(true)).toBeLessThan(9);
    expect(place(false)).toBeGreaterThan(place(true) + 3);
  });

  it('keeps dangers out of the first minute, until the first road is chosen', () => {
    for (let raceSeed = 1; raceSeed <= 6; raceSeed++) for (const r of new RaceSim({ seed: 11, raceSeed, map: mapOf(11) }).racers) expect(r.j.hazardAt).toBeGreaterThanOrEqual(40);
  });

  it('names a few helpers and counts the rest', () => {
    const q = (...n: string[]) => crowd(n.map((name) => ({ name })));
    expect(q('Mia')).toBe('Mia'); expect(q('Mia', 'Leo')).toBe('Mia and Leo'); expect(q('Mia', 'Leo', 'Jack')).toBe('Mia, Leo and Jack');
    expect(q('Mia', 'Leo', 'Jack', 'Emma', 'Noah')).toBe('Mia, Leo and 3 others');
  });
});

describe('waiting for the island to be painted', () => {
  it('costs no race time offline', async () => {
    const S = startLocal({ mode: 'single', seed: 11, racer: 0, countdown: 0.5, hold: true }), t = S.t;
    await wait(250);
    expect(S.t).toBe(t); expect(S.waiting).toBe(true);
    S.session!.dev!.setHeld(false);
    await wait(250);
    expect(S.t).toBeGreaterThan(t); expect(S.waiting).toBe(false);
    S.dispose();
  });

  const servers: GameServer[] = [], open: Socket[] = [];
  afterAll(async () => { for (const c of open) c.close(); for (const s of servers) await s.close(); });
  type C = Socket<ServerToClient, ClientToServer>;
  /** Two players and an observer whose race has just been started. */
  const race = async (patience: number) => {
    const server = createGameServer({ countdown: 0.3, wait: patience }); servers.push(server);
    await new Promise<void>((r) => server.http.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
    const connect = async () => { const c: C = io(url, { transports: ['websocket'], forceNew: true, reconnection: false }); open.push(c as unknown as Socket); await new Promise<void>((r) => c.once('connect', r)); return c; };
    const [a, b, eye] = await Promise.all([connect(), connect(), connect()]);
    const room = await new Promise<JoinOk>((r) => a.emit('create', { name: 'Ann', role: 'racer' }, (x) => r(x as JoinOk)));
    await new Promise<JoinReply>((r) => b.emit('join', { code: room.code, name: 'Bob', role: 'racer' }, r));
    await new Promise<JoinReply>((r) => eye.emit('join', { code: room.code, name: 'Eve', role: 'observer' }, r));
    b.emit('ready', true); await wait(60);
    expect((await new Promise<{ ok: boolean }>((r) => a.emit('start', r))).ok).toBe(true);
    return { a, b, t: () => server.rooms.get(room.code)!.sim!.t };
  };

  it('holds an online start until every racer is there, but not for observers', async () => {
    const { a, b, t } = await race(5), from = t();
    a.emit('here'); await wait(300);
    expect(t()).toBe(from);
    b.emit('here'); await wait(300);
    expect(t()).toBeGreaterThan(from);
  });

  it('does not wait forever, nor for somebody who has left', async () => {
    const slow = await race(0.4), from = slow.t();
    slow.a.emit('here'); await wait(200); expect(slow.t()).toBe(from);
    await wait(500); expect(slow.t()).toBeGreaterThan(from);
    const gone = await race(5), at = gone.t();
    gone.a.emit('here'); gone.b.close(); await wait(400);
    expect(gone.t()).toBeGreaterThan(at);
  });
});

import type { Command, FeedEvent } from '../sim/types';
import type { Frame } from '../sim/view';

export const MAX_RACERS = 15;
export type Role = 'racer' | 'observer';

export interface LobbyPlayer { id: string; name: string; role: Role; char: number | null; ready: boolean; connected: boolean; host: boolean }
export interface LobbyState {
  code: string; seed: number; stage: 'lobby' | 'race' | 'results'; players: LobbyPlayer[]; aiFill: number;
}
export interface RoomSummary { code: string; stage: LobbyState['stage']; racers: number; observers: number; host: string }

export interface JoinOk { ok: true; code: string; you: string; token: string; lobby: LobbyState }
export interface Failure { ok: false; error: string }
export type JoinReply = JoinOk | Failure;

export interface RaceStart { seed: number; raceSeed: number; racer: number | null }

export interface ClientToServer {
  rooms: (reply: (list: RoomSummary[]) => void) => void;
  create: (p: { name: string; role: Role }, reply: (r: JoinReply) => void) => void;
  join: (p: { code: string; name: string; role: Role }, reply: (r: JoinReply) => void) => void;
  resume: (p: { code: string; token: string }, reply: (r: JoinReply) => void) => void;
  leave: () => void;
  pick: (char: number, reply: (ok: boolean) => void) => void;
  ready: (on: boolean) => void;
  seed: (seed: number) => void;
  start: (reply: (r: { ok: boolean; error?: string }) => void) => void;
  again: () => void;
  /** The island is painted on this computer. The countdown waits for everybody, but not for long. */
  here: () => void;
  cmd: (c: Command) => void;
  clock: (sent: number, reply: (sent: number) => void) => void;
}
export interface ServerToClient {
  lobby: (l: LobbyState) => void;
  race: (r: RaceStart) => void;
  frame: (f: Frame) => void;
  notice: (text: string) => void;
}
export type { Command, FeedEvent, Frame };

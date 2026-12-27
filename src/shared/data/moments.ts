import type { Encounter, Group } from './journey';

/**
 * What the adventure director looks out for. A moment is a situation somebody has got into, together with what the road
 * could offer them now. It only ever opens a door: what is behind it has to be earned like everything else.
 */
export type MomentId = 'wheels' | 'rich' | 'friends' | 'rivals' | 'together' | 'luck' | 'behind' | 'front' | 'worn' | 'sky' | 'gear' | 'habit' | 'calm';

/** The mixture a good race is made of. */
export type Flavour = 'thrill' | 'wonder' | 'laugh' | 'people' | 'contest' | 'calm';
export const FLAVOURS: Flavour[] = ['thrill', 'wonder', 'laugh', 'people', 'contest', 'calm'];
export const FLAVOUR_LABEL: Record<Flavour, string> = { thrill: 'Excitement', wonder: 'Exploration', laugh: 'Humour', people: 'People', contest: 'Competition', calm: 'Peace' };

export interface MomentDef {
  id: MomentId; name: string;
  /** Said to the player, so that nobody has to wonder why this happens to them. */
  because: string;
  flavour: Flavour;
  /** Seconds before the same reason counts again for the same racer. */
  rest: number;
  /** Ordinary encounters that suit the situation too. 1 doubles their chance when the situation is as clear as can be. */
  lift?: Partial<Record<Group, number>>; also?: Record<string, number>;
}
const list: MomentDef[] = [
  { id: 'wheels', name: 'A long drive', because: 'You have been driving for a while', flavour: 'thrill', rest: 200, also: { prodriver: 2, hitch: 2, runaway: 1, mechanic: 1.5, tourist: 0.5 } },
  { id: 'rich', name: 'Deep pockets', because: 'Word of your full purse travels fast', flavour: 'contest', rest: 330, also: { merchant: 2, toll: 0.8, sponsor: 1, nextcp: 1, wallet: 0.5 } },
  { id: 'friends', name: 'Good deeds', because: 'You helped somebody, and they have not forgotten', flavour: 'people', rest: 300, lift: { story: 0.5 }, also: { oldfavor: 3, oldfriend: 1.5, fans: 1 } },
  { id: 'rivals', name: 'Old rivals', because: 'You two keep running into each other', flavour: 'contest', rest: 260, lift: { rival: 1 }, also: { dare: 2, apology: 1.5, pact: 1 } },
  { id: 'together', name: 'A travelling group', because: 'Several of you are on the road together', flavour: 'people', rest: 240, lift: { rival: 0.6 }, also: { pact: 1.5, samecar: 1, leader: 1.5, injured: 1 } },
  { id: 'luck', name: 'A bad streak', because: 'It has not been your day so far', flavour: 'calm', rest: 260, lift: { friendly: 1, story: 0.5 }, also: { mechanic: 1.5, chef: 1, cards: 1, lonely: 1 } },
  { id: 'behind', name: 'Far behind', because: 'The others are far ahead, and there is a harder way', flavour: 'thrill', rest: 210, lift: { mystery: 0.6 }, also: { passage: 2, tunnel: 1, dare: 1, master: 1, prodriver: 1 } },
  { id: 'front', name: 'Alone in front', because: 'You are the first one to come through here', flavour: 'contest', rest: 300, also: { fans: 2, photographer: 1.5, sponsor: 1.5, mislead: 1 } },
  { id: 'worn', name: 'Running on empty', because: 'You look as if you could use a break', flavour: 'calm', rest: 240, also: { chef: 2, burger: 2, fisherman: 1, vending: 1, lonely: 1 } },
  { id: 'sky', name: 'Weather and night', because: 'The sky has plans of its own', flavour: 'wonder', rest: 340, also: { squall: 1, flash: 1 } },
  { id: 'gear', name: 'Well prepared', because: 'You carry the very thing that is needed here', flavour: 'wonder', rest: 300 },
  { id: 'habit', name: 'A reputation', because: 'People have been talking about the way you race', flavour: 'contest', rest: 320 },
  { id: 'calm', name: 'A quiet stretch', because: 'The road is quiet for once', flavour: 'calm', rest: 280 },
];
export const MOMENTS = Object.fromEntries(list.map((m) => [m.id, m])) as Record<MomentId, MomentDef>;
export const MOMENT_LIST = list;

const BY_GROUP: Record<Group, Flavour> = { friendly: 'people', humorous: 'laugh', danger: 'thrill', mystery: 'wonder', rival: 'contest', story: 'people', special: 'people' };
const BY_ID: Record<string, Flavour> = { merchant: 'wonder', master: 'contest', festival: 'laugh', chef: 'laugh', fisherman: 'calm', musician: 'calm', lonely: 'calm' };
export const flavourOf = (e: Encounter): Flavour => e.flavour ?? (e.moment ? MOMENTS[e.moment].flavour : BY_ID[e.id] ?? BY_GROUP[e.group]);

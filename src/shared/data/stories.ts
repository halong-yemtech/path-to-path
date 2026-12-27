/** Stories that run through a whole race. Each one starts with a chance meeting and remembers what was done. */
export type StoryId =
  | 'cart' | 'wallet' | 'stranger' | 'hitch' | 'injured' | 'master' | 'dog' | 'lab' | 'treasure' | 'bandits' | 'village' | 'shop' | 'rivalry' | 'fortune';
export interface StoryDef { id: StoryId; name: string; about: string }
const list: StoryDef[] = [
  { id: 'cart', name: 'The vegetable cart', about: 'An old farmer, a heavy cart, and a family that never forgets a face.' },
  { id: 'wallet', name: 'Five hundred coins', about: 'A lost wallet with a name in it.' },
  { id: 'stranger', name: 'Coffee for two', about: 'Somebody charming who knows more about this race than they let on.' },
  { id: 'hitch', name: 'The passenger', about: 'Nobody hitchhikes on this island without a reason.' },
  { id: 'injured', name: 'A rival in need', about: 'A favour between competitors, and what it is worth later.' },
  { id: 'master', name: 'Lessons at the waterfall', about: 'A teacher who only takes students in a hurry.' },
  { id: 'dog', name: 'Four paws', about: 'A lost dog and the people who miss it.' },
  { id: 'lab', name: 'Highly experimental', about: 'Science needs volunteers. Science does not ask twice.' },
  { id: 'treasure', name: 'X marks the spot', about: 'A map in a bottle, torn in a rather important place.' },
  { id: 'bandits', name: 'The toll road', about: 'What the bandits remember, for better or worse.' },
  { id: 'village', name: 'Before the storm', about: 'A village with too many windows and too few hands.' },
  { id: 'shop', name: 'The last customer', about: 'A small shop that is one good day away from closing.' },
  { id: 'rivalry', name: 'Old scores', about: 'A former rival with something to say.' },
  { id: 'fortune', name: 'Written in the cards', about: 'A prediction nobody takes seriously. At first.' },
];
export const STORIES = Object.fromEntries(list.map((s) => [s.id, s])) as Record<StoryId, StoryDef>;
export const STORY_LIST = list;

export const ATTRS = [
  'speed', 'strength', 'stamina', 'intelligence', 'combat', 'driving', 'cycling', 'swimming',
  'climbing', 'agility', 'mechanical', 'survival', 'luck', 'recovery', 'negotiation',
] as const;
export type Attr = (typeof ATTRS)[number];
export type AttrSet = Record<Attr, number>;

export const ATTR_LABEL: Record<Attr, string> = {
  speed: 'Speed', strength: 'Physical strength', stamina: 'Stamina', intelligence: 'Intelligence',
  combat: 'Combat power', driving: 'Driving', cycling: 'Cycling', swimming: 'Swimming',
  climbing: 'Climbing', agility: 'Agility', mechanical: 'Mechanical skill', survival: 'Survival',
  luck: 'Luck', recovery: 'Recovery', negotiation: 'Negotiation',
};

export type Grade = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'S+';

export function gradeOf(v: number): Grade {
  if (v <= 10) return 'F';
  if (v <= 25) return 'E';
  if (v <= 40) return 'D';
  if (v <= 55) return 'C';
  if (v <= 70) return 'B';
  if (v <= 85) return 'A';
  if (v <= 95) return 'S';
  return 'S+';
}


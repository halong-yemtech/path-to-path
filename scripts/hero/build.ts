/**
 * Sculpts Alex and writes the finished model: npm run hero
 *   media/alex/alex.glb        everything in full detail
 *   media/alex/alex-light.glb  the same skeleton, expressions and movements with fewer triangles and smaller textures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { body } from './body';
import { halve, shade } from './core';
import { glb, type Material } from './glb';
import { band, hair } from './hair';
import { head, MOODS } from './head';
import { moves } from './moves';
import { lower } from './rig';

const began = Date.now(), folder = new URL('../../media/alex/', import.meta.url), names = Object.keys(MOODS);
const say = (s: string): void => console.log(`${((Date.now() - began) / 1000).toFixed(1).padStart(5)} s  ${s}`);
const sheets = (big: number): Material[] => [{ name: 'skin', size: big }, { name: 'cloth', size: big, open: true }, { name: 'gear', size: big / 2 }, { name: 'hair', size: big / 2 }, { name: 'eye', size: big / 2, glow: 0.16 }];

mkdirSync(folder, { recursive: true });
const parts = [...lower([...head(), ...hair(), ...band()]), ...body()]; say('sculpted');
await shade(parts, 32); say('shaded');
const clips = moves(names);
for (const [file, list, big] of [['alex.glb', parts, 2048], ['alex-light.glb', parts.map((p) => (/^(neck|chest)$/.test(p.name) ? p : halve(p))), 1024]] as const) {
  for (const p of list) delete p.rect;
  const { file: data, info } = glb([...list], sheets(big), clips, names, 'Alex'); writeFileSync(new URL(file, folder), data); say(`${file}: ${info}, ${(data.length / 1048576).toFixed(1)} MB`);
}

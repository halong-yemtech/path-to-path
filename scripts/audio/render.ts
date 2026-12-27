/**
 * npm run audio               renders every sound of the game into public/assets/audio
 * npm run audio -- bell mud   only those whose path contains one of the words
 * npm run audio -- triumph --wav=folder   the same sounds as uncompressed files with 24 bits, for use outside the game
 *
 * All sounds are made here from noise, sines and simple physical models. Nothing is sampled, so nothing has to be licensed.
 */
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMp3Encoder } from 'wasm-media-encoders';
import { seed, SR, type Buf } from './dsp';
import { db, loudness, master, roll, top } from './master';
import { fileOf, RECIPES, RECORDED } from './recipes';

const OUT = fileURLToPath(new URL('../../public/assets/audio', import.meta.url));
interface Job { path: string; folder: string; id: string; take: number }
const WAV = process.argv.find((a) => a.startsWith('--wav='))?.slice(6);
const words = process.argv.slice(2).filter((a) => !a.startsWith('--')), part = process.argv.find((a) => a.startsWith('--part='))?.slice(7).split('/').map(Number);
const jobs: Job[] = Object.entries(RECIPES).flatMap(([folder, l]) => Object.entries(l).filter(([id]) => !RECORDED.includes(`${folder}/${id}`)).flatMap(([id, s]) => Array.from({ length: s.n }, (_, take) => ({ path: fileOf(folder, id, take, s.n), folder, id, take })))).filter((j) => !words.length || words.some((w) => j.path.includes(w)));

/** 24 bits, with the loudest moment one decibel below the limit. */
function wav(c: Buf[]): Buffer {
  const n = c[0].length, k = 0.891 / top(c), o = Buffer.alloc(44 + n * c.length * 3);
  o.write('RIFF', 0); o.writeUInt32LE(o.length - 8, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(c.length, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * c.length * 3, 28); o.writeUInt16LE(c.length * 3, 32); o.writeUInt16LE(24, 34); o.write('data', 36); o.writeUInt32LE(o.length - 44, 40);
  for (let i = 0; i < n; i++) for (let q = 0; q < c.length; q++) o.writeIntLE(Math.round(c[q][i] * k * 8388607), 44 + (i * c.length + q) * 3, 3);
  return o;
}
async function render(list: Job[]): Promise<void> {
  const enc = await createMp3Encoder();
  for (const j of list) {
    const s = RECIPES[j.folder][j.id], t0 = Date.now(); seed(`${j.folder}/${j.id}/${j.take}`);
    const c = master(s.make(j.take), s.loop), pcm: Buf[] = s.loop ? c.map(roll) : c;
    if (c.some((b) => b.some((x) => !Number.isFinite(x)))) throw new Error(`${j.path} is broken: not a number`);
    if (WAV) { const to = join(WAV, j.path.replace('/', '-').replace('.mp3', '.wav')); mkdirSync(WAV, { recursive: true }); writeFileSync(to, wav(c)); console.log(to); continue; }
    enc.configure({ sampleRate: SR, channels: pcm.length as 1 | 2, vbrQuality: s.quality ?? (s.loop ? 5.5 : 4) });
    const a = Buffer.from(enc.encode(pcm)), z = Buffer.from(enc.finalize()), file = Buffer.concat([a, z]), to = join(OUT, j.path);
    mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, file);
    console.log(`${j.path.padEnd(38)} ${(c[0].length / SR).toFixed(2).padStart(6)} s  ${loudness(c, s.loop).toFixed(1).padStart(6)} dB  peak ${db(top(c)).toFixed(1).padStart(5)}  ${(file.length / 1024).toFixed(0).padStart(4)} kB  ${Date.now() - t0} ms${s.loop ? '  loop' : ''}`);
  }
}
if (part) await render(jobs.filter((_, i) => i % part[1] === part[0]));
else {
  const n = Math.max(1, Math.min(jobs.length, Math.floor(availableParallelism() / 2)));
  const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<number>((done) => fork(fileURLToPath(import.meta.url), [...words, `--part=${i}/${n}`, ...(WAV ? [`--wav=${WAV}`] : [])]).on('exit', (c) => done(c ?? 1)))));
  if (codes.some(Boolean)) process.exit(1);
  console.log(`${jobs.length} files in ${WAV ?? OUT}`);
}

/** Paints the parts onto texture sheets and writes one GLB file with skeleton, weights, expressions and movements. */
import { crc32, deflateSync } from 'node:zlib';
import { clamp, len, sub, unit, type Part, type V } from './core';
import { BONES } from './rig';

export interface Material { name: string; size: number; /** 1 is as the paint says. */ relief?: number; /** Share of its own colour that shines even in the shade: eyes and teeth. */ glow?: number; /** Seen from both sides: cloth. */ open?: boolean }
export interface Clip { name: string; secs: number; loop?: boolean; /** Turns of bones over time as quaternions, and the way of the hips. */ turns: Record<number, { t: number[]; q: number[][] }>; hips?: { t: number[]; p: V[] }; mood?: { t: number[]; w: number[][] } }

// --- PNG ---------------------------------------------------------------------------------------------------------------
export function png(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { const o = y * (w * 3 + 1); raw[o] = 1; for (let x = 0; x < w * 3; x++) raw[o + 1 + x] = (rgb[y * w * 3 + x] - (x >= 3 ? rgb[y * w * 3 + x - 3] : 0)) & 255; }
  const chunk = (t: string, d: Buffer) => { const a = Buffer.alloc(8), z = Buffer.alloc(4); a.writeUInt32BE(d.length); a.write(t, 4, 'latin1'); z.writeUInt32BE(crc32(Buffer.concat([a.subarray(4), d]))); return Buffer.concat([a, d, z]); }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 7 })), chunk('IEND', Buffer.alloc(0))]);
}

// --- Places on the sheet ----------------------------------------------------------------------------------------------------
const GAP = 6;
/** Gives every part a place in proportion to its size. Shares a place between a part and its mirror image. */
function pack(parts: Part[], size: number): number {
  for (const p of parts) if (p.pos.some((q) => !Number.isFinite(q[0] + q[1] + q[2]))) throw new Error(`${p.name} has points that are not numbers`);
  const first = new Map<string, Part>(); for (const p of parts) if (p.tile && !first.has(p.tile)) first.set(p.tile, p);
  const own = parts.filter((p) => (p.tile ? first.get(p.tile) === p : !/R$|R\d$/.test(p.name) || !parts.some((q) => q.name === p.name.replace(/R(\d?)$/, 'L$1'))));
  for (let k = 8000; k > 60; k *= 0.965) {
    const l = own.map((p) => { const boost = p.name === 'head' ? 1.7 : /lid|lips|eye|teeth/.test(p.name) ? 2 : p.tile ? 3.2 : p.name === 'hairCap' ? 0.4 : 1; return { p, w: Math.max(10, Math.round(p.size[0] * k * boost)), h: Math.max(10, Math.round(p.size[1] * k * boost)) }; }).sort((a, b) => b.h - a.h); let x = GAP, y = GAP, row = 0, ok = true;
    for (const q of l) { if (q.w + 2 * GAP > size) { ok = false; break; } if (x + q.w + GAP > size) { x = GAP; y += row + GAP; row = 0; } if (y + q.h + GAP > size) { ok = false; break; } q.p.rect = [x, y, q.w, q.h]; x += q.w + GAP; row = Math.max(row, q.h); }
    if (ok) { for (const p of parts) p.rect ??= p.tile ? first.get(p.tile)!.rect : own.find((q) => q.name === p.name.replace(/R(\d?)$/, 'L$1'))!.rect; return k; }
  }
  throw new Error('The sheet is too small');
}
interface Sheets { base: Uint8Array; normal: Uint8Array; orm: Uint8Array }
const toByte = (v: number): number => Math.round(clamp(v) * 255);
function paint(parts: Part[], size: number, relief: number): Sheets {
  const base = new Uint8Array(size * size * 3), normal = new Uint8Array(size * size * 3), orm = new Uint8Array(size * size * 3), high = new Float32Array(size * size), su = new Float32Array(size * size), sv = new Float32Array(size * size), full = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) { normal[i * 3] = normal[i * 3 + 1] = 128; normal[i * 3 + 2] = 255; orm[i * 3] = 255; orm[i * 3 + 1] = 200; }
  const done = new Set<string>();
  for (const p of parts) {
    const key = p.rect!.join(); if (done.has(key)) continue; done.add(key); const [rx, ry, rw, rh] = p.rect!, px = p.uv.map(([u, v]) => [rx + u * rw, ry + v * rh]);
    for (let i = 0; i < p.tri.length; i += 3) {
      const [a, b, c] = [p.tri[i], p.tri[i + 1], p.tri[i + 2]], [ax, ay] = px[a], [bx, by] = px[b], [cx, cy] = px[c], det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-9) continue;
      const e = sub(p.pos[b], p.pos[a]), f = sub(p.pos[c], p.pos[a]), U = len([0, 1, 2].map((k) => (e[k] * (cy - ay) - f[k] * (by - ay)) / det) as V), W = len([0, 1, 2].map((k) => (f[k] * (bx - ax) - e[k] * (cx - ax)) / det) as V);
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1)), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx) + 1)), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1)), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy) + 1));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const X = x + 0.5, Y = y + 0.5, k = ((X - ax) * (cy - ay) - (cx - ax) * (Y - ay)) / det, l = ((bx - ax) * (Y - ay) - (X - ax) * (by - ay)) / det, m = 1 - k - l, at = y * size + x, out = Math.min(k, l, m) < -1e-4;
        if (out || full[at]) continue; full[at] = 1;
        const v3 = (q: V[]): V => [0, 1, 2].map((d) => q[a][d] * m + q[b][d] * k + q[c][d] * l) as V, s = { p: v3(p.pos), n: unit(v3(p.nrm)), u: p.uv[a][0] * m + p.uv[b][0] * k + p.uv[c][0] * l, v: p.uv[a][1] * m + p.uv[b][1] * k + p.uv[c][1] * l, ao: p.tile ? 1 : p.ao[a] * m + p.ao[b] * k + p.ao[c] * l }, d = p.paint!(s);
        for (let q = 0; q < 3; q++) base[at * 3 + q] = toByte(d.c[q]); orm[at * 3] = toByte(s.ao); orm[at * 3 + 1] = toByte(d.rough); orm[at * 3 + 2] = toByte(d.metal ?? 0); high[at] = d.h ?? 0; su[at] = U; sv[at] = W;
      }
    }
  }
  // Heights become directions
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    const i = y * size + x; if (!full[i]) continue; const l = full[i - 1] ? i - 1 : i, r = full[i + 1] ? i + 1 : i, u = full[i - size] ? i - size : i, d = full[i + size] ? i + size : i;
    const n = unit([(-(high[r] - high[l]) * relief) / (Math.max(1, r - l) * su[i] + 1e-9), ((high[d] - high[u]) * relief) / (Math.max(1, (d - u) / size) * sv[i] + 1e-9), 1]); normal[i * 3] = toByte(n[0] * 0.5 + 0.5); normal[i * 3 + 1] = toByte(n[1] * 0.5 + 0.5); normal[i * 3 + 2] = toByte(n[2] * 0.5 + 0.5);
  }
  // Colours run a few pixels over the edge, so that no seam shines through from a distance
  for (let q = 0; q < GAP; q++) { const was = full.slice(); for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) { const i = y * size + x; if (was[i]) continue; const j = was[i - 1] ? i - 1 : was[i + 1] ? i + 1 : was[i - size] ? i - size : was[i + size] ? i + size : -1; if (j < 0) continue; full[i] = 1; for (const t of [base, normal, orm]) for (let k = 0; k < 3; k++) t[i * 3 + k] = t[j * 3 + k]; } }
  return { base, normal, orm };
}

// --- The file ----------------------------------------------------------------------------------------------------------------------
export function glb(parts: Part[], materials: Material[], clips: Clip[], moods: string[], title: string): { file: Buffer; sheets: Record<string, Sheets & { size: number }>; info: string } {
  const bin: Buffer[] = [], views: object[] = [], acc: object[] = []; let at = 0;
  const view = (b: Buffer, target?: number): number => { const pad = (4 - (at % 4)) % 4; if (pad) { bin.push(Buffer.alloc(pad)); at += pad; } views.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target ? { target } : {}) }); bin.push(b); at += b.length; return views.length - 1; };
  const floats = (l: number[][], type: string, range = false, target?: number): number => { const n = l[0]?.length ?? 1, f = new Float32Array(l.length * n); l.forEach((v, i) => f.set(v, i * n)); const o: Record<string, unknown> = { bufferView: view(Buffer.from(f.buffer), target), componentType: 5126, count: l.length, type }; if (range) { o.min = Array.from({ length: n }, (_, k) => Math.min(...l.map((v) => Math.fround(v[k])))); o.max = Array.from({ length: n }, (_, k) => Math.max(...l.map((v) => Math.fround(v[k])))); } acc.push(o); return acc.length - 1; };
  const textures: object[] = [], images: object[] = [], sheets: Record<string, Sheets & { size: number }> = {}, tex = (w: number, b: Uint8Array): number => { images.push({ bufferView: view(png(w, w, b)), mimeType: 'image/png' }); textures.push({ sampler: 0, source: images.length - 1 }); return textures.length - 1; };
  const mats = materials.map((m) => { const own = parts.filter((p) => p.mat === m.name); pack(own, m.size); const s = paint(own, m.size, m.relief ?? 1); sheets[m.name] = { ...s, size: m.size }; const orm = tex(m.size, s.orm), base = tex(m.size, s.base); return { name: `Alex_${m.name}`, pbrMetallicRoughness: { baseColorTexture: { index: base }, metallicRoughnessTexture: { index: orm }, metallicFactor: 1, roughnessFactor: 1 }, normalTexture: { index: tex(m.size, s.normal) }, occlusionTexture: { index: orm, strength: 0.9 }, ...(m.open ? { doubleSided: true } : {}), ...(m.glow ? { emissiveTexture: { index: base }, emissiveFactor: [m.glow, m.glow, m.glow] } : {}) }; });
  const mesh = (name: string, own: Part[], moving: boolean) => ({ name, ...(moving ? { extras: { targetNames: moods }, weights: moods.map(() => 0) } : {}), primitives: materials.filter((m) => own.some((p) => p.mat === m.name)).map((m) => {
    const l = own.filter((p) => p.mat === m.name), pos: V[] = [], nrm: V[] = [], uv: number[][] = [], jo: number[] = [], we: number[][] = [], tri: number[] = [], tint: number[][] = [], tiled = l.some((p) => p.tile), mo = moods.map(() => ({ p: [] as V[], n: [] as V[] }));
    for (const p of l) {
      const o = pos.length, [rx, ry, rw, rh] = p.rect!; for (const t of p.tri) tri.push(t + o);
      p.pos.forEach((q, i) => {
        pos.push(q); nrm.push(p.nrm[i]); if (tiled) { const k = p.tile ? 0.16 + 0.84 * clamp((p.ao[i] - 0.08) / 0.62) : 1; tint.push([k, k, k]); } uv.push([(rx + p.uv[i][0] * rw) / m.size, (ry + p.uv[i][1] * rh) / m.size]); const s = [...p.skin[i]].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = s.reduce((a, b) => a + b[1], 0) || 1; for (let k = 0; k < 4; k++) jo.push(s[k]?.[0] ?? 0); we.push([0, 1, 2, 3].map((k) => (s[k]?.[1] ?? 0) / sum));
        if (moving) moods.forEach((k, j) => { const t = p.morphs[k]; mo[j].p.push(t ? sub(t.pos[i], q) : [0, 0, 0]); mo[j].n.push(t ? sub(t.nrm[i], p.nrm[i]) : [0, 0, 0]); });
      });
    }
    const idx = new Uint32Array(tri), J = new Uint8Array(jo), a: Record<string, number> = { POSITION: floats(pos, 'VEC3', true, 34962), NORMAL: floats(nrm, 'VEC3', false, 34962), TEXCOORD_0: floats(uv, 'VEC2', false, 34962), WEIGHTS_0: floats(we, 'VEC4', false, 34962) };
    acc.push({ bufferView: view(Buffer.from(J.buffer), 34962), componentType: 5121, count: pos.length, type: 'VEC4' }); a.JOINTS_0 = acc.length - 1; if (tiled) a.COLOR_0 = floats(tint, 'VEC3', false, 34962); acc.push({ bufferView: view(Buffer.from(idx.buffer), 34963), componentType: 5125, count: tri.length, type: 'SCALAR' });
    return { attributes: a, indices: acc.length - 1, material: materials.indexOf(m), ...(moving ? { targets: mo.map((t) => ({ POSITION: floats(t.p, 'VEC3', true, 34962), NORMAL: floats(t.n, 'VEC3', false, 34962) })) } : {}) };
  }) });
  const face = parts.filter((p) => Object.keys(p.morphs).length), rest = parts.filter((p) => !Object.keys(p.morphs).length), meshes = [...(face.length ? [mesh('Alex_Face', face, true)] : []), ...(rest.length ? [mesh('Alex_Body', rest, false)] : [])];
  const nodes: Record<string, unknown>[] = BONES.map((b, i) => ({ name: b.name, translation: b.parent < 0 ? b.at : sub(b.at, BONES[b.parent].at), ...(BONES.some((q) => q.parent === i) ? { children: BONES.flatMap((q, k) => (q.parent === i ? [k] : [])) } : {}) })), first = nodes.length;
  meshes.forEach((m, i) => nodes.push({ name: m.name, mesh: i, skin: 0 })); nodes.push({ name: 'Alex', children: [0, ...meshes.map((_, i) => first + i)] });
  const inv = floats(BONES.map((b) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.at[0], -b.at[1], -b.at[2], 1]), 'MAT4');
  const animations = clips.map((c) => { const samplers: object[] = [], channels: object[] = [], put = (node: number, path: string, t: number[], v: number[][], type: string) => { samplers.push({ input: floats(t.map((x) => [x]), 'SCALAR', true), output: floats(v, type), interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node, path } }); }; for (const [b, k] of Object.entries(c.turns)) put(Number(b), 'rotation', k.t, k.q, 'VEC4'); if (c.hips) put(0, 'translation', c.hips.t, c.hips.p, 'VEC3'); if (c.mood && face.length) put(first, 'weights', c.mood.t, c.mood.w.flat().map((x) => [x]), 'SCALAR'); return { name: c.name, samplers, channels }; });
  const doc = { asset: { version: '2.0', generator: 'The Great Wild Race, scripts/hero' }, scene: 0, scenes: [{ name: title, nodes: [nodes.length - 1] }], nodes, meshes, materials: mats, textures, images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], skins: [{ name: 'Alex_Skeleton', joints: BONES.map((_, i) => i), skeleton: 0, inverseBindMatrices: inv }], ...(animations.length ? { animations } : {}), accessors: acc, bufferViews: views, buffers: [{ byteLength: at + ((4 - (at % 4)) % 4) }] };
  const json = Buffer.from(JSON.stringify(doc)), js = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), body = Buffer.concat([...bin, Buffer.alloc((4 - (at % 4)) % 4)]), h = Buffer.alloc(20), k = Buffer.alloc(8); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + body.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16); k.writeUInt32LE(body.length, 0); k.write('BIN\0', 4);
  return { file: Buffer.concat([h, js, k, body]), sheets, info: `${parts.length} parts, ${parts.reduce((s, p) => s + p.pos.length, 0)} points, ${parts.reduce((s, p) => s + p.tri.length / 3, 0)} triangles, ${BONES.length} bones, ${moods.length} expressions, ${clips.length} movements` };
}

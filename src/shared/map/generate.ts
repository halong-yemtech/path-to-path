import { Rng, clamp, lerp, valueNoise } from '../rng';
import { BUILDINGS, BUILDING_IDS, type BuildingId } from '../data/buildings';
import { ITEM_LIST, lootWeight } from '../data/items';
import { OBSTACLE_LIST } from '../data/obstacles';
import { REGIONS, TERRAIN, type RegionId, type TerrainId } from '../data/terrain';
import type { VehicleId } from '../data/vehicles';
import { catmull, cumulative } from './geometry';
import type { GameMap, MapEdge, MapNode } from './types';
import { validateMap } from './validate';
import { balanceRoads } from './winding';

/** Standard running speed in metres per second. The shared opening road is 30 seconds long at this pace. */
export const BASE_RUN = 6;

interface LayerSpec {
  n: number;
  /** Distance from the previous layer along the course spine. */
  gap: number;
  /** Offset of the layer centre from the row centre. */
  dy?: number;
  spacing?: number;
  kind?: MapNode['kind'];
  cp?: string;
  regions: RegionId[];
  /** How edges arriving at this layer behave. */
  link?: 'climb' | 'river' | 'steps' | 'direct';
  row: 0 | 1 | 2;
  /** Metres the last location is set back, where the next stage lies closer to it than to the others. */
  back?: number;
  /** Metres the first location is pushed forward and the last one set back, so roads from a single place above the row are of similar length. */
  lean?: number;
}

const ROW_Y = [700, 1740, 2770];
const ROW_DIR = [1, -1, 1];
/** Overall length of the ordinary stages. Sets how long a race takes. */
const STAGE = 0.93;

const LAYERS: LayerSpec[] = [
  { n: 1, gap: 0, row: 0, kind: 'start', regions: ['start'] },
  { n: 1, gap: 180, row: 0, kind: 'junction', cp: 'Five Ways', regions: ['plains'] },
  { n: 5, gap: 330, row: 0, spacing: 118, regions: ['forest', 'highway', 'village', 'canyon', 'valley'], cp: 'First Milestone' },
  { n: 5, gap: 290, row: 0, spacing: 112, regions: ['forest', 'highway', 'village', 'canyon', 'valley'], link: 'direct', cp: 'Route Masters' },
  { n: 3, gap: 280, row: 0, dy: 20, regions: ['forest', 'farmland', 'valley'], cp: 'The Three Meetings' },
  { n: 7, gap: 280, row: 0, dy: 110, spacing: 106, regions: ['jungle', 'forest', 'plains', 'farmland', 'highway', 'canyon', 'swamp'], cp: 'Seven Lanes' },
  { n: 4, gap: 270, row: 0, dy: 200, spacing: 140, regions: ['jungle', 'plains', 'canyon', 'mountain'] },
  { n: 2, gap: 260, row: 0, dy: 250, spacing: 210, back: 110, regions: ['mountain'], cp: 'Mountain Foot' },
  { n: 2, gap: 112, row: 0, dy: 355, spacing: 150, back: 75, regions: ['mountain', 'snow'], link: 'climb' },
  { n: 1, gap: 92, row: 0, dy: 440, kind: 'summit', regions: ['snow'], link: 'climb', cp: 'Frostcrown Summit' },
  { n: 5, gap: 220, row: 1, dy: -260, spacing: 130, lean: 90, regions: ['snow', 'mountain', 'mountain', 'canyon', 'forest'], cp: 'The Descent' },
  { n: 8, gap: 290, row: 1, dy: -40, spacing: 118, regions: ['mountain', 'forest', 'village', 'highway', 'plains', 'farmland', 'swamp', 'jungle'], cp: 'The Web' },
  { n: 5, gap: 290, row: 1, regions: ['forest', 'highway', 'plains', 'village', 'swamp'] },
  { n: 3, gap: 270, row: 1, spacing: 270, kind: 'bank', regions: ['valley'], cp: 'River Aster' },
  { n: 3, gap: 96, row: 1, spacing: 270, kind: 'bank', regions: ['valley'], link: 'river', cp: 'Far Bank' },
  { n: 6, gap: 280, row: 1, dy: 60, spacing: 132, regions: ['forest', 'plains', 'village', 'highway', 'desert', 'canyon'], cp: 'Six Choices' },
  { n: 6, gap: 280, row: 1, dy: 160, spacing: 112, regions: ['plains', 'farmland', 'highway', 'desert', 'desert', 'canyon'] },
  { n: 2, gap: 270, row: 1, dy: 340, spacing: 190, back: 60, regions: ['highway', 'desert'], cp: 'Twin Highways' },
  { n: 1, gap: 270, row: 1, dy: 500, kind: 'junction', regions: ['city'], cp: 'Valdoria City' },
  { n: 4, gap: 255, row: 2, dy: -200, spacing: 150, lean: 90, regions: ['city', 'highway', 'farmland', 'plains'] },
  { n: 7, gap: 280, row: 2, dy: -60, regions: ['forest', 'jungle', 'village', 'highway', 'farmland', 'swamp', 'coast'], cp: 'Lowland Fan' },
  { n: 3, gap: 270, row: 2, spacing: 280, regions: ['mountain'], cp: 'Ironback Foot' },
  { n: 3, gap: 120, row: 2, spacing: 280, kind: 'summit', regions: ['mountain', 'snow', 'mountain'], link: 'climb', cp: 'Ironback Pass' },
  { n: 5, gap: 240, row: 2, regions: ['mountain', 'jungle', 'village', 'canyon', 'swamp'] },
  { n: 6, gap: 280, row: 2, regions: ['jungle', 'forest', 'plains', 'highway', 'canyon', 'coast'], cp: 'Emerald Line' },
  { n: 2, gap: 270, row: 2, spacing: 340, kind: 'bank', regions: ['valley', 'coast'], cp: 'River Morrow' },
  { n: 2, gap: 96, row: 2, spacing: 340, kind: 'bank', regions: ['valley', 'coast'], link: 'river' },
  { n: 5, gap: 280, row: 2, regions: ['farmland', 'highway', 'village', 'desert', 'coast'], cp: 'Last Provisions' },
  { n: 3, gap: 280, row: 2, spacing: 240, regions: ['plains', 'highway', 'coast'] },
  { n: 2, gap: 270, row: 2, spacing: 240, regions: ['coast'], cp: 'Lighthouse Roads' },
  { n: 1, gap: 250, row: 2, kind: 'gate', regions: ['coast'], cp: 'Lighthouse Gate' },
  { n: 1, gap: 175, row: 2, dy: 20, kind: 'finish', regions: ['coast'], link: 'steps', cp: 'The Golden Lighthouse' },
];

/** Layer gaps that hidden shortcuts must never jump across, so mandatory crossings stay mandatory. */
const isMandatory = (l: number) => LAYERS[l].link === 'climb' || LAYERS[l].link === 'river' || LAYERS[l].link === 'steps';

/** Terrain speeds for an average runner, used for nominal estimates. */
export function nominalSpeed(t: TerrainId): number {
  const d = TERRAIN[t];
  if (d.mode === 'climb') return 2.1;
  if (d.mode === 'swim') return 1.7;
  if (d.mode === 'steps') return 2.3;
  return BASE_RUN * d.mul;
}

export function generateMap(seed: number): GameMap {
  for (let attempt = 0; attempt < 40; attempt++) {
    const map = build(seed, attempt);
    if (validateMap(map).ok) return map;
  }
  throw new Error(`Map generation failed for seed ${seed}`);
}

function build(seed: number, attempt: number): GameMap {
  const rng = new Rng((seed ^ Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  const layers: number[][] = [];
  const usedNames = new Map<RegionId, string[]>();
  const nameFor = (r: RegionId): string => {
    let pool = usedNames.get(r);
    if (!pool || !pool.length) {
      const again = pool !== undefined;
      pool = rng.shuffle([...REGIONS[r].names]).map((n) => (again ? `${rng.pick(['Upper', 'Lower', 'Old', 'New', 'East', 'West'])} ${n.replace(/^(The|Old) /, '')}` : n));
      usedNames.set(r, pool);
    }
    return pool.pop()!;
  };

  // --- Nodes ---------------------------------------------------------------
  let x = 640;
  let row = 0;
  let cp = 0;
  const checkpointNames: string[] = ['Start'];
  LAYERS.forEach((L, li) => {
    if (L.row !== row) row = L.row;
    x += ROW_DIR[L.row] * L.gap * (li > 1 && !L.link ? STAGE : 1);
    const cy = ROW_Y[L.row] + (L.dy ?? 0);
    const spacing = L.spacing ?? Math.min(175, 740 / Math.max(1, L.n - 1));
    const ids: number[] = [];
    if (L.cp) { cp++; checkpointNames.push(L.cp); }
    const free = !L.link && L.n > 1 && L.kind !== 'bank';
    // Rotate middle layers so that regions differ between seeds. The first five routes stay fixed.
    let regs = [...L.regions];
    if (li > 4 && L.n > 2 && regs.length === L.n) regs = rng.shuffle(regs);
    for (let i = 0; i < L.n; i++) {
      const region = regs[Math.min(regs.length - 1, i)];
      const jx = free ? rng.range(-34, 34) : L.link === 'river' ? 0 : L.n > 1 ? rng.range(-10, 10) : 0;
      const jy = free ? rng.range(-0.16, 0.16) * spacing : L.n > 1 && L.link !== 'river' ? rng.range(-12, 12) : 0;
      const id = nodes.length;
      const special = L.kind === 'start' ? 'Port Dawn' : L.kind === 'finish' ? 'Golden Lighthouse' : L.kind === 'gate' ? 'Lighthouse Gate' : li === 1 ? 'Five Ways' : li === 18 ? 'Valdoria City' : li === 9 ? 'Frostcrown Summit' : null;
      // A river bank keeps the same y as its opposite bank.
      const above = L.link === 'river' ? nodes[layers[li - 1][i]] : null;
      nodes.push({
        id, name: special ?? nameFor(region), layer: li, x: x + jx + ROW_DIR[L.row] * (L.lean ?? 0) * (1 - (2 * i) / Math.max(1, L.n - 1)) - (i === L.n - 1 ? ROW_DIR[L.row] * (L.back ?? 0) : 0), y: above ? above.y + rng.range(-8, 8) : cy + (i - (L.n - 1) / 2) * spacing + jy,
        region, progress: 0, checkpoint: L.cp ? cp : 0, kind: L.kind ?? 'place', buildings: [], out: [], in: [], toFinish: 0, etaFinish: 0,
      });
      ids.push(id);
    }
    layers.push(ids);
  });

  // --- Edges ---------------------------------------------------------------
  const terrainFor = (region: RegionId): TerrainId => {
    const t = REGIONS[region].terrains;
    return rng.weighted(Object.keys(t) as TerrainId[], (k) => t[k] ?? 0);
  };
  /** The surface a region is known for. The five opening roads always show it. */
  const signature = (region: RegionId): TerrainId => (Object.entries(REGIONS[region].terrains) as [TerrainId, number][]).sort((a, b) => b[1] - a[1])[0][0];
  const addEdge = (from: number, to: number, opt: { terrain?: TerrainId; bend?: number; wind?: number; hidden?: boolean; crossing?: MapEdge['crossing']; route?: MapEdge['route']; region?: RegionId; riskAdd?: number; rewardAdd?: number } = {}): MapEdge => {
    const a = nodes[from], b = nodes[to];
    const region = opt.region ?? (rng.chance(0.62) ? b.region : a.region === 'start' ? b.region : a.region);
    const terrain = opt.terrain ?? terrainFor(region);
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const nx = -dy / d, ny = dx / d;
    const ctrl: number[][] = [[a.x, a.y]];
    const wind = opt.wind ?? rng.range(0.25, 1);
    const k = wind <= 0 ? 0 : Math.max(2, Math.round(d / 85));
    const bend = opt.bend ?? 0;
    const phase = rng.range(0, 10);
    for (let i = 1; i < k; i++) {
      const t = i / k;
      const env = Math.sin(Math.PI * t);
      const off = bend * env + (valueNoise(t * 3.1 + phase, phase * 7.7, seed) - 0.5) * 2 * 34 * wind * Math.min(1, env * 1.6);
      ctrl.push([a.x + dx * t + nx * off, a.y + dy * t + ny * off]);
    }
    ctrl.push([b.x, b.y]);
    const pts = catmull(ctrl, 7);
    const cum = cumulative(pts);
    const R = REGIONS[region];
    const e: MapEdge = {
      id: edges.length, from, to, name: '', region, terrain, pts, cum, length: cum[cum.length - 1],
      half: TERRAIN[terrain].half + (terrain === 'asphalt' && region === 'highway' ? 1.5 : 0),
      risk: clamp(Math.round(R.risk + rng.range(-0.8, 0.8) + (opt.riskAdd ?? 0)), 1, 5),
      reward: clamp(Math.round(R.reward + rng.range(-0.8, 0.8) + (opt.rewardAdd ?? 0)), 1, 5),
      hidden: opt.hidden ?? false, crossing: opt.crossing ?? null, route: opt.route ?? null,
    };
    e.name = opt.hidden ? `Hidden trail to ${b.name}` : `${b.name} ${roadWord(terrain, rng)}`;
    edges.push(e);
    a.out.push(e.id);
    b.in.push(e.id);
    return e;
  };

  const ROUTES = ['A', 'B', 'C', 'D', 'E'] as const;
  for (let l = 1; l < LAYERS.length; l++) {
    const L = LAYERS[l];
    const A = layers[l - 1], B = layers[l];
    if (l === 1) {
      const e = addEdge(A[0], B[0], { terrain: 'asphalt', wind: 0, region: 'start' });
      e.half = 14; e.name = 'Dawn Avenue'; e.risk = 1; e.open = true;
      continue;
    }
    if (l === 2) { B.forEach((b, i) => { const e = addEdge(A[0], b, { route: ROUTES[i], region: nodes[b].region, terrain: signature(nodes[b].region) }); e.name = `Route ${ROUTES[i]}: ${REGIONS[nodes[b].region].name}`; }); continue; }
    if (L.link === 'climb') {
      const pairs: [number, number][] = [];
      if (A.length === B.length) A.forEach((a, i) => pairs.push([a, B[i]])); else for (const a of A) for (const b of B) pairs.push([a, b]);
      const major = L.kind === 'summit';
      // Where two climbs meet on one summit, both switchbacks swing to the far side, clear of each other and of the descent.
      const side = major && B.length === 1 ? -1 : 1;
      for (const [a, b] of pairs) {
        const steep = addEdge(a, b, { terrain: 'climb', bend: -16 * side, wind: 0.25, crossing: major ? 'mountain' : null, region: 'mountain', riskAdd: 1 });
        steep.name = 'North face ascent';
        const easy = addEdge(a, b, { terrain: 'climb', bend: 52 * side, wind: 0.5, crossing: major ? 'mountain' : null, region: 'mountain', riskAdd: -1 });
        easy.name = 'Switchback ascent';
      }
      continue;
    }
    if (L.link === 'river') {
      A.forEach((a, i) => { const e = addEdge(a, B[i], { terrain: 'river', wind: 0.15, crossing: 'river', region: 'valley' }); e.name = `River crossing at ${nodes[a].name}`; });
      continue;
    }
    if (L.link === 'steps') {
      const e = addEdge(A[0], B[0], { terrain: 'steps', wind: 0.6, bend: -30, region: 'coast' });
      e.name = 'The 999 steps'; e.risk = 2;
      continue;
    }
    if (L.link === 'direct') {
      A.forEach((a, i) => {
        const region = nodes[a].region;
        addEdge(a, B[i], { bend: -26, route: ROUTES[i], region });
        const alt = addEdge(a, B[i], { bend: 40, route: ROUTES[i], region, riskAdd: 1, rewardAdd: 1 });
        alt.name = `Back way to ${nodes[B[i]].name}`;
      });
      continue;
    }
    // Planar staircase between two layers ordered by y. No two roads cross.
    let i = 0, j = 0;
    addEdge(A[0], B[0]);
    while (i < A.length - 1 || j < B.length - 1) {
      const di = i < A.length - 1 ? (i + 1) / A.length : 2;
      const dj = j < B.length - 1 ? (j + 1) / B.length : 2;
      if (Math.abs(di - dj) < 0.04 && rng.chance(0.3)) { i++; j++; } else if (di < dj || (di === dj && rng.chance(0.5))) i++; else j++;
      addEdge(A[i], B[j]);
    }
    // Interconnected layers also get one-way lanes between neighbours.
    if (l === 11) {
      for (let q = 0; q < B.length - 1; q += 2) {
        const down = rng.chance(0.5);
        const e = addEdge(down ? B[q] : B[q + 1], down ? B[q + 1] : B[q], { wind: 0.3 });
        e.name = `Link lane to ${nodes[e.to].name}`;
      }
    }
  }

  // --- Optional exploration detours on the outer edge of the band ------------
  for (const l of rng.shuffle([4, 5, 11, 12, 15, 16, 20, 23, 24, 27]).slice(0, 8)) {
    // Next to another row a detour goes round the open side, so that roads of different rows never meet.
    const top = [4, 5, 15, 16].includes(l) || (![11, 12, 20].includes(l) && rng.chance(0.5));
    const A = layers[l], B = layers[l + 1];
    if (!B || isMandatory(l + 1)) continue;
    const a = nodes[top ? A[0] : A[A.length - 1]], b = nodes[top ? B[0] : B[B.length - 1]];
    const region = rng.pick(['jungle', 'canyon', 'mountain', 'forest', 'swamp', 'coast'] as RegionId[]);
    const id = nodes.length;
    const y = (top ? Math.min(a.y, b.y) : Math.max(a.y, b.y)) + (top ? -1 : 1) * rng.range(75, 115);
    nodes.push({ id, name: nameFor(region), layer: l + 0.5, x: (a.x + b.x) / 2, y, region, progress: 0, checkpoint: 0, kind: 'explore', buildings: [], out: [], in: [], toFinish: 0, etaFinish: 0 });
    addEdge(a.id, id, { region, riskAdd: 1, rewardAdd: 2, terrain: rng.pick(['dense', 'cave', 'rocky', 'forest'] as TerrainId[]) }).name = `Explorer's detour to ${nodes[id].name}`;
    addEdge(id, b.id, { region, riskAdd: 0, rewardAdd: 1 });
  }

  // --- The forest and the canyon always hide a way round their own second stage ---
  const cut = (from: number, route: 'A' | 'D', terrain: TerrainId, name: string) => {
    const a = nodes[layers[2][from]], b = [...layers[4]].map((id) => nodes[id]).sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y))[0];
    addEdge(a.id, b.id, { hidden: true, wind: 0.1, terrain, region: a.region, route, riskAdd: route === 'D' ? 1 : 0, rewardAdd: 1 }).name = `${name} to ${b.name}`;
  };
  cut(0, 'A', 'forest', "Ranger's secret path");
  cut(3, 'D', 'rocky', "Smugglers' cut");

  // --- Hidden shortcuts, one or two layers forward, never over a mandatory crossing ---
  const candidates: [number, number][] = [];
  for (let l = 2; l < LAYERS.length - 3; l++) if (!isMandatory(l + 1) && !isMandatory(l + 2)) candidates.push([l, l + 2]);
  for (const [l, m] of rng.shuffle(candidates).slice(0, 9)) {
    const a = nodes[rng.pick(layers[l])];
    const b = [...layers[m]].map((id) => nodes[id]).sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y))[0];
    if (a.out.some((q) => edges[q].to === b.id)) continue;
    addEdge(a.id, b.id, { hidden: true, wind: 0.1, terrain: rng.pick(['cave', 'dense', 'forest', 'rocky'] as TerrainId[]), riskAdd: 1, rewardAdd: 1 });
  }

  // --- Progress, distance and time estimates --------------------------------
  const nominal = (e: MapEdge) => e.length / nominalSpeed(e.terrain);
  balanceRoads(
    nodes, edges, rng, (e, surface = e.terrain) => e.length / nominalSpeed(surface) + (0.3 + e.risk * 0.12) * 15,
    (e) => Object.keys(REGIONS[e.region].terrains) as TerrainId[],
    (e, surface) => {
      const plain = e.name.startsWith(`${nodes[e.to].name} `);
      e.half += TERRAIN[surface].half - TERRAIN[e.terrain].half + (e.region === 'highway' ? (surface === 'asphalt' ? 1.5 : 0) - (e.terrain === 'asphalt' ? 1.5 : 0) : 0);
      e.terrain = surface;
      if (plain) e.name = `${nodes[e.to].name} ${roadWord(surface, rng)}`;
    },
  );
  const layerCost: number[] = [0];
  for (let l = 1; l < LAYERS.length; l++) {
    const es = edges.filter((e) => nodes[e.from].layer === l - 1 && nodes[e.to].layer === l && !e.hidden);
    layerCost.push(layerCost[l - 1] + es.reduce((s, e) => s + nominal(e), 0) / es.length);
  }
  const total = layerCost[layerCost.length - 1];
  for (const n of nodes) {
    const l0 = Math.floor(n.layer), f = n.layer - l0;
    n.progress = f ? lerp(layerCost[l0], layerCost[l0 + 1], f) / total : layerCost[l0] / total;
  }
  const finish = layers[LAYERS.length - 1][0];
  for (const n of nodes) { n.toFinish = Infinity; n.etaFinish = Infinity; }
  nodes[finish].toFinish = 0; nodes[finish].etaFinish = 0;
  // Relax repeatedly: the graph is a small DAG with some lanes inside a layer.
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const e of edges) {
      if (e.hidden) continue;
      const a = nodes[e.from], b = nodes[e.to];
      if (b.toFinish + e.length < a.toFinish - 1e-9) { a.toFinish = b.toFinish + e.length; changed = true; }
      const t = nominal(e) + (e.risk - 1) * 2.5;
      if (b.etaFinish + t < a.etaFinish - 1e-9) { a.etaFinish = b.etaFinish + t; changed = true; }
    }
    if (!changed) break;
  }

  const map: GameMap = {
    seed, width: 4200, height: 3560, nodes, edges, start: layers[0][0], finish, checkpoints: cp, checkpointNames, layers,
    obstacles: [], pickups: [], vehicles: [], rivers: [], coast: [],
  };
  placeBuildings(map, rng);
  placeContent(map, rng);
  placeRivers(map, rng);
  placeCoast(map, seed);
  return map;
}

function roadWord(t: TerrainId, rng: Rng): string {
  const w: Record<TerrainId, string[]> = {
    asphalt: ['Road', 'Highway', 'Bypass'], cobble: ['Street', 'Row'], dirt: ['Track', 'Road', 'Cart track'], grass: ['Path', 'Meadow way'],
    forest: ['Trail', 'Woodland path'], dense: ['Thicket', 'Overgrowth'], sand: ['Sands', 'Dune track'], rocky: ['Ridge', 'Scree path'],
    swamp: ['Boardwalk', 'Causeway'], snow: ['Snowfield', 'Ice road'], cave: ['Cavern', 'Passage'], climb: ['Ascent'], river: ['Crossing'], steps: ['Steps'],
  };
  return rng.pick(w[t]);
}

function placeBuildings(map: GameMap, rng: Rng): void {
  let id = 0;
  const add = (n: MapNode, type: BuildingId) => {
    // Put buildings in the widest gap between the roads at this node.
    const angles: number[] = [];
    for (const ei of [...n.out, ...n.in]) {
      const e = map.edges[ei];
      const fwd = e.from === n.id;
      const k = Math.min(e.pts.length / 2 - 1, 4);
      const q = fwd ? k * 2 : e.pts.length - 2 - k * 2;
      angles.push(Math.atan2(e.pts[q + 1] - n.y, e.pts[q] - n.x));
    }
    for (const b of n.buildings) angles.push(Math.atan2(b.y - n.y, b.x - n.x));
    let best = 0, bestGap = -1;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      let gap = Math.PI;
      for (const t of angles) { let d = Math.abs(a - t) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; gap = Math.min(gap, d); }
      if (gap > bestGap) { bestGap = gap; best = a; }
    }
    const r = 19 + rng.range(0, 3);
    n.buildings.push({ id: id++, type, x: n.x + Math.cos(best) * r, y: n.y + Math.sin(best) * r });
  };
  const eligible = map.nodes.filter((n) => !['start', 'finish', 'junction', 'bank'].includes(n.kind) || n.region === 'city');
  for (const n of eligible) {
    const count = n.region === 'city' ? 3 : n.kind === 'explore' ? 1 : n.kind === 'gate' ? 1 : rng.chance(0.74) ? (rng.chance(0.4) ? 2 : 1) : 0;
    for (let k = 0; k < count; k++) {
      const pool = BUILDING_IDS.filter((b) => (BUILDINGS[b].regions[n.region] ?? 0) > 0 && !n.buildings.some((q) => q.type === b));
      if (!pool.length) break;
      add(n, n.kind === 'explore' && k === 0 && rng.chance(0.55) ? 'cave' : rng.weighted(pool, (b) => BUILDINGS[b].regions[n.region] ?? 0));
    }
  }
  // Every river has a place to fish and to gather supplies before the swim.
  LAYERS.forEach((L, li) => { if (L.link === 'river') add(map.nodes[rng.pick(map.layers[li - 1])], 'jetty'); });
  // Every location type exists somewhere on every island.
  for (const b of BUILDING_IDS) {
    if (eligible.some((n) => n.buildings.some((q) => q.type === b))) continue;
    const spots = eligible.filter((n) => n.buildings.length < 2 && n.kind !== 'summit');
    const n = rng.weighted(spots, (q) => 0.05 + (BUILDINGS[b].regions[q.region] ?? 0));
    add(n, b);
  }
}

function placeContent(map: GameMap, rng: Rng): void {
  const usable = OBSTACLE_LIST.filter((d) => Object.keys(d.regions).length);
  for (const e of map.edges) {
    if (e.from === map.start) {
      for (let k = 0; k < 14; k++) map.pickups.push({ edge: e.id, s: rng.range(35, e.length - 20), lat: rng.range(-12, 12), item: rng.pick(['water', 'fruit', 'energydrink', 'chocolate', 'sandwich', 'bandage', 'rope', 'compass', 'bait']) });
      continue;
    }
    const steps = e.terrain === 'steps';
    if (steps) { map.obstacles.push({ edge: e.id, s: e.length * 0.6, type: 'keepersgate', diff: 50 }); continue; }
    if (e.terrain !== 'river') {
      const n = rng.chance(0.55) ? 1 : rng.chance(0.4) ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const s = e.length * rng.range(0.2, 0.86);
        const item = rng.weighted(ITEM_LIST, (i) => lootWeight(i, 0.1 + e.reward * 0.07, e.region));
        map.pickups.push({ edge: e.id, s, lat: rng.range(-1, 1) * (e.half - 1), item: item.id });
      }
    }
    if (e.terrain === 'climb' || e.terrain === 'river') continue;
    const chance = 0.3 + e.risk * 0.12;
    const count = (rng.chance(chance) ? 1 : 0) + (e.length > 330 && rng.chance(chance * 0.4) ? 1 : 0);
    const pool = usable.filter((d) => (d.regions[e.region] ?? 0) > 0);
    if (!pool.length) continue;
    for (let k = 0; k < count; k++) {
      const d = rng.weighted(pool, (q) => q.regions[e.region] ?? 0);
      const t = count === 1 ? rng.range(0.32, 0.72) : k === 0 ? rng.range(0.24, 0.4) : rng.range(0.62, 0.8);
      map.obstacles.push({ edge: e.id, s: e.length * t, type: d.id, diff: Math.round(rng.range(d.diff[0], d.diff[1]) + (map.nodes[e.from].layer / 31) * 6) });
    }
  }
  // Abandoned and parked vehicles.
  const pools: Partial<Record<RegionId, [VehicleId, number][]>> = {
    highway: [['car', 4], ['motorcycle', 3], ['truck', 3], ['sportscar', 1.4], ['scooter', 2], ['bicycle', 1]],
    city: [['scooter', 3], ['ebike', 3], ['skateboard', 3], ['car', 2], ['racingbike', 2], ['sportscar', 1]],
    village: [['bicycle', 5], ['scooter', 2], ['skateboard', 1], ['ebike', 2]],
    plains: [['bicycle', 3], ['quad', 2], ['truck', 2], ['racingbike', 1]],
    farmland: [['truck', 3], ['bicycle', 3], ['quad', 3]],
    desert: [['quad', 3], ['offroad', 3], ['motorcycle', 1]],
    canyon: [['motorcycle', 2], ['offroad', 2], ['mountainbike', 2]],
    forest: [['mountainbike', 5], ['quad', 1]], jungle: [['mountainbike', 2]], valley: [['bicycle', 3], ['mountainbike', 3]],
    coast: [['ebike', 2], ['skateboard', 2], ['bicycle', 3], ['quad', 1], ['car', 1]], mountain: [['mountainbike', 3], ['offroad', 1]], snow: [['quad', 2]], swamp: [['quad', 1], ['bicycle', 1]],
  };
  const chance: Partial<Record<RegionId, number>> = { highway: 1, city: 1, village: 0.7, plains: 0.65, farmland: 0.65, desert: 0.65, canyon: 0.5, forest: 0.5, coast: 0.55, valley: 0.5, mountain: 0.35, jungle: 0.35, snow: 0.3, swamp: 0.3 };
  for (const n of map.nodes) {
    if (n.kind === 'start' || n.kind === 'finish' || n.kind === 'gate' || n.layer === 1) continue;
    if (!n.out.some((ei) => TERRAIN[map.edges[ei].terrain].vehicles)) continue;
    const p = pools[n.region];
    if (!p) continue;
    const c = chance[n.region] ?? 0;
    const k = (rng.chance(c) ? 1 : 0) + (rng.chance(c * 0.55) ? 1 : 0);
    for (let q = 0; q < k; q++) {
      const type = rng.weighted(p, (v) => v[1])[0];
      map.vehicles.push({ node: n.id, edge: -1, s: 0, type, condition: rng.range(0.45, 1), broken: rng.chance(0.24) });
    }
  }
}

function placeRivers(map: GameMap, rng: Rng): void {
  for (let l = 1; l < LAYERS.length; l++) {
    if (LAYERS[l].link !== 'river') continue;
    const A = map.layers[l - 1].map((i) => map.nodes[i]), B = map.layers[l].map((i) => map.nodes[i]);
    const cx = (A[0].x + B[0].x) / 2;
    const ys = A.map((n) => n.y);
    const top = LAYERS[l].row === 1 ? 1210 : 2290, bottom = LAYERS[l].row === 1 ? 2270 : 3560;
    const ctrl: number[][] = [[cx + rng.range(-60, 60), top]];
    ys.forEach((y, i) => { ctrl.push([(A[i].x + B[i].x) / 2, y - 45]); ctrl.push([(A[i].x + B[i].x) / 2, y + 45]); if (i < ys.length - 1) ctrl.push([cx + rng.range(-22, 22), (y + ys[i + 1]) / 2]); });
    ctrl.push([cx + rng.range(-60, 60), bottom]);
    map.rivers.push({ pts: catmull(ctrl, 12), width: Math.abs(A[0].x - B[0].x) - 14 });
  }
}

function placeCoast(map: GameMap, seed: number): void {
  // Rounded outline pushed in and out by noise, always clear of every road.
  const cx = map.width / 2, cy = map.height / 2;
  const K = 180;
  for (let i = 0; i < K; i++) {
    const a = (i / K) * Math.PI * 2;
    const ux = Math.cos(a), uy = Math.sin(a);
    let need = 0;
    for (const e of map.edges) {
      for (let q = 0; q < e.pts.length; q += 8) {
        const dx = e.pts[q] - cx, dy = e.pts[q + 1] - cy;
        const along = dx * ux + dy * uy;
        const across = Math.abs(-dx * uy + dy * ux);
        if (along > 0 && across < 170) need = Math.max(need, along);
      }
    }
    const n = valueNoise(ux * 3 + 20, uy * 3 + 20, seed) * 0.6 + valueNoise(ux * 9 + 5, uy * 9 + 5, seed + 1) * 0.4;
    const r = Math.max(need + 95 + n * 90, 900);
    map.coast.push(cx + ux * r, cy + uy * r);
  }
}

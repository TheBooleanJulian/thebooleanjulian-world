// Which pieces of buildings hang in the air: used by build-parts.ts to mend them, by check-floating.ts to count them, and by the tests.
// Heights are the ones src/game/buildings.ts draws.
import { KIND, type Building } from '../src/game/cityfile.ts';
import { areaOf, boxOf, middleOf, ROOF } from '../src/game/shapes.ts';
import { standing } from '../src/game/standing.ts';
import type { Land } from '../src/roads/land.ts';

export interface Piece { b: Building; /** Its lowest and highest points, in metres above the sea. */ lo: number; hi: number; /** How far its underside is above the lowest ground below it. */ gap: number; box: [x0: number, z0: number, x1: number, z1: number]; spots: [x: number, z: number][]; held: boolean; /** Which held pieces carry it: from below, or from the side. */ below: Piece[]; beside: Piece[]; /** Pieces that hang themselves and reach up to it. */ loose: Piece[]; /** Share of it that stands on something, and how far its farthest spot is from whatever carries it. */ under: number; reach: number }
/** Gaps in height and in plan that no one sees, or that come from rounding. mend() is stricter, so that packing the map can't open one again. */
const SEAM = 0.8, TIGHT = 0.5, BESIDE = 0.7, CELL = 50;

export const inside = (r: number[], x: number, z: number) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
/** How far a spot is from an outline; 0 inside it. */
export const away = (r: number[], x: number, z: number) => { if (inside(r, x, z)) return 0; let best = Infinity; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], u = Math.max(0, Math.min(1, ((x - r[i]) * dx + (z - r[i + 1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - r[i] - dx * u, z - r[i + 1] - dz * u)); } return best; };
/** Spots all over an outline, about 150 at most, and its corners drawn in a little. */
function spotsOf(r: number[], box: Piece['box']): [number, number][] { const step = Math.max(0.7, Math.sqrt(Math.abs(areaOf(r)) / 150)), out: [number, number][] = []; for (let x = box[0] + step / 2; x < box[2]; x += step) for (let z = box[1] + step / 2; z < box[3]; z += step) if (inside(r, x, z)) out.push([x, z]); if (!out.length) { const b = boxOf(r); out.push([b.x, b.z]); } return out; }
const near = (a: Piece, b: Piece) => { if (a.box[0] > b.box[2] + BESIDE || b.box[0] > a.box[2] + BESIDE || a.box[1] > b.box[3] + BESIDE || b.box[1] > a.box[3] + BESIDE) return false; const edge = (p: number[], q: number[]) => { for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, n = Math.max(1, Math.ceil(Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) / 3)); for (let k = 0; k < n; k++) if (away(q, p[i] + ((p[j] - p[i]) * k) / n, p[i + 1] + ((p[j + 1] - p[i + 1]) * k) / n) <= BESIDE) return true; } return false; }; return edge(a.b.ring, b.b.ring) || edge(b.b.ring, a.b.ring); };

/** Every raised piece, with what carries it. */
export function hanging(all: Building[], land: Land, seam = SEAM): Piece[] {
  const list = all.map((b): Piece => { const { foot, lie } = standing(b, land), xs = b.ring.filter((_, i) => i % 2 === 0), zs = b.ring.filter((_, i) => i % 2); let low = Infinity; for (let i = 0; i < b.ring.length; i += 2) low = Math.min(low, land.at(b.ring[i], b.ring[i + 1])); return { b, lo: foot, hi: lie + b.height, gap: foot - low, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], spots: [], held: false, below: [], beside: [], loose: [], under: 0, reach: Infinity }; });
  const grid = new Map<string, Piece[]>(), cells = (p: Piece, f: (k: string) => void) => { for (let a = Math.floor((p.box[0] - 1) / CELL); a <= Math.floor((p.box[2] + 1) / CELL); a++) for (let c = Math.floor((p.box[1] - 1) / CELL); c <= Math.floor((p.box[3] + 1) / CELL); c++) f(`${a},${c}`); };
  const up = list.filter(p => { p.held = p.gap < 0.5; return !p.held; }).sort((a, b) => a.lo - b.lo); for (const p of list) cells(p, k => { const l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]); });
  const touch = new Map(up.map(p => { const s = new Set<Piece>(); cells(p, k => { for (const q of grid.get(k)!) if (q !== p && q.b.kind !== KIND.canopy && !s.has(q) && q.hi >= p.lo - seam && q.lo <= p.hi + seam && near(p, q)) s.add(q); }); p.spots = spotsOf(p.b.ring, p.box); return [p, [...s]] as const; }));
  for (const p of up) p.spots.push(...p.b.ring.flatMap((x, i, r): [number, number][] => i % 2 ? [] : [[x, r[i + 1]]]));
  for (const p of up) p.held = carried(p);
  const reach = new Map(up.map(p => [p, p.spots.map(() => Infinity)]));
  /** Adds a held neighbour to what carries this piece, and says whether that is enough. */
  const lean = (p: Piece, q: Piece) => { const below = q.lo < p.lo - 0.05 && (p.spots.some(([x, z]) => inside(q.b.ring, x, z)) || inside(p.b.ring, ...middleOf(q.b.ring))), far = reach.get(p)!; (below ? p.below : p.beside).push(q); p.spots.forEach(([x, z], i) => { if (far[i] > 0) far[i] = Math.min(far[i], away(q.b.ring, x, z)); }); p.under = p.spots.filter(([x, z]) => p.below.some(o => inside(o.b.ring, x, z))).length / p.spots.length; p.reach = Math.max(...far); };
  for (let go = true; go;) { go = false; for (const p of up) for (const q of touch.get(p)!) if (q.held && !p.below.includes(q) && !p.beside.includes(q)) { lean(p, q); if (!p.held && carried(p)) p.held = true; go = true; } }
  for (const p of up) p.loose = touch.get(p)!.filter(q => !q.held && q.lo < p.lo - 0.05);
  return up;
}
/** How far a piece may stick out from what carries it. High up more: there no missing floor explains it, so the map means it. */
export const OUT = 12, OUT_HIGH = 20, HIGH = 20;
export const isWheel = (b: Building) => b.roof?.shape === ROOF.wheel;
/** A slab this thin is a canopy: its posts are too slight for the map to have them. */
export const isCanopy = (p: Piece) => p.b.kind === KIND.canopy || p.hi - p.lo < 1.6;
/** Whether a piece is a bridge: narrow, with something to rest on at both ends. */
export function isBridge(p: Piece): boolean { const b = boxOf(p.b.ring); if (b.wide > 8 || b.long < b.wide * 1.5) return false; const by = [...p.below, ...p.beside], end = (s: number) => [-0.8, 0, 0.8].some(o => by.some(q => away(q.b.ring, b.x + b.ux * b.long * s - b.uz * b.wide * o, b.z + b.uz * b.long * s + b.ux * b.wide * o) < 3)); return end(1) && end(-1); }
/** What may hang: a wheel, a canopy, a bridge, a piece that sticks out no farther than OUT, and a high deck that rests on several others (the SkyPark of Marina Bay Sands). */
export const carried = (p: Piece) => isWheel(p.b) || isCanopy(p) || (p.below.length + p.beside.length > 0 && (p.reach <= (p.gap > HIGH ? OUT_HIGH : OUT) || isBridge(p) || (p.under > 0.6 && p.reach < 20) || (p.gap > 40 && p.below.length > 1 && p.under > 0.2)));

/** Bridges and roofs, by their tags: they are meant to be in the air, so nothing goes beneath them and nothing lowers them. */
export const keepsAir = (t: Partial<Record<string, string>>) => t.building === 'bridge' || t.man_made === 'bridge' || (!!t.bridge && t.bridge !== 'no') || t.building === 'roof' || t['building:part'] === 'roof';

/** The lowest pieces that hang are brought down to what is below them, or to the ground; where a road or something else is in the way, blocks go beneath on the ground that is free. Again and again, until those above them stand too. clear: whether an outline can stand on the ground, up to this height. keep: pieces that stay as they are, never lowered and never given blocks beneath (see keepsAir); they are still among those that hang. Gives the pieces that still hang. */
export function mend(all: Building[], land: Land, clear: (r: number[], top: number) => boolean, lay: (b: Building) => boolean, keep: (b: Building) => boolean = () => false) {
  const tally = { lowered: 0, grounded: 0, filled: 0, blocks: 0 }, tried = new Set<Building>(all.filter(keep)); const walls = (b: Building, thick: number) => { if (b.kind === KIND.bare && thick >= 5 && !b.roof) b.kind = b.height > 24 ? KIND.office : KIND.plain; };
  for (;;) {
    const up = hanging(all, land, TIGHT), todo = up.filter(p => !p.held && !tried.has(p.b) && !p.loose.some(q => !tried.has(q.b))); if (!todo.length) return { tally, left: up.filter(p => !p.held) };
    const grid = new Map<string, Building[]>(); for (const b of all) { const xs = b.ring.filter((_, i) => i % 2 === 0), zs = b.ring.filter((_, i) => i % 2); for (let a = Math.floor(Math.min(...xs) / CELL); a <= Math.floor(Math.max(...xs) / CELL); a++) for (let c = Math.floor(Math.min(...zs) / CELL); c <= Math.floor(Math.max(...zs) / CELL); c++) { const k = `${a},${c}`, l = grid.get(k); if (l) l.push(b); else grid.set(k, [b]); } }
    for (const p of todo) { tried.add(p.b); const { lie } = standing(p.b, land);
      /** The top of whatever stands below the piece here. */
      const topAt = (x: number, z: number) => { let top = -Infinity; for (const b of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) if (b !== p.b && b.kind !== KIND.canopy && inside(b.ring, x, z)) { const s = standing(b, land); if (s.foot < p.lo - 0.05) top = Math.max(top, s.lie + b.height); } return top; };
      const tops = p.spots.map(([x, z]) => topAt(x, z)).filter(t => t > -Infinity).sort((a, b) => a - b), low = tops[Math.floor(tops.length * 0.1)] - lie; if (low > 0.5 && low < p.b.base! - 0.3 && (low > 6 || clear(p.b.ring, p.b.base!)) && (tops.length > p.spots.length * 0.6 || (tops.length > p.spots.length * 0.2 && p.b.base! - low < 15 && p.gap > HIGH))) { p.b.base = low; walls(p.b, p.b.height - low); tried.delete(p.b); tally.lowered++; continue; }
      if (!tops.length && clear(p.b.ring, p.b.base!)) { delete p.b.base; walls(p.b, p.b.height); tally.grounded++; continue; }
      const o = boxOf(p.b.ring), size = Math.max(2.5, Math.min(5, Math.sqrt(Math.abs(areaOf(p.b.ring))) / 12)), nx = Math.max(1, Math.round((2 * o.long) / size)), nz = Math.max(1, Math.round((2 * o.wide) / size)), sx = (2 * o.long) / nx, sz = (2 * o.wide) / nz, at = (a: number, c: number): [number, number] => { const u = -o.long + a * sx, v = -o.wide + c * sz; return [o.x + o.ux * u - o.uz * v, o.z + o.uz * u + o.ux * v]; }, rect = (a: number, c: number, w: number, h: number) => [...at(a, c), ...at(a + w, c), ...at(a + w, c + h), ...at(a, c + h)];
      const free = Array.from({ length: nx }, (_, a) => Array.from({ length: nz }, (_, c) => { const r = rect(a + 0.04, c + 0.04, 0.92, 0.92), m = at(a + 0.5, c + 0.5); return [0, 2, 4, 6].every(i => inside(p.b.ring, r[i], r[i + 1])) && inside(p.b.ring, ...m) && [0, 2, 4, 6].every(i => topAt(r[i], r[i + 1]) < p.lo - 2) && topAt(...m) < p.lo - 2 && clear(rect(a - 0.1, c - 0.1, 1.2, 1.2), p.b.base!); })); let put = 0;
      for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) { if (!free[a][c]) continue; let h = 1, w = 1; while (c + h < nz && free[a][c + h]) h++; while (a + w < nx && Array.from({ length: h }, (_, k) => free[a + w][c + k]).every(Boolean)) w++; for (let i = a; i < a + w; i++) for (let k = c; k < c + h; k++) free[i][k] = false; const r = rect(a, c, w, h); if (areaOf(r) < 0) r.push(...[6, 4, 2, 0].flatMap(i => [r[i], r[i + 1]]).splice(0, 8)), r.splice(0, 8); const b: Building = { kind: KIND.bare, height: 1, seen: true, ring: r }; b.height = Math.max(1, p.lo - standing(b, land).lie); if (p.b.kind !== KIND.bare) b.kind = p.b.kind; else walls(b, b.height); if (p.b.paint !== undefined) b.paint = p.b.paint; if (lay(b)) { all.push(b); put++; } }
      tally.blocks += put; if (put) tally.filled++; }
  }
}

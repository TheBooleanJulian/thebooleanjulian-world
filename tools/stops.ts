// Finds a place beside the road for each bus stop on the map: clear of every carriageway, junction and parking lot, along the kerb, level with the pavement and
// away from buildings, crossings and other stops. tools/build-stops.ts writes the answers and the tests check them.
import { spotAt } from '../src/game/junctions.ts';
import type { Building } from '../src/game/cityfile.ts';
import { ACROSS, COVER, LAND, SQUARE, type Tile } from '../src/game/mapfile.ts';
import { setback } from '../src/game/parking.ts';
import { BACKS, FRONT, KINDS, POLE, SIZES, type Kind, type Sited } from '../src/game/stops.ts';
import { GRASS, type Land } from '../src/roads/land.ts';
import { FLAG } from '../src/game/netfile.ts';
import type { Strip, StripIndex } from '../src/roads/strip.ts';

/** From the kerb to the pad's front edge, and how far the pad lies above the road. */
const CLEAR = 0.15, STEP = 0.15, CELL = 60;
/** A number from 0 to 1 that is always the same for the same stop. */
export function chance(word: string, salt: number): number { let h = 2166136261 ^ salt; for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
/** ring: x and z of each corner in turn. */
const inside = (ring: number[], x: number, z: number) => { let on = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const ax = ring[i], az = ring[i + 1], bx = ring[j], bz = ring[j + 1]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on; } return on; };
/** The spots of a pad about a metre apart, its edge included, in metres from its middle. */
export function spots(kind: Kind): [number, number][] { const [a, b] = SIZES[kind], back = BACKS[kind], n = Math.ceil((b - a) / 0.9), out: [number, number][] = []; for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) { const z = back + ((FRONT - back) * k) / 3; out.push([a + ((b - a) * i) / n, z]); } return out; }

export class Siting {
  private all: StripIndex; private land: Land; private tiles: Map<string, Tile>; private houses = new Map<string, Building[]>(); private taken = new Map<string, [number, number][]>();
  constructor(all: StripIndex, land: Land, tiles: Map<string, Tile>) {
    this.all = all; this.land = land; this.tiles = tiles;
    for (const t of tiles.values()) for (const b of t.buildings) { if ((b.base ?? 0) > 4) continue; /* it hangs over whatever is below */ const xs = b.ring.filter((_, i) => i % 2 === 0), zs = b.ring.filter((_, i) => i % 2); for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) { const k = `${i},${j}`, l = this.houses.get(k); if (l) l.push(b); else this.houses.set(k, [b]); } }
  }
  /** A road or an open junction covers the spot: at its height, too low above it for the pole to stand under, or in an open cutting below. Roads in tunnels don't matter. */
  paved(x: number, z: number, up: number, margin: number): boolean { return this.all.at(x, z, margin).some(h => h.y - up < 4.8 && (h.y - up > -3 || !(h.strip.flags[h.i] & FLAG.roof))) || !!this.all.boxes?.at(x, z, up, margin); }
  housed(x: number, z: number): boolean { return !!this.houses.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some(b => inside(b.ring, x, z)); }
  private wet(x: number, z: number): boolean { const a = Math.floor(x / SQUARE), b = Math.floor(z / SQUARE), t = this.tiles.get(`${a}_${b}`); return !!t && t.cover[Math.floor((z - b * SQUARE) / COVER) * ACROSS + Math.floor((x - a * SQUARE) / COVER)] === LAND.water; }
  /** The street a stop belongs to, the side it is on, and where it is along it: as the game has always chosen it. */
  street(o: { x: number; z: number }): { st: Strip; side: -1 | 1; s: number } | null {
    const near = this.all.at(o.x, o.z, 14).filter(h => h.strip.street && Math.abs(h.strip.up[h.i] - 1.2) < 1).sort((a, b) => Math.abs(a.lateral) - a.strip.half[a.i] - Math.abs(b.lateral) + b.strip.half[b.i])[0]; return near ? { st: near.strip, side: near.lateral < 0 || near.strip.street!.one ? -1 : 1, s: near.s } : null;
  }
  /** Tries this kind with its pole `shift` metres on from where the map has it. */
  private fit(st: Strip, side: -1 | 1, s: number, kind: Kind, shift: number): { at: Sited; cost: number } | null {
    const dir = -side, end = st.s[st.n - 1], mid = s + dir * (shift - POLE[kind]), on = Math.max(0.1, Math.min(end - 0.1, mid)), p = spotAt(st, on), over = mid - on, tx = p.tx * dir, tz = p.tz * dir, [a, b] = SIZES[kind]; // tx, tz: the way the buses go here
    const kx = p.x + p.tx * over, kz = p.z + p.tz * over, zx = -tz, zz = tx, deep = st.street!.park ? Math.max(...[a, -2, 0, 2, b].map(d => setback(st, Math.max(0, Math.min(end, mid + dir * d)), side))) : 0, up = p.up, pts = spots(kind);
    let out = p.half + deep + CLEAR + FRONT, x = 0, z = 0, ok = false; const base = out; // -z of the stop is away from the road
    for (; out < base + 1.6 && !ok; out += 0.2) { x = kx - zx * out; z = kz - zz * out; ok = pts.every(([u, v]) => !this.paved(x + tx * u + zx * v, z + tz * u + zz * v, up, 0.05)); } if (!ok) return null;
    // Height along the kerb, a little way in from each end of the pad.
    const h = (d: number) => { const q = spotAt(st, Math.max(0, Math.min(end, mid + dir * d))), e = q.half + deep; return q.up + this.land.at(q.x - zx * e, q.z - zz * e); }, l = h(a), r = h(b); let y = h(0) + STEP; const slope = Math.max(-0.12, Math.min(0.12, (r - l) / (Math.min(end, Math.max(0, mid + dir * b)) - Math.min(end, Math.max(0, mid + dir * a)) || 1) * dir));
    let cost = Math.abs(shift) + (out - 0.2 - base) * 6, bad = 0, wet = 0, high = 0; for (const [u, v] of pts) { const X = x + tx * u + zx * v, Z = z + tz * u + zz * v; if (this.housed(X, Z)) bad++; if (this.wet(X, Z)) wet++; high = Math.max(high, this.land.at(X, Z) + GRASS - (y + slope * u)); }
    y += Math.min(0.6, Math.max(0, high + 0.03)); // a step up where the ground behind is higher
    if (bad) cost += 100 + bad; if (wet) cost += 8 + (24 * wet) / pts.length; /* the paving may reach over a drain or a canal's edge, as real ones do, but not by choice */ cost += Math.max(0, high) * 20;
    for (const c of st.street!.cross ?? []) if (Math.abs(c.s - mid) < 8) cost += 40;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [ox, oz] of this.taken.get(`${Math.floor(x / 20) + i},${Math.floor(z / 20) + j}`) ?? []) { const u = (ox - x) * tx + (oz - z) * tz, v = (ox - x) * zx + (oz - z) * zz; if (u > a - 0.5 && u < b + 0.5 && v > BACKS[kind] - 0.5 && v < FRONT + 0.5) cost += 200; }
    for (const t of this.near(x, z)) for (const g of t.signals) { const u = (g.x - x) * tx + (g.z - z) * tz, v = (g.x - x) * zx + (g.z - z) * zz; if (u > a - 0.4 && u < b + 0.4 && v > BACKS[kind] - 0.4 && v < FRONT + 0.4) cost += 40; }
    return { at: { kind, x, y, z, yaw: Math.atan2(zx, zz), slope, display: false, way: (dir < 0 ? '-' : '') + st.id.replace('street ', '') }, cost };
  }
  private near(x: number, z: number): Tile[] { const k = `${Math.floor(x / SQUARE)}_${Math.floor(z / SQUARE)}`, t = this.tiles.get(k); return t ? [t] : []; }
  /** The best place for a stop: its own kind if that goes anywhere nearby without harm, else a smaller one, else whatever is least bad. */
  place(o: { x: number; z: number; code: string; name: string }): Sited | null {
    const w = this.street(o); if (!w) return null; const id = o.code || `${o.name} ${o.x} ${o.z}`, own: Kind = chance(id, 1) < 0.45 ? 'curved' : 'flat', order: Kind[] = [own, ...(own === 'curved' ? ['flat' as Kind] : []), 'short', 'post']; let best: { at: Sited; cost: number } | null = null;
    for (const kind of order) { let mine: typeof best = null; for (let i = 0; i <= 24; i++) { const shift = (i % 2 ? 1 : -1) * Math.ceil(i / 2); if (mine && mine.cost <= Math.abs(shift)) break; const f = this.fit(w.st, w.side, w.s, kind, shift); if (f && (!mine || f.cost < mine.cost)) mine = f; } if (mine && (!best || mine.cost < best.cost - 30)) best = mine; if (best && best.cost < 40) break; }
    if (!best) return null; const p = best.at; p.display = KINDS[p.kind].display && chance(id, 2) < 0.25;
    for (const [u, v] of spots(p.kind)) { const x = p.x + Math.cos(p.yaw) * u + Math.sin(p.yaw) * v, z = p.z - Math.sin(p.yaw) * u + Math.cos(p.yaw) * v, k = `${Math.floor(x / 20)},${Math.floor(z / 20)}`, l = this.taken.get(k); if (l) l.push([x, z]); else this.taken.set(k, [[x, z]]); }
    return p;
  }
}

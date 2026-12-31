// What holds up a road, railway or footbridge: where its pillars stand, and their shape.
import { spotAt } from '../game/junctions.ts';
import type { Strip, StripIndex } from './strip.ts';

/** s: metres along the deck. at: how far right of its middle each pillar stands. One pillar off the middle, or a pair, carries a beam across. */
export interface Pier { s: number; at: number[] }
/** Tries a pillar every `every` metres from `first`. Where one can't stand under the middle it moves along the deck, up to 0.4 of the gap; where there is no such place, as over a wide or parallel road,
 * a pair stands at the sides, or one side only. `sides`: how far out those may be, nearest first. Where nothing can stand, as over a river, there is none.
 * free: whether a pillar can stand `right` metres from the middle at `s`. Only those between `from` and `to` are given, so a deck built in pieces gets each just once. */
export function piers(end: number, every: number, first: number, sides: number[], free: (s: number, right: number) => boolean, from = 0, to = end + 1): Pier[] {
  const out: Pier[] = [], shifts = [0]; for (let d = 2; d <= every * 0.4; d += 2) shifts.push(d, -d);
  for (let n = first + Math.max(0, Math.floor((from - first) / every) - 1) * every; n < Math.min(end, to + every); n += every) {
    const spots = shifts.map(d => n + d).filter(s => s > 1 && s < end - 1); let p: Pier | undefined, s = spots.find(s => free(s, 0)); if (s !== undefined) p = { s, at: [0] };
    for (const w of sides) { if (p) break; s = spots.find(s => free(s, -w) && free(s, w)); if (s !== undefined) p = { s, at: [-w, w] }; }
    for (const w of sides) for (const u of [-w, w]) { if (p) break; s = spots.find(s => free(s, u)); if (s !== undefined) p = { s, at: [u] }; }
    if (p && p.s >= from && p.s < to) out.push(p);
  } return out;
}
/** Nothing is in the way of a pillar here that rises to `top`: no water, and no road or junction below the deck within `room` metres. */
export function clear(index: StripIndex, x: number, z: number, top: number, room: number, wet?: (x: number, z: number) => boolean): boolean {
  if (wet && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => wet(x + a, z + b))) return false;
  if (index.at(x, z, room).some(h => h.y < top)) return false; const ground = index.strips[0]?.land.at(x, z) ?? 0; for (let up = 1.2; up + ground < top - 2.6 /* not the junction the deck itself runs into */; up += 2.4) if (index.boxes?.at(x, z, up, room)) return false; return true;
}
type V = [number, number, number]; type Quad = (a: V, b: V, c: V, d: V, tone: number) => void;
/** Draws one, both ways round, as nothing here says which side is seen. x, z: the middle of the deck there; top: its underside; thick: half the pillar's size across and along. */
export function drawPier(quad: Quad, at: number[], x: number, z: number, tx: number, tz: number, top: number, foot: (x: number, z: number) => number, across: number, along: number, reach: number) {
  const box = (u0: number, u1: number, v: number, lo: number | null, hi: number) => { const p = (u: number, w: number, y: number | null): V => { const px = x - tz * u + tx * w, pz = z + tx * u + tz * w; return [px, y ?? foot(px, pz), pz]; }, both = (a: V, b: V, c: V, d: V) => { quad(a, b, c, d, 0.6); quad(b, a, d, c, 0.6); };
    for (const [a, b, c, d] of [[u0, -v, u1, -v], [u1, -v, u1, v], [u1, v, u0, v], [u0, v, u0, -v]]) both(p(a, b, lo), p(c, d, lo), p(c, d, hi), p(a, b, hi)); if (lo !== null) both(p(u0, -v, lo), p(u1, -v, lo), p(u1, v, lo), p(u0, v, lo)); };
  const beam = at.length > 1 || at[0] !== 0, deep = beam ? Math.min(1.1, across) : 0; for (const u of at) box(u - (beam ? along : across), u + (beam ? along : across), along, null, top - deep);
  if (beam) box(Math.min(-reach, ...at.map(u => u - along)), Math.max(reach, ...at.map(u => u + along)), along, top - deep, top);
}
/** The pillars of a road between two of its samples. lowest: decks lower than this stand on earth. */
export function roadPiers(st: Strip, index: StripIndex, every: number, lowest: number, deck: number, holds: (i: number) => boolean, from: number, to: number, wet?: (x: number, z: number) => boolean): (Pier & { x: number; z: number; tx: number; tz: number; top: number; half: number })[] {
  const last = st.n - 1; let any = false; for (let i = from; i <= to && !any; i++) any = st.up[i] > lowest && holds(i); if (!any) return [];
  const widest = Math.max(...st.half.subarray(from, to + 1)), look = (s: number) => { const p = spotAt(st, s); return { ...p, top: p.up + st.land.at(p.x, p.z) - deck }; };
  const free = (s: number, right: number) => { const p = look(s); if (!(p.up > lowest) || !holds(p.i)) return false; return clear(index, p.x - p.tz * right, p.z + p.tx * right, p.top, 1.6, wet); };
  return piers(st.s[last], every, every, [widest - 0.9, widest + 1.4, widest + 3], free, st.s[from], to === last ? st.s[last] + 1 : st.s[to]).map(q => { const p = look(q.s); return { ...q, x: p.x, z: p.z, tx: p.tx, tz: p.tz, top: p.top, half: p.half }; });
}

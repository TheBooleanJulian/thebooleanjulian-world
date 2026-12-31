// City streets from the map squares as drivable ribbons: one ribbon per street, both ways on it, traffic keeping left.
import { FLAT, type Land } from '../roads/land.ts';
import { makeStrip, raise, type Sample, type Strip } from '../roads/strip.ts';
import type { Street } from './mapfile.ts';
import { FLAG } from './netfile.ts';
import { type Bay, endOf } from './parking.ts';

export const LANE_W = 3.6, EDGE = 0.6, NEAR = 18;
export const halfOf = (f: number, b: number) => (f + b) * (LANE_W / 2) + EDGE;
/** Above this a street is a bridge with parapets; below SUNK it runs in a cutting, and with the map calling it a tunnel, deeper than ROOFED, under a roof. */
export const RAISED = 2.3, SUNK = 0.7, ROOFED = -4.4;

/** The map draws a bend as a corner between two straight pieces. This rounds it, no more than ROUND metres off the corner, so kerbs, barriers and lines don't break there.
 * d: how far along the map's line each point is. Lots, crossings and junctions are given in those metres, so a street keeps them. */
const ROUND = 0.35, BEND = 0.05;
function rounded(p: Street['pts']): { p: Street['pts']; d: number[] } {
  const out: Street['pts'] = [p[0]], d = [0]; let run = 0; for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1], b = p[i], c = p[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1], u = Math.hypot(ux, uz), v = Math.hypot(vx, vz), turn = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)); run += u;
    const cut = Math.min(0.45 * u, 0.45 * v, (2 * ROUND) / Math.sin(turn / 2)); if (!(turn > BEND) || turn > 1.6 || cut < 1) { out.push(b); d.push(run); continue; }
    const at = (q: Street['pts'][0], f: number) => [0, 1, 2].map(k => b[k] + (q[k] - b[k]) * f), A = at(a, cut / u), C = at(c, cut / v), many = turn > 0.3 ? 4 : 2; for (let k = 0; k <= many; k++) { const t = k / many, m = [0, 1, 2].map(q => A[q] * (1 - t) ** 2 + 2 * b[q] * t * (1 - t) + C[q] * t * t); out.push([m[0], m[1], m[2], b[3], b[4], b[5]]); d.push(run - cut + 2 * cut * t); } }
  if (p.length > 1) { const a = p[p.length - 2], b = p[p.length - 1]; out.push(b); d.push(run + Math.hypot(b[0] - a[0], b[1] - a[1])); } return { p: out, d };
}
/** The map's line runs down the middle of a street, so where a lane begins, everything on it would step sideways by half a lane. Instead the line between the two ways (on a one-way street
 * its right edge, where the divider stands) runs as straight as it can, and lanes come and go at the kerb. It never goes further right than the map has it, where the other carriageway is.
 * Within HOLD metres of the junctions at its ends a street stays where it is: other streets meet it there, and the junction, its lights and its crossings were placed by it. */
const HOLD = 14;
/** Pasir Ris Drive 1 and T1 Departure Crescent, whose kerb has a building right beside it. The numbers are the map's own; tests/floating.test.ts fails if a new map changes them. */
const AS_MAPPED = new Set([6202, 23229]);
function straighten(out: Sample[], from: { f: number; b: number }[], d: number[], ends: [number, number] = [0, 0]) {
  const n = out.length, line = out.map((o, i) => EDGE + from[i].f * LANE_W - o.half); if (n < 3 || line.every(v => Math.abs(v - line[0]) < 0.01)) return;
  const lo = d.findIndex(v => v >= ends[0] + HOLD), past = d.findIndex(v => v > d[n - 1] - ends[1] - HOLD), hi = past < 0 ? n - 1 : past - 1; if (lo < 0 || d[hi] - d[lo] < 45) return; /* too short to run straight in */ const hull = [lo]; for (let i = lo + 1; i <= hi; i++) { while (hull.length > 1) { const q = hull[hull.length - 1], p = hull[hull.length - 2]; if ((line[q] - line[p]) * (d[i] - d[p]) < (line[i] - line[p]) * (d[q] - d[p])) break; hull.pop(); } hull.push(i); } // a string pulled tight below the line
  let h = 0; const by = line.map((v, i) => { if (i < lo || i > hi) return 0; while (h < hull.length - 2 && i > hull[h + 1]) h++; const p = hull[h], q = hull[h + 1], l = d[q] - d[p]; return line[p] + (l > 0 ? ((line[q] - line[p]) * (d[i] - d[p])) / l : 0) - v; }), way = out.map((_, i) => { const p = out[Math.max(0, i - 1)], q = out[Math.min(n - 1, i + 1)], l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return [(q.x - p.x) / l, (q.z - p.z) / l]; });
  out.forEach((o, i) => { o.x -= way[i][1] * by[i]; o.z += way[i][0] * by[i]; });
}

/** Points every 9 m at most, and every 2 m near the ends, where kerbs open for the junction. */
export function streetStrip(s: Street, land: Land = FLAT, park?: Bay[]): Strip {
  const breaks = (park ?? []).flatMap(b => [b.from, endOf(b)]); // the kerb steps back at these, so there is a point at each
  const { p, d } = rounded(s.pts), all = d[d.length - 1], out: Sample[] = [], from: number[] = [], lanes: { f: number; b: number }[] = [], along: number[] = [];
  for (let i = 1; i < p.length; i++) { let at = d[i - 1]; const a = p[i - 1], b = p[i], len = d[i] - at; if (len < 0.02) continue;
    while (at < d[i] - 1e-6) { const t = (at - d[i - 1]) / len, left = Math.min(at, all - at), grain = left < NEAR ? 2 : 9, half = halfOf(a[3], a[4]) + (halfOf(b[3], b[4]) - halfOf(a[3], a[4])) * t; out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, half }); along.push(at); lanes.push({ f: a[3] + (b[3] - a[3]) * t, b: a[4] + (b[4] - a[4]) * t }); from.push(t > 0.5 ? i : i - 1); let next = at + grain; if (at < all - NEAR && next > all - NEAR + 1) next = all - NEAR; for (const b of breaks) if (b > at + 0.05 && b < next) next = b; at = next > d[i] - 0.7 && !breaks.includes(next) ? d[i] : next; } }
  const e = p[p.length - 1]; out.push({ x: e[0], z: e[1], y: e[2], half: halfOf(e[3], e[4]) }); along.push(all); lanes.push({ f: e[3], b: e[4] }); from.push(p.length - 1); if (out.length < 2) { out.unshift({ ...out[0], x: out[0].x - 0.1 }); along[0] = 0.1; along.unshift(0); lanes.unshift(lanes[0]); from.unshift(0); } if (!AS_MAPPED.has(s.id)) straighten(out, lanes, along, s.mouths);
  const st = makeStrip(`street ${s.id}`, '', 'street', Math.max(...p.map(q => q[3] + q[4])), out), info = { name: s.name, rank: s.rank, link: s.link, one: s.one, lit: s.lit, f: new Uint8Array(st.n), b: new Uint8Array(st.n), level: new Int8Array(st.n), mouths: s.mouths, inner: s.inner, cross: s.cross, park };
  st.s.set(along); from.forEach((k, i) => { info.f[i] = p[k][3]; info.b[i] = p[k][4]; info.level[i] = p[k][5]; if (p[k][5] < 0 && st.up[i] < ROOFED) st.flags[i] |= FLAG.roof; if (st.up[i] > RAISED && p[k][5] > 0) st.flags[i] |= FLAG.deck; });
  st.street = info; st.quiet = true; raise(st, land); return st;
}

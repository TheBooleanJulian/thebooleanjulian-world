import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { solids } from '../src/roads/collision.ts';
import { BLOCKS, buildStreets, cut, type Run, type StreetMesh } from '../src/roads/street-chunk.ts';
import { Car } from '../src/vehicle/car.ts';
import { TUNER } from '../src/vehicle/spec.ts';
import { DT, island } from './helpers.ts';

const { streets, all } = island(), blocks = new Map<string, Run[]>(); cut(streets, (key, r) => { const l = blocks.get(key); if (l) l.push(r); else blocks.set(key, [r]); });
/** A stretch of something upright, by the two ends of its foot, on the map. */
type Panel = { a: number[]; b: number[] };
const WANT = process.env.EVERY ? 1 : 0, squares = function* (step: number, want: (d: StreetMesh) => boolean) { let n = 0; for (const [key, runs] of blocks) { const [i, j] = key.split(',').map(Number), x = (i + 0.5) * BLOCKS, z = (j + 0.5) * BLOCKS; if (n++ % step && !WANT) continue; const d = buildStreets(runs, all, x, z); if (want(d)) yield { d, x, z }; } };
/** The green panels as drawn: each has bars, which repeat three times along it. */
const panels = (d: StreetMesh, x: number, z: number): Panel[] => { const out: Panel[] = [], p = d.rail.pos; for (let q = 0; q * 12 < p.length; q++) if (d.rail.uv[q * 8 + 2] === 3) { const o = q * 12; out.push({ a: [p[o] + x, p[o + 1] - 0.14, p[o + 2] + z], b: [p[o + 3] + x, p[o + 4] - 0.14, p[o + 5] + z] }); } return out; };
const walls = (d: StreetMesh, x: number, z: number): Panel[] => { const out: Panel[] = [], v = d.walls.v; for (let o = 0; o < v.length; o += 12) out.push({ a: [v[o] + x, v[o + 1], v[o + 2] + z], b: [v[o + 3] + x, v[o + 4], v[o + 5] + z] }); return out; };
/** How far a spot is from a panel, seen from above. */
const from = (q: Panel, x: number, z: number) => { const dx = q.b[0] - q.a[0], dz = q.b[2] - q.a[2], t = Math.max(0, Math.min(1, ((x - q.a[0]) * dx + (z - q.a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - q.a[0] - dx * t, z - q.a[2] - dz * t); };
/** Drives a car at the middle of a panel, square on or at a slant, from either side. Where it comes out through one of them, or null. Going round the end of a railing is fine. */
const through = (world: RAPIER.World, car: Car, q: Panel, list: Panel[], floor: number, side: number, speed: number, slant: boolean): string | null => {
  const dx = q.b[0] - q.a[0], dz = q.b[2] - q.a[2], l = Math.hypot(dx, dz), nx = (-dz / l) * side, nz = (dx / l) * side, x = (q.a[0] + q.b[0]) / 2, z = (q.a[2] + q.b[2]) / 2, c = slant ? 0.35 : 1, s = Math.sqrt(1 - c * c), tx = -nx * c + (dx / l) * s, tz = -nz * c + (dz / l) * s;
  world.step(); car.place(x - tx * 3.4 / c * (slant ? 0.7 : 1), floor, z - tz * 3.4 / c * (slant ? 0.7 : 1), tx, tz, speed); let was = car.body.translation();
  for (let f = 0; f < 70; f++) { car.update(DT, { steer: 0, throttle: 0.3, brake: 0, handbrake: false }); world.step(); const p = car.body.translation(); for (const w of list) { const ux = w.b[0] - w.a[0], uz = w.b[2] - w.a[2], at = (r: { x: number; z: number }) => (r.x - w.a[0]) * -uz + (r.z - w.a[2]) * ux; if (Math.sign(at(was)) !== Math.sign(at(p)) && from(w, (was.x + p.x) / 2, (was.z + p.z) / 2) < 0.4) return `${p.x.toFixed(0)},${p.z.toFixed(0)} at ${speed} m/s`; } was = p; } return null;
};
/** Is there room for a car on this side, or does another wall stand there? */
const roomy = (q: Panel, side: number, all: Panel[]) => { const dx = q.b[0] - q.a[0], dz = q.b[2] - q.a[2], l = Math.hypot(dx, dz), mx = (q.a[0] + q.b[0]) / 2, mz = (q.a[2] + q.b[2]) / 2; return ![1, 2, 3, 4, 5, 6, 7].some(o => { const x = mx + (-dz / l) * side * o, z = mz + (dx / l) * side * o; return all.some(w => from(w, x, z) < 0.5); }); };
const drive = (step: number, skip: number, of: (d: StreetMesh, x: number, z: number) => Panel[], foot: number) => { let tried = 0; const out: string[] = []; for (const { d, x, z } of squares(step, d => of(d, 0, 0).length > 0)) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), list = of(d, x, z), every = walls(d, x, z); world.timestep = DT; solids(world, d, x, z); const car = new Car(world, TUNER);
  for (let k = skip >> 1; k < list.length; k += skip) { const q = list[k]; if (Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]) < 1.5) continue; for (const side of [1, -1]) if (roomy(q, side, every)) for (const [speed, slant] of [[14, false], [45, false], [45, true]] as const) { tried++; const at = through(world, car, q, list, (q.a[1] + q.b[1]) / 2 + foot, side, speed, slant); if (at) out.push(at); } } world.free(); } return { tried, out }; };

test('every green railing that is drawn has a wall in the same place', () => {
  let many = 0; const bare: string[] = []; for (const { d, x, z } of squares(5, d => d.rail.pos.length > 0)) { const solid = new Set(walls(d, x, z).map(w => `${Math.round((w.a[0] + w.b[0]) / 2)},${Math.round((w.a[2] + w.b[2]) / 2)}`)); for (const q of panels(d, x, z)) { many++; const mx = (q.a[0] + q.b[0]) / 2, mz = (q.a[2] + q.b[2]) / 2; if (![-1, 0, 1].some(i => [-1, 0, 1].some(j => solid.has(`${Math.round(mx) + i},${Math.round(mz) + j}`)))) bare.push(`${mx.toFixed(0)},${mz.toFixed(0)}`); } }
  assert.ok(many > 20000, `${many} panels`); assert.deepEqual(bare.slice(0, 5), []);
});
test('a green railing stops a car from either side, fast or slow, square on or at a slant', () => { const { tried, out } = drive(60, 11, panels, 0); assert.ok(tried > 2000, `${tried} runs`); assert.deepEqual([out.length, ...out.slice(0, 5)], [0]); });
test('so does a wall along a street: a bridge parapet, a cutting, a tunnel', () => { const { tried, out } = drive(40, 9, (d, x, z) => { const rail = panels(d, x, z); return walls(d, x, z).filter(w => !rail.some(q => from(q, (w.a[0] + w.b[0]) / 2, (w.a[2] + w.b[2]) / 2) < 0.3)); }, 0.4); assert.ok(tried > 150, `${tried} runs`); assert.deepEqual([out.length, ...out.slice(0, 5)], [0]); });
test('no wall of a street stands across a slip road that crosses it', () => { // Mandai Road dips where BKE exit 7 comes out, and its wall stood in the way
  const bad: string[] = []; for (const { d, x, z } of squares(1, d => d.walls.v.length > 0)) for (const w of walls(d, x, z)) { const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[2] + w.b[2]) / 2, foot = (w.a[1] + w.b[1]) / 2 + 0.4, l = Math.hypot(w.b[0] - w.a[0], w.b[2] - w.a[2]) || 1; for (const h of all.at(mx, mz)) if (!h.strip.street && h.strip.half[h.i] - Math.abs(h.lateral) > 1 && h.y - foot > 0.95 && h.y - foot < 1.65 && Math.abs(((w.b[0] - w.a[0]) * h.strip.tx[h.i] + (w.b[2] - w.a[2]) * h.strip.tz[h.i]) / l) < 0.8) bad.push(`${h.strip.id} at ${mx.toFixed(0)},${mz.toFixed(0)}`); } assert.deepEqual([...new Set(bad)], []);
});

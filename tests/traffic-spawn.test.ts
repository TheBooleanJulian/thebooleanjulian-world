import { test } from 'node:test';
import assert from 'node:assert/strict';
import { net, place } from './helpers.ts';
import { frameAt } from '../src/roads/strip.ts';
import { Traffic, type Vehicle } from '../src/traffic/traffic.ts';

function dice(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** True when two vehicles' footprints overlap by more than a few centimetres. */
function overlap(a: Vehicle, b: Vehicle): boolean {
  if (Math.abs(a.y - b.y) > 2.5 || Math.hypot(a.x - b.x, a.z - b.z) > (a.length + b.length) / 2) return false;
  const box = (c: Vehicle) => { const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], r = [-f[1], f[0]]; return { f, r, l: c.length / 2 - 0.05, w: c.width / 2 - 0.05 }; }, A = box(a), B = box(b), dx = b.x - a.x, dz = b.z - a.z;
  return [A.f, A.r, B.f, B.r].every(n => { const reach = (o: typeof A) => Math.abs(o.f[0] * n[0] + o.f[1] * n[1]) * o.l + Math.abs(o.r[0] * n[0] + o.r[1] * n[1]) * o.w; return Math.abs(dx * n[0] + dz * n[1]) < reach(A) + reach(B); });
}

// Regression: a fast car was spawned 43 m behind a car stopped across the fast lane, at its cruise speed of 30 m/s. It could not stop in time and drove into it.
test('no car is spawned closing on a slower car it cannot stop behind (AYE-E, seed 4)', () => {
  const t = new Traffic(net.index, null, dice(4)), to = place('AYE-E', 12000), f = frameAt(to.strip, to.s);
  const p = { x: f.x, y: f.y + 30, z: f.z, vx: 0, vz: 0, length: 4.3, width: 1.8 };
  t.target = 56; t.populate(p, true);
  const bad = new Set<string>();
  for (let i = 0; i < 150 * 30; i++) {
    t.step(1 / 30, p); if (i % 15 === 0) t.populate(p);
    if (i % 3 === 0) for (const c of t.cars) for (const o of t.cars) if (o.id > c.id && overlap(c, o)) bad.add(`${c.kind.id} ${c.strip.id}@${c.s.toFixed(0)} / ${o.kind.id} ${o.strip.id}@${o.s.toFixed(0)}`);
  }
  assert.deepEqual([...bad].slice(0, 5), []);
});

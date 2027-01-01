import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameAt } from '../src/roads/strip.ts';
import { footprint, laneAt, Traffic, type Player, type Vehicle } from '../src/traffic/traffic.ts';
import { beginShove } from '../src/traffic/shove.ts';
import { DT, net, place, setup, start } from './helpers.ts';

function dice(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Runs traffic on a four-lane expressway for a while with something standing in one lane, and counts who gets past it. */
function run(lane: number, pose: 'none' | 'on its wheels' | 'on its side' | 'on its roof' | 'crossways' | 'player', target: number, seconds: number) {
  const { strip: st, s } = place('TPE-E', 3000), room = setup(), { world, car } = room, t = new Traffic(net.index, world, dice(9)); start(room, st, s, 0, laneAt(st, s, 0)); t.target = target; t.draw = 1800;
  const f = frameAt(st, s + 40), lat = laneAt(st, s + 40, lane), beside = f.half + 6, x = f.x + f.tz * beside, z = f.z - f.tx * beside, me: Player = { x: pose === 'player' ? f.x - f.tz * lat : x, y: f.y + 0.5, z: pose === 'player' ? f.z + f.tx * lat : z, vx: 0, vz: 0, length: 4.5, width: 1.8 }; world.removeRigidBody(car.body); t.populate(me, true);
  const inner = t as unknown as { remove(i: number): void; pose(c: Vehicle): void; steer(c: Vehicle, x: number, z: number, p: Player): void }; let wreck: Vehicle | undefined;
  for (let i = t.cars.length - 1; i >= 0; i--) if (t.cars[i].strip === st && t.cars[i].s > s - 90 && t.cars[i].s < s + 70) inner.remove(i);
  if (pose !== 'none' && pose !== 'player') {
    const c = (wreck = t.cars.find(o => o.kind.id === 'saloon')!); Object.assign(c, { strip: st, s: s + 40, lat, lane, want: lane, speed: 0, accel: 0 }); inner.pose(c); c.vx = c.vz = 0; inner.steer(c, c.x, c.z, me);
    const roll = pose === 'on its side' ? Math.PI / 2 : pose === 'on its roof' ? Math.PI : 0, yaw = c.yaw + (pose === 'crossways' ? Math.PI / 2 : 0); c.loose = true;
    c.shove = { ...beginShove({ mass: 1350, length: 4.5, width: 1.8, height: 1.45, twoWheel: false, heavy: false }, { speed: 0, x: 1, z: 0, yaw, side: 0 }, { x: c.x, z: c.z, yaw, pitch: 0, roll, ground: c.y }), phase: 'rest', roll, pitch: 0, yaw, vx: 0, vz: 0, vy: 0, yawRate: 0, pitchRate: 0, rollRate: 0, restRoll: roll, lift: 0 };
  }
  const passed = new Set<number>(), hit = new Set<number>(); for (let i = 0; i < seconds / DT; i++) { if (i % 30 === 0) room.near(x, z); if (i % 60 === 0) t.populate(me); t.step(DT, me); world.step(); t.after(); t.bangs.length = 0; for (const o of t.cars) if (o !== wreck && o.strip === st) { if (o.loose) hit.add(o.id); if (o.s > s + 60 && o.s < s + 120) passed.add(o.id); } }
  const stopped = t.cars.filter(o => o !== wreck && o.strip === st && o.s > s - 260 && o.s < s + 40 && o.speed < 1).length; world.free(); return { passed: passed.size, hit: hit.size, stopped };
}
const clear = run(1, 'none', 60, 120).passed;
for (const [pose, lane] of [['on its wheels', 1], ['on its side', 3], ['on its roof', 0], ['crossways', 1], ['player', 2]] as const)
  test(`traffic changes lanes past a vehicle standing in its lane (${pose}, lane ${lane}) without touching it or queueing for good`, () => { const r = run(lane, pose, 60, 120); assert.equal(r.hit, 0, 'nobody is knocked'); assert.ok(r.passed > clear * 0.75, `${r.passed} got past, ${clear} on a clear road`); assert.ok(r.stopped < 5, `${r.stopped} stopped behind it`); });
test('in dense traffic a blocked lane slows it down but it keeps going', () => { const r = run(0, 'on its side', 200, 120); assert.equal(r.hit, 0); assert.ok(r.passed > 75, `${r.passed} got past`); });
test('a car on its side covers the ground beside where its wheels were', () => {
  const { strip: st, s } = place('TPE-E', 3000), i = st.s.findIndex(v => v >= s), t = new Traffic(net.index, null, () => 0.3); t.target = 9; t.populate({ x: st.x[i], y: st.y[i], z: st.z[i], vx: 0, vz: 0, length: 4.5, width: 1.8 }, true);
  const v = { ...t.cars[0], x: 10, z: 20, yaw: 0 }, up = footprint({ ...v, roll: 0 }), left = footprint({ ...v, roll: Math.PI / 2 }), right = footprint({ ...v, roll: -Math.PI / 2 }); assert.deepEqual([up.x, up.z, up.width], [10, 20, v.width]); assert.ok(left.x < 9.6 && right.x > 10.4); assert.ok(Math.abs(left.x + right.x - 20) < 1e-9);
});

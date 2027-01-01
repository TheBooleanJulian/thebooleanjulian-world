import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameAt } from '../src/roads/strip.ts';
import { SHOVE } from '../src/traffic/shove.ts';
import { laneAt, Traffic, type Vehicle } from '../src/traffic/traffic.ts';
import { TUNER } from '../src/vehicle/spec.ts';
import { DT, net, place, setup, start } from './helpers.ts';

function dice(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
interface At { x: number; y: number; z: number; vx: number; vz: number; length: number; width: number; boost?: boolean; mass?: number }
function hitTheCar(boost: boolean, kind: 'saloon' | 'motorcycle' = 'saloon') {
  const { strip: st, s } = place('TPE-E', 3000), room = setup(), { world, car } = room, t = new Traffic(net.index, world, dice(9));
  start(room, st, s, 50, laneAt(st, s, 1)); t.target = 30;
  const at = (): At => { const p = car.body.translation(), v = car.body.linvel(); return { x: p.x, y: p.y, z: p.z, vx: v.x, vz: v.z, length: TUNER.body.length, width: TUNER.body.width, boost, mass: TUNER.mass }; };
  t.populate(at(), true);
  const c: Vehicle = t.cars.find(o => !o.town && (kind === 'saloon' ? o.kind.id === 'saloon' : o.kind.id === 'motorcycle'))!;
  const lat = laneAt(st, s + 60, 1), g = frameAt(st, s + 60);
  Object.assign(c, { strip: st, s: s + 60, lat, lane: 1, want: 1, speed: 20, x: g.x - g.tz * lat, z: g.z + g.tx * lat });
  let firstShove: Vehicle['shove'], bangs = 0, dented = false, phaseAfterHit: string | undefined;
  for (let i = 0; i < 12 / DT; i++) {
    if (i % 30 === 0) room.near(at().x, at().z);
    car.update(DT, { steer: 0, throttle: 0.3, brake: 0, handbrake: false });
    t.step(DT, at()); world.step(); t.after();
    if (!firstShove && c.shove) { firstShove = { ...c.shove }; phaseAfterHit = c.shove.phase; dented = !!(c.dents && (c.dents.front + c.dents.rear + c.dents.left + c.dents.right) > 0.02); bangs = t.bangs.filter(b => b.own && b.hard >= 3).length; }
    if (firstShove && !t.cars.includes(c)) break;
    if (c.loose && phrase(c)) break;
  }
  return { t, c, firstShove, phaseAfterHit, dented, bangs, room, world };
}
const phrase = (c: Vehicle) => !c.shove && !c.loose;

test('a normal hit still slides as before, without a shove', () => {
  const { c, firstShove, phaseAfterHit } = hitTheCar(false);
  assert.ok(c.loose || c.shove === undefined, 'the hit was noticed'); assert.equal(firstShove, undefined); assert.equal(phaseAfterHit, undefined);
  assert.ok(c.roll === 0 && !c.shove, 'no ragdoll on a plain hit');
});

test('a boosted hit shoves, dents and sparks, and then the car drives on or stays where it stopped', () => {
  const boost = hitTheCar(true);
  assert.ok(boost.firstShove, 'the boosted hit started a shove'); assert.ok(['tumble', 'skid'].includes(boost.phaseAfterHit!));
  assert.ok(Math.hypot(boost.firstShove!.vx, boost.firstShove!.vz) > 3 && boost.firstShove!.vy >= 0);
  assert.ok(boost.dented, 'it is visibly dented'); assert.ok(boost.bangs > 0, 'a strong bang for sparks and sound');
  assert.ok(boost.c.x !== undefined && Number.isFinite(boost.c.x));
  // Eventually it is either driving again (loose false, no shove) or lying at rest, and never gone from the traffic.
  assert.ok(boost.t.cars.includes(boost.c), 'still there'); assert.ok(boost.c.shove ? boost.c.shove.phase === 'rest' : !boost.c.loose, 'driving again or at rest');
  if (!boost.c.shove) { assert.ok(Math.abs(boost.c.pitch) < 0.1); assert.ok(Math.abs(boost.c.roll) < 0.1); assert.ok(net.index.at(boost.c.x, boost.c.z, 1).some(h => Math.abs(h.y - boost.c.y) < 1.5), 'back on the road'); }
  boost.world.free();
});

test('a boosted hit on a two-wheeler knocks it over and leaves it lying there', () => {
  const bike = hitTheCar(true, 'motorcycle');
  assert.ok(bike.firstShove, 'the motorcycle was shoved');
  assert.ok(!bike.dented, 'two-wheelers are not dented');
  assert.ok(bike.bangs > 0);
  assert.ok(bike.t.cars.includes(bike.c), 'still there'); assert.equal(bike.c.shove?.phase, 'rest'); assert.equal(Math.abs(bike.c.roll), Math.PI / 2, 'on its side');
  bike.world.free();
});

test('a boosted hit from behind drives a moving car forwards faster than it was going, within the cap', () => {
  const { firstShove, world } = hitTheCar(true); // 50 m/s into a car doing 20 m/s
  const v = Math.hypot(firstShove!.vx, firstShove!.vz);
  assert.ok(v > 22 && v <= SHOVE.maxTotal + 1e-6, `thrown on at ${v.toFixed(1)} m/s`);
  world.free();
});

for (const [where, far] of [['beside the player', 15], ['far from the player', 150]] as const) test(`a shoved vehicle at rest stays where it stopped, ${where}`, () => {
  const { t, c, room, world } = hitTheCar(true, 'motorcycle'), { x, z, y } = c; assert.equal(c.shove?.phase, 'rest');
  for (let i = 0; i < 40 / DT; i++) { if (i % 30 === 0) room.near(x, z); t.step(DT, { x: x + far, y, z, vx: 0, vz: 0, length: TUNER.body.length, width: TUNER.body.width }); world.step(); t.after(); }
  assert.ok(t.cars.includes(c), 'still there after 40 s'); assert.ok(c.shove!.rest > 30, `at rest for ${c.shove!.rest.toFixed(0)} s`); assert.ok(Math.hypot(c.x - x, c.z - z) < 1e-6, 'in the same place');
  world.free();
});
